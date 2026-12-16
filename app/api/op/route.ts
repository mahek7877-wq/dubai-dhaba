import { NextResponse } from "next/server";
import { createInitialState, normalizeState } from "@/lib/config";
import { ActionError, callerAllowed, hashPin, isOpName, OPS, type Caller } from "@/lib/ops";
import { deviceCallers } from "@/lib/server/caller";
import { isDbConfigured, loadState, revokeMemberTokens, saveState } from "@/lib/server/db";
import { sendToOwner } from "@/lib/server/whatsapp";
import type { AppState, Order } from "@/lib/types";
import { uid } from "@/lib/utils";
import { formatOrderMessage } from "@/lib/whatsapp-format";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * POST /api/op { op, args } — the only way to change restaurant data.
 * Checks the caller's login (Owner PIN, shared staff PIN, staff member PIN, or customer),
 * runs the change on the latest data and saves it (retrying if another device saved first).
 */
export async function POST(req: Request) {
  if (!isDbConfigured()) return json({ error: "The server database is not configured." }, 503);
  if (Number(req.headers.get("content-length") ?? 0) > 300_000) return json({ error: "Request too large." }, 413);
  let body: { op?: unknown; args?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Bad request." }, 400);
  }
  const { op } = body;
  if (!isOpName(op) || !Array.isArray(body.args) || body.args.length > 8) return json({ error: "Unknown action." }, 400);
  let args = body.args as unknown[];
  const def = OPS[op];

  // Staff PINs are hashed here, never stored as typed.
  if (op === "saveStaff") {
    const [id, input] = args as [string | null, Record<string, unknown>];
    const staffId = typeof id === "string" && id ? id : uid("stf");
    const pin = typeof input?.pin === "string" ? input.pin : "";
    if (pin && !/^\d{4,6}$/.test(pin)) return json({ error: "PIN must be 4–6 digits." }, 400);
    const { pin: _p, ...rest } = input ?? {};
    void _p;
    args = [staffId, { ...rest, pinHash: pin ? await hashPin(staffId, pin) : undefined }, staffId];
  }

  try {
    let callers: Caller[] | null = null;
    for (let attempt = 0; attempt < 6; attempt++) {
      let raw = await loadState();
      if (!raw) {
        // Brand-new database: store the default menu & settings first.
        const seed = createInitialState();
        await saveState(seed, null);
        raw = await loadState();
      }
      const s: AppState = normalizeState(raw ?? createInitialState());
      if (!callers) callers = await deviceCallers(s);
      const caller = callers.find((c) => callerAllowed(s, c, def.need));
      if (!caller) {
        const loggedIn = callers.some((c) => c.role !== "public");
        return json({ error: loggedIn ? "You don't have permission for this. Ask the owner." : "Please log in with your PIN to do this." }, loggedIn ? 403 : 401);
      }
      const draft = structuredClone(s);
      const result = def.run(draft, args as never[], caller);
      draft.updatedAt = Math.max(Date.now(), (raw?.updatedAt ?? 0) + 1);
      const saved = await saveState(draft, raw ? raw.updatedAt : null);
      if (!saved.ok) continue;

      // After-effects
      if ((op === "placeOrder" || op === "placeOnlineOrder") && draft.settings.autoSendOrderAlerts) {
        await sendToOwner(formatOrderMessage(result as Order, draft.settings)).catch(() => null);
      }
      if (op === "deleteStaff" || (op === "saveStaff" && !(args[1] as { active?: boolean })?.active)) {
        await revokeMemberTokens(String(args[0])).catch(() => null);
      }
      return json({ result: result ?? null });
    }
    return json({ error: "Too many people saving at once. Please try again." }, 409);
  } catch (e) {
    if (e instanceof ActionError) return json({ error: e.message }, 400);
    console.error("op failed", op, e);
    return json({ error: "Couldn't save right now. Please try again." }, 500);
  }
}
