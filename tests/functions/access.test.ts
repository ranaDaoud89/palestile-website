import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { verifyAccessJwt, _resetJwksCache } from '../../functions/_lib/access';
import { TEAM, AUD, ISS, makeKey, signJwt, unsignedJwt, hs256Jwt } from './helpers';

const NOW = 1_800_000_000;
type Key = Awaited<ReturnType<typeof makeKey>>;
let key: Key;
let other: Key;

const claims = (over: Record<string, unknown> = {}) => ({
  iss: ISS,
  aud: [AUD],
  email: 'Editor@Example.org',
  iat: NOW - 10,
  nbf: NOW - 10,
  exp: NOW + 600,
  sub: 'user-id',
  ...over,
});

beforeAll(async () => {
  key = await makeKey('kid-1');
  other = await makeKey('kid-2');
});

describe('verifyAccessJwt with given keys', () => {
  const opts = () => ({ teamDomain: TEAM, aud: AUD, keys: [key.jwk], now: NOW });

  it('accepts a valid token and returns the email (lowercased)', async () => {
    const jwt = await signJwt(claims(), key);
    expect(await verifyAccessJwt(jwt, opts())).toEqual({ email: 'editor@example.org' });
  });

  it('accepts aud as a plain string', async () => {
    const jwt = await signJwt(claims({ aud: AUD }), key);
    expect(await verifyAccessJwt(jwt, opts())).toEqual({ email: 'editor@example.org' });
  });

  it('rejects a wrong audience', async () => {
    expect(await verifyAccessJwt(await signJwt(claims({ aud: ['other'] }), key), opts())).toBeNull();
    expect(await verifyAccessJwt(await signJwt(claims({ aud: 'other' }), key), opts())).toBeNull();
    expect(await verifyAccessJwt(await signJwt(claims({ aud: undefined }), key), opts())).toBeNull();
  });

  it('rejects a wrong issuer', async () => {
    const jwt = await signJwt(claims({ iss: 'https://evil.cloudflareaccess.com' }), key);
    expect(await verifyAccessJwt(jwt, opts())).toBeNull();
  });

  it('rejects expired and not-yet-valid tokens, with small clock tolerance', async () => {
    expect(await verifyAccessJwt(await signJwt(claims({ exp: NOW - 120 }), key), opts())).toBeNull();
    expect(await verifyAccessJwt(await signJwt(claims({ nbf: NOW + 120 }), key), opts())).toBeNull();
    expect(await verifyAccessJwt(await signJwt(claims({ exp: undefined }), key), opts())).toBeNull();
    // within tolerance
    expect(await verifyAccessJwt(await signJwt(claims({ exp: NOW - 5 }), key), opts())).not.toBeNull();
  });

  it('requires an email claim', async () => {
    expect(await verifyAccessJwt(await signJwt(claims({ email: undefined }), key), opts())).toBeNull();
    expect(await verifyAccessJwt(await signJwt(claims({ email: '' }), key), opts())).toBeNull();
    expect(await verifyAccessJwt(await signJwt(claims({ email: 42 }), key), opts())).toBeNull();
  });

  it('rejects a tampered payload or signature', async () => {
    const jwt = await signJwt(claims(), key);
    const [h, p, s] = jwt.split('.');
    const forged = await signJwt(claims({ email: 'admin@example.org' }), key);
    expect(await verifyAccessJwt(`${h}.${forged.split('.')[1]}.${s}`, opts())).toBeNull();
    const s2 = (s[0] === 'A' ? 'B' : 'A') + s.slice(1);
    expect(await verifyAccessJwt(`${h}.${p}.${s2}`, opts())).toBeNull();
  });

  it('rejects a token signed by an unknown key', async () => {
    const jwt = await signJwt(claims(), other);
    expect(await verifyAccessJwt(jwt, opts())).toBeNull();
    const lying = await signJwt(claims(), { kid: 'kid-1', privateKey: other.privateKey });
    expect(await verifyAccessJwt(lying, opts())).toBeNull();
  });

  it('accepts only RS256: rejects alg none and HS256', async () => {
    expect(await verifyAccessJwt(unsignedJwt(claims(), { alg: 'none', kid: 'kid-1' }), opts())).toBeNull();
    // HS256 "signed" with the public modulus, the classic key-confusion attack
    expect(await verifyAccessJwt(await hs256Jwt(claims(), String(key.jwk.n), 'kid-1'), opts())).toBeNull();
    expect(await verifyAccessJwt(await signJwt(claims(), key, { alg: 'RS512' }), opts())).toBeNull();
  });

  it('rejects malformed tokens', async () => {
    const jwt = await signJwt(claims(), key);
    for (const bad of ['', 'a.b', `${jwt}.x`, 'a.b.c', '...', jwt.replace(/\./g, '')]) {
      expect(await verifyAccessJwt(bad, opts())).toBeNull();
    }
  });
});

describe('verifyAccessJwt with the team JWKS', () => {
  const certsUrl = `https://${TEAM}.cloudflareaccess.com/cdn-cgi/access/certs`;
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    _resetJwksCache();
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const jwks = (...keys: JsonWebKey[]) =>
    new Response(JSON.stringify({ keys }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  it('fetches the certs from the team domain and caches them', async () => {
    fetchMock.mockResolvedValue(jwks(key.jwk));
    const jwt = await signJwt(claims(), key);
    expect(await verifyAccessJwt(jwt, { teamDomain: TEAM, aud: AUD, now: NOW })).toEqual({ email: 'editor@example.org' });
    expect(await verifyAccessJwt(jwt, { teamDomain: TEAM, aud: AUD, now: NOW })).toEqual({ email: 'editor@example.org' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toBe(certsUrl);
  });

  it('refetches once when the kid is unknown (key rotation)', async () => {
    fetchMock.mockResolvedValueOnce(jwks(key.jwk)).mockResolvedValueOnce(jwks(key.jwk, other.jwk));
    await verifyAccessJwt(await signJwt(claims(), key), { teamDomain: TEAM, aud: AUD, now: NOW });
    const jwt2 = await signJwt(claims(), other);
    expect(await verifyAccessJwt(jwt2, { teamDomain: TEAM, aud: AUD, now: NOW })).toEqual({ email: 'editor@example.org' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not refetch more than once for an unknown kid', async () => {
    fetchMock.mockImplementation(async () => jwks(key.jwk));
    const jwt = await signJwt(claims(), other);
    expect(await verifyAccessJwt(jwt, { teamDomain: TEAM, aud: AUD, now: NOW })).toBeNull();
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it('fails closed when the certs cannot be fetched', async () => {
    fetchMock.mockRejectedValue(new Error('network down'));
    expect(await verifyAccessJwt(await signJwt(claims(), key), { teamDomain: TEAM, aud: AUD, now: NOW })).toBeNull();
    fetchMock.mockResolvedValue(new Response('nope', { status: 500 }));
    expect(await verifyAccessJwt(await signJwt(claims(), key), { teamDomain: TEAM, aud: AUD, now: NOW })).toBeNull();
  });

  it('rejects a team domain that is not a plain name (no URL injection)', async () => {
    fetchMock.mockResolvedValue(jwks(key.jwk));
    const jwt = await signJwt(claims({ iss: 'https://evil.example/x.cloudflareaccess.com' }), key);
    expect(await verifyAccessJwt(jwt, { teamDomain: 'evil.example/x', aud: AUD, now: NOW })).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
