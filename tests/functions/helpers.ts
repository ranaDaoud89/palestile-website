// Test-only helpers. Nothing here is a real secret.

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
