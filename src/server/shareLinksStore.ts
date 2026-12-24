import { writeJsonAtomicSync } from './atomicJson.ts';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getDirectChildFunnelIds } from '../shared/fractalFunnel.ts';
import type {
  PublicShareAssetMeta,
  PublicShareSnapshot,
  ShareAuditEvent,
  ShareAuditEventKind,
  ShareLinkCreateInput,
  ShareLinkMeta,
  ShareLinkUpdateInput,
  ShareReviewEntry,
  ShareReviewKind,
} from '../shared/shareTypes.ts';
import type { Funnel, FunnelAssetRecord, FunnelNode, ProductRecord } from '../shared/types.ts';

interface StoredShareLinkRecord {
  id: string;
  title: string;
  funnelIds: string[];
  includeSubfunnels: boolean;
  showMetrics: boolean;
  showFinancials: boolean;
  showDossier: boolean;
  allowExport: boolean;
  allowComments: boolean;
  openInExecutiveSummary?: boolean;
  passwordHash?: string;
  active: boolean;
  tokenHash: string;
  tokenPreview: string;
  createdAt: string;
  expiresAt?: string | null;
  lastViewedAt?: string | null;
  viewCount: number;
  createdBy?: string;
  brandName?: string;
  brandColor?: string;
  brandLogoUrl?: string;
  reviews: ShareReviewEntry[];
}

