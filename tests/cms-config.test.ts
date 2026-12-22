import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { slugPart } from '../src/lib/paths';

const config = parse(readFileSync('public/admin/config.yml', 'utf8'));
const html = readFileSync('public/admin/index.html', 'utf8');
const schemaSrc = readFileSync('src/content.config.ts', 'utf8');
const entrySchemaSrc = readFileSync('src/lib/entry-schema.ts', 'utf8');

const collection = (name: string) => config.collections.find((c: any) => c.name === name);
const field = (c: any, name: string) => c.fields.find((f: any) => f.name === name);
const names = (c: any): string[] => c.fields.map((f: any) => f.name);

/** Keys of the z.object({...}) that follows `marker` in src/content.config.ts. */
function schemaKeys(marker: string, src = schemaSrc): string[] {
  const block = src.slice(src.indexOf(marker));
  const body = block.slice(block.indexOf('z.object({') + 10, block.search(/\n\s*\}\)[,;]/));
  return [...body.matchAll(/^\s*(\w+)\s*:/gm)].map((m) => m[1]);
}

describe('Decap config', () => {
  it('uses the GitHub backend through our proxy and auth endpoints', () => {
    expect(config.backend.name).toBe('github');
    expect(config.backend.repo).toBe('ranaDaoud89/palestile-website');
    expect(config.backend.api_root).toBe('/api/github');
    expect(config.backend.auth_endpoint).toBe('/auth');
    // an empty base_url would make Decap fall back to api.netlify.com; index.html sets it at runtime
    expect(config.backend.base_url).toBeUndefined();
    // publishing sends merge_method: 'squash' only with this option (main allows squash merges only)
    expect(config.backend.squash_merges).toBe(true);
    expect(html).toMatch(/base_url:\s*window\.location\.origin/);
  });

  it('is an Arabic editorial workflow with unicode slugs', () => {
    expect(config.publish_mode).toBe('editorial_workflow');
    expect(config.locale).toBe('ar');
    expect(config.slug.encoding).toBe('unicode');
  });

  it('stores media in public/uploads/cms with a 1500 KB limit (bytes)', () => {
    expect(config.media_folder).toBe('public/uploads/cms');
    expect(config.public_folder).toBe('/uploads/cms');
    // Decap rejects a top-level media_library without `name` (the built-in library has none),
    // so the limit sits on each field that uploads
    if (config.media_library) expect(config.media_library.name).toBeTruthy();
    const uploading = config.collections.flatMap((c: any) => c.fields).filter((f: any) => ['image', 'markdown'].includes(f.widget));
    expect(uploading.map((f: any) => f.name).sort()).toEqual(['body', 'cover', 'image']);
    for (const f of uploading) expect(f.media_library?.config?.max_file_size, f.name).toBe(1500000);
  });

  it('starts Decap once: auto-init is off before the bundle loads', () => {
    const flag = html.indexOf('CMS_MANUAL_INIT = true');
    expect(flag).toBeGreaterThan(-1);
    expect(flag).toBeLessThan(html.indexOf('unpkg.com/decap-cms'));
  });

  it('places are picked, filtered and sorted rather than typed and scrolled', () => {
    const c = collection('markers');
    expect(field(c, 'pageSlug').widget).toBe('pagelink');
    expect(c.view_filters.map((f: any) => f.pattern).sort()).toEqual(['artist', 'cultural', 'factory', 'house']);
    for (const n of ['markers', 'posts', 'articles']) expect(collection(n).sortable_fields.length, n).toBeGreaterThan(0);
  });

  it('admin page is pinned, noindex and RTL Arabic', () => {
    expect(html).toMatch(/unpkg\.com\/decap-cms@\d+\.\d+\.\d+\/dist\/decap-cms\.js/);
    expect(html).toContain('<meta name="robots" content="noindex"');
    expect(html).toMatch(/<html[^>]*lang="ar"[^>]*dir="rtl"|<html[^>]*dir="rtl"[^>]*lang="ar"/);
  });

  it('markers collection matches the schema', () => {
    const c = collection('markers');
    expect(c.folder).toBe('src/content/markers');
    expect(c.format).toBe('json');
    expect(field(c, 'location').widget).toBe('map');
    expect(JSON.parse(field(c, 'location').default)).toEqual({ type: 'Point', coordinates: [35.2, 31.9] });
    expect(field(c, 'category').widget).toBe('select');
    expect(field(c, 'category').options.map((o: any) => o.value ?? o).sort()).toEqual(
      ['artist', 'cultural', 'factory', 'house'],
    );
    for (const f of ['title', 'category', 'location', 'address', 'pageSlug']) expect(names(c)).toContain(f);
    // pageSlug: no slash, dot, whitespace or scheme (the build also checks a page is built at /<pageSlug>/)
    const [psRe] = field(c, 'pageSlug').pattern;
    const ps = new RegExp(psRe);
    for (const bad of ['/evil.com', 'evil.com', 'a b', '..', 'javascript:alert(1)', 'a/b', 'a?x', 'a#x']) expect(ps.test(bad), bad).toBe(false);
    for (const f of readdirSync('src/content/markers')) {
      const slug = JSON.parse(readFileSync(`src/content/markers/${f}`, 'utf8')).pageSlug;
      if (slug) expect(ps.test(slug), `${f}: ${slug}`).toBe(true);
    }
    const keys = schemaKeys('markers: defineCollection');
    for (const n of names(c)) expect(keys, `markers.${n} not in schema`).toContain(n);
  });

  it('posts collection: archive only, dated file names, guarded slug', () => {
    const c = collection('posts');
    expect(c.folder).toBe('src/content/posts');
    expect(c.filter).toEqual({ field: 'category', value: 'archive' });
    expect(c.slug).toBe('{{year}}-{{month}}-{{day}}-{{slug}}');
    expect(c.identifier_field).toBe('slug');
    // routing keys of migrated posts must survive an edit in the CMS
    expect(field(c, 'wpId')).toMatchObject({ widget: 'hidden', required: false });
    expect(field(c, 'oldPath')).toMatchObject({ widget: 'hidden', required: false });
    expect(field(c, 'cover').widget).toBe('image');
    expect(field(c, 'category')).toMatchObject({ widget: 'hidden', default: 'archive' });
    expect(field(c, 'date').format).toBe('YYYY-MM-DDTHH:mm:ss');
    for (const f of ['title', 'slug', 'date', 'cover', 'body', 'wpId', 'oldPath']) expect(names(c)).toContain(f);
    // slug must contain a real letter/digit, so empty or symbol-only slugs are refused
    const [re] = field(c, 'slug').pattern;
    const rx = new RegExp(re); // Decap builds the pattern without flags
    expect(rx.test('صورة-من-معرض')).toBe(true);
    expect(rx.test('opening-2026')).toBe(true);
    expect(rx.test('٢٠٢٦')).toBe(true);
    for (const bad of ['---', '', '؟', '،؛', '؟-؟', '\u064B']) expect(rx.test(bad), JSON.stringify(bad)).toBe(false);
    // same rule as entryPath: whatever the pattern accepts survives the route sanitiser
    for (let cp = 0; cp <= 0xffff; cp++) {
      const ch = String.fromCharCode(cp);
      if (rx.test(ch)) expect(slugPart(ch), `U+${cp.toString(16)}`).not.toBe('');
    }
    const keys = schemaKeys('export const entrySchema', entrySchemaSrc);
    for (const n of names(c).filter((n: string) => n !== 'body')) expect(keys, `posts.${n} not in schema`).toContain(n);
  });

  it('articles collection matches the schema', () => {
    const c = collection('articles');
    expect(c.folder).toBe('src/content/articles');
    expect(c.format).toBe('json');
    for (const f of ['title', 'url', 'image', 'date']) expect(names(c)).toContain(f);
    const articleSrc = readFileSync('src/lib/articles.ts', 'utf8');
    const body = articleSrc.slice(articleSrc.indexOf('z.object({') + 10, articleSrc.indexOf('});'));
    const keys = [...body.matchAll(/^\s*(\w+)\s*:/gm)].map((m) => m[1]);
    for (const n of names(c)) expect(keys, `articles.${n} not in schema`).toContain(n);
  });
});
