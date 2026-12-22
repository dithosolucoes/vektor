import fs from 'node:fs';
import type { Express, NextFunction, Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import {
  canUserMutateFunnels,
  resolveUserFromRequest,
  userCanAccessFunnel,
} from './auth.ts';
import { getFunnelAssetWithPath, listFunnelAssets } from './funnelPackage.ts';
import {
  buildPublicShareSnapshot,
  createShareLink,
  deleteShareLink,
  getShareLinkById,
  listShareLinks,
  resolveAuthorizedFunnels,
  resolveShareLinkByToken,
  rotateShareLinkToken,
  updateShareLink,
} from './shareLinksStore.ts';
import { listEnterpriseCatalog, listFunnels } from './store.ts';

type RequireScopeFn = (requiredScope?: string) => RequestHandler;

const createShareSchema = z.object({
  title: z.string().trim().min(1).max(160),
  funnelIds: z.array(z.string().trim().min(1)).min(1).max(100),
  includeSubfunnels: z.boolean().optional(),
  showMetrics: z.boolean().optional(),
  showFinancials: z.boolean().optional(),
  showDossier: z.boolean().optional(),
  allowExport: z.boolean().optional(),
  expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
});

const updateShareSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  funnelIds: z.array(z.string().trim().min(1)).min(1).max(100).optional(),
  includeSubfunnels: z.boolean().optional(),
  showMetrics: z.boolean().optional(),
  showFinancials: z.boolean().optional(),
  showDossier: z.boolean().optional(),
  allowExport: z.boolean().optional(),
  active: z.boolean().optional(),
  expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
});

const publicRateMap = new Map<string, { count: number; resetAt: number }>();

function publicRateLimit(maxPerMinute: number) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const ip =
      String(req.headers['x-forwarded-for'] ?? '')
        .split(',')[0]
        .trim() ||
      req.socket.remoteAddress ||
      'unknown';
    const now = Date.now();
    const entry = publicRateMap.get(ip);
    if (!entry || entry.resetAt <= now) {
      publicRateMap.set(ip, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    entry.count += 1;
    if (entry.count > maxPerMinute) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde um minuto e tente novamente.' });
      return;
    }
    next();
  };
}

