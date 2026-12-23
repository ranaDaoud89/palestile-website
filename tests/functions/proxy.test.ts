import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { onRequest } from '../../functions/api/github/[[path]]';
import { signSession } from '../../functions/_lib/session';
import { blob, hex40, mainFiles, treeResponse, type TreeEntry } from './helpers';

const ORIGIN = 'https://palestile.test';
const BOT = 'test-bot-token-NOT-REAL-0123456789abcdef';
const SECRET = 'k'.repeat(40);
const REPO = 'ranaDaoud89/palestile-website';
const env = {
  GITHUB_CLIENT_ID: 'Iv1testclient',
  GITHUB_CLIENT_SECRET: 'test-client-secret-not-real',
  CMS_EDITORS: 'editor-user',
  SESSION_SECRET: SECRET,
  GITHUB_TOKEN: BOT,
  GITHUB_REPO: REPO,
  CMS_ADMINS: 'owner-user',
};
const API = `${ORIGIN}/api/github`;
const R = `${API}/repos/${REPO}`;
const SHA = 'c0ffee'.padEnd(40, '0');
type Call = { url: string; method: string; headers: Headers; body: string | null };
let calls: Call[];
let upstream: (c: Call) => Response | Promise<Response>;
let logSpies: Array<ReturnType<typeof vi.spyOn>>;

beforeEach(() => {
  calls = [];
  upstream = () => new Response(JSON.stringify({ ok: 1 }), { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8' } });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const r = new Request(input, init);
      const c: Call = { url: r.url, method: r.method, headers: r.headers, body: r.body ? await r.text() : null };
      calls.push(c);
      return upstream(c);
    }),
  );
  logSpies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
});

