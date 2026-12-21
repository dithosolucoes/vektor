import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  claimInitialOwnerAccount,
  getAuthStatus,
  isAuthEnforced,
  loginWithCredentials,
  requireRole,
  resetAuthStoreForTests,
} from '../src/server/auth.ts';
import { exportFunnelPackageZip, importFunnelPackageZip } from '../src/server/funnelPackage.ts';
import { deleteFunnel } from '../src/server/store.ts';

function mockReqRes(authHeader?: string) {
  const req = {
    headers: authHeader ? { authorization: authHeader } : {},
  } as unknown as Parameters<ReturnType<typeof requireRole>>[0];
  let statusCode = 200;
  let body: unknown;
  const res = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return res;
    },
  } as unknown as Parameters<ReturnType<typeof requireRole>>[1];
  const next = vi.fn();
  return { req, res, next, getStatus: () => statusCode, getBody: () => body };
}

describe('Production Readiness — Auth Fail-Closed, Git Hygiene, Prisma Sync & Au!Happy ZIP Bench', () => {
  const origNodeEnv = process.env.NODE_ENV;
  const origApiRequireAuth = process.env.API_REQUIRE_AUTH;
  const origAdminPasscode = process.env.ADMIN_PASSCODE;
  const origAllowUnauth = process.env.ALLOW_UNAUTHENTICATED_PROD;

  afterEach(() => {
    process.env.NODE_ENV = origNodeEnv;
    if (origApiRequireAuth === undefined) delete process.env.API_REQUIRE_AUTH;
    else process.env.API_REQUIRE_AUTH = origApiRequireAuth;
    if (origAdminPasscode === undefined) delete process.env.ADMIN_PASSCODE;
    else process.env.ADMIN_PASSCODE = origAdminPasscode;
    if (origAllowUnauth === undefined) delete process.env.ALLOW_UNAUTHENTICATED_PROD;
    else process.env.ALLOW_UNAUTHENTICATED_PROD = origAllowUnauth;
    resetAuthStoreForTests();
  });

  it('fails closed automatically when NODE_ENV=production even without API_REQUIRE_AUTH or ADMIN_PASSCODE', () => {
    resetAuthStoreForTests();
    delete process.env.API_REQUIRE_AUTH;
    delete process.env.ADMIN_PASSCODE;
    delete process.env.ALLOW_UNAUTHENTICATED_PROD;
    process.env.NODE_ENV = 'production';

    expect(isAuthEnforced()).toBe(true);
    const status = getAuthStatus();
    expect(status.enforced).toBe(true);
    expect(status.failClosedInProd).toBe(true);
    expect(status.needsClaimInProd).toBe(true);

    // Unauthenticated caller must get 401
    const unauth = mockReqRes();
    requireRole('viewer')(unauth.req, unauth.res, unauth.next);
    expect(unauth.getStatus()).toBe(401);
    expect(unauth.next).not.toHaveBeenCalled();

    // After claiming owner and authenticating with Bearer token, caller succeeds
    const claimed = claimInitialOwnerAccount({
      name: 'Dono Prod',
      email: 'dono@vektor.test',
      password: 'strongpassword123',
    });
    const login = loginWithCredentials({ email: 'dono@vektor.test', password: 'strongpassword123' });
    expect(login?.token).toBeTruthy();

    const authed = mockReqRes(`Bearer ${claimed.token}`);
    requireRole('owner')(authed.req, authed.res, authed.next);
    expect(authed.next).toHaveBeenCalledTimes(1);
    expect(getAuthStatus(claimed.user).needsClaimInProd).toBe(false);
  });

  it('keeps local JSON stores and uploaded media ignored in .gitignore and syncs Prisma schema fields', () => {
    const gitignore = fs.readFileSync(path.resolve(process.cwd(), '.gitignore'), 'utf8');
    expect(gitignore).toContain('data/*.json');
    expect(gitignore).toContain('data/brain-uploads/');
    expect(gitignore).toContain('data/funnel-assets/');
    expect(gitignore).toContain('data/ecosystem-snapshots/');
    expect(gitignore).toContain('data/auto-backups/');

    const readme = fs.readFileSync(path.resolve(process.cwd(), 'README.md'), 'utf8');
    expect(readme).toContain('DATABASE_URL');
    expect(readme).toContain('NODE_ENV=production');
    expect(readme).toContain('Dono / Holding');

    const schema = fs.readFileSync(path.resolve(process.cwd(), 'prisma/schema.prisma'), 'utf8');
    expect(schema).toContain('nodeSpec');
    expect(schema).toContain('automationConfig');
    expect(schema).toContain('approval      Json?');
    expect(schema).toContain('legalBasis');
    expect(schema).toContain('sourceFunnelId');

    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
    const prodRouteIdx = serverSrc.indexOf('registerProductionRoutes(app, requireScope)');
    const entRouteIdx = serverSrc.indexOf('registerEnterpriseRoutes(app, requireScope)');
    const api404Idx = serverSrc.indexOf("app.use('/api', (_req, res) =>");
    expect(prodRouteIdx).toBeGreaterThan(0);
    expect(entRouteIdx).toBeGreaterThan(0);
    expect(api404Idx).toBeGreaterThan(prodRouteIdx);
    expect(api404Idx).toBeGreaterThan(entRouteIdx);
  });

  it('imports and round-trips an Au!Happy-style multi-stage funnel ZIP with simulator, pricing, checkout, PIX, WhatsApp and assets intact', async () => {
    const zip = new JSZip();
    const funnelManifest = {
      name: 'Bench Au!Happy Completo',
      description: 'Fluxo completo Meta -> LP -> Simulador 3 etapas -> Comparativo -> Checkout -> PIX -> WhatsApp -> Compra',
      category: 'perpetuo',
      nodes: [
        {
          id: 'au-meta',
          type: 'meta_campaign',
          category: 'traffic',
          label: 'Meta Ads · Aquisição',
          x: 0,
          y: 0,
          nodeSpec: { objective: 'Leads', dailyBudget: 350, bidStrategy: 'CBO (Campanha)' },
          metrics: { visitors: 5000, conversions: 1200, conversionRate: 24, cost: 1800, revenue: 0 },
        },
        {
          id: 'au-lp',
          type: 'landing_page',
          category: 'page',
          label: 'LP Au!Happy',
          x: 320,
          y: 0,
          metrics: { visitors: 1200, conversions: 600, conversionRate: 50, cost: 0, revenue: 0 },
        },
        {
          id: 'au-sim',
          type: 'interactive_simulator',
          category: 'page',
          label: 'Simulador 3 Etapas',
          x: 640,
          y: 0,
          nodeSpec: { stepsCount: 3, goal: 'Calcular plano ideal' },
          metrics: { visitors: 600, conversions: 360, conversionRate: 60, cost: 0, revenue: 0 },
        },
        {
          id: 'au-pricing',
          type: 'pricing_table',
          category: 'page',
          label: 'Comparativo de Planos',
          x: 960,
          y: 0,
          nodeSpec: { plansCount: 3, highlightedPlan: 'Completo' },
          metrics: { visitors: 360, conversions: 140, conversionRate: 38.9, cost: 0, revenue: 0 },
        },
        {
          id: 'au-checkout',
          type: 'checkout',
          category: 'page',
          label: 'Checkout Plano',
          x: 1280,
          y: 0,
          metrics: { visitors: 140, conversions: 70, conversionRate: 50, cost: 0, revenue: 0 },
        },
        {
          id: 'au-pix',
          type: 'pix_generated',
          category: 'action',
          label: 'PIX Pendente',
          x: 1600,
          y: 120,
          metrics: { visitors: 70, conversions: 28, conversionRate: 40, cost: 0, revenue: 0 },
        },
        {
          id: 'au-wa',
          type: 'wa_reply',
          category: 'action',
          label: 'Recuperação WhatsApp',
          x: 1920,
          y: 120,
          metrics: { visitors: 42, conversions: 18, conversionRate: 42.9, cost: 0, revenue: 0 },
        },
        {
          id: 'au-buy',
          type: 'purchase',
          category: 'conversion',
          label: 'Assinatura Ativa',
          x: 2240,
          y: 0,
          metrics: { visitors: 88, conversions: 88, conversionRate: 100, cost: 0, revenue: 26312 },
        },
      ],
      edges: [
        { id: 'e1', source: 'au-meta', target: 'au-lp', conversionRate: 24, volume: 1200 },
        { id: 'e2', source: 'au-lp', target: 'au-sim', conversionRate: 50, volume: 600 },
        { id: 'e3', source: 'au-sim', target: 'au-pricing', conversionRate: 60, volume: 360 },
        { id: 'e4', source: 'au-pricing', target: 'au-checkout', conversionRate: 38.9, volume: 140 },
        { id: 'e5', source: 'au-checkout', target: 'au-pix', conversionRate: 50, volume: 70 },
        { id: 'e6', source: 'au-pix', target: 'au-wa', conversionRate: 60, volume: 42 },
        { id: 'e7', source: 'au-wa', target: 'au-buy', conversionRate: 42.9, volume: 18 },
      ],
    };

    zip.file('funnel.json', JSON.stringify(funnelManifest, null, 2));
    zip.file('assets/copy/lp-au-happy.md', '# Headline Au!Happy\nSimule o plano ideal para seu pet em 3 etapas.');
    const zipBuffer = await zip.generateAsync({ type: 'nodebuffer' });

    const imported = await importFunnelPackageZip(zipBuffer);
    try {
      expect(imported.funnel.nodes.length).toBe(8);
      expect(imported.funnel.edges.length).toBe(7);
      expect(imported.assetsImported.length).toBeGreaterThanOrEqual(1);

      const simNode = imported.funnel.nodes.find((n) => n.id === 'au-sim');
      expect(simNode?.type).toBe('interactive_simulator');
      expect(simNode?.nodeSpec?.stepsCount).toBe(3);

      const exportedZip = await exportFunnelPackageZip(imported.funnel.id);
      expect(exportedZip).toBeTruthy();
      const parsedBack = await JSZip.loadAsync(exportedZip!.buffer);
      const exportedJson = JSON.parse(await parsedBack.file('funnel.json')!.async('string')) as {
        nodes: Array<{ id: string; type: string }>;
        edges: Array<{ id: string }>;
      };
      expect(exportedJson.nodes.length).toBe(8);
      expect(exportedJson.edges.length).toBe(7);
      expect(exportedJson.nodes.some((n) => n.type === 'pricing_table')).toBe(true);
      expect(exportedJson.nodes.some((n) => n.type === 'meta_campaign')).toBe(true);
    } finally {
      await deleteFunnel(imported.funnel.id);
    }
  });
});
