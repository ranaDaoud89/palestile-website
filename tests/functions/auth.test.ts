import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { renderAuthResult } from '../../functions/_lib/auth-page';
import { onRequestGet } from '../../functions/auth';
import { verifySession } from '../../functions/_lib/session';
import { _resetJwksCache } from '../../functions/_lib/access';
import { TEAM, AUD, ISS, makeKey, signJwt } from './helpers';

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

describe('GET /auth', () => {
  const SECRET = 's'.repeat(40);
  const env = {
    CF_ACCESS_TEAM_DOMAIN: TEAM,
    CF_ACCESS_AUD: AUD,
    SESSION_SECRET: SECRET,
    GITHUB_TOKEN: 'test-bot-token-not-real',
    GITHUB_REPO: 'ranaDaoud89/palestile-website',
    CMS_ADMINS: 'owner@example.org',
  };
  let key: Awaited<ReturnType<typeof makeKey>>;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeAll(async () => {
    key = await makeKey('kid-auth');
  });
  beforeEach(() => {
    _resetJwksCache();
    fetchMock = vi.fn(async () => new Response(JSON.stringify({ keys: [key.jwk] }), { headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const req = (jwt?: string) =>
    new Request(`${ORIGIN}/auth?provider=github&site_id=palestile.test&scope=repo`, {
      headers: jwt ? { 'Cf-Access-Jwt-Assertion': jwt } : {},
    });
  const now = () => Math.floor(Date.now() / 1000);

  it('answers 401 without an Access assertion', async () => {
    const res = await onRequestGet({ request: req(), env } as never);
    expect(res.status).toBe(401);
  });

  it('answers 401 for an invalid assertion', async () => {
    const jwt = await signJwt({ iss: ISS, aud: ['other'], email: 'e@x.org', exp: now() + 60 }, key);
    const res = await onRequestGet({ request: req(jwt), env } as never);
    expect(res.status).toBe(401);
    expect(await res.text()).not.toContain('authorization:github');
  });

  it('issues an 8-hour session for a valid assertion', async () => {
    const jwt = await signJwt({ iss: ISS, aud: [AUD], email: 'Editor@Example.org', exp: now() + 60 }, key);
    const res = await onRequestGet({ request: req(jwt), env } as never);
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toMatch(/^text\/html/);
    expect(res.headers.get('Cache-Control')).toContain('no-store');
    const html = await res.text();
    expect(html).not.toContain(env.GITHUB_TOKEN);
    const { posted, dispatch } = runPopup(html);
    dispatch(ORIGIN);
    const token = JSON.parse(String(posted[1].data).slice('authorization:github:success:'.length)).token;
    expect(await verifySession(token, SECRET)).toEqual({ email: 'editor@example.org' });
    expect(await verifySession(token, SECRET, now() + 8 * 3600 - 30)).not.toBeNull();
    expect(await verifySession(token, SECRET, now() + 8 * 3600 + 30)).toBeNull();
  });

  it.each([
    ['SESSION_SECRET', 'short'],
    ['SESSION_SECRET', undefined],
    ['CF_ACCESS_TEAM_DOMAIN', undefined],
    ['CF_ACCESS_AUD', ''],
    ['GITHUB_TOKEN', undefined],
  ])('answers 500 when %s is %s', async (name, value) => {
    const jwt = await signJwt({ iss: ISS, aud: [AUD], email: 'e@x.org', exp: now() + 60 }, key);
    const res = await onRequestGet({ request: req(jwt), env: { ...env, [name]: value } } as never);
    expect(res.status).toBe(500);
    const body = await res.text();
    expect(body).not.toContain('authorization:github');
    expect(body).not.toContain(name);
  });
});
