// Test-only helpers: generated RSA keys and locally signed JWTs. Nothing here is a real secret.
export const TEAM = 'palestile-test';
export const AUD = 'test-aud-0123456789';
export const ISS = `https://${TEAM}.cloudflareaccess.com`;

function b64url(data: Uint8Array | string): string {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function makeKey(kid: string) {
  const pair = (await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  const jwk = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as JsonWebKey & { kid?: string };
  jwk.kid = kid;
  return { kid, privateKey: pair.privateKey, jwk };
}

export async function signJwt(
  claims: Record<string, unknown>,
  key: { kid: string; privateKey: CryptoKey },
  header: Record<string, unknown> = {},
): Promise<string> {
  const h = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid: key.kid, ...header }));
  const p = b64url(JSON.stringify(claims));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.privateKey, new TextEncoder().encode(`${h}.${p}`));
  return `${h}.${p}.${b64url(new Uint8Array(sig))}`;
}

export function unsignedJwt(claims: Record<string, unknown>, header: Record<string, unknown>): string {
  return `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(claims))}.`;
}

export async function hs256Jwt(claims: Record<string, unknown>, secret: string, kid: string): Promise<string> {
  const h = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT', kid }));
  const p = b64url(JSON.stringify(claims));
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(`${h}.${p}`));
  return `${h}.${p}.${b64url(new Uint8Array(sig))}`;
}

// ---- Fake git trees for the cms ref check (test data only) ----
export type TreeEntry = { path: string; mode: string; type: string; sha: string };

/** Deterministic 40-char lowercase hex for test object ids. */
export function hex40(seed: string): string {
  let out = '';
  let h = 2166136261;
  for (let round = 0; out.length < 40; round++) {
    for (const ch of `${seed}#${round}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    out += h.toString(16).padStart(8, '0');
  }
  return out.slice(0, 40);
}

export const blob = (path: string, version = 'v1', mode = '100644'): TreeEntry => ({ path, mode, type: 'blob', sha: hex40(`${path}@${version}`) });

/** A main tree of a few hundred files shaped like this repo. */
export function mainFiles(): TreeEntry[] {
  const files: TreeEntry[] = [
    'package.json',
    'package-lock.json',
    'astro.config.mjs',
    'functions/auth.ts',
    'functions/api/github/[[path]].ts',
    'functions/_lib/policy.ts',
    'functions/_lib/session.ts',
    'public/admin/config.yml',
    'public/admin/index.html',
    'public/_redirects',
    'src/content.config.ts',
    '.github/workflows/ci.yml',
  ].map((p) => blob(p));
  for (let i = 1; i <= 50; i++) files.push(blob(`src/content/markers/${i}.json`));
  for (let i = 1; i <= 11; i++) files.push(blob(`src/content/articles/${i}.json`));
  for (let i = 100; i < 161; i++) files.push(blob(`src/content/posts/${i}.md`));
  for (let i = 1; i <= 43; i++) files.push(blob(`src/content/pages/${i}.md`));
  for (let i = 1; i <= 150; i++) files.push(blob(`public/uploads/2020/0${(i % 9) + 1}/img-${i}.jpg`));
  return files;
}

/** GitHub-style recursive tree response, with directory entries whose ids depend on `side`. */
export function treeResponse(sha: string, files: TreeEntry[], side: string, truncated = false) {
  const dirs = new Set<string>();
  for (const f of files) {
    const parts = f.path.split('/');
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'));
  }
  const tree = [...[...dirs].map((d) => ({ path: d, mode: '040000', type: 'tree', sha: hex40(`${side}:${d}`) })), ...files];
  return { sha, url: 'x', tree, truncated };
}
