import { z } from 'astro/zod';

const p = (n: number) => String(n).padStart(2, '0');

/** Front-matter parsers (js-yaml) turn unquoted ISO dates into Date (UTC); turn them back into strings. */
export function dateToString(v: unknown, dateOnlyAtMidnight: boolean): unknown {
  if (!(v instanceof Date) || Number.isNaN(v.getTime())) return v;
  const d = `${v.getUTCFullYear()}-${p(v.getUTCMonth() + 1)}-${p(v.getUTCDate())}`;
  const t = `${p(v.getUTCHours())}:${p(v.getUTCMinutes())}:${p(v.getUTCSeconds())}`;
  return dateOnlyAtMidnight && t === '00:00:00' ? d : `${d}T${t}`;
}

export const postDate = (v: unknown) => dateToString(v, false);
export const articleDate = (v: unknown) => dateToString(v, true);

export const postDateSchema = z.preprocess(postDate, z.string());
export const articleDateSchema = z.preprocess(articleDate, z.string().optional());
