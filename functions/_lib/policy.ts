// Which GitHub API calls an editor may make through the proxy. Pure and synchronous.
// The list follows what Decap CMS 3.20.0's GitHub backend calls with publish_mode: editorial_workflow
// (see .superpowers/sdd/2026-12-18-cms/task-5-report.md for the verified endpoint list).
import { isPlainObject } from './encoding';

export type Decision = { ok: true } | { ok: false; status: 403 | 404; reason: string };

export const BASE_BRANCH = 'main';
export const CMS_BRANCH_PREFIX = 'cms/';
/**
 * The only files an editor may add, change, rename or delete: flat files in the CMS folders
 * of public/admin/config.yml. One flat segment per file, so no subtree (functions/, package.json,
 * _headers, .github) can ever be staged. Extensions are case-insensitive; folders are exact.
 */
export const CONTENT_FILE_RULES: ReadonlyArray<{ folder: string; ext: RegExp }> = [
  { folder: 'src/content/markers/', ext: /^json$/i },
  { folder: 'src/content/articles/', ext: /^json$/i },
  { folder: 'src/content/posts/', ext: /^md$/i },
  // Raster images only: SVG/HTML uploads would be served from the site (stored XSS) and are refused.
  { folder: 'public/uploads/cms/', ext: /^(jpe?g|png|webp|gif|avif)$/i },
];
export const GIT_SHA = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;
const CMS_LABEL_PREFIX = 'decap-cms/';

const ALLOW: Decision = { ok: true };
const notFound = (reason: string): Decision => ({ ok: false, status: 404, reason });
const forbidden = (reason: string): Decision => ({ ok: false, status: 403, reason });

const PR_NUMBER = /^[1-9][0-9]{0,9}$/;
// Control characters, backslash and '%' never belong in a decoded API path.
const BAD_CHARS = /[\u0000-\u001f\u007f\\%]/;

function safeSegments(path: string): string[] | null {
  if (path === '' || BAD_CHARS.test(path)) return null;
  const segs = path.split('/');
  if (segs.some((s) => s === '' || s === '.' || s === '..')) return null;
  return segs;
}

/** Decodes a raw URL path (relative to the API root) exactly once; null if it is unsafe. */
export function normalizeApiPath(raw: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (decoded.startsWith('/')) decoded = decoded.slice(1);
  return safeSegments(decoded) ? decoded : null;
}

/** Is this GitHub username on the comma-separated list? GitHub usernames ignore case. */
export function isAdmin(login: string, admins: string | undefined): boolean {
  const e = (login ?? '').trim().toLowerCase();
  if (!e) return false;
  return (admins ?? '')
    .split(',')
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean)
    .includes(e);
}

/** Who may use the CMS at all: listed editors, plus the admins. */
export function isEditor(login: string, env: { CMS_ADMINS: string; CMS_EDITORS: string }): boolean {
  return isAdmin(login, env.CMS_EDITORS) || isAdmin(login, env.CMS_ADMINS);
}

/** A ref name under refs/heads/cms/ with at least one more safe segment. */
function isCmsBranch(name: unknown): boolean {
  if (typeof name !== 'string' || !name.startsWith(CMS_BRANCH_PREFIX)) return false;
  const segs = safeSegments(name);
  return !!segs && segs.length >= 2;
}

/** The shared allowlist: used for tree entries and for every file a cms/ ref would change. */
export function isAllowedContentPath(p: unknown): boolean {
  if (typeof p !== 'string' || safeSegments(p) === null) return false;
  const rule = CONTENT_FILE_RULES.find((r) => p.startsWith(r.folder));
  if (!rule) return false;
  const name = p.slice(rule.folder.length);
  if (name.includes('/')) return false;
  const dot = name.lastIndexOf('.');
  return dot > 0 && rule.ext.test(name.slice(dot + 1));
}

type TreeItem = { mode: string; type: string; sha: string };

/** path -> file entry for a complete recursive tree response; directory entries are skipped. */
function fileMap(tree: unknown): Map<string, TreeItem> | null {
  if (!isPlainObject(tree) || tree.truncated !== false || !Array.isArray(tree.tree)) return null;
  const map = new Map<string, TreeItem>();
  for (const e of tree.tree as unknown[]) {
    if (!isPlainObject(e)) return null;
    const { path, mode, type, sha } = e;
    if (typeof path !== 'string' || typeof mode !== 'string' || typeof type !== 'string' || typeof sha !== 'string') return null;
    if (type === 'tree') continue;
    if (map.has(path)) return null;
    map.set(path, { mode, type, sha });
  }
  return map;
}

/**
 * Compares a branch commit's full tree with main's current full tree (both GitHub
 * `git/trees/<sha>?recursive=1` responses). Every file that differs (only on one side, or a
 * different sha, mode or type) must be on the content allowlist, and what the branch holds there
 * must be a regular file. Truncated or malformed trees fail closed.
 */
