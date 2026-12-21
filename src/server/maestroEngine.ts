import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getFunnel, isContactSuppressed, listFunnels, saveFunnel, sendLeadMessage, validateSafeWebhookUrl } from './store.ts';
import type { Funnel, FunnelNode } from '../shared/types.ts';
import { logger } from './logger.ts';

export type MaestroJobActionType =
  | 'whatsapp_message'
  | 'webhook_post'
  | 'advance_lead'
  | 'sla_alert';

export type MaestroJobStatus =
  | 'scheduled'
  | 'awaiting_approval'
  | 'running'
  | 'succeeded'
  | 'awaiting_api'
  | 'failed'
  | 'canceled';

export interface MaestroBusinessHoursRule {
  startHour: string;
  endHour: string;
  weekdaysOnly: boolean;
  timezone?: string;
}

export interface MaestroFrequencyCapRule {
  maxPerDay: number;
  maxPerWeek: number;
}

export interface MaestroApprovalMeta {
  gateNodeId: string;
  gateLabel: string;
  owner?: string;
  requestedAt: string;
  decidedAt?: string;
  decidedBy?: string;
  decision?: 'approved' | 'rejected';
  reason?: string;
}

export interface MaestroJob {
  id: string;
  funnelId: string;
  leadId?: string;
  nodeId?: string;
  recipeId?: string;
  label: string;
  actionType: MaestroJobActionType;
  runAt: string;
  condition?: 'always' | 'not_paid' | 'no_reply' | 'sla_overdue';
  payload: {
    message?: string;
    templateName?: string;
    webhookUrl?: string;
    targetNodeId?: string;
    phone?: string;
    leadName?: string;
    businessHours?: MaestroBusinessHoursRule;
    frequencyCap?: MaestroFrequencyCapRule;
  };
  approval?: MaestroApprovalMeta;
  status: MaestroJobStatus;
  attempts: number;
  maxAttempts: number;
  lastError?: string;
  resultSummary?: string;
  createdAt: string;
  executedAt?: string;
}

export interface MaestroProof {
  id: string;
  jobId: string;
  label: string;
  status:
    | 'succeeded'
    | 'awaiting_api'
    | 'failed'
    | 'skipped_condition'
    | 'deferred_hours'
    | 'skipped_frequency_cap'
    | 'blocked_lgpd'
    | 'awaiting_approval'
    | 'approval_granted'
    | 'approval_rejected';
  summary: string;
  createdAt: string;
}

interface MaestroStoreFile {
  enabled: boolean;
  lastTickAt?: string;
  jobs: MaestroJob[];
  proofs: MaestroProof[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const MAESTRO_FILE = path.join(DATA_DIR, 'vektor-maestro.json');

let workerTimer: NodeJS.Timeout | null = null;
let tickInProgress = false;

function readStore(): MaestroStoreFile {
  try {
    if (fs.existsSync(MAESTRO_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(MAESTRO_FILE, 'utf8')) as Partial<MaestroStoreFile>;
      return {
        enabled: parsed.enabled !== false,
        lastTickAt: parsed.lastTickAt,
        jobs: Array.isArray(parsed.jobs) ? parsed.jobs : [],
        proofs: Array.isArray(parsed.proofs) ? parsed.proofs : [],
      };
    }
  } catch {
    // ignore corrupt file
  }
  return { enabled: true, jobs: [], proofs: [] };
}

function writeStore(data: MaestroStoreFile): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${MAESTRO_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, MAESTRO_FILE);
}

function pushProof(store: MaestroStoreFile, proof: Omit<MaestroProof, 'id' | 'createdAt'>) {
  store.proofs.unshift({
    id: `mprf-${crypto.randomBytes(4).toString('hex')}`,
    createdAt: new Date().toISOString(),
    ...proof,
  });
  if (store.proofs.length > 200) store.proofs.length = 200;
}

function parseHourMinute(raw: string, fallbackH: number, fallbackM: number): [number, number] {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(raw ?? '').trim());
  if (!m) return [fallbackH, fallbackM];
  const h = Math.min(23, Math.max(0, Number(m[1])));
  const min = Math.min(59, Math.max(0, Number(m[2])));
  return [h, min];
}

const DEFAULT_BUSINESS_TIMEZONE = 'America/Sao_Paulo';

function resolveValidTimeZone(raw?: string): string {
  const candidate = String(raw || '').trim() || DEFAULT_BUSINESS_TIMEZONE;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate }).format(new Date());
    return candidate;
  } catch {
    return DEFAULT_BUSINESS_TIMEZONE;
  }
}

function getZonedDateParts(date: Date, timeZone: string): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number; // 0=Sun..6=Sat
} {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    weekday: 'short',
  });
  const parts = fmt.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const wkMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const rawHour = Number(map.hour ?? 0);
  return {
    year: Number(map.year ?? 2026),
    month: Number(map.month ?? 1),
    day: Number(map.day ?? 1),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: Number(map.minute ?? 0),
    weekday: wkMap[map.weekday ?? 'Sun'] ?? 0,
  };
}

/**
 * Computes the exact UTC Date corresponding to a local wall-clock time (Y-M-D H:m) inside `timeZone`.
 */
function zonedWallClockToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): Date {
  const approxUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  const parts = getZonedDateParts(new Date(approxUtc), timeZone);
  const representedUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0, 0);
  const offsetMs = representedUtc - approxUtc;
  let result = approxUtc - offsetMs;
  // Second pass handles DST boundaries cleanly
  const verify = getZonedDateParts(new Date(result), timeZone);
  const verifyUtc = Date.UTC(verify.year, verify.month - 1, verify.day, verify.hour, verify.minute, 0, 0);
  const targetUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  if (verifyUtc !== targetUtc) {
    result += targetUtc - verifyUtc;
  }
  return new Date(result);
}

export function computeNextBusinessWindowDate(
  baseDate: Date,
  rule: MaestroBusinessHoursRule,
): { date: Date; deferred: boolean; timezone: string } {
  const timezone = resolveValidTimeZone(rule.timezone);
  const [sh, sm] = parseHourMinute(rule.startHour, 9, 0);
  const [eh, em] = parseHourMinute(rule.endHour, 18, 0);
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em > startMin ? eh * 60 + em : startMin + 60;

  let parts = getZonedDateParts(baseDate, timezone);
  let { year, month, day } = parts;

  for (let i = 0; i < 10; i++) {
    const checkDate = i === 0 ? baseDate : zonedWallClockToUtc(year, month, day, sh, sm, timezone);
    parts = getZonedDateParts(checkDate, timezone);
    const isWeekday = parts.weekday >= 1 && parts.weekday <= 5;
    if (rule.weekdaysOnly && !isWeekday) {
      const nextCal = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
      year = nextCal.getUTCFullYear();
      month = nextCal.getUTCMonth() + 1;
      day = nextCal.getUTCDate();
      continue;
    }
    const curMin = parts.hour * 60 + parts.minute;
    if (curMin < startMin) {
      const target = zonedWallClockToUtc(parts.year, parts.month, parts.day, sh, sm, timezone);
      return { date: target, deferred: target.getTime() > baseDate.getTime(), timezone };
    }
    if (curMin >= endMin) {
      const nextCal = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + 1));
      year = nextCal.getUTCFullYear();
      month = nextCal.getUTCMonth() + 1;
      day = nextCal.getUTCDate();
      continue;
    }
    return {
      date: checkDate,
      deferred: i > 0 || checkDate.getTime() > baseDate.getTime(),
      timezone,
    };
  }
  return { date: baseDate, deferred: false, timezone };
}

function countRecentOutboundForTarget(
  store: MaestroStoreFile,
  funnel: Funnel | null,
  leadId: string | undefined,
  phone: string | undefined,
  nowMs: number,
  excludeJobId?: string,
): { dayCount: number; weekCount: number } {
  const normPhone = (phone || '').replace(/\D/g, '');
  const dayMs = 24 * 60 * 60 * 1000;
  const weekMs = 7 * dayMs;
  let dayCount = 0;
  let weekCount = 0;

  for (const j of store.jobs) {
    if (excludeJobId && j.id === excludeJobId) continue;
    if (j.actionType !== 'whatsapp_message' && j.actionType !== 'webhook_post') continue;
    if (j.status !== 'succeeded' && j.status !== 'awaiting_api') continue;
    const refTime = j.executedAt ? new Date(j.executedAt).getTime() : 0;
    if (!refTime || nowMs - refTime > weekMs) continue;
    const jPhone = (j.payload.phone || '').replace(/\D/g, '');
    const sameLead = (leadId && j.leadId === leadId) || (normPhone && jPhone && normPhone === jPhone);
    if (!sameLead) continue;
    weekCount += 1;
    if (nowMs - refTime <= dayMs) dayCount += 1;
  }

  if (funnel && leadId) {
    const lead = funnel.leads?.find((l) => l.id === leadId);
    for (const msg of lead?.messages ?? []) {
      if (msg.direction !== 'outbound') continue;
      const t = new Date(msg.createdAt).getTime();
      if (!t || nowMs - t > weekMs) continue;
      weekCount += 1;
      if (nowMs - t <= dayMs) dayCount += 1;
    }
  }
  return { dayCount, weekCount };
}

export function getMaestroState() {
  const s = readStore();
  return {
    enabled: s.enabled,
    lastTickAt: s.lastTickAt,
    stats: {
      scheduled: s.jobs.filter((j) => j.status === 'scheduled').length,
      awaitingApproval: s.jobs.filter((j) => j.status === 'awaiting_approval').length,
      succeeded: s.jobs.filter((j) => j.status === 'succeeded').length,
      awaitingApi: s.jobs.filter((j) => j.status === 'awaiting_api').length,
      failed: s.jobs.filter((j) => j.status === 'failed').length,
    },
    pendingApprovals: s.jobs.filter((j) => j.status === 'awaiting_approval').slice(0, 40),
    jobs: s.jobs.slice(0, 80),
    proofs: s.proofs.slice(0, 60),
  };
}

export function setMaestroEnabled(enabled: boolean): boolean {
  const s = readStore();
  s.enabled = enabled;
  writeStore(s);
  return s.enabled;
}

