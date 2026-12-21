import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { listFunnels } from './store.ts';

// ============================================================================
// Types — All 8 Enterprise Data Domains
// ============================================================================

export interface CustomerProfileRecord {
  id: string;
  companyId?: string;
  brandId?: string;
  name: string;
  email?: string;
  phone?: string;
  tags: string[];
  productsBought: string[];
  funnelIds: string[];
  ordersCount: number;
  ltvGross: number;
  ltvNet: number;
  optedOut: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
}

export type OrderStatus = 'pending' | 'paid' | 'refunded' | 'chargeback' | 'failed';
export type OrderKind = 'main' | 'bump' | 'upsell' | 'downsell' | 'renewal';

export interface OrderTransactionRecord {
  id: string;
  externalId?: string;
  provider: string;
  status: OrderStatus;
  orderKind: OrderKind;
  companyId?: string;
  brandId?: string;
  productId?: string;
  funnelId?: string;
  nodeId?: string;
  customerId?: string;
  customerEmail?: string;
  customerName?: string;
  grossAmount: number;
  gatewayFee: number;
  taxAmount: number;
  commissionAmount: number;
  netAmount: number;
  paidAt?: string;
  refundedAt?: string;
  createdAt: string;
}

export interface DailyMetricSnapshotRecord {
  id: string;
  dateKey: string;
  scopeType: 'global' | 'funnel' | 'brand';
  scopeId: string;
  spend: number;
  clicks: number;
  leads: number;
  orders: number;
  grossRevenue: number;
  netRevenue: number;
  fixedCosts: number;
  netProfit: number;
  cpa: number;
  roas: number;
  conversionRate: number;
  createdAt: string;
}

export type FinanceCostCategory =
  | 'fixed'
  | 'tax'
  | 'commission'
  | 'gateway'
  | 'software'
  | 'payroll'
  | 'other';

export interface FinanceCostRecord {
  id: string;
  companyId?: string;
  brandId?: string;
  funnelId?: string;
  category: FinanceCostCategory;
  label: string;
  amount: number;
  competenceMonth: string; // YYYY-MM
  recurring: boolean;
  notes?: string;
  createdAt: string;
}

export interface AdCampaignRecord {
  id: string;
  companyId?: string;
  brandId?: string;
  funnelId?: string;
  platform: 'meta' | 'google' | 'tiktok' | 'youtube' | 'other';
  externalId?: string;
  name: string;
  status: 'active' | 'paused' | 'archived';
  dailyBudget: number;
  spend: number;
  createdAt: string;
}

export interface AdSetRecord {
  id: string;
  campaignId: string;
  name: string;
  audience?: string;
  status: 'active' | 'paused' | 'archived';
  spend: number;
  createdAt: string;
}

export interface AdCreativeRecord {
  id: string;
  adSetId: string;
  name: string;
  format: 'video' | 'image' | 'carousel' | 'text';
  hook?: string;
  creativeUrl?: string;
  status: 'active' | 'paused' | 'winner' | 'loser';
  impressions: number;
  clicks: number;
  spend: number;
  leads: number;
  purchases: number;
  revenue: number;
  createdAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorId?: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
  createdAt: string;
}

interface StoredBrandChannelConfig {
  brandId: string;
  whatsappPhoneId?: string;
  whatsappTokenEnc?: string;
  evolutionUrl?: string;
  evolutionInstance?: string;
  evolutionKeyEnc?: string;
  metaAdAccountId?: string;
  metaTokenEnc?: string;
  googleAdsCustomerId?: string;
  hotmartTokenEnc?: string;
  kiwifyTokenEnc?: string;
  stripeSecretEnc?: string;
  n8nWebhookUrl?: string;
  updatedAt: string;
}

export interface SafeBrandChannelConfig {
  brandId: string;
  whatsappPhoneId?: string;
  whatsappTokenConfigured: boolean;
  evolutionUrl?: string;
  evolutionInstance?: string;
  evolutionKeyConfigured: boolean;
  metaAdAccountId?: string;
  metaTokenConfigured: boolean;
  googleAdsCustomerId?: string;
  hotmartTokenConfigured: boolean;
  kiwifyTokenConfigured: boolean;
  stripeSecretConfigured: boolean;
  n8nWebhookUrl?: string;
  updatedAt: string;
}

