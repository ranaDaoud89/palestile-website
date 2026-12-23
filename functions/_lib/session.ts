// Short signed sessions for the CMS: base64url(JSON {login, exp}) + "." + base64url(HMAC-SHA256).
import { b64urlDecode, b64urlEncode, decodeJsonSegment, isPlainObject } from './encoding';

export const SESSION_TTL_SECONDS = 8 * 60 * 60;
export const MIN_SECRET_LENGTH = 32;
const MAX_TOKEN_LENGTH = 4096;

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function signSession(p: { login: string; exp: number }, secret: string): Promise<string> {
  if (typeof secret !== 'string' || secret.length < MIN_SECRET_LENGTH) throw new Error('session secret too short');
  if (typeof p.login !== 'string' || p.login === '' || !Number.isInteger(p.exp)) throw new Error('invalid session payload');
  const payload = b64urlEncode(JSON.stringify({ login: p.login, exp: p.exp }));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), new TextEncoder().encode(payload));
  return `${payload}.${b64urlEncode(new Uint8Array(sig))}`;
}

export async function verifySession(token: string, secret: string, now = Math.floor(Date.now() / 1000)): Promise<{ login: string } | null> {
  if (typeof secret !== 'string' || secret.length < MIN_SECRET_LENGTH) return null;
  if (typeof token !== 'string' || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sigPart] = parts;
  const sig = b64urlDecode(sigPart);
  if (!sig || sig.length !== 32 || !b64urlDecode(payload)) return null;
  // Canonical encoding only: a re-encoded signature with different trailing bits must not pass.
  if (b64urlEncode(sig) !== sigPart) return null;
  // crypto.subtle.verify compares the MAC in constant time.
  const valid = await crypto.subtle.verify('HMAC', await hmacKey(secret), sig, new TextEncoder().encode(payload));
  if (!valid) return null;
  const data = decodeJsonSegment(payload);
  if (!isPlainObject(data)) return null;
  const { login, exp } = data;
  if (typeof login !== 'string' || login === '' || typeof exp !== 'number' || !Number.isInteger(exp)) return null;
  if (now >= exp) return null;
  if (exp - now > SESSION_TTL_SECONDS + 60) return null;
  return { login };
}
