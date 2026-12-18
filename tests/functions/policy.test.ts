import { describe, it, expect } from 'vitest';
import { decide, normalizeApiPath, prNumberToCheck, isCmsPullRequest, isAllowedContentPath, refShaToVerify, isAllowedTreeDiff, isAllowedCompare, mergeBody } from '../../functions/_lib/policy';
import { blob, mainFiles, treeResponse, hex40 } from './helpers';

const SHA = 'a'.repeat(40);

const env = { GITHUB_REPO: 'ranaDaoud89/palestile-website', CMS_ADMINS: ' Owner@Example.org , second@example.org' };
const editor = { email: 'editor@example.org' };
const admin = { email: 'owner@example.org' };
const R = 'repos/ranaDaoud89/palestile-website';

const ok = (method: string, path: string, body?: unknown, user = editor) => decide({ method, path, body }, user, env);

describe('decide: reads', () => {
  it.each([
    R,
    `${R}/contents/src/content/markers/x.json`,
    `${R}/git/blobs/abc123`,
    `${R}/git/trees/main:src/content/posts`,
    `${R}/git/commits/abc`,
    `${R}/git/refs/heads/cms/posts/x`,
    `${R}/git/refs/meta/_decap_cms`,
    `${R}/branches/main`,
    `${R}/branches/cms/posts/2026-12-18-معرض`,
    `${R}/pulls`,
    `${R}/pulls/12/commits`,
    `${R}/commits`,
    `${R}/commits/abc/status`,
    `${R}/compare/main...ranaDaoud89:cms/posts/x`,
    `${R}/issues`,
    `${R}/issues/3/labels`,
    'repos/RANADAOUD89/Palestile-Website/branches/main',
    'user',
    '/user',
  ])('allows GET %s', (path) => {
    expect(ok('GET', path)).toEqual({ ok: true });
  });

  it('only GET is a read (HEAD/OPTIONS are not allowed)', () => {
    expect(ok('HEAD', `${R}/branches/main`)).toMatchObject({ ok: false, status: 403 });
    expect(ok('OPTIONS', `${R}/branches/main`)).toMatchObject({ ok: false, status: 403 });
  });
});

describe('decide: repo scope and traversal', () => {
  it.each([
    'repos/someone/else/contents/x',
    'repos/ranaDaoud89/palestile-website-fork/branches/main',
    'repos/ranaDaoud89',
    'users/somebot',
    'orgs/x',
    'graphql',
    'user/repos',
    `${R}/../other/branches/main`,
    `${R}/git/refs/heads/cms/../main`,
    `${R}/./branches/main`,
    `${R}//branches/main`,
    `${R}/branches/a\\b`,
    `${R}/branches/%2e%2e`,
    '',
  ])('answers 404 for %s', (path) => {
    expect(ok('GET', path)).toMatchObject({ ok: false, status: 404 });
    expect(ok('POST', path, {})).toMatchObject({ ok: false, status: 404 });
  });
});

