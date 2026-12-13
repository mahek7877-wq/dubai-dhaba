import { NextResponse, type NextRequest } from "next/server";

/**
 * Optional staff protection: when ADMIN_PASSWORD is set, /admin and /kitchen require
 * HTTP Basic Auth (username = ADMIN_USER or "admin"). Customer pages stay public.
 */
export function middleware(req: NextRequest) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return NextResponse.next();
  const user = process.env.ADMIN_USER || "admin";
  const header = req.headers.get("authorization") ?? "";
  if (header.startsWith("Basic ")) {
    try {
      const [u, p] = atob(header.slice(6)).split(":");
      if (u === user && p === password) return NextResponse.next();
    } catch {
      // fall through to challenge
    }
  }
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Dubai Dhaba Staff", charset="UTF-8"' },
  });
}

export const config = {
  matcher: ["/admin/:path*", "/kitchen/:path*"],
};
