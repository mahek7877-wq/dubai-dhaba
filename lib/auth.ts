/**
 * PIN login for staff screens — works in both the Edge middleware and Node route handlers.
 * The PINs live only in server env vars (ADMIN_PIN, STAFF_PIN); they are never sent to the browser.
 * After a correct PIN the server sets an HttpOnly cookie "role.expiry.signature" (HMAC-SHA256 with AUTH_SECRET).
 */

export type AuthRole = "admin" | "staff";

export const AUTH_COOKIE = "dd_auth";
export const AUTH_DAYS = 30;

/** Which role a protected page needs. Admin PIN also opens staff pages. */
export const PROTECTED: { prefix: string; role: AuthRole; label: string }[] = [
  { prefix: "/admin", role: "admin", label: "Owner Admin" },
  { prefix: "/qr", role: "admin", label: "QR Generator" },
  { prefix: "/kitchen", role: "staff", label: "Kitchen Display" },
  { prefix: "/waiter", role: "staff", label: "Waiter Screen" },
];

export function requiredRole(pathname: string): { role: AuthRole; label: string } | null {
  const hit = PROTECTED.find((p) => pathname === p.prefix || pathname.startsWith(`${p.prefix}/`));
  return hit ? { role: hit.role, label: hit.label } : null;
}

export function roleAllows(have: AuthRole, need: AuthRole): boolean {
  return have === "admin" || have === need;
}

// Each variable is read with a literal `process.env.NAME`: on Vercel the Edge middleware
// only receives env vars that are referenced this way (dynamic process.env[name] is undefined there).
const ENV = {
  ADMIN_PIN: () => process.env.ADMIN_PIN,
  STAFF_PIN: () => process.env.STAFF_PIN,
  AUTH_SECRET: () => process.env.AUTH_SECRET,
} as const;

function env(name: keyof typeof ENV): string {
  return (ENV[name]() ?? "").trim();
}

export function pinsConfigured(): boolean {
  return Boolean(env("ADMIN_PIN"));
}

function secret(): string {
  // Changing a PIN automatically logs everybody out, even without AUTH_SECRET.
  return `${env("AUTH_SECRET")}|${env("ADMIN_PIN")}|${env("STAFF_PIN")}`;
}

function b64url(buf: ArrayBuffer): string {
  let s = "";
  new Uint8Array(buf).forEach((b) => (s += String.fromCharCode(b)));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret()), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data)));
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export async function signSession(role: AuthRole): Promise<string> {
  const exp = Date.now() + AUTH_DAYS * 86400000;
  const payload = `${role}.${exp}`;
  return `${payload}.${await hmac(payload)}`;
}

export async function verifySession(token: string | undefined): Promise<AuthRole | null> {
  if (!token || !pinsConfigured()) return null;
  const [role, exp, sig] = token.split(".");
  if ((role !== "admin" && role !== "staff") || !exp || !sig) return null;
  if (!(Number(exp) > Date.now())) return null;
  return safeEqual(sig, await hmac(`${role}.${exp}`)) ? role : null;
}

/** Which role a typed PIN unlocks (null = wrong). */
export function roleForPin(pin: string): AuthRole | null {
  const p = pin.trim();
  if (!/^\d{4,8}$/.test(p)) return null;
  if (env("ADMIN_PIN") && safeEqual(p.padEnd(8), env("ADMIN_PIN").padEnd(8))) return "admin";
  if (env("STAFF_PIN") && safeEqual(p.padEnd(8), env("STAFF_PIN").padEnd(8))) return "staff";
  return null;
}

// ---------------------------------------------------------------- Staff app (each member's own PIN)

export const MEMBER_COOKIE = "dd_member";
export const MEMBER_HOURS = 16;

export async function signMember(memberId: string): Promise<string> {
  const exp = Date.now() + MEMBER_HOURS * 3600000;
  const payload = `member:${memberId}.${exp}`;
  return `${payload}.${await hmac(payload)}`;
}

export async function verifyMember(token: string | undefined): Promise<string | null> {
  if (!token || !pinsConfigured()) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [who, exp, sig] = parts;
  if (!who.startsWith("member:") || !(Number(exp) > Date.now())) return null;
  return safeEqual(sig, await hmac(`${who}.${exp}`)) ? who.slice(7) : null;
}
