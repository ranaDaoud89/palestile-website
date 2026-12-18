// Historical, one-time: writes src/data/markers.json, which was deleted when markers moved to src/content/markers.
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { cleanAddress, matchPage, parseMarkerLink, type Category, type Marker } from '../src/lib/markers';

if (existsSync('src/content/markers')) {
  console.error('src/content/markers exists: markers now live in the CMS collection and src/data/markers.json is gone. This script would write to the deleted file, so it will not run. Edit markers in /admin/ instead.');
  process.exit(1);
}

const WP = 'https://palestile.com/wp-json/wpgmza/v1';
const CATEGORY: Record<string, Category> = { '1': 'house', '2': 'artist', '3': 'factory', '4': 'cultural' };
// pages that are not places and must never be matched to a marker
// manual fixes where the marker title differs from the page title (owner-confirmable)
const OVERRIDES: Record<string, number> = {
  'الفنانة رانيا العامودي': 572,
  'الفنانة ماي مراد': 1440,
  'بيت عائلة بزبزت': 95,
  'بيت ابراهيم حنا يعقوب سعادة': 310,
};
const NOT_PLACES = new Set([1, 24, 66, 73, 1977, 2280, 1587, 1568]);

async function placePages() {
  const dir = 'src/content/pages';
  const out: { slug: string; title: string; id: number }[] = [];
  for (const f of await readdir(dir)) {
    const t = await readFile(`${dir}/${f}`, 'utf8');
    const id = Number(/^wpId: (\d+)/m.exec(t)![1]);
    if (NOT_PLACES.has(id)) continue;
    out.push({ id, slug: JSON.parse(/^slug: (.*)$/m.exec(t)![1]), title: JSON.parse(/^title: (.*)$/m.exec(t)![1]) });
  }
  return out;
}

async function main() {
  const raw: any[] = await (await fetch(`${WP}/markers?map_id=1&fields=id,title,lat,lng,address,categories,description`)).json();
  const pages = await placePages();
  const markers: Marker[] = raw.map((r) => {
    const title = String(r.title).replace(/\s+/g, ' ').trim();
    const link = parseMarkerLink(r.description, (slug) => pages.some((p) => p.slug === slug));
    const override = pages.find((p) => p.id === OVERRIDES[title])?.slug;
    return {
      id: String(r.id),
      title,
      lat: Number(r.lat),
      lng: Number(r.lng),
      category: CATEGORY[r.categories?.[0]] ?? 'house',
      address: cleanAddress(r.address),
      // the link stored in WordPress wins; the title match is only a fallback
      pageSlug: link.pageSlug ?? override ?? matchPage(r.title, pages),
      ...(link.externalUrl ? { externalUrl: link.externalUrl } : {}),
    };
  });
  // the WP Google Maps data holds every place twice (same title and coordinates): keep the first
  const seen = new Set<string>();
  const unique = markers.filter((m) => {
    const k = `${m.title}|${m.lat}|${m.lng}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  markers.length = 0;
  markers.push(...unique);
  await mkdir('src/data', { recursive: true });
  await writeFile('src/data/markers.json', JSON.stringify(markers, null, 2) + '\n');

  const cats: any = await (await fetch(`${WP}/categories`)).json();
  await mkdir('public/icons', { recursive: true });
  for (const c of cats.children) {
    const url = c.icon?.url?.startsWith('//') ? 'https:' + c.icon.url : c.icon?.url;
    if (!url) continue;
    const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
    await writeFile(`public/icons/${CATEGORY[String(c.id)]}.png`, buf);
  }
  console.log(markers.filter((m) => m.pageSlug).map((m) => `${m.title} => ${m.pageSlug}`).join('\n'));
  const unmatched = markers.filter((m) => !m.pageSlug);
  console.log(`markers ${markers.length}, with page ${markers.length - unmatched.length}, without page ${unmatched.length}`);
  console.log(unmatched.map((m) => `${m.category}: ${m.title}`).join('\n'));
}
main();