interface EnterpriseLedgerFile {
  customers: CustomerProfileRecord[];
  orders: OrderTransactionRecord[];
  snapshots: DailyMetricSnapshotRecord[];
  costs: FinanceCostRecord[];
  campaigns: AdCampaignRecord[];
  adSets: AdSetRecord[];
  creatives: AdCreativeRecord[];
  auditLogs: AuditLogRecord[];
  brandChannels: StoredBrandChannelConfig[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const LEDGER_FILE = path.join(DATA_DIR, 'vektor-enterprise-ledger.json');

// Secret encryption key comes from env or ephemeral in-memory random bytes (never written to disk)
const EPHEMERAL_CRYPTO_KEY = crypto.randomBytes(32);
function getEncryptionKey(): Buffer {
  const raw = process.env.BRAND_CONFIG_KEY?.trim() || process.env.SESSION_SECRET?.trim();
  return raw ? crypto.createHash('sha256').update(raw).digest() : EPHEMERAL_CRYPTO_KEY;
}

function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptSecret(token: string | undefined): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const [ivB64, tagB64, dataB64] = parts;
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getEncryptionKey(),
      Buffer.from(ivB64, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64url')),
      decipher.final(),
    ]);
    return dec.toString('utf8');
  } catch {
    return null;
  }
}

function emptyLedger(): EnterpriseLedgerFile {
  return {
    customers: [],
    orders: [],
    snapshots: [],
    costs: [],
    campaigns: [],
    adSets: [],
    creatives: [],
    auditLogs: [],
    brandChannels: [],
  };
}

function readLedger(): EnterpriseLedgerFile {
  try {
    if (fs.existsSync(LEDGER_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LEDGER_FILE, 'utf8')) as Partial<EnterpriseLedgerFile>;
      return {
        customers: Array.isArray(parsed.customers) ? parsed.customers : [],
        orders: Array.isArray(parsed.orders) ? parsed.orders : [],
        snapshots: Array.isArray(parsed.snapshots) ? parsed.snapshots : [],
        costs: Array.isArray(parsed.costs) ? parsed.costs : [],
        campaigns: Array.isArray(parsed.campaigns) ? parsed.campaigns : [],
        adSets: Array.isArray(parsed.adSets) ? parsed.adSets : [],
        creatives: Array.isArray(parsed.creatives) ? parsed.creatives : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        brandChannels: Array.isArray(parsed.brandChannels) ? parsed.brandChannels : [],
      };
    }
  } catch {
    // ignore corrupt file
  }
  return emptyLedger();
}

function writeLedger(data: EnterpriseLedgerFile): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${LEDGER_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, LEDGER_FILE);
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function normalizeEmail(email?: string): string | undefined {
  const clean = (email ?? '').trim().toLowerCase();
  return clean && clean.includes('@') ? clean : undefined;
}

function normalizePhone(phone?: string): string | undefined {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits.length >= 8 ? digits : undefined;
}

function recomputeCustomerLtv(data: EnterpriseLedgerFile, customerId: string): void {
  const cust = data.customers.find((c) => c.id === customerId);
  if (!cust) return;
  const paidOrders = data.orders.filter(
    (o) =>
      (o.customerId === customerId ||
        (cust.email && normalizeEmail(o.customerEmail) === cust.email)) &&
      o.status === 'paid',
  );
  cust.ordersCount = paidOrders.length;
  cust.ltvGross = round2(paidOrders.reduce((acc, o) => acc + o.grossAmount, 0));
  cust.ltvNet = round2(paidOrders.reduce((acc, o) => acc + o.netAmount, 0));
  for (const o of paidOrders) {
    if (o.productId && !cust.productsBought.includes(o.productId)) {
      cust.productsBought.push(o.productId);
    }
    if (o.funnelId && !cust.funnelIds.includes(o.funnelId)) {
      cust.funnelIds.push(o.funnelId);
    }
  }
}

// ============================================================================
// 1. Audit Log
// ============================================================================

export function appendAuditLog(entry: {
  actorId?: string;
  actorName?: string;
  actorRole?: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
}): AuditLogRecord {
  const data = readLedger();
  const record: AuditLogRecord = {
    id: `aud-${crypto.randomBytes(5).toString('hex')}`,
    actorId: entry.actorId,
    actorName: entry.actorName || 'Sistema',
    actorRole: entry.actorRole || 'system',
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    summary: entry.summary,
    createdAt: new Date().toISOString(),
  };
  data.auditLogs.unshift(record);
  if (data.auditLogs.length > 500) data.auditLogs.length = 500;
  writeLedger(data);
  return record;
}

export function listAuditLogs(limit = 80): AuditLogRecord[] {
  return readLedger().auditLogs.slice(0, Math.max(1, Math.min(200, limit)));
}

// ============================================================================
// 2. Unified Cross-Funnel Customer Profiles (LTV)
// ============================================================================

