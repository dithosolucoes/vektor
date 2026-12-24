import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { computeFunnelKPIs, computeLeadUrgency } from './src/shared/funnelMath.ts';
import { generateAiVariationsForFunnel } from './src/server/aiVariations.ts';
import {
  buildVektorPixelScript,
  getConnectorHealth,
  syncPaidTrafficConnectors,
} from './src/server/connectors.ts';
import { handleMcpGet, handleMcpPost } from './src/server/mcp.ts';
import { processProviderWebhook, validateProviderToken, type WebhookProvider } from './src/server/webhooks.ts';
import {
  applyAiPatchToFunnel,
  applyAuditOperationsToFunnel,
  buildOrOptimizeFunnelWithAi,
  generateAiPatchFromDoc,
  generateAiSubfunnelForNode,
  generateSmartFunnelFilters,
  streamCanvasAuditAndOptimize,
  type CanvasAuditOperation,
  type FunnelAiPatch,
} from './src/server/aiArchitect.ts';
import {
  runStrategistStep,
  runStudioBuildAndCritique,
  runStudioRefine,
} from './src/server/aiFunnelStudio.ts';
import {
  generateExecutiveBriefDraftWithAi,
  sanitizeExecutiveBrief,
} from './src/server/executiveBriefAi.ts';
import {
  activateFunnelVersion,
  addSuppressionEntry,
  addVariation,
  advanceLeadStage,
  anonymizeLeadRecord,
  appendVersionSnapshotToFunnel,
  applyVariationToFunnel,
  assignFunnelToBrand,
  createApiKey,
  createBrand,
  createCompany,
  createFunnel,
  createOrUpsertLead,
  createOutboundWebhookRule,
  createProduct,
  deleteBrand,
  deleteCompany,
  deleteFunnel,
  deleteOutboundWebhookRule,
  deleteProduct,
  deleteVariation,
  discardFunnelDraft,
  dispatchOutboundAlert,
  duplicateFunnel,
  evaluateFunnelAlerts,
  feedIncrementalJson,
  getBrandContextForAi,
  getControlTowerSummary,
  getFunnel,
  getLayeredJsonForWorkspace,
  getStorageMode,
  importFunnelFromJson,
  ingestFunnelEvent,
  linkExistingSubfunnel,
  listApiKeys,
  listEnterpriseCatalog,
  listFunnels,
  optOutLeadInFunnel,
  publishFunnelDraft,
  reconcileUnattributedEvent,
  recordFunnelVersionSnapshot,
  removeSuppressionEntry,
  retryWebhookLogEntry,
  revokeApiKey,
  saveFunnel,
  sendLeadMessage,
  summarizeFunnelForApi,
  syncFunnelMetricsFromRecords,
  syncNodeRollupFromChild,
  syncPipelineSnapshot,
  toggleVariation,
  unlinkSubfunnelFromEntity,
  updateBrand,
  updateCompany,
  updateFunnelMetrics,
  updateLeadRecord,
  updateOutboundWebhookRule,
  updateProduct,
  updateVariation,
  verifyApiKeyWithScopes,
  createSubfunnelForEntity,
} from './src/server/store.ts';
import type { AlertEventType, Funnel, FunnelOwnerEntityType, LegalBasisType } from './src/shared/types.ts';
import {
  MAX_SINGLE_ASSET_BYTES,
  MAX_ZIP_UPLOAD_BYTES,
  buildBoilerplateZip,
  deleteFunnelAsset,
  exportFunnelPackageZip,
  finalizeFunnelAssetFile,
  getFunnelAssetWithPath,
  importFunnelPackageZip,
  inferNodeIdForAssetPath,
  initializeFunnelFromPackageJson,
  listFunnelAssets,
  prepareFunnelAssetTarget,
  readFunnelAssetTextPreview,
  sanitizeDownloadFilename,
  sanitizeRelativePackagePath,
  updateFunnelAssetMeta,
} from './src/server/funnelPackage.ts';
import {
  addBrainAttachment,
  addBrainComment,
  cloneBrainItem,
  createBrainItem,
  createBrainLink,
  createBrainRule,
  createBrainTask,
  createBrainTemplate,
  createBrainUser,
  decideBrainItemApproval,
  deleteBrainGoal,
  deleteBrainItem,
  deleteBrainLink,
  deleteBrainTask,
  deleteBrainTemplate,
  enqueueRetryJob,
  exportBrainBundle,
  getBacklinksForEntity,
  getBrainState,
  importBrainBundle,
  processRetryQueue,
  promoteBrainIdea,
  removeBrainAttachment,
  resolveBrainAttachmentFile,
  restoreBrainItemVersion,
  runPlaybookIntoTasks,
  runRetentionSweep,
  searchUniverse,
  toggleBrainRule,
  triggerBrainRuleManually,
  updateBrainItem,
  updateBrainTask,
  updateBrainUser,
  updateConnectorStatus,
  updateRetentionPolicy,
  upsertBrainGoal,
  verifyBrainUserLogin,
} from './src/server/brainStore.ts';
import { askBusinessBrain, generateExecutiveDigest } from './src/server/brainAi.ts';
import {
  listCustomBlocks,
  removeCustomBlock,
  upsertCustomBlock,
} from './src/server/customBlocksStore.ts';
import {
  applyEcosystemSyncPlan,
  buildEcosystemSyncPreview,
  exportEcosystemZip,
  listEcosystemSnapshots,
  restoreEcosystemSnapshot,
} from './src/server/ecosystemSync.ts';
import { requestTimingMiddleware } from './src/server/logger.ts';
import { registerProductionRoutes } from './src/server/productionRoutes.ts';
import { registerEnterpriseRoutes } from './src/server/enterpriseRoutes.ts';
import { registerShareRoutes } from './src/server/shareRoutes.ts';
import { registerAssetsIntegrityRoutes } from './src/server/assetsIntegrityRoutes.ts';
import { registerPresenceRoutes } from './src/server/presenceRoutes.ts';
import { registerExecutionRoutes } from './src/server/executionRoutes.ts';
import { registerControlTowerRoutes } from './src/server/routes/controlTowerRoutes.ts';
import { registerBrainRoutes } from './src/server/routes/brainRoutes.ts';
import { registerEcosystemPackageRoutes } from './src/server/routes/ecosystemPackageRoutes.ts';
import { registerFractalRoutes } from './src/server/routes/fractalRoutes.ts';
import { attachSseClient, broadcastRealtimeEvent } from './src/server/realtimeHub.ts';
import { listAuditLogs as listEnterpriseAuditLogs } from './src/server/enterpriseLedger.ts';
import {
  canUserMutateFunnels,
  isAuthEnforced,
  resolveUserFromReadOnlyMediaRequest,
  resolveUserFromRequest,
  userCanAccessBrand,
  userCanAccessCompany,
  userCanAccessFunnel,
} from './src/server/auth.ts';
import { startMaestroWorker } from './src/server/maestroEngine.ts';
import { startScheduledAutoBackup } from './src/server/autoBackup.ts';
import type { BrainEntityType } from './src/shared/brainTypes.ts';
import type { FunnelBlockTemplate } from './src/shared/funnelBlocks.ts';

const PORT = Number(process.env.PORT || 3000);

const createFunnelSchema = z.object({
  name: z.string().min(1).max(160),
  description: z.string().max(500).optional(),
  category: z.enum(['trafego', 'disparo', 'lancamento', 'perpetuo', 'high_ticket', 'ecommerce']).optional(),
  status: z.enum(['ativo', 'rascunho', 'pausado']).optional(),
  mode: z.enum(['live', 'simulate']).optional(),
  companyId: z.string().optional(),
  brandId: z.string().optional(),
  zones: z.array(z.any()).optional(),
  nodes: z.array(z.any()).optional(),
  edges: z.array(z.any()).optional(),
});

const metricsPatchSchema = z.object({
  nodes: z
    .array(
      z.object({
        nodeId: z.string().min(1),
        visitors: z.number().min(0).optional(),
        conversions: z.number().min(0).optional(),
        conversionRate: z.number().min(0).max(100).optional(),
        cost: z.number().min(0).optional(),
        revenue: z.number().min(0).optional(),
        openRate: z.number().min(0).max(100).optional(),
        clickRate: z.number().min(0).max(100).optional(),
        externalSource: z.string().max(80).optional(),
      }),
    )
    .optional(),
  edges: z
    .array(
      z.object({
        edgeId: z.string().optional(),
        source: z.string().optional(),
        target: z.string().optional(),
        conversionRate: z.number().min(0).max(100).optional(),
        volume: z.number().min(0).optional(),
      }),
    )
    .optional(),
});

