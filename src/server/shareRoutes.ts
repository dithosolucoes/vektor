import fs from 'node:fs';
import type { Express, NextFunction, Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import { dispatchOperationalAlert } from './alertDispatcher.ts';
import {
  canUserMutateFunnels,
  resolveUserFromRequest,
  userCanAccessFunnel,
} from './auth.ts';
import { getFunnelAssetWithPath, listFunnelAssets } from './funnelPackage.ts';
import {
  addShareReview,
  appendShareAuditEvent,
  buildPublicShareSnapshot,
  createShareLink,
  deleteShareLink,
  getShareLinkById,
  listShareAuditEvents,
  listShareLinks,
  listShareReviews,
  resolveAuthorizedFunnels,
  resolveShareLinkByToken,
  rotateShareLinkToken,
  setShareReviewResolved,
  signShareUnlockToken,
  updateShareLink,
  verifyPasswordHash,
  verifyShareUnlockToken,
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
  allowComments: z.boolean().optional(),
  openInExecutiveSummary: z.boolean().optional(),
  password: z.string().max(120).optional(),
  expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
  brandName: z.string().trim().max(60).optional(),
  brandColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  brandLogoUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || /^https?:\/\//i.test(v), 'URL da logo deve começar com http:// ou https://')
    .optional(),
});

const updateShareSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  funnelIds: z.array(z.string().trim().min(1)).min(1).max(100).optional(),
  includeSubfunnels: z.boolean().optional(),
  showMetrics: z.boolean().optional(),
  showFinancials: z.boolean().optional(),
  showDossier: z.boolean().optional(),
  allowExport: z.boolean().optional(),
  allowComments: z.boolean().optional(),
  openInExecutiveSummary: z.boolean().optional(),
  password: z.string().max(120).nullable().optional(),
  active: z.boolean().optional(),
  expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
  brandName: z.string().trim().max(60).nullable().optional(),
  brandColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional(),
  brandLogoUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || /^https?:\/\//i.test(v), 'URL da logo deve começar com http:// ou https://')
    .nullable()
    .optional(),
});

const unlockSchema = z.object({
  password: z.string().min(1).max(120),
});

