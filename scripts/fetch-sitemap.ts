import { writeFile } from 'node:fs/promises';

// Snapshot of the live site's URL list, used by tests/redirects.test.ts to prove no old URL is lost.
const text = async (u: string) => (await fetch(u)).text();
const locs = (xml: string) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

const index = locs(await text('https://palestile.com/sitemap.xml'));
const pages = index.filter((u) => /\/sitemap-\d+\.xml$/.test(u));
const urls = new Set<string>();
for (const sm of pages) for (const u of locs(await text(sm))) urls.add(decodeURIComponent(new URL(u).pathname));
await writeFile('tests/fixtures/sitemap-urls.json', JSON.stringify([...urls].sort(), null, 2) + '\n');
console.log(urls.size, 'urls');
