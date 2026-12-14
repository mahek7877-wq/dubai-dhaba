import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, requiredRole, roleAllows, verifySession } from "@/lib/auth";

/** Every page route. Used to fix capital letters, e.g. /Kitchen → /kitchen, /QR → /qr. */
const ROUTES = ["/", "/menu", "/order", "/admin", "/kitchen", "/qr", "/waiter", "/staff", "/unlock"];

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  // 1. Case-insensitive URLs (and stray trailing slashes)
  const lower = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  if (lower !== pathname && ROUTES.some((r) => lower === r || lower.startsWith(`${r}/`))) {
    const url = req.nextUrl.clone();
    url.pathname = lower;
    url.search = search;
    return NextResponse.redirect(url, 308);
  }

  // 2. PIN-protected staff screens
  const need = requiredRole(pathname);
  if (!need) return NextResponse.next();
  const role = await verifySession(req.cookies.get(AUTH_COOKIE)?.value);
  if (role && roleAllows(role, need.role)) {
    const res = NextResponse.next();
    res.headers.set("Cache-Control", "private, no-store");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  }
  const url = req.nextUrl.clone();
  url.pathname = "/unlock";
  url.search = `?next=${encodeURIComponent(pathname + search)}&need=${need.role}`;
  return NextResponse.redirect(url, 307);
}

export const config = {
  // Everything except Next internals, API routes and files with an extension
  matcher: ["/((?!_next/|api/|.*\\..*).*)"],
};