function findCustomer(
  data: EnterpriseLedgerFile,
  email?: string,
  phone?: string,
): CustomerProfileRecord | undefined {
  const normEmail = normalizeEmail(email);
  const normPhone = normalizePhone(phone);
  return data.customers.find(
    (c) =>
      (normEmail && c.email === normEmail) ||
      (normPhone && c.phone === normPhone),
  );
}

export function upsertCustomerProfile(input: {
  name: string;
  email?: string;
  phone?: string;
  companyId?: string;
  brandId?: string;
  funnelId?: string;
  tags?: string[];
  productsBought?: string[];
  optedOut?: boolean;
}): CustomerProfileRecord {
  const data = readLedger();
  const normEmail = normalizeEmail(input.email);
  const normPhone = normalizePhone(input.phone);
  const now = new Date().toISOString();
  let cust = findCustomer(data, normEmail, normPhone);

  if (!cust) {
    cust = {
      id: `cus-${crypto.randomBytes(5).toString('hex')}`,
      companyId: input.companyId,
      brandId: input.brandId,
      name: input.name.trim() || 'Cliente',
      email: normEmail,
      phone: normPhone,
      tags: [...new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean))],
      productsBought: [...new Set((input.productsBought ?? []).filter(Boolean))],
      funnelIds: input.funnelId ? [input.funnelId] : [],
      ordersCount: 0,
      ltvGross: 0,
      ltvNet: 0,
      optedOut: Boolean(input.optedOut),
      firstSeenAt: now,
      lastSeenAt: now,
    };
    data.customers.unshift(cust);
  } else {
    if (input.name.trim()) cust.name = input.name.trim();
    if (normEmail && !cust.email) cust.email = normEmail;
    if (normPhone && !cust.phone) cust.phone = normPhone;
    if (input.companyId) cust.companyId = input.companyId;
    if (input.brandId) cust.brandId = input.brandId;
    if (input.funnelId && !cust.funnelIds.includes(input.funnelId)) {
      cust.funnelIds.push(input.funnelId);
    }
    for (const t of input.tags ?? []) {
      const clean = t.trim();
      if (clean && !cust.tags.includes(clean)) cust.tags.push(clean);
    }
    for (const p of input.productsBought ?? []) {
      if (p && !cust.productsBought.includes(p)) cust.productsBought.push(p);
    }
    if (input.optedOut !== undefined) cust.optedOut = input.optedOut;
    cust.lastSeenAt = now;
  }

  recomputeCustomerLtv(data, cust.id);
  writeLedger(data);
  return cust;
}

export async function syncCustomersFromAllFunnels(): Promise<{
  syncedLeads: number;
  customersCount: number;
}> {
  const funnels = await listFunnels();
  const data = readLedger();
  const now = new Date().toISOString();
  let syncedLeads = 0;

  for (const fn of funnels) {
    for (const lead of fn.leads ?? []) {
      const normEmail = normalizeEmail(lead.email);
      const normPhone = normalizePhone(lead.phone);
      if (!normEmail && !normPhone) continue;
      syncedLeads += 1;

      let cust = findCustomer(data, normEmail, normPhone);
      if (!cust) {
        cust = {
          id: `cus-${crypto.randomBytes(5).toString('hex')}`,
          companyId: fn.companyId,
          brandId: fn.brandId,
          name: lead.name || 'Cliente',
          email: normEmail,
          phone: normPhone,
          tags: [lead.classification],
          productsBought: [],
          funnelIds: [fn.id],
          ordersCount: 0,
          ltvGross: 0,
          ltvNet: 0,
          optedOut: Boolean(lead.optedOut),
          firstSeenAt: lead.createdAt || now,
          lastSeenAt: lead.updatedAt || now,
        };
        data.customers.push(cust);
      } else {
        if (!cust.funnelIds.includes(fn.id)) cust.funnelIds.push(fn.id);
        if (lead.classification && !cust.tags.includes(lead.classification)) {
          cust.tags.push(lead.classification);
        }
        if (lead.optedOut) cust.optedOut = true;
        if (lead.updatedAt && lead.updatedAt > cust.lastSeenAt) {
          cust.lastSeenAt = lead.updatedAt;
        }
      }
      recomputeCustomerLtv(data, cust.id);
    }
  }

  data.customers.sort((a, b) => b.ltvNet - a.ltvNet || b.funnelIds.length - a.funnelIds.length);
  writeLedger(data);
  return { syncedLeads, customersCount: data.customers.length };
}

export interface LedgerScopeFilter {
  companyId?: string;
  brandId?: string;
  funnelId?: string;
}

