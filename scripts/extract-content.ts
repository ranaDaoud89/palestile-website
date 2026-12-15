import { mkdir, writeFile, access } from 'node:fs/promises';
import { dirname } from 'node:path';
import he from 'he';
import sharp from 'sharp';
import { htmlToMarkdown, rewriteMediaUrls, toWebpPaths, listLocalMedia, rewriteInternalLinks } from '../src/lib/wp-html';

const API = 'https://public-api.wordpress.com/wp/v2/sites/palestile.com';
const ARCHIVE_CAT = 1398;

async function getJson(url: string, tries = 3): Promise<any[]> {
  for (let i = 0; i < tries; i++) {
    const r = await fetch(url);
    if (r.ok) return r.json();
    await new Promise((s) => setTimeout(s, 1000 * (i + 1)));
  }
  throw new Error(`failed: ${url}`);
}

async function all(kind: 'pages' | 'posts') {
  const out: any[] = [];
  for (let p = 1; ; p++) {
    const batch = await getJson(`${API}/${kind}?per_page=100&page=${p}&status=publish`);
    out.push(...batch);
    if (batch.length < 100) return out;
  }
}

const yamlStr = (s: string) => JSON.stringify(s);
const exists = (f: string) => access(f).then(() => true, () => false);

const REMOTE = 'https://palestile.com/wp-content/uploads/';

// localPath is the markdown path (already .webp for jpg/png); fetch the original and convert.
async function download(localPath: string) {
  const rel = decodeURIComponent(localPath.replace(/^\/uploads\//, ''));
  const dest = 'public/uploads/' + rel;
  if (await exists(dest)) return;
  const isWebp = /\.webp$/i.test(rel);
  const candidates = isWebp ? [rel.replace(/\.webp$/i, '.jpg'), rel.replace(/\.webp$/i, '.jpeg'), rel.replace(/\.webp$/i, '.png'), rel] : [rel];
  for (const c of candidates) {
    const r = await fetch(REMOTE + c.split('/').map(encodeURIComponent).join('/'));
    if (!r.ok) continue;
    await mkdir(dirname(dest), { recursive: true });
    const buf = Buffer.from(await r.arrayBuffer());
    if (isWebp && c !== rel) {
      await sharp(buf).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 78 }).toFile(dest);
    } else {
      await writeFile(dest, buf);
    }
    return;
  }
  console.warn('skip media', localPath);
}

async function main() {
  const allMedia = new Set<string>();
  for (const kind of ['pages', 'posts'] as const) {
    const items = await all(kind);
    await mkdir(`src/content/${kind}`, { recursive: true });
    for (const it of items) {
      const { html } = rewriteMediaUrls(it.content.rendered);
      const oldPath = decodeURIComponent(new URL(it.link).pathname);
      const category = kind === 'posts' ? (it.categories.includes(ARCHIVE_CAT) ? 'archive' : 'blog') : undefined;
      const fm = [
        '---',
        `title: ${yamlStr(he.decode(it.title.rendered))}`,
        `slug: ${yamlStr(decodeURIComponent(it.slug))}`,
        `wpId: ${it.id}`,
        `date: ${yamlStr(it.date)}`,
        ...(category ? [`category: ${category}`] : []),
        `oldPath: ${yamlStr(oldPath)}`,
        '---',
        '',
      ].join('\n');
      const body = toWebpPaths(htmlToMarkdown(rewriteInternalLinks(html)));
      listLocalMedia(body).forEach((m) => allMedia.add(m));
      await writeFile(`src/content/${kind}/${it.id}.md`, fm + body + '\n');
    }
    console.log(kind, items.length);
  }
  const list = [...allMedia];
  console.log('media', list.length);
  for (let i = 0; i < list.length; i += 6) await Promise.all(list.slice(i, i + 6).map(download));
}
main();