afterEach(() => {
  // The bot token must never be logged, whatever the test did.
  for (const spy of logSpies) {
    for (const args of spy.mock.calls) expect(JSON.stringify(args.map(String))).not.toContain(BOT);
  }
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const session = (login = 'editor-user', exp = Math.floor(Date.now() / 1000) + 3600) => signSession({ login, exp }, SECRET);

async function call(url: string, init: RequestInit & { token?: string | null; scheme?: string } = {}, e: Record<string, unknown> = env) {
  const headers = new Headers(init.headers);
  const token = init.token === undefined ? await session() : init.token;
  if (token !== null) headers.set('Authorization', `${init.scheme ?? 'token'} ${token}`);
  const request = new Request(url, { ...init, headers });
  return onRequest({ request, env: e } as never);
}

async function expectNoSecret(res: Response) {
  const text = await res.clone().text();
  expect(text).not.toContain(BOT);
  res.headers.forEach((v, k) => {
    expect(v).not.toContain(BOT);
    expect(k.toLowerCase()).not.toBe('set-cookie');
  });
}

describe('authentication', () => {
  it.each([
    ['no header', null],
    ['garbage', 'garbage'],
    ['forged signature', 'eyJlbWFpbCI6ImFkbWluQGV4YW1wbGUub3JnIiwiZXhwIjo5OTk5OTk5OTk5fQ.AAAA'],
  ])('answers 401 for %s and never calls GitHub', async (_n, token) => {
    const res = await call(`${R}/branches/main`, { token });
    expect(res.status).toBe(401);
    expect(calls).toHaveLength(0);
    await expectNoSecret(res);
  });

  it('answers 401 for an expired session and one signed with another secret', async () => {
    const expired = await session('editor-user', Math.floor(Date.now() / 1000) - 5);
    expect((await call(`${R}/branches/main`, { token: expired })).status).toBe(401);
    const other = await signSession({ login: 'owner-user', exp: Math.floor(Date.now() / 1000) + 60 }, 'z'.repeat(40));
    expect((await call(`${R}/pulls/1/merge`, { method: 'PUT', token: other, body: '{}' })).status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it('cuts off a live session once its account is removed from the lists', async () => {
    const res = await call(`${R}/branches/main`, {}, { ...env, CMS_EDITORS: 'someone-else' });
    expect(res.status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it('accepts the Bearer scheme too', async () => {
    const res = await call(`${R}/branches/main`, { scheme: 'Bearer' });
    expect(res.status).toBe(200);
  });
});

describe('GET /user', () => {
  it('answers with the editor identity, without calling GitHub', async () => {
    const res = await call(`${API}/user`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ login: 'editor-user', name: 'editor-user', email: '', avatar_url: '' });
    expect(calls).toHaveLength(0);
  });
});

describe('forwarding', () => {
  it('forwards an allowed read with the bot token and drops browser credentials', async () => {
    upstream = () => new Response('{"name":"main"}', { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', ETag: '"abc"' } });
    const res = await call(`${R}/branches/main?per_page=100`, {
      headers: { Accept: 'application/vnd.github.v3.raw', Cookie: 'CF_Authorization=secret-cookie', 'X-Forwarded-For': '1.2.3.4' },
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('{"name":"main"}');
    expect(res.headers.get('Content-Type')).toBe('application/json; charset=utf-8');
    expect(calls).toHaveLength(1);
    const c = calls[0];
    expect(c.url).toBe(`https://api.github.com/repos/${REPO}/branches/main?per_page=100`);
    expect(c.method).toBe('GET');
    expect(c.headers.get('Authorization')).toBe(`Bearer ${BOT}`);
    expect(c.headers.get('Accept')).toBe('application/vnd.github.v3.raw');
    expect(c.headers.get('User-Agent')).toBe('palestile-cms');
    expect(c.headers.get('Cookie')).toBeNull();
    expect(c.headers.get('X-Forwarded-For')).toBeNull();
  });

  it('passes upstream error statuses through', async () => {
    upstream = () => new Response('{"message":"Not Found"}', { status: 404, headers: { 'Content-Type': 'application/json' } });
    const res = await call(`${R}/branches/nope`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ message: 'Not Found' });
  });

  it('forwards encoded branch names as the checked, decoded path', async () => {
    upstream = fakeRepo({ branch: [...mainFiles(), blob('src/content/posts/2026-12-18-معرض.md')] });
    await call(`${R}/git/refs/heads/cms%2Fposts%2F2026-12-18-%D9%85%D8%B9%D8%B1%D8%B6`, { method: 'PATCH', body: JSON.stringify({ sha: SHA, force: true }) });
    const patch = calls.filter((c) => c.method === 'PATCH');
    expect(patch).toHaveLength(1);
    expect(decodeURIComponent(new URL(patch[0].url).pathname)).toBe(`/repos/${REPO}/git/refs/heads/cms/posts/2026-12-18-معرض`);
    expect(JSON.parse(patch[0].body!)).toEqual({ sha: SHA, force: true });
  });

  it('sends GitHub exactly the JSON it checked (duplicate keys cannot smuggle a path)', async () => {
    const raw = '{"base_tree":"b","tree":[{"path":"functions/auth.ts","mode":"100644","type":"blob","sha":"x"}],"tree":[{"path":"src/content/posts/a.md","mode":"100644","type":"blob","sha":"x"}]}';
    const res = await call(`${R}/git/trees`, { method: 'POST', body: raw });
    expect(res.status).toBe(200);
    expect(calls[0].body).not.toContain('functions/auth.ts');
    expect(calls[0].headers.get('Content-Type')).toMatch(/application\/json/);
  });

  it('only returns safe response headers and never the bot token', async () => {
    upstream = () =>
      new Response('{"sha":"abc"}', {
        status: 201,
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': 'gh=1',
          'X-OAuth-Scopes': 'repo',
          'X-Debug-Authorization': `Bearer ${BOT}`,
          Location: 'https://api.github.com/x',
        },
      });
    const res = await call(`${R}/git/blobs`, { method: 'POST', body: '{"content":"aGk=","encoding":"base64"}' });
    expect(res.status).toBe(201);
    await expectNoSecret(res);
    expect(res.headers.get('X-OAuth-Scopes')).toBeNull();
    expect(res.headers.get('Location')).toBeNull();
  });

  it('rewrites pagination links to this origin', async () => {
    upstream = () =>
      new Response('[]', {
        headers: {
          'Content-Type': 'application/json',
          Link: '<https://api.github.com/repositories/123/pulls?state=open&page=2>; rel="next", <https://evil.example/x>; rel="last"',
        },
      });
    const res = await call(`${R}/pulls?state=open`);
    expect(res.headers.get('Link')).toBe(`</api/github/repos/${REPO}/pulls?state=open&page=2>; rel="next"`);
  });

  it('answers 502 without details when GitHub cannot be reached', async () => {
    upstream = () => {
      throw new Error(`boom ${BOT}`);
    };
    const res = await call(`${R}/branches/main`);
    expect(res.status).toBe(502);
    await expectNoSecret(res);
  });
});

describe('policy enforcement', () => {
  it('denies writing main with 403 and does not call GitHub', async () => {
    const res = await call(`${R}/git/refs/heads/main`, { method: 'PATCH', body: '{"sha":"abc"}' });
    expect(res.status).toBe(403);
    expect(res.headers.get('Content-Type')).toMatch(/json/);
    expect(typeof (await res.json()).message).toBe('string');
    expect(calls).toHaveLength(0);
  });

  it('denies a tree touching code', async () => {
    const res = await call(`${R}/git/trees`, {
      method: 'POST',
      body: JSON.stringify({ base_tree: 'b', tree: [{ path: '.github/workflows/x.yml', mode: '100644', type: 'blob', sha: 'x' }] }),
    });
    expect(res.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('answers 404 for other repos and traversal', async () => {
    for (const url of [`${API}/repos/someone/else/branches/main`, `${R}/%2e%2e/%2e%2e/users/x`, `${R}/branches/%252e%252e`, `${API}/users/x`]) {
      expect((await call(url)).status).toBe(404);
    }
    expect(calls).toHaveLength(0);
  });

  it('denies an editor merge without calling GitHub', async () => {
    const res = await call(`${R}/pulls/5/merge`, { method: 'PUT', body: '{"sha":"abc"}' });
    expect(res.status).toBe(403);
    expect(calls).toHaveLength(0);
  });

  it('answers 400 for a write with a body that is not JSON', async () => {
    const res = await call(`${R}/git/blobs`, { method: 'POST', body: 'not json' });
    expect(res.status).toBe(400);
    expect(calls).toHaveLength(0);
  });
});

const compareResponse = (files: string[], extra: Record<string, unknown>[] = []) =>
  new Response(JSON.stringify({ status: 'ahead', files: [...files.map((filename) => ({ filename, status: 'modified' })), ...extra] }), {
    headers: { 'Content-Type': 'application/json' },
  });

describe('pull request head check (R6b)', () => {
  const prResponse = (headRef: string, baseRef = 'main') =>
    new Response(JSON.stringify({ number: 5, head: { ref: headRef, repo: { full_name: REPO } }, base: { ref: baseRef } }), {
      headers: { 'Content-Type': 'application/json' },
    });

  it('lets an admin merge a cms/* PR after checking it', async () => {
    upstream = (c) => (c.method === 'GET' ? prResponse('cms/posts/x') : new Response('{"merged":true}', { headers: { 'Content-Type': 'application/json' } }));
    const prev = upstream;
    upstream = (c) => (c.url.includes('/compare/') ? compareResponse(['src/content/posts/x.md']) : prev(c));
    const res = await call(`${R}/pulls/5/merge`, { method: 'PUT', body: `{"sha":"${SHA}","merge_method":"merge"}`, token: await session('Owner-User') });
    expect(res.status).toBe(200);
    expect(calls.map((c) => `${c.method} ${new URL(c.url).pathname}`)).toEqual([
      `GET /repos/${REPO}/pulls/5`,
      `GET /repos/${REPO}/compare/main...${SHA}`,
      `PUT /repos/${REPO}/pulls/5/merge`,
    ]);
    expect(calls[0].headers.get('Authorization')).toBe(`Bearer ${BOT}`);
  });

  it.each([
    ['PATCH', `/pulls/5`, '{"state":"closed"}'],
    ['PUT', `/issues/5/labels`, '{"labels":["decap-cms/pending_review"]}'],
    ['POST', `/issues/5/labels`, '{"labels":["decap-cms/draft"]}'],
    ['DELETE', `/issues/5/labels/decap-cms%2Fdraft`, undefined],
  ])('%s %s is 403 for a PR whose head is not cms/*, and the write is not forwarded', async (method, path, body) => {
    upstream = () => prResponse('feature/x');
    const res = await call(`${R}${path}`, { method, body });
    expect(res.status).toBe(403);
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('GET');
    expect(new URL(calls[0].url).pathname).toBe(`/repos/${REPO}/pulls/5`);
  });

  it('is 403 for a cms/* PR into another base, and when the PR does not exist', async () => {
    upstream = () => prResponse('cms/posts/x', 'develop');
    expect((await call(`${R}/pulls/5`, { method: 'PATCH', body: '{"state":"closed"}' })).status).toBe(403);
    upstream = () => new Response('{"message":"Not Found"}', { status: 404, headers: { 'Content-Type': 'application/json' } });
    expect((await call(`${R}/issues/5/labels`, { method: 'PUT', body: '{"labels":[]}' })).status).toBe(403);
    expect(calls.every((c) => c.method === 'GET')).toBe(true);
  });

  it('forwards the label write for a cms/* PR', async () => {
    upstream = (c) => (c.method === 'GET' ? prResponse('cms/posts/x') : new Response('[]', { headers: { 'Content-Type': 'application/json' } }));
    const res = await call(`${R}/issues/5/labels`, { method: 'PUT', body: '{"labels":["decap-cms/pending_publish"]}' });
    expect(res.status).toBe(200);
    expect(calls.map((c) => c.method)).toEqual(['GET', 'PUT']);
    expect(JSON.parse(calls[1].body!)).toEqual({ labels: ['decap-cms/pending_publish'] });
  });
});

describe('limits and configuration', () => {
  it('answers 413 for a body over the limit (declared or streamed)', async () => {
    const big = 'x'.repeat(6 * 1024 * 1024);
    const res = await call(`${R}/git/blobs`, { method: 'POST', body: JSON.stringify({ content: big, encoding: 'base64' }) });
    expect(res.status).toBe(413);
    const stream = new ReadableStream({
      start(c) {
        for (let i = 0; i < 7; i++) c.enqueue(new TextEncoder().encode('x'.repeat(1024 * 1024)));
        c.close();
      },
    });
    const res2 = await call(`${R}/git/blobs`, { method: 'POST', body: stream, duplex: 'half' } as RequestInit);
    expect(res2.status).toBe(413);
    expect(calls).toHaveLength(0);
  });

  it('accepts a body the size of a maximum image', async () => {
    const content = btoa('\x07'.repeat(1_500_000));
    const res = await call(`${R}/git/blobs`, { method: 'POST', body: JSON.stringify({ content, encoding: 'base64' }) });
    expect(res.status).toBe(200);
  });

  it.each([
    ['SESSION_SECRET', 'too-short'],
    ['SESSION_SECRET', undefined],
    ['GITHUB_TOKEN', undefined],
    ['GITHUB_TOKEN', ''],
    ['GITHUB_REPO', undefined],
    ['GITHUB_REPO', 'not a repo'],
    ['GITHUB_CLIENT_ID', undefined],
    ['GITHUB_CLIENT_SECRET', undefined],
  ])('answers 500 with a generic message when %s is %s', async (name, value) => {
    const res = await call(`${R}/branches/main`, {}, { ...env, [name]: value });
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain(name);
    expect(text).not.toContain(BOT);
    expect(calls).toHaveLength(0);
  });

  it('answers 500 when the session secret is missing even for a forged token (no bypass)', async () => {
    const res = await call(`${API}/user`, { token: 'x.y' }, { ...env, SESSION_SECRET: '' });
    expect(res.status).toBe(500);
  });
});

/**
 * A fake GitHub for the ref check: the branch commit SHA points at a tree built from `branch`,
 * main points at a tree built from `main`. Ref writes answer 201.
 */
function fakeRepo(o: {
  branch: TreeEntry[];
  main?: TreeEntry[];
  truncatedBranch?: boolean;
  truncatedMain?: boolean;
  commitStatus?: number;
  commitBody?: unknown;
}) {
  const BT = hex40('branch-tree');
  const MT = hex40('main-tree');
  const main = o.main ?? mainFiles();
  const j = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  return (c: Call): Response => {
    const u = new URL(c.url);
    const p = decodeURIComponent(u.pathname);
    if (c.method !== 'GET') return j({ ref: 'refs/heads/cms/x' }, 201);
    if (p === `/repos/${REPO}/git/commits/${SHA}`) {
      if (o.commitStatus && o.commitStatus !== 200) return j({ message: 'Not Found' }, o.commitStatus);
      return j(o.commitBody ?? { sha: SHA, tree: { sha: BT }, parents: [{ sha: hex40('old-main') }] });
    }
    if (p === `/repos/${REPO}/branches/main`) return j({ name: 'main', commit: { sha: hex40('main-commit'), commit: { tree: { sha: MT } } } });
    if (p === `/repos/${REPO}/git/trees/${BT}` && u.searchParams.get('recursive') === '1') return j(treeResponse(BT, o.branch, 'branch', o.truncatedBranch));
    if (p === `/repos/${REPO}/git/trees/${MT}` && u.searchParams.get('recursive') === '1') return j(treeResponse(MT, main, 'main', o.truncatedMain));
    return j({ message: 'Not Found' }, 404);
  };
}

describe('cms ref verification against main\'s full tree (C1)', () => {
  const create = () => call(`${R}/git/refs`, { method: 'POST', body: JSON.stringify({ ref: 'refs/heads/cms/posts/2026-12-18-معرض', sha: SHA }) });
  const update = () => call(`${R}/git/refs/heads/cms%2Fposts%2Fx`, { method: 'PATCH', body: JSON.stringify({ sha: SHA, force: true }) });
  const writes = () => calls.filter((c) => c.method !== 'GET');
  const MAIN = mainFiles();

  it('forwards a branch equal to main plus one new post, after reading both full trees with the bot token', async () => {
    upstream = fakeRepo({ branch: [...MAIN, blob('src/content/posts/2026-12-18-معرض-حالة-ذاتية.md'), blob('public/uploads/cms/صورة-البلاط.jpg')] });
    const res = await create();
    expect(res.status).toBe(201);
    const gets = calls.filter((c) => c.method === 'GET').map((c) => decodeURIComponent(new URL(c.url).pathname));
    expect(gets).toEqual(
      expect.arrayContaining([
        `/repos/${REPO}/git/commits/${SHA}`,
        `/repos/${REPO}/branches/main`,
        `/repos/${REPO}/git/trees/${hex40('branch-tree')}`,
        `/repos/${REPO}/git/trees/${hex40('main-tree')}`,
      ]),
    );
    expect(calls.every((c) => c.headers.get('Authorization') === `Bearer ${BOT}`)).toBe(true);
    expect(writes().map((c) => c.method)).toEqual(['POST']);
  });

  it.each([
    ['create', create],
    ['update', update],
  ])('old-parent attack (%s): a branch carrying functions/leak.ts is refused, not forwarded', async (_n, fn) => {
    upstream = fakeRepo({ branch: [...MAIN, blob('src/content/posts/a.md'), blob('functions/leak.ts')] });
    expect((await fn()).status).toBe(403);
    expect(writes()).toHaveLength(0);
  });

  it('old-parent attack: an old proxy file that differs from main is refused', async () => {
    upstream = fakeRepo({
      branch: [...MAIN.map((f) => (f.path === 'functions/api/github/[[path]].ts' ? blob(f.path, '693d725') : f)), blob('src/content/posts/a.md')],
    });
    expect((await update()).status).toBe(403);
    expect(writes()).toHaveLength(0);
  });

  it('allows a branch that deletes a marker (allowlisted path)', async () => {
    upstream = fakeRepo({ branch: MAIN.filter((f) => f.path !== 'src/content/markers/1.json') });
    expect((await update()).status).toBe(201);
  });

  it.each([
    ['deletes package.json', MAIN.filter((f) => f.path !== 'package.json')],
    ['modifies functions/', MAIN.map((f) => (f.path === 'functions/auth.ts' ? blob(f.path, 'evil') : f))],
    ['adds a symlink post', [...MAIN, blob('src/content/posts/l.md', 'v1', '120000')]],
    ['adds a submodule', [...MAIN, { path: 'src/content/posts/s.md', mode: '160000', type: 'commit', sha: hex40('s') }]],
  ])('refuses a branch that %s', async (_n, branch) => {
    upstream = fakeRepo({ branch });
    expect((await create()).status).toBe(403);
    expect(writes()).toHaveLength(0);
  });

  it('forwards when main has advanced with content the branch lacks', async () => {
    upstream = fakeRepo({ branch: [...MAIN, blob('src/content/posts/new.md')], main: [...MAIN, blob('src/content/articles/99.json')] });
    expect((await update()).status).toBe(201);
  });

  it('refuses when main has advanced with a non-content change the branch lacks', async () => {
    upstream = fakeRepo({ branch: MAIN, main: MAIN.map((f) => (f.path === 'astro.config.mjs' ? blob(f.path, 'v2') : f)) });
    expect((await update()).status).toBe(403);
    expect(writes()).toHaveLength(0);
  });

  it.each([
    ['branch tree truncated', { truncatedBranch: true }],
    ['main tree truncated', { truncatedMain: true }],
    ['commit lookup fails', { commitStatus: 404 }],
    ['commit lookup errors', { commitStatus: 500 }],
    ['sha is not a commit', { commitBody: { sha: SHA, type: 'blob', content: 'x' } }],
    ['commit tree id malformed', { commitBody: { sha: SHA, tree: { sha: '../x' } } }],
    ['commit answer is for another sha', { commitBody: { sha: hex40('other'), tree: { sha: hex40('branch-tree') } } }],
  ])('refuses when %s', async (_n, extra) => {
    upstream = fakeRepo({ branch: MAIN, ...extra });
    expect((await create()).status).toBe(403);
    expect(writes()).toHaveLength(0);
  });

  it('refuses when GitHub cannot be reached', async () => {
    upstream = () => {
      throw new Error('network');
    };
    const res = await update();
    expect([403, 502]).toContain(res.status);
    expect(writes()).toHaveLength(0);
  });

  it('does not need the tree check to delete a cms branch', async () => {
    upstream = () => new Response(null, { status: 204 });
    const res = await call(`${R}/git/refs/heads/cms%2Fposts%2Fx`, { method: 'DELETE' });
    expect(res.status).toBe(204);
    expect(calls.map((c) => c.method)).toEqual(['DELETE']);
  });
});

describe('publish checks the diff GitHub will squash (I1)', () => {
  const prResponse = () =>
    new Response(JSON.stringify({ number: 5, head: { ref: 'cms/posts/x', repo: { full_name: REPO } }, base: { ref: 'main' } }), {
      headers: { 'Content-Type': 'application/json' },
    });
  const merged = () => new Response('{"merged":true}', { headers: { 'Content-Type': 'application/json' } });
  const admin = () => session('owner-user');
  const mergeBody = (sha = SHA) => JSON.stringify({ commit_message: 'Automatically generated. Merged on Decap CMS.', sha, merge_method: 'squash' });
  const route = (compare: () => Response) => (c: Call) =>
    c.method !== 'GET' ? merged() : c.url.includes('/compare/') ? compare() : prResponse();

  it('old-parent attack: the compare brings back a deleted code file, so the merge is refused and not forwarded', async () => {
    upstream = route(() => compareResponse(['src/content/posts/x.md', 'functions/api/debug.ts']));
    const res = await call(`${R}/pulls/5/merge`, { method: 'PUT', body: mergeBody(), token: await admin() });
    expect(res.status).toBe(403);
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    const cmp = calls.find((c) => c.url.includes('/compare/'))!;
    expect(cmp.url).toBe(`https://api.github.com/repos/${REPO}/compare/main...${SHA}`);
    expect(cmp.headers.get('Authorization')).toBe(`Bearer ${BOT}`);
  });

  it('refuses a rename whose old name is outside the content folders', async () => {
    upstream = route(() => compareResponse([], [{ filename: 'src/content/posts/x.md', previous_filename: 'functions/auth.ts', status: 'renamed' }]));
    expect((await call(`${R}/pulls/5/merge`, { method: 'PUT', body: mergeBody(), token: await admin() })).status).toBe(403);
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
  });

  it('forwards an allowlisted-only diff with the same sha it checked, as a squash merge', async () => {
    upstream = route(() => compareResponse(['src/content/posts/x.md', 'public/uploads/cms/a.jpg']));
    const res = await call(`${R}/pulls/5/merge`, { method: 'PUT', body: mergeBody(), token: await admin() });
    expect(res.status).toBe(200);
    const put = calls.find((c) => c.method === 'PUT')!;
    expect(JSON.parse(put.body!)).toEqual({ commit_message: 'Automatically generated. Merged on Decap CMS.', sha: SHA, merge_method: 'squash' });
  });

  it('forces merge_method squash even if the browser asks for another (M2)', async () => {
    upstream = route(() => compareResponse(['src/content/posts/x.md']));
    const body = JSON.stringify({ sha: SHA, commit_message: 'm', merge_method: 'merge' });
    expect((await call(`${R}/pulls/5/merge`, { method: 'PUT', body, token: await admin() })).status).toBe(200);
    expect(JSON.parse(calls.find((c) => c.method === 'PUT')!.body!)).toEqual({ sha: SHA, commit_message: 'm', merge_method: 'squash' });
  });

  it.each([
    ['a truncated file list', () => compareResponse(Array.from({ length: 300 }, (_, i) => `src/content/posts/${i}.md`))],
    ['a failed compare', () => new Response('{"message":"Not Found"}', { status: 404, headers: { 'Content-Type': 'application/json' } })],
    ['a malformed compare', () => new Response('{"files":"nope"}', { headers: { 'Content-Type': 'application/json' } })],
    ['a body that is not JSON', () => new Response('<html>', { headers: { 'Content-Type': 'text/html' } })],
  ])('refuses with 403 on %s', async (_n, compare) => {
    upstream = route(compare);
    expect((await call(`${R}/pulls/5/merge`, { method: 'PUT', body: mergeBody(), token: await admin() })).status).toBe(403);
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
  });

  it('refuses a merge without a full sha before calling GitHub', async () => {
    upstream = route(() => compareResponse(['src/content/posts/x.md']));
    for (const body of ['{}', '{"sha":"abc"}', JSON.stringify({ sha: `${SHA.slice(0, 39)}/` })]) {
      expect((await call(`${R}/pulls/5/merge`, { method: 'PUT', body, token: await admin() })).status).toBe(403);
    }
    expect(calls).toHaveLength(0);
  });

  it('still refuses an editor, without calling GitHub', async () => {
    upstream = route(() => compareResponse(['src/content/posts/x.md']));
    expect((await call(`${R}/pulls/5/merge`, { method: 'PUT', body: mergeBody() })).status).toBe(403);
    expect(calls).toHaveLength(0);
  });
});

describe('query strings (M1)', () => {
  it('drops the query string on writes and keeps it on reads', async () => {
    await call(`${R}/git/blobs?evil=1`, { method: 'POST', body: '{"content":"x","encoding":"utf-8"}' });
    expect(calls[0].url).toBe(`https://api.github.com/repos/${REPO}/git/blobs`);
    await call(`${R}/contents/src?ref=main`);
    expect(calls[1].url).toBe(`https://api.github.com/repos/${REPO}/contents/src?ref=main`);
  });
});
