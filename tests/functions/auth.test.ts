import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderAuthResult } from '../../functions/_lib/auth-page';
import { onRequestGet as start } from '../../functions/auth';
import { onRequestGet as callback } from '../../functions/auth/callback';
import { verifySession } from '../../functions/_lib/session';

const ORIGIN = 'https://palestile.test';

function scriptOf(html: string): string {
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('no inline script');
  return m[1];
}

/** Runs the page script against a fake popup window and returns what it posted. */
function runPopup(html: string, opts: { opener?: boolean } = {}) {
  const posted: Array<{ data: unknown; target: string }> = [];
  const listeners: Array<(e: { origin: string; data: unknown; source: unknown }) => void> = [];
  const opener = opts.opener === false ? null : { postMessage: (data: unknown, target: string) => posted.push({ data, target }) };
  const win = {
    location: { origin: ORIGIN },
    opener,
    addEventListener: (_t: string, fn: (e: { origin: string; data: unknown; source: unknown }) => void) => listeners.push(fn),
    removeEventListener: (_t: string, fn: unknown) => {
      const i = listeners.indexOf(fn as never);
      if (i >= 0) listeners.splice(i, 1);
    },
    close: () => {},
  };
  const doc = { body: { textContent: '' } };
  new Function('window', 'document', scriptOf(html))(win, doc);
  const dispatch = (origin: string, data: unknown = 'authorizing:github', source: unknown = opener) =>
    [...listeners].forEach((fn) => fn({ origin, data, source }));
  return { posted, dispatch, doc };
}

describe('renderAuthResult', () => {
  it('follows the Decap popup handshake, same origin only', () => {
    const { posted, dispatch } = runPopup(renderAuthResult('tok.en'));
    expect(posted).toEqual([{ data: 'authorizing:github', target: ORIGIN }]);

    dispatch('https://evil.example');
    expect(posted).toHaveLength(1);

    dispatch(ORIGIN, 'authorizing:github', { postMessage() {} });
    expect(posted).toHaveLength(1);

    dispatch(ORIGIN);
    expect(posted).toHaveLength(2);
    expect(posted[1].target).toBe(ORIGIN);
    const msg = String(posted[1].data);
    expect(msg.startsWith('authorization:github:success:')).toBe(true);
    expect(JSON.parse(msg.slice('authorization:github:success:'.length))).toEqual({ token: 'tok.en', provider: 'github' });

    dispatch(ORIGIN);
    expect(posted).toHaveLength(2);
  });

  it('checks event.origin and never uses a wildcard target', () => {
    const html = renderAuthResult('abc.def');
    expect(html).toContain('event.origin');
    expect(html).toContain('window.location.origin');
    expect(html).not.toContain("'*'");
    expect(html).not.toContain('"*"');
  });

  it('escapes the token for a script context', () => {
    const evil = '</script><script>alert(1)</script>\u2028"\'\\';
    const html = renderAuthResult(evil);
    expect(html).not.toContain('</script><script>');
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(html).toContain('\\u003c/script');
    const { posted, dispatch } = runPopup(html);
    dispatch(ORIGIN);
    expect(JSON.parse(String(posted[1].data).slice('authorization:github:success:'.length)).token).toBe(evil);
  });

  it('does nothing harmful without an opener', () => {
    const { posted, doc } = runPopup(renderAuthResult('x.y'), { opener: false });
    expect(posted).toHaveLength(0);
    expect(doc.body.textContent).not.toBe('');
  });
});

const SECRET = 's'.repeat(40);
const env = {
  GITHUB_CLIENT_ID: 'Iv1testclient',
  GITHUB_CLIENT_SECRET: 'test-client-secret-not-real',
  SESSION_SECRET: SECRET,
  GITHUB_TOKEN: 'test-bot-token-not-real',
  GITHUB_REPO: 'ranaDaoud89/palestile-website',
  CMS_ADMINS: 'owner-user',
  CMS_EDITORS: 'Editor-User',
};
const USER_TOKEN = 'gho_test-user-token-not-real';
const now = () => Math.floor(Date.now() / 1000);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let calls: Array<{ url: string; init: RequestInit }>;
let github: { login: unknown; tokenBody: unknown; userStatus: number };

