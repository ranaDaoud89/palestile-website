// /api/github/*: Decap's GitHub API root. Checks the CMS session and the policy, then forwards
// to api.github.com with the bot token, which never leaves this function.
import { verifySession } from '../../_lib/session';
import { decide, isEditor, normalizeApiPath, prNumberToCheck, isCmsPullRequest, refShaToVerify, isAllowedTreeDiff, isAllowedCompare, mergeShaToVerify, mergeBody, GIT_SHA, BASE_BRANCH } from '../../_lib/policy';
import { isPlainObject } from '../../_lib/encoding';
import { readEnv, json, MISCONFIGURED, type Ctx, type Env } from '../../_lib/env';

const PREFIX = '/api/github';
const GITHUB = 'https://api.github.com';
const USER_AGENT = 'palestile-cms';
// Images are capped at 1,500,000 bytes in Decap; base64 makes that about 2 MB of JSON.
export const MAX_BODY_BYTES = 4 * 1024 * 1024;

class TooLarge extends Error {}

async function readBody(request: Request): Promise<Uint8Array> {
  const declared = Number(request.headers.get('Content-Length') ?? '0');
  if (declared > MAX_BODY_BYTES) throw new TooLarge();
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => {});
      throw new TooLarge();
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) {
    out.set(c, off);
    off += c.byteLength;
  }
  return out;
}

function sessionToken(request: Request): string | null {
  const m = (request.headers.get('Authorization') ?? '').match(/^(?:token|Bearer) ([^\s]+)$/i);
  return m ? m[1] : null;
}

/** Re-encodes the checked, decoded path so GitHub sees exactly what the policy saw. */
function encodePath(path: string): string {
  return path
    .split('/')
    .map((s) => encodeURIComponent(s).replace(/%3A/gi, ':').replace(/%40/g, '@').replace(/%2C/gi, ','))
    .join('/');
}

function botHeaders(env: Env, accept: string | null): Headers {
  return new Headers({
    Authorization: `Bearer ${env.GITHUB_TOKEN}`,
    Accept: accept || 'application/vnd.github+json',
    'User-Agent': USER_AGENT,
  });
}

/** Keeps only links back into api.github.com, rewritten to this proxy; drops everything else. */
function rewriteLink(link: string | null, repo: string): string | null {
  if (!link) return null;
  const out: string[] = [];
  for (const part of link.split(',')) {
    const m = part.trim().match(/^<([^>]*)>\s*;\s*(rel="[a-z]+")$/i);
    if (!m) continue;
    let u: URL;
    try {
      u = new URL(m[1]);
    } catch {
      continue;
    }
    if (u.origin !== GITHUB) continue;
    const path = u.pathname.replace(/^\/repositories\/\d+(?=\/|$)/, `/repos/${repo}`);
    out.push(`<${PREFIX}${path}${u.search}>; ${m[2]}`);
  }
  return out.length ? out.join(', ') : null;
}

async function isCmsPull(env: Env, number: number): Promise<boolean> {
  const res = await fetch(`${GITHUB}/repos/${env.GITHUB_REPO}/pulls/${number}`, {
    headers: botHeaders(env, 'application/vnd.github+json'),
    redirect: 'manual',
  });
  if (!res.ok) return false;
  return isCmsPullRequest(await res.json().catch(() => null), env.GITHUB_REPO);
}

/** A proxy-internal GitHub read with the bot token; null unless it answers 200 with JSON. */
async function botGet(env: Env, path: string): Promise<unknown> {
  const res = await fetch(`${GITHUB}/repos/${env.GITHUB_REPO}/${path}`, {
    headers: botHeaders(env, 'application/vnd.github+json'),
    redirect: 'manual',
  });
  if (res.status !== 200) return null;
  return res.json().catch(() => null);
}

const treeShaOf = (o: unknown): string | null => {
  const sha = isPlainObject(o) && isPlainObject(o.tree) ? o.tree.sha : undefined;
  return typeof sha === 'string' && GIT_SHA.test(sha) ? sha : null;
};

/**
 * A cms/ ref may only point at a commit whose full tree equals main's current tree except for
 * allowlisted content files. Comparing whole trees (not a merge-base diff) means a commit built
 * on an old main cannot bring old code back. Any failure counts as "no".
 */
async function refTreeMatchesMain(env: Env, sha: string): Promise<boolean> {
  const commit = await botGet(env, `git/commits/${sha}`);
  if (!isPlainObject(commit) || commit.sha !== sha) return false;
  const branchTree = treeShaOf(commit);
  const main = await botGet(env, `branches/${BASE_BRANCH}`);
  const mainCommit = isPlainObject(main) && isPlainObject(main.commit) ? main.commit.commit : undefined;
  const mainTree = treeShaOf(mainCommit);
  if (!branchTree || !mainTree) return false;
  const [b, m] = await Promise.all([botGet(env, `git/trees/${branchTree}?recursive=1`), botGet(env, `git/trees/${mainTree}?recursive=1`)]);
  return isAllowedTreeDiff(b, m);
}