export function listCustomers(
  filter?: { query?: string; companyId?: string; brandId?: string; funnelId?: string },
): CustomerProfileRecord[] {
  const q = (filter?.query ?? '').trim().toLowerCase();
  return readLedger().customers.filter((c) => {
    if (filter?.companyId && c.companyId !== filter.companyId) return false;
    if (filter?.brandId && c.brandId !== filter.brandId) return false;
    if (filter?.funnelId && !c.funnelIds.includes(filter.funnelId)) return false;
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      (c.email ?? '').toLowerCase().includes(q) ||
      (c.phone ?? '').includes(q) ||
      c.tags.some((t) => t.toLowerCase().includes(q))
    );
  });
}

// ============================================================================
// 3. Individual Orders / Transactions
// ============================================================================

export function recordOrderTransaction(input: {
  externalId?: string;
  provider: string;
  status: OrderStatus;
  orderKind?: OrderKind;
  companyId?: string;
  brandId?: string;
  productId?: string;
  funnelId?: string;
  nodeId?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  grossAmount: number;
  gatewayFee?: number;
  taxAmount?: number;
  commissionAmount?: number;
}): OrderTransactionRecord {
  const data = readLedger();
  const now = new Date().toISOString();

  // Deduplicate by externalId when provided
  if (input.externalId) {
    const existing = data.orders.find((o) => o.externalId === input.externalId);
    if (existing) {
      existing.status = input.status;
      if (input.status === 'refunded' || input.status === 'chargeback') {
        existing.refundedAt = now;
      }
      if (input.grossAmount > 0) {
        existing.grossAmount = round2(input.grossAmount);
        existing.netAmount = round2(
          existing.grossAmount - existing.gatewayFee - existing.taxAmount - existing.commissionAmount,
        );
      }
      if (existing.customerId) recomputeCustomerLtv(data, existing.customerId);
      writeLedger(data);
      return existing;
    }
  }

  let cust: CustomerProfileRecord | undefined;
  const normEmail = normalizeEmail(input.customerEmail);
  const normPhone = normalizePhone(input.customerPhone);
  if (normEmail || normPhone) {
    cust = findCustomer(data, normEmail, normPhone);
    if (!cust) {
      cust = {
        id: `cus-${crypto.randomBytes(5).toString('hex')}`,
        companyId: input.companyId,
        brandId: input.brandId,
        name: input.customerName?.trim() || 'Comprador',
        email: normEmail,
        phone: normPhone,
        tags: [input.provider],
        productsBought: input.productId ? [input.productId] : [],
        funnelIds: input.funnelId ? [input.funnelId] : [],
        ordersCount: 0,
        ltvGross: 0,
        ltvNet: 0,
        optedOut: false,
        firstSeenAt: now,
        lastSeenAt: now,
      };
      data.customers.unshift(cust);
    } else {
      cust.lastSeenAt = now;
      if (input.funnelId && !cust.funnelIds.includes(input.funnelId)) {
        cust.funnelIds.push(input.funnelId);
      }
    }
  }

  const gross = round2(Math.max(0, input.grossAmount));
  const fee = round2(Math.max(0, input.gatewayFee ?? 0));
  const tax = round2(Math.max(0, input.taxAmount ?? 0));
  const comm = round2(Math.max(0, input.commissionAmount ?? 0));
  const net = round2(gross - fee - tax - comm);

  const order: OrderTransactionRecord = {
    id: `ord-${crypto.randomBytes(5).toString('hex')}`,
    externalId: input.externalId,
    provider: input.provider,
    status: input.status,
    orderKind: input.orderKind ?? 'main',
    companyId: input.companyId,
    brandId: input.brandId,
    productId: input.productId,
    funnelId: input.funnelId,
    nodeId: input.nodeId,
    customerId: cust?.id,
    customerEmail: normEmail,
    customerName: input.customerName?.trim() || cust?.name,
    grossAmount: gross,
    gatewayFee: fee,
    taxAmount: tax,
    commissionAmount: comm,
    netAmount: net,
    paidAt: input.status === 'paid' ? now : undefined,
    refundedAt: input.status === 'refunded' || input.status === 'chargeback' ? now : undefined,
    createdAt: now,
  };

  data.orders.unshift(order);
  if (cust) recomputeCustomerLtv(data, cust.id);
  writeLedger(data);
  return order;
}

export function updateOrderStatus(orderId: string, status: OrderStatus): OrderTransactionRecord | null {
  const data = readLedger();
  const ord = data.orders.find((o) => o.id === orderId);
  if (!ord) return null;
  ord.status = status;
  const now = new Date().toISOString();
  if (status === 'paid' && !ord.paidAt) ord.paidAt = now;
  if ((status === 'refunded' || status === 'chargeback') && !ord.refundedAt) ord.refundedAt = now;
  if (ord.customerId) recomputeCustomerLtv(data, ord.customerId);
  writeLedger(data);
  return ord;
}

