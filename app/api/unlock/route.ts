import { NextResponse } from "next/server";
import { isDbConfigured, revokeViewToken } from "@/lib/server/db";
import { AUTH_COOKIE, AUTH_DAYS, pinsConfigured, roleAllows, roleForPin, signSession, type AuthRole } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** POST { pin, need: "admin" | "staff" } → sets the login cookie. */
export async function POST(req: Request) {
  if (!pinsConfigured()) {
    return NextResponse.json({ ok: false, error: "PIN login is not set up. Add ADMIN_PIN and STAFF_PIN in Vercel → Settings → Environment Variables." }, { status: 503 });
  }
  let body: { pin?: string; need?: AuthRole };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Bad request" }, { status: 400 });
  }
  const role = roleForPin(String(body.pin ?? ""));
  const need: AuthRole = body.need === "admin" ? "admin" : "staff";
  if (!role) {
    await sleep(800); // slows down guessing
    return NextResponse.json({ ok: false, error: "Wrong PIN" }, { status: 401 });
  }
  if (!roleAllows(role, need)) {
    await sleep(400);
    return NextResponse.json({ ok: false, error: "This screen needs the Owner (Admin) PIN" }, { status: 403 });
  }
  const res = NextResponse.json({ ok: true, role });
  res.cookies.set(AUTH_COOKIE, await signSession(role), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: AUTH_DAYS * 86400,
  });
  return res;
}

/** DELETE → logs this device out of all staff screens. */
export async function DELETE(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { key?: string };
  if (typeof body.key === "string" && body.key.length > 20 && isDbConfigured()) await revokeViewToken(body.key).catch(() => null);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
}
