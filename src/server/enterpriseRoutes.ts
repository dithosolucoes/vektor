import type { Express, Request, RequestHandler } from 'express';
import { z } from 'zod';
import {
  requireRole,
  resolveUserFromRequest,
  userCanAccessBrand,
  userCanAccessCompany,
  userCanAccessFunnel,
} from './auth.ts';
import {
  appendAuditLog,
  captureDailySnapshot,
  computeRealProfitSummary,
  createAdCampaign,
  createAdCreative,
  createAdSet,
  createFinanceCost,
  deleteAdEntity,
  deleteFinanceCost,
  getEnterpriseSummary,
  listAdHierarchy,
  listAuditLogs,
  listBrandChannelConfigs,
  listCustomers,
  listDailySnapshots,
  listFinanceCosts,
  listOrders,
  recordOrderTransaction,
  syncCustomersFromAllFunnels,
  updateOrderStatus,
  upsertBrandChannelConfig,
  upsertCustomerProfile,
} from './enterpriseLedger.ts';
import { validateSafeWebhookUrl } from './store.ts';

type RequireScopeFn = (scope: 'funnels:read' | 'funnels:write' | 'metrics:write') => RequestHandler;

function actorFromReq(req: Request) {
  const user = resolveUserFromRequest(req);
  return {
    actorId: user?.id,
    actorName: user?.name || 'Operador',
    actorRole: user?.role || 'local',
  };
}

function scopeFromQuery(req: Request) {
  return {
    companyId: typeof req.query.companyId === 'string' && req.query.companyId.trim() ? req.query.companyId.trim() : undefined,
    brandId: typeof req.query.brandId === 'string' && req.query.brandId.trim() ? req.query.brandId.trim() : undefined,
    funnelId: typeof req.query.funnelId === 'string' && req.query.funnelId.trim() ? req.query.funnelId.trim() : undefined,
  };
}

