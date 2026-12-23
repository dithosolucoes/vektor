import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  addShareReview,
  buildPublicShareSnapshot,
  createShareLink,
  deleteShareLink,
  listShareLinks,
  listShareReviews,
  resolveShareLinkByToken,
  rotateShareLinkToken,
  setShareReviewResolved,
  signShareUnlockToken,
  updateShareLink,
  verifyPasswordHash,
  verifyShareUnlockToken,
} from '../src/server/shareLinksStore.ts';
import type { Funnel, ProductRecord } from '../src/shared/types.ts';

const SHARE_FILE = path.resolve(process.cwd(), 'data', 'vektor-share-links.json');

function makeFunnel(overrides: Partial<Funnel> & { id: string; name: string }): Funnel {
  return {
    description: 'Descrição interna',
    category: 'trafego',
    status: 'ativo',
    mode: 'live',
    companyId: 'cmp-secret',
    brandId: 'brd-1',
    zones: [],
    nodes: [
      {
        id: 'n1',
        type: 'landing',
        category: 'page',
        label: 'Página Principal',
        x: 100,
        y: 100,
        metrics: {
          visitors: 1000,
          conversions: 120,
          conversionRate: 12,
          cost: 500,
          revenue: 9600,
          ticket: 80,
        },
        nodeSpec: {
          headline: 'Oferta real',
          apiKey: 'SHOULD_BE_STRIPPED',
          webhookSecret: 'SECRET_123',
          dailyBudget: 350,
        } as never,
        dossier: {
          creatives: [{ id: 'c1', name: 'Criativo 1', hook: 'Gancho real' }],
          scripts: [{ id: 's1', title: 'Script 1', content: 'Texto real' }],
          testHistory: [],
        } as never,
      } as never,
    ],
    edges: [{ id: 'e1', source: 'n1', target: 'n2', volume: 120, conversionRate: 12 } as never],
    leads: [{ id: 'lead-1', name: 'Cliente Secreto', email: 'secreto@exemplo.com' }] as never,
    recentEvents: [{ id: 'ev-1' }] as never,
    variations: [{ id: 'var-1' }] as never,
    versions: [{ id: 'ver-1' }] as never,
    documents: [{ id: 'doc-1' }] as never,
    currency: 'BRL',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    ...overrides,
  } as Funnel;
}

const createdIds: string[] = [];

afterEach(() => {
  while (createdIds.length > 0) {
    const id = createdIds.pop()!;
    deleteShareLink(id);
  }
});

