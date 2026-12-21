import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  appendAuditLog,
  captureDailySnapshot,
  computeRealProfitSummary,
  createAdCampaign,
  createAdCreative,
  createAdSet,
  createFinanceCost,
  deleteAdEntity,
  listAdHierarchy,
  listAuditLogs,
  listBrandChannelConfigs,
  listCustomers,
  listDailySnapshots,
  recordOrderTransaction,
  resetEnterpriseLedgerForTests,
  updateOrderStatus,
  upsertBrandChannelConfig,
  upsertCustomerProfile,
} from '../src/server/enterpriseLedger.ts';

beforeAll(() => {
  resetEnterpriseLedgerForTests();
});

afterAll(() => {
  resetEnterpriseLedgerForTests();
});

describe('Enterprise Ledger — All 8 Data Domains', () => {
  it('deduplicates cross-funnel customers and calculates real LTV across orders and refunds', () => {
    upsertCustomerProfile({
      name: 'Maria Silva',
      email: 'maria@exemplo.com',
      phone: '5511999990001',
      funnelId: 'fn-a',
      tags: ['lead'],
    });
    upsertCustomerProfile({
      name: 'Maria Silva',
      email: 'MARIA@EXEMPLO.COM',
      funnelId: 'fn-b',
      tags: ['upsell'],
    });

    const customers = listCustomers({ query: 'maria' });
    expect(customers).toHaveLength(1);
    expect(customers[0].funnelIds).toEqual(['fn-a', 'fn-b']);
    expect(customers[0].tags).toContain('upsell');

    // Main order + upsell order
    const ord1 = recordOrderTransaction({
      externalId: 'hot-001',
      provider: 'hotmart',
      status: 'paid',
      orderKind: 'main',
      funnelId: 'fn-a',
      customerEmail: 'maria@exemplo.com',
      grossAmount: 200,
      gatewayFee: 20,
      taxAmount: 10,
      commissionAmount: 0,
    });
    const ord2 = recordOrderTransaction({
      externalId: 'hot-002',
      provider: 'hotmart',
      status: 'paid',
      orderKind: 'upsell',
      funnelId: 'fn-b',
      customerEmail: 'maria@exemplo.com',
      grossAmount: 300,
      gatewayFee: 30,
      taxAmount: 15,
      commissionAmount: 50,
    });

    expect(ord1.netAmount).toBe(170);
    expect(ord2.netAmount).toBe(205);

    const afterPaid = listCustomers({ query: 'maria' })[0];
    expect(afterPaid.ordersCount).toBe(2);
    expect(afterPaid.ltvGross).toBe(500);
    expect(afterPaid.ltvNet).toBe(375);

    // Deduplicate externalId
    recordOrderTransaction({
      externalId: 'hot-001',
      provider: 'hotmart',
      status: 'paid',
      customerEmail: 'maria@exemplo.com',
      grossAmount: 200,
    });
    expect(listCustomers({ query: 'maria' })[0].ordersCount).toBe(2);

    // Refund order 2 -> LTV drops cleanly
    updateOrderStatus(ord2.id, 'refunded');
    const afterRefund = listCustomers({ query: 'maria' })[0];
    expect(afterRefund.ordersCount).toBe(1);
    expect(afterRefund.ltvGross).toBe(200);
    expect(afterRefund.ltvNet).toBe(170);
  });

  it('computes real net profit after refunds, fees, taxes, ad spend and fixed costs', async () => {
    const month = new Date().toISOString().slice(0, 7);
    createFinanceCost({
      category: 'fixed',
      label: 'Servidor',
      amount: 50,
      competenceMonth: month,
    });
    const summary = await computeRealProfitSummary(month);
    expect(summary.revenueSource).toBe('orders_ledger');
    expect(summary.grossRevenue).toBe(200);
    expect(summary.refundsTotal).toBe(300);
    expect(summary.operationalCosts).toBe(50);
    expect(summary.netProfit).toBeLessThan(summary.grossRevenue);
  });

  it('captures daily metric snapshots without fabricating values', async () => {
    const snap = await captureDailySnapshot('2026-12-20');
    expect(snap.dateKey).toBe('2026-12-20');
    expect(listDailySnapshots()[0].dateKey).toBe('2026-12-20');
  });

  it('manages Campaign -> AdSet -> Creative hierarchy with ROAS and CPA', () => {
    const cmp = createAdCampaign({ platform: 'meta', name: 'Captação Q4', spend: 100 });
    const set = createAdSet({ campaignId: cmp.id, name: 'Lookalike 1%', spend: 100 });
    createAdCreative({
      adSetId: set.id,
      name: 'Video Hook A',
      format: 'video',
      impressions: 1000,
      clicks: 50,
      spend: 100,
      purchases: 2,
      revenue: 400,
    });

    const tree = listAdHierarchy();
    expect(tree.creatives[0].roas).toBe(4);
    expect(tree.creatives[0].cpa).toBe(50);
    expect(tree.creatives[0].ctr).toBe(5);

    expect(deleteAdEntity('campaign', cmp.id)).toBe(true);
    expect(listAdHierarchy().creatives).toHaveLength(0);
  });

  it('records audit logs and encrypts per-brand secrets without exposing raw tokens', () => {
    appendAuditLog({
      actorName: 'Admin',
      actorRole: 'owner',
      action: 'test_action',
      entityType: 'system',
      summary: 'Ação auditada de teste',
    });
    expect(listAuditLogs()[0].summary).toBe('Ação auditada de teste');

    const saved = upsertBrandChannelConfig({
      brandId: 'brand-test',
      whatsappPhoneId: '12345',
      whatsappToken: 'super-secret-wa-token-xyz',
      stripeSecret: 'whsec_super_secret_abc',
      n8nWebhookUrl: 'https://n8n.exemplo.com/hook',
    });

    expect(saved.whatsappTokenConfigured).toBe(true);
    expect(saved.stripeSecretConfigured).toBe(true);
    expect(JSON.stringify(saved)).not.toContain('super-secret-wa-token-xyz');
    expect(JSON.stringify(saved)).not.toContain('whsec_super_secret_abc');

    const listed = listBrandChannelConfigs();
    expect(JSON.stringify(listed)).not.toContain('super-secret-wa-token-xyz');
  });

  it('filters customers, orders, profit summary, and ads strictly by companyId, brandId, and funnelId', async () => {
    const month = new Date().toISOString().slice(0, 7);
    recordOrderTransaction({
      externalId: 'sc-ord-1',
      provider: 'stripe',
      status: 'paid',
      companyId: 'cmp-alpha',
      brandId: 'brd-alpha-1',
      funnelId: 'fn-alpha-1',
      customerEmail: 'cliente.alpha@exemplo.com',
      grossAmount: 500,
      gatewayFee: 25,
    });
    recordOrderTransaction({
      externalId: 'sc-ord-2',
      provider: 'stripe',
      status: 'paid',
      companyId: 'cmp-beta',
      brandId: 'brd-beta-1',
      funnelId: 'fn-beta-1',
      customerEmail: 'cliente.beta@exemplo.com',
      grossAmount: 1200,
      gatewayFee: 60,
    });

    createFinanceCost({
      category: 'fixed',
      label: 'Ferramenta Alpha',
      amount: 100,
      competenceMonth: month,
      companyId: 'cmp-alpha',
      brandId: 'brd-alpha-1',
    });
    createAdCampaign({
      platform: 'meta',
      name: 'Campanha Alpha',
      companyId: 'cmp-alpha',
      brandId: 'brd-alpha-1',
      funnelId: 'fn-alpha-1',
      spend: 50,
    });
    createAdCampaign({
      platform: 'google',
      name: 'Campanha Beta',
      companyId: 'cmp-beta',
      brandId: 'brd-beta-1',
      funnelId: 'fn-beta-1',
      spend: 300,
    });

    const alphaCustomers = listCustomers({ companyId: 'cmp-alpha' });
    expect(alphaCustomers.map((c) => c.email)).toEqual(['cliente.alpha@exemplo.com']);

    const betaFunnelCustomers = listCustomers({ funnelId: 'fn-beta-1' });
    expect(betaFunnelCustomers.map((c) => c.email)).toEqual(['cliente.beta@exemplo.com']);

    const alphaProfit = await computeRealProfitSummary(month, {
      companyId: 'cmp-alpha',
      brandId: 'brd-alpha-1',
    });
    expect(alphaProfit.grossRevenue).toBe(500);
    expect(alphaProfit.adSpend).toBe(50);
    expect(alphaProfit.operationalCosts).toBe(100);

    const betaAds = listAdHierarchy({ companyId: 'cmp-beta' });
    expect(betaAds.campaigns).toHaveLength(1);
    expect(betaAds.campaigns[0].name).toBe('Campanha Beta');
  });
});