function setPublicIsolationHeaders(res: Response): void {
  res.setHeader('Cache-Control', 'no-store, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
}

const SAFE_INLINE_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif']);
const SAFE_INLINE_VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov']);

export function registerShareRoutes(app: Express, requireScope: RequireScopeFn): void {
  // ==========================================================================
  // Protected Workspace Management Routes (/api/share-links)
  // ==========================================================================
  app.get('/api/share-links', requireScope('funnels:read'), async (req, res) => {
    try {
      const user = resolveUserFromRequest(req);
      const allFunnels = await listFunnels();
      const funnelMap = new Map(allFunnels.map((f) => [f.id, f]));
      const links = listShareLinks().filter((link) => {
        if (!user) return true;
        return link.funnelIds.every((fid) => {
          const f = funnelMap.get(fid);
          return f ? userCanAccessFunnel(user, f) : false;
        });
      });
      res.json({ links });
    } catch (err) {
      console.error('Failed to list share links:', err);
      res.status(500).json({ error: 'Erro ao listar links compartilhados.' });
    }
  });

  app.post('/api/share-links', requireScope('funnels:write'), async (req, res) => {
    try {
      const user = resolveUserFromRequest(req);
      if (user && !canUserMutateFunnels(user)) {
        res.status(403).json({ error: 'Sem permissão para criar links compartilhados.' });
        return;
      }
      const parsed = createShareSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Dados inválidos para criar link compartilhado.' });
        return;
      }
      const allFunnels = await listFunnels();
      const funnelMap = new Map(allFunnels.map((f) => [f.id, f]));
      for (const fid of parsed.data.funnelIds) {
        const f = funnelMap.get(fid);
        if (!f) {
          res.status(404).json({ error: 'Um dos funis selecionados não foi encontrado.' });
          return;
        }
        if (user && !userCanAccessFunnel(user, f)) {
          res.status(403).json({ error: 'Sem permissão para compartilhar um dos funis selecionados.' });
          return;
        }
      }
      const created = createShareLink(parsed.data, user?.name || user?.email || undefined);
      res.status(201).json({
        link: created.link,
        token: created.token,
        sharePath: `/?share=${encodeURIComponent(created.token)}`,
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao criar link.' });
    }
  });

  app.patch('/api/share-links/:id', requireScope('funnels:write'), async (req, res) => {
    try {
      const user = resolveUserFromRequest(req);
      if (user && !canUserMutateFunnels(user)) {
        res.status(403).json({ error: 'Sem permissão para alterar links compartilhados.' });
        return;
      }
      const existing = getShareLinkById(String(req.params.id));
      if (!existing) {
        res.status(404).json({ error: 'Link compartilhado não encontrado.' });
        return;
      }
      const parsed = updateShareSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Dados inválidos para atualizar link compartilhado.' });
        return;
      }
      const allFunnels = await listFunnels();
      const funnelMap = new Map(allFunnels.map((f) => [f.id, f]));
      const idsToCheck = Array.from(new Set([...existing.funnelIds, ...(parsed.data.funnelIds ?? [])]));
      if (user) {
        for (const fid of idsToCheck) {
          const f = funnelMap.get(fid);
          if (f && !userCanAccessFunnel(user, f)) {
            res.status(403).json({ error: 'Sem permissão para alterar este link.' });
            return;
          }
        }
      }
      const updated = updateShareLink(existing.id, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Link compartilhado não encontrado.' });
        return;
      }
      res.json({ link: updated });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao atualizar link.' });
    }
  });

  app.post('/api/share-links/:id/rotate', requireScope('funnels:write'), async (req, res) => {
    try {
      const user = resolveUserFromRequest(req);
      if (user && !canUserMutateFunnels(user)) {
        res.status(403).json({ error: 'Sem permissão para renovar este link.' });
        return;
      }
      const existing = getShareLinkById(String(req.params.id));
      if (!existing) {
        res.status(404).json({ error: 'Link compartilhado não encontrado.' });
        return;
      }
      if (user) {
        const allFunnels = await listFunnels();
        const funnelMap = new Map(allFunnels.map((f) => [f.id, f]));
        for (const fid of existing.funnelIds) {
          const f = funnelMap.get(fid);
          if (f && !userCanAccessFunnel(user, f)) {
            res.status(403).json({ error: 'Sem permissão para renovar este link.' });
            return;
          }
        }
      }
      const rotated = rotateShareLinkToken(existing.id);
      if (!rotated) {
        res.status(404).json({ error: 'Link compartilhado não encontrado.' });
        return;
      }
      res.json({
        link: rotated.link,
        token: rotated.token,
        sharePath: `/?share=${encodeURIComponent(rotated.token)}`,
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao gerar novo token.' });
    }
  });

  app.delete('/api/share-links/:id', requireScope('funnels:write'), async (req, res) => {
    try {
      const user = resolveUserFromRequest(req);
      if (user && !canUserMutateFunnels(user)) {
        res.status(403).json({ error: 'Sem permissão para excluir links compartilhados.' });
        return;
      }
      const existing = getShareLinkById(String(req.params.id));
      if (!existing) {
        res.status(404).json({ error: 'Link compartilhado não encontrado.' });
        return;
      }
      if (user) {
        const allFunnels = await listFunnels();
        const funnelMap = new Map(allFunnels.map((f) => [f.id, f]));
        for (const fid of existing.funnelIds) {
          const f = funnelMap.get(fid);
          if (f && !userCanAccessFunnel(user, f)) {
            res.status(403).json({ error: 'Sem permissão para excluir este link.' });
            return;
          }
        }
      }
      const ok = deleteShareLink(existing.id);
      if (!ok) {
        res.status(404).json({ error: 'Link compartilhado não encontrado.' });
        return;
      }
      res.json({ deleted: true });
    } catch (err: unknown) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao excluir link.' });
    }
  });

  // ==========================================================================
  // Public Isolated Read-Only Endpoints (/api/public/share/:token)
  // Zero workspace auth needed; strictly scoped to token's authorized funnels.
  // ==========================================================================
  app.get('/api/public/share/:token', publicRateLimit(90), async (req, res) => {
    setPublicIsolationHeaders(res);
    try {
      const token = String(req.params.token ?? '').trim();
      const resolved = resolveShareLinkByToken(token, { recordView: true });
      if (resolved.status === 'not_found') {
        res.status(404).json({ error: 'Este link de compartilhamento não existe ou foi removido.' });
        return;
      }
      if (resolved.status === 'revoked') {
        res.status(410).json({ error: 'Este link foi desativado pelo proprietário.' });
        return;
      }
      if (resolved.status === 'expired') {
        res.status(410).json({ error: 'Este link expirou. Solicite um novo link.' });
        return;
      }

      const [allFunnels, catalog] = await Promise.all([
        listFunnels(),
        listEnterpriseCatalog(),
      ]);
      const brandNameById = new Map(catalog.brands.map((b) => [b.id, b.name]));

      const snapshot = buildPublicShareSnapshot({
        link: resolved.link,
        allFunnels,
        brandNameById,
        products: catalog.products,
        listAssets: (funnelId) => listFunnelAssets(funnelId),
      });

      if (snapshot.funnels.length === 0) {
        res.status(404).json({ error: 'Os fluxos deste link não estão mais disponíveis.' });
        return;
      }

      res.json(snapshot);
    } catch (err) {
      console.error('Failed to resolve public share:', err);
      res.status(500).json({ error: 'Erro ao carregar visualização compartilhada.' });
    }
  });

  app.get(
    '/api/public/share/:token/assets/:funnelId/:assetId/file',
    publicRateLimit(180),
    async (req, res) => {
      setPublicIsolationHeaders(res);
      try {
        const token = String(req.params.token ?? '').trim();
        const funnelId = String(req.params.funnelId ?? '').trim();
        const assetId = String(req.params.assetId ?? '').trim();

        const resolved = resolveShareLinkByToken(token, { recordView: false });
        if (resolved.status !== 'ok') {
          res.status(resolved.status === 'not_found' ? 404 : 410).json({ error: 'Link inválido ou expirado.' });
          return;
        }

        const allFunnels = await listFunnels();
        const authorized = resolveAuthorizedFunnels(resolved.link, allFunnels);
        const isAllowed = authorized.some((f) => f.id === funnelId);
        if (!isAllowed) {
          res.status(403).json({ error: 'Recurso fora do escopo deste link.' });
          return;
        }

        const found = getFunnelAssetWithPath(funnelId, assetId);
        if (!found) {
          res.status(404).json({ error: 'Mídia não encontrada.' });
          return;
        }

        const ext = found.record.ext.toLowerCase();
        const isSafeImage = found.record.inlineSafe && SAFE_INLINE_IMAGE_EXTS.has(ext);
        const isSafeVideo = found.record.inlineSafe && SAFE_INLINE_VIDEO_EXTS.has(ext);
        if (!isSafeImage && !isSafeVideo) {
          res.status(403).json({ error: 'Tipo de arquivo não disponível neste link público.' });
          return;
        }

        res.setHeader('Content-Type', found.record.mimeType || 'application/octet-stream');
        res.setHeader('Content-Disposition', 'inline');
        const stream = fs.createReadStream(found.filePath);
        stream.on('error', () => {
          if (!res.headersSent) res.status(404).end();
        });
        stream.pipe(res);
      } catch {
        res.status(500).json({ error: 'Erro ao servir mídia compartilhada.' });
      }
    },
  );
}
