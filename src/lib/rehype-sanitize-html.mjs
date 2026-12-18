import { raw } from 'hast-util-raw';

// Raw HTML in a post is rendered as-is on the same origin as /admin, where the Decap session lives.
// Decap's preview sanitises it, so a reviewer would not see a payload: strip it at build time.

/** Removed with everything inside them (lowercase tag names; SVG animation can rewrite an href). */
const DROP = new Set([
  'script', 'iframe', 'object', 'embed', 'style', 'link', 'meta', 'form', 'base',
  'frame', 'frameset', 'applet', 'animate', 'animatemotion', 'animatetransform', 'set',
]);
/** hast property names (lowercased) that hold a URL the browser may load or navigate to. */
const URL_PROPS = new Set(['href', 'src', 'xlinkhref', 'srcset', 'action', 'formaction', 'poster']);
const SAFE_SCHEMES = new Set(['http', 'https', 'mailto', 'tel']);
const DATA_IMAGE = /^data:image\/(png|jpeg|gif|webp);base64,/i;

/**
 * True for http(s), mailto, tel and scheme-less (relative) URLs, and for base64 raster data: URLs in
 * an <img src>. Entities are already decoded by the parser; control characters and whitespace,
 * which browsers ignore inside a scheme, are removed before the scheme is read.
 */
export function isSafeUrl(value, prop, tagName) {
  const v = String(value).replace(/[\u0000- \u007f-\u009f]+/g, '');
  const m = /^([a-z][a-z0-9+.-]*):/i.exec(v);
  if (!m) return true;
  const scheme = m[1].toLowerCase();
  if (SAFE_SCHEMES.has(scheme)) return true;
  return scheme === 'data' && prop === 'src' && tagName === 'img' && DATA_IMAGE.test(v);
}

function srcsetUrls(value) {
  const list = Array.isArray(value) ? value : String(value).split(',');
  return list.map((c) => String(c).trim().split(/\s+/)[0]).filter(Boolean);
}

function cleanProperties(node) {
  const props = node.properties ?? {};
  const tag = node.tagName.toLowerCase();
  for (const key of Object.keys(props)) {
    const k = key.toLowerCase();
    if (k.startsWith('on')) {
      delete props[key];
    } else if (URL_PROPS.has(k)) {
      const urls = k === 'srcset' ? srcsetUrls(props[key]) : [Array.isArray(props[key]) ? props[key].join(' ') : props[key]];
      if (!urls.every((u) => isSafeUrl(u, k, tag))) delete props[key];
    }
  }
}

function clean(parent) {
  if (!Array.isArray(parent.children)) return;
  parent.children = parent.children.filter((child) => !(child.type === 'element' && DROP.has(child.tagName.toLowerCase())));
  for (const child of parent.children) {
    if (child.type === 'element') cleanProperties(child);
    if (child.type === 'element' && child.content) clean(child.content); // <template>
    clean(child);
  }
}

/** Parses raw HTML in markdown (as Astro's rehype-raw later would), then removes active content. */
export default function rehypeSanitizeHtml() {
  return (tree, file) => {
    const parsed = raw(tree, file ? { file } : undefined);
    clean(parsed);
    return parsed;
  };
}