beforeEach(() => {
  calls = [];
  github = { login: 'editor-user', tokenBody: { access_token: USER_TOKEN }, userStatus: 200 };
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    if (String(url) === 'https://github.com/login/oauth/access_token') return json(github.tokenBody);
    if (String(url) === 'https://api.github.com/user') return json({ login: github.login }, github.userStatus);
    return new Response(null, { status: 204 });
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe('GET /auth', () => {
  const run = (e: unknown = env) => start({ request: new Request(`${ORIGIN}/auth?provider=github&scope=repo`), env: e } as never);

  it('sends the visitor to GitHub with a state bound to a cookie and no scope', async () => {
    const res = await run();
    expect(res.status).toBe(302);
    const to = new URL(res.headers.get('Location')!);
    expect(to.origin + to.pathname).toBe('https://github.com/login/oauth/authorize');
    expect(to.searchParams.get('client_id')).toBe(env.GITHUB_CLIENT_ID);
    expect(to.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/auth/callback`);
    expect(to.searchParams.has('scope')).toBe(false);
    const state = to.searchParams.get('state')!;
    expect(state.length).toBeGreaterThanOrEqual(32);
    const cookie = res.headers.get('Set-Cookie')!;
    expect(cookie).toContain(`__Host-cms_state=${state};`);
    for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=600']) expect(cookie).toContain(flag);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    expect(res.headers.get('Location')).not.toContain(env.GITHUB_CLIENT_SECRET);
  });

  it('uses a new state every time', async () => {
    const a = new URL((await run()).headers.get('Location')!).searchParams.get('state');
    const b = new URL((await run()).headers.get('Location')!).searchParams.get('state');
    expect(a).not.toBe(b);
  });

  it.each(['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'SESSION_SECRET', 'GITHUB_TOKEN', 'GITHUB_REPO'])('answers 500 without %s', async (name) => {
    const res = await run({ ...env, [name]: undefined });
    expect(res.status).toBe(500);
  });
});

describe('GET /auth/callback', () => {
  const run = (query = 'code=abc&state=xyz', cookie: string | null = '__Host-cms_state=xyz', e: unknown = env) =>
    callback({ request: new Request(`${ORIGIN}/auth/callback?${query}`, { headers: cookie ? { Cookie: cookie } : {} }), env: e } as never);
  const tokenFrom = (html: string) => {
    const { posted, dispatch } = runPopup(html);
    dispatch(ORIGIN);
    return JSON.parse(String(posted[1].data).slice('authorization:github:success:'.length)).token as string;
  };

  it('issues an 8-hour session to a listed editor', async () => {
    const res = await run('code=abc&state=xyz', 'other=1; __Host-cms_state=xyz');
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toMatch(/^text\/html/);
    expect(res.headers.get('Set-Cookie')).toContain('Max-Age=0');
    const html = await res.text();
    for (const secret of [USER_TOKEN, env.GITHUB_TOKEN, env.GITHUB_CLIENT_SECRET]) expect(html).not.toContain(secret);
    const token = tokenFrom(html);
    expect(await verifySession(token, SECRET)).toEqual({ login: 'editor-user' });
    expect(await verifySession(token, SECRET, now() + 8 * 3600 + 30)).toBeNull();
  });

  it('lets an admin in without also listing them as editor', async () => {
    github.login = 'Owner-User';
    expect((await run()).status).toBe(200);
  });

  it('revokes only the sign-in token, never the whole authorization', async () => {
    await run();
    const revoke = calls.find((c) => c.init.method === 'DELETE')!;
    expect(revoke.url).toBe(`https://api.github.com/applications/${env.GITHUB_CLIENT_ID}/token`);
    expect(JSON.parse(String(revoke.init.body))).toEqual({ access_token: USER_TOKEN });
    expect(new Headers(revoke.init.headers).get('Authorization')).toBe('Basic ' + btoa(`${env.GITHUB_CLIENT_ID}:${env.GITHUB_CLIENT_SECRET}`));
    expect(calls.some((c) => c.url.includes('/grant'))).toBe(false);
  });

  it('refuses a GitHub account that is not listed, and still revokes its token', async () => {
    github.login = 'stranger';
    const res = await run();
    expect(res.status).toBe(403);
    expect(res.headers.get('Content-Type')).toMatch(/^text\/plain/);
    expect(await res.text()).not.toContain('authorization:github');
    expect(calls.some((c) => c.init.method === 'DELETE')).toBe(true);
  });

  it('lets nobody in when both lists are empty', async () => {
    expect((await run(undefined, undefined, { ...env, CMS_ADMINS: '', CMS_EDITORS: undefined })).status).toBe(403);
  });

  it.each([
    ['no state cookie', 'code=abc&state=xyz', null],
    ['a different state', 'code=abc&state=other', '__Host-cms_state=xyz'],
    ['no state in the address', 'code=abc', '__Host-cms_state=xyz'],
    ['empty state on both sides', 'code=abc&state=', '__Host-cms_state='],
    ['no code', 'state=xyz', '__Host-cms_state=xyz'],
  ])('refuses %s without calling GitHub', async (_n, query, cookie) => {
    const res = await run(query, cookie);
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });

  it('refuses a code GitHub rejects', async () => {
    github.tokenBody = { error: 'bad_verification_code' };
    const res = await run();
    expect(res.status).toBe(401);
    expect(calls).toHaveLength(1);
  });

  it.each([[500, 'editor-user'], [200, undefined], [200, 'bad login!']])('refuses user answer %s %s', async (status, login) => {
    github.userStatus = status as number;
    github.login = login;
    expect((await run()).status).toBe(401);
    expect(calls.some((c) => c.init.method === 'DELETE')).toBe(true);
  });

  it('answers 502 when GitHub is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('down'); }));
    expect((await run()).status).toBe(502);
  });
});
