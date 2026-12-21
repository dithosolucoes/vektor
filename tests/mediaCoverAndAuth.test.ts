import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response } from 'express';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  claimInitialOwnerAccount,
  clearMediaSessionCookie,
  createTeamAccount,
  loginWithCredentials,
  resetAuthStoreForTests,
  resolveUserFromReadOnlyMediaRequest,
  resolveUserFromRequest,
  setMediaSessionCookie,
  userCanAccessFunnel,
} from '../src/server/auth.ts';
import {
  deleteFunnelAsset,
  inferNodeIdForAssetPath,
  listFunnelAssets,
  saveFunnelAsset,
} from '../src/server/funnelPackage.ts';
import type { Funnel } from '../src/shared/types.ts';

function createMockRes() {
  const cookies: string[] = [];
  const res = {
    append(name: string, value: string) {
      if (name.toLowerCase() === 'set-cookie') {
        cookies.push(value);
      }
      return res;
    },
  } as unknown as Response;
  return { res, cookies };
}

describe('Cover ordering, preferred cover detection, and read-only media cookie auth', () => {
  const testFunnelId = 'test-media-cover-ordering-fnl';
  const testFunnelDir = path.resolve(process.cwd(), 'data', 'funnel-assets', testFunnelId);
  const createdAssetIds: string[] = [];

  beforeEach(() => {
    resetAuthStoreForTests();
    createdAssetIds.length = 0;
  });

  afterEach(() => {
    for (const id of createdAssetIds) {
      try {
        deleteFunnelAsset(testFunnelId, id);
      } catch {
        // ignore cleanup errors
      }
    }
    if (fs.existsSync(testFunnelDir)) {
      fs.rmSync(testFunnelDir, { recursive: true, force: true });
    }
    resetAuthStoreForTests();
  });

  it('always sorts the cover asset first even when extra images are uploaded later', async () => {
    const cover = saveFunnelAsset({
      funnelId: testFunnelId,
      nodeId: 'home',
      originalName: 'home_capa.jpg',
      relativePath: 'midias/home_capa.jpg',
      buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]),
      setAsCover: true,
    });
    createdAssetIds.push(cover.id);

    await new Promise((r) => setTimeout(r, 15));

    const extra = saveFunnelAsset({
      funnelId: testFunnelId,
      nodeId: 'home',
      originalName: 'home_extra_02.jpg',
      relativePath: 'midias/home_extra_02.jpg',
      buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 4, 5, 6]),
      setAsCover: false,
    });
    createdAssetIds.push(extra.id);

    const listed = listFunnelAssets(testFunnelId, 'home');
    expect(listed.length).toBe(2);
    expect(listed[0].id).toBe(cover.id);
    expect(listed[0].isCover).toBe(true);
    expect(listed[1].id).toBe(extra.id);
    expect(listed[1].isCover).toBe(false);
  });

  it('identifies explicit node.media cover path vs extra image during matching', () => {
    const funnel = {
      id: testFunnelId,
      name: 'Funil Teste',
      description: '',
      category: 'perpetuo',
      status: 'ativo',
      mode: 'live',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      zones: [],
      edges: [],
      leads: [],
      recentEvents: [],
      metrics: {
        totalVisitors: 0,
        totalConversions: 0,
        conversionRate: 0,
        adSpend: 0,
        revenue: 0,
        roas: 0,
      },
      nodes: [
        {
          id: 'home',
          type: 'landing',
          label: 'Home',
          position: { x: 0, y: 0 },
          media: 'midias/home_capa.jpg',
          metrics: { visitors: 0, conversions: 0, dropoff: 0, revenue: 0 },
        },
      ],
    } as unknown as Funnel;

    const coverMatch = inferNodeIdForAssetPath('midias/home_capa.jpg', funnel);
    expect(coverMatch.nodeId).toBe('home');
    expect(coverMatch.isPreferredCover).toBe(true);

    const extraMatch = inferNodeIdForAssetPath('midias/home_extra.jpg', funnel);
    expect(extraMatch.isPreferredCover).toBe(false);
  });

  it('emits scoped HttpOnly Secure SameSite=None Partitioned cookie and enforces Bearer-only standard auth', () => {
    claimInitialOwnerAccount({
      name: 'Owner',
      email: 'owner@media.test',
      password: 'strong-password-1',
    });

    const restricted = createTeamAccount({
      name: 'Restrito',
      email: 'restrito@media.test',
      password: 'strong-password-2',
      role: 'viewer',
      accessMode: 'restricted',
      funnelIds: ['allowed-funnel'],
    });

    const login = loginWithCredentials({
      email: 'restrito@media.test',
      password: 'strong-password-2',
    });
    expect(login).not.toBeNull();
    if (!login) return;

    const { res, cookies } = createMockRes();
    setMediaSessionCookie(res, login.token);
    expect(cookies.length).toBe(1);
    expect(cookies[0]).toContain('vf_session=');
    expect(cookies[0]).toContain('Path=/api/funnels');
    expect(cookies[0]).toContain('HttpOnly');
    expect(cookies[0]).toContain('Secure');
    expect(cookies[0]).toContain('SameSite=None');
    expect(cookies[0]).toContain('Partitioned');

    const cookiePair = cookies[0].split(';')[0];
    const cookieOnlyReq = {
      headers: { cookie: cookiePair },
    } as unknown as Request;

    // Standard Bearer resolver MUST ignore cookie (mutations stay Bearer-only)
    expect(resolveUserFromRequest(cookieOnlyReq)).toBeNull();

    // Read-only media resolver accepts the HttpOnly cookie
    const resolved = resolveUserFromReadOnlyMediaRequest(cookieOnlyReq);
    expect(resolved?.id).toBe(restricted.id);
    expect(resolved && userCanAccessFunnel(resolved, { id: 'allowed-funnel' })).toBe(true);
    expect(resolved && userCanAccessFunnel(resolved, { id: 'forbidden-funnel' })).toBe(false);

    // Invalid cookie returns null
    const badCookieReq = {
      headers: { cookie: 'vf_session=invalid.token.value' },
    } as unknown as Request;
    expect(resolveUserFromReadOnlyMediaRequest(badCookieReq)).toBeNull();

    // Clear cookie sets Max-Age=0
    const clearMock = createMockRes();
    clearMediaSessionCookie(clearMock.res);
    expect(clearMock.cookies[0]).toContain('vf_session=');
    expect(clearMock.cookies[0]).toContain('Max-Age=0');
  });
});
