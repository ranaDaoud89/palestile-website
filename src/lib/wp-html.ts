import TurndownService from 'turndown';

const UPLOAD = /(?:https?:)?\/\/(?:www\.)?palestile\.com\/wp-content\/uploads\/[^\s"'<>)]+/g;

export function rewriteMediaUrls(html: string): { html: string; media: string[] } {
  const media = new Set<string>();
  const out = html.replace(UPLOAD, (url) => {
    media.add(url.startsWith('//') ? 'https:' + url : url);
    return url.replace(/^(?:https?:)?\/\/(?:www\.)?palestile\.com\/wp-content\/uploads\//, '/uploads/');
  });
  return { html: out, media: [...media] };
}

const td = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced' });
td.keep(['iframe', 'video', 'audio']);
td.remove(['script', 'style']);

export function htmlToMarkdown(html: string): string {
  return td.turndown(html).replace(/\n{3,}/g, '\n\n').trim();
}

export function toWebpPaths(md: string): string {
  return md.replace(/(\/uploads\/[^\s"'<>)]+?)\.(?:jpe?g|png)(?=[\s"'<>)]|$)/gi, '$1.webp');
}

export function listLocalMedia(md: string): string[] {
  return [...new Set(md.match(/\/uploads\/[^\s"'<>)]+/g) ?? [])];
}

export function rewriteInternalLinks(html: string): string {
  return html.replace(/https?:\/\/(?:www\.)?palestile\.com\//g, '/');
}