interface ShareLinksFile {
  items: StoredShareLinkRecord[];
  auditLog?: ShareAuditEvent[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SHARE_LINKS_FILE = path.join(DATA_DIR, 'vektor-share-links.json');

export const SHARE_TOKEN_REGEX = /^vfs_[A-Za-z0-9_-]{32,64}$/;

const SECRET_KEY_REGEX =
  /token|secret|password|passcode|apikey|api_key|authorization|hottok|privatekey|private_key|clientsecret|client_secret|webhooksecret|webhook_secret|accesskey|access_key|bearer|cookie|credential/i;

const lastViewWriteById = new Map<string, number>();

const EPHEMERAL_UNLOCK_SECRET = crypto.randomBytes(32);
function getUnlockSigningKey(): Buffer {
  const fromEnv = process.env.SESSION_SECRET?.trim();
  return fromEnv ? crypto.createHash('sha256').update(`share:${fromEnv}`).digest() : EPHEMERAL_UNLOCK_SECRET;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPasswordHash(password: string, stored?: string): boolean {
  if (!stored || !stored.includes(':')) return false;
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const actual = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function signShareUnlockToken(shareId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ sid: shareId, exp: Date.now() + 6 * 60 * 60 * 1000 }),
    'utf8',
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getUnlockSigningKey()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyShareUnlockToken(token: string | undefined, expectedShareId: string): boolean {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const expectedSig = crypto
    .createHmac('sha256', getUnlockSigningKey())
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sid: string;
      exp: number;
    };
    return parsed.sid === expectedShareId && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function normalizeRecord(rec: Partial<StoredShareLinkRecord>): StoredShareLinkRecord {
  return {
    id: String(rec.id ?? ''),
    title: String(rec.title ?? 'Visualização compartilhada'),
    funnelIds: Array.isArray(rec.funnelIds) ? rec.funnelIds : [],
    includeSubfunnels: rec.includeSubfunnels ?? true,
    showMetrics: rec.showMetrics ?? true,
    showFinancials: rec.showFinancials ?? false,
    showDossier: rec.showDossier ?? true,
    allowExport: rec.allowExport ?? true,
    allowComments: rec.allowComments ?? true,
    passwordHash: rec.passwordHash,
    active: rec.active ?? true,
    tokenHash: String(rec.tokenHash ?? ''),
    tokenPreview: String(rec.tokenPreview ?? ''),
    createdAt: rec.createdAt ?? new Date().toISOString(),
    expiresAt: rec.expiresAt ?? null,
    lastViewedAt: rec.lastViewedAt ?? null,
    viewCount: Number(rec.viewCount ?? 0),
    createdBy: rec.createdBy,
    brandName: sanitizeBrandName(rec.brandName),
    brandColor: sanitizeBrandColor(rec.brandColor),
    brandLogoUrl: sanitizeLogoUrl(rec.brandLogoUrl),
    openInExecutiveSummary: rec.openInExecutiveSummary ?? true,
    reviews: Array.isArray(rec.reviews) ? rec.reviews : [],
  };
}

function sanitizeBrandName(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().slice(0, 60);
  return trimmed || undefined;
}

function sanitizeBrandColor(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : undefined;
}

function sanitizeLogoUrl(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function readStore(): ShareLinksFile {
  try {
    if (fs.existsSync(SHARE_LINKS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(SHARE_LINKS_FILE, 'utf8')) as Partial<ShareLinksFile>;
      return {
        items: Array.isArray(parsed.items) ? parsed.items.map(normalizeRecord) : [],
        auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
      };
    }
  } catch {
    // ignore corrupt file
  }
  return { items: [], auditLog: [] };
}

function writeStore(data: ShareLinksFile): void {
  writeJsonAtomicSync(SHARE_LINKS_FILE, data, true);
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function generateRawToken(): string {
  return `vfs_${crypto.randomBytes(32).toString('base64url')}`;
}

function makeTokenPreview(token: string): string {
  return `${token.slice(0, 8)}...${token.slice(-4)}`;
}

function computeExpiryIso(expiresInDays?: number | null): string | null {
  if (expiresInDays === null || expiresInDays === undefined) return null;
  const days = Number(expiresInDays);
  if (!Number.isFinite(days) || days <= 0) return null;
  const clamped = Math.min(3650, Math.round(days));
  return new Date(Date.now() + clamped * 24 * 60 * 60 * 1000).toISOString();
}

function normalizeFunnelIds(ids: string[]): string[] {
  return Array.from(new Set(ids.map((id) => String(id).trim()).filter(Boolean)));
}

function toMeta(rec: StoredShareLinkRecord): ShareLinkMeta {
  const { tokenHash: _ignoredHash, passwordHash, reviews, ...rest } = rec;
  const reviewList = Array.isArray(reviews) ? reviews : [];
  return {
    ...rest,
    hasPassword: Boolean(passwordHash),
    reviewCount: reviewList.length,
    unresolvedReviewCount: reviewList.filter((r) => !r.resolved && r.kind !== 'approved').length,
  };
}

export function isShareLinkExpired(meta: Pick<ShareLinkMeta, 'expiresAt'>): boolean {
  if (!meta.expiresAt) return false;
  const ts = Date.parse(meta.expiresAt);
  return Number.isFinite(ts) && ts < Date.now();
}

export function listShareLinks(): ShareLinkMeta[] {
  return readStore()
    .items.map(toMeta)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function getShareLinkById(id: string): ShareLinkMeta | null {
  const found = readStore().items.find((item) => item.id === id);
  return found ? toMeta(found) : null;
}

export function listShareReviews(shareId: string): ShareReviewEntry[] {
  const found = readStore().items.find((item) => item.id === shareId);
  return found ? [...found.reviews].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)) : [];
}

export function createShareLink(
  input: ShareLinkCreateInput,
  createdBy?: string,
): { link: ShareLinkMeta; token: string } {
  const funnelIds = normalizeFunnelIds(input.funnelIds);
  if (funnelIds.length === 0) {
    throw new Error('Selecione ao menos um funil para compartilhar.');
  }
  const cleanPass = input.password?.trim() ?? '';
  if (cleanPass && cleanPass.length < 4) {
    throw new Error('A senha do link precisa ter pelo menos 4 caracteres.');
  }
  const rawToken = generateRawToken();
  const record: StoredShareLinkRecord = {
    id: `shr-${crypto.randomBytes(6).toString('hex')}`,
    title: input.title.trim() || 'Visualização compartilhada',
    funnelIds,
    includeSubfunnels: input.includeSubfunnels ?? true,
    showMetrics: input.showMetrics ?? true,
    showFinancials: input.showFinancials ?? false,
    showDossier: input.showDossier ?? true,
    allowExport: input.allowExport ?? true,
    allowComments: input.allowComments ?? true,
    ...(cleanPass ? { passwordHash: hashPassword(cleanPass) } : {}),
    active: true,
    tokenHash: hashToken(rawToken),
    tokenPreview: makeTokenPreview(rawToken),
    createdAt: new Date().toISOString(),
    expiresAt: computeExpiryIso(input.expiresInDays),
    lastViewedAt: null,
    viewCount: 0,
    reviews: [],
    ...(sanitizeBrandName(input.brandName) ? { brandName: sanitizeBrandName(input.brandName) } : {}),
    ...(sanitizeBrandColor(input.brandColor) ? { brandColor: sanitizeBrandColor(input.brandColor) } : {}),
    ...(sanitizeLogoUrl(input.brandLogoUrl) ? { brandLogoUrl: sanitizeLogoUrl(input.brandLogoUrl) } : {}),
    openInExecutiveSummary: input.openInExecutiveSummary ?? true,
    ...(createdBy ? { createdBy } : {}),
  };
  const store = readStore();
  store.items.push(record);
  writeStore(store);
  return { link: toMeta(record), token: rawToken };
}

export function updateShareLink(id: string, patch: ShareLinkUpdateInput): ShareLinkMeta | null {
  const store = readStore();
  const idx = store.items.findIndex((item) => item.id === id);
  if (idx < 0) return null;
  const current = store.items[idx];
  const nextFunnelIds =
    patch.funnelIds !== undefined ? normalizeFunnelIds(patch.funnelIds) : current.funnelIds;
  if (nextFunnelIds.length === 0) {
    throw new Error('O link precisa conter ao menos um funil.');
  }

  let nextPasswordHash = current.passwordHash;
  if (patch.password === null || patch.password === '') {
    nextPasswordHash = undefined;
  } else if (typeof patch.password === 'string' && patch.password.trim().length > 0) {
    if (patch.password.trim().length < 4) {
      throw new Error('A senha do link precisa ter pelo menos 4 caracteres.');
    }
    nextPasswordHash = hashPassword(patch.password.trim());
  }

  store.items[idx] = {
    ...current,
    ...(patch.title !== undefined ? { title: patch.title.trim() || current.title } : {}),
    funnelIds: nextFunnelIds,
    ...(patch.includeSubfunnels !== undefined ? { includeSubfunnels: patch.includeSubfunnels } : {}),
    ...(patch.showMetrics !== undefined ? { showMetrics: patch.showMetrics } : {}),
    ...(patch.showFinancials !== undefined ? { showFinancials: patch.showFinancials } : {}),
    ...(patch.showDossier !== undefined ? { showDossier: patch.showDossier } : {}),
    ...(patch.allowExport !== undefined ? { allowExport: patch.allowExport } : {}),
    ...(patch.allowComments !== undefined ? { allowComments: patch.allowComments } : {}),
    ...(patch.active !== undefined ? { active: patch.active } : {}),
    ...(patch.expiresInDays !== undefined ? { expiresAt: computeExpiryIso(patch.expiresInDays) } : {}),
    ...(patch.brandName !== undefined ? { brandName: sanitizeBrandName(patch.brandName) } : {}),
    ...(patch.brandColor !== undefined ? { brandColor: sanitizeBrandColor(patch.brandColor) } : {}),
    ...(patch.brandLogoUrl !== undefined ? { brandLogoUrl: sanitizeLogoUrl(patch.brandLogoUrl) } : {}),
    ...(patch.openInExecutiveSummary !== undefined
      ? { openInExecutiveSummary: patch.openInExecutiveSummary }
      : {}),
    passwordHash: nextPasswordHash,
  };
  writeStore(store);
  return toMeta(store.items[idx]);
}

export function rotateShareLinkToken(id: string): { link: ShareLinkMeta; token: string } | null {
  const store = readStore();
  const idx = store.items.findIndex((item) => item.id === id);
  if (idx < 0) return null;
  const rawToken = generateRawToken();
  store.items[idx] = {
    ...store.items[idx],
    tokenHash: hashToken(rawToken),
    tokenPreview: makeTokenPreview(rawToken),
    active: true,
  };
  writeStore(store);
  return { link: toMeta(store.items[idx]), token: rawToken };
}

export function deleteShareLink(id: string): boolean {
  const store = readStore();
  const before = store.items.length;
  store.items = store.items.filter((item) => item.id !== id);
  if (store.items.length === before) return false;
  writeStore(store);
  lastViewWriteById.delete(id);
  return true;
}

export function addShareReview(
  shareId: string,
  input: {
    funnelId: string;
    nodeId: string;
    nodeLabel?: string;
    kind: ShareReviewKind;
    authorName: string;
    message: string;
  },
): ShareReviewEntry | null {
  const store = readStore();
  const idx = store.items.findIndex((item) => item.id === shareId);
  if (idx < 0) return null;
  const entry: ShareReviewEntry = {
    id: `rev-${crypto.randomBytes(5).toString('hex')}`,
    shareId,
    funnelId: input.funnelId,
    nodeId: input.nodeId,
    ...(input.nodeLabel ? { nodeLabel: input.nodeLabel.slice(0, 120) } : {}),
    kind: input.kind,
    authorName: input.authorName.trim().slice(0, 80) || 'Visitante',
    message: input.message.trim().slice(0, 1000),
    resolved: input.kind === 'approved',
    createdAt: new Date().toISOString(),
  };
  store.items[idx].reviews.unshift(entry);
  if (store.items[idx].reviews.length > 300) {
    store.items[idx].reviews = store.items[idx].reviews.slice(0, 300);
  }
  writeStore(store);
  return entry;
}

export function setShareReviewResolved(
  shareId: string,
  reviewId: string,
  resolved: boolean,
): ShareReviewEntry | null {
  const store = readStore();
  const rec = store.items.find((item) => item.id === shareId);
  if (!rec) return null;
  const rev = rec.reviews.find((r) => r.id === reviewId);
  if (!rev) return null;
  rev.resolved = resolved;
  writeStore(store);
  return rev;
}

export function appendShareAuditEvent(input: {
  shareId: string;
  shareTitle: string;
  tokenPreview: string;
  kind: ShareAuditEventKind;
  detail?: string;
  sourceLabel?: string;
}): ShareAuditEvent {
  const store = readStore();
  const entry: ShareAuditEvent = {
    id: `aud-${crypto.randomBytes(5).toString('hex')}`,
    shareId: input.shareId,
    shareTitle: input.shareTitle.slice(0, 120),
    tokenPreview: input.tokenPreview.slice(0, 24),
    kind: input.kind,
    ...(input.detail ? { detail: input.detail.slice(0, 200) } : {}),
    ...(input.sourceLabel ? { sourceLabel: input.sourceLabel.slice(0, 120) } : {}),
    ts: new Date().toISOString(),
  };
  const log = Array.isArray(store.auditLog) ? store.auditLog : [];
  log.unshift(entry);
  store.auditLog = log.slice(0, 250);
  writeStore(store);
  return entry;
}

export function listShareAuditEvents(shareIds?: Set<string>): ShareAuditEvent[] {
  const store = readStore();
  const log = Array.isArray(store.auditLog) ? store.auditLog : [];
  if (!shareIds) return log;
  return log.filter((entry) => shareIds.has(entry.shareId));
}

export type ResolveTokenResult =
  | { status: 'ok'; link: ShareLinkMeta; isNewView: boolean; passwordHash?: string; reviews: ShareReviewEntry[] }
  | { status: 'not_found' }
  | { status: 'revoked' }
  | { status: 'expired' };

export function resolveShareLinkByToken(
  token: string,
  opts?: { recordView?: boolean },
): ResolveTokenResult {
  if (!SHARE_TOKEN_REGEX.test(token)) {
    return { status: 'not_found' };
  }
  const incomingHash = Buffer.from(hashToken(token), 'hex');
  const store = readStore();
  let matchedIdx = -1;
  for (let i = 0; i < store.items.length; i += 1) {
    const candidateHash = Buffer.from(store.items[i].tokenHash, 'hex');
    if (
      candidateHash.length === incomingHash.length &&
      crypto.timingSafeEqual(candidateHash, incomingHash)
    ) {
      matchedIdx = i;
      break;
    }
  }
  if (matchedIdx < 0) return { status: 'not_found' };
  const record = store.items[matchedIdx];
  if (!record.active) return { status: 'revoked' };
  if (isShareLinkExpired(record)) return { status: 'expired' };

  let isNewView = false;
  if (opts?.recordView) {
    const now = Date.now();
    const lastWrite = lastViewWriteById.get(record.id) ?? 0;
    if (now - lastWrite > 5_000) {
      record.viewCount += 1;
      record.lastViewedAt = new Date(now).toISOString();
      writeStore(store);
      lastViewWriteById.set(record.id, now);
      isNewView = true;
    }
  }

  return {
    status: 'ok',
    link: toMeta(record),
    isNewView,
    passwordHash: record.passwordHash,
    reviews: record.reviews,
  };
}

function redactSecretKeys(value: unknown, depth = 0): unknown {
  if (depth > 6) return undefined;
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((item) => redactSecretKeys(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SECRET_KEY_REGEX.test(k)) continue;
      out[k] = redactSecretKeys(v, depth + 1);
    }
    return out;
  }
  return value;
}

function sanitizeSafeUrl(raw: string | undefined): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return undefined;
  }
  return trimmed;
}

export function resolveAuthorizedFunnels(link: ShareLinkMeta, allFunnels: Funnel[]): Funnel[] {
  const byId = new Map(allFunnels.map((f) => [f.id, f]));
  const allowedIds = new Set<string>();
  const queue: string[] = [];

  for (const id of link.funnelIds) {
    if (byId.has(id) && !allowedIds.has(id)) {
      allowedIds.add(id);
      if (link.includeSubfunnels) queue.push(id);
    }
  }

  if (link.includeSubfunnels) {
    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const current = byId.get(currentId);
      if (!current) continue;
      const childIds = getDirectChildFunnelIds(current, allFunnels);
      for (const cid of childIds) {
        if (byId.has(cid) && !allowedIds.has(cid)) {
          allowedIds.add(cid);
          queue.push(cid);
        }
      }
    }
  }

