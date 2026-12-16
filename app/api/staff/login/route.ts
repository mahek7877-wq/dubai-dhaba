import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { MEMBER_COOKIE, MEMBER_HOURS, pinsConfigured, signMember, verifyMember } from "@/lib/auth";
import { normalizeState } from "@/lib/config";
import { hashPin } from "@/lib/ops";
import { isDbConfigured, loadState, revokeMemberTokens, saveState } from "@/lib/server/db";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** POST { staffId, pin } → checks the member's own PIN on the server and sets the Staff app cookie. */
export async function POST(req: Request) {
  if (!isDbConfigured() || !pinsConfigured()) return NextResponse.json({ error: "Staff login is not set up yet." }, { status: 503 });
  let body: { staffId?: string; pin?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const staffId = String(body.staffId ?? "");
  const pin = String(body.pin ?? "");
  const raw = await loadState();
  const state = raw ? normalizeState(raw) : null;
  const m = state?.staff.find((x) => x.id === staffId);
  if (!m || !m.active) {
    await sleep(800);
    return NextResponse.json({ error: "This staff account is not active." }, { status: 401 });
  }
  if (!/^\d{4,6}$/.test(pin) || (await hashPin(staffId, pin)) !== m.pinHash) {
    await sleep(800); // slows down guessing
    return NextResponse.json({ error: "Wrong PIN. Please try again." }, { status: 401 });
  }
  // Record the login time (best effort).
  if (raw && state) {
    const draft = structuredClone(state);
    const mm = draft.staff.find((x) => x.id === staffId);
    if (mm) mm.lastLoginAt = Date.now();
    draft.updatedAt = Math.max(Date.now(), raw.updatedAt + 1);
    await saveState(draft, raw.updatedAt).catch(() => null);
  }
  const { pinHash: _h, ...pub } = m;
  void _h;
  const res = NextResponse.json({ member: pub });
  res.cookies.set(MEMBER_COOKIE, await signMember(m.id), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MEMBER_HOURS * 3600,
  });
  return res;
}

/** DELETE → staff member logs out on this device. */
export async function DELETE() {
  const id = await verifyMember((await cookies()).get(MEMBER_COOKIE)?.value);
  if (id && isDbConfigured()) await revokeMemberTokens(id).catch(() => null);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(MEMBER_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}
