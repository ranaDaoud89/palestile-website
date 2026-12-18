import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { safeJson } from '../src/lib/safe-json';

const hostile = [
  { id: '1', title: '</script><script>alert(1)</script>', address: '<' + '!-- x', externalUrl: 'https://e.x/?a=</SCRIPT>' },
  { id: '2', title: 'line\u2028sep\u2029para & <b>' },
];

describe('safeJson (N1)', () => {
  it('never emits <, U+2028 or U+2029, so it cannot close a <script> or open a comment', () => {
    const out = safeJson(hostile);
    expect(out).not.toMatch(/[<\u2028\u2029]/);
    expect(out.toLowerCase()).not.toContain('</script');
    expect(out).not.toContain('<' + '!--');
  });
  it('round-trips through JSON.parse', () => {
    expect(JSON.parse(safeJson(hostile))).toEqual(hostile);
  });
});

describe('inline JSON sinks', () => {
  it('every set:html / define:vars in src uses safeJson', () => {
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
    for (const f of walk('src').filter((f) => f.endsWith('.astro'))) {
      for (const line of readFileSync(f, 'utf8').split('\n')) {
        if (/set:html|define:vars/.test(line)) expect(line, f).toMatch(/set:html=\{safeJson\(/);
      }
    }
  });
  it('the built map data blob has no raw < and parses to the markers', () => {
    const html = readFileSync('dist/map/index.html', 'utf8');
    const blob = /<script type="application\/json" id="markers-data">([\s\S]*?)<\/script>/.exec(html)![1];
    expect(blob).not.toContain('<');
    const markers = JSON.parse(blob);
    expect(markers.length).toBeGreaterThanOrEqual(50);
  });
});
