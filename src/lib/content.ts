import { getCollection } from 'astro:content';

/** Entry ids come from the front-matter slug, so look pages up by their WordPress id instead. */
export async function pageByWpId(id: number) {
  return (await getCollection('pages')).find((e) => e.data.wpId === id);
}
