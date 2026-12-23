// GET /auth: opened by Decap in a popup. Sends the editor to GitHub; /auth/callback finishes the sign-in.
import { b64urlEncode } from './_lib/encoding';
import { readEnv, MISCONFIGURED, type Ctx } from './_lib/env';
import { stateCookie, textResponse } from './_lib/oauth';

export async function onRequestGet({ request, env: rawEnv }: Ctx): Promise<Response> {
  const env = readEnv(rawEnv);
  if (!env) return textResponse(500, MISCONFIGURED);

  const state = b64urlEncode(crypto.getRandomValues(new Uint8Array(32)));
  const to = new URL('https://github.com/login/oauth/authorize');
  to.searchParams.set('client_id', env.GITHUB_CLIENT_ID);
  to.searchParams.set('redirect_uri', `${new URL(request.url).origin}/auth/callback`);
  // No scope: sign-in only needs to know who the account is.
  to.searchParams.set('state', state);
  return new Response(null, {
    status: 302,
    headers: { Location: to.toString(), 'Set-Cookie': stateCookie(state, 600), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
}
