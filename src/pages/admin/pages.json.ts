import { getCollection } from 'astro:content';
import { firstPhoto } from '../../lib/first-image';
import { pageOptions } from '../../lib/page-options';
import { entryPath } from '../../lib/paths';

/** Feeds the admin's page picker and map-card preview (public/admin/admin.js). */
export async function GET() {
  const entries = [...(await getCollection('pages')), ...(await getCollection('posts'))];
  const pages = await Promise.all(
    entries.map(async (e) => ({ path: entryPath(e.data), title: e.data.title, image: await firstPhoto(e.body) })),
  );
  return new Response(JSON.stringify(pageOptions(pages)), { headers: { 'content-type': 'application/json; charset=utf-8' } });
}
