import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Express, Request, RequestHandler } from 'express';
import { z } from 'zod';
import {
  resolveUserFromReadOnlyMediaRequest,
  resolveUserFromRequest,
  userCanAccessFunnel,
} from '../auth.ts';
import {
  applyEcosystemSyncPlan,
  buildEcosystemSyncPreview,
  exportEcosystemZip,
  listEcosystemSnapshots,
  restoreEcosystemSnapshot,
} from '../ecosystemSync.ts';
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
} from '../funnelPackage.ts';
import { getFunnel, saveFunnel } from '../store.ts';

export function registerEcosystemPackageRoutes(
  app: Express,
  requireScope: (requiredScope?: string) => RequestHandler,
  requireReadOnlyMediaAccess: () => RequestHandler,
): void {
  app.get('/api/funnels/package/boilerplate', requireScope('funnels:read'), async (_req, res) => {
    try {
      const zipBuffer = await buildBoilerplateZip();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="boilerplate-funil-vektor.zip"');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(zipBuffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao gerar boilerplate.' });
    }
  });

  const funnelMetaLocks = new Map<string, Promise<unknown>>();
  async function withFunnelMetaLock<T>(funnelId: string, fn: () => Promise<T>): Promise<T> {
    const prev = funnelMetaLocks.get(funnelId) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(fn);
    funnelMetaLocks.set(funnelId, next);
    try {
      return await next;
    } finally {
      if (funnelMetaLocks.get(funnelId) === next) {
        funnelMetaLocks.delete(funnelId);
      }
    }
  }

  function removeFileQuietly(filePath: string): void {
    try {
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
      // ignore cleanup error
    }
  }

  async function streamRequestToFile(
    req: Request,
    filePath: string,
    maxBytes: number,
    label: string,
  ): Promise<{ bytesWritten: number }> {
    const contentLenHeader = req.headers['content-length'];
    if (typeof contentLenHeader === 'string') {
      const declared = Number(contentLenHeader);
      if (Number.isFinite(declared) && declared > maxBytes) {
        req.resume();
        const err = new Error(
          `${label} excede o limite de ${Math.round(maxBytes / (1024 * 1024))} MB.`,
        ) as Error & { status?: number };
        err.status = 413;
        throw err;
      }
    }

    return new Promise((resolve, reject) => {
      const writeStream = fs.createWriteStream(filePath);
      let bytesWritten = 0;
      let settled = false;

      const fail = (err: Error & { status?: number }) => {
        if (settled) return;
        settled = true;
        writeStream.destroy();
        removeFileQuietly(filePath);
        reject(err);
      };

      const onAborted = () => {
        fail(Object.assign(new Error('Envio cancelado pelo cliente.'), { status: 499 }));
      };

      req.on('aborted', onAborted);
      req.on('error', (err) => fail(err as Error & { status?: number }));
      writeStream.on('error', (err) => fail(err as Error & { status?: number }));

      req.on('data', (chunk: Buffer) => {
        if (settled) return;
        bytesWritten += chunk.length;
        if (bytesWritten > maxBytes) {
          req.removeListener('aborted', onAborted);
          req.pause();
          const maxMb = Math.round(maxBytes / (1024 * 1024));
          fail(
            Object.assign(new Error(`${label} excede o limite de ${maxMb} MB.`), { status: 413 }),
          );
          return;
        }
        if (!writeStream.write(chunk)) {
          req.pause();
          writeStream.once('drain', () => {
            if (!settled) req.resume();
          });
        }
      });

      req.on('end', () => {
        if (settled) return;
        writeStream.end(() => {
          if (settled) return;
          settled = true;
          req.removeListener('aborted', onAborted);
          resolve({ bytesWritten });
        });
      });
    });
  }

  app.post('/api/funnels/package/init', requireScope('funnels:write'), async (req, res) => {
    try {
      const body = req.body as {
        funnelJson?: unknown;
        brainItems?: unknown;
        brainTasks?: unknown;
      };
      if (!body || !body.funnelJson || typeof body.funnelJson !== 'object' || Array.isArray(body.funnelJson)) {
        res.status(400).json({ error: 'funnelJson inválido ou ausente.' });
        return;
      }
      const result = await initializeFunnelFromPackageJson({
        funnelJson: body.funnelJson as Record<string, unknown>,
        brainItems: body.brainItems,
        brainTasks: body.brainTasks,
      });
      res.status(201).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao inicializar funil da pasta.',
      });
    }
  });

  app.post(
    '/api/funnels/package/import-zip',
    requireScope('funnels:write'),
    async (req, res) => {
      const tmpZipPath = path.resolve(
        os.tmpdir(),
        `vektor-pkg-${process.pid}-${crypto.randomUUID()}.zip`,
      );
      try {
        const { bytesWritten } = await streamRequestToFile(
          req,
          tmpZipPath,
          MAX_ZIP_UPLOAD_BYTES,
          'O arquivo .ZIP',
        );
        if (bytesWritten === 0) {
          res.status(400).json({ error: 'Nenhum arquivo recebido.' });
          return;
        }
        const buf = await fs.promises.readFile(tmpZipPath);
        const result = await importFunnelPackageZip(buf);
        res.status(201).json(result);
      } catch (err) {
        const status = (err as { status?: number })?.status;
        if (status === 413) {
          res.status(413).json({
            error: err instanceof Error ? err.message : 'Arquivo .ZIP acima do limite permitido.',
          });
          return;
        }
        res.status(400).json({
          error: err instanceof Error ? err.message : 'Erro ao importar pacote ZIP.',
        });
      } finally {
        removeFileQuietly(tmpZipPath);
      }
    },
  );

  app.get('/api/funnels/:id/package/export', requireScope('funnels:read'), async (req, res) => {
    try {
      const out = await exportFunnelPackageZip(String(req.params.id));
      if (!out) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${sanitizeDownloadFilename(out.filename)}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(out.buffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao exportar pacote.' });
    }
  });

  // ========================================================================
  // Macro-to-Micro Smart Ecosystem ZIP Sync (Preview -> Apply -> Undo)
  // ========================================================================
  app.get('/api/v1/ecosystem/export', requireScope('funnels:read'), async (_req, res) => {
    try {
      const out = await exportEcosystemZip();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${sanitizeDownloadFilename(out.filename)}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(out.buffer);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Erro ao exportar ecossistema.' });
    }
  });

  app.post('/api/v1/ecosystem/sync/preview', requireScope('funnels:write'), async (req, res) => {
    const tmpZipPath = path.resolve(
      os.tmpdir(),
      `vektor-ecosync-${process.pid}-${crypto.randomUUID()}.zip`,
    );
    try {
      const { bytesWritten } = await streamRequestToFile(
        req,
        tmpZipPath,
        MAX_ZIP_UPLOAD_BYTES,
        'O arquivo .ZIP do ecossistema',
      );
      if (bytesWritten === 0) {
        res.status(400).json({ error: 'Nenhum arquivo recebido.' });
        return;
      }
      const rawName = String(req.headers['x-file-name'] ?? 'ecossistema.zip');
      const sourceLabel = decodeURIComponent(rawName).slice(0, 120) || 'ecossistema.zip';
      const buf = await fs.promises.readFile(tmpZipPath);
      const plan = await buildEcosystemSyncPreview({ zipBuffer: buf, sourceLabel });
      res.json({ plan });
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 413) {
        res.status(413).json({
          error: err instanceof Error ? err.message : 'Arquivo .ZIP acima do limite permitido.',
        });
        return;
      }
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao analisar o ZIP do ecossistema.',
      });
    } finally {
      removeFileQuietly(tmpZipPath);
    }
  });

  const ecosystemResolutionSchema = z.object({
    planId: z.string().min(1).max(120),
    resolutions: z
      .record(
        z.string(),
        z.object({
          action: z.enum(['create', 'update', 'skip']),
          targetId: z.string().max(120).optional(),
        }),
      )
      .optional(),
  });

  app.post('/api/v1/ecosystem/sync/apply', requireScope('funnels:write'), async (req, res) => {
    try {
      const parsed = ecosystemResolutionSchema.parse(req.body);
      const result = await applyEcosystemSyncPlan(parsed);
      res.json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao aplicar sincronização do ecossistema.',
      });
    }
  });

  app.get('/api/v1/ecosystem/snapshots', requireScope('funnels:read'), (_req, res) => {
    res.json({ snapshots: listEcosystemSnapshots() });
  });

  app.post('/api/v1/ecosystem/snapshots/:id/restore', requireScope('funnels:write'), async (req, res) => {
    try {
      const ok = await restoreEcosystemSnapshot(String(req.params.id));
      if (!ok) {
        res.status(404).json({ error: 'Ponto de restauração não encontrado.' });
        return;
      }
      res.json({ restored: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao restaurar ponto de segurança.',
      });
    }
  });

  app.get('/api/funnels/:id/assets', requireScope('funnels:read'), async (req, res) => {
    const funnelId = String(req.params.id);
    const user = resolveUserFromRequest(req);
    if (user) {
      const funnel = await getFunnel(funnelId);
      if (funnel && !userCanAccessFunnel(user, funnel)) {
        res.status(403).json({ error: 'Sem permissão para acessar os arquivos deste funil.' });
        return;
      }
    }
    const nodeId = typeof req.query.nodeId === 'string' && req.query.nodeId.trim()
      ? req.query.nodeId.trim()
      : undefined;
    res.json({ assets: listFunnelAssets(funnelId, nodeId) });
  });

  const MAX_CHUNK_BYTES = 16 * 1024 * 1024; // 16 MB per chunk (safely under Cloud Run 32 MiB HTTP/1.1 cap)
  const CHUNK_SESSION_TTL_MS = 30 * 60 * 1000;

  interface ChunkUploadSession {
    uploadId: string;
    funnelId: string;
    target: ReturnType<typeof prepareFunnelAssetTarget>;
    safeRel?: string;
    folder?: string;
    mimeType?: string;
    nodeId?: string;
    autoMatch: boolean;
    requestedCover: boolean;
    isPreferredCover: boolean;
    totalSize?: number;
    bytesWritten: number;
    createdAt: number;
    updatedAt: number;
  }

  const chunkSessions = new Map<string, ChunkUploadSession>();

  const chunkCleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [id, session] of chunkSessions) {
      if (now - session.updatedAt > CHUNK_SESSION_TTL_MS) {
        chunkSessions.delete(id);
        removeFileQuietly(session.target.targetPath);
      }
    }
  }, 5 * 60 * 1000);
  chunkCleanupTimer.unref?.();

  async function appendStreamToFile(
    req: Request,
    filePath: string,
    maxChunkBytes: number,
    currentTotalBytes: number,
    maxTotalBytes: number,
  ): Promise<{ chunkBytes: number }> {
    const contentLenHeader = req.headers['content-length'];
    if (typeof contentLenHeader === 'string') {
      const declared = Number(contentLenHeader);
      if (Number.isFinite(declared) && declared > maxChunkBytes) {
        req.resume();
        throw Object.assign(
          new Error(`Bloco excede o limite de ${Math.round(maxChunkBytes / (1024 * 1024))} MB.`),
          { status: 413 },
        );
      }
      if (Number.isFinite(declared) && currentTotalBytes + declared > maxTotalBytes) {
        req.resume();
        throw Object.assign(
          new Error(`O arquivo excede o limite de ${Math.round(maxTotalBytes / (1024 * 1024))} MB.`),
          { status: 413 },
        );
      }
    }

    return new Promise((resolve, reject) => {
      const writeStream = fs.createWriteStream(filePath, { flags: 'a' });
      let chunkBytes = 0;
      let settled = false;

      const fail = (err: Error & { status?: number }) => {
        if (settled) return;
        settled = true;
        writeStream.destroy();
        reject(err);
      };

      const onAborted = () => {
        fail(Object.assign(new Error('Envio cancelado pelo cliente.'), { status: 499 }));
      };

      req.on('aborted', onAborted);
      req.on('error', (err) => fail(err as Error & { status?: number }));
      writeStream.on('error', (err) => fail(err as Error & { status?: number }));

      req.on('data', (chunk: Buffer) => {
        if (settled) return;
        chunkBytes += chunk.length;
        if (chunkBytes > maxChunkBytes) {
          req.removeListener('aborted', onAborted);
          req.pause();
          fail(
            Object.assign(
              new Error(`Bloco excede o limite de ${Math.round(maxChunkBytes / (1024 * 1024))} MB.`),
              { status: 413 },
            ),
          );
          return;
        }
        if (currentTotalBytes + chunkBytes > maxTotalBytes) {
          req.removeListener('aborted', onAborted);
          req.pause();
          fail(
            Object.assign(
              new Error(`O arquivo excede o limite de ${Math.round(maxTotalBytes / (1024 * 1024))} MB.`),
              { status: 413 },
            ),
          );
          return;
        }
        if (!writeStream.write(chunk)) {
          req.pause();
          writeStream.once('drain', () => {
            if (!settled) req.resume();
          });
        }
      });

      req.on('end', () => {
        if (settled) return;
        writeStream.end(() => {
          if (settled) return;
          settled = true;
          req.removeListener('aborted', onAborted);
          resolve({ chunkBytes });
        });
      });
    });
  }

  async function attachAssetToFunnelNode(params: {
    funnelId: string;
    nodeId?: string;
    autoMatch: boolean;
    safeRel?: string;
    asset: ReturnType<typeof finalizeFunnelAssetFile>;
    targetPath: string;
  }): Promise<void> {
    const { funnelId, nodeId, autoMatch, safeRel, asset, targetPath } = params;
    if (!nodeId) return;
    await withFunnelMetaLock(funnelId, async () => {
      const freshFunnel = await getFunnel(funnelId);
      const targetNode = freshFunnel?.nodes.find((n) => n.id === nodeId);
      if (!freshFunnel || !targetNode) return;
      let changed = false;
      const canCover = asset.inlineSafe && (asset.kind === 'image' || asset.kind === 'video');
      const hasExplicitCoverPath = Boolean(
        targetNode.media?.trim() ||
          targetNode.dossier?.creatives?.some((c) => Boolean(c.assetPath?.trim())),
      );
      if ((asset.isCover || (!targetNode.coverAssetId && autoMatch && !hasExplicitCoverPath)) && canCover) {
        if (targetNode.coverAssetId !== asset.id) {
          targetNode.coverAssetId = asset.id;
          changed = true;
        }
      }
      if (autoMatch && safeRel && asset.kind === 'text' && asset.sizeBytes <= 60 * 1024 && targetNode.dossier?.scripts) {
        const lowerRel = safeRel.toLowerCase();
        const needsHydration = targetNode.dossier.scripts.some((sc) => {
          const scPath = sc.filePath ? sanitizeRelativePackagePath(sc.filePath)?.toLowerCase() : '';
          return scPath === lowerRel && !sc.content.trim();
        });
        if (needsHydration) {
          const textContent = await fs.promises.readFile(targetPath, 'utf8');
          for (const sc of targetNode.dossier.scripts) {
            const scPath = sc.filePath ? sanitizeRelativePackagePath(sc.filePath)?.toLowerCase() : '';
            if (scPath === lowerRel && !sc.content.trim()) {
              sc.content = textContent;
              changed = true;
            }
          }
        }
      }
      if (changed) {
        await saveFunnel(freshFunnel);
      }
    });
  }

  app.post('/api/funnels/:id/assets/chunk-init', requireScope('funnels:write'), async (req, res) => {
    try {
      const funnelId = String(req.params.id);
      const funnel = await getFunnel(funnelId);
      if (!funnel) {
        res.status(404).json({ error: 'Funil não encontrado.' });
        return;
      }
      const body = (req.body || {}) as {
        filename?: unknown;
        relativePath?: unknown;
        folder?: unknown;
        mimeType?: unknown;
        nodeId?: unknown;
        autoMatch?: unknown;
        setAsCover?: unknown;
        totalSize?: unknown;
      };
      const rawFilename = typeof body.filename === 'string' && body.filename.trim() ? body.filename.trim() : 'arquivo';
      const totalSize = typeof body.totalSize === 'number' && Number.isFinite(body.totalSize) ? body.totalSize : undefined;
      if (totalSize !== undefined && totalSize > MAX_SINGLE_ASSET_BYTES) {
        res.status(413).json({
          error: `O arquivo excede o limite de ${Math.round(MAX_SINGLE_ASSET_BYTES / (1024 * 1024))} MB.`,
        });
        return;
      }
      const safeRel = typeof body.relativePath === 'string'
        ? sanitizeRelativePackagePath(body.relativePath) || undefined
        : undefined;
      const autoMatch = Boolean(body.autoMatch);
      let nodeId = typeof body.nodeId === 'string' && body.nodeId.trim() ? body.nodeId.trim() : undefined;
      let isPreferredCover = false;
      if (!nodeId && autoMatch && safeRel) {
        const matched = inferNodeIdForAssetPath(safeRel, funnel);
        nodeId = matched.nodeId;
        isPreferredCover = matched.isPreferredCover;
      }
      const target = prepareFunnelAssetTarget(funnelId, rawFilename);
      const uploadId = crypto.randomUUID();
      const now = Date.now();
      chunkSessions.set(uploadId, {
        uploadId,
        funnelId,
        target,
        safeRel,
        folder: typeof body.folder === 'string' && body.folder.trim() ? body.folder.trim() : undefined,
        mimeType: typeof body.mimeType === 'string' ? body.mimeType : undefined,
        nodeId,
        autoMatch,
        requestedCover: Boolean(body.setAsCover),
        isPreferredCover,
        totalSize,
        bytesWritten: 0,
        createdAt: now,
        updatedAt: now,
      });
      res.status(201).json({ uploadId, maxChunkBytes: MAX_CHUNK_BYTES });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao iniciar envio em partes.',
      });
    }
  });

  app.post('/api/funnels/:id/assets/chunk/:uploadId', requireScope('funnels:write'), async (req, res) => {
    const funnelId = String(req.params.id);
    const uploadId = String(req.params.uploadId);
    const session = chunkSessions.get(uploadId);
    if (!session || session.funnelId !== funnelId) {
      req.resume();
      res.status(404).json({ error: 'Sessão de envio expirada ou inválida.' });
      return;
    }
    const offsetRaw = Number(req.query.offset);
    if (!Number.isFinite(offsetRaw) || offsetRaw !== session.bytesWritten) {
      req.resume();
      res.status(409).json({
        error: 'Sequência de blocos inválida. Reinicie o envio do arquivo.',
        expectedOffset: session.bytesWritten,
      });
      return;
    }
    try {
      const { chunkBytes } = await appendStreamToFile(
        req,
        session.target.targetPath,
        MAX_CHUNK_BYTES,
        session.bytesWritten,
        MAX_SINGLE_ASSET_BYTES,
      );
      session.bytesWritten += chunkBytes;
      session.updatedAt = Date.now();
      res.json({ bytesWritten: session.bytesWritten });
    } catch (err) {
      chunkSessions.delete(uploadId);
      removeFileQuietly(session.target.targetPath);
      const status = (err as { status?: number })?.status;
      if (status === 413) {
        res.status(413).json({
          error: err instanceof Error ? err.message : 'Arquivo excede o limite permitido.',
        });
        return;
      }
      if (status === 499) return;
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao gravar parte do arquivo.',
      });
    }
  });

  app.post('/api/funnels/:id/assets/chunk/:uploadId/complete', requireScope('funnels:write'), async (req, res) => {
    const funnelId = String(req.params.id);
    const uploadId = String(req.params.uploadId);
    const session = chunkSessions.get(uploadId);
    if (!session || session.funnelId !== funnelId) {
      res.status(404).json({ error: 'Sessão de envio expirada ou inválida.' });
      return;
    }
    chunkSessions.delete(uploadId);
    try {
      if (session.bytesWritten === 0) {
        removeFileQuietly(session.target.targetPath);
        res.status(400).json({ error: 'Arquivo vazio.' });
        return;
      }
      const asset = finalizeFunnelAssetFile({
        funnelId,
        target: session.target,
        sizeBytes: session.bytesWritten,
        nodeId: session.nodeId,
        relativePath: session.safeRel,
        folder: session.folder,
        mimeType: session.mimeType,
        setAsCover: session.requestedCover || session.isPreferredCover,
      });
      await attachAssetToFunnelNode({
        funnelId,
        nodeId: session.nodeId,
        autoMatch: session.autoMatch,
        safeRel: session.safeRel,
        asset,
        targetPath: session.target.targetPath,
      });
      res.status(201).json({ asset, matchedNodeId: session.nodeId || null });
    } catch (err) {
      removeFileQuietly(session.target.targetPath);
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Erro ao finalizar envio do arquivo.',
      });
    }
  });

  app.post(
    '/api/funnels/:id/assets',
    requireScope('funnels:write'),
    async (req, res) => {
      let targetPathToClean: string | null = null;
      try {
        const funnelId = String(req.params.id);
        const funnel = await getFunnel(funnelId);
        if (!funnel) {
          req.resume();
          res.status(404).json({ error: 'Funil não encontrado.' });
          return;
        }

        const decodeHeaderVal = (raw: string | undefined): string | undefined => {
          if (!raw) return undefined;
          try {
            return decodeURIComponent(raw);
          } catch {
            return raw;
          }
        };

        const rawFilename =
          (typeof req.query.filename === 'string' ? req.query.filename : undefined) ||
          decodeHeaderVal(typeof req.headers['x-asset-filename'] === 'string' ? req.headers['x-asset-filename'] : undefined) ||
          'arquivo';
        const rawRelativePath =
          (typeof req.query.relativePath === 'string' ? req.query.relativePath : undefined) ||
          decodeHeaderVal(typeof req.headers['x-asset-relative-path'] === 'string' ? req.headers['x-asset-relative-path'] : undefined);
        const safeRel = rawRelativePath ? sanitizeRelativePackagePath(rawRelativePath) || undefined : undefined;
        const autoMatch = req.query.autoMatch === '1' || req.query.autoMatch === 'true';

        let nodeId = typeof req.query.nodeId === 'string' && req.query.nodeId.trim()
          ? req.query.nodeId.trim()
          : undefined;
        let isPreferredCover = false;
        if (!nodeId && autoMatch && safeRel) {
          const matched = inferNodeIdForAssetPath(safeRel, funnel);
          nodeId = matched.nodeId;
          isPreferredCover = matched.isPreferredCover;
        }

        const folder = typeof req.query.folder === 'string' && req.query.folder.trim()
          ? req.query.folder.trim()
          : undefined;
        const mimeType = typeof req.headers['x-asset-mime'] === 'string'
          ? req.headers['x-asset-mime']
          : typeof req.query.mime === 'string'
            ? req.query.mime
            : undefined;
        const requestedCover = req.query.setAsCover === '1' || req.query.setAsCover === 'true';

        const target = prepareFunnelAssetTarget(funnelId, rawFilename);
        targetPathToClean = target.targetPath;

        const { bytesWritten } = await streamRequestToFile(
          req,
          target.targetPath,
          MAX_SINGLE_ASSET_BYTES,
          'O arquivo',
        );

        if (bytesWritten === 0) {
          removeFileQuietly(target.targetPath);
          res.status(400).json({ error: 'Arquivo vazio.' });
          return;
        }

        const asset = finalizeFunnelAssetFile({
          funnelId,
          target,
          sizeBytes: bytesWritten,
          nodeId,
          relativePath: safeRel,
          folder,
          mimeType,
          setAsCover: requestedCover || isPreferredCover,
        });
        targetPathToClean = null; // finalized safely on disk

        await attachAssetToFunnelNode({
          funnelId,
          nodeId,
          autoMatch,
          safeRel,
          asset,
          targetPath: target.targetPath,
        });

        res.status(201).json({ asset, matchedNodeId: nodeId || null });
      } catch (err) {
        if (targetPathToClean) removeFileQuietly(targetPathToClean);
        const status = (err as { status?: number })?.status;
        if (status === 413) {
          res.status(413).json({
            error: err instanceof Error ? err.message : 'Arquivo excede o limite permitido.',
          });
          return;
        }
        if (status === 499) return;
        res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao enviar arquivo.' });
      }
    },
  );

  app.patch('/api/funnels/:id/assets/:assetId', requireScope('funnels:write'), async (req, res) => {
    const funnelId = String(req.params.id);
    const assetId = String(req.params.assetId);
    const updated = updateFunnelAssetMeta(funnelId, assetId, {
      nodeId: req.body?.nodeId === null ? null : typeof req.body?.nodeId === 'string' ? req.body.nodeId : undefined,
      label: typeof req.body?.label === 'string' ? req.body.label : undefined,
      notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      isCover: typeof req.body?.isCover === 'boolean' ? req.body.isCover : undefined,
    });
    if (!updated) {
      res.status(404).json({ error: 'Arquivo não encontrado.' });
      return;
    }
    if (req.body?.isCover === true && updated.nodeId) {
      const funnel = await getFunnel(funnelId);
      const target = funnel?.nodes.find((n) => n.id === updated.nodeId);
      if (funnel && target) {
        target.coverAssetId = updated.id;
        await saveFunnel(funnel);
      }
    } else if (req.body?.isCover === false) {
      const funnel = await getFunnel(funnelId);
      if (funnel) {
        let changed = false;
        for (const n of funnel.nodes) {
          if (n.coverAssetId === updated.id) {
            n.coverAssetId = undefined;
            changed = true;
          }
        }
        if (changed) await saveFunnel(funnel);
      }
    }
    res.json({ asset: updated });
  });

  app.delete('/api/funnels/:id/assets/:assetId', requireScope('funnels:write'), async (req, res) => {
    const funnelId = String(req.params.id);
    const assetId = String(req.params.assetId);
    const ok = deleteFunnelAsset(funnelId, assetId);
    if (!ok) {
      res.status(404).json({ error: 'Arquivo não encontrado.' });
      return;
    }
    const funnel = await getFunnel(funnelId);
    if (funnel) {
      let changed = false;
      for (const n of funnel.nodes) {
        if (n.coverAssetId === assetId) {
          n.coverAssetId = undefined;
          changed = true;
        }
      }
      if (changed) await saveFunnel(funnel);
    }
    res.json({ deleted: true });
  });

  app.get('/api/funnels/:id/assets/:assetId/file', requireReadOnlyMediaAccess(), async (req, res) => {
    const funnelId = String(req.params.id);
    const user = resolveUserFromReadOnlyMediaRequest(req);
    if (user) {
      const funnel = await getFunnel(funnelId);
      if (funnel && !userCanAccessFunnel(user, funnel)) {
        res.status(403).json({ error: 'Sem permissão para acessar arquivos deste funil.' });
        return;
      }
    }
    const found = getFunnelAssetWithPath(funnelId, String(req.params.assetId));
    if (!found) {
      res.status(404).json({ error: 'Arquivo não encontrado.' });
      return;
    }
    const forceDownload = req.query.download === '1' || req.query.download === 'true';
    const disposition = !forceDownload && found.record.inlineSafe ? 'inline' : 'attachment';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', found.record.inlineSafe ? found.record.mimeType : 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${sanitizeDownloadFilename(found.record.originalName)}"`,
    );
    res.sendFile(found.filePath);
  });

  app.get('/api/funnels/:id/assets/:assetId/text', requireReadOnlyMediaAccess(), async (req, res) => {
    const funnelId = String(req.params.id);
    const user = resolveUserFromReadOnlyMediaRequest(req);
    if (user) {
      const funnel = await getFunnel(funnelId);
      if (funnel && !userCanAccessFunnel(user, funnel)) {
        res.status(403).json({ error: 'Sem permissão para acessar arquivos deste funil.' });
        return;
      }
    }
    const preview = readFunnelAssetTextPreview(funnelId, String(req.params.assetId));
    if (!preview) {
      res.status(404).json({ error: 'Prévia de texto indisponível para este formato.' });
      return;
    }
    res.json(preview);
  });

}