export function listOrders(filter?: {
  status?: string;
  companyId?: string;
  brandId?: string;
  funnelId?: string;
}): OrderTransactionRecord[] {
  return readLedger().orders.filter((o) => {
    if (filter?.status && o.status !== filter.status) return false;
    if (filter?.companyId && o.companyId !== filter.companyId) return false;
    if (filter?.brandId && o.brandId !== filter.brandId) return false;
    if (filter?.funnelId && o.funnelId !== filter.funnelId) return false;
    return true;
  });
}

// ============================================================================
// 4. Real Finance Costs & Net Profit (P&L)
// ============================================================================

export function createFinanceCost(input: {
  companyId?: string;
  brandId?: string;
  funnelId?: string;
  category: FinanceCostCategory;
  label: string;
  amount: number;
  competenceMonth: string;
  recurring?: boolean;
  notes?: string;
}): FinanceCostRecord {
  const data = readLedger();
  const cost: FinanceCostRecord = {
    id: `cst-${crypto.randomBytes(5).toString('hex')}`,
    companyId: input.companyId,
    brandId: input.brandId,
    funnelId: input.funnelId,
    category: input.category,
    label: input.label.trim(),
    amount: round2(Math.max(0, input.amount)),
    competenceMonth: input.competenceMonth || new Date().toISOString().slice(0, 7),
    recurring: Boolean(input.recurring),
    notes: input.notes?.trim() || undefined,
    createdAt: new Date().toISOString(),
  };
  data.costs.unshift(cost);
  writeLedger(data);
  return cost;
}

export function deleteFinanceCost(id: string): boolean {
  const data = readLedger();
  const before = data.costs.length;
  data.costs = data.costs.filter((c) => c.id !== id);
  if (data.costs.length === before) return false;
  writeLedger(data);
  return true;
}

export function listFinanceCosts(
  competenceMonth?: string,
  scope?: LedgerScopeFilter,
): FinanceCostRecord[] {
  return readLedger().costs.filter((c) => {
    if (competenceMonth && c.competenceMonth !== competenceMonth) return false;
    if (scope?.companyId && c.companyId !== scope.companyId) return false;
    if (scope?.brandId && c.brandId !== scope.brandId) return false;
    if (scope?.funnelId && c.funnelId !== scope.funnelId) return false;
    return true;
  });
}

export async function computeRealProfitSummary(
  competenceMonth?: string,
  scope?: LedgerScopeFilter,
) {
  const data = readLedger();
  const allFunnels = await listFunnels();
  const funnels = allFunnels.filter((f) => {
    if (scope?.companyId && f.companyId !== scope.companyId) return false;
    if (scope?.brandId && f.brandId !== scope.brandId) return false;
    if (scope?.funnelId && f.id !== scope.funnelId) return false;
    return true;
  });
  const month = competenceMonth || new Date().toISOString().slice(0, 7);

  const monthOrders = data.orders.filter((o) => {
    if (competenceMonth && o.createdAt.slice(0, 7) !== month) return false;
    if (scope?.companyId && o.companyId !== scope.companyId) return false;
    if (scope?.brandId && o.brandId !== scope.brandId) return false;
    if (scope?.funnelId && o.funnelId !== scope.funnelId) return false;
    return true;
  });
  const paidOrders = monthOrders.filter((o) => o.status === 'paid');
  const refundedOrders = monthOrders.filter((o) => o.status === 'refunded' || o.status === 'chargeback');

  const ordersGross = round2(paidOrders.reduce((s, o) => s + o.grossAmount, 0));
  const refundsTotal = round2(refundedOrders.reduce((s, o) => s + o.grossAmount, 0));
  const gatewayFees = round2(paidOrders.reduce((s, o) => s + o.gatewayFee, 0));
  const taxes = round2(paidOrders.reduce((s, o) => s + o.taxAmount, 0));
  const commissions = round2(paidOrders.reduce((s, o) => s + o.commissionAmount, 0));

  // If no individual orders recorded yet, fall back transparently to funnel-reported totals (flagged!)
  const funnelsRevenue = round2(
    funnels.reduce(
      (s, f) => s + f.nodes.reduce((ns, n) => ns + (n.metrics.revenue || 0), 0),
      0,
    ),
  );
  const funnelsAdSpend = round2(
    funnels.reduce(
      (s, f) => s + f.nodes.reduce((ns, n) => ns + (n.metrics.cost || 0), 0),
      0,
    ),
  );
  const scopedCampaigns = data.campaigns.filter((c) => {
    if (scope?.companyId && c.companyId !== scope.companyId) return false;
    if (scope?.brandId && c.brandId !== scope.brandId) return false;
    if (scope?.funnelId && c.funnelId !== scope.funnelId) return false;
    return true;
  });
  const campaignsSpend = round2(scopedCampaigns.reduce((s, c) => s + c.spend, 0));
  const adSpend = campaignsSpend > 0 ? campaignsSpend : funnelsAdSpend;

  const monthCosts = data.costs.filter((c) => {
    if (c.competenceMonth !== month) return false;
    if (scope?.companyId && c.companyId !== scope.companyId) return false;
    if (scope?.brandId && c.brandId !== scope.brandId) return false;
    if (scope?.funnelId && c.funnelId !== scope.funnelId) return false;
    return true;
  });
  const operationalCosts = round2(monthCosts.reduce((s, c) => s + c.amount, 0));

  const usingOrdersLedger = paidOrders.length > 0;
  const grossRevenue = usingOrdersLedger ? ordersGross : funnelsRevenue;
  const netProfit = round2(
    grossRevenue - refundsTotal - gatewayFees - taxes - commissions - adSpend - operationalCosts,
  );
  const marginPct = grossRevenue > 0 ? round2((netProfit / grossRevenue) * 100) : 0;

  return {
    competenceMonth: month,
    revenueSource: usingOrdersLedger ? 'orders_ledger' : 'funnel_nodes_reported',
    paidOrdersCount: paidOrders.length,
    refundedOrdersCount: refundedOrders.length,
    grossRevenue,
    refundsTotal,
    gatewayFees,
    taxes,
    commissions,
    adSpend,
    operationalCosts,
    netProfit,
    marginPct,
  };
}

