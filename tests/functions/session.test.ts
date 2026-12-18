import { describe, it, expect } from 'vitest';
import { signSession, verifySession, SESSION_TTL_SECONDS } from '../../functions/_lib/session';

const SECRET = 'a'.repeat(32) + '-test-secret-not-real';
const NOW = 1_800_000_000;

function flip(ch: string): string {
  return ch === 'A' ? 'B' : 'A';
}

describe('session tokens', () => {
  it('lasts 8 hours', () => {
    expect(SESSION_TTL_SECONDS).toBe(8 * 3600);
  });

  it('verifies a token it signed', async () => {
    const t = await signSession({ email: 'editor@example.org', exp: NOW + 3600 }, SECRET);
    expect(await verifySession(t, SECRET, NOW)).toEqual({ email: 'editor@example.org' });
  });

  it('rejects a token with any single character changed', async () => {
    const t = await signSession({ email: 'editor@example.org', exp: NOW + 3600 }, SECRET);
    for (const i of [0, 5, t.indexOf('.') - 1, t.indexOf('.') + 1, t.length - 1]) {
      const bad = t.slice(0, i) + flip(t[i]) + t.slice(i + 1);
      expect(await verifySession(bad, SECRET, NOW)).toBeNull();
    }
  });

  it('rejects a wrong secret', async () => {
    const t = await signSession({ email: 'editor@example.org', exp: NOW + 3600 }, SECRET);
    expect(await verifySession(t, 'b'.repeat(40), NOW)).toBeNull();
  });

  it('rejects an expired token', async () => {
    const t = await signSession({ email: 'editor@example.org', exp: NOW - 1 }, SECRET);
    expect(await verifySession(t, SECRET, NOW)).toBeNull();
    const t2 = await signSession({ email: 'editor@example.org', exp: NOW }, SECRET);
    expect(await verifySession(t2, SECRET, NOW)).toBeNull();
  });

  it('rejects a token whose lifetime is longer than a session', async () => {
    const t = await signSession({ email: 'editor@example.org', exp: NOW + SESSION_TTL_SECONDS + 3600 }, SECRET);
    expect(await verifySession(t, SECRET, NOW)).toBeNull();
  });

  it('rejects malformed tokens and extra segments', async () => {
    const t = await signSession({ email: 'editor@example.org', exp: NOW + 3600 }, SECRET);
    for (const bad of ['', '.', 'abc', 'a.b', `${t}.x`, `x.${t}`, t.replace('.', '..'), `${t} `, t.split('.')[0]]) {
      expect(await verifySession(bad, SECRET, NOW)).toBeNull();
    }
  });

  it('rejects a payload without an email, even if correctly signed', async () => {
    const t = await signSession({ email: '', exp: NOW + 3600 } as never, SECRET).catch(() => null);
    if (t) expect(await verifySession(t, SECRET, NOW)).toBeNull();
  });

  it('refuses to sign or verify with a short secret', async () => {
    await expect(signSession({ email: 'e@x.org', exp: NOW + 60 }, 'short')).rejects.toThrow();
    const t = await signSession({ email: 'e@x.org', exp: NOW + 60 }, SECRET);
    expect(await verifySession(t, 'short', NOW)).toBeNull();
  });
});
