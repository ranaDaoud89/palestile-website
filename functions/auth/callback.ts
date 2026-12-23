// GET /auth/callback: GitHub sends the editor back here. A listed account gets a CMS session.
import { isEditor } from '../_lib/policy';
import { signSession, SESSION_TTL_SECONDS } from '../_lib/session';
import { renderAuthResult } from '../_lib/auth-page';
import { readEnv, MISCONFIGURED, type Ctx } from '../_lib/env';
import { githubLogin, readStateCookie, stateCookie, textResponse } from '../_lib/oauth';

const done = (status: number, text: string) => textResponse(status, text, { 'Set-Cookie': stateCookie('', 0) });

export async function onRequestGet({ request, env: rawEnv }: Ctx): Promise<Response> {
  const env = readEnv(rawEnv);
  if (!env) return textResponse(500, MISCONFIGURED);

  const url = new URL(request.url);
  const state = url.searchParams.get('state');
  const code = url.searchParams.get('code');
  // The state must match the cookie set by /auth, so a link from elsewhere cannot sign anyone in.
  if (!state || state !== readStateCookie(request) || !code) return done(400, 'انتهت محاولة الدخول. ارجعي لصفحة /admin/ وجرّبي من جديد.');

  let login: string | null;
  try {
    login = await githubLogin(env, code, `${url.origin}/auth/callback`);
  } catch {
    console.error('cms sign-in: GitHub request failed');
    return done(502, 'تعذّر الوصول إلى GitHub. جرّبي بعد قليل.');
  }
  if (!login) return done(401, 'GitHub رفض تسجيل الدخول. ارجعي لصفحة /admin/ وجرّبي من جديد.');
  if (!isEditor(login, env)) return done(403, `الحساب ${login} ما إله صلاحية على لوحة التحرير.`);

  const exp = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const token = await signSession({ login: login.toLowerCase(), exp }, env.SESSION_SECRET);
  return new Response(renderAuthResult(token), {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Set-Cookie': stateCookie('', 0),
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    },
  });
}
