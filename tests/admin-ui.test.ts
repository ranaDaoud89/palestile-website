import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { beforeAll, describe, expect, it } from 'vitest';

type Node = { type: any; props: Record<string, any>; children: any[] };
const widgets: Record<string, any> = {};
const previews: Record<string, any> = {};
const styles: string[] = [];

const h = (type: any, props: any, ...children: any[]): Node => ({ type, props: props ?? {}, children: children.flat(Infinity) });
const createClass = (spec: any) =>
  function make(props: any) {
    const self: any = { props, state: {}, ...spec };
    self.state = spec.getInitialState?.call(self) ?? {};
    self.setState = (s: any) => Object.assign(self.state, s);
    return self;
  };
const all = (n: any): Node[] => (n && typeof n === 'object' ? [n, ...n.children.flatMap(all)] : []);
const text = (n: any): string => (n == null || n === false ? '' : typeof n === 'object' ? n.children.map(text).join('') : String(n));
const entry = (data: Record<string, any>) => ({ getIn: ([, k]: string[]) => data[k] });

beforeAll(() => {
  runInNewContext(readFileSync('public/admin/admin.js', 'utf8'), {
    CMS: {
      registerWidget: (n: string, c: any) => (widgets[n] = c),
      registerPreviewTemplate: (n: string, c: any) => (previews[n] = c),
      registerPreviewStyle: (p: string) => styles.push(p),
    },
    h,
    createClass,
    fetch: async () => ({ ok: true, json: async () => [{ slug: 'بيت-جالا', title: 'بيت جالا', image: '/uploads/a.webp' }] }),
  });
});

const pages = [{ slug: 'بيت-جالا', title: 'بيت جالا', image: '/uploads/a.webp' }];
const preview = (name: string, data: Record<string, any>) => {
  const p = previews[name]({ entry: entry(data), getAsset: (v: string) => v, widgetFor: () => 'BODY' });
  p.setState({ pages });
  return p.render();
};

describe('page picker', () => {
  const render = (value: string | undefined) => {
    const changes: string[] = [];
    const w = widgets.pagelink({ value, onChange: (v: string) => changes.push(v), forID: 'x' });
    w.setState({ pages });
    return { tree: w.render(), changes };
  };

  it('offers "no page" plus every page by title, and saves the slug', () => {
    const { tree, changes } = render(undefined);
    const options = all(tree).filter((n) => n.type === 'option');
    expect(options.map((o) => o.props.value)).toEqual(['', 'بيت-جالا']);
    expect(text(options[1])).toBe('بيت جالا');
    all(tree).find((n) => n.type === 'select')!.props.onChange({ target: { value: 'بيت-جالا' } });
    expect(changes).toEqual(['بيت-جالا']);
  });

  it('keeps a saved slug that is not in the list instead of dropping it', () => {
    const options = all(render('صفحة-قديمة').tree).filter((n) => n.type === 'option');
    expect(options.map((o) => o.props.value)).toContain('صفحة-قديمة');
  });
});

describe('previews show what a visitor sees', () => {
  it('registers the three collections and the preview stylesheet', () => {
    expect(Object.keys(previews).sort()).toEqual(['articles', 'markers', 'posts']);
    expect(styles).toContain('/admin/preview.css');
  });

  it('map card: title, Arabic category, Arabic address, page photo and link label', () => {
    const tree = preview('markers', { title: 'بيت', category: 'house', address: 'Main St, بيت جالا', pageSlug: 'بيت-جالا' });
    expect(text(tree)).toContain('بيوت');
    expect(text(tree)).toContain('بيت جالا');
    expect(text(tree)).not.toContain('Main St');
    expect(text(tree)).toContain('اقرأ المزيد');
    expect(all(tree).some((n) => n.type === 'img' && n.props.src === '/uploads/a.webp')).toBe(true);
  });

  it('map card: warns when an address has no Arabic and will not be shown', () => {
    expect(text(preview('markers', { title: 'x', category: 'house', address: 'Main St' }))).toContain('لن يظهر');
  });

  it('never puts an editor-typed URL in an href', () => {
    for (const [name, data] of [
      ['markers', { title: 'x', category: 'house', externalUrl: 'javascript:alert(1)' }],
      ['articles', { title: 'x', url: 'javascript:alert(1)' }],
    ] as const) {
      expect(all(preview(name, data)).filter((n) => 'href' in n.props)).toEqual([]);
    }
  });

  it('archive item: cover, title and body', () => {
    const tree = preview('posts', { title: 'معرض', cover: '/uploads/c.webp' });
    expect(text(tree)).toContain('معرض');
    expect(text(tree)).toContain('BODY');
    expect(all(tree).some((n) => n.type === 'img' && n.props.src === '/uploads/c.webp')).toBe(true);
  });
});

describe('admin theme', () => {
  // "-LoginButton" is also part of the icon wrapper's class (IconWrapper-LoginButtonIcon):
  // button padding applied to that 48px box leaves the GitHub icon no width.
  it('styles the login button without catching its icon', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('public/admin/theme.css', 'utf8');
    const rules = css.match(/\[class\*="-LoginButton"\][^\s,{]*/g) ?? [];
    expect(rules.length).toBeGreaterThan(0);
    for (const rule of rules) expect(rule).toContain(':not([class*="IconWrapper"])');
  });

  // Decap puts the logo in a fixed 300px box; our wide wordmark overflowed it to one side.
  it('keeps the sign-in logo inside its box, so it sits centred', async () => {
    const { readFileSync } = await import('node:fs');
    const css = readFileSync('public/admin/theme.css', 'utf8');
    const rule = css.match(/\[class\*="-CustomIconWrapper"\] img \{[^}]*\}/)?.[0] ?? '';
    expect(rule).toContain('inline-size: 100%');
    expect(rule).toContain('block-size: auto');
  });
});
