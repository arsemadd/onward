import { connection } from "next/server";
import { allowedEmails, cookieSecure, OAUTH_COOKIE, seal, SESSION_COOKIE, SESSION_DAYS, unseal } from "@/lib/server/auth";
import { appOrigin } from "@/lib/server/http";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(title: string, message: string, status: number) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Daymark</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f3ef;font:15px/1.5 system-ui,"Segoe UI",sans-serif;color:#1c1917}
main{max-width:380px;padding:32px;border-radius:24px;background:#fff;box-shadow:0 1px 3px #0001;text-align:center}h1{font-size:19px;margin:0 0 8px}p{color:#78716c;margin:0 0 20px}
a{display:inline-block;padding:10px 18px;border-radius:999px;background:#2f7a62;color:#fff;text-decoration:none;font-weight:500}</style></head>
<body><main><h1>${esc(title)}</h1><p>${esc(message)}</p><a href="/api/auth/login">Try again</a></main></body></html>`;
  return new Response(html, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Set-Cookie": `${OAUTH_COOKIE}=; Path=/api/auth; Max-Age=0` } });
}

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const origin = appOrigin(request);
  if (url.searchParams.get("error")) return page("Sign-in cancelled", "Google sign-in was not completed.", 400);

  const cookie = request.headers.get("cookie")?.match(new RegExp(`(?:^|; )${OAUTH_COOKIE}=([^;]+)`))?.[1];
  const pending = await unseal<{ state: string; verifier: string; next: string; exp: number }>(cookie);
  if (!pending || pending.state !== url.searchParams.get("state")) return page("Sign-in expired", "That sign-in link is no longer valid. Start again.", 400);

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: url.searchParams.get("code") ?? "",
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: `${origin}/api/auth/callback`,
      grant_type: "authorization_code",
      code_verifier: pending.verifier,
    }),
  });
  const tokens = (await res.json()) as { access_token?: string; error_description?: string };
  if (!res.ok || !tokens.access_token) return page("Sign-in failed", tokens.error_description ?? "Google didn't accept the sign-in.", 400);

  const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${tokens.access_token}` } });
  const user = (await info.json().catch(() => ({}))) as { email?: string; email_verified?: boolean };
  const email = user.email?.toLowerCase();
  if (!email || user.email_verified === false || !allowedEmails.includes(email)) {
    return page("Not allowed", `${user.email ?? "This account"} can't open this Daymark. Sign in with the owner's Google account.`, 403);
  }

  const session = await seal({ email, exp: Date.now() + SESSION_DAYS * 86_400_000 });
  const secure = cookieSecure() ? "; Secure" : "";
  const headers = new Headers({ Location: `${origin}${pending.next}` });
  headers.append("Set-Cookie", `${SESSION_COOKIE}=${session}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}`);
  headers.append("Set-Cookie", `${OAUTH_COOKIE}=; Path=/api/auth; Max-Age=0`);
  return new Response(null, { status: 302, headers });
}
