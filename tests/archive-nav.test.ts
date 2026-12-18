import { readdirSync, readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { neighbors, sortArchive } from '../src/lib/archive-nav';

const post = (wpId: number, date: string) => ({ data: { wpId, date, oldPath: `/p${wpId}/` } });

describe('sortArchive', () => {
  it('sorts newest first and breaks date ties by higher wpId first', () => {
    const sorted = sortArchive([post(1, '2026-01-01'), post(3, '2026-02-01'), post(2, '2026-02-01')]);
    expect(sorted.map((p) => p.data.wpId)).toEqual([3, 2, 1]);
  });
  it('ranks a same-day post without wpId after one with a wpId, whatever the input order', () => {
    const fresh = { data: { date: '2026-02-01', oldPath: '/new/' } };
    const old = post(5, '2026-02-01');
    const a = sortArchive([fresh, old]);
    const b = sortArchive([old, fresh]);
    expect(a.map((p) => p.data.oldPath)).toEqual(['/p5/', '/new/']);
    expect(b.map((p) => p.data.oldPath)).toEqual(['/p5/', '/new/']);
    const list = a.map((p) => ({ href: p.data.oldPath }));
    expect(neighbors(list, '/new/')).toEqual({ prev: list[0], next: undefined });
  });
});

describe('neighbors', () => {
  const list = [{ href: '/a/' }, { href: '/b/' }, { href: '/c/' }];
  it('returns the item before as prev and the item after as next', () => {
    expect(neighbors(list, '/b/')).toEqual({ prev: list[0], next: list[2] });
  });
  it('has no prev on the first item and no next on the last', () => {
    expect(neighbors(list, '/a/')).toEqual({ prev: undefined, next: list[1] });
    expect(neighbors(list, '/c/')).toEqual({ prev: list[1], next: undefined });
  });
  it('returns nothing for an unknown href', () => {
    expect(neighbors(list, '/zzz/')).toEqual({ prev: undefined, next: undefined });
  });
});

describe('built archive post pages', () => {
  const posts = readdirSync('src/content/posts').map((f) => {
    const t = readFileSync(`src/content/posts/${f}`, 'utf8');
    return post(Number(/^wpId: (\d+)/m.exec(t)![1]), JSON.parse(/^date: (.*)$/m.exec(t)![1])) as ReturnType<typeof post> & { data: { oldPath: string } };
  }).map((p) => {
    const f = readdirSync('src/content/posts').find((x) => x === `${p.data.wpId}.md`)!;
    const t = readFileSync(`src/content/posts/${f}`, 'utf8');
    return { data: { ...p.data, oldPath: JSON.parse(/^oldPath: (.*)$/m.exec(t)![1]) as string } };
  });
  const sorted = sortArchive(posts);

  it('links a middle post to its previous and next posts', () => {
    const i = 10;
    const html = readFileSync(`dist${sorted[i].data.oldPath}index.html`, 'utf8');
    expect(html).toContain(`rel="prev" href="${sorted[i - 1].data.oldPath}"`);
    expect(html).toContain(`rel="next" href="${sorted[i + 1].data.oldPath}"`);
  });
  it('omits prev on the newest post and next on the oldest', () => {
    const first = readFileSync(`dist${sorted[0].data.oldPath}index.html`, 'utf8');
    const last = readFileSync(`dist${sorted.at(-1)!.data.oldPath}index.html`, 'utf8');
    expect(first).not.toContain('rel="prev"');
    expect(first).toContain('rel="next"');
    expect(last).not.toContain('rel="next"');
    expect(last).toContain('rel="prev"');
  });
  it('links back to the archive list', () => {
    const html = readFileSync(`dist${sorted[5].data.oldPath}index.html`, 'utf8');
    expect(html).toContain('href="/أرشيف/"');
  });
});