const createReviewSchema = z.object({
  funnelId: z.string().trim().min(1),
  nodeId: z.string().trim().min(1),
  kind: z.enum(['comment', 'approved', 'changes_requested']),
  authorName: z.string().trim().min(1).max(80),
  message: z.string().trim().max(1000).default(''),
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

function getUnlockHeader(req: Request): string | undefined {
  const val = req.headers['x-share-unlock'];
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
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

  app.get('/api/share-links/:id/reviews', requireScope('funnels:read'), async (req, res) => {
    try {
      const existing = getShareLinkById(String(req.params.id));
      if (!existing) {
        res.status(404).json({ error: 'Link não encontrado.' });
        return;
      }
      const user = resolveUserFromRequest(req);
      if (user) {
        const allFunnels = await listFunnels();
        const funnelMap = new Map(allFunnels.map((f) => [f.id, f]));
        const allowed = existing.funnelIds.every((fid) => {
          const f = funnelMap.get(fid);
          return f ? userCanAccessFunnel(user, f) : false;
        });
        if (!allowed) {
          res.status(403).json({ error: 'Sem permissão para ver feedbacks deste link.' });
          return;
        }
      }
      res.json({ reviews: listShareReviews(existing.id) });
    } catch {
      res.status(500).json({ error: 'Erro ao carregar comentários do link.' });
    }
  });

  app.patch(
    '/api/share-links/:id/reviews/:reviewId',
    requireScope('funnels:write'),
    async (req, res) => {
      try {
        const user = resolveUserFromRequest(req);
        if (user && !canUserMutateFunnels(user)) {
          res.status(403).json({ error: 'Sem permissão.' });
          return;
        }
        const resolved = Boolean(req.body?.resolved);
        const updated = setShareReviewResolved(
          String(req.params.id),
          String(req.params.reviewId),
          resolved,
        );
        if (!updated) {
          res.status(404).json({ error: 'Comentário não encontrado.' });
          return;
        }
        res.json({ review: updated });
      } catch {
        res.status(500).json({ error: 'Erro ao atualizar comentário.' });
      }
    },
  );

  app.get('/api/share-links/audit', requireScope('funnels:read'), async (req, res) => {
    try {
      const user = resolveUserFromRequest(req);
      const allLinks = listShareLinks();
      if (!user || user.role === 'owner') {
        res.json({ events: listShareAuditEvents() });
        return;
      }
      const allFunnels = await listFunnels();
      const funnelMap = new Map(allFunnels.map((f) => [f.id, f]));
      const allowedIds = new Set(
        allLinks
          .filter((link) =>
            link.funnelIds.every((fid) => {
              const f = funnelMap.get(fid);
              return f ? userCanAccessFunnel(user, f) : false;
            }),
          )
          .map((l) => l.id),
      );
      res.json({ events: listShareAuditEvents(allowedIds) });
    } catch {
      res.status(500).json({ error: 'Erro ao carregar auditoria de acessos.' });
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
  // ==========================================================================
  app.post('/api/public/share/:token/unlock', publicRateLimit(20), (req, res) => {
    setPublicIsolationHeaders(res);
    const token = String(req.params.token ?? '').trim();
    const resolved = resolveShareLinkByToken(token, { recordView: false });
    if (resolved.status === 'not_found') {
      res.status(404).json({ error: 'Link não encontrado.' });
      return;
    }
    if (resolved.status === 'revoked') {
      res.status(410).json({ error: 'Este link foi desativado.' });
      return;
    }
    if (resolved.status === 'expired') {
      res.status(410).json({ error: 'Este link expirou.' });
      return;
    }
    const parsed = unlockSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Digite a senha de acesso.' });
      return;
    }
    const ua = String(req.headers['user-agent'] || '').slice(0, 80);
    const sourceLabel = ua ? (ua.includes('Mobile') ? 'Celular' : 'Desktop') : 'Navegador';
    if (resolved.passwordHash && !verifyPasswordHash(parsed.data.password, resolved.passwordHash)) {
      appendShareAuditEvent({
        shareId: resolved.link.id,
        shareTitle: resolved.link.title,
        tokenPreview: resolved.link.tokenPreview,
        kind: 'share_unlock_fail',
        detail: 'Tentativa com senha incorreta',
        sourceLabel,
      });
      res.status(403).json({ error: 'Senha incorreta.' });
      return;
    }
    appendShareAuditEvent({
      shareId: resolved.link.id,
      shareTitle: resolved.link.title,
      tokenPreview: resolved.link.tokenPreview,
      kind: 'share_unlock_ok',
      detail: 'Acesso desbloqueado com senha',
      sourceLabel,
    });
    res.json({ unlockToken: signShareUnlockToken(resolved.link.id) });
  });

  app.get('/api/public/share/:token', publicRateLimit(90), async (req, res) => {
    setPublicIsolationHeaders(res);
    try {
      const token = String(req.params.token ?? '').trim();
      const resolved = resolveShareLinkByToken(token, { recordView: false });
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

      if (resolved.passwordHash) {
        const unlockToken = getUnlockHeader(req);
        if (!verifyShareUnlockToken(unlockToken, resolved.link.id)) {
          res.status(401).json({
            error: 'Este link é protegido por senha.',
            passwordRequired: true,
            title: resolved.link.title,
          });
          return;
        }
      }

      // Record view only after passing password check
      const counted = resolveShareLinkByToken(token, { recordView: true });
      if (counted.status === 'ok' && counted.isNewView) {
        const ua = String(req.headers['user-agent'] || '').slice(0, 80);
        appendShareAuditEvent({
          shareId: resolved.link.id,
          shareTitle: resolved.link.title,
          tokenPreview: resolved.link.tokenPreview,
          kind: 'share_open',
          detail: 'Visualização aberta',
          sourceLabel: ua ? (ua.includes('Mobile') ? 'Celular' : 'Desktop') : 'Navegador',
        });
        void dispatchOperationalAlert({
          severity: 'info',
          event: 'share_opened',
          title: 'Link compartilhado aberto',
          message: `“${resolved.link.title}” foi acessado.`,
          shareId: resolved.link.id,
          funnelId: resolved.link.funnelIds[0],
        });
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
        reviews: resolved.reviews,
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

  app.post('/api/public/share/:token/reviews', publicRateLimit(30), async (req, res) => {
    setPublicIsolationHeaders(res);
    try {
      const token = String(req.params.token ?? '').trim();
      const resolved = resolveShareLinkByToken(token, { recordView: false });
      if (resolved.status !== 'ok') {
        res.status(resolved.status === 'not_found' ? 404 : 410).json({ error: 'Link inválido ou expirado.' });
        return;
      }
      if (resolved.passwordHash && !verifyShareUnlockToken(getUnlockHeader(req), resolved.link.id)) {
        res.status(401).json({ error: 'Autenticação por senha necessária.' });
        return;
      }
      if (!resolved.link.allowComments) {
        res.status(403).json({ error: 'Comentários e aprovações estão desativados neste link.' });
        return;
      }
      const parsed = createReviewSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Preencha seu nome e a mensagem.' });
        return;
      }
      if (parsed.data.kind !== 'approved' && !parsed.data.message.trim()) {
        res.status(400).json({ error: 'Escreva um comentário ou o ajuste desejado.' });
        return;
      }

      const allFunnels = await listFunnels();
      const authorized = resolveAuthorizedFunnels(resolved.link, allFunnels);
      const targetFunnel = authorized.find((f) => f.id === parsed.data.funnelId);
      if (!targetFunnel) {
        res.status(403).json({ error: 'Funil fora do escopo deste link.' });
        return;
      }
      const targetNode = targetFunnel.nodes.find((n) => n.id === parsed.data.nodeId);
      if (!targetNode) {
        res.status(404).json({ error: 'Etapa não encontrada.' });
        return;
      }

      const entry = addShareReview(resolved.link.id, {
        funnelId: targetFunnel.id,
        nodeId: targetNode.id,
        nodeLabel: targetNode.label,
        kind: parsed.data.kind,
        authorName: parsed.data.authorName,
        message: parsed.data.message || (parsed.data.kind === 'approved' ? 'Etapa aprovada.' : ''),
      });

      if (!entry) {
        res.status(404).json({ error: 'Link não encontrado.' });
        return;
      }

      const kindLabel =
        entry.kind === 'approved'
          ? 'aprovou'
          : entry.kind === 'changes_requested'
            ? 'pediu ajuste em'
            : 'comentou em';
      appendShareAuditEvent({
        shareId: resolved.link.id,
        shareTitle: resolved.link.title,
        tokenPreview: resolved.link.tokenPreview,
        kind: 'share_review',
        detail: `${entry.authorName} ${kindLabel} “${targetNode.label}”`,
      });
      void dispatchOperationalAlert({
        severity: entry.kind === 'changes_requested' ? 'warning' : 'info',
        event: 'share_review',
        title: `Retorno em “${resolved.link.title}”`,
        message: `${entry.authorName} ${kindLabel} “${targetNode.label}”`,
        shareId: resolved.link.id,
        funnelId: targetFunnel.id,
        nodeId: targetNode.id,
      });

      const { shareId: _s, ...safeReview } = entry;
      res.status(201).json({ review: safeReview });
    } catch {
      res.status(500).json({ error: 'Erro ao salvar feedback.' });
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
        if (resolved.passwordHash) {
          const unlockParam =
            getUnlockHeader(req) ??
            (typeof req.query.u === 'string' ? req.query.u.trim() : undefined);
          if (!verifyShareUnlockToken(unlockParam, resolved.link.id)) {
            res.status(401).json({ error: 'Acesso protegido por senha.' });
            return;
          }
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
