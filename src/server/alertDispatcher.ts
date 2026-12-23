import { broadcastRealtimeEvent } from './realtimeHub.ts';

function isBlockedPrivateHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local')) return true;
  if (h === '::1' || h === '0:0:0:0:0:0:0:1') return true;
  if (h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) return true;
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

function getSafeAlertWebhookUrl(): string | null {
  const raw = process.env.ALERT_WEBHOOK_URL?.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (isBlockedPrivateHost(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isAlertWebhookConfigured(): boolean {
  return Boolean(getSafeAlertWebhookUrl());
}

export function formatAlertWebhookBody(input: {
  webhookUrl: string;
  severity: 'info' | 'warning' | 'critical';
  event: 'share_opened' | 'share_review' | 'critical_alert';
  title: string;
  message: string;
  funnelId?: string;
  shareId?: string;
  nodeId?: string;
  format?: string;
}): Record<string, unknown> {
  const mode = (input.format || process.env.ALERT_WEBHOOK_FORMAT || 'auto').trim().toLowerCase();
  const host = (() => {
    try {
      return new URL(input.webhookUrl).hostname.toLowerCase();
    } catch {
      return '';
    }
  })();
  const text = `[${input.severity.toUpperCase()}] ${input.title}: ${input.message}`;
  const isSlack = mode === 'slack' || (mode === 'auto' && host.includes('slack.com'));
  const isDiscord = mode === 'discord' || (mode === 'auto' && host.includes('discord.com'));

  if (isSlack) {
    return { text };
  }
  if (isDiscord) {
    return { content: text };
  }
  return {
    text,
    content: text,
    source: 'vektorfunnel',
    severity: input.severity,
    event: input.event,
    title: input.title,
    message: input.message,
    funnelId: input.funnelId,
    shareId: input.shareId,
    nodeId: input.nodeId,
    timestamp: new Date().toISOString(),
  };
}

export function getAlertWebhookStatus(): {
  configured: boolean;
  provider: 'slack' | 'discord' | 'generic' | 'none';
  label: string;
} {
  const url = getSafeAlertWebhookUrl();
  if (!url) {
    return {
      configured: false,
      provider: 'none',
      label: 'Alertas externos desativados (defina ALERT_WEBHOOK_URL para Slack/Discord/WhatsApp)',
    };
  }
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    host = '';
  }
  const provider = host.includes('slack.com')
    ? 'slack'
    : host.includes('discord.com')
      ? 'discord'
      : 'generic';
  return {
    configured: true,
    provider,
    label: `Alerta externo ativo (${provider})`,
  };
}

export async function dispatchOperationalAlert(input: {
  severity: 'info' | 'warning' | 'critical';
  event: 'share_opened' | 'share_review' | 'critical_alert';
  title: string;
  message: string;
  funnelId?: string;
  shareId?: string;
  nodeId?: string;
}): Promise<{ delivered: boolean; webhookSent: boolean }> {
  broadcastRealtimeEvent({
    type:
      input.event === 'share_opened'
        ? 'share:opened'
        : input.event === 'share_review'
          ? 'share:review'
          : 'alert:critical',
    title: input.title,
    message: input.message,
    funnelId: input.funnelId,
    shareId: input.shareId,
    nodeId: input.nodeId,
    meta: { severity: input.severity },
  });

  const webhookUrl = getSafeAlertWebhookUrl();
  if (!webhookUrl) {
    return { delivered: true, webhookSent: false };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5_000);
    const body = formatAlertWebhookBody({ webhookUrl, ...input });
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify(body),
    });
    clearTimeout(timer);
    return { delivered: true, webhookSent: res.ok };
  } catch {
    return { delivered: true, webhookSent: false };
  }
}