  const ordered: Funnel[] = [];
  for (const id of allowedIds) {
    const f = byId.get(id);
    if (f) ordered.push(f);
  }
  return ordered;
}

function sanitizeNodeForShare(
  node: FunnelNode,
  allowedIds: Set<string>,
  opts: Pick<ShareLinkMeta, 'showMetrics' | 'showFinancials' | 'showDossier'>,
): FunnelNode {
  const baseMetrics: FunnelNode['metrics'] = opts.showMetrics
    ? {
        visitors: node.metrics?.visitors ?? 0,
        conversions: node.metrics?.conversions ?? 0,
        conversionRate: node.metrics?.conversionRate ?? 0,
        cost: opts.showFinancials ? (node.metrics?.cost ?? 0) : 0,
        revenue: opts.showFinancials ? (node.metrics?.revenue ?? 0) : 0,
        ...(opts.showFinancials && node.metrics?.avgTicket !== undefined
          ? { avgTicket: node.metrics.avgTicket }
          : {}),
        ...(node.metrics?.openRate !== undefined ? { openRate: node.metrics.openRate } : {}),
        ...(node.metrics?.clickRate !== undefined ? { clickRate: node.metrics.clickRate } : {}),
        ...(node.metrics?.deliveryRate !== undefined ? { deliveryRate: node.metrics.deliveryRate } : {}),
        ...(node.metrics?.bounceRate !== undefined ? { bounceRate: node.metrics.bounceRate } : {}),
        ...(node.metrics?.optOutRate !== undefined ? { optOutRate: node.metrics.optOutRate } : {}),
      }
    : {
        visitors: 0,
        conversions: 0,
        conversionRate: 0,
        cost: 0,
        revenue: 0,
      };

  const sanitizedSpec = node.nodeSpec
    ? (redactSecretKeys(node.nodeSpec) as FunnelNode['nodeSpec'])
    : undefined;
  if (sanitizedSpec && !opts.showFinancials) {
    for (const k of ['ticket', 'avgTicket', 'price', 'cost', 'revenue', 'cpa', 'roas', 'ltv', 'cac', 'budget', 'dailyBudget', 'monthlyBudget']) {
      delete (sanitizedSpec as Record<string, unknown>)[k];
    }
  }

  return {
    id: node.id,
    type: node.type,
    category: node.category,
    label: node.label,
    ...(node.subtitle ? { subtitle: node.subtitle } : {}),
    ...(node.url ? { url: sanitizeSafeUrl(node.url) } : {}),
    x: node.x,
    y: node.y,
    ...(node.productId ? { productId: node.productId } : {}),
    ...(node.coverAssetId ? { coverAssetId: node.coverAssetId } : {}),
    ...(node.childFunnelId && allowedIds.has(node.childFunnelId)
      ? {
          childFunnelId: node.childFunnelId,
          ...(node.childFunnelRelation ? { childFunnelRelation: node.childFunnelRelation } : {}),
          ...(node.childFunnelSyncMode ? { childFunnelSyncMode: node.childFunnelSyncMode } : {}),
        }
      : {}),
    ...(node.themeConfig ? { themeConfig: redactSecretKeys(node.themeConfig) as FunnelNode['themeConfig'] } : {}),
    ...(node.trafficConfig
      ? { trafficConfig: redactSecretKeys(node.trafficConfig) as FunnelNode['trafficConfig'] }
      : {}),
    ...(node.whatsappConfig
      ? { whatsappConfig: redactSecretKeys(node.whatsappConfig) as FunnelNode['whatsappConfig'] }
      : {}),
    ...(node.offerState
      ? {
          offerState: opts.showFinancials
            ? node.offerState
            : { ...node.offerState, priceLabel: undefined, couponCode: undefined },
        }
      : {}),
    ...(node.automationConfig
      ? { automationConfig: redactSecretKeys(node.automationConfig) as FunnelNode['automationConfig'] }
      : {}),
    ...(sanitizedSpec ? { nodeSpec: sanitizedSpec } : {}),
    ...(opts.showDossier && node.dossier ? { dossier: node.dossier } : {}),
    ...(opts.showDossier && node.opsRules ? { opsRules: node.opsRules } : {}),
    ...(opts.showDossier && node.slaConfig ? { slaConfig: node.slaConfig } : {}),
    metrics: baseMetrics,
  };
}

