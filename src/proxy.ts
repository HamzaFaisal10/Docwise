import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic check only: send visitors without a session cookie to the login page.
 * Real authorisation happens in requireWorkspace() next to every data read.
 */
export function proxy(request: NextRequest) {
  if (!getSessionCookie(request)) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/home/:path*",
    "/ask/:path*",
    "/history/:path*",
    "/kb/:path*",
    "/inbox/:path*",
    "/records/:path*",
    "/evals/:path*",
    "/analytics/:path*",
    "/audit/:path*",
    "/widget-builder/:path*",
    "/settings/:path*",
  ],
};