// ============================================================================
// 5. Daily Metric Snapshots (Real Day-by-Day History)
// ============================================================================

export async function captureDailySnapshot(dateKey?: string): Promise<DailyMetricSnapshotRecord> {
  const day = dateKey || new Date().toISOString().slice(0, 10);
  const funnels = await listFunnels();
  const profit = await computeRealProfitSummary(day.slice(0, 7));

  let clicks = 0;
  let leads = 0;
  for (const fn of funnels) {
    leads += (fn.leads ?? []).length;
    for (const n of fn.nodes) {
      if (n.category === 'traffic') clicks += n.metrics.visitors || 0;
    }
  }

  const spend = profit.adSpend;
  const orders = profit.paidOrdersCount;
  const grossRevenue = profit.grossRevenue;
  const cpa = orders > 0 ? round2(spend / orders) : 0;
  const roas = spend > 0 ? round2(grossRevenue / spend) : 0;
  const conversionRate = clicks > 0 ? round2((orders / clicks) * 100) : 0;

  const data = readLedger();
  const existingIdx = data.snapshots.findIndex(
    (s) => s.dateKey === day && s.scopeType === 'global' && s.scopeId === 'all',
  );
  const record: DailyMetricSnapshotRecord = {
    id: existingIdx >= 0 ? data.snapshots[existingIdx].id : `snp-${crypto.randomBytes(5).toString('hex')}`,
    dateKey: day,
    scopeType: 'global',
    scopeId: 'all',
    spend,
    clicks,
    leads,
    orders,
    grossRevenue,
    netRevenue: round2(grossRevenue - profit.refundsTotal - profit.gatewayFees - profit.taxes),
    fixedCosts: profit.operationalCosts,
    netProfit: profit.netProfit,
    cpa,
    roas,
    conversionRate,
    createdAt: new Date().toISOString(),
  };

  if (existingIdx >= 0) data.snapshots[existingIdx] = record;
  else data.snapshots.unshift(record);
  data.snapshots.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  writeLedger(data);
  return record;
}

export function listDailySnapshots(limit = 60): DailyMetricSnapshotRecord[] {
  return readLedger().snapshots.slice(0, Math.max(1, Math.min(365, limit)));
}

// ============================================================================
// 6. Ad Hierarchy (Campaign -> AdSet -> Creative)
// ============================================================================

export function createAdCampaign(input: {
  companyId?: string;
  brandId?: string;
  funnelId?: string;
  platform: AdCampaignRecord['platform'];
  name: string;
  dailyBudget?: number;
  spend?: number;
}): AdCampaignRecord {
  const data = readLedger();
  const rec: AdCampaignRecord = {
    id: `cmp-${crypto.randomBytes(5).toString('hex')}`,
    companyId: input.companyId,
    brandId: input.brandId,
    funnelId: input.funnelId,
    platform: input.platform,
    name: input.name.trim(),
    status: 'active',
    dailyBudget: round2(Math.max(0, input.dailyBudget ?? 0)),
    spend: round2(Math.max(0, input.spend ?? 0)),
    createdAt: new Date().toISOString(),
  };
  data.campaigns.unshift(rec);
  writeLedger(data);
  return rec;
}

