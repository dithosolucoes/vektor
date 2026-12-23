import crypto from 'node:crypto';
import type { Request, Response } from 'express';

export type RealtimeEventType =
  | 'connected'
  | 'funnel:updated'
  | 'funnel:published'
  | 'share:opened'
  | 'share:review'
  | 'webhook:event'
  | 'alert:critical'
  | 'presence:update';

export interface FunnelPresenceEntry {
  clientId: string;
  userName: string;
  updatedAt: number;
}

export interface RealtimeEventPayload {
  id: string;
  type: RealtimeEventType;
  ts: string;
  title?: string;
  message?: string;
  funnelId?: string;
  shareId?: string;
  nodeId?: string;
  meta?: Record<string, string | number | boolean>;
  editors?: FunnelPresenceEntry[];
}

interface SseClient {
  id: string;
  res: Response;
  connectedAt: number;
}

const PRESENCE_TTL_MS = 45_000;
const clients = new Map<string, SseClient>();
const presenceByFunnel = new Map<string, Map<string, FunnelPresenceEntry>>();
let heartbeatTimer: NodeJS.Timeout | null = null;

function pruneStalePresence(funnelId: string): FunnelPresenceEntry[] {
  const bucket = presenceByFunnel.get(funnelId);
  if (!bucket) return [];
  const cutoff = Date.now() - PRESENCE_TTL_MS;
  for (const [cid, entry] of bucket.entries()) {
    if (entry.updatedAt < cutoff) bucket.delete(cid);
  }
  if (bucket.size === 0) {
    presenceByFunnel.delete(funnelId);
    return [];
  }
  return Array.from(bucket.values());
}

export function setFunnelPresence(input: {
  funnelId: string;
  clientId: string;
  userName: string;
  active?: boolean;
}): FunnelPresenceEntry[] {
  const { funnelId, clientId, userName, active = true } = input;
  if (!funnelId || !clientId) return [];
  let bucket = presenceByFunnel.get(funnelId);
  if (!active) {
    bucket?.delete(clientId);
    const editors = pruneStalePresence(funnelId);
    broadcastRealtimeEvent({ type: 'presence:update', funnelId, editors });
    return editors;
  }
  if (!bucket) {
    bucket = new Map();
    presenceByFunnel.set(funnelId, bucket);
  }
  bucket.set(clientId, {
    clientId: clientId.slice(0, 64),
    userName: userName.trim().slice(0, 60) || 'Operador',
    updatedAt: Date.now(),
  });
  const editors = pruneStalePresence(funnelId);
  broadcastRealtimeEvent({ type: 'presence:update', funnelId, editors });
  return editors;
}

export function getFunnelPresence(funnelId: string): FunnelPresenceEntry[] {
  return pruneStalePresence(funnelId);
}

function ensureHeartbeat(): void {
  if (heartbeatTimer) return;
  heartbeatTimer = setInterval(() => {
    for (const [id, client] of clients.entries()) {
      try {
        client.res.write(': ping\n\n');
      } catch {
        clients.delete(id);
      }
    }
    for (const funnelId of Array.from(presenceByFunnel.keys())) {
      const before = presenceByFunnel.get(funnelId)?.size ?? 0;
      const editors = pruneStalePresence(funnelId);
      if (editors.length !== before) {
        broadcastRealtimeEvent({ type: 'presence:update', funnelId, editors });
      }
    }
    if (clients.size === 0 && presenceByFunnel.size === 0 && heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }, 25_000);
  heartbeatTimer.unref?.();
}

export function attachSseClient(req: Request, res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const clientId = `sse-${crypto.randomBytes(6).toString('hex')}`;
  clients.set(clientId, { id: clientId, res, connectedAt: Date.now() });
  ensureHeartbeat();

  const hello: RealtimeEventPayload = {
    id: `evt-${crypto.randomBytes(4).toString('hex')}`,
    type: 'connected',
    ts: new Date().toISOString(),
  };
  res.write(`event: message\ndata: ${JSON.stringify(hello)}\n\n`);

  const cleanup = () => {
    clients.delete(clientId);
  };
  req.on('close', cleanup);
  req.on('error', cleanup);
}

export function broadcastRealtimeEvent(
  event: Omit<RealtimeEventPayload, 'id' | 'ts'>,
): RealtimeEventPayload {
  const full: RealtimeEventPayload = {
    id: `evt-${crypto.randomBytes(5).toString('hex')}`,
    ts: new Date().toISOString(),
    ...event,
  };
  if (clients.size === 0) return full;

  const chunk = `event: message\ndata: ${JSON.stringify(full)}\n\n`;
  for (const [id, client] of clients.entries()) {
    try {
      client.res.write(chunk);
    } catch {
      clients.delete(id);
    }
  }
  return full;
}

export function getRealtimeClientCount(): number {
  return clients.size;
}
