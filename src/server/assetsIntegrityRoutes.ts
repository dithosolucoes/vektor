import express, { type Express, type RequestHandler } from 'express';
import { getFunnel } from './store.ts';
import {
  auditFunnelAssetsIntegrity,
  purgeMissingFunnelAssetRecords,
  replaceFunnelAssetFile,
  MAX_SINGLE_ASSET_BYTES,
} from './funnelPackage.ts';
import { canUserMutateFunnels, resolveUserFromRequest, userCanAccessFunnel } from './auth.ts';
import { broadcastRealtimeEvent } from './realtimeHub.ts';

type RequireScopeFn = (scope?: string) => RequestHandler;

export function registerAssetsIntegrityRoutes(app: Express, requireScope: RequireScopeFn): void {
  app.get('/api/funnels/:id/assets/integrity', requireScope('funnels:read'), async (req, res) => {
    try {
      const funnelId = String(req.params.id);
      const user = resolveUserFromRequest(req);
      if (user) {
        const funnel = await getFunnel(funnelId);
        if (funnel && !userCanAccessFunnel(user, funnel)) {
          res.status(403).json({ error: 'Sem permissão para auditar os arquivos deste funil.' });
          return;
        }
      }
      res.json(auditFunnelAssetsIntegrity(funnelId));
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao verificar integridade das mídias.',
      });
    }
  });

  app.post('/api/funnels/:id/assets/purge-missing', requireScope('funnels:write'), async (req, res) => {
    try {
      const funnelId = String(req.params.id);
      const user = resolveUserFromRequest(req);
      if (user) {
        const funnel = await getFunnel(funnelId);
        if ((funnel && !userCanAccessFunnel(user, funnel)) || !canUserMutateFunnels(user)) {
          res.status(403).json({ error: 'Sem permissão para limpar registros ausentes deste funil.' });
          return;
        }
      }
      const result = purgeMissingFunnelAssetRecords(funnelId);
      broadcastRealtimeEvent({
        type: 'funnel:updated',
        funnelId,
        title: 'Registros de mídia ausentes removidos',
        message: `${result.removedCount} registro(s) órfão(s) limpo(s).`,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erro ao limpar registros de mídia ausentes.',
      });
    }
  });

  app.post(
    '/api/funnels/:id/assets/:assetId/replace',
    requireScope('funnels:write'),
    express.raw({ type: '*/*', limit: Math.min(MAX_SINGLE_ASSET_BYTES, 32 * 1024 * 1024) }),
    async (req, res) => {
      try {
        const funnelId = String(req.params.id);
        const assetId = String(req.params.assetId);
        const user = resolveUserFromRequest(req);
        if (user) {
          const funnel = await getFunnel(funnelId);
          if ((funnel && !userCanAccessFunnel(user, funnel)) || !canUserMutateFunnels(user)) {
            res.status(403).json({ error: 'Sem permissão para reenviar mídia neste funil.' });
            return;
          }
        }
        const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (buffer.byteLength === 0) {
          res.status(400).json({ error: 'Arquivo vazio.' });
          return;
        }
        const rawHeaderName = req.headers['x-asset-filename'];
        const rawName =
          typeof rawHeaderName === 'string' && rawHeaderName.trim()
            ? decodeURIComponent(rawHeaderName)
            : typeof req.query.filename === 'string'
              ? req.query.filename
              : 'arquivo';
        const mimeHeader =
          typeof req.headers['x-asset-mime'] === 'string' ? req.headers['x-asset-mime'] : undefined;

        const updated = replaceFunnelAssetFile({
          funnelId,
          assetId,
          originalName: rawName,
          mimeType: mimeHeader,
          buffer,
        });
        if (!updated) {
          res.status(404).json({ error: 'Registro de arquivo não encontrado neste funil.' });
          return;
        }
        broadcastRealtimeEvent({
          type: 'funnel:updated',
          funnelId,
          title: 'Mídia restaurada',
          message: `Arquivo “${updated.label || updated.originalName}” reenviado.`,
        });
        res.json({ asset: updated });
      } catch (err) {
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Erro ao reenviar arquivo.',
        });
      }
    },
  );
}
