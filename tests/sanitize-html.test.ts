import { describe, it, expect } from 'vitest';
import { fromHtml } from 'hast-util-from-html';
import { toHtml } from 'hast-util-to-html';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import type { Root } from 'hast';
import rehypeSanitizeHtml, { isSafeUrl } from '../src/lib/rehype-sanitize-html.mjs';
import config from '../astro.config.mjs';

const run = (tree: Root): Root => (rehypeSanitizeHtml() as (t: Root) => Root)(tree) ?? tree;
const clean = (html: string) => toHtml(run(fromHtml(html, { fragment: true })));
/** Raw HTML as markdown leaves it before Astro's rehype-raw: unparsed `raw` nodes. */
const cleanRaw = (...values: string[]) =>
  toHtml(run({ type: 'root', children: values.map((value) => ({ type: 'raw', value })) } as Root), { allowDangerousHtml: true });

describe('rehype-sanitize-html: elements', () => {
  it.each(['script', 'iframe', 'object', 'embed', 'style', 'link', 'meta', 'form', 'base'])('removes <%s> with its content', (tag) => {
    const out = clean(`<p>a</p><${tag} src="x" href="x" data="x">alert(1)</${tag}><p>b</p>`);
    expect(out).not.toMatch(new RegExp(`<${tag}\\b`, 'i'));
    // void elements (embed, link, meta, base) have no content: the text after them is plain text
    if (!['embed', 'link', 'meta', 'base'].includes(tag)) expect(out).not.toContain('alert(1)');
    expect(out).toContain('<p>a</p>');
    expect(out).toContain('<p>b</p>');
  });
  it('removes SVG animation that can rewrite an href, and svg <script>', () => {
    const out = clean('<svg><a><animate attributeName="href" values="javascript:alert(1)"/><set attributeName="href" to="javascript:alert(1)"/><text>x</text></a><script>alert(1)</script></svg>');
    expect(out).not.toMatch(/animate|<set|<script|javascript/i);
  });
  it('parses raw HTML first, so split or uppercase tags are caught', () => {
    expect(cleanRaw('<SCRIPT>alert(1)</SCRIPT>')).not.toMatch(/script|alert/i);
    expect(cleanRaw('<div>', '<img src=x onerror=alert(1)>', '</div>')).not.toMatch(/onerror|alert/i);
    expect(cleanRaw('<IFRAME SRC="https://evil.example"></IFRAME>')).not.toMatch(/iframe/i);
  });
});

describe('rehype-sanitize-html: attributes', () => {
  it('strips every on* attribute', () => {
    const out = clean('<img src="/uploads/a.webp" onerror="alert(1)" OnLoad="alert(2)"><a href="/x/" onclick="alert(3)" onmouseover=alert(4)>x</a><div onfoo="alert(5)">y</div>');
    expect(out).not.toMatch(/\son[a-z]*=/i);
    expect(out).toContain('src="/uploads/a.webp"');
    expect(out).toContain('href="/x/"');
  });
  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'java\tscript:alert(1)',
    'java&#x09;script:alert(1)',
    '&#106;avascript:alert(1)',
    '&#x6A;avascript&colon;alert(1)',
    ' \u0001javascript:alert(1)',
    'jav\nascript:alert(1)',
    'vbscript:msgbox(1)',
    'data:text/html,<script>alert(1)</script>',
    'data:image/svg+xml;base64,PHN2Zz4=',
    'blob:https://x/y',
  ])('drops href %j', (url) => {
    const out = clean(`<a href="${url}">x</a><form action="${url}"></form><button formaction="${url}">b</button><svg><a xlink:href="${url}"><text>t</text></a></svg>`);
    expect(out).not.toMatch(/href=|formaction=|action=/i);
  });
  it('keeps http, https, mailto, tel and relative URLs', () => {
    const out = clean('<a href="https://ex.com/a">1</a><a href="http://ex.com">2</a><a href="mailto:a@b.c">3</a><a href="tel:+970">4</a><a href="/uploads/x.pdf">5</a><a href="#top">6</a><a href="?q=1">7</a><a href="//ex.com/x">8</a><a href="a/b:c">9</a>');
    for (const h of ['https://ex.com/a', 'http://ex.com', 'mailto:a@b.c', 'tel:+970', '/uploads/x.pdf', '#top', '?q=1', '//ex.com/x', 'a/b:c']) {
      expect(out).toContain(`href="${h}"`);
    }
  });
  it('allows data: only as a base64 raster image in img src', () => {
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    expect(clean(`<img src="${png}">`)).toContain(`src="${png}"`);
    expect(clean('<img src="data:image/svg+xml;base64,PHN2Zz4=">')).not.toContain('src=');
    expect(clean('<img src="data:text/html;base64,PHN2Zz4=">')).not.toContain('src=');
    expect(clean(`<a href="${png}">x</a>`)).not.toContain('href=');
    expect(clean(`<video src="${png}"></video>`)).not.toContain('src=');
  });
  it('checks every srcset candidate and the video poster', () => {
    expect(clean('<img srcset="/a.webp 1x, javascript:alert(1) 2x">')).not.toMatch(/srcset/i);
    expect(clean('<img srcset="/a.webp 1x, /b.webp 2x">')).toMatch(/srcset="\/a\.webp 1x, \/b\.webp 2x"/);
    expect(clean('<video poster="javascript:alert(1)" src="/v.mp4"></video>')).not.toContain('poster');
  });
  it('isSafeUrl', () => {
    expect(isSafeUrl('https://x', 'href', 'a')).toBe(true);
    expect(isSafeUrl('java\u0000script:x', 'href', 'a')).toBe(false);
    expect(isSafeUrl('', 'href', 'a')).toBe(true);
  });
});

describe('the site markdown pipeline (astro.config.mjs rehypePlugins)', () => {
  it('a post with an onerror image and a javascript: link emits neither', async () => {
    const processor = await createMarkdownProcessor({ ...config.markdown, syntaxHighlight: false });
    const md = 'Intro\n\n<img src=x onerror=alert(1)>\n\n[x](javascript:alert(1))\n\n<script>alert(2)</script>\n\n[ok](https://example.com/)\n';
    const { code } = await processor.render(md);
    expect(code).not.toMatch(/onerror|javascript:|<script|alert/i);
    expect(code).toContain('<img src="x">');
    expect(code).toContain('href="https://example.com/"');
  });
  it('keeps the existing video and social-icon markup working', async () => {
    const processor = await createMarkdownProcessor({ ...config.markdown, syntaxHighlight: false });
    const { code } = await processor.render('<video controls preload="metadata" poster="/uploads/p.jpg" src="/uploads/v.mp4"></video>\n\n[فيسبوك](https://facebook.com/x)\n');
    expect(code).toContain('<video controls preload="metadata" poster="/uploads/p.jpg" src="/uploads/v.mp4"></video>');
    expect(code).toMatch(/<a href="https:\/\/facebook.com\/x" class="social"[^>]*><svg/);
  });
});
