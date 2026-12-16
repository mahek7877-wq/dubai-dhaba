import "server-only";
import { cookies } from "next/headers";
import { AUTH_COOKIE, MEMBER_COOKIE, verifyMember, verifySession } from "../auth";
import type { Caller } from "../ops";
import type { AppState } from "../types";

/** Everything this device is logged in as (Owner/shared staff PIN cookie and/or a staff member). */
export async function deviceCallers(state: AppState | null): Promise<Caller[]> {
  const jar = await cookies();
  const out: Caller[] = [];
  const role = await verifySession(jar.get(AUTH_COOKIE)?.value);
  if (role) out.push({ role });
  const memberId = await verifyMember(jar.get(MEMBER_COOKIE)?.value);
  if (memberId && state) {
    const m = state.staff.find((x) => x.id === memberId && x.active);
    if (m) {
      const { pinHash: _h, ...pub } = m;
      void _h;
      out.push({ role: "member", member: pub });
    }
  }
  out.push({ role: "public" });
  return out;
}
