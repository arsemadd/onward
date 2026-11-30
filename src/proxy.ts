import { NextResponse, type NextRequest } from "next/server";
import { authEnabled, extensionTokenOk, SESSION_COOKIE, sessionEmail } from "@/lib/server/auth";

/** Routes the browser extension may call with its bearer token instead of a login cookie. */
const EXTENSION_ROUTES = new Set(["/api/capture", "/api/activity"]);
const PUBLIC_ROUTES = ["/api/auth/", "/api/cron/", "/login"];

/** Deployed only: everything requires the owner's Google login. Locally this is a no-op. */
export async function proxy(request: NextRequest) {
  if (!authEnabled) return NextResponse.next();
  const { pathname } = request.nextUrl;
  if (PUBLIC_ROUTES.some((p) => (p.endsWith("/") ? pathname.startsWith(p) : pathname === p || pathname.startsWith(`${p}/`)))) {
    if (pathname === "/login" && (await sessionEmail(request.cookies.get(SESSION_COOKIE)?.value))) {
      const next = request.nextUrl.searchParams.get("next");
      const dest = next?.startsWith("/") && !next.startsWith("//") ? next : "/";
      return NextResponse.redirect(new URL(dest, request.url));
    }
    return NextResponse.next();
  }

  const isApi = pathname.startsWith("/api/");
  if (EXTENSION_ROUTES.has(pathname)) {
    if (request.method === "OPTIONS" || extensionTokenOk(request.headers.get("authorization"))) return NextResponse.next();
  }

  if (await sessionEmail(request.cookies.get(SESSION_COOKIE)?.value)) {
    const origin = request.headers.get("origin");
    if (isApi && request.method !== "GET" && origin && origin !== request.nextUrl.origin) return Response.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.next();
  }

  if (isApi) return Response.json({ error: "Sign in required" }, { status: 401 });
  const login = new URL("/login", request.url);
  login.searchParams.set("next", pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|daymark[-.][^/]*|icon.*|apple-icon.*|marketing/).*)"],
};
