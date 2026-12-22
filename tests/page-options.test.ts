import { describe, expect, it } from 'vitest';
import { pageOptions } from '../src/lib/page-options';

describe('pageOptions (the pages a marker can link to)', () => {
  it('lists only single-segment routes a pageSlug can name, sorted by title', () => {
    expect(
      pageOptions([
        { path: '/مصنع-اصلان-2/', title: 'مصنع أصلان' },
        { path: '/2019/05/03/post/', title: 'مادة أرشيف' },
        { path: '/', title: 'الرئيسية' },
        { path: '/بيت-جالا/', title: 'بيت جالا', image: '/uploads/a.webp' },
      ]),
    ).toEqual([
      { slug: 'بيت-جالا', title: 'بيت جالا', image: '/uploads/a.webp' },
      { slug: 'مصنع-اصلان-2', title: 'مصنع أصلان' },
    ]);
  });
});
