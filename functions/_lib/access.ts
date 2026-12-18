// Verifies the Cloudflare Access JWT (Cf-Access-Jwt-Assertion). RS256 only.
import { b64urlDecode, decodeJsonSegment, isPlainObject } from './encoding';

const CLOCK_TOLERANCE_SECONDS = 30;
const JWKS_TTL_MS = 5 * 60 * 1000;
const MAX_JWT_LENGTH = 16 * 1024;
const TEAM_NAME = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

type Jwk = JsonWebKey & { kid?: string };
const jwksCache = new Map<string, { keys: Jwk[]; fetchedAt: number }>();

/** Test hook: forget cached team keys. */
export function _resetJwksCache(): void {
  jwksCache.clear();
}

/** Accepts "team", "team.cloudflareaccess.com" or "https://team.cloudflareaccess.com"; returns the bare name or null. */
export function normalizeTeamDomain(teamDomain: string): string | null {
  if (typeof teamDomain !== 'string') return null;
  const name = teamDomain.trim().replace(/^https:\/\//i, '').replace(/\/$/, '').replace(/\.cloudflareaccess\.com$/i, '');
  return TEAM_NAME.test(name) ? name.toLowerCase() : null;
}

async function fetchJwks(team: string): Promise<Jwk[] | null> {
  try {
    const res = await fetch(`https://${team}.cloudflareaccess.com/cdn-cgi/access/certs`, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const body: unknown = await res.json();
    if (!isPlainObject(body) || !Array.isArray(body.keys)) return null;
    const keys = (body.keys as unknown[]).filter((k): k is Jwk => isPlainObject(k) && k.kty === 'RSA');
    jwksCache.set(team, { keys, fetchedAt: Date.now() });
    return keys;
  } catch {
    return null;
  }
}

async function findKey(team: string, kid: string): Promise<Jwk | null> {
  const cached = jwksCache.get(team);
  const fresh = cached && Date.now() - cached.fetchedAt < JWKS_TTL_MS;
  if (fresh) {
    const k = cached.keys.find((x) => x.kid === kid);
    if (k) return k;
  }
  // Stale, missing, or unknown kid (key rotation): refetch once.
  const keys = await fetchJwks(team);
  return keys?.find((x) => x.kid === kid) ?? null;
}

async function importRsaKey(jwk: Jwk): Promise<CryptoKey | null> {
  if (jwk.kty !== 'RSA' || typeof jwk.n !== 'string' || typeof jwk.e !== 'string') return null;
  if (jwk.alg !== undefined && jwk.alg !== 'RS256') return null;
  try {
    return await crypto.subtle.importKey(
      'jwk',
      { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
  } catch {
    return null;
  }
}

export async function verifyAccessJwt(
  jwt: string,
  o: { teamDomain: string; aud: string; keys?: JsonWebKey[]; now?: number },
): Promise<{ email: string } | null> {
  const team = normalizeTeamDomain(o.teamDomain);
  if (!team || typeof o.aud !== 'string' || o.aud === '') return null;
  if (typeof jwt !== 'string' || jwt.length === 0 || jwt.length > MAX_JWT_LENGTH) return null;
  const parts = jwt.split('.');
  if (parts.length !== 3) return null;
  const [h, p, s] = parts;

  const header = decodeJsonSegment(h);
  if (!isPlainObject(header) || header.alg !== 'RS256' || typeof header.kid !== 'string' || header.kid === '') return null;
  const sig = b64urlDecode(s);
  if (!sig || sig.length === 0) return null;

  const jwk = o.keys ? ((o.keys as Jwk[]).find((k) => k.kid === header.kid) ?? null) : await findKey(team, header.kid);
  if (!jwk) return null;
  const key = await importRsaKey(jwk);
  if (!key) return null;

  let valid = false;
  try {
    valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, new TextEncoder().encode(`${h}.${p}`));
  } catch {
    return null;
  }
  if (!valid) return null;

  const c = decodeJsonSegment(p);
  if (!isPlainObject(c)) return null;
  const now = o.now ?? Math.floor(Date.now() / 1000);
  if (c.iss !== `https://${team}.cloudflareaccess.com`) return null;
  const aud = typeof c.aud === 'string' ? [c.aud] : Array.isArray(c.aud) ? c.aud : [];
  if (!aud.includes(o.aud)) return null;
  if (typeof c.exp !== 'number' || now > c.exp + CLOCK_TOLERANCE_SECONDS) return null;
  if (c.nbf !== undefined && (typeof c.nbf !== 'number' || now < c.nbf - CLOCK_TOLERANCE_SECONDS)) return null;
  if (typeof c.email !== 'string' || c.email.trim() === '') return null;
  return { email: c.email.trim().toLowerCase() };
}
