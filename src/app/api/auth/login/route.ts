import { createHash, randomBytes } from "crypto";
import { connection } from "next/server";
import { authEnabled, cookieSecure, OAUTH_COOKIE, seal } from "@/lib/server/auth";
import { appOrigin } from "@/lib/server/http";

/** Starts "Sign in with Google" for the deployed site (identity only: openid + email). */
export async function GET(request: Request) {
  await connection();
  const origin = appOrigin(request);
  if (!authEnabled) return Response.redirect(`${origin}/`, 302);
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return new Response("GOOGLE_CLIENT_ID is not set in Vercel's environment variables.", { status: 500 });
  const raw = new URL(request.url).searchParams.get("next") ?? "/";
  const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/";
  const state = randomBytes(16).toString("hex");
  const verifier = randomBytes(32).toString("base64url");
  const p = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}/api/auth/callback`,
    response_type: "code",
    scope: "openid email",
    prompt: "select_account",
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  const cookie = await seal({ state, verifier, next, exp: Date.now() + 10 * 60_000 });
  return new Response(null, {
    status: 302,
    headers: {
      Location: `https://accounts.google.com/o/oauth2/v2/auth?${p}`,
      "Set-Cookie": `${OAUTH_COOKIE}=${cookie}; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=600${cookieSecure() ? "; Secure" : ""}`,
    },
  });
}
