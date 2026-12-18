// Historical, one-time: depends on src/data/markers.json, which was deleted after the migration (restore it from git to re-run).
import { mkdir, readFile, writeFile } from 'node:fs/promises';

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
