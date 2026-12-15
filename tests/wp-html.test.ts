import { describe, it, expect } from 'vitest';
import { htmlToMarkdown, rewriteMediaUrls, toWebpPaths, listLocalMedia, rewriteInternalLinks } from '../src/lib/wp-html';

describe('rewriteMediaUrls', () => {
  it('maps WordPress upload URLs to local /uploads and lists originals', () => {
    const src = 'https://palestile.com/wp-content/uploads/2026/10/a-768x1024.jpg';
    const { html, media } = rewriteMediaUrls(`<img src="${src}">`);
    expect(html).toContain('src="/uploads/2026/10/a-768x1024.jpg"');
    expect(media).toEqual([src]);
  });
});

describe('rewriteMediaUrls (protocol-relative)', () => {
  it('also rewrites //palestile.com upload URLs', () => {
    const { html, media } = rewriteMediaUrls('<img src="//palestile.com/wp-content/uploads/2025/08/i.png">');
    expect(html).toContain('src="/uploads/2025/08/i.png"');
    expect(media).toEqual(['https://palestile.com/wp-content/uploads/2025/08/i.png']);
  });
});

describe('htmlToMarkdown', () => {
  it('keeps all three images of a Jetpack slideshow', () => {
    const slide = (n: number) =>
      `<li class="wp-block-jetpack-slideshow_slide swiper-slide"><figure><img src="/uploads/${n}.jpg" alt=""></figure></li>`;
    const html = `<div class="wp-block-jetpack-slideshow"><ul>${slide(1)}${slide(2)}${slide(3)}</ul></div>`;
    const md = htmlToMarkdown(html);
    expect(md.match(/!\[[^\]]*\]\(\/uploads\/\d\.jpg\)/g)).toHaveLength(3);
  });

  it('keeps an iframe as raw HTML', () => {
    const md = htmlToMarkdown('<p>x</p><iframe src="https://example.com/e" width="300"></iframe>');
    expect(md).toContain('<iframe src="https://example.com/e"');
  });
});

describe('toWebpPaths / listLocalMedia', () => {
  it('rewrites jpg/jpeg/png upload paths to .webp, leaves other URLs alone', () => {
    const md = '![](/uploads/2026/10/a.jpg) ![](/uploads/b/c.PNG) https://x.com/z.jpg';
    expect(toWebpPaths(md)).toBe('![](/uploads/2026/10/a.webp) ![](/uploads/b/c.webp) https://x.com/z.jpg');
  });
  it('lists the local upload paths used in a markdown body once each', () => {
    const md = '![](/uploads/a/b.jpg) ![](/uploads/a/b.jpg) ![](/uploads/c.png)';
    expect(listLocalMedia(md)).toEqual(['/uploads/a/b.jpg', '/uploads/c.png']);
  });
});

describe('rewriteInternalLinks', () => {
  it('turns absolute palestile.com links into root-relative ones', () => {
    const html = '<a href="https://palestile.com/2026/11/13/x/">a</a> <a href="https://other.com/p">b</a>';
    expect(rewriteInternalLinks(html)).toBe('<a href="/2026/11/13/x/">a</a> <a href="https://other.com/p">b</a>');
  });
});