describe('decide: git objects', () => {
  it('allows creating blobs and commits', () => {
    expect(ok('POST', `${R}/git/blobs`, { content: 'aGk=', encoding: 'base64' })).toEqual({ ok: true });
    expect(ok('POST', `${R}/git/commits`, { message: 'm', tree: 't', parents: ['p'] })).toEqual({ ok: true });
  });

  const entry = (path: unknown, extra: Record<string, unknown> = {}) => ({ path, mode: '100644', type: 'blob', sha: 'abc', ...extra });

  it('allows trees whose entries are all content or CMS uploads', () => {
    const body = {
      base_tree: 'base',
      tree: [
        entry('src/content/posts/2026-12-18-معرض.md'),
        entry('src/content/markers/x.json'),
        entry('src/content/articles/y.json', { sha: null }),
        entry('public/uploads/cms/photo.jpg'),
        entry('public/uploads/cms/بلاط-قديم.JPEG'),
        entry('src/content/posts/2026-12-18-معرض-حالة-ذاتية.md'),
        entry('src/content/markers/بيت-الشرفة.json'),
      ],
    };
    expect(ok('POST', `${R}/git/trees`, body)).toEqual({ ok: true });
  });

  it.each([
    'functions/auth.ts',
    '.github/workflows/x.yml',
    'src/content/functions/leak.ts',
    'src/content/package.json',
    'src/content/pages/about.md',
    'src/content/posts/sub/a.md',
    'src/content/posts/a.json',
    'src/content/markers/a.md',
    'src/content/markers/x/y.json',
    'src/content/posts/.md',
    'public/uploads/cms/x.svg',
    'public/uploads/cms/x.html',
    'public/uploads/cms/_headers',
    'public/uploads/cms/sub/x.jpg',
    'public/uploads/cms/x.jpg.html',
    'Src/content/posts/a.md',
    'public/admin/config.yml',
    'src/content.config.ts',
    'src/contentx/a.md',
    'public/uploads/other.jpg',
    'public/uploads/cms',
    '/src/content/posts/a.md',
    'src/content/../../functions/auth.ts',
    'src/content/posts/./a.md',
    'src/content//a.md',
    'public/uploads/cms/..',
    'src\\content\\a.md',
    '',
    42,
  ])('forbids a tree entry at %s', (path) => {
    expect(ok('POST', `${R}/git/trees`, { base_tree: 'b', tree: [entry('src/content/posts/ok.md'), entry(path)] })).toMatchObject({
      ok: false,
      status: 403,
    });
  });

  it('forbids non-file tree entries (symlinks, submodules, subtrees)', () => {
    for (const extra of [{ mode: '120000' }, { mode: '160000', type: 'commit' }, { mode: '040000', type: 'tree' }, { type: 'tree' }]) {
      expect(ok('POST', `${R}/git/trees`, { tree: [entry('src/content/posts/a.md', extra)] })).toMatchObject({ ok: false, status: 403 });
    }
  });

  it('forbids trees with a missing or malformed tree list', () => {
    for (const body of [undefined, {}, { tree: 'x' }, { tree: [] }, { tree: [null] }, null]) {
      expect(ok('POST', `${R}/git/trees`, body)).toMatchObject({ ok: false, status: 403 });
    }
  });
});

describe('decide: refs', () => {
  it('allows creating and updating cms/* branches', () => {
    expect(ok('POST', `${R}/git/refs`, { ref: 'refs/heads/cms/posts/2026-12-18-x', sha: SHA })).toEqual({ ok: true });
    expect(ok('PATCH', `${R}/git/refs/heads/cms/posts/2026-12-18-x`, { sha: SHA, force: true })).toEqual({ ok: true });
  });

  it('forbids writing main or other branches and tags', () => {
    expect(ok('PATCH', `${R}/git/refs/heads/main`, { sha: 'abc' })).toMatchObject({ ok: false, status: 403 });
    expect(ok('PATCH', `${R}/git/refs/heads/main`, { sha: 'abc' }, admin)).toMatchObject({ ok: false, status: 403 });
    for (const ref of ['refs/heads/main', 'refs/heads/cms', 'refs/heads/cms/', 'refs/heads/cmsx/a', 'refs/tags/cms/a', 'refs/meta/_decap_cms', 'refs/heads/cms_123/posts/x', 'refs/heads/cms/../main']) {
      expect(ok('POST', `${R}/git/refs`, { ref, sha: 'abc' })).toMatchObject({ ok: false, status: expect.any(Number) });
    }
    expect(ok('POST', `${R}/git/refs`, { sha: 'abc' })).toMatchObject({ ok: false, status: 403 });
    expect(ok('PATCH', `${R}/git/refs/heads/cms`, { sha: 'abc' })).toMatchObject({ ok: false, status: 403 });
    expect(ok('PATCH', `${R}/git/refs/tags/cms/x`, { sha: 'abc' })).toMatchObject({ ok: false, status: 403 });
  });

  it('allows deleting only cms/* branches', () => {
    expect(ok('DELETE', `${R}/git/refs/heads/cms/posts/x`)).toEqual({ ok: true });
    expect(ok('DELETE', `${R}/git/refs/heads/main`)).toMatchObject({ ok: false, status: 403 });
    expect(ok('DELETE', `${R}/git/refs/heads/feature`)).toMatchObject({ ok: false, status: 403 });
    expect(ok('DELETE', `${R}/git/refs/tags/v1`)).toMatchObject({ ok: false, status: 403 });
  });
});