/**
 * A publish squash-merges diff(merge-base, head) onto main. The cms ref check only saw the tree at
 * write time, so a commit with an old parent could bring back files main has since deleted or
 * reverted. GitHub's three-dot compare is exactly that diff; any failure counts as "no".
 */
async function mergeDiffIsContentOnly(env: Env, sha: string): Promise<boolean> {
  return isAllowedCompare(await botGet(env, `compare/${BASE_BRANCH}...${sha}`));
}

export async function onRequest({ request, env: rawEnv }: Ctx): Promise<Response> {
  const env = readEnv(rawEnv);
  if (!env) return json(500, { message: MISCONFIGURED });

  const token = sessionToken(request);
  const user = token ? await verifySession(token, env.SESSION_SECRET) : null;
  // Checked on every request, so removing someone from the lists ends their session at once.
  if (!user || !isEditor(user.login, env)) return json(401, { message: 'Unauthorized' });

  const url = new URL(request.url);
  if (url.pathname !== PREFIX && !url.pathname.startsWith(`${PREFIX}/`)) return json(404, { message: 'Not Found' });
  const path = normalizeApiPath(url.pathname.slice(PREFIX.length + 1));
  if (!path) return json(404, { message: 'Not Found' });
  const method = request.method.toUpperCase();

  if (method === 'GET' && path === 'user') {
    return json(200, { login: user.login, name: user.login, email: '', avatar_url: '' });
  }

  let body: unknown = undefined;
  let forwardBody: string | undefined;
  if (method !== 'GET' && method !== 'HEAD') {
    let bytes: Uint8Array;
    try {
      bytes = await readBody(request);
    } catch (e) {
      if (e instanceof TooLarge) return json(413, { message: 'Request too large' });
      return json(400, { message: 'Bad request' });
    }
    if (bytes.byteLength > 0) {
      try {
        body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
      } catch {
        return json(400, { message: 'Request body must be JSON' });
      }
      forwardBody = JSON.stringify(body);
    }
  }

  const decision = decide({ method, path, body }, user, env);
  if (!decision.ok) return json(decision.status, { message: decision.reason });

  try {
    const pr = prNumberToCheck(method, path);
    if (pr !== null && !(await isCmsPull(env, pr))) {
      return json(403, { message: 'only CMS pull requests may be changed' });
    }

    if (/^repos\/[^/]+\/[^/]+\/pulls\/[^/]+\/merge$/.test(path) && method === 'PUT') {
      const mergeSha = mergeShaToVerify(method, path, body);
      if (mergeSha === null) return json(403, { message: 'a commit sha is required' });
      if (!(await mergeDiffIsContentOnly(env, mergeSha).catch(() => false))) {
        return json(403, { message: 'this publish would change files outside the content folders' });
      }
      // The sha checked above is the one GitHub merges: if the branch moved, GitHub answers 409.
      forwardBody = JSON.stringify(mergeBody(body));
    }

    const refSha = refShaToVerify(method, path, body);
    if (refSha !== null && !(await refTreeMatchesMain(env, refSha).catch(() => false))) {
      return json(403, { message: 'this branch would change files outside the content folders' });
    }
    if (refSha === null && /^repos\/[^/]+\/[^/]+\/git\/refs(\/heads\/|$)/.test(path) && method !== 'DELETE') {
      return json(403, { message: 'a commit sha is required' });
    }

    const headers = botHeaders(env, request.headers.get('Accept'));
    if (forwardBody !== undefined) headers.set('Content-Type', 'application/json; charset=utf-8');
    const inm = request.headers.get('If-None-Match');
    if (inm) headers.set('If-None-Match', inm);

    // Query strings only matter for reads; a write goes to exactly the checked path.
    const search = method === 'GET' || method === 'HEAD' ? url.search : '';
    const upstream = await fetch(`${GITHUB}/${encodePath(path)}${search}`, {
      method,
      headers,
      body: forwardBody,
      redirect: 'manual',
    });

    const out = new Headers({ 'Cache-Control': 'no-store' });
    for (const name of ['Content-Type', 'ETag']) {
      const v = upstream.headers.get(name);
      if (v) out.set(name, v);
    }
    const link = rewriteLink(upstream.headers.get('Link'), env.GITHUB_REPO);
    if (link) out.set('Link', link);
    const noBody = upstream.status === 204 || upstream.status === 304;
    return new Response(noBody ? null : upstream.body, { status: upstream.status, headers: out });
  } catch {
    // No details: an error message could carry request data.
    console.error('cms proxy: upstream request failed');
    return json(502, { message: 'Upstream error' });
  }
}