export function isAllowedTreeDiff(branchTree: unknown, mainTree: unknown): boolean {
  const branch = fileMap(branchTree);
  const main = fileMap(mainTree);
  if (!branch || !main) return false;
  for (const [path, e] of branch) {
    const m = main.get(path);
    if (m && m.sha === e.sha && m.mode === e.mode && m.type === e.type) continue;
    if (!isAllowedContentPath(path) || e.mode !== '100644' || e.type !== 'blob') return false;
  }
  for (const path of main.keys()) {
    if (!branch.has(path) && !isAllowedContentPath(path)) return false;
  }
  return true;
}

/** For ref creations and updates, the commit sha the proxy must compare against main first. */
export function refShaToVerify(method: string, path: string, body: unknown): string | null {
  const m = String(method).toUpperCase();
  const segs = String(path).replace(/^\//, '').split('/');
  const rest = segs.slice(3);
  const isCreate = m === 'POST' && rest.length === 2 && rest[0] === 'git' && rest[1] === 'refs';
  const isUpdate = m === 'PATCH' && rest[0] === 'git' && rest[1] === 'refs' && rest[2] === 'heads';
  if (segs[0] !== 'repos' || !(isCreate || isUpdate)) return null;
  const sha = isPlainObject(body) ? body.sha : undefined;
  return typeof sha === 'string' && GIT_SHA.test(sha) ? sha : null;
}

const hasGitSha = (body: unknown) => isPlainObject(body) && typeof body.sha === 'string' && GIT_SHA.test(body.sha);

function checkTree(body: unknown): Decision {
  if (!isPlainObject(body) || !Array.isArray(body.tree) || body.tree.length === 0) return forbidden('tree list required');
  for (const entry of body.tree as unknown[]) {
    if (!isPlainObject(entry)) return forbidden('bad tree entry');
    // Decap only writes regular files (mode 100644, type blob); sha null deletes a file.
    if (entry.mode !== '100644' || entry.type !== 'blob') return forbidden('only regular files may be written');
    if (!isAllowedContentPath(entry.path)) return forbidden('only content files and images may be changed');
  }
  return ALLOW;
}

function checkNewPull(body: unknown, repoOwner: string): Decision {
  if (!isPlainObject(body) || body.base !== BASE_BRANCH || typeof body.head !== 'string') return forbidden('pull requests must target main');
  let head = body.head;
  const colon = head.indexOf(':');
  if (colon >= 0) {
    if (head.slice(0, colon).toLowerCase() !== repoOwner.toLowerCase()) return forbidden('pull requests must come from this repository');
    head = head.slice(colon + 1);
  }
  return isCmsBranch(head) ? ALLOW : forbidden('pull requests must come from a cms/ branch');
}

function checkLabels(body: unknown): Decision {
  const labels = Array.isArray(body) ? body : isPlainObject(body) ? body.labels : undefined;
  if (!Array.isArray(labels) || !labels.every((l) => typeof l === 'string')) return forbidden('labels must be a list of names');
  return ALLOW;
}

export function decide(
  req: { method: string; path: string; body?: unknown },
  user: { login: string },
  env: { GITHUB_REPO: string; CMS_ADMINS: string },
): Decision {
  const method = String(req.method || '').toUpperCase();
  const path = String(req.path ?? '').replace(/^\//, '');
  const segs = safeSegments(path);
  if (!segs) return notFound('not found');

  if (segs.length === 1 && segs[0] === 'user') return method === 'GET' ? ALLOW : forbidden('method not allowed');

  const [owner, name] = String(env.GITHUB_REPO).split('/');
  if (
    segs.length < 3 ||
    segs[0] !== 'repos' ||
    segs[1].toLowerCase() !== (owner ?? '').toLowerCase() ||
    segs[2].toLowerCase() !== (name ?? '').toLowerCase()
  ) {
    return notFound('not found');
  }

  const rest = segs.slice(3);
  if (method === 'GET') return ALLOW;
  const [a, b, c] = rest;
  const n = rest.length;

  // git objects and refs
  if (a === 'git') {
    if (method === 'POST' && n === 2 && b === 'blobs') return ALLOW;
    if (method === 'POST' && n === 2 && b === 'commits') return ALLOW;
    if (method === 'POST' && n === 2 && b === 'trees') return checkTree(req.body);
    if (method === 'POST' && n === 2 && b === 'refs') {
      const ref = isPlainObject(req.body) ? req.body.ref : undefined;
      return typeof ref === 'string' && ref.startsWith('refs/heads/') && isCmsBranch(ref.slice('refs/heads/'.length)) && hasGitSha(req.body)
        ? ALLOW
        : forbidden('only cms/ branches may be created');
    }
    if ((method === 'PATCH' || method === 'DELETE') && b === 'refs' && c === 'heads') {
      if (!isCmsBranch(rest.slice(3).join('/'))) return forbidden('only cms/ branches may be changed');
      return method === 'DELETE' || hasGitSha(req.body) ? ALLOW : forbidden('a commit sha is required');
    }
    return forbidden('not allowed');
  }

  // pull requests
  if (a === 'pulls') {
    if (method === 'POST' && n === 1) return checkNewPull(req.body, owner ?? '');
    if (n >= 2 && !PR_NUMBER.test(b)) return notFound('not found');
    if (method === 'PATCH' && n === 2) {
      const body = req.body;
      const onlyClose = isPlainObject(body) && Object.keys(body).length === 1 && body.state === 'closed';
      return onlyClose ? ALLOW : forbidden('pull requests may only be closed');
    }
    if (method === 'PUT' && n === 3 && c === 'merge') {
      if (!isAdmin(user?.login, env.CMS_ADMINS)) return forbidden('only admins may publish');
      // The proxy checks the diff at exactly this commit before GitHub merges it (see isAllowedCompare).
      return hasGitSha(req.body) ? ALLOW : forbidden('a commit sha is required');
    }
    return forbidden('not allowed');
  }

  // workflow status labels on a pull request (GitHub serves them under issues/:n)
  if (a === 'issues' && c === 'labels') {
    if (!PR_NUMBER.test(b)) return notFound('not found');
    if ((method === 'PUT' || method === 'POST') && n === 3) return checkLabels(req.body);
    if (method === 'DELETE' && n >= 3) return ALLOW;
    return forbidden('not allowed');
  }

  if (a === 'labels' && n === 1 && method === 'POST') {
    const labelName = isPlainObject(req.body) ? req.body.name : undefined;
    return typeof labelName === 'string' && labelName.startsWith(CMS_LABEL_PREFIX) ? ALLOW : forbidden('only CMS labels may be created');
  }

  return forbidden('not allowed');
}

/** GitHub's compare API lists at most 300 files; a list that long may be cut short. */
export const MAX_COMPARE_FILES = 300;

/**
 * For a publish (squash merge), the GitHub `compare/main...<sha>` response: the diff GitHub will
 * apply to main, taken from the merge base, so a commit built on an old parent shows every file
 * it would bring back. Every changed file (and the old name of a rename) must be on the content
 * allowlist; a long (possibly truncated) or malformed list fails closed.
 */
export function isAllowedCompare(compare: unknown): boolean {
  if (!isPlainObject(compare) || !Array.isArray(compare.files)) return false;
  const files = compare.files as unknown[];
  if (files.length >= MAX_COMPARE_FILES) return false;
  return files.every(
    (f) =>
      isPlainObject(f) &&
      isAllowedContentPath(f.filename) &&
      (f.previous_filename === undefined || isAllowedContentPath(f.previous_filename)),
  );
}

/** The merge body sent to GitHub: Decap's sha and commit message, always as a squash merge. */
export function mergeBody(body: unknown): Record<string, string> {
  const b = isPlainObject(body) ? body : {};
  const out: Record<string, string> = {};
  if (typeof b.sha === 'string') out.sha = b.sha;
  if (typeof b.commit_title === 'string') out.commit_title = b.commit_title;
  if (typeof b.commit_message === 'string') out.commit_message = b.commit_message;
  out.merge_method = 'squash';
  return out;
}

/** For a publish, the commit sha whose diff against main the proxy must check first. */
export function mergeShaToVerify(method: string, path: string, body: unknown): string | null {
  const segs = String(path).replace(/^\//, '').split('/');
  const rest = segs.slice(3);
  if (String(method).toUpperCase() !== 'PUT' || segs[0] !== 'repos' || rest.length !== 3 || rest[0] !== 'pulls' || rest[2] !== 'merge') return null;
  const sha = isPlainObject(body) ? body.sha : undefined;
  return typeof sha === 'string' && GIT_SHA.test(sha) ? sha : null;
}

/**
 * Writes that touch an existing pull request: the proxy must first confirm (with the bot token)
 * that the PR is a CMS one, see isCmsPullRequest. Returns the PR number, or null.
 */
export function prNumberToCheck(method: string, path: string): number | null {
  const m = String(method).toUpperCase();
  if (m === 'GET') return null;
  const segs = String(path).replace(/^\//, '').split('/');
  const [r, , , a, b, c] = segs;
  if (r !== 'repos' || !b || !PR_NUMBER.test(b)) return null;
  const n = segs.length - 3;
  if (a === 'pulls' && ((m === 'PATCH' && n === 2) || (m === 'PUT' && n === 3 && c === 'merge'))) return Number(b);
  if (a === 'issues' && c === 'labels' && n >= 3) return Number(b);
  return null;
}

export function isCmsPullRequest(pr: unknown, repo: string): boolean {
  if (!isPlainObject(pr) || !isPlainObject(pr.head) || !isPlainObject(pr.base)) return false;
  const headRepo = isPlainObject(pr.head.repo) ? pr.head.repo.full_name : undefined;
  return (
    isCmsBranch(pr.head.ref) &&
    pr.base.ref === BASE_BRANCH &&
    typeof headRepo === 'string' &&
    headRepo.toLowerCase() === String(repo).toLowerCase()
  );
}