describe('decide: pull requests', () => {
  it('allows opening a PR from cms/* into main (with or without owner prefix)', () => {
    expect(ok('POST', `${R}/pulls`, { title: 't', head: 'ranaDaoud89:cms/posts/x', base: 'main' })).toEqual({ ok: true });
    expect(ok('POST', `${R}/pulls`, { title: 't', head: 'RanaDaoud89:cms/posts/x', base: 'main' })).toEqual({ ok: true });
    expect(ok('POST', `${R}/pulls`, { title: 't', head: 'cms/markers/y', base: 'main' })).toEqual({ ok: true });
  });

  it('forbids any other head or base', () => {
    for (const [head, base] of [
      ['feature', 'main'],
      ['ranaDaoud89:feature', 'main'],
      ['someone:cms/posts/x', 'main'],
      ['cms/', 'main'],
      ['cms/posts/x', 'develop'],
      ['cms/posts/x', undefined],
      [undefined, 'main'],
    ]) {
      expect(ok('POST', `${R}/pulls`, { title: 't', head, base })).toMatchObject({ ok: false, status: 403 });
    }
  });

  it('allows closing a PR, nothing else via PATCH', () => {
    expect(ok('PATCH', `${R}/pulls/7`, { state: 'closed' })).toEqual({ ok: true });
    expect(ok('PATCH', `${R}/pulls/7`, { state: 'open' })).toMatchObject({ ok: false, status: 403 });
    expect(ok('PATCH', `${R}/pulls/7`, { state: 'closed', base: 'other' })).toMatchObject({ ok: false, status: 403 });
    expect(ok('PATCH', `${R}/pulls/7`, { title: 'x' })).toMatchObject({ ok: false, status: 403 });
    expect(ok('PATCH', `${R}/pulls/abc`, { state: 'closed' })).toMatchObject({ ok: false });
  });

  it('accepts the exact squash-merge body Decap 3.20.0 sends (squash_merges: true)', () => {
    const body = { commit_message: 'Automatically generated. Merged on Decap CMS.', sha: 'a'.repeat(40), merge_method: 'squash' };
    expect(ok('PUT', `${R}/pulls/7/merge`, body, admin)).toEqual({ ok: true });
    expect(ok('PUT', `${R}/pulls/7/merge`, body)).toMatchObject({ ok: false, status: 403 });
  });

  it('allows merging only for admins', () => {
    const body = { commit_message: 'm', sha: SHA, merge_method: 'merge' };
    expect(ok('PUT', `${R}/pulls/7/merge`, body)).toMatchObject({ ok: false, status: 403 });
    expect(ok('PUT', `${R}/pulls/7/merge`, body, admin)).toEqual({ ok: true });
    expect(ok('PUT', `${R}/pulls/7/merge`, body, { email: 'SECOND@example.org' })).toEqual({ ok: true });
    expect(decide({ method: 'PUT', path: `${R}/pulls/7/merge`, body }, admin, { ...env, CMS_ADMINS: '' })).toMatchObject({ ok: false, status: 403 });
    expect(decide({ method: 'PUT', path: `${R}/pulls/7/merge`, body }, { email: '' }, { ...env, CMS_ADMINS: 'a@b.org,,' })).toMatchObject({ ok: false, status: 403 });
  });
});

