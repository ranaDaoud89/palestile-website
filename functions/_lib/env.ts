import { MIN_SECRET_LENGTH } from './session';

export interface Env {
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  SESSION_SECRET: string;
  GITHUB_TOKEN: string;
  GITHUB_REPO: string;
  CMS_ADMINS: string;
  CMS_EDITORS: string;
}

/** Minimal Pages Functions context, so the handlers need no extra type package. */
export interface Ctx {
  request: Request;
  env: Partial<Env>;
}

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

const CLIENT_ID = /^[A-Za-z0-9._-]+$/;

/** Returns the env with the two user lists defaulted, or null when anything required is missing or unsafe. */
export function readEnv(env: Partial<Env> | undefined): Env | null {
  if (!env) return null;
  const { GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, SESSION_SECRET, GITHUB_TOKEN, GITHUB_REPO } = env;
  if (typeof SESSION_SECRET !== 'string' || SESSION_SECRET.length < MIN_SECRET_LENGTH) return null;
  if (typeof GITHUB_TOKEN !== 'string' || GITHUB_TOKEN.trim() === '') return null;
  if (typeof GITHUB_REPO !== 'string' || !REPO.test(GITHUB_REPO)) return null;
  if (typeof GITHUB_CLIENT_ID !== 'string' || !CLIENT_ID.test(GITHUB_CLIENT_ID.trim())) return null;
  if (typeof GITHUB_CLIENT_SECRET !== 'string' || GITHUB_CLIENT_SECRET.trim() === '') return null;
  return {
    GITHUB_CLIENT_ID: GITHUB_CLIENT_ID.trim(),
    GITHUB_CLIENT_SECRET: GITHUB_CLIENT_SECRET.trim(),
    SESSION_SECRET,
    GITHUB_TOKEN: GITHUB_TOKEN.trim(),
    GITHUB_REPO,
    CMS_ADMINS: typeof env.CMS_ADMINS === 'string' ? env.CMS_ADMINS : '',
    CMS_EDITORS: typeof env.CMS_EDITORS === 'string' ? env.CMS_EDITORS : '',
  };
}

export function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

export const MISCONFIGURED = 'Server misconfigured';
