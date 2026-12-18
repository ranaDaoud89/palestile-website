// GET /auth: turns the Cloudflare Access identity into a short CMS session for Decap.
import { verifyAccessJwt } from './_lib/access';
import { signSession, SESSION_TTL_SECONDS } from './_lib/session';
import { renderAuthResult } from './_lib/auth-page';
import { readEnv, MISCONFIGURED, type Ctx } from './_lib/env';

const textHeaders = { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' };

export async function onRequestGet({ request, env: rawEnv }: Ctx): Promise<Response> {
  const env = readEnv(rawEnv);
  if (!env) return new Response(MISCONFIGURED, { status: 500, headers: textHeaders });

  const jwt = request.headers.get('Cf-Access-Jwt-Assertion') ?? '';
  const identity = jwt ? await verifyAccessJwt(jwt, { teamDomain: env.CF_ACCESS_TEAM_DOMAIN, aud: env.CF_ACCESS_AUD }) : null;
  if (!identity) return new Response('Unauthorized', { status: 401, headers: textHeaders });

  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const token = await signSession({ email: identity.email, exp }, env.SESSION_SECRET);
  return new Response(renderAuthResult(token), {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
}