describe('merge checks (I1, M2)', () => {
  it('refuses an admin merge without a full git sha', () => {
    for (const body of [{}, { sha: 'abc' }, { sha: 'A'.repeat(40) }, { sha: 1 }, null]) {
      expect(ok('PUT', `${R}/pulls/7/merge`, body, admin), JSON.stringify(body)).toMatchObject({ ok: false, status: 403 });
    }
  });

  const file = (filename: string, extra: Record<string, unknown> = {}) => ({ filename, status: 'modified', ...extra });
  it('accepts a compare whose files are all content files', () => {
    expect(isAllowedCompare({ files: [file('src/content/posts/2026-12-18-x.md'), file('public/uploads/cms/a.jpg', { status: 'added' })] })).toBe(true);
    expect(isAllowedCompare({ files: [file('src/content/markers/1.json', { status: 'renamed', previous_filename: 'src/content/markers/2.json' })] })).toBe(true);
  });
  it('refuses any non-content file, a rename out of code, a truncated or malformed list', () => {
    expect(isAllowedCompare({ files: [file('src/content/posts/a.md'), file('functions/api/debug.ts', { status: 'added' })] })).toBe(false);
    expect(isAllowedCompare({ files: [file('src/content/posts/a.md', { status: 'renamed', previous_filename: 'functions/auth.ts' })] })).toBe(false);
    expect(isAllowedCompare({ files: Array.from({ length: 300 }, (_, i) => file(`src/content/posts/${i}.md`)) })).toBe(false);
    expect(isAllowedCompare({ files: Array.from({ length: 299 }, (_, i) => file(`src/content/posts/${i}.md`)) })).toBe(true);
    for (const bad of [null, {}, { files: 'x' }, { files: [null] }, { files: [{}] }, { files: [file('src/content/posts/a.md', { previous_filename: 5 })] }]) {
      expect(isAllowedCompare(bad), JSON.stringify(bad)).toBe(false);
    }
  });
  it('re-serialises the merge body as a squash merge, keeping sha and commit message', () => {
    expect(mergeBody({ sha: SHA, commit_message: 'Merged on Decap CMS.', merge_method: 'merge', extra: 1 })).toEqual({
      sha: SHA, commit_message: 'Merged on Decap CMS.', merge_method: 'squash',
    });
    expect(mergeBody({ sha: SHA })).toEqual({ sha: SHA, merge_method: 'squash' });
  });
});

describe('decide: labels', () => {
  it('allows setting, adding and removing labels on an issue/PR', () => {
    expect(ok('PUT', `${R}/issues/7/labels`, { labels: ['decap-cms/pending_review'] })).toEqual({ ok: true });
    expect(ok('POST', `${R}/issues/7/labels`, { labels: ['decap-cms/draft'] })).toEqual({ ok: true });
    expect(ok('DELETE', `${R}/issues/7/labels`)).toEqual({ ok: true });
    expect(ok('DELETE', `${R}/issues/7/labels/decap-cms/draft`)).toEqual({ ok: true });
    expect(ok('PUT', `${R}/issues/7/labels`, { labels: 'x' })).toMatchObject({ ok: false, status: 403 });
  });

  it('allows creating only decap-cms labels', () => {
    expect(ok('POST', `${R}/labels`, { name: 'decap-cms/draft', color: 'ededed' })).toEqual({ ok: true });
    expect(ok('POST', `${R}/labels`, { name: 'bug' })).toMatchObject({ ok: false, status: 403 });
  });
});

describe('decide: everything else is denied', () => {
  it.each([
    ['POST', `${R}/issues`],
    ['PATCH', `${R}/issues/3`],
    ['POST', `${R}/issues/3/comments`],
    ['DELETE', `${R}`],
    ['PATCH', `${R}`],
    ['PUT', `${R}/contents/functions/auth.ts`],
    ['DELETE', `${R}/contents/src/content/posts/a.md`],
    ['POST', `${R}/hooks`],
    ['PUT', `${R}/collaborators/someone`],
    ['POST', `${R}/merges`],
    ['POST', `${R}/forks`],
    ['PUT', `${R}/pulls/7/update-branch`],
    ['POST', `${R}/dispatches`],
    ['PATCH', 'user'],
  ])('%s %s is 403', (method, path) => {
    expect(ok(method, path, {})).toMatchObject({ ok: false, status: 403 });
  });
});

describe('normalizeApiPath', () => {
  it('decodes once and strips a leading slash', () => {
    expect(normalizeApiPath('/repos/a/b/git/refs/heads/cms%2Fposts%2Fx')).toBe('repos/a/b/git/refs/heads/cms/posts/x');
    expect(normalizeApiPath('repos/a/b/branches/%D9%85%D8%B9%D8%B1%D8%B6')).toBe('repos/a/b/branches/معرض');
  });
  it('rejects double encoding, traversal and bad bytes', () => {
    for (const p of ['repos/a/b/%252e%252e', 'repos/a/../b', 'repos/a/%2e%2e/b', 'repos/a/b/%E0%A4%A', 'repos/a/b/%00', 'repos//a', 'repos/a/b\\c']) {
      expect(normalizeApiPath(p)).toBeNull();
    }
  });
});

