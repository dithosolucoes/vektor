import type { NextFunction, Request, Response } from 'express';

export type LogLevel = 'info' | 'warn' | 'error';

export interface StructuredLogEntry {
  id: string;
  ts: string;
  level: LogLevel;
  scope: string;
  message: string;
  meta?: Record<string, unknown>;
}

const MAX_RECENT_LOGS = 200;
const recentLogs: StructuredLogEntry[] = [];
let seq = 0;

function redactValue(key: string, val: unknown): unknown {
  if (/token|secret|password|passcode|authorization|cookie|key|hottok/i.test(key)) {
    return '[redacted]';
  }
  if (typeof val === 'string' && val.length > 320) {
    return `${val.slice(0, 320)}…`;
  }
  return val;
}

function sanitizeMeta(meta?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!meta) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    out[k] = redactValue(k, v);
  }
  return out;
}

function record(level: LogLevel, scope: string, message: string, meta?: Record<string, unknown>): void {
  seq += 1;
  const entry: StructuredLogEntry = {
    id: `log-${Date.now()}-${seq}`,
    ts: new Date().toISOString(),
    level,
    scope,
    message,
    meta: sanitizeMeta(meta),
  };
  recentLogs.unshift(entry);
  if (recentLogs.length > MAX_RECENT_LOGS) {
    recentLogs.length = MAX_RECENT_LOGS;
  }

  const payload = JSON.stringify({
    level: entry.level,
    ts: entry.ts,
    scope: entry.scope,
    message: entry.message,
    ...(entry.meta ? { meta: entry.meta } : {}),
  });
  if (level === 'error') console.error(payload);
  else if (level === 'warn') console.warn(payload);
  else if (process.env.LOG_VERBOSE === 'true') console.log(payload);
}

export const logger = {
  info: (scope: string, message: string, meta?: Record<string, unknown>) =>
    record('info', scope, message, meta),
  warn: (scope: string, message: string, meta?: Record<string, unknown>) =>
    record('warn', scope, message, meta),
  error: (scope: string, message: string, meta?: Record<string, unknown>) =>
    record('error', scope, message, meta),
  getRecent: (limit = 80, level?: LogLevel): StructuredLogEntry[] => {
    const filtered = level ? recentLogs.filter((l) => l.level === level) : recentLogs;
    return filtered.slice(0, Math.min(Math.max(1, limit), MAX_RECENT_LOGS));
  },
  getStats: () => ({
    totalBuffered: recentLogs.length,
    errors: recentLogs.filter((l) => l.level === 'error').length,
    warnings: recentLogs.filter((l) => l.level === 'warn').length,
    uptimeSec: Math.round(process.uptime()),
  }),
};

export function requestTimingMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!req.path.startsWith('/api/')) {
    next();
    return;
  }
  const startedAt = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    if (res.statusCode >= 500) {
      logger.error('http', `${req.method} ${req.path} -> ${res.statusCode}`, { durationMs });
    } else if (res.statusCode >= 400 && res.statusCode !== 401 && res.statusCode !== 404) {
      logger.warn('http', `${req.method} ${req.path} -> ${res.statusCode}`, { durationMs });
    }
  });
  next();
}