const ingestEventSchema = z.object({
  nodeId: z.string().min(1),
  leadId: z.string().optional(),
  sessionId: z.string().max(120).optional(),
  cookieId: z.string().max(120).optional(),
  idempotencyKey: z.string().max(160).optional(),
  occurredAt: z.string().max(64).optional(),
  eventType: z.enum([
    'page_view',
    'lead',
    'purchase',
    'dispatch_sent',
    'dispatch_open',
    'dispatch_click',
    'whatsapp_reply',
    'call_booked',
  ]),
  quantity: z.number().int().min(1).max(1000000).optional(),
  value: z.number().min(0).optional(),
  source: z.string().max(80).optional(),
  utmSource: z.string().max(120).optional(),
  utmCampaign: z.string().max(120).optional(),
});

function getExpectedHost(req: Request): string {
  const forwardedHost = req.headers['x-forwarded-host'];
  const rawForwarded = Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost;
  if (rawForwarded) {
    const first = rawForwarded.split(',')[0]?.trim().toLowerCase();
    if (first) return first;
  }
  const host = req.headers.host;
  return (typeof host === 'string' ? host.trim().toLowerCase() : '');
}

function urlMatchesHost(rawUrl: string, expectedHost: string): boolean {
  if (!rawUrl || !expectedHost) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return parsed.host.toLowerCase() === expectedHost;
  } catch {
    return false;
  }
}

function isSameOriginBrowserRequest(req: Request): boolean {
  const expectedHost = getExpectedHost(req);
  if (!expectedHost) return false;

  const originHeader = req.headers.origin;
  const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
  if (origin) {
    return urlMatchesHost(origin, expectedHost);
  }

  const refererHeader = req.headers.referer;
  const referer = Array.isArray(refererHeader) ? refererHeader[0] : refererHeader;
  if (referer && urlMatchesHost(referer, expectedHost)) {
    return true;
  }

  const secFetchSite = req.headers['sec-fetch-site'];
  return secFetchSite === 'same-origin';
}

/**
 * Requires a valid Bearer API key (`fnl_live_...`) with matching scope for programmatic calls
 * and for all requests when API_REQUIRE_AUTH="true". In local/preview mode (when unset),
 * only genuine same-origin browser requests are allowed without a Bearer token.
 */
function requireScope(requiredScope?: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      // First check logged-in workspace user session tokens
      const sessionUser = resolveUserFromRequest(req);
      if (sessionUser) {
        if (requiredScope === 'funnels:write' && sessionUser.role === 'viewer') {
          res.status(403).json({
            error: 'Permissão insuficiente: perfil Leitura não pode alterar dados.',
          });
          return;
        }
        next();
        return;
      }
      // Otherwise validate programmatic API key (fnl_live_...)
      const check = await verifyApiKeyWithScopes(token);
      if (!check.valid) {
        res.status(401).json({ error: 'Sessão ou API key inválida ou revogada.' });
        return;
      }
      if (requiredScope && !check.scopes.includes(requiredScope) && !check.scopes.includes('*')) {
        res.status(403).json({
          error: `Permissão insuficiente: esta chave não possui o escopo "${requiredScope}".`,
        });
        return;
      }
      next();
      return;
    }

    const strictAuth = isAuthEnforced();
    if (!strictAuth && isSameOriginBrowserRequest(req)) {
      next();
      return;
    }

    res.status(401).json({
      error: 'Autenticação necessária. Envie Authorization: Bearer <token>.',
    });
  };
}

/**
 * Read-only auth middleware strictly for browser media GET/HEAD endpoints
 * (<img>, <video>, <audio>, <iframe>, download). Accepts Authorization: Bearer
 * (user session or fnl_live_ API key) or the HttpOnly vf_session cookie.
 * Never use this middleware on mutating routes.
 */
function requireReadOnlyMediaAccess() {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.status(405).json({ error: 'Método não permitido.' });
      return;
    }

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      const sessionUser = resolveUserFromRequest(req);
      if (sessionUser) {
        next();
        return;
      }
      const check = await verifyApiKeyWithScopes(token);
      if (!check.valid) {
        res.status(401).json({ error: 'Sessão ou API key inválida ou revogada.' });
        return;
      }
      if (!check.scopes.includes('funnels:read') && !check.scopes.includes('*')) {
        res.status(403).json({
          error: 'Permissão insuficiente: esta chave não possui o escopo "funnels:read".',
        });
        return;
      }
      next();
      return;
    }

    const cookieUser = resolveUserFromReadOnlyMediaRequest(req);
    if (cookieUser) {
      next();
      return;
    }

    const strictAuth = isAuthEnforced();
    if (!strictAuth && isSameOriginBrowserRequest(req)) {
      next();
      return;
    }

    res.status(401).json({
      error: 'Autenticação necessária para acessar mídia deste funil.',
    });
  };
}

