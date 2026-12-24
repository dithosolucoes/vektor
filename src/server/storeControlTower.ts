import crypto from 'node:crypto';
import { computeFunnelKPIs } from '../shared/funnelMath.ts';
import type {
  AlertEventType,
  AuditLogEntry,
  Funnel,
  FunnelEdge,
  FunnelEventRecord,
  FunnelNode,
  FunnelZone,
  LeadRecord,
  LegalBasisType,
  OutboundWebhookRule,
  SuppressionEntry,
  WebhookDeliveryLog,
} from '../shared/types.ts';
import { appendVersionSnapshotToFunnel, getFunnel, saveFunnel } from './store.ts';
import { readFileStore, writeFileStore } from './storeRuntime.ts';
import type { StoreData } from './storeTypes.ts';

export function validateSafeWebhookUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL do webhook inválida.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Apenas URLs HTTP ou HTTPS são permitidas.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.startsWith('169.254.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    throw new Error('Por segurança, endereços locais ou redes privadas não são permitidos em webhooks de saída.');
  }
  return parsed.toString();
}

export function appendWebhookLogEntry(
  store: StoreData,
  entry: Omit<WebhookDeliveryLog, 'id' | 'createdAt' | 'lastAttemptAt'>,
): WebhookDeliveryLog {
  const now = new Date().toISOString();
  const log: WebhookDeliveryLog = {
    ...entry,
    id: `whl-${crypto.randomBytes(4).toString('hex')}`,
    createdAt: now,
    lastAttemptAt: now,
  };
  store.webhookLogs = [log, ...(store.webhookLogs ?? [])].slice(0, 200);
  writeFileStore(store);
  return log;
}

export function appendAuditLog(input: {
  funnelId?: string;
  actor: string;
  action: string;
  summary: string;
}): AuditLogEntry {
  const store = readFileStore();
  const entry: AuditLogEntry = {
    id: `aud-${crypto.randomBytes(4).toString('hex')}`,
    funnelId: input.funnelId,
    actor: input.actor.trim() || 'Operador Workspace',
    action: input.action,
    summary: input.summary,
    createdAt: new Date().toISOString(),
  };
  store.auditLogs = [entry, ...(store.auditLogs ?? [])].slice(0, 250);
  writeFileStore(store);
  return entry;
}

export function isContactSuppressed(params: {
  email?: string;
  phone?: string;
  brandId?: string;
}): boolean {
  const store = readFileStore();
  const list = store.suppressionList ?? [];
  if (list.length === 0) return false;
  const email = (params.email ?? '').trim().toLowerCase();
  const phoneDigits = (params.phone ?? '').replace(/\D/g, '');
  return list.some((entry) => {
    const scopeMatches = !entry.brandId || !params.brandId || entry.brandId === params.brandId;
    if (!scopeMatches) return false;
    const eMatch = email && entry.email && entry.email.toLowerCase() === email;
    const pMatch =
      phoneDigits.length >= 8 &&
      entry.phone &&
      entry.phone.replace(/\D/g, '').slice(-9) === phoneDigits.slice(-9);
    return Boolean(eMatch || pMatch);
  });
}

export async function listSuppressionEntries(): Promise<SuppressionEntry[]> {
  const store = readFileStore();
  return [...(store.suppressionList ?? [])];
}