describe('prNumberToCheck and isCmsPullRequest', () => {
  it('flags PR writes and label writes', () => {
    expect(prNumberToCheck('PATCH', `${R}/pulls/7`)).toBe(7);
    expect(prNumberToCheck('PUT', `${R}/pulls/8/merge`)).toBe(8);
    expect(prNumberToCheck('PUT', `${R}/issues/9/labels`)).toBe(9);
    expect(prNumberToCheck('POST', `${R}/issues/9/labels`)).toBe(9);
    expect(prNumberToCheck('DELETE', `${R}/issues/9/labels/x`)).toBe(9);
    expect(prNumberToCheck('GET', `${R}/pulls/7`)).toBeNull();
    expect(prNumberToCheck('GET', `${R}/issues/9/labels`)).toBeNull();
    expect(prNumberToCheck('POST', `${R}/pulls`)).toBeNull();
  });
  it('accepts only cms/* PRs into main from the same repo', () => {
    const pr = (headRef: string, baseRef = 'main', repo = 'ranaDaoud89/palestile-website') => ({
      head: { ref: headRef, repo: { full_name: repo } },
      base: { ref: baseRef },
    });
    expect(isCmsPullRequest(pr('cms/posts/x'), env.GITHUB_REPO)).toBe(true);
    expect(isCmsPullRequest(pr('feature'), env.GITHUB_REPO)).toBe(false);
    expect(isCmsPullRequest(pr('cms/posts/x', 'develop'), env.GITHUB_REPO)).toBe(false);
    expect(isCmsPullRequest(pr('cms/posts/x', 'main', 'fork/palestile-website'), env.GITHUB_REPO)).toBe(false);
    expect(isCmsPullRequest({}, env.GITHUB_REPO)).toBe(false);
    expect(isCmsPullRequest(null, env.GITHUB_REPO)).toBe(false);
  });
});

describe('isAllowedContentPath (shared allowlist)', () => {
  it.each([
    'src/content/markers/بيت-الشرفة.json',
    'src/content/articles/2026-12-18-مقال-في-الصحيفة.json',
    'src/content/posts/2026-12-18-معرض-حالة-ذاتية.md',
    'src/content/posts/1234.md',
    'public/uploads/cms/صورة-البلاط.jpg',
    'public/uploads/cms/a.JPG',
    'public/uploads/cms/a.jpeg',
    'public/uploads/cms/a.png',
    'public/uploads/cms/a.webp',
    'public/uploads/cms/a.gif',
    'public/uploads/cms/a.avif',
  ])('allows %s', (p) => expect(isAllowedContentPath(p)).toBe(true));

  it.each([
    'src/content/functions/leak.ts',
    'src/content/package.json',
    'functions/leak.ts',
    'package.json',
    'public/_headers',
    'src/content/pages/73.md',
    'src/content/posts/a/b.md',
    'src/content/posts/../x.md',
    'src/content/posts/a\\b.md',
    'src/content/posts/a%2fb.md',
    '/src/content/posts/a.md',
    'public/uploads/cms/x.svg',
    'public/uploads/cms/x.html',
    'public/uploads/cms/x',
    'public/uploads/cms/.jpg',
    undefined,
    null,
    42,
  ])('refuses %s', (p) => expect(isAllowedContentPath(p)).toBe(false));
});

describe('refShaToVerify', () => {
  it('returns the sha of ref creations and updates', () => {
    expect(refShaToVerify('POST', `${R}/git/refs`, { ref: 'refs/heads/cms/posts/x', sha: SHA })).toBe(SHA);
    expect(refShaToVerify('PATCH', `${R}/git/refs/heads/cms/posts/x`, { sha: SHA, force: true })).toBe(SHA);
    expect(refShaToVerify('DELETE', `${R}/git/refs/heads/cms/posts/x`, undefined)).toBeNull();
    expect(refShaToVerify('POST', `${R}/git/trees`, { sha: SHA })).toBeNull();
  });
  it('decide refuses ref writes without a hex sha', () => {
    for (const sha of [undefined, 'abc', 'main', `${SHA}/..`, 'g'.repeat(40)]) {
      expect(ok('POST', `${R}/git/refs`, { ref: 'refs/heads/cms/posts/x', sha })).toMatchObject({ ok: false, status: 403 });
      expect(ok('PATCH', `${R}/git/refs/heads/cms/posts/x`, { sha })).toMatchObject({ ok: false, status: 403 });
    }
  });
});