async function startServer() {
  const app = express();
  app.use(
    express.json({
      limit: '4mb',
      verify: (req, _res, buf) => {
        if ((req as express.Request).path?.startsWith('/api/v1/webhooks/stripe')) {
          (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
        }
      },
    }),
  );
  app.use(requestTimingMiddleware);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', storage: getStorageMode(), version: '1.0.0' });
  });

  // ============================================================================
  // Tracking Pixel Script (vektor.js) & Public Beacon Ingestion
  // ============================================================================
  app.get('/t/vektor.js', async (req, res) => {
    try {
      const funnelId = String(req.query.funnelId ?? '').trim();
      const funnel = funnelId ? await getFunnel(funnelId) : null;
      const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
      const host = req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`;
      const originUrl = `${proto}://${host}`;

      const nodeRoutes = (funnel?.nodes ?? [])
        .filter((n) => n.category === 'page' || n.url || n.subtitle)
        .map((n) => {
          const rawUrl = n.url || n.subtitle || '';
          let cleanPath = '';
          try {
            cleanPath = rawUrl.startsWith('http') ? new URL(rawUrl).pathname : rawUrl;
          } catch {
            cleanPath = rawUrl;
          }
          return { nodeId: n.id, path: cleanPath.startsWith('/') ? cleanPath : '' };
        })
        .filter((r) => r.path.length > 1);

      const script = buildVektorPixelScript(funnelId || 'default', originUrl, nodeRoutes);
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.send(script);
    } catch {
      res.status(500).type('application/javascript').send('// VektorFunnel pixel error');
    }
  });

  app.post('/api/v1/track', express.text({ type: '*/*' }), async (req, res) => {
    try {
      const body =
        typeof req.body === 'string' ? (JSON.parse(req.body) as Record<string, unknown>) : (req.body as Record<string, unknown>);
      const funnelId = String(body?.funnelId ?? '').trim();
      const parsed = ingestEventSchema.safeParse(body);
      if (!funnelId || !parsed.success) {
        res.status(400).json({ error: 'Payload de tracking inválido.' });
        return;
      }
      const updated = await ingestFunnelEvent(funnelId, {
        ...parsed.data,
        source: parsed.data.source ?? 'vektor_pixel',
      });
      if (!updated) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      res.status(202).json({ tracked: true, funnelId });
    } catch {
      res.status(400).json({ error: 'Erro ao processar beacon de tracking.' });
    }
  });

  // ============================================================================
  // Connectors Health & Paid Traffic Pull Sync
  // ============================================================================
  app.get('/api/v1/connectors/health', requireScope('funnels:read'), (_req, res) => {
    res.json({ connectors: getConnectorHealth() });
  });

  app.post('/api/v1/funnels/:id/connectors/sync', requireScope('metrics:write'), async (req, res) => {
    try {
      const result = await syncPaidTrafficConnectors(String(req.params.id));
      const refreshed = await getFunnel(String(req.params.id));
      res.json({ ...result, funnel: refreshed });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao sincronizar conectores de tráfego.';
      res.status(400).json({ error: message });
    }
  });

  // ============================================================================
  // MCP Server Endpoints (Streamable HTTP + SSE for Claude Desktop, Muse, Cursor)
  // ============================================================================
  app.get('/api/mcp', handleMcpGet);
  app.post('/api/mcp', requireScope('mcp:execute'), handleMcpPost);

  // ============================================================================
  // API Keys Management
  // ============================================================================
  app.get('/api/v1/api-keys', requireScope('funnels:read'), async (_req, res) => {
    try {
      const keys = await listApiKeys();
      res.json({ apiKeys: keys });
    } catch (err) {
      console.error('Failed to list API keys:', err);
      res.status(500).json({ error: 'Erro ao carregar chaves de API.' });
    }
  });

  app.post('/api/v1/api-keys', requireScope('funnels:write'), async (req, res) => {
    try {
      const name = String(req.body?.name ?? 'Integração Externa');
      const scopes = Array.isArray(req.body?.scopes) ? req.body.scopes.map(String) : undefined;
      const created = await createApiKey(name, scopes);
      res.status(201).json(created);
    } catch (err) {
      console.error('Failed to create API key:', err);
      res.status(500).json({ error: 'Erro ao gerar chave de API.' });
    }
  });

  app.delete('/api/v1/api-keys/:id', requireScope('funnels:write'), async (req, res) => {
    try {
      const ok = await revokeApiKey(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Chave não encontrada.' });
        return;
      }
      res.json({ revoked: true });
    } catch (err) {
      console.error('Failed to revoke API key:', err);
      res.status(500).json({ error: 'Erro ao revogar chave de API.' });
    }
  });

  // ============================================================================
  // Enterprise Organization (Companies -> Brands -> Products / Value Ladder)
  // ============================================================================
  app.get('/api/v1/enterprise', requireScope('funnels:read'), async (req, res) => {
    try {
      const catalog = await listEnterpriseCatalog();
      const user = resolveUserFromRequest(req);
      if (!user || user.role === 'owner') {
        res.json(catalog);
        return;
      }
      const allowedFunnels = (await listFunnels()).filter((f) => userCanAccessFunnel(user, f));
      const impliedBrandIds = new Set(allowedFunnels.map((f) => f.brandId).filter(Boolean) as string[]);
      const impliedCompanyIds = new Set(allowedFunnels.map((f) => f.companyId).filter(Boolean) as string[]);
      const brands = catalog.brands.filter(
        (b) => userCanAccessBrand(user, b.id, b.companyId) || impliedBrandIds.has(b.id),
      );
      brands.forEach((b) => impliedCompanyIds.add(b.companyId));
      const companies = catalog.companies.filter(
        (c) => userCanAccessCompany(user, c.id) || impliedCompanyIds.has(c.id),
      );
      const allowedBrandSet = new Set(brands.map((b) => b.id));
      const products = catalog.products.filter((p) => allowedBrandSet.has(p.brandId));
      res.json({ companies, brands, products });
    } catch (err) {
      console.error('Failed to list enterprise catalog:', err);
      res.status(500).json({ error: 'Erro ao carregar empresas, marcas e produtos.' });
    }
  });

  app.post('/api/v1/companies', requireScope('funnels:write'), async (req, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      if (!name) {
        res.status(400).json({ error: 'Nome da empresa é obrigatório.' });
        return;
      }
      const company = await createCompany({
        name,
        segment: typeof req.body?.segment === 'string' ? req.body.segment : undefined,
        cnpj: typeof req.body?.cnpj === 'string' ? req.body.cnpj : undefined,
        website: typeof req.body?.website === 'string' ? req.body.website : undefined,
        color: typeof req.body?.color === 'string' ? req.body.color : undefined,
        ownerRoster: Array.isArray(req.body?.ownerRoster) ? req.body.ownerRoster.map(String) : undefined,
      });
      res.status(201).json({ company });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao criar empresa.';
      res.status(400).json({ error: message });
    }
  });

  app.put('/api/v1/companies/:id', requireScope('funnels:write'), async (req, res) => {
    try {
      const updated = await updateCompany(String(req.params.id), {
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        segment: typeof req.body?.segment === 'string' ? req.body.segment : undefined,
        cnpj: typeof req.body?.cnpj === 'string' ? req.body.cnpj : undefined,
        website: typeof req.body?.website === 'string' ? req.body.website : undefined,
        color: typeof req.body?.color === 'string' ? req.body.color : undefined,
        ownerRoster: Array.isArray(req.body?.ownerRoster) ? req.body.ownerRoster.map(String) : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Empresa não encontrada.' });
        return;
      }
      res.json({ company: updated });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao atualizar empresa.';
      res.status(400).json({ error: message });
    }
  });

  app.delete('/api/v1/companies/:id', requireScope('funnels:write'), async (req, res) => {
    try {
      const ok = await deleteCompany(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Empresa não encontrada.' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      console.error('Failed to delete company:', err);
      res.status(500).json({ error: 'Erro ao remover empresa.' });
    }
  });

  app.post('/api/v1/brands', requireScope('funnels:write'), async (req, res) => {
    try {
      const companyId = String(req.body?.companyId ?? '').trim();
      const name = String(req.body?.name ?? '').trim();
      if (!companyId || !name) {
        res.status(400).json({ error: 'Empresa e nome da marca são obrigatórios.' });
        return;
      }
      const brand = await createBrand({
        companyId,
        name,
        positioning: typeof req.body?.positioning === 'string' ? req.body.positioning : undefined,
        toneOfVoice: typeof req.body?.toneOfVoice === 'string' ? req.body.toneOfVoice : undefined,
        website: typeof req.body?.website === 'string' ? req.body.website : undefined,
        ownerRoster: Array.isArray(req.body?.ownerRoster) ? req.body.ownerRoster.map(String) : undefined,
        playbooks: Array.isArray(req.body?.playbooks) ? req.body.playbooks : undefined,
      });
      res.status(201).json({ brand });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao criar marca.';
      res.status(400).json({ error: message });
    }
  });

  app.put('/api/v1/brands/:id', requireScope('funnels:write'), async (req, res) => {
    try {
      const updated = await updateBrand(String(req.params.id), {
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        positioning: typeof req.body?.positioning === 'string' ? req.body.positioning : undefined,
        toneOfVoice: typeof req.body?.toneOfVoice === 'string' ? req.body.toneOfVoice : undefined,
        website: typeof req.body?.website === 'string' ? req.body.website : undefined,
        ownerRoster: Array.isArray(req.body?.ownerRoster) ? req.body.ownerRoster.map(String) : undefined,
        playbooks: Array.isArray(req.body?.playbooks) ? req.body.playbooks : undefined,
      });
      if (!updated) {
        res.status(404).json({ error: 'Marca não encontrada.' });
        return;
      }
      res.json({ brand: updated });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao atualizar marca.';
      res.status(400).json({ error: message });
    }
  });

  app.delete('/api/v1/brands/:id', requireScope('funnels:write'), async (req, res) => {
    try {
      const ok = await deleteBrand(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Marca não encontrada.' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      console.error('Failed to delete brand:', err);
      res.status(500).json({ error: 'Erro ao remover marca.' });
    }
  });

  app.post('/api/v1/products', requireScope('funnels:write'), async (req, res) => {
    try {
      const brandId = String(req.body?.brandId ?? '').trim();
      const name = String(req.body?.name ?? '').trim();
      if (!brandId || !name) {
        res.status(400).json({ error: 'Marca e nome do produto são obrigatórios.' });
        return;
      }
      const product = await createProduct({
        companyId: typeof req.body?.companyId === 'string' ? req.body.companyId : undefined,
        brandId,
        name,
        role: req.body?.role || 'core',
        avgTicket: Number(req.body?.avgTicket ?? 0),
        unitCost: req.body?.unitCost !== undefined ? Number(req.body.unitCost) : undefined,
        platform: typeof req.body?.platform === 'string' ? req.body.platform : undefined,
        checkoutUrl: typeof req.body?.checkoutUrl === 'string' ? req.body.checkoutUrl : undefined,
        description: typeof req.body?.description === 'string' ? req.body.description : undefined,
        status: req.body?.status || 'ativo',
      });
      res.status(201).json({ product });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao cadastrar produto.';
      res.status(400).json({ error: message });
    }
  });

  app.put('/api/v1/products/:id', requireScope('funnels:write'), async (req, res) => {
    try {
      const updated = await updateProduct(String(req.params.id), {
        name: typeof req.body?.name === 'string' ? req.body.name : undefined,
        role: req.body?.role,
        avgTicket: req.body?.avgTicket !== undefined ? Number(req.body.avgTicket) : undefined,
        unitCost: req.body?.unitCost !== undefined ? Number(req.body.unitCost) : undefined,
        platform: typeof req.body?.platform === 'string' ? req.body.platform : undefined,
        checkoutUrl: typeof req.body?.checkoutUrl === 'string' ? req.body.checkoutUrl : undefined,
        description: typeof req.body?.description === 'string' ? req.body.description : undefined,
        status: req.body?.status,
      });
      if (!updated) {
        res.status(404).json({ error: 'Produto não encontrado.' });
        return;
      }
      res.json({ product: updated });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao atualizar produto.';
      res.status(400).json({ error: message });
    }
  });

  app.delete('/api/v1/products/:id', requireScope('funnels:write'), async (req, res) => {
    try {
      const ok = await deleteProduct(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Produto não encontrado.' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      console.error('Failed to delete product:', err);
      res.status(500).json({ error: 'Erro ao remover produto.' });
    }
  });

  app.post('/api/v1/funnels/:id/assign-brand', requireScope('funnels:write'), async (req, res) => {
    try {
      const rawBrandId = req.body?.brandId;
      const brandId = typeof rawBrandId === 'string' && rawBrandId.trim() ? rawBrandId.trim() : null;
      const updated = await assignFunnelToBrand(String(req.params.id), brandId);
      if (!updated) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      res.json({ funnel: updated });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao vincular funil à marca.';
      res.status(400).json({ error: message });
    }
  });

  // ============================================================================
  // Public & Workspace REST API (/api/v1/funnels)
  // ============================================================================
  app.get('/api/v1/funnels', requireScope('funnels:read'), async (req, res) => {
    try {
      const user = resolveUserFromRequest(req);
      const allFunnels = await listFunnels();
      const funnels = user ? allFunnels.filter((f) => userCanAccessFunnel(user, f)) : allFunnels;
      res.json({
        funnels: funnels.map((f) => ({
          ...f,
          kpis: computeFunnelKPIs(f),
        })),
        summaries: funnels.map(summarizeFunnelForApi),
      });
    } catch (err) {
      console.error('Failed to list funnels:', err);
      res.status(500).json({ error: 'Erro ao listar funis.' });
    }
  });

  app.post('/api/v1/funnels', requireScope('funnels:write'), async (req, res) => {
    try {
      const user = resolveUserFromRequest(req);
      if (user && !canUserMutateFunnels(user)) {
        res.status(403).json({ error: 'Sem permissão para criar funis.' });
        return;
      }
      const parsed = createFunnelSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Dados inválidos para criar funil.', details: parsed.error.flatten() });
        return;
      }
      const funnel = await createFunnel(parsed.data);
      res.status(201).json({ funnel, kpis: computeFunnelKPIs(funnel) });
    } catch (err) {
      console.error('Failed to create funnel:', err);
      res.status(500).json({ error: 'Erro ao criar funil.' });
    }
  });

  app.post('/api/v1/funnels/import-json', requireScope('funnels:write'), async (req, res) => {
    try {
      const funnel = await importFunnelFromJson(req.body);
      res.status(201).json({ funnel, kpis: computeFunnelKPIs(funnel) });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao importar funil via JSON.';
      res.status(400).json({ error: message });
    }
  });

  app.get('/api/v1/funnels/:id', requireScope('funnels:read'), async (req, res) => {
    try {
      const funnel = await getFunnel(String(req.params.id));
      if (!funnel) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const user = resolveUserFromRequest(req);
      if (user && !userCanAccessFunnel(user, funnel)) {
        res.status(403).json({ error: 'Você não tem permissão para acessar este funil.' });
        return;
      }
      res.json({ funnel, kpis: computeFunnelKPIs(funnel) });
    } catch (err) {
      console.error('Failed to get funnel:', err);
      res.status(500).json({ error: 'Erro ao buscar funil.' });
    }
  });

  app.put('/api/v1/funnels/:id', requireScope('funnels:write'), async (req, res) => {
    try {
      const existing = await getFunnel(String(req.params.id));
      if (!existing) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const user = resolveUserFromRequest(req);
      if (user && (!userCanAccessFunnel(user, existing) || !canUserMutateFunnels(user))) {
        res.status(403).json({ error: 'Sem permissão para editar este funil.' });
        return;
      }
      // Optimistic concurrency guard: prevent silent overwrite across tabs/users
      const expectedUpdatedAt =
        typeof req.body?.expectedUpdatedAt === 'string' ? req.body.expectedUpdatedAt.trim() : '';
      if (expectedUpdatedAt && existing.updatedAt && expectedUpdatedAt !== existing.updatedAt) {
        res.status(409).json({
          error: 'Este funil foi alterado em outra aba ou por outro usuário.',
          code: 'FUNNEL_CONFLICT',
          serverUpdatedAt: existing.updatedAt,
          currentFunnel: existing,
        });
        return;
      }
      const next = {
        ...existing,
        name: typeof req.body.name === 'string' ? req.body.name : existing.name,
        description: typeof req.body.description === 'string' ? req.body.description : existing.description,
        category: req.body.category ?? existing.category,
        status: req.body.status ?? existing.status,
        mode: req.body.mode ?? existing.mode,
        companyId:
          req.body.companyId !== undefined
            ? typeof req.body.companyId === 'string' && req.body.companyId.trim()
              ? req.body.companyId.trim()
              : undefined
            : existing.companyId,
        brandId:
          req.body.brandId !== undefined
            ? typeof req.body.brandId === 'string' && req.body.brandId.trim()
              ? req.body.brandId.trim()
              : undefined
            : existing.brandId,
        nodes: Array.isArray(req.body.nodes) ? req.body.nodes : existing.nodes,
        edges: Array.isArray(req.body.edges) ? req.body.edges : existing.edges,
        variations: Array.isArray(req.body.variations) ? req.body.variations : existing.variations,
        zones: Array.isArray(req.body.zones) ? req.body.zones : existing.zones,
        documents: Array.isArray(req.body.documents) ? req.body.documents : existing.documents,
        ownerRoster: Array.isArray(req.body.ownerRoster) ? req.body.ownerRoster : existing.ownerRoster,
        versions: Array.isArray(req.body.versions) ? req.body.versions : existing.versions,
        activeVersionId:
          typeof req.body.activeVersionId === 'string' ? req.body.activeVersionId : existing.activeVersionId,
        executiveBrief:
          req.body.executiveBrief !== undefined
            ? sanitizeExecutiveBrief(req.body.executiveBrief)
            : existing.executiveBrief,
      };
      const saved = await saveFunnel(next);
      broadcastRealtimeEvent({
        type: 'funnel:updated',
        funnelId: saved.id,
        title: `Funil atualizado: ${saved.name}`,
      });
      res.json({ funnel: saved, kpis: computeFunnelKPIs(saved) });
    } catch (err) {
      console.error('Failed to update funnel:', err);
      res.status(500).json({ error: 'Erro ao atualizar funil.' });
    }
  });

  app.delete('/api/v1/funnels/:id', requireScope('funnels:write'), async (req, res) => {
    try {
      const existing = await getFunnel(String(req.params.id));
      if (!existing) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const user = resolveUserFromRequest(req);
      if (user && (!userCanAccessFunnel(user, existing) || !canUserMutateFunnels(user))) {
        res.status(403).json({ error: 'Sem permissão para remover este funil.' });
        return;
      }
      const deleted = await deleteFunnel(String(req.params.id));
      if (!deleted) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      console.error('Failed to delete funnel:', err);
      res.status(500).json({ error: 'Erro ao remover funil.' });
    }
  });

  app.post('/api/v1/funnels/:id/duplicate', requireScope('funnels:write'), async (req, res) => {
    try {
      const existing = await getFunnel(String(req.params.id));
      if (!existing) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const user = resolveUserFromRequest(req);
      if (user && (!userCanAccessFunnel(user, existing) || !canUserMutateFunnels(user))) {
        res.status(403).json({ error: 'Sem permissão para duplicar este funil.' });
        return;
      }
      const copy = await duplicateFunnel(String(req.params.id));
      if (!copy) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      res.status(201).json({ funnel: copy });
    } catch (err) {
      console.error('Failed to duplicate funnel:', err);
      res.status(500).json({ error: 'Erro ao duplicar funil.' });
    }
  });

  // Push node/edge metrics from external platforms (Meta Ads, Hotmart, ActiveCampaign, n8n, Make)
  app.post('/api/v1/funnels/:id/metrics', requireScope('metrics:write'), async (req, res) => {
    try {
      const parsed = metricsPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Payload de métricas inválido.', details: parsed.error.flatten() });
        return;
      }
      const updated = await updateFunnelMetrics(String(req.params.id), parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      res.json({ funnel: updated, kpis: computeFunnelKPIs(updated) });
    } catch (err) {
      console.error('Failed to update metrics:', err);
      res.status(500).json({ error: 'Erro ao atualizar métricas do funil.' });
    }
  });

  // Real-time event ingestion (increments visitors/conversions/revenue on a specific node)
  app.post('/api/v1/funnels/:id/events', requireScope('metrics:write'), async (req, res) => {
    try {
      const parsed = ingestEventSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Evento inválido.', details: parsed.error.flatten() });
        return;
      }
      const updated = await ingestFunnelEvent(String(req.params.id), parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      res.status(201).json({ funnel: updated, kpis: computeFunnelKPIs(updated) });
    } catch (err) {
      console.error('Failed to ingest event:', err);
      res.status(500).json({ error: 'Erro ao registrar evento no funil.' });
    }
  });

  // ============================================================================
  // Funnel Variations & AI Variation Engine
  // ============================================================================
  app.get('/api/v1/funnels/:id/variations', requireScope('funnels:read'), async (req, res) => {
    try {
      const funnel = await getFunnel(String(req.params.id));
      if (!funnel) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      res.json({ variations: funnel.variations });
    } catch (err) {
      console.error('Failed to list variations:', err);
      res.status(500).json({ error: 'Erro ao buscar variações.' });
    }
  });

  app.post('/api/v1/funnels/:id/variations', requireScope('funnels:write'), async (req, res) => {
    try {
      const funnel = await getFunnel(String(req.params.id));
      if (!funnel) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const variation = await addVariation(funnel.id, {
        name: String(req.body.name || 'Nova Variação'),
        hypothesis: String(req.body.hypothesis || 'Teste de hipótese de conversão'),
        bottleneckDetected: String(req.body.bottleneckDetected || 'Otimização manual'),
        isActive: Boolean(req.body.isActive ?? false),
        source: req.body.source === 'ai_suggested' || req.body.source === 'mcp' ? req.body.source : 'manual',
        expectedLiftPct: Number(req.body.expectedLiftPct ?? 12),
        projectedRevenueDelta: Number(req.body.projectedRevenueDelta ?? 0),
        projectedConversionRate: Number(req.body.projectedConversionRate ?? 0),
        changesSummary: Array.isArray(req.body.changesSummary) ? req.body.changesSummary.map(String) : [],
        nodes: Array.isArray(req.body.nodes) ? req.body.nodes : funnel.nodes,
        edges: Array.isArray(req.body.edges) ? req.body.edges : funnel.edges,
      });
      res.status(201).json({ variation });
    } catch (err) {
      console.error('Failed to create variation:', err);
      res.status(500).json({ error: 'Erro ao criar variação.' });
    }
  });

  app.patch('/api/v1/funnels/:id/variations/:varId', requireScope('funnels:write'), async (req, res) => {
    try {
      const patch: Parameters<typeof updateVariation>[2] = {};
      if (typeof req.body?.isActive === 'boolean') patch.isActive = req.body.isActive;
      if (Array.isArray(req.body?.nodes)) patch.nodes = req.body.nodes;
      if (Array.isArray(req.body?.edges)) patch.edges = req.body.edges;
      if (typeof req.body?.name === 'string') patch.name = req.body.name;
      if (typeof req.body?.hypothesis === 'string') patch.hypothesis = req.body.hypothesis;
      if (req.body?.abStats && typeof req.body.abStats === 'object') {
        const s = req.body.abStats as Record<string, unknown>;
        patch.abStats = {
          visitorsA: Math.max(0, Number(s.visitorsA) || 0),
          conversionsA: Math.max(0, Number(s.conversionsA) || 0),
          visitorsB: Math.max(0, Number(s.visitorsB) || 0),
          conversionsB: Math.max(0, Number(s.conversionsB) || 0),
          mdePct: s.mdePct !== undefined ? Math.max(5, Number(s.mdePct) || 15) : undefined,
        };
      }

      const updated = await updateVariation(String(req.params.id), String(req.params.varId), patch);
      if (!updated) {
        res.status(404).json({ error: 'Variação não encontrada.' });
        return;
      }
      res.json({ variation: updated });
    } catch (err) {
      console.error('Failed to update variation:', err);
      res.status(500).json({ error: 'Erro ao atualizar variação.' });
    }
  });

  app.post('/api/v1/funnels/:id/variations/:varId/apply', requireScope('funnels:write'), async (req, res) => {
    try {
      const updatedFunnel = await applyVariationToFunnel(String(req.params.id), String(req.params.varId));
      if (!updatedFunnel) {
        res.status(404).json({ error: 'Funil ou variação não encontrado.' });
        return;
      }
      res.json({ funnel: updatedFunnel });
    } catch (err) {
      console.error('Failed to apply variation:', err);
      res.status(500).json({ error: 'Erro ao aplicar variação ao funil.' });
    }
  });

  app.delete('/api/v1/funnels/:id/variations/:varId', requireScope('funnels:write'), async (req, res) => {
    try {
      const ok = await deleteVariation(String(req.params.id), String(req.params.varId));
      if (!ok) {
        res.status(404).json({ error: 'Variação não encontrada.' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      console.error('Failed to delete variation:', err);
      res.status(500).json({ error: 'Erro ao remover variação.' });
    }
  });

  app.post('/api/v1/funnels/:id/ai-variations', requireScope('funnels:write'), async (req, res) => {
    try {
      const funnel = await getFunnel(String(req.params.id));
      if (!funnel) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const focusGoal = typeof req.body?.focusGoal === 'string' ? req.body.focusGoal : undefined;
      const generated = await generateAiVariationsForFunnel(funnel, focusGoal);

      const saved = [];
      for (const v of generated) {
        const added = await addVariation(funnel.id, {
          name: v.name,
          hypothesis: v.hypothesis,
          bottleneckDetected: v.bottleneckDetected,
          isActive: v.isActive,
          source: v.source,
          expectedLiftPct: v.expectedLiftPct,
          projectedRevenueDelta: v.projectedRevenueDelta,
          projectedConversionRate: v.projectedConversionRate,
          changesSummary: v.changesSummary,
          nodes: v.nodes,
          edges: v.edges,
        });
        if (added) saved.push(added);
      }

      const refreshed = await getFunnel(funnel.id);
      res.status(201).json({ variations: saved, funnel: refreshed });
    } catch (err: unknown) {
      console.error('AI Variation generation failed:', err);
      const message = err instanceof Error ? err.message : 'Erro ao gerar variações inteligentes.';
      res.status(500).json({ error: message });
    }
  });

  // ============================================================================
  // Leads Individuais, Fila Quente & Censo Real
  // ============================================================================
  app.get('/api/v1/funnels/:id/leads', requireScope('funnels:read'), async (req, res) => {
    try {
      const funnel = await getFunnel(String(req.params.id));
      if (!funnel) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const leads = [...(funnel.leads ?? [])]
        .map((l) => ({ ...l, urgency: computeLeadUrgency(l) }))
        .sort((a, b) => b.urgency.urgencyScore - a.urgency.urgencyScore);
      res.json({ leads });
    } catch (err) {
      console.error('Failed to list leads:', err);
      res.status(500).json({ error: 'Erro ao buscar fila quente de leads.' });
    }
  });

  app.post('/api/v1/funnels/:id/leads', requireScope('funnels:write'), async (req, res) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      if (!name) {
        res.status(400).json({ error: 'Nome do lead é obrigatório.' });
        return;
      }
      const result = await createOrUpsertLead(String(req.params.id), req.body);
      if (!result) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      res.status(201).json({ funnel: result.funnel, lead: result.lead });
    } catch (err) {
      console.error('Failed to create lead:', err);
      res.status(500).json({ error: 'Erro ao cadastrar lead.' });
    }
  });

  app.patch('/api/v1/funnels/:id/leads/:leadId', requireScope('funnels:write'), async (req, res) => {
    try {
      const result = await updateLeadRecord(String(req.params.id), String(req.params.leadId), req.body);
      if (!result) {
        res.status(404).json({ error: 'Lead ou funil não encontrado.' });
        return;
      }
      res.json({ funnel: result.funnel, lead: result.lead });
    } catch (err) {
      console.error('Failed to update lead:', err);
      res.status(500).json({ error: 'Erro ao atualizar lead.' });
    }
  });

  app.post('/api/v1/funnels/:id/leads/:leadId/advance', requireScope('funnels:write'), async (req, res) => {
    try {
      const targetNodeId = typeof req.body?.targetNodeId === 'string' ? req.body.targetNodeId : undefined;
      const result = await advanceLeadStage(String(req.params.id), String(req.params.leadId), targetNodeId);
      if (!result) {
        res.status(404).json({ error: 'Lead ou funil não encontrado.' });
        return;
      }
      res.json({ funnel: result.funnel, lead: result.lead });
    } catch (err) {
      console.error('Failed to advance lead stage:', err);
      res.status(500).json({ error: 'Erro ao avançar lead de etapa.' });
    }
  });

  app.post('/api/v1/funnels/:id/leads/:leadId/messages', requireScope('funnels:write'), async (req, res) => {
    try {
      const text = String(req.body?.text ?? '');
      const templateName = typeof req.body?.templateName === 'string' ? req.body.templateName.trim() : undefined;
      const channel =
        req.body?.channel === 'email' || req.body?.channel === 'sms' ? req.body.channel : 'whatsapp';
      const sender = typeof req.body?.sender === 'string' ? req.body.sender : undefined;

      const result = await sendLeadMessage(String(req.params.id), String(req.params.leadId), {
        text,
        templateName: templateName || undefined,
        channel,
        sender,
      });
      res.status(201).json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao enviar mensagem ao lead.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/v1/funnels/:id/sync-records', requireScope('metrics:write'), async (req, res) => {
    try {
      const synced = await syncFunnelMetricsFromRecords(String(req.params.id));
      if (!synced) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      res.json({ funnel: synced, kpis: computeFunnelKPIs(synced) });
    } catch (err) {
      console.error('Failed to sync metrics from records:', err);
      res.status(500).json({ error: 'Erro ao recalcular métricas pelos registros reais.' });
    }
  });

  // ============================================================================
  // AI Funnel Architect, Biblioteca Viva & Pipeline Snapshot Sync
  // ============================================================================
  app.post('/api/v1/ai/architect', requireScope('funnels:write'), async (req, res) => {
    try {
      const mode = req.body?.mode === 'optimize_json' ? 'optimize_json' : 'from_doc';
      const rawInput = String(req.body?.rawInput ?? '');
      const funnelName = typeof req.body?.funnelName === 'string' ? req.body.funnelName : undefined;
      const brandId = typeof req.body?.brandId === 'string' ? req.body.brandId : undefined;
      const detailLevel = req.body?.detailLevel === 'deep' ? 'deep' : 'standard';
      const brandContext = await getBrandContextForAi(brandId);
      const result = await buildOrOptimizeFunnelWithAi({ mode, rawInput, funnelName, brandContext, detailLevel });
      res.json(result);
    } catch (err: unknown) {
      console.error('AI Architect failed:', err);
      const message = err instanceof Error ? err.message : 'Erro ao estruturar funil com IA.';
      res.status(400).json({ error: message });
    }
  });

  // 3-Specialist AI Funnel Studio (Estrategista -> Arquiteto Visual -> Head de Conversão + Ajuste Fino)
  app.post('/api/v1/ai/studio/strategy', requireScope('funnels:write'), async (req, res) => {
    try {
      const brief = String(req.body?.brief ?? '');
      const focusMode = req.body?.focusMode === 'infra' ? 'infra' : 'commercial';
      const funnelName = typeof req.body?.funnelName === 'string' ? req.body.funnelName : undefined;
      const brandId = typeof req.body?.brandId === 'string' ? req.body.brandId : undefined;
      const answers = Array.isArray(req.body?.answers) ? req.body.answers : undefined;
      const previousStrategy = req.body?.previousStrategy;
      const adjustmentNote = typeof req.body?.adjustmentNote === 'string' ? req.body.adjustmentNote : undefined;
      const skipQuestions = Boolean(req.body?.skipQuestions);
      const brandContext = await getBrandContextForAi(brandId);
      const result = await runStrategistStep({
        brief,
        focusMode,
        funnelName,
        brandContext,
        answers,
        previousStrategy,
        adjustmentNote,
        skipQuestions,
      });
      res.json(result);
    } catch (err: unknown) {
      console.error('AI Studio Strategy failed:', err);
      const message = err instanceof Error ? err.message : 'Erro ao executar diagnóstico estratégico.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/v1/ai/studio/build', requireScope('funnels:write'), async (req, res) => {
    try {
      const brief = String(req.body?.brief ?? '');
      const strategy = req.body?.strategy;
      if (!strategy || typeof strategy !== 'object') {
        res.status(400).json({ error: 'Plano estratégico ausente para montar o funil.' });
        return;
      }
      const focusMode = req.body?.focusMode === 'infra' ? 'infra' : 'commercial';
      const funnelName = typeof req.body?.funnelName === 'string' ? req.body.funnelName : undefined;
      const brandId = typeof req.body?.brandId === 'string' ? req.body.brandId : undefined;
      const brandContext = await getBrandContextForAi(brandId);
      const result = await runStudioBuildAndCritique({
        brief,
        strategy,
        focusMode,
        funnelName,
        brandContext,
      });
      res.json(result);
    } catch (err: unknown) {
      console.error('AI Studio Build failed:', err);
      const message = err instanceof Error ? err.message : 'Erro ao construir e auditar o funil.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/v1/ai/studio/refine', requireScope('funnels:write'), async (req, res) => {
    try {
      const instruction = String(req.body?.instruction ?? '');
      const funnelPayload = req.body?.funnelPayload;
      const strategy = req.body?.strategy;
      if (!funnelPayload || !strategy) {
        res.status(400).json({ error: 'Dados do funil ou estratégia ausentes para refinamento.' });
        return;
      }
      const focusMode = req.body?.focusMode === 'infra' ? 'infra' : 'commercial';
      const brandId = typeof req.body?.brandId === 'string' ? req.body.brandId : undefined;
      const history = Array.isArray(req.body?.history) ? req.body.history : undefined;
      const brandContext = await getBrandContextForAi(brandId);
      const result = await runStudioRefine({
        instruction,
        funnelPayload,
        strategy,
        focusMode,
        brandContext,
        history,
      });
      res.json(result);
    } catch (err: unknown) {
      console.error('AI Studio Refine failed:', err);
      const message = err instanceof Error ? err.message : 'Erro ao refinar o funil.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/v1/funnels/:id/executive-brief-draft', requireScope('funnels:write'), async (req, res) => {
    try {
      const funnel = await getFunnel(String(req.params.id));
      if (!funnel) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const user = resolveUserFromRequest(req);
      if (user && !userCanAccessFunnel(user, funnel)) {
        res.status(403).json({ error: 'Sem permissão para acessar este funil.' });
        return;
      }
      const all = await listFunnels();
      const childIds = new Set(
        (funnel.nodes ?? [])
          .map((n) => n.childFunnelId)
          .filter((id): id is string => Boolean(id)),
      );
      const subfunnels = all.filter((f) => childIds.has(f.id) || f.parentFunnelId === funnel.id);
      const draft = await generateExecutiveBriefDraftWithAi({ funnel, subfunnels });
      res.json({ draft });
    } catch (err: unknown) {
      console.error('Executive brief draft generation failed:', err);
      const message = err instanceof Error ? err.message : 'Erro ao gerar rascunho executivo.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/v1/funnels/:id/ai-patch-preview', requireScope('funnels:write'), async (req, res) => {
    try {
      const funnel = await getFunnel(String(req.params.id));
      if (!funnel) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const docTitle = String(req.body?.docTitle ?? '').trim() || 'Novo Documento';
      const docContent = String(req.body?.docContent ?? '');
      const brandContext = await getBrandContextForAi(funnel.brandId);
      const preview = await generateAiPatchFromDoc({ funnel, docTitle, docContent, brandContext });
      res.json(preview);
    } catch (err: unknown) {
      console.error('AI Patch preview failed:', err);
      const message = err instanceof Error ? err.message : 'Erro ao analisar documento com IA.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/v1/funnels/:id/ai-patch-apply', requireScope('funnels:write'), async (req, res) => {
    try {
      const funnel = await getFunnel(String(req.params.id));
      if (!funnel) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const patch = req.body?.patch as FunnelAiPatch | undefined;
      if (!patch || typeof patch !== 'object') {
        res.status(400).json({ error: 'Patch inválido para aplicação.' });
        return;
      }
      const docTitle = String(req.body?.docTitle ?? '').trim() || 'Atualização via Documento';
      const docContent = String(req.body?.docContent ?? '');
      const applied = applyAiPatchToFunnel(funnel, patch, docTitle, docContent);
      const withVersion = appendVersionSnapshotToFunnel(applied.funnel, {
        label: `Doc: ${docTitle.slice(0, 28)}`,
        source: 'ai_doc_patch',
        summary: patch.docSummary || patch.explanation,
        reasons: applied.appliedChanges,
      });
      const saved = await saveFunnel(withVersion);
      res.json({ funnel: saved, appliedChanges: applied.appliedChanges, kpis: computeFunnelKPIs(saved) });
    } catch (err: unknown) {
      console.error('AI Patch apply failed:', err);
      const message = err instanceof Error ? err.message : 'Erro ao aplicar atualização no funil.';
      res.status(400).json({ error: message });
    }
  });

  // Live SSE Audit & Optimization right on the active Canvas funnel (previewOnly=true waits for explicit user approval)
  app.post('/api/v1/funnels/:id/ai-optimize-stream', requireScope('funnels:write'), async (req, res) => {
    const funnelId = String(req.params.id);
    const focusGoal = typeof req.body?.focusGoal === 'string' ? req.body.focusGoal : undefined;
    const previewOnly = req.body?.previewOnly !== false;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendSse = (payload: Record<string, unknown>) => {
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      let funnel = await getFunnel(funnelId);
      if (!funnel) {
        sendSse({ type: 'error', error: 'Funil não encontrado.' });
        res.end();
        return;
      }

      // Collect direct & descendant child subfunnels so AI has full project context
      const allFunnels = await listFunnels();
      const byId = new Map(allFunnels.map((f) => [f.id, f]));
      const childFunnels: Funnel[] = [];
      const visited = new Set<string>([funnel.id]);
      const queue = [funnel];
      while (queue.length > 0 && childFunnels.length < 12) {
        const cur = queue.shift()!;
        const candidateIds = new Set<string>();
        for (const n of cur.nodes) {
          if (n.childFunnelId) candidateIds.add(n.childFunnelId);
        }
        for (const cid of Object.values(cur.subfunnelLinks ?? {})) {
          if (cid) candidateIds.add(cid);
        }
        for (const f of allFunnels) {
          if (f.parentFunnelId === cur.id) candidateIds.add(f.id);
        }
        for (const cid of candidateIds) {
          if (visited.has(cid)) continue;
          const found = byId.get(cid);
          if (found) {
            visited.add(cid);
            childFunnels.push(found);
            queue.push(found);
          }
        }
      }

      const brandContext = await getBrandContextForAi(funnel.brandId);
      const plan = await streamCanvasAuditAndOptimize({
        funnel,
        focusGoal,
        childFunnels,
        brandContext,
        onEvent: (ev) => {
          sendSse(ev as unknown as Record<string, unknown>);
        },
      });

      if (previewOnly || plan.verdict === 'already_optimal' || plan.operations.length === 0) {
        sendSse({
          type: 'complete',
          plan,
          funnel,
          appliedSteps: [],
          touchedNodeIds: [],
          awaitingApproval: previewOnly && plan.operations.length > 0,
        });
        res.end();
        return;
      }

      // Ensure baseline version v1 exists before auto-applying (legacy non-preview callers)
      if (!funnel.versions || funnel.versions.length === 0) {
        funnel =
          (await recordFunnelVersionSnapshot(funnel.id, {
            label: 'v1 · Antes da Auditoria IA',
            source: 'import_json',
            summary: `${funnel.nodes.length} cards · ${funnel.edges.length} setas`,
            overrideFunnel: funnel,
          })) ?? funnel;
      }

      const applied = applyAuditOperationsToFunnel(funnel, plan);
      const withVersion = appendVersionSnapshotToFunnel(applied.funnel, {
        label: `Auditoria IA (${applied.appliedSteps.length} ajustes)`,
        source: 'ai_optimize',
        summary: plan.headline || plan.overallReason,
        reasons: applied.appliedSteps,
      });
      const saved = await saveFunnel(withVersion);

      sendSse({
        type: 'complete',
        plan,
        funnel: saved,
        appliedSteps: applied.appliedSteps,
        touchedNodeIds: applied.touchedNodeIds,
        awaitingApproval: false,
      });
      res.end();
    } catch (err: unknown) {
      console.error('AI Live Stream Optimize failed:', err);
      const message = err instanceof Error ? err.message : 'Erro durante auditoria com IA.';
      sendSse({ type: 'error', error: message });
      res.end();
    }
  });

  // Apply only the AI Auditor operations explicitly approved by the user
  app.post('/api/v1/funnels/:id/ai-optimize-apply', requireScope('funnels:write'), async (req, res) => {
    try {
      const funnelId = String(req.params.id);
      let funnel = await getFunnel(funnelId);
      if (!funnel) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const rawOps = Array.isArray(req.body?.operations)
        ? (req.body.operations as CanvasAuditOperation[])
        : [];
      const validOps = rawOps.filter(
        (op) => op && typeof op === 'object' && typeof op.kind === 'string' && typeof op.reason === 'string',
      );
      if (validOps.length === 0) {
        res.status(400).json({ error: 'Nenhuma alteração selecionada para aplicar.' });
        return;
      }
      const headline = typeof req.body?.headline === 'string' ? req.body.headline : 'Melhorias aprovadas';
      const overallReason = typeof req.body?.overallReason === 'string' ? req.body.overallReason : '';

      if (!funnel.versions || funnel.versions.length === 0) {
        funnel =
          (await recordFunnelVersionSnapshot(funnel.id, {
            label: 'v1 · Antes da Auditoria IA',
            source: 'import_json',
            summary: `${funnel.nodes.length} cards · ${funnel.edges.length} setas`,
            overrideFunnel: funnel,
          })) ?? funnel;
      }

      const applied = applyAuditOperationsToFunnel(funnel, {
        verdict: 'improvements_recommended',
        headline,
        overallReason,
        phaseReviews: [],
        operations: validOps,
      });
      const withVersion = appendVersionSnapshotToFunnel(applied.funnel, {
        label: `Auditoria IA (${applied.appliedSteps.length} aprovados)`,
        source: 'ai_optimize',
        summary: headline || overallReason,
        reasons: applied.appliedSteps,
      });
      const saved = await saveFunnel(withVersion);

      res.json({
        funnel: saved,
        appliedSteps: applied.appliedSteps,
        touchedNodeIds: applied.touchedNodeIds,
        warnings: applied.warnings,
      });
    } catch (err: unknown) {
      console.error('AI Optimize Apply failed:', err);
      const message = err instanceof Error ? err.message : 'Erro ao aplicar melhorias aprovadas.';
      res.status(400).json({ error: message });
    }
  });

  // AI-suggested Executive Filters reading the entire funnel tree (macro + subfunnels)
  app.post('/api/v1/funnels/:id/smart-filters', requireScope('funnels:read'), async (req, res) => {
    try {
      const funnelId = String(req.params.id);
      const funnel = await getFunnel(funnelId);
      if (!funnel) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const allFunnels = await listFunnels();
      const byId = new Map(allFunnels.map((f) => [f.id, f]));
      const related: Funnel[] = [];
      const visited = new Set<string>([funnel.id]);
      const queue = [funnel];
      while (queue.length > 0 && related.length < 11) {
        const cur = queue.shift()!;
        const candidateIds = new Set<string>();
        for (const n of cur.nodes) {
          if (n.childFunnelId) candidateIds.add(n.childFunnelId);
        }
        for (const cid of Object.values(cur.subfunnelLinks ?? {})) {
          if (cid) candidateIds.add(cid);
        }
        for (const f of allFunnels) {
          if (f.parentFunnelId === cur.id) candidateIds.add(f.id);
        }
        for (const cid of candidateIds) {
          if (visited.has(cid)) continue;
          const found = byId.get(cid);
          if (found) {
            visited.add(cid);
            related.push(found);
            queue.push(found);
          }
        }
      }
      const brandContext = await getBrandContextForAi(funnel.brandId);
      const result = await generateSmartFunnelFilters({
        funnel,
        relatedFunnels: related,
        brandContext,
      });
      res.json(result);
    } catch (err: unknown) {
      console.error('Smart filters failed:', err);
      const message = err instanceof Error ? err.message : 'Falha ao gerar filtros inteligentes.';
      res.status(500).json({ error: message });
    }
  });

  // Funnel Version History (Manual Snapshot & Back / Forward Switch)
  app.post('/api/v1/funnels/:id/versions', requireScope('funnels:write'), async (req, res) => {
    try {
      const funnel = await getFunnel(String(req.params.id));
      if (!funnel) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const label = typeof req.body?.label === 'string' ? req.body.label : undefined;
      const summary =
        typeof req.body?.summary === 'string' && req.body.summary.trim()
          ? req.body.summary.trim()
          : `${funnel.nodes.length} cards · ${funnel.edges.length} setas`;
      const saved = await recordFunnelVersionSnapshot(funnel.id, {
        label,
        source: 'manual_save',
        summary,
      });
      res.status(201).json({ funnel: saved });
    } catch (err) {
      console.error('Failed to record funnel version:', err);
      res.status(500).json({ error: 'Erro ao salvar versão do funil.' });
    }
  });

  app.post('/api/v1/funnels/:id/versions/:versionId/activate', requireScope('funnels:write'), async (req, res) => {
    try {
      const result = await activateFunnelVersion(
        String(req.params.id),
        String(req.params.versionId),
      );
      if (!result) {
        res.status(404).json({ error: 'Funil ou versão não encontrado.' });
        return;
      }
      res.json({
        funnel: result.funnel,
        activatedVersion: result.activatedVersion,
        kpis: computeFunnelKPIs(result.funnel),
      });
    } catch (err) {
      console.error('Failed to activate funnel version:', err);
      res.status(500).json({ error: 'Erro ao alternar versão do funil.' });
    }
  });

  app.delete('/api/v1/funnels/:id/documents/:docId', requireScope('funnels:write'), async (req, res) => {
    try {
      const funnel = await getFunnel(String(req.params.id));
      if (!funnel) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const docId = String(req.params.docId);
      const nextDocs = (funnel.documents ?? []).filter((d) => d.id !== docId);
      const saved = await saveFunnel({
        ...funnel,
        documents: nextDocs,
        updatedAt: new Date().toISOString(),
      });
      res.json({ funnel: saved });
    } catch (err) {
      console.error('Failed to remove funnel document:', err);
      res.status(500).json({ error: 'Erro ao remover documento da biblioteca.' });
    }
  });

  app.post('/api/v1/funnels/:id/sync-pipeline-json', requireScope('metrics:write'), async (req, res) => {
    try {
      const title = typeof req.body?.title === 'string' ? req.body.title : undefined;
      const snapshot = req.body?.snapshot !== undefined ? req.body.snapshot : req.body;
      const result = await syncPipelineSnapshot(String(req.params.id), snapshot, title);
      res.json({
        funnel: result.funnel,
        matchedNodesCount: result.updatedCount,
        appliedChanges: result.appliedChanges,
        kpis: computeFunnelKPIs(result.funnel),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao sincronizar snapshot do pipeline.';
      const status = message.includes('não encontrado') ? 404 : 400;
      res.status(status).json({ error: message });
    }
  });

  // ============================================================================
  // Native Provider Webhooks (Hotmart, Kiwify, WhatsApp, Meta Leads)
  // ============================================================================
  app.get('/api/v1/webhooks/whatsapp/:funnelId', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = String(req.query['hub.verify_token'] ?? '');
    const challenge = String(req.query['hub.challenge'] ?? '');
    const expected = process.env.WHATSAPP_VERIFY_TOKEN;
    if (mode === 'subscribe' && (!expected || token === expected)) {
      res.status(200).send(challenge);
      return;
    }
    res.status(403).json({ error: 'Verify token inválido para webhook WhatsApp.' });
  });

  app.post('/api/v1/webhooks/:provider/:funnelId', async (req, res) => {
    try {
      const rawProvider = String(req.params.provider);
      const validProviders: WebhookProvider[] = ['hotmart', 'kiwify', 'stripe', 'whatsapp', 'meta_leads', 'generic'];
      const provider: WebhookProvider = validProviders.includes(rawProvider as WebhookProvider)
        ? (rawProvider as WebhookProvider)
        : 'generic';

      const payload = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
      const tokenOk = validateProviderToken(
        provider,
        {
          hotmartHottok: req.headers['x-hotmart-hottok'] as string | undefined,
          kiwifyToken: req.headers['x-kiwify-signature'] as string | undefined,
          stripeSignature: req.headers['stripe-signature'] as string | undefined,
          rawBody: (req as express.Request & { rawBody?: string }).rawBody,
        },
        payload,
      );
      if (!tokenOk) {
        res.status(401).json({ error: 'Token de assinatura do webhook inválido.' });
        return;
      }

      const result = await processProviderWebhook(
        provider,
        String(req.params.funnelId),
        payload,
      );
      broadcastRealtimeEvent({
        type: 'webhook:event',
        funnelId: String(req.params.funnelId),
        title: `Novo evento via webhook`,
        message: `${result.funnel?.name ?? 'Funil'} recebeu atualização externa.`,
      });
      res.status(201).json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Erro ao processar webhook.';
      res.status(400).json({ error: message });
    }
  });

  // ============================================================================
  // Torre de Controle: Draft/Publish, LGPD, Reconciliation, Alerts & Logs
  // ============================================================================
  app.post('/api/v1/funnels/:id/publish', requireScope('funnels:write'), async (req, res) => {
    try {
      const actor = typeof req.body?.actor === 'string' && req.body.actor.trim() ? req.body.actor.trim() : 'Operador Workspace';
      const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
      const saved = await publishFunnelDraft(String(req.params.id), actor, note);
      if (!saved) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      broadcastRealtimeEvent({
        type: 'funnel:published',
        funnelId: saved.id,
        title: `Funil publicado: ${saved.name}`,
        message: note || `Nova versão publicada por ${actor}.`,
      });
      res.json({ funnel: saved, kpis: computeFunnelKPIs(saved) });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao publicar funil.' });
    }
  });

  app.post('/api/v1/funnels/:id/discard-draft', requireScope('funnels:write'), async (req, res) => {
    try {
      const actor = typeof req.body?.actor === 'string' && req.body.actor.trim() ? req.body.actor.trim() : 'Operador Workspace';
      const saved = await discardFunnelDraft(String(req.params.id), actor);
      if (!saved) {
        res.status(404).json({ error: 'Nenhuma versão publicada anterior encontrada para restaurar.' });
        return;
      }
      res.json({ funnel: saved, kpis: computeFunnelKPIs(saved) });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao descartar rascunho.' });
    }
  });

  app.post('/api/v1/funnels/:id/leads/:leadId/opt-out', requireScope('funnels:write'), async (req, res) => {
    try {
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Pediu SAIR (opt-out LGPD)';
      const result = await optOutLeadInFunnel(String(req.params.id), String(req.params.leadId), reason);
      if (!result) {
        res.status(404).json({ error: 'Lead ou funil não encontrado.' });
        return;
      }
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao registrar opt-out.' });
    }
  });

  app.post('/api/v1/funnels/:id/leads/:leadId/anonymize', requireScope('funnels:write'), async (req, res) => {
    try {
      const result = await anonymizeLeadRecord(String(req.params.id), String(req.params.leadId));
      if (!result) {
        res.status(404).json({ error: 'Lead ou funil não encontrado.' });
        return;
      }
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao anonimizar lead.' });
    }
  });

  app.get('/api/v1/funnels/:id/leads/:leadId/export', requireScope('funnels:read'), async (req, res) => {
    try {
      const funnel = await getFunnel(String(req.params.id));
      const lead = funnel?.leads.find((l) => l.id === String(req.params.leadId));
      if (!funnel || !lead) {
        res.status(404).json({ error: 'Lead ou funil não encontrado.' });
        return;
      }
      res.json({
        exportedAt: new Date().toISOString(),
        regulation: 'LGPD (Lei 13.709/2018) - Portabilidade / Acesso do Titular',
        funnel: { id: funnel.id, name: funnel.name },
        subject: lead,
      });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao exportar dados do titular.' });
    }
  });

  app.post('/api/v1/funnels/:id/events/:eventId/reconcile', requireScope('metrics:write'), async (req, res) => {
    try {
      const utmSource = String(req.body?.utmSource ?? '').trim();
      const utmCampaign = typeof req.body?.utmCampaign === 'string' ? req.body.utmCampaign : undefined;
      if (!utmSource) {
        res.status(400).json({ error: 'Informe a origem (utmSource) para conciliar a compra.' });
        return;
      }
      const saved = await reconcileUnattributedEvent(
        String(req.params.id),
        String(req.params.eventId),
        utmSource,
        utmCampaign,
      );
      if (!saved) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      res.json({ funnel: saved });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao conciliar evento.' });
    }
  });

  app.post('/api/v1/funnels/:id/evaluate-alerts', requireScope('funnels:write'), async (req, res) => {
    try {
      const result = await evaluateFunnelAlerts(String(req.params.id));
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao avaliar alertas.' });
    }
  });

  // Modular domain routes (Control Tower, Brain, Packages/Ecosystem/Assets, Fractal)
  registerControlTowerRoutes(app, requireScope);
  registerBrainRoutes(app, requireScope);
  registerEcosystemPackageRoutes(app, requireScope, requireReadOnlyMediaAccess);
  registerFractalRoutes(app, requireScope);

  // Real-time Server-Sent Events stream for workspace updates & share alerts
  app.get('/api/v1/events/stream', requireReadOnlyMediaAccess(), (req, res) => {
    attachSseClient(req, res);
  });

  // Modular Production Routes (Auth/RBAC, Health/Logs, GitHub/Vercel, Page QA, Maestro, Backups)
  registerProductionRoutes(app, requireScope);
  registerEnterpriseRoutes(app, requireScope);
  registerShareRoutes(app, requireScope);
  registerAssetsIntegrityRoutes(app, requireScope);
  registerPresenceRoutes(app, requireScope);
  registerExecutionRoutes(app, requireScope);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Rota de API não encontrada.' });
  });

  // ============================================================================
  // Vite Middleware (Dev) or Static Production Bundle (Prod)
  // ============================================================================
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    startMaestroWorker();
    startScheduledAutoBackup();
    console.log(`VektorFunnel server running on http://0.0.0.0:${PORT} (${getStorageMode()})`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