export function scheduleMaestroJob(input: {
  funnelId: string;
  leadId?: string;
  nodeId?: string;
  recipeId?: string;
  label: string;
  actionType: MaestroJobActionType;
  delayMinutes?: number;
  runAt?: string;
  condition?: MaestroJob['condition'];
  payload?: MaestroJob['payload'];
  initialStatus?: 'scheduled' | 'awaiting_approval';
  approval?: MaestroApprovalMeta;
}): MaestroJob {
  const s = readStore();
  const delayMs = Math.max(0, Number(input.delayMinutes ?? 0)) * 60 * 1000;
  let runAtDate = input.runAt ? new Date(input.runAt) : new Date(Date.now() + delayMs);
  let deferredNote: string | undefined;
  if (input.payload?.businessHours) {
    const res = computeNextBusinessWindowDate(runAtDate, input.payload.businessHours);
    if (res.deferred) {
      runAtDate = res.date;
      deferredNote = `Adiado para janela comercial (${input.payload.businessHours.startHour}–${input.payload.businessHours.endHour}).`;
    }
  }
  const job: MaestroJob = {
    id: `mjob-${crypto.randomBytes(4).toString('hex')}`,
    funnelId: input.funnelId,
    leadId: input.leadId,
    nodeId: input.nodeId,
    recipeId: input.recipeId,
    label: input.label.trim() || 'Ação programada',
    actionType: input.actionType,
    runAt: runAtDate.toISOString(),
    condition: input.condition ?? 'always',
    payload: input.payload ?? {},
    approval: input.approval,
    status: input.initialStatus ?? 'scheduled',
    attempts: 0,
    maxAttempts: 3,
    resultSummary:
      input.initialStatus === 'awaiting_approval'
        ? `Aguardando aprovação humana (${input.approval?.owner || 'Responsável'}).`
        : deferredNote,
    createdAt: new Date().toISOString(),
  };
  s.jobs.unshift(job);
  if (job.status === 'awaiting_approval') {
    pushProof(s, {
      jobId: job.id,
      label: job.label,
      status: 'awaiting_approval',
      summary: job.resultSummary || 'Pausado aguardando aprovação humana.',
    });
  } else if (deferredNote) {
    pushProof(s, {
      jobId: job.id,
      label: job.label,
      status: 'deferred_hours',
      summary: deferredNote,
    });
  }
  if (s.jobs.length > 500) s.jobs.length = 500;
  writeStore(s);
  return job;
}

export function approveMaestroJob(jobId: string, approverName = 'Operador'): MaestroJob | null {
  const s = readStore();
  const job = s.jobs.find((j) => j.id === jobId);
  if (!job || job.status !== 'awaiting_approval') return null;
  const nowIso = new Date().toISOString();
  job.status = 'scheduled';
  if (new Date(job.runAt).getTime() < Date.now()) {
    job.runAt = nowIso;
  }
  job.approval = {
    ...(job.approval ?? {
      gateNodeId: job.nodeId ?? '',
      gateLabel: 'Aprovação Humana',
      requestedAt: job.createdAt,
    }),
    decidedAt: nowIso,
    decidedBy: approverName,
    decision: 'approved',
  };
  job.resultSummary = `Aprovado por ${approverName} — liberado para execução.`;
  pushProof(s, {
    jobId: job.id,
    label: job.label,
    status: 'approval_granted',
    summary: job.resultSummary,
  });
  writeStore(s);
  return job;
}

export function rejectMaestroJob(jobId: string, approverName = 'Operador', reason?: string): MaestroJob | null {
  const s = readStore();
  const job = s.jobs.find((j) => j.id === jobId);
  if (!job || job.status !== 'awaiting_approval') return null;
  const nowIso = new Date().toISOString();
  job.status = 'canceled';
  job.executedAt = nowIso;
  job.approval = {
    ...(job.approval ?? {
      gateNodeId: job.nodeId ?? '',
      gateLabel: 'Aprovação Humana',
      requestedAt: job.createdAt,
    }),
    decidedAt: nowIso,
    decidedBy: approverName,
    decision: 'rejected',
    reason: reason?.trim() || undefined,
  };
  job.resultSummary = `Recusado por ${approverName}${reason?.trim() ? `: ${reason.trim()}` : '.'}`;
  pushProof(s, {
    jobId: job.id,
    label: job.label,
    status: 'approval_rejected',
    summary: job.resultSummary,
  });
  writeStore(s);
  return job;
}

/**
 * 1-click production recipe: schedules the classic 3-step Pix recovery cadence (15m / 2h / 24h)
 * conditioned on the lead still not having paid.
 */