export async function addSuppressionEntry(input: {
  brandId?: string;
  email?: string;
  phone?: string;
  reason?: string;
  legalBasis?: LegalBasisType;
  sourceFunnelId?: string;
}): Promise<SuppressionEntry> {
  const email = input.email?.trim().toLowerCase() || undefined;
  const phone = input.phone?.trim() || undefined;
  if (!email && !phone) {
    throw new Error('Informe ao menos e-mail ou telefone para registrar opt-out LGPD.');
  }
  const store = readFileStore();
  const list = store.suppressionList ?? [];
  const existing = list.find(
    (s) =>
      (s.brandId ?? '') === (input.brandId ?? '') &&
      ((email && s.email === email) || (phone && s.phone === phone)),
  );
  if (existing) return existing;

  const entry: SuppressionEntry = {
    id: `sup-${crypto.randomBytes(4).toString('hex')}`,
    brandId: input.brandId || undefined,
    email,
    phone,
    reason: input.reason?.trim() || 'Solicitação de descadastro (opt-out)',
    legalBasis: input.legalBasis ?? 'consentimento',
    sourceFunnelId: input.sourceFunnelId,
    createdAt: new Date().toISOString(),
  };
  store.suppressionList = [entry, ...list];

  // Propagate optedOut flag across matching leads in the same brand (or globally)
  const phoneDigits = phone?.replace(/\D/g, '') ?? '';
  store.funnels = store.funnels.map((f) => {
    if (entry.brandId && f.brandId && f.brandId !== entry.brandId) return f;
    let touched = false;
    const nextLeads = f.leads.map((l) => {
      const eMatch = email && l.email.toLowerCase() === email;
      const pMatch =
        phoneDigits.length >= 8 &&
        l.phone.replace(/\D/g, '').slice(-9) === phoneDigits.slice(-9);
      if (eMatch || pMatch) {
        touched = true;
        return { ...l, optedOut: true, optedOutAt: entry.createdAt };
      }
      return l;
    });
    return touched ? { ...f, leads: nextLeads } : f;
  });

  writeFileStore(store);
  appendAuditLog({
    funnelId: input.sourceFunnelId,
    actor: 'Governança LGPD',
    action: 'lgpd_opt_out',
    summary: `Bloqueio global adicionado (${email || phone})${entry.brandId ? ' na marca' : ' global'}.`,
  });
  return entry;
}

export async function removeSuppressionEntry(id: string): Promise<boolean> {
  const store = readFileStore();
  const prev = store.suppressionList ?? [];
  const next = prev.filter((s) => s.id !== id);
  if (next.length === prev.length) return false;
  store.suppressionList = next;
  writeFileStore(store);
  return true;
}

export async function optOutLeadInFunnel(
  funnelId: string,
  leadId: string,
  reason = 'Pediu SAIR na conversa',
): Promise<{ funnel: Funnel; suppression: SuppressionEntry } | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const lead = funnel.leads.find((l) => l.id === leadId);
  if (!lead) return null;

  const suppression = await addSuppressionEntry({
    brandId: funnel.brandId,
    email: lead.email || undefined,
    phone: lead.phone || undefined,
    reason,
    sourceFunnelId: funnelId,
  });

  const now = new Date().toISOString();
  const nextLeads = funnel.leads.map((l) =>
    l.id === leadId
      ? {
          ...l,
          optedOut: true,
          optedOutAt: now,
          touchpoints: [
            {
              id: `tp-${crypto.randomBytes(4).toString('hex')}`,
              type: 'opt_out' as const,
              label: reason,
              createdAt: now,
            },
            ...(l.touchpoints ?? []),
          ].slice(0, 30),
        }
      : l,
  );
  const saved = await saveFunnel({ ...funnel, leads: nextLeads });
  return { funnel: saved, suppression };
}

