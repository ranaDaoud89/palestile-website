// Which GitHub API calls an editor may make through the proxy. Pure and synchronous.
// The list follows what Decap CMS 3.20.0's GitHub backend calls with publish_mode: editorial_workflow
// (see .superpowers/sdd/2026-12-18-cms/task-5-report.md for the verified endpoint list).
import { isPlainObject } from './encoding';

export type Decision = { ok: true } | { ok: false; status: 403 | 404; reason: string };

export const BASE_BRANCH = 'main';
export const CMS_BRANCH_PREFIX = 'cms/';
export const TREE_PATH_PREFIXES = ['src/content/', 'public/uploads/cms/'];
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

export function isAdmin(email: string, admins: string | undefined): boolean {
  const e = (email ?? '').trim().toLowerCase();
  if (!e) return false;
  return (admins ?? '')
    .split(',')
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean)
    .includes(e);
}

/** A ref name under refs/heads/cms/ with at least one more safe segment. */
function isCmsBranch(name: unknown): boolean {
  if (typeof name !== 'string' || !name.startsWith(CMS_BRANCH_PREFIX)) return false;
  const segs = safeSegments(name);
  return !!segs && segs.length >= 2;
}

function isAllowedTreePath(p: unknown): boolean {
  if (typeof p !== 'string' || !TREE_PATH_PREFIXES.some((prefix) => p.startsWith(prefix))) return false;
  // safeSegments rejects '', '.', '..' and a trailing slash, so something must follow the prefix.
  return safeSegments(p) !== null;
}

function checkTree(body: unknown): Decision {
  if (!isPlainObject(body) || !Array.isArray(body.tree) || body.tree.length === 0) return forbidden('tree list required');
  for (const entry of body.tree as unknown[]) {
    if (!isPlainObject(entry)) return forbidden('bad tree entry');
    // Decap only writes regular files (mode 100644, type blob); sha null deletes a file.
    if (entry.mode !== '100644' || entry.type !== 'blob') return forbidden('only regular files may be written');
    if (!isAllowedTreePath(entry.path)) return forbidden('files outside the content folders may not be changed');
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
  user: { email: string },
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
      return typeof ref === 'string' && ref.startsWith('refs/heads/') && isCmsBranch(ref.slice('refs/heads/'.length))
        ? ALLOW
        : forbidden('only cms/ branches may be created');
    }
    if ((method === 'PATCH' || method === 'DELETE') && b === 'refs' && c === 'heads') {
      return isCmsBranch(rest.slice(3).join('/')) ? ALLOW : forbidden('only cms/ branches may be changed');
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
      return isAdmin(user?.email, env.CMS_ADMINS) ? ALLOW : forbidden('only admins may publish');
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