export function enqueuePixRecoveryRecipe(input: {
  funnelId: string;
  leadId?: string;
  leadName?: string;
  phone?: string;
  webhookUrl?: string;
}): MaestroJob[] {
  const who = input.leadName ? ` (${input.leadName})` : '';
  const steps = [
    {
      delayMinutes: 15,
      label: `Pix toque 1 — 15m${who}`,
      message: `Oi ${input.leadName || 'tudo bem'}! Vi que seu código Pix ficou pendente. Quer que eu reenvie aqui para facilitar?`,
    },
    {
      delayMinutes: 120,
      label: `Pix toque 2 — 2h${who}`,
      message: `${input.leadName || 'Olá'}, sua condição ainda está reservada por hoje. Ficou alguma dúvida sobre o pagamento?`,
    },
    {
      delayMinutes: 1440,
      label: `Pix toque 3 — 24h${who}`,
      message: `Último aviso rápido: seu pedido está prestes a expirar. Se ainda quiser garantir sua vaga, me responde aqui!`,
    },
  ];
  return steps.map((st) =>
    scheduleMaestroJob({
      funnelId: input.funnelId,
      leadId: input.leadId,
      recipeId: 'pix_recovery_3',
      label: st.label,
      actionType: input.webhookUrl ? 'webhook_post' : 'whatsapp_message',
      delayMinutes: st.delayMinutes,
      condition: 'not_paid',
      payload: {
        message: st.message,
        phone: input.phone,
        leadName: input.leadName,
        webhookUrl: input.webhookUrl,
      },
    }),
  );
}

export function cancelMaestroJob(jobId: string): boolean {
  const s = readStore();
  const idx = s.jobs.findIndex((j) => j.id === jobId);
  if (idx < 0) return false;
  s.jobs[idx].status = 'canceled';
  writeStore(s);
  return true;
}