export function buildPublicShareSnapshot(params: {
  link: ShareLinkMeta;
  allFunnels: Funnel[];
  brandNameById: Map<string, string>;
  products: ProductRecord[];
  listAssets: (funnelId: string) => FunnelAssetRecord[];
  reviews?: ShareReviewEntry[];
}): PublicShareSnapshot {
  const { link, allFunnels, brandNameById, products, listAssets, reviews = [] } = params;
  const authorized = resolveAuthorizedFunnels(link, allFunnels);
  const allowedIds = new Set(authorized.map((f) => f.id));

  const brandNamesByFunnelId: Record<string, string> = {};
  const assetsByFunnelId: Record<string, PublicShareAssetMeta[]> = {};
  const referencedProductIds = new Set<string>();

  const sanitizedFunnels: Funnel[] = authorized.map((funnel) => {
    if (funnel.brandId) {
      const bName = brandNameById.get(funnel.brandId);
      if (bName) brandNamesByFunnelId[funnel.id] = bName;
    }

    const filteredSubfunnelLinks: Record<string, string> = {};
    if (funnel.subfunnelLinks) {
      for (const [k, targetId] of Object.entries(funnel.subfunnelLinks)) {
        if (targetId && allowedIds.has(targetId)) {
          filteredSubfunnelLinks[k] = targetId;
        }
      }
    }

    const sanitizedNodes = (funnel.nodes ?? []).map((n) => {
      if (n.productId) referencedProductIds.add(n.productId);
      return sanitizeNodeForShare(n, allowedIds, link);
    });

    const sanitizedEdges = (funnel.edges ?? []).map((e) => ({
      ...e,
      ...(link.showMetrics
        ? {}
        : {
            volume: undefined,
            conversionRate: undefined,
          }),
    }));

    const assets = listAssets(funnel.id)
      .filter((a) => a.inlineSafe && (a.kind === 'image' || a.kind === 'video'))
      .map((a) => ({
        id: a.id,
        funnelId: a.funnelId,
        nodeId: a.nodeId,
        kind: a.kind,
        ext: a.ext,
        label: a.label,
        originalName: a.originalName,
        isCover: a.isCover,
        inlineSafe: a.inlineSafe,
        sizeBytes: a.sizeBytes,
      }));
    assetsByFunnelId[funnel.id] = assets;

    return {
      id: funnel.id,
      name: funnel.name,
      description: link.showDossier ? (funnel.description ?? '') : '',
      category: funnel.category,
      status: funnel.status,
      mode: 'live',
      currency: funnel.currency ?? 'BRL',
      ...(funnel.parentFunnelId && allowedIds.has(funnel.parentFunnelId)
        ? { parentFunnelId: funnel.parentFunnelId }
        : {}),
      ...(funnel.isSubfunnel !== undefined ? { isSubfunnel: funnel.isSubfunnel } : {}),
      ...(Object.keys(filteredSubfunnelLinks).length > 0
        ? { subfunnelLinks: filteredSubfunnelLinks }
        : {}),
      zones: funnel.zones ?? [],
      nodes: sanitizedNodes,
      edges: sanitizedEdges,
      leads: [],
      variations: [],
      versions: [],
      documents: [],
      recentEvents: [],
      createdAt: funnel.createdAt,
      updatedAt: funnel.updatedAt,
    };
  });

  const safeProducts = products
    .filter((p) => referencedProductIds.has(p.id))
    .map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      avgTicket: link.showFinancials ? p.avgTicket : 0,
      ...(link.showDossier && p.description ? { description: p.description } : {}),
    }));

  const rootFunnelId =
    link.funnelIds.find((id) => allowedIds.has(id)) ?? sanitizedFunnels[0]?.id ?? '';

  const safeReviews = link.allowComments
    ? reviews
        .filter((r) => allowedIds.has(r.funnelId))
        .map(({ shareId: _s, ...rest }) => rest)
    : [];

  return {
    share: {
      title: link.title,
      showMetrics: link.showMetrics,
      showFinancials: link.showFinancials,
      showDossier: link.showDossier,
      allowExport: link.allowExport,
      allowComments: link.allowComments,
      openInExecutiveSummary: link.openInExecutiveSummary ?? true,
      includeSubfunnels: link.includeSubfunnels,
      expiresAt: link.expiresAt ?? null,
      createdAt: link.createdAt,
      rootFunnelId,
      ...(link.brandName ? { brandName: link.brandName } : {}),
      ...(link.brandColor ? { brandColor: link.brandColor } : {}),
      ...(link.brandLogoUrl ? { brandLogoUrl: link.brandLogoUrl } : {}),
    },
    funnels: sanitizedFunnels,
    brandNamesByFunnelId,
    products: safeProducts,
    assetsByFunnelId,
    reviews: safeReviews,
  };
}