export async function anonymizeLeadRecord(
  funnelId: string,
  leadId: string,
  actor = 'Operador LGPD',
): Promise<{ funnel: Funnel; lead: LeadRecord } | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const lead = funnel.leads.find((l) => l.id === leadId);
  if (!lead) return null;

  const now = new Date().toISOString();
  const anonToken = leadId.slice(-4).toUpperCase();
  const anonymized: LeadRecord = {
    ...lead,
    name: `Titular Anonimizado #${anonToken}`,
    email: `anon-${anonToken.toLowerCase()}@redigido.lgpd`,
    phone: '',
    cookieId: undefined,
    identityAliases: [],
    lastMessage: '[Conteúdo removido conforme solicitação LGPD]',
    messages: [],
    optedOut: true,
    optedOutAt: lead.optedOutAt ?? now,
    anonymized: true,
    anonymizedAt: now,
    nextStep: 'Dados pessoais anonimizados (receita agregada preservada)',
    updatedAt: now,
  };

  const saved = await saveFunnel({
    ...funnel,
    leads: funnel.leads.map((l) => (l.id === leadId ? anonymized : l)),
  });
  appendAuditLog({
    funnelId,
    actor,
    action: 'lgpd_anonymize',
    summary: `Lead #${anonToken} anonimizado mantendo apenas métricas agregadas de receita.`,
  });
  return { funnel: saved, lead: anonymized };
}

export async function publishFunnelDraft(
  funnelId: string,
  actor = 'Operador Workspace',
  note?: string,
): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const now = new Date().toISOString();
  const nextNum = (funnel.publishedSnapshot?.versionNumber ?? 0) + 1;
  const label = `Publicado v${nextNum}`;
  const snapshot = {
    versionNumber: nextNum,
    label,
    nodes: JSON.parse(JSON.stringify(funnel.nodes)) as FunnelNode[],
    edges: JSON.parse(JSON.stringify(funnel.edges)) as FunnelEdge[],
    zones: funnel.zones ? (JSON.parse(JSON.stringify(funnel.zones)) as FunnelZone[]) : undefined,
    mode: funnel.mode,
    publishedAt: now,
    publishedBy: actor,
    note: note?.trim() || undefined,
  };

  const withVersion = appendVersionSnapshotToFunnel(funnel, {
    label,
    source: 'manual_save',
    summary: note?.trim() || `Publicação oficial em produção (${funnel.nodes.length} nós)`,
  });

  const saved = await saveFunnel({
    ...withVersion,
    status: 'ativo',
    publishedSnapshot: snapshot,
    hasUnpublishedChanges: false,
    publishedAt: now,
    publishedBy: actor,
  });

  appendAuditLog({
    funnelId,
    actor,
    action: 'funnel_publish',
    summary: `${label} colocado no ar${note?.trim() ? `: ${note.trim()}` : '.'}`,
  });

  void dispatchOutboundAlert('funnel_published', {
    funnelId,
    funnelName: saved.name,
    brandId: saved.brandId,
    summary: `Funil "${saved.name}" publicado como ${label} por ${actor}.`,
  });

  return saved;
}

export async function discardFunnelDraft(
  funnelId: string,
  actor = 'Operador Workspace',
): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel || !funnel.publishedSnapshot) return null;
  const snap = funnel.publishedSnapshot;
  const saved = await saveFunnel({
    ...funnel,
    nodes: JSON.parse(JSON.stringify(snap.nodes)),
    edges: JSON.parse(JSON.stringify(snap.edges)),
    zones: snap.zones ? JSON.parse(JSON.stringify(snap.zones)) : undefined,
    mode: snap.mode,
    hasUnpublishedChanges: false,
    updatedAt: new Date().toISOString(),
  });
  appendAuditLog({
    funnelId,
    actor,
    action: 'draft_discard',
    summary: `Rascunho descartado. Canvas restaurado para ${snap.label}.`,
  });
  return saved;
}

export async function reconcileUnattributedEvent(
  funnelId: string,
  eventId: string,
  utmSource: string,
  utmCampaign?: string,
): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const now = new Date().toISOString();
  const nextEvents = (funnel.recentEvents ?? []).map((ev) =>
    ev.id === eventId
      ? {
          ...ev,
          utmSource: utmSource.trim() || 'direto',
          utmCampaign: utmCampaign?.trim() || ev.utmCampaign,
          unattributed: false,
          reconciledAt: now,
        }
      : ev,
  );
  const saved = await saveFunnel({ ...funnel, recentEvents: nextEvents });
  appendAuditLog({
    funnelId,
    actor: 'Torre de Controle',
    action: 'event_reconcile',
    summary: `Evento ${eventId} atribuído manualmente para "${utmSource.trim()}".`,
  });
  return saved;
}

