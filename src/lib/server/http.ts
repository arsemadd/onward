import "server-only";

/** The Chrome extension calls these endpoints from a chrome-extension:// origin. */
export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: CORS_HEADERS });

export const preflight = () => new Response(null, { status: 204, headers: CORS_HEADERS });

const LOCAL_HOST = /^(127\.0\.0\.1|localhost)(:\d+)?$/;

/** The origin the browser actually used; `request.url` reports localhost even when served on 127.0.0.1. */
export function appOrigin(request: Request) {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "127.0.0.1:8787";
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? (LOCAL_HOST.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

/** Rejects cross-site calls to routes that change state. Deployed, the proxy has already required a login. */
export function isSameOrigin(request: Request) {
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "";
  if (!process.env.VERCEL && !LOCAL_HOST.test(host)) return false;
  const origin = request.headers.get("origin");
  return !origin || origin === appOrigin(request);
}