export function registerEnterpriseRoutes(app: Express, requireScope: RequireScopeFn): void {
  app.get('/api/v1/enterprise/summary', requireScope('funnels:read'), async (req, res) => {
    try {
      const scope = scopeFromQuery(req);
      const [counts, profit] = await Promise.all([
        Promise.resolve(getEnterpriseSummary()),
        computeRealProfitSummary(undefined, scope),
      ]);
      res.json({ counts, profit });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao carregar resumo.' });
    }
  });

  // 1. Unified Cross-Funnel Customers (LTV)
  app.get('/api/v1/enterprise/customers', requireScope('funnels:read'), (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q : undefined;
    const scope = scopeFromQuery(req);
    const user = resolveUserFromRequest(req);
    const rows = listCustomers({ query, ...scope }).filter((c) => {
      if (!user) return true;
      if (userCanAccessCompany(user, c.companyId) || userCanAccessBrand(user, c.brandId, c.companyId)) return true;
      return c.funnelIds.some((fid) => userCanAccessFunnel(user, { id: fid, companyId: c.companyId, brandId: c.brandId }));
    });
    res.json({ customers: rows });
  });

  app.post('/api/v1/enterprise/customers', requireScope('funnels:write'), (req, res) => {
    try {
      const parsed = z
        .object({
          name: z.string().min(1).max(160),
          email: z.string().max(180).optional(),
          phone: z.string().max(40).optional(),
          companyId: z.string().max(80).optional(),
          brandId: z.string().max(80).optional(),
          funnelId: z.string().max(80).optional(),
          tags: z.array(z.string().max(50)).optional(),
          productsBought: z.array(z.string().max(80)).optional(),
        })
        .parse(req.body);
      const customer = upsertCustomerProfile(parsed);
      appendAuditLog({
        ...actorFromReq(req),
        action: 'customer_upsert',
        entityType: 'customer',
        entityId: customer.id,
        summary: `Cliente atualizado: ${customer.name}`,
      });
      res.status(201).json({ customer });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Cliente inválido.' });
    }
  });

  app.post('/api/v1/enterprise/customers/sync', requireScope('funnels:write'), async (req, res) => {
    try {
      const out = await syncCustomersFromAllFunnels();
      appendAuditLog({
        ...actorFromReq(req),
        action: 'customers_sync',
        entityType: 'customer',
        summary: `Sincronização de clientes: ${out.customersCount} perfis únicos (${out.syncedLeads} leads).`,
      });
      res.json({ ...out, customers: listCustomers() });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao sincronizar clientes.' });
    }
  });

  // 2. Individual Orders / Transactions
  app.get('/api/v1/enterprise/orders', requireScope('funnels:read'), (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const scope = scopeFromQuery(req);
    const user = resolveUserFromRequest(req);
    const rows = listOrders({ status, ...scope }).filter((o) => {
      if (!user) return true;
      return userCanAccessFunnel(user, { id: o.funnelId || '', companyId: o.companyId, brandId: o.brandId });
    });
    res.json({ orders: rows });
  });

  app.post('/api/v1/enterprise/orders', requireScope('funnels:write'), (req, res) => {
    try {
      const parsed = z
        .object({
          externalId: z.string().max(120).optional(),
          provider: z.string().min(1).max(40).default('manual'),
          status: z.enum(['pending', 'paid', 'refunded', 'chargeback', 'failed']).default('paid'),
          orderKind: z.enum(['main', 'bump', 'upsell', 'downsell', 'renewal']).optional(),
          companyId: z.string().max(80).optional(),
          brandId: z.string().max(80).optional(),
          productId: z.string().max(80).optional(),
          funnelId: z.string().max(80).optional(),
          nodeId: z.string().max(80).optional(),
          customerName: z.string().max(160).optional(),
          customerEmail: z.string().max(180).optional(),
          customerPhone: z.string().max(40).optional(),
          grossAmount: z.number().min(0).max(10_000_000),
          gatewayFee: z.number().min(0).max(1_000_000).optional(),
          taxAmount: z.number().min(0).max(1_000_000).optional(),
          commissionAmount: z.number().min(0).max(1_000_000).optional(),
        })
        .parse(req.body);
      const order = recordOrderTransaction(parsed);
      appendAuditLog({
        ...actorFromReq(req),
        action: 'order_recorded',
        entityType: 'order',
        entityId: order.id,
        summary: `Pedido registrado (${order.provider}): R$ ${order.grossAmount.toFixed(2)} — ${order.status}`,
      });
      res.status(201).json({ order });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Pedido inválido.' });
    }
  });

  app.patch('/api/v1/enterprise/orders/:id', requireScope('funnels:write'), (req, res) => {
    try {
      const parsed = z
        .object({
          status: z.enum(['pending', 'paid', 'refunded', 'chargeback', 'failed']),
        })
        .parse(req.body);
      const order = updateOrderStatus(String(req.params.id), parsed.status);
      if (!order) {
        res.status(404).json({ error: 'Pedido não encontrado.' });
        return;
      }
      appendAuditLog({
        ...actorFromReq(req),
        action: 'order_status_updated',
        entityType: 'order',
        entityId: order.id,
        summary: `Status do pedido ${order.id} alterado para ${order.status}`,
      });
      res.json({ order });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Status inválido.' });
    }
  });

  // 3. Real Finance Costs & Net Profit (P&L)
  app.get('/api/v1/enterprise/profit', requireScope('funnels:read'), async (req, res) => {
    const month = typeof req.query.month === 'string' ? req.query.month : undefined;
    const scope = scopeFromQuery(req);
    const profit = await computeRealProfitSummary(month, scope);
    res.json({ profit, costs: listFinanceCosts(month, scope) });
  });

  app.post('/api/v1/enterprise/costs', requireScope('funnels:write'), (req, res) => {
    try {
      const parsed = z
        .object({
          companyId: z.string().max(80).optional(),
          brandId: z.string().max(80).optional(),
          funnelId: z.string().max(80).optional(),
          category: z.enum(['fixed', 'tax', 'commission', 'gateway', 'software', 'payroll', 'other']),
          label: z.string().min(1).max(160),
          amount: z.number().min(0).max(10_000_000),
          competenceMonth: z.string().regex(/^\d{4}-\d{2}$/),
          recurring: z.boolean().optional(),
          notes: z.string().max(400).optional(),
        })
        .parse(req.body);
      const cost = createFinanceCost(parsed);
      appendAuditLog({
        ...actorFromReq(req),
        action: 'finance_cost_created',
        entityType: 'finance_cost',
        entityId: cost.id,
        summary: `Custo lançado (${cost.category}): ${cost.label} — R$ ${cost.amount.toFixed(2)}`,
      });
      res.status(201).json({ cost });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Custo inválido.' });
    }
  });

  app.delete('/api/v1/enterprise/costs/:id', requireScope('funnels:write'), (req, res) => {
    const deleted = deleteFinanceCost(String(req.params.id));
    if (deleted) {
      appendAuditLog({
        ...actorFromReq(req),
        action: 'finance_cost_deleted',
        entityType: 'finance_cost',
        entityId: String(req.params.id),
        summary: `Custo removido: ${req.params.id}`,
      });
    }
    res.json({ deleted });
  });

  // 4. Daily Metric Snapshots
  app.get('/api/v1/enterprise/snapshots', requireScope('funnels:read'), (req, res) => {
    const limit = Number(req.query.limit || 60);
    res.json({ snapshots: listDailySnapshots(limit) });
  });

  app.post('/api/v1/enterprise/snapshots', requireScope('funnels:write'), async (req, res) => {
    try {
      const dateKey = typeof req.body?.dateKey === 'string' ? req.body.dateKey : undefined;
      const snapshot = await captureDailySnapshot(dateKey);
      appendAuditLog({
        ...actorFromReq(req),
        action: 'snapshot_captured',
        entityType: 'snapshot',
        entityId: snapshot.id,
        summary: `Retrato diário salvo (${snapshot.dateKey}): receita R$ ${snapshot.grossRevenue.toFixed(2)}`,
      });
      res.status(201).json({ snapshot });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao capturar retrato diário.' });
    }
  });

  // 5. Ad Hierarchy (Campaign -> AdSet -> Creative)
  app.get('/api/v1/enterprise/ads', requireScope('funnels:read'), (req, res) => {
    res.json(listAdHierarchy(scopeFromQuery(req)));
  });

  app.post('/api/v1/enterprise/ads/campaigns', requireScope('funnels:write'), (req, res) => {
    try {
      const parsed = z
        .object({
          companyId: z.string().max(80).optional(),
          brandId: z.string().max(80).optional(),
          funnelId: z.string().max(80).optional(),
          platform: z.enum(['meta', 'google', 'tiktok', 'youtube', 'other']).default('meta'),
          name: z.string().min(1).max(160),
          dailyBudget: z.number().min(0).max(1_000_000).optional(),
          spend: z.number().min(0).max(10_000_000).optional(),
        })
        .parse(req.body);
      const campaign = createAdCampaign(parsed);
      res.status(201).json({ campaign });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Campanha inválida.' });
    }
  });

  app.post('/api/v1/enterprise/ads/adsets', requireScope('funnels:write'), (req, res) => {
    try {
      const parsed = z
        .object({
          campaignId: z.string().min(1),
          name: z.string().min(1).max(160),
          audience: z.string().max(240).optional(),
          spend: z.number().min(0).max(10_000_000).optional(),
        })
        .parse(req.body);
      const adSet = createAdSet(parsed);
      res.status(201).json({ adSet });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Conjunto inválido.' });
    }
  });

  app.post('/api/v1/enterprise/ads/creatives', requireScope('funnels:write'), (req, res) => {
    try {
      const parsed = z
        .object({
          adSetId: z.string().min(1),
          name: z.string().min(1).max(160),
          format: z.enum(['video', 'image', 'carousel', 'text']).default('video'),
          hook: z.string().max(300).optional(),
          creativeUrl: z.string().max(500).optional(),
          status: z.enum(['active', 'paused', 'winner', 'loser']).optional(),
          impressions: z.number().min(0).optional(),
          clicks: z.number().min(0).optional(),
          spend: z.number().min(0).optional(),
          leads: z.number().min(0).optional(),
          purchases: z.number().min(0).optional(),
          revenue: z.number().min(0).optional(),
        })
        .parse(req.body);
      const creative = createAdCreative(parsed);
      res.status(201).json({ creative });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Criativo inválido.' });
    }
  });

  app.delete('/api/v1/enterprise/ads/:kind/:id', requireScope('funnels:write'), (req, res) => {
    const kind = String(req.params.kind);
    if (kind !== 'campaign' && kind !== 'adset' && kind !== 'creative') {
      res.status(400).json({ error: 'Tipo inválido.' });
      return;
    }
    res.json({ deleted: deleteAdEntity(kind, String(req.params.id)) });
  });

  // 6. Audit Log
  app.get('/api/v1/enterprise/audit', requireScope('funnels:read'), (req, res) => {
    const limit = Number(req.query.limit || 80);
    res.json({ logs: listAuditLogs(limit) });
  });

  // 7. Per-Brand Channel Configs (AES-256-GCM encrypted, masked on read)
  app.get('/api/v1/enterprise/brand-channels', requireScope('funnels:read'), (req, res) => {
    const user = resolveUserFromRequest(req);
    const brandIdFilter = typeof req.query.brandId === 'string' ? req.query.brandId.trim() : undefined;
    const rows = listBrandChannelConfigs().filter((ch) => {
      if (brandIdFilter && ch.brandId !== brandIdFilter) return false;
      if (user && !userCanAccessBrand(user, ch.brandId)) return false;
      return true;
    });
    res.json({ channels: rows });
  });

  app.post('/api/v1/enterprise/brand-channels', requireRole('manager'), (req, res) => {
    try {
      const parsed = z
        .object({
          brandId: z.string().min(1).max(120),
          whatsappPhoneId: z.string().max(120).optional(),
          whatsappToken: z.string().max(400).optional(),
          evolutionUrl: z.string().max(400).optional(),
          evolutionInstance: z.string().max(120).optional(),
          evolutionKey: z.string().max(400).optional(),
          metaAdAccountId: z.string().max(120).optional(),
          metaToken: z.string().max(400).optional(),
          googleAdsCustomerId: z.string().max(120).optional(),
          hotmartToken: z.string().max(400).optional(),
          kiwifyToken: z.string().max(400).optional(),
          stripeSecret: z.string().max(400).optional(),
          n8nWebhookUrl: z.string().max(400).optional(),
        })
        .parse(req.body);
      if (parsed.n8nWebhookUrl?.trim()) {
        validateSafeWebhookUrl(parsed.n8nWebhookUrl.trim());
      }
      if (parsed.evolutionUrl?.trim()) {
        validateSafeWebhookUrl(parsed.evolutionUrl.trim());
      }
      const config = upsertBrandChannelConfig(parsed);
      appendAuditLog({
        ...actorFromReq(req),
        action: 'brand_channel_updated',
        entityType: 'brand_channel',
        entityId: parsed.brandId,
        summary: `Canais da marca "${parsed.brandId}" atualizados (segredos criptografados).`,
      });
      res.status(201).json({ config });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Configuração inválida.' });
    }
  });
}
