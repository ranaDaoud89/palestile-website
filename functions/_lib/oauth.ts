// The GitHub side of the CMS sign-in. The user's GitHub token is read once and revoked here;
// it is never sent to the browser.
import { isPlainObject } from './encoding';
import type { Env } from './env';

const COOKIE = '__Host-cms_state';
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const USER_AGENT = 'palestile-cms';

export function stateCookie(value: string, maxAge: number): string {
  return `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

export function readStateCookie(request: Request): string | null {
  for (const part of (request.headers.get('Cookie') ?? '').split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === COOKIE) return value.join('=') || null;
  }
  return null;
}

export function textResponse(status: number, text: string, extra: Record<string, string> = {}): Response {
  return new Response(text, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extra },
  });
}

/**
 * GitHub keeps at most ten tokens per user, app and scope, and drops an older one past that.
 * GITHUB_TOKEN may belong to the same app, so every sign-in token is removed once used.
 * This deletes that one token; deleting the "grant" would revoke GITHUB_TOKEN too.
 */
async function revoke(env: Env, accessToken: string): Promise<void> {
  try {
    const res = await fetch(`https://api.github.com/applications/${env.GITHUB_CLIENT_ID}/token`, {
      method: 'DELETE',
      headers: {
        Authorization: 'Basic ' + btoa(`${env.GITHUB_CLIENT_ID}:${env.GITHUB_CLIENT_SECRET}`),
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT,
      },
      body: JSON.stringify({ access_token: accessToken }),
    });
    if (res.status !== 204) console.error('cms sign-in: could not revoke the sign-in token');
  } catch {
    console.error('cms sign-in: could not revoke the sign-in token');
  }
}

/** Trades the one-time code for the account's username; null if GitHub refuses. Throws if unreachable. */
export async function githubLogin(env: Env, code: string, redirectUri: string): Promise<string | null> {
  const exchange = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': USER_AGENT },
    body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code, redirect_uri: redirectUri }),
  });
  const answer: unknown = await exchange.json().catch(() => null);
  const token = isPlainObject(answer) ? answer.access_token : undefined;
  if (typeof token !== 'string' || token === '') return null;
  try {
    const res = await fetch('https://api.github.com/user', {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': USER_AGENT },
    });
    const user: unknown = res.status === 200 ? await res.json().catch(() => null) : null;
    const login = isPlainObject(user) ? user.login : undefined;
    return typeof login === 'string' && LOGIN.test(login) ? login : null;
  } finally {
    await revoke(env, token);
  }
}