export async function runMaestroTick(options?: { forceJobId?: string }): Promise<{
  processed: number;
  succeeded: number;
  awaitingApi: number;
  failed: number;
}> {
  if (tickInProgress) {
    return { processed: 0, succeeded: 0, awaitingApi: 0, failed: 0 };
  }
  tickInProgress = true;
  let processed = 0;
  let succeeded = 0;
  let awaitingApi = 0;
  let failed = 0;

  try {
    const s = readStore();
    if (!s.enabled && !options?.forceJobId) {
      return { processed: 0, succeeded: 0, awaitingApi: 0, failed: 0 };
    }
    const nowMs = Date.now();
    s.lastTickAt = new Date().toISOString();

    for (const job of s.jobs) {
      if (options?.forceJobId && job.id !== options.forceJobId) continue;
      if (job.status !== 'scheduled') continue;
      if (!options?.forceJobId && new Date(job.runAt).getTime() > nowMs) continue;

      processed += 1;
      job.attempts += 1;
      job.status = 'running';

      try {
        const funnel = await getFunnel(job.funnelId);
        const lead = funnel?.leads?.find((l) => l.id === job.leadId);

        // Enforce real LGPD opt-out / suppression before any outbound message or webhook
        if (job.actionType === 'whatsapp_message' || job.actionType === 'webhook_post') {
          const targetEmail = lead?.email;
          const targetPhone = job.payload.phone || lead?.phone;
          const suppressed =
            Boolean(lead?.optedOut) ||
            isContactSuppressed({
              email: targetEmail,
              phone: targetPhone,
              brandId: funnel?.brandId,
            });
          if (suppressed) {
            job.status = 'canceled';
            job.executedAt = new Date().toISOString();
            job.resultSummary = 'Bloqueado por LGPD (contato na lista de supressão / opt-out).';
            pushProof(s, {
              jobId: job.id,
              label: job.label,
              status: 'blocked_lgpd',
              summary: job.resultSummary,
            });
            continue;
          }
        }

        // Evaluate real business-hours gate before firing
        if (!options?.forceJobId && job.payload.businessHours) {
          const check = computeNextBusinessWindowDate(new Date(nowMs), job.payload.businessHours);
          if (check.deferred) {
            job.status = 'scheduled';
            job.runAt = check.date.toISOString();
            job.attempts = Math.max(0, job.attempts - 1);
            job.resultSummary = `Fora da janela comercial (${job.payload.businessHours.startHour}–${job.payload.businessHours.endHour} · ${check.timezone}); reagendado para ${check.date.toLocaleString('pt-BR', { timeZone: check.timezone })}.`;
            pushProof(s, {
              jobId: job.id,
              label: job.label,
              status: 'deferred_hours',
              summary: job.resultSummary,
            });
            continue;
          }
        }

        // Evaluate real frequency-cap gate before firing outbound action
        if (job.payload.frequencyCap && (job.actionType === 'whatsapp_message' || job.actionType === 'webhook_post')) {
          const counts = countRecentOutboundForTarget(
            s,
            funnel,
            job.leadId,
            job.payload.phone || lead?.phone,
            nowMs,
            job.id,
          );
          if (
            counts.dayCount >= job.payload.frequencyCap.maxPerDay ||
            counts.weekCount >= job.payload.frequencyCap.maxPerWeek
          ) {
            job.status = 'canceled';
            job.executedAt = new Date().toISOString();
            job.resultSummary = `Bloqueado por limite de frequência (${counts.dayCount}/${job.payload.frequencyCap.maxPerDay} hoje · ${counts.weekCount}/${job.payload.frequencyCap.maxPerWeek} 7d).`;
            pushProof(s, {
              jobId: job.id,
              label: job.label,
              status: 'skipped_frequency_cap',
              summary: job.resultSummary,
            });
            continue;
          }
        }

        // Evaluate condition safely before firing
        if (lead && job.condition === 'not_paid' && lead.stageStatus === 'ganho') {
          job.status = 'succeeded';
          job.executedAt = new Date().toISOString();
          job.resultSummary = 'Condição encerrada: lead já pagou.';
          pushProof(s, {
            jobId: job.id,
            label: job.label,
            status: 'skipped_condition',
            summary: job.resultSummary,
          });
          succeeded += 1;
          continue;
        }
        if (lead && job.condition === 'no_reply' && lead.stageStatus === 'em_conversa') {
          job.status = 'succeeded';
          job.executedAt = new Date().toISOString();
          job.resultSummary = 'Condição encerrada: lead já respondeu.';
          pushProof(s, {
            jobId: job.id,
            label: job.label,
            status: 'skipped_condition',
            summary: job.resultSummary,
          });
          succeeded += 1;
          continue;
        }

        if (job.actionType === 'whatsapp_message') {
          const phone = (job.payload.phone || lead?.phone || '').replace(/\D/g, '');
          const message = job.payload.message || 'Mensagem automática VektorFunnel.';
          let deliveryProvider: 'whatsapp_cloud_api' | 'evolution_api' | 'local_queue' = 'local_queue';

          if (lead) {
            const sent = await sendLeadMessage(job.funnelId, lead.id, {
              text: message,
              channel: 'whatsapp',
              templateName: job.payload.templateName,
              sender: 'maestro',
            });
            deliveryProvider = sent.deliveryProvider;
          } else {
            const waToken = process.env.WHATSAPP_CLOUD_TOKEN?.trim();
            const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
            const evoUrl = process.env.EVOLUTION_API_URL?.trim();
            const evoKey = process.env.EVOLUTION_API_KEY?.trim();
            const evoInstance = process.env.EVOLUTION_INSTANCE?.trim();

            if (phone && waToken && waPhoneId) {
              const resp = await fetch(
                `https://graph.facebook.com/v20.0/${encodeURIComponent(waPhoneId)}/messages`,
                {
                  method: 'POST',
                  headers: {
                    Authorization: `Bearer ${waToken}`,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({
                    messaging_product: 'whatsapp',
                    to: phone,
                    type: 'text',
                    text: { body: message },
                  }),
                  signal: AbortSignal.timeout(10000),
                },
              );
              if (!resp.ok) throw new Error(`WhatsApp Cloud API retornou HTTP ${resp.status}`);
              deliveryProvider = 'whatsapp_cloud_api';
            } else if (phone && evoUrl && evoKey && evoInstance) {
              const base = evoUrl.replace(/\/$/, '');
              const resp = await fetch(`${base}/message/sendText/${encodeURIComponent(evoInstance)}`, {
                method: 'POST',
                headers: { apikey: evoKey, 'Content-Type': 'application/json' },
                body: JSON.stringify({ number: phone, text: message }),
                signal: AbortSignal.timeout(10000),
              });
              if (!resp.ok) throw new Error(`Evolution API retornou HTTP ${resp.status}`);
              deliveryProvider = 'evolution_api';
            }
          }

          job.executedAt = new Date().toISOString();
          if (deliveryProvider === 'local_queue') {
            job.status = 'awaiting_api';
            job.resultSummary = 'Enfileirada localmente (aguardando chaves WhatsApp Cloud / Evolution).';
            pushProof(s, { jobId: job.id, label: job.label, status: 'awaiting_api', summary: job.resultSummary });
            awaitingApi += 1;
          } else {
            job.status = 'succeeded';
            job.resultSummary = `Enviada via ${deliveryProvider}.`;
            pushProof(s, { jobId: job.id, label: job.label, status: 'succeeded', summary: job.resultSummary });
            succeeded += 1;
          }
        } else if (job.actionType === 'webhook_post') {
          const targetUrl = job.payload.webhookUrl?.trim();
          if (!targetUrl) {
            job.status = 'awaiting_api';
            job.executedAt = new Date().toISOString();
            job.resultSummary = 'Aguardando URL de webhook (n8n / Make).';
            pushProof(s, { jobId: job.id, label: job.label, status: 'awaiting_api', summary: job.resultSummary });
            awaitingApi += 1;
          } else {
            const safeUrl = validateSafeWebhookUrl(targetUrl);
            const r = await fetch(safeUrl, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                source: 'vektorfunnel_maestro',
                jobId: job.id,
                funnelId: job.funnelId,
                leadId: job.leadId,
                label: job.label,
                payload: job.payload,
              }),
              signal: AbortSignal.timeout(10000),
            });
            if (!r.ok) throw new Error(`Webhook retornou HTTP ${r.status}`);
            job.status = 'succeeded';
            job.executedAt = new Date().toISOString();
            job.resultSummary = `Webhook entregue (HTTP ${r.status}).`;
            pushProof(s, { jobId: job.id, label: job.label, status: 'succeeded', summary: job.resultSummary });
            succeeded += 1;
          }
        } else if (job.actionType === 'advance_lead' && funnel && lead && job.payload.targetNodeId) {
          lead.currentNodeId = job.payload.targetNodeId;
          lead.updatedAt = new Date().toISOString();
          await saveFunnel(funnel);
          job.status = 'succeeded';
          job.executedAt = new Date().toISOString();
          job.resultSummary = `Lead movido para etapa ${job.payload.targetNodeId}.`;
          pushProof(s, { jobId: job.id, label: job.label, status: 'succeeded', summary: job.resultSummary });
          succeeded += 1;
        } else {
          // sla_alert
          const allFunnels = funnel ? [funnel] : await listFunnels();
          let overdue = 0;
          for (const fn of allFunnels) {
            for (const l of fn.leads ?? []) {
              if (
                l.nextFollowUpAt &&
                l.stageStatus !== 'ganho' &&
                l.stageStatus !== 'perdido' &&
                new Date(l.nextFollowUpAt).getTime() < nowMs
              ) {
                overdue += 1;
              }
            }
          }
          job.status = 'succeeded';
          job.executedAt = new Date().toISOString();
          job.resultSummary = `Varredura SLA concluída: ${overdue} lead(s) com follow-up atrasado.`;
          pushProof(s, { jobId: job.id, label: job.label, status: 'succeeded', summary: job.resultSummary });
          succeeded += 1;
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro desconhecido';
        job.lastError = msg;
        if (job.attempts < job.maxAttempts) {
          // Exponential backoff retry
          const backoffMs = Math.min(30 * 60 * 1000, Math.pow(2, job.attempts) * 60 * 1000);
          job.runAt = new Date(Date.now() + backoffMs).toISOString();
          job.status = 'scheduled';
        } else {
          job.status = 'failed';
          job.executedAt = new Date().toISOString();
          failed += 1;
        }
        pushProof(s, { jobId: job.id, label: job.label, status: 'failed', summary: msg });
        logger.warn('maestro', `Falha no job ${job.id}: ${msg}`);
      }
    }

    writeStore(s);
    return { processed, succeeded, awaitingApi, failed };
  } finally {
    tickInProgress = false;
  }
}

