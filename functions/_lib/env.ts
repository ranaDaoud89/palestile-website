import { MIN_SECRET_LENGTH } from './session';
import { normalizeTeamDomain } from './access';

export interface Env {
  CF_ACCESS_TEAM_DOMAIN: string;
  CF_ACCESS_AUD: string;
  SESSION_SECRET: string;
  GITHUB_TOKEN: string;
  GITHUB_REPO: string;
  CMS_ADMINS: string;
}

/** Minimal Pages Functions context, so the handlers need no extra type package. */
export interface Ctx {
  request: Request;
  env: Partial<Env>;
}

const REPO = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

/** Returns the env with CMS_ADMINS defaulted, or null when anything required is missing or unsafe. */
export function readEnv(env: Partial<Env> | undefined): Env | null {
  if (!env) return null;
  const { CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD, SESSION_SECRET, GITHUB_TOKEN, GITHUB_REPO } = env;
  if (typeof SESSION_SECRET !== 'string' || SESSION_SECRET.length < MIN_SECRET_LENGTH) return null;
  if (typeof GITHUB_TOKEN !== 'string' || GITHUB_TOKEN.trim() === '') return null;
  if (typeof GITHUB_REPO !== 'string' || !REPO.test(GITHUB_REPO)) return null;
  if (typeof CF_ACCESS_AUD !== 'string' || CF_ACCESS_AUD.trim() === '') return null;
  if (typeof CF_ACCESS_TEAM_DOMAIN !== 'string' || !normalizeTeamDomain(CF_ACCESS_TEAM_DOMAIN)) return null;
  return {
    CF_ACCESS_TEAM_DOMAIN,
    CF_ACCESS_AUD: CF_ACCESS_AUD.trim(),
    SESSION_SECRET,
    GITHUB_TOKEN: GITHUB_TOKEN.trim(),
    GITHUB_REPO,
    CMS_ADMINS: typeof env.CMS_ADMINS === 'string' ? env.CMS_ADMINS : '',
  };
}

export function json(status: number, body: unknown, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

export const MISCONFIGURED = 'Server misconfigured';