export async function listOutboundWebhookRules(): Promise<OutboundWebhookRule[]> {
  const store = readFileStore();
  return [...(store.outboundRules ?? [])];
}

export async function createOutboundWebhookRule(input: {
  name: string;
  url: string;
  brandId?: string;
  events: AlertEventType[];
  active?: boolean;
  secretHeader?: string;
}): Promise<OutboundWebhookRule> {
  const safeUrl = validateSafeWebhookUrl(input.url);
  const store = readFileStore();
  const rule: OutboundWebhookRule = {
    id: `owh-${crypto.randomBytes(4).toString('hex')}`,
    name: input.name.trim() || 'Webhook de Alerta',
    url: safeUrl,
    brandId: input.brandId || undefined,
    events: input.events.length > 0 ? input.events : ['roas_below_breakeven'],
    active: input.active ?? true,
    secretHeader: input.secretHeader?.trim() || undefined,
    lastTriggeredAt: null,
    createdAt: new Date().toISOString(),
  };
  store.outboundRules = [rule, ...(store.outboundRules ?? [])];
  writeFileStore(store);
  return rule;
}

export async function updateOutboundWebhookRule(
  id: string,
  patch: Partial<Omit<OutboundWebhookRule, 'id' | 'createdAt'>>,
): Promise<OutboundWebhookRule | null> {
  const store = readFileStore();
  const list = store.outboundRules ?? [];
  const idx = list.findIndex((r) => r.id === id);
  if (idx < 0) return null;
  const safeUrl = patch.url !== undefined ? validateSafeWebhookUrl(patch.url) : list[idx].url;
  const updated: OutboundWebhookRule = {
    ...list[idx],
    ...patch,
    url: safeUrl,
  };
  list[idx] = updated;
  store.outboundRules = list;
  writeFileStore(store);
  return updated;
}

export async function deleteOutboundWebhookRule(id: string): Promise<boolean> {
  const store = readFileStore();
  const prev = store.outboundRules ?? [];
  const next = prev.filter((r) => r.id !== id);
  if (next.length === prev.length) return false;
  store.outboundRules = next;
  writeFileStore(store);
  return true;
}

export async function dispatchOutboundAlert(
  eventType: AlertEventType,
  context: {
    funnelId?: string;
    funnelName?: string;
    brandId?: string;
    summary: string;
    metrics?: Record<string, number | string>;
    onlyRuleId?: string;
  },
): Promise<{ dispatched: number; logs: WebhookDeliveryLog[] }> {
  const store = readFileStore();
  const rules = (store.outboundRules ?? []).filter((r) => {
    if (context.onlyRuleId) return r.id === context.onlyRuleId;
    if (!r.active) return false;
    if (!r.events.includes(eventType)) return false;
    if (r.brandId && context.brandId && r.brandId !== context.brandId) return false;
    return true;
  });

  const logs: WebhookDeliveryLog[] = [];
  for (const rule of rules) {
    const payload = {
      source: 'vektorfunnel',
      eventType,
      funnelId: context.funnelId,
      funnelName: context.funnelName,
      summary: context.summary,
      metrics: context.metrics ?? {},
      timestamp: new Date().toISOString(),
    };

    try {
      const safeUrl = validateSafeWebhookUrl(rule.url);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (rule.secretHeader) headers['X-Vektor-Secret'] = rule.secretHeader;
      const resp = await fetch(safeUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(6000),
      });
      const log = appendWebhookLogEntry(store, {
        direction: 'outbound',
        provider: rule.name,
        funnelId: context.funnelId,
        ruleId: rule.id,
        targetUrl: safeUrl,
        eventKey: `${eventType}:${Date.now()}`,
        status: resp.ok ? 'success' : 'failed',
        httpStatus: resp.status,
        attempts: 1,
        payloadSummary: context.summary,
        errorMessage: resp.ok ? undefined : `Endpoint retornou HTTP ${resp.status}`,
        rawPayload: payload,
      });
      rule.lastTriggeredAt = log.lastAttemptAt;
      logs.push(log);
    } catch (err: unknown) {
      const log = appendWebhookLogEntry(store, {
        direction: 'outbound',
        provider: rule.name,
        funnelId: context.funnelId,
        ruleId: rule.id,
        targetUrl: rule.url,
        eventKey: `${eventType}:${Date.now()}`,
        status: 'failed',
        attempts: 1,
        payloadSummary: context.summary,
        errorMessage: err instanceof Error ? err.message : 'Falha de conexão com endpoint externo.',
        rawPayload: payload,
      });
      logs.push(log);
    }
  }

  writeFileStore(store);
  return { dispatched: logs.length, logs };
}

