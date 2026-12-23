import type { Express, RequestHandler } from 'express';
import { getFunnel } from './store.ts';
import { resolveUserFromRequest, userCanAccessFunnel } from './auth.ts';
import { getFunnelPresence, setFunnelPresence } from './realtimeHub.ts';

type RequireScopeFn = (scope?: string) => RequestHandler;

export function registerPresenceRoutes(app: Express, requireScope: RequireScopeFn): void {
  app.get('/api/v1/funnels/:id/presence', requireScope('funnels:read'), async (req, res) => {
    const funnelId = String(req.params.id);
    const user = resolveUserFromRequest(req);
    if (user) {
      const funnel = await getFunnel(funnelId);
      if (funnel && !userCanAccessFunnel(user, funnel)) {
        res.status(403).json({ error: 'Sem permissão para visualizar este funil.' });
        return;
      }
    }
    res.json({ editors: getFunnelPresence(funnelId) });
  });

  app.post('/api/v1/funnels/:id/presence', requireScope('funnels:read'), async (req, res) => {
    const funnelId = String(req.params.id);
    const user = resolveUserFromRequest(req);
    if (user) {
      const funnel = await getFunnel(funnelId);
      if (funnel && !userCanAccessFunnel(user, funnel)) {
        res.status(403).json({ error: 'Sem permissão neste funil.' });
        return;
      }
    }
    const clientId = typeof req.body?.clientId === 'string' ? req.body.clientId.trim() : '';
    if (!clientId) {
      res.status(400).json({ error: 'clientId obrigatório.' });
      return;
    }
    const rawName = typeof req.body?.userName === 'string' ? req.body.userName.trim() : '';
    const userName = user?.name || user?.email || rawName || 'Operador';
    const active = req.body?.active !== false;
    const editors = setFunnelPresence({ funnelId, clientId, userName, active });
    res.json({ editors });
  });
}