export function createAdSet(input: {
  campaignId: string;
  name: string;
  audience?: string;
  spend?: number;
}): AdSetRecord {
  const data = readLedger();
  if (!data.campaigns.some((c) => c.id === input.campaignId)) {
    throw new Error('Campanha não encontrada.');
  }
  const rec: AdSetRecord = {
    id: `ads-${crypto.randomBytes(5).toString('hex')}`,
    campaignId: input.campaignId,
    name: input.name.trim(),
    audience: input.audience?.trim() || undefined,
    status: 'active',
    spend: round2(Math.max(0, input.spend ?? 0)),
    createdAt: new Date().toISOString(),
  };
  data.adSets.unshift(rec);
  writeLedger(data);
  return rec;
}

export function createAdCreative(input: {
  adSetId: string;
  name: string;
  format: AdCreativeRecord['format'];
  hook?: string;
  creativeUrl?: string;
  status?: AdCreativeRecord['status'];
  impressions?: number;
  clicks?: number;
  spend?: number;
  leads?: number;
  purchases?: number;
  revenue?: number;
}): AdCreativeRecord {
  const data = readLedger();
  if (!data.adSets.some((s) => s.id === input.adSetId)) {
    throw new Error('Conjunto de anúncios não encontrado.');
  }
  const rec: AdCreativeRecord = {
    id: `crt-${crypto.randomBytes(5).toString('hex')}`,
    adSetId: input.adSetId,
    name: input.name.trim(),
    format: input.format,
    hook: input.hook?.trim() || undefined,
    creativeUrl: input.creativeUrl?.trim() || undefined,
    status: input.status ?? 'active',
    impressions: Math.max(0, Math.floor(input.impressions ?? 0)),
    clicks: Math.max(0, Math.floor(input.clicks ?? 0)),
    spend: round2(Math.max(0, input.spend ?? 0)),
    leads: Math.max(0, Math.floor(input.leads ?? 0)),
    purchases: Math.max(0, Math.floor(input.purchases ?? 0)),
    revenue: round2(Math.max(0, input.revenue ?? 0)),
    createdAt: new Date().toISOString(),
  };
  data.creatives.unshift(rec);
  writeLedger(data);
  return rec;
}

export function listAdHierarchy(scope?: LedgerScopeFilter) {
  const data = readLedger();
  const campaigns = data.campaigns.filter((c) => {
    if (scope?.companyId && c.companyId !== scope.companyId) return false;
    if (scope?.brandId && c.brandId !== scope.brandId) return false;
    if (scope?.funnelId && c.funnelId !== scope.funnelId) return false;
    return true;
  });
  const campaignIds = new Set(campaigns.map((c) => c.id));
  const adSets = scope?.companyId || scope?.brandId || scope?.funnelId
    ? data.adSets.filter((s) => campaignIds.has(s.campaignId))
    : data.adSets;
  const adSetIds = new Set(adSets.map((s) => s.id));
  const creatives = (scope?.companyId || scope?.brandId || scope?.funnelId
    ? data.creatives.filter((cr) => adSetIds.has(cr.adSetId))
    : data.creatives
  ).map((c) => ({
    ...c,
    roas: c.spend > 0 ? round2(c.revenue / c.spend) : 0,
    cpa: c.purchases > 0 ? round2(c.spend / c.purchases) : 0,
    ctr: c.impressions > 0 ? round2((c.clicks / c.impressions) * 100) : 0,
  }));
  return { campaigns, adSets, creatives };
}

export function deleteAdEntity(kind: 'campaign' | 'adset' | 'creative', id: string): boolean {
  const data = readLedger();
  if (kind === 'campaign') {
    const before = data.campaigns.length;
    const setIds = new Set(data.adSets.filter((s) => s.campaignId === id).map((s) => s.id));
    data.campaigns = data.campaigns.filter((c) => c.id !== id);
    data.adSets = data.adSets.filter((s) => s.campaignId !== id);
    data.creatives = data.creatives.filter((cr) => !setIds.has(cr.adSetId));
    if (data.campaigns.length === before) return false;
  } else if (kind === 'adset') {
    const before = data.adSets.length;
    data.adSets = data.adSets.filter((s) => s.id !== id);
    data.creatives = data.creatives.filter((cr) => cr.adSetId !== id);
    if (data.adSets.length === before) return false;
  } else {
    const before = data.creatives.length;
    data.creatives = data.creatives.filter((cr) => cr.id !== id);
    if (data.creatives.length === before) return false;
  }
  writeLedger(data);
  return true;
}

