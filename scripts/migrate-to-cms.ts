// One-time, idempotent migration to the CMS collections.
// Markers: only when src/data/markers.json still exists (it was deleted after the migration; restore from git to re-run).
// Articles: always, from page 73.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { parseArticles } from '../src/lib/articles';

if (existsSync('src/data/markers.json')) {
  const src: any[] = JSON.parse(await readFile('src/data/markers.json', 'utf8'));
  await mkdir('src/content/markers', { recursive: true });
  for (const m of src) {
    const { id, lat, lng, image, ...rest } = m;
    const body = {
      title: rest.title,
      category: rest.category,
      location: JSON.stringify({ type: 'Point', coordinates: [lng, lat] }),
      ...(rest.address ? { address: rest.address } : {}),
      ...(rest.pageSlug ? { pageSlug: rest.pageSlug } : {}),
      ...(rest.externalUrl ? { externalUrl: rest.externalUrl } : {}),
    };
    await writeFile(`src/content/markers/${id}.json`, JSON.stringify(body, null, 2) + '\n');
  }
  console.log(`wrote ${src.length} markers to src/content/markers`);
} else {
  console.log('src/data/markers.json not found: skipping markers');
}

const articles = parseArticles(await readFile('src/content/pages/73.md', 'utf8'));
await mkdir('src/content/articles', { recursive: true });
for (const [i, a] of articles.entries()) {
  await writeFile(`src/content/articles/${i + 1}.json`, JSON.stringify(a, null, 2) + '\n');
}
console.log(`wrote ${articles.length} articles to src/content/articles`);