export async function retryWebhookLogEntry(logId: string): Promise<WebhookDeliveryLog | null> {
  const store = readFileStore();
  const list = store.webhookLogs ?? [];
  const idx = list.findIndex((l) => l.id === logId);
  if (idx < 0) return null;
  const target = list[idx];
  const now = new Date().toISOString();

  if (target.direction === 'outbound' && target.targetUrl) {
    try {
      const safeUrl = validateSafeWebhookUrl(target.targetUrl);
      const resp = await fetch(safeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(target.rawPayload ?? { retry: true, summary: target.payloadSummary }),
        signal: AbortSignal.timeout(6000),
      });
      const updated: WebhookDeliveryLog = {
        ...target,
        status: resp.ok ? 'success' : 'failed',
        httpStatus: resp.status,
        attempts: target.attempts + 1,
        errorMessage: resp.ok ? undefined : `HTTP ${resp.status} na tentativa #${target.attempts + 1}`,
        lastAttemptAt: now,
      };
      list[idx] = updated;
      store.webhookLogs = list;
      writeFileStore(store);
      return updated;
    } catch (err: unknown) {
      const updated: WebhookDeliveryLog = {
        ...target,
        status: 'failed',
        attempts: target.attempts + 1,
        errorMessage: err instanceof Error ? err.message : 'Erro de rede ao reenviar.',
        lastAttemptAt: now,
      };
      list[idx] = updated;
      store.webhookLogs = list;
      writeFileStore(store);
      return updated;
    }
  }

  const updated: WebhookDeliveryLog = {
    ...target,
    status: 'reconciled',
    attempts: target.attempts + 1,
    errorMessage: undefined,
    lastAttemptAt: now,
  };
  list[idx] = updated;
  store.webhookLogs = list;
  writeFileStore(store);
  return updated;
}

export async function recordInboundWebhookLog(input: {
  provider: string;
  funnelId: string;
  eventKey?: string;
  status: WebhookDeliveryLog['status'];
  payloadSummary: string;
  errorMessage?: string;
  rawPayload?: Record<string, unknown>;
}): Promise<WebhookDeliveryLog> {
  const store = readFileStore();
  return appendWebhookLogEntry(store, {
    direction: 'inbound',
    provider: input.provider,
    funnelId: input.funnelId,
    eventKey: input.eventKey,
    status: input.status,
    attempts: 1,
    payloadSummary: input.payloadSummary,
    errorMessage: input.errorMessage,
    rawPayload: input.rawPayload,
  });
}

