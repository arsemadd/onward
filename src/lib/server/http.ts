import "server-only";

/** The Chrome extension calls these endpoints from a chrome-extension:// origin. */
export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: CORS_HEADERS });

export const preflight = () => new Response(null, { status: 204, headers: CORS_HEADERS });

/** The origin the browser actually used; `request.url` reports localhost even when served on 127.0.0.1. */
export function appOrigin(request: Request) {
  return `http://${request.headers.get("host") ?? "127.0.0.1:8787"}`;
}

/** Rejects cross-site calls to routes that change local state. */
export function isSameOrigin(request: Request) {
  const host = request.headers.get("host") ?? "";
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)) return false;
  const origin = request.headers.get("origin");
  return !origin || origin === appOrigin(request);
}