// ============================================================================
// 7. Per-Brand Channel Configs (AES-256-GCM encrypted at rest, masked on read)
// ============================================================================

function toSafeBrandChannel(row: StoredBrandChannelConfig): SafeBrandChannelConfig {
  return {
    brandId: row.brandId,
    whatsappPhoneId: row.whatsappPhoneId,
    whatsappTokenConfigured: Boolean(row.whatsappTokenEnc),
    evolutionUrl: row.evolutionUrl,
    evolutionInstance: row.evolutionInstance,
    evolutionKeyConfigured: Boolean(row.evolutionKeyEnc),
    metaAdAccountId: row.metaAdAccountId,
    metaTokenConfigured: Boolean(row.metaTokenEnc),
    googleAdsCustomerId: row.googleAdsCustomerId,
    hotmartTokenConfigured: Boolean(row.hotmartTokenEnc),
    kiwifyTokenConfigured: Boolean(row.kiwifyTokenEnc),
    stripeSecretConfigured: Boolean(row.stripeSecretEnc),
    n8nWebhookUrl: row.n8nWebhookUrl,
    updatedAt: row.updatedAt,
  };
}

export function upsertBrandChannelConfig(input: {
  brandId: string;
  whatsappPhoneId?: string;
  whatsappToken?: string;
  evolutionUrl?: string;
  evolutionInstance?: string;
  evolutionKey?: string;
  metaAdAccountId?: string;
  metaToken?: string;
  googleAdsCustomerId?: string;
  hotmartToken?: string;
  kiwifyToken?: string;
  stripeSecret?: string;
  n8nWebhookUrl?: string;
}): SafeBrandChannelConfig {
  const data = readLedger();
  const idx = data.brandChannels.findIndex((b) => b.brandId === input.brandId);
  const existing: StoredBrandChannelConfig =
    idx >= 0
      ? { ...data.brandChannels[idx] }
      : { brandId: input.brandId, updatedAt: new Date().toISOString() };

  if (input.whatsappPhoneId !== undefined) existing.whatsappPhoneId = input.whatsappPhoneId.trim() || undefined;
  if (input.whatsappToken?.trim()) existing.whatsappTokenEnc = encryptSecret(input.whatsappToken.trim());
  if (input.evolutionUrl !== undefined) existing.evolutionUrl = input.evolutionUrl.trim() || undefined;
  if (input.evolutionInstance !== undefined) existing.evolutionInstance = input.evolutionInstance.trim() || undefined;
  if (input.evolutionKey?.trim()) existing.evolutionKeyEnc = encryptSecret(input.evolutionKey.trim());
  if (input.metaAdAccountId !== undefined) existing.metaAdAccountId = input.metaAdAccountId.trim() || undefined;
  if (input.metaToken?.trim()) existing.metaTokenEnc = encryptSecret(input.metaToken.trim());
  if (input.googleAdsCustomerId !== undefined) existing.googleAdsCustomerId = input.googleAdsCustomerId.trim() || undefined;
  if (input.hotmartToken?.trim()) existing.hotmartTokenEnc = encryptSecret(input.hotmartToken.trim());
  if (input.kiwifyToken?.trim()) existing.kiwifyTokenEnc = encryptSecret(input.kiwifyToken.trim());
  if (input.stripeSecret?.trim()) existing.stripeSecretEnc = encryptSecret(input.stripeSecret.trim());
  if (input.n8nWebhookUrl !== undefined) existing.n8nWebhookUrl = input.n8nWebhookUrl.trim() || undefined;
  existing.updatedAt = new Date().toISOString();

  if (idx >= 0) data.brandChannels[idx] = existing;
  else data.brandChannels.push(existing);
  writeLedger(data);
  return toSafeBrandChannel(existing);
}

export function listBrandChannelConfigs(): SafeBrandChannelConfig[] {
  return readLedger().brandChannels.map(toSafeBrandChannel);
}

export function getEnterpriseSummary() {
  const data = readLedger();
  return {
    customers: data.customers.length,
    orders: data.orders.length,
    snapshots: data.snapshots.length,
    costs: data.costs.length,
    campaigns: data.campaigns.length,
    adSets: data.adSets.length,
    creatives: data.creatives.length,
    auditLogs: data.auditLogs.length,
    brandChannels: data.brandChannels.length,
  };
}

export function resetEnterpriseLedgerForTests(): void {
  if (fs.existsSync(LEDGER_FILE)) fs.rmSync(LEDGER_FILE, { force: true });
}