export async function evaluateFunnelAlerts(funnelId: string): Promise<{
  triggeredAlerts: Array<{ eventType: AlertEventType; summary: string }>;
  dispatchedCount: number;
}> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return { triggeredAlerts: [], dispatchedCount: 0 };

  const kpis = computeFunnelKPIs(funnel);
  const triggered: Array<{ eventType: AlertEventType; summary: string }> = [];

  if (kpis.totalCost > 0 && kpis.roas < 1.0) {
    triggered.push({
      eventType: 'roas_below_breakeven',
      summary: `ROAS do funil "${funnel.name}" está em ${kpis.roas}x (abaixo do break-even 1.0x).`,
    });
  }
  if (kpis.expiringWindowsCount > 0) {
    triggered.push({
      eventType: 'window_24h_expiring',
      summary: `${kpis.expiringWindowsCount} lead(s) com janela de 24h do WhatsApp vencendo em "${funnel.name}".`,
    });
  }
  if (kpis.overdueFollowUpsCount > 0) {
    triggered.push({
      eventType: 'hot_lead_sla',
      summary: `${kpis.overdueFollowUpsCount} lead(s) quente(s) com SLA de follow-up atrasado em "${funnel.name}".`,
    });
  }
  const failNode = funnel.nodes.find((n) => n.type === 'delivery_failed');
  if (failNode && kpis.totalTraffic > 0) {
    const failRate = (failNode.metrics.visitors / kpis.totalTraffic) * 100;
    if (failRate > 8) {
      triggered.push({
        eventType: 'delivery_fail_high',
        summary: `Taxa de não-entrega em "${funnel.name}" atingiu ${failRate.toFixed(1)}% (acima do limite de 8%).`,
      });
    }
  }
  const unattr = (funnel.recentEvents ?? []).filter((e) => e.unattributed).length;
  if (unattr > 0) {
    triggered.push({
      eventType: 'unattributed_purchase',
      summary: `${unattr} compra(s) sem origem aguardando conciliação em "${funnel.name}".`,
    });
  }

  let dispatchedCount = 0;
  for (const al of triggered) {
    const res = await dispatchOutboundAlert(al.eventType, {
      funnelId: funnel.id,
      funnelName: funnel.name,
      brandId: funnel.brandId,
      summary: al.summary,
    });
    dispatchedCount += res.dispatched;
  }

  return { triggeredAlerts: triggered, dispatchedCount };
}

export async function getControlTowerSummary(): Promise<{
  suppressionList: SuppressionEntry[];
  outboundRules: OutboundWebhookRule[];
  webhookLogs: WebhookDeliveryLog[];
  auditLogs: AuditLogEntry[];
  unattributedEvents: Array<FunnelEventRecord & { funnelName: string }>;
  stats: {
    duplicatesBlocked: number;
    failedDeliveries: number;
    suppressedContacts: number;
    unattributedCount: number;
    stitchedLeadsCount: number;
  };
}> {
  const store = readFileStore();
  const webhookLogs = [...(store.webhookLogs ?? [])];
  const suppressionList = [...(store.suppressionList ?? [])];
  const outboundRules = [...(store.outboundRules ?? [])];
  const auditLogs = [...(store.auditLogs ?? [])];
  const unattributedEvents: Array<FunnelEventRecord & { funnelName: string }> = [];
  let stitchedLeadsCount = 0;

  for (const f of store.funnels) {
    for (const ev of f.recentEvents ?? []) {
      if (ev.unattributed) {
        unattributedEvents.push({ ...ev, funnelName: f.name });
      }
    }
    for (const l of f.leads ?? []) {
      if ((l.touchpoints?.length ?? 0) >= 2 || (l.identityAliases?.length ?? 0) >= 2) {
        stitchedLeadsCount += 1;
      }
    }
  }

  return {
    suppressionList,
    outboundRules,
    webhookLogs,
    auditLogs,
    unattributedEvents: unattributedEvents.slice(0, 50),
    stats: {
      duplicatesBlocked: webhookLogs.filter((l) => l.status === 'duplicate').length,
      failedDeliveries: webhookLogs.filter((l) => l.status === 'failed').length,
      suppressedContacts: suppressionList.length,
      unattributedCount: unattributedEvents.length,
      stitchedLeadsCount,
    },
  };
}