export interface EvaluatedAutomationFlow {
  triggerNodeId: string;
  triggerLabel: string;
  enabled: boolean;
  triggerEvent: string;
  reason: string;
  wouldFire: boolean;
  enqueuedJobIds: string[];
  steps: Array<{
    nodeId: string;
    type: FunnelNode['type'];
    label: string;
    summary: string;
  }>;
}

/**
 * Walks every connected automation chain starting at an `auto_trigger` node:
 * auto_trigger -> (auto_wait) -> (auto_condition) -> auto_action.
 * Draft nodes (`enabled !== true`) are never fired unless previewed in dryRun.
 */
export async function evaluateFunnelAutomationNodes(
  funnelId: string,
  options?: { triggerNodeId?: string; dryRun?: boolean; leadId?: string; leadName?: string; phone?: string },
): Promise<{
  funnelId: string;
  flowsEvaluated: number;
  jobsScheduled: number;
  flows: EvaluatedAutomationFlow[];
}> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) {
    throw new Error(`Funil "${funnelId}" não encontrado.`);
  }

  const nodeMap = new Map<string, FunnelNode>(funnel.nodes.map((n) => [n.id, n]));
  const triggers = funnel.nodes.filter(
    (n) =>
      n.type === 'auto_trigger' &&
      (!options?.triggerNodeId || n.id === options.triggerNodeId),
  );

  const flows: EvaluatedAutomationFlow[] = [];
  let jobsScheduled = 0;
  let funnelDirty = false;

  for (const trigger of triggers) {
    const cfg = trigger.automationConfig ?? { enabled: false, triggerEvent: 'pix_pending' };
    const enabled = Boolean(cfg.enabled);
    const triggerEvent = cfg.triggerEvent ?? 'pix_pending';

    // Find upstream regular nodes connected into this trigger (for metric threshold checks)
    const incomingNodes = funnel.edges
      .filter((e) => e.target === trigger.id)
      .map((e) => nodeMap.get(e.source))
      .filter((n): n is FunnelNode => Boolean(n));

    let matched = true;
    let reason = 'Gatilho pronto para disparar.';

    if (!enabled) {
      matched = false;
      reason = 'Modo Rascunho — ligue a chave para executar de verdade.';
    } else if (triggerEvent === 'conversion_below') {
      const threshold = Number(cfg.thresholdPercent ?? 10);
      const sourceMetricNode = incomingNodes[0];
      if (!sourceMetricNode) {
        matched = false;
        reason = 'Conecte uma etapa (ex.: Checkout ou Página) antes deste gatilho para medir a conversão.';
      } else if (sourceMetricNode.metrics.conversionRate >= threshold) {
        matched = false;
        reason = `Conversão de "${sourceMetricNode.label}" está em ${sourceMetricNode.metrics.conversionRate}% (acima de ${threshold}%).`;
      } else {
        matched = true;
        reason = `Conversão de "${sourceMetricNode.label}" caiu para ${sourceMetricNode.metrics.conversionRate}% (abaixo de ${threshold}%).`;
      }
    } else if (triggerEvent === 'sla_overdue') {
      const overdue = (funnel.leads ?? []).filter(
        (l) =>
          l.nextFollowUpAt &&
          l.stageStatus !== 'ganho' &&
          l.stageStatus !== 'perdido' &&
          new Date(l.nextFollowUpAt).getTime() < Date.now(),
      ).length;
      if (overdue === 0 && !options?.leadId) {
        matched = false;
        reason = 'Nenhum lead com SLA atrasado neste momento.';
      } else {
        matched = true;
        reason = `${overdue} lead(s) com SLA atrasado detectado(s).`;
      }
    }

    // BFS walk along connected automation nodes to collect wait/condition/action
    const steps: EvaluatedAutomationFlow['steps'] = [
      {
        nodeId: trigger.id,
        type: trigger.type,
        label: trigger.label,
        summary: reason,
      },
    ];
    const visited = new Set<string>([trigger.id]);
    const queue: Array<{
      node: FunnelNode;
      delayMinutes: number;
      condition: 'always' | 'not_paid' | 'no_reply' | 'sla_overdue';
      businessHours?: MaestroBusinessHoursRule;
      frequencyCap?: MaestroFrequencyCapRule;
      pendingApproval?: MaestroApprovalMeta;
    }> = [{ node: trigger, delayMinutes: 0, condition: 'always' }];

    const actionsToSchedule: Array<{
      actionNode: FunnelNode;
      delayMinutes: number;
      condition: 'always' | 'not_paid' | 'no_reply' | 'sla_overdue';
      businessHours?: MaestroBusinessHoursRule;
      frequencyCap?: MaestroFrequencyCapRule;
      pendingApproval?: MaestroApprovalMeta;
    }> = [];

    const maestroSnapshot = readStore();

    while (queue.length > 0) {
      const current = queue.shift()!;
      const outgoing = funnel.edges
        .filter((e) => e.source === current.node.id)
        .map((e) => nodeMap.get(e.target))
        .filter((n): n is FunnelNode => Boolean(n));

      for (const next of outgoing) {
        if (visited.has(next.id)) continue;
        visited.add(next.id);
        const nCfg = next.automationConfig;
        if (next.type === 'auto_wait') {
          const addMin = Math.max(0, Number(nCfg?.waitMinutes ?? 15));
          steps.push({
            nodeId: next.id,
            type: next.type,
            label: next.label,
            summary: `Aguardar ${addMin} min`,
          });
          queue.push({
            ...current,
            node: next,
            delayMinutes: current.delayMinutes + addMin,
          });
        } else if (next.type === 'auto_condition') {
          const nextCond = nCfg?.conditionKind ?? 'not_paid';
          steps.push({
            nodeId: next.id,
            type: next.type,
            label: next.label,
            summary: `Condição: ${nextCond}`,
          });
          queue.push({
            ...current,
            node: next,
            condition: nextCond,
          });
        } else if (next.type === 'auto_action') {
          const actionKind = nCfg?.actionKind ?? 'sla_alert';
          const notes: string[] = [];
          if (current.businessHours) {
            notes.push(`janela ${current.businessHours.startHour}–${current.businessHours.endHour}`);
          }
          if (current.frequencyCap) {
            notes.push(`cap ${current.frequencyCap.maxPerDay}/dia`);
          }
          if (current.pendingApproval) {
            notes.push('fila de aprovação humana');
          }
          steps.push({
            nodeId: next.id,
            type: next.type,
            label: next.label,
            summary: `Ação: ${actionKind} (em ${current.delayMinutes}m)${notes.length ? ` · ${notes.join(', ')}` : ''}`,
          });
          actionsToSchedule.push({
            actionNode: next,
            delayMinutes: current.delayMinutes,
            condition: current.condition,
            businessHours: current.businessHours,
            frequencyCap: current.frequencyCap,
            pendingApproval: current.pendingApproval,
          });
        } else if (next.type === 'business_hours_gate') {
          const startHour = String(next.nodeSpec?.startHour || '09:00');
          const endHour = String(next.nodeSpec?.endHour || '18:00');
          const weekdaysOnly = next.nodeSpec?.weekdaysOnly !== false;
          const timezone = resolveValidTimeZone(
            typeof next.nodeSpec?.timezone === 'string' ? next.nodeSpec.timezone : undefined,
          );
          const bhRule: MaestroBusinessHoursRule = { startHour, endHour, weekdaysOnly, timezone };
          const planned = new Date(Date.now() + current.delayMinutes * 60 * 1000);
          const check = computeNextBusinessWindowDate(planned, bhRule);
          const extraMin = Math.max(0, Math.ceil((check.date.getTime() - planned.getTime()) / 60000));
          steps.push({
            nodeId: next.id,
            type: next.type,
            label: next.label,
            summary: check.deferred
              ? `Fora da janela (${startHour}–${endHour} · ${check.timezone}) · adia +${extraMin}m para ${check.date.toLocaleString('pt-BR', { timeZone: check.timezone })}`
              : `Dentro da janela comercial (${startHour}–${endHour} · ${check.timezone})`,
          });
          queue.push({
            ...current,
            node: next,
            delayMinutes: current.delayMinutes + extraMin,
            businessHours: bhRule,
          });
        } else if (next.type === 'frequency_cap') {
          const maxPerDay = Math.max(1, Number(next.nodeSpec?.maxPerDay ?? 2));
          const maxPerWeek = Math.max(maxPerDay, Number(next.nodeSpec?.maxPerWeek ?? 5));
          const capRule: MaestroFrequencyCapRule = { maxPerDay, maxPerWeek };
          const counts = countRecentOutboundForTarget(
            maestroSnapshot,
            funnel,
            options?.leadId,
            options?.phone,
            Date.now(),
          );
          const blocked = counts.dayCount >= maxPerDay || counts.weekCount >= maxPerWeek;
          steps.push({
            nodeId: next.id,
            type: next.type,
            label: next.label,
            summary: blocked
              ? `Limite atingido (${counts.dayCount}/${maxPerDay} hoje · ${counts.weekCount}/${maxPerWeek} 7d) — disparo bloqueado`
              : `Dentro do limite (${counts.dayCount}/${maxPerDay} hoje · ${counts.weekCount}/${maxPerWeek} 7d)`,
          });
          if (!blocked) {
            queue.push({
              ...current,
              node: next,
              frequencyCap: capRule,
            });
          }
        } else if (next.type === 'human_approval_gate') {
          const pauseRequired = next.nodeSpec?.active !== false;
          const owner = typeof next.nodeSpec?.owner === 'string' && next.nodeSpec.owner.trim()
            ? next.nodeSpec.owner.trim()
            : 'Aprovador';
          steps.push({
            nodeId: next.id,
            type: next.type,
            label: next.label,
            summary: pauseRequired
              ? `Envia para fila de Aprovação Humana (${owner}) antes de disparar`
              : 'Aprovação automática liberada (sem pausa)',
          });
          queue.push({
            ...current,
            node: next,
            pendingApproval: pauseRequired
              ? {
                  gateNodeId: next.id,
                  gateLabel: next.label,
                  owner,
                  requestedAt: new Date().toISOString(),
                }
              : undefined,
          });
        }
      }
    }

    const enqueuedJobIds: string[] = [];
    if (matched && !options?.dryRun && actionsToSchedule.length > 0) {
      for (const act of actionsToSchedule) {
        const aCfg = act.actionNode.automationConfig;
        const job = scheduleMaestroJob({
          funnelId: funnel.id,
          leadId: options?.leadId,
          nodeId: act.actionNode.id,
          recipeId: `node_flow:${trigger.id}`,
          label: `${trigger.label} → ${act.actionNode.label}`,
          actionType: aCfg?.actionKind ?? 'sla_alert',
          delayMinutes: act.delayMinutes,
          condition: act.condition,
          initialStatus: act.pendingApproval ? 'awaiting_approval' : 'scheduled',
          approval: act.pendingApproval,
          payload: {
            message: aCfg?.message || `Automação "${trigger.label}" acionada no funil "${funnel.name}".`,
            webhookUrl: aCfg?.webhookUrl,
            targetNodeId: aCfg?.targetNodeId,
            phone: options?.phone,
            leadName: options?.leadName,
            businessHours: act.businessHours,
            frequencyCap: act.frequencyCap,
          },
        });
        enqueuedJobIds.push(job.id);
        jobsScheduled += 1;
      }
      trigger.automationConfig = {
        ...cfg,
        lastTriggeredAt: new Date().toISOString(),
      };
      funnelDirty = true;
    }

    flows.push({
      triggerNodeId: trigger.id,
      triggerLabel: trigger.label,
      enabled,
      triggerEvent,
      reason,
      wouldFire: matched && actionsToSchedule.length > 0,
      enqueuedJobIds,
      steps,
    });
  }

  if (funnelDirty) {
    await saveFunnel(funnel as Funnel);
  }

  return {
    funnelId: funnel.id,
    flowsEvaluated: flows.length,
    jobsScheduled,
    flows,
  };
}

export function startMaestroWorker(): void {
  if (workerTimer || process.env.NODE_ENV === 'test') return;
  workerTimer = setInterval(() => {
    void (async () => {
      try {
        const state = getMaestroState();
        if (state.enabled) {
          const funnels = await listFunnels();
          const cooldownMs = 60 * 60 * 1000;
          for (const fn of funnels) {
            const metricTriggers = fn.nodes.filter(
              (n) =>
                n.type === 'auto_trigger' &&
                n.automationConfig?.enabled &&
                n.automationConfig.triggerEvent === 'conversion_below' &&
                (!n.automationConfig.lastTriggeredAt ||
                  Date.now() - new Date(n.automationConfig.lastTriggeredAt).getTime() >= cooldownMs),
            );
            for (const trig of metricTriggers) {
              await evaluateFunnelAutomationNodes(fn.id, { triggerNodeId: trig.id });
            }
          }
        }
        await runMaestroTick();
      } catch (err) {
        logger.error('maestro', 'Erro no ciclo automático', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    })();
  }, 60_000);
  workerTimer.unref();
}

export function resetMaestroStoreForTests(): void {
  if (fs.existsSync(MAESTRO_FILE)) fs.rmSync(MAESTRO_FILE, { force: true });
}