describe('isAllowedTreeDiff (branch tree vs main tree)', () => {
  const MAIN = mainFiles();
  const t = (files: typeof MAIN, side: string, truncated = false) => treeResponse(hex40(side), files, side, truncated);
  const diff = (branch: typeof MAIN, main = MAIN) => isAllowedTreeDiff(t(branch, 'branch'), t(main, 'main'));

  it('allows identical trees, a new post, an edited marker and a deleted marker', () => {
    expect(diff(MAIN)).toBe(true);
    expect(diff([...MAIN, blob('src/content/posts/2026-12-18-معرض-حالة-ذاتية.md'), blob('public/uploads/cms/بلاط.jpg')])).toBe(true);
    expect(diff(MAIN.map((f) => (f.path === 'src/content/markers/3.json' ? blob(f.path, 'v2') : f)))).toBe(true);
    expect(diff(MAIN.filter((f) => f.path !== 'src/content/markers/1.json'))).toBe(true);
  });

  it('refuses old or extra code, deletions of code and edits to pages', () => {
    expect(diff([...MAIN, blob('functions/leak.ts')])).toBe(false);
    expect(diff(MAIN.map((f) => (f.path === 'functions/api/github/[[path]].ts' ? blob(f.path, 'old-proxy') : f)))).toBe(false);
    expect(diff(MAIN.filter((f) => f.path !== 'package.json'))).toBe(false);
    expect(diff(MAIN.map((f) => (f.path === 'src/content/pages/5.md' ? blob(f.path, 'v2') : f)))).toBe(false);
  });

  it('judges main moving on: allowed content is fine, other changes are not', () => {
    expect(diff(MAIN, [...MAIN, blob('src/content/articles/99.json')])).toBe(true);
    expect(diff(MAIN, MAIN.map((f) => (f.path === 'astro.config.mjs' ? blob(f.path, 'v2') : f)))).toBe(false);
  });

  it('refuses symlinks, executables and submodules, even at allowed paths', () => {
    expect(diff([...MAIN, blob('src/content/posts/link.md', 'v1', '120000')])).toBe(false);
    expect(diff([...MAIN, blob('src/content/posts/run.md', 'v1', '100755')])).toBe(false);
    expect(diff([...MAIN, { path: 'src/content/posts/sub.md', mode: '160000', type: 'commit', sha: hex40('c') }])).toBe(false);
    expect(diff(MAIN.map((f) => (f.path === 'src/content/posts/100.md' ? { ...f, mode: '120000' } : f)))).toBe(false);
  });

  it('ignores directory entries themselves', () => {
    // treeResponse gives every directory a different id on each side; identical files still pass.
    expect(isAllowedTreeDiff(treeResponse(hex40('a'), MAIN, 'a'), treeResponse(hex40('b'), MAIN, 'b'))).toBe(true);
  });

  it('fails closed on truncated or malformed trees', () => {
    expect(isAllowedTreeDiff(t(MAIN, 'branch', true), t(MAIN, 'main'))).toBe(false);
    expect(isAllowedTreeDiff(t(MAIN, 'branch'), t(MAIN, 'main', true))).toBe(false);
    expect(isAllowedTreeDiff({ sha: 'x' }, t(MAIN, 'main'))).toBe(false);
    expect(isAllowedTreeDiff({ tree: 'x' }, t(MAIN, 'main'))).toBe(false);
    expect(isAllowedTreeDiff({ tree: [{ path: 'a' }] }, t(MAIN, 'main'))).toBe(false);
    expect(isAllowedTreeDiff(null, t(MAIN, 'main'))).toBe(false);
    const dup = t(MAIN, 'branch');
    dup.tree.push({ ...dup.tree[dup.tree.length - 1] });
    expect(isAllowedTreeDiff(dup, t(MAIN, 'main'))).toBe(false);
  });
});

describe('subtree graft attack (C1) at the policy level', () => {
  it('cannot stage functions/ or package.json under src/content', () => {
    const body = {
      base_tree: 'b',
      tree: [
        { path: 'src/content/functions/leak.ts', mode: '100644', type: 'blob', sha: 'x' },
        { path: 'src/content/package.json', mode: '100644', type: 'blob', sha: 'y' },
      ],
    };
    expect(ok('POST', `${R}/git/trees`, body)).toMatchObject({ ok: false, status: 403 });
  });
});