describe('Isolated token-based share links', () => {
  it('stores only hashed tokens, supports rotation and revocation', () => {
    const { link, token } = createShareLink({
      title: 'Entrega teste',
      funnelIds: ['fun-a'],
      includeSubfunnels: false,
      showMetrics: true,
      showFinancials: false,
      showDossier: false,
    });
    createdIds.push(link.id);

    expect(token.startsWith('vfs_')).toBe(true);
    const rawFile = fs.readFileSync(SHARE_FILE, 'utf8');
    expect(rawFile).not.toContain(token);
    expect(listShareLinks().some((l) => l.id === link.id)).toBe(true);

    expect(resolveShareLinkByToken(token).status).toBe('ok');
    expect(resolveShareLinkByToken('vfs_invalid_token').status).toBe('not_found');

    const rotated = rotateShareLinkToken(link.id)!;
    expect(resolveShareLinkByToken(token).status).toBe('not_found');
    expect(resolveShareLinkByToken(rotated.token).status).toBe('ok');

    updateShareLink(link.id, { active: false });
    expect(resolveShareLinkByToken(rotated.token).status).toBe('revoked');
  });

  it('strictly isolates authorized funnels and strips PII, secrets, and gated data', () => {
    const baseNode = makeFunnel({ id: 'tmp', name: 'tmp' }).nodes[0];
    const parent = makeFunnel({
      id: 'fun-parent',
      name: 'Funil Principal',
      nodes: [
        {
          ...baseNode,
          id: 'n-child-ok',
          childFunnelId: 'fun-sub',
          productId: 'prod-1',
        },
        {
          ...baseNode,
          id: 'n-child-missing',
          childFunnelId: 'fun-nonexistent',
        },
      ],
    });
    const sub = makeFunnel({ id: 'fun-sub', name: 'Subfunil', parentFunnelId: 'fun-parent' });
    const other = makeFunnel({ id: 'fun-private', name: 'Funil Privado' });
    const products: ProductRecord[] = [
      {
        id: 'prod-1',
        companyId: 'cmp-secret',
        brandId: 'brd-1',
        name: 'Produto A',
        role: 'core',
        avgTicket: 997,
        status: 'ativo',
        createdAt: '',
        updatedAt: '',
      },
    ];

    // Without subfunnels
    const restricted = createShareLink({
      title: 'Apenas principal',
      funnelIds: ['fun-parent'],
      includeSubfunnels: false,
      showMetrics: false,
      showFinancials: false,
      showDossier: false,
    });
    createdIds.push(restricted.link.id);

    const snap = buildPublicShareSnapshot({
      link: restricted.link,
      allFunnels: [parent, sub, other],
      brandNameById: new Map([['brd-1', 'Marca Teste']]),
      products,
      listAssets: () => [],
    });

    expect(snap.funnels.map((f) => f.id)).toEqual(['fun-parent']);
    const out = snap.funnels[0];
    expect(out.leads).toEqual([]);
    expect(out.recentEvents).toEqual([]);
    expect(out.variations).toEqual([]);
    expect(out.documents).toEqual([]);
    expect(out.companyId).toBeUndefined();
    expect(out.description).toBe('');
    expect(out.nodes[0].childFunnelId).toBeUndefined(); // subfunnel disabled
    expect(out.nodes[1].childFunnelId).toBeUndefined(); // unknown/private blocked
    expect(out.nodes[0].metrics.visitors).toBe(0);
    expect(out.nodes[0].metrics.revenue).toBe(0);
    expect(out.nodes[0].dossier).toBeUndefined();
    expect((out.nodes[0].nodeSpec as Record<string, unknown>).apiKey).toBeUndefined();
    expect((out.nodes[0].nodeSpec as Record<string, unknown>).webhookSecret).toBeUndefined();
    expect((out.nodes[0].nodeSpec as Record<string, unknown>).dailyBudget).toBeUndefined();
    expect((out.nodes[0].nodeSpec as Record<string, unknown>).headline).toBe('Oferta real');
    expect(snap.products[0].avgTicket).toBe(0);

    // With subfunnels enabled, sub is included but unrelated fun-private is still excluded
    const withSub = createShareLink({
      title: 'Principal + sub',
      funnelIds: ['fun-parent'],
      includeSubfunnels: true,
      showMetrics: true,
      showFinancials: true,
      showDossier: true,
    });
    createdIds.push(withSub.link.id);

    const snap2 = buildPublicShareSnapshot({
      link: withSub.link,
      allFunnels: [parent, sub, other],
      brandNameById: new Map([['brd-1', 'Marca Teste']]),
      products,
      listAssets: () => [],
    });

    expect(snap2.funnels.map((f) => f.id).sort()).toEqual(['fun-parent', 'fun-sub']);
    expect(snap2.funnels[0].nodes[0].childFunnelId).toBe('fun-sub');
    expect(snap2.funnels[0].nodes[1].childFunnelId).toBeUndefined();
    expect(snap2.funnels[0].nodes[0].metrics.revenue).toBe(9600);
    expect(snap2.funnels[0].nodes[0].dossier?.scripts?.length).toBe(1);
    expect(snap2.products[0].avgTicket).toBe(997);
  });

  it('protects share links with scrypt passwords and HMAC unlock tokens', () => {
    const { link, token } = createShareLink({
      title: 'Entrega com senha',
      funnelIds: ['fun-secret'],
      includeSubfunnels: false,
      showMetrics: true,
      showFinancials: false,
      showDossier: false,
      password: 'Cliente@2026!',
    });
    createdIds.push(link.id);

    expect(link.hasPassword).toBe(true);
    const rawFile = fs.readFileSync(SHARE_FILE, 'utf8');
    expect(rawFile).not.toContain('Cliente@2026!');

    const resolved = resolveShareLinkByToken(token);
    expect(resolved.status).toBe('ok');
    if (resolved.status === 'ok') {
      expect(verifyPasswordHash('Cliente@2026!', resolved.passwordHash)).toBe(true);
      expect(verifyPasswordHash('wrong-pass', resolved.passwordHash)).toBe(false);
    }

    const unlockToken = signShareUnlockToken(link.id);
    expect(verifyShareUnlockToken(unlockToken, link.id)).toBe(true);
    expect(verifyShareUnlockToken(unlockToken, 'other-share-id')).toBe(false);
    expect(verifyShareUnlockToken(`${unlockToken}tampered`, link.id)).toBe(false);
  });

  it('supports client review comments, approval decisions, and owner resolution', () => {
    const { link } = createShareLink({
      title: 'Revisão cliente',
      funnelIds: ['fun-review'],
      includeSubfunnels: false,
      showMetrics: true,
      showFinancials: false,
      showDossier: true,
      allowComments: true,
    });
    createdIds.push(link.id);

    const created = addShareReview(link.id, {
      funnelId: 'fun-review',
      nodeId: 'n1',
      nodeLabel: 'Página Principal',
      authorName: 'Cliente Teste',
      kind: 'changes_requested',
      message: 'Ajustar headline principal.',
    });
    expect(created).not.toBeNull();
    expect(listShareReviews(link.id)).toHaveLength(1);
    expect(listShareReviews(link.id)[0].resolved).toBe(false);

    const resolved = setShareReviewResolved(link.id, created!.id, true);
    expect(resolved?.resolved).toBe(true);

    const meta = listShareLinks().find((l) => l.id === link.id);
    expect(meta?.reviewCount).toBe(1);
    expect(meta?.unresolvedReviewCount).toBe(0);
  });
});
