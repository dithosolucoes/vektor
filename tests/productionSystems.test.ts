import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  claimInitialOwnerAccount,
  createTeamAccount,
  getAuthStatus,
  loginWithCredentials,
  resetAuthStoreForTests,
  setRequireLoginFlag,
  verifySessionToken,
} from '../src/server/auth.ts';
import {
  canConsumeAiCall,
  getAiUsageStatus,
  recordAiCall,
  resetAiUsageForTests,
} from '../src/server/aiUsage.ts';
import { verifyStripeSignatureHeader } from '../src/server/webhooks.ts';
import { assertSafePublicUrl } from '../src/server/pageQa.ts';
import {
  cancelMaestroJob,
  enqueuePixRecoveryRecipe,
  evaluateFunnelAutomationNodes,
  getMaestroState,
  resetMaestroStoreForTests,
  runMaestroTick,
  scheduleMaestroJob,
} from '../src/server/maestroEngine.ts';
import { createAutoBackup, listAutoBackups, restoreAutoBackup } from '../src/server/autoBackup.ts';
import { createOrUpsertLead, getFunnel, listFunnels, saveFunnel } from '../src/server/store.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'vektor-store.json');
const BRAIN_FILE = path.join(DATA_DIR, 'vektor-brain.json');
const BACKUP_DIR = path.join(DATA_DIR, 'auto-backups');

let originalStoreRaw: string | null = null;
let originalBrainRaw: string | null = null;
let createdBackupIds: string[] = [];
const prevLimit = process.env.GEMINI_DAILY_CALL_LIMIT;
const prevPasscode = process.env.ADMIN_PASSCODE;
const prevWaToken = process.env.WHATSAPP_CLOUD_TOKEN;
const prevEvoUrl = process.env.EVOLUTION_API_URL;

beforeAll(() => {
  originalStoreRaw = fs.existsSync(STORE_FILE) ? fs.readFileSync(STORE_FILE, 'utf8') : null;
  originalBrainRaw = fs.existsSync(BRAIN_FILE) ? fs.readFileSync(BRAIN_FILE, 'utf8') : null;
  delete process.env.ADMIN_PASSCODE;
  delete process.env.WHATSAPP_CLOUD_TOKEN;
  delete process.env.EVOLUTION_API_URL;
  resetAuthStoreForTests();
  resetAiUsageForTests();
  resetMaestroStoreForTests();
});

afterAll(() => {
  resetAuthStoreForTests();
  resetAiUsageForTests();
  resetMaestroStoreForTests();

  if (originalStoreRaw !== null) {
    fs.writeFileSync(STORE_FILE, originalStoreRaw, 'utf8');
  }
  if (originalBrainRaw !== null) {
    fs.writeFileSync(BRAIN_FILE, originalBrainRaw, 'utf8');
  }
  for (const id of createdBackupIds) {
    const fp = path.join(BACKUP_DIR, `${id}.json`);
    if (fs.existsSync(fp)) fs.rmSync(fp, { force: true });
  }

  if (prevLimit === undefined) delete process.env.GEMINI_DAILY_CALL_LIMIT;
  else process.env.GEMINI_DAILY_CALL_LIMIT = prevLimit;
  if (prevPasscode === undefined) delete process.env.ADMIN_PASSCODE;
  else process.env.ADMIN_PASSCODE = prevPasscode;
  if (prevWaToken === undefined) delete process.env.WHATSAPP_CLOUD_TOKEN;
  else process.env.WHATSAPP_CLOUD_TOKEN = prevWaToken;
  if (prevEvoUrl === undefined) delete process.env.EVOLUTION_API_URL;
  else process.env.EVOLUTION_API_URL = prevEvoUrl;
});

describe('Auth & RBAC', () => {
  it('claims initial owner once, locks second claim, verifies logins & tokens', () => {
    expect(getAuthStatus().claimed).toBe(false);
    expect(() => setRequireLoginFlag(true)).toThrow();

    const claimed = claimInitialOwnerAccount({
      name: 'Dono Teste',
      email: 'dono@teste.local',
      password: 'StrongPassword123',
    });
    expect(claimed.user.role).toBe('owner');
    expect(verifySessionToken(claimed.token)?.uid).toBe(claimed.user.id);

    // Second claim must be refused
    expect(() =>
      claimInitialOwnerAccount({
        name: 'Intruso',
        email: 'evil@teste.local',
        password: 'AnotherPassword123',
      }),
    ).toThrow();

    // Valid vs invalid password
    expect(loginWithCredentials({ email: 'dono@teste.local', password: 'wrong' })).toBeNull();
    const ok = loginWithCredentials({ email: 'dono@teste.local', password: 'StrongPassword123' });
    expect(ok?.user.email).toBe('dono@teste.local');

    // Create workspace-scoped sales account
    const sales = createTeamAccount({
      name: 'Vendedor',
      email: 'vendas@teste.local',
      password: 'SalesPassword123',
      role: 'sales',
      companyIds: ['comp-1'],
    });
    expect(sales.role).toBe('sales');
    expect(sales.companyIds).toEqual(['comp-1']);

    // Tampered token rejected
    expect(verifySessionToken(`${claimed.token}x`)).toBeNull();

    // Now requireLogin flag can be enabled
    expect(setRequireLoginFlag(true)).toBe(true);
    expect(getAuthStatus().enforced).toBe(true);
  });
});

describe('AI usage counter & daily budget guard', () => {
  it('tracks live vs fallback calls and blocks after daily limit', () => {
    process.env.GEMINI_DAILY_CALL_LIMIT = '2';
    resetAiUsageForTests();

    expect(canConsumeAiCall().allowed).toBe(true);
    recordAiCall({ usedFallback: false, model: 'gemini-3-flash-preview' });
    recordAiCall({ usedFallback: true });
    expect(getAiUsageStatus().callsToday).toBe(1);
    expect(getAiUsageStatus().fallbackCallsToday).toBe(1);
    expect(canConsumeAiCall().allowed).toBe(true);

    recordAiCall({ usedFallback: false, model: 'gemini-3-flash-preview' });
    const blocked = canConsumeAiCall();
    expect(blocked.allowed).toBe(false);
    expect(getAiUsageStatus().budgetBlocked).toBe(true);
  });
});

describe('Stripe webhook HMAC verification', () => {
  it('accepts valid HMAC-SHA256 signatures and rejects tampered or expired payloads', () => {
    const secret = 'whsec_test_secret_123';
    const rawBody = JSON.stringify({ type: 'checkout.session.completed', id: 'evt_1' });
    const ts = Math.floor(Date.now() / 1000);
    const sig = crypto.createHmac('sha256', secret).update(`${ts}.${rawBody}`).digest('hex');

    expect(verifyStripeSignatureHeader(rawBody, `t=${ts},v1=${sig}`, secret)).toBe(true);
    expect(verifyStripeSignatureHeader(`${rawBody} `, `t=${ts},v1=${sig}`, secret)).toBe(false);

    const oldTs = ts - 600;
    const oldSig = crypto.createHmac('sha256', secret).update(`${oldTs}.${rawBody}`).digest('hex');
    expect(verifyStripeSignatureHeader(rawBody, `t=${oldTs},v1=${oldSig}`, secret)).toBe(false);
  });
});

describe('Page QA URL protection', () => {
  it('blocks private, loopback, metadata and non-HTTP schemes', async () => {
    await expect(assertSafePublicUrl('http://localhost:3000')).rejects.toThrow();
    await expect(assertSafePublicUrl('http://127.0.0.1/admin')).rejects.toThrow();
    await expect(assertSafePublicUrl('http://169.254.169.254/latest/meta-data')).rejects.toThrow();
    await expect(assertSafePublicUrl('http://10.0.0.1/internal')).rejects.toThrow();
    await expect(assertSafePublicUrl('http://192.168.1.10')).rejects.toThrow();
    await expect(assertSafePublicUrl('file:///etc/passwd')).rejects.toThrow();
  });
});

describe('Maestro Active Engine', () => {
  it('schedules Pix 3-step recipe, handles awaiting_api honestly, skips won leads and cancels jobs', async () => {
    resetMaestroStoreForTests();
    const funnels = await listFunnels();
    expect(funnels.length).toBeGreaterThan(0);
    const funnel = funnels[0];

    const recipe = enqueuePixRecoveryRecipe({
      funnelId: funnel.id,
      leadName: 'Teste Pix',
      phone: '5511999998888',
    });
    expect(recipe).toHaveLength(3);
    expect(recipe.every((j) => j.condition === 'not_paid')).toBe(true);

    // Force-run first WhatsApp step with no keys -> must honestly mark awaiting_api
    const tickWa = await runMaestroTick({ forceJobId: recipe[0].id });
    expect(tickWa.awaitingApi).toBe(1);
    const stateAfterWa = getMaestroState();
    expect(stateAfterWa.jobs.find((j) => j.id === recipe[0].id)?.status).toBe('awaiting_api');
    expect(stateAfterWa.proofs[0]?.status).toBe('awaiting_api');

    // Cancel second step
    expect(cancelMaestroJob(recipe[1].id)).toBe(true);
    expect(getMaestroState().jobs.find((j) => j.id === recipe[1].id)?.status).toBe('canceled');

    // Create a won lead and verify not_paid condition skips cleanly
    const created = await createOrUpsertLead(funnel.id, {
      name: 'Lead Pago',
      phone: '5511988887777',
      email: 'pago@teste.local',
      stageStatus: 'ganho',
    });
    expect(created).not.toBeNull();
    const lead = created!.lead;
    const skippedJob = scheduleMaestroJob({
      funnelId: funnel.id,
      leadId: lead.id,
      label: 'Check not_paid',
      actionType: 'whatsapp_message',
      condition: 'not_paid',
      delayMinutes: 0,
      payload: { message: 'Não deveria enviar', phone: lead.phone },
    });
    const tickSkip = await runMaestroTick({ forceJobId: skippedJob.id });
    expect(tickSkip.succeeded).toBe(1);
    expect(getMaestroState().proofs[0]?.status).toBe('skipped_condition');
  });
});

describe('Scheduled Auto-Backups', () => {
  it('creates, lists and restores backups while preserving live leads', async () => {
    const funnelsBefore = await listFunnels();
    const targetFunnel = funnelsBefore[0];
    const originalName = targetFunnel.name;

    const backup = await createAutoBackup('manual');
    createdBackupIds.push(backup.id);
    expect(backup.stats.funnels).toBeGreaterThan(0);

    const listed = listAutoBackups();
    expect(listed.backups.some((b) => b.id === backup.id)).toBe(true);

    // Mutate funnel name & add a live lead after backup
    const mutated = await getFunnel(targetFunnel.id);
    expect(mutated).not.toBeNull();
    mutated!.name = 'Nome Temporário Teste';
    await saveFunnel(mutated!);
    await createOrUpsertLead(targetFunnel.id, {
      name: 'Lead Pós Backup',
      phone: '5511977776666',
      email: 'posbackup@teste.local',
    });

    const restored = await restoreAutoBackup(backup.id);
    expect(restored).toBe(true);

    const after = await getFunnel(targetFunnel.id);
    expect(after?.name).toBe(originalName);
    expect(after?.leads.some((l) => l.email === 'posbackup@teste.local')).toBe(true);
  });
});

describe('Maestro 4-Block Lego Automation Nodes', () => {
  it('blocks draft triggers, evaluates conversion_below against upstream node, and schedules full wait+condition+action chain', async () => {
    resetMaestroStoreForTests();
    const funnels = await listFunnels();
    const target = await getFunnel(funnels[0].id);
    expect(target).not.toBeNull();
    const fn = target!;

    // Add a regular checkout node with low conversion (5%) wired to 4 Lego automation nodes
    fn.nodes.push(
      {
        id: 'lego-checkout',
        type: 'checkout',
        category: 'page',
        label: 'Checkout Teste',
        x: 0,
        y: 0,
        metrics: { visitors: 100, conversions: 5, conversionRate: 5, cost: 0, revenue: 0 },
      },
      {
        id: 'lego-trigger',
        type: 'auto_trigger',
        category: 'action',
        label: 'Conversão Baixa',
        x: 300,
        y: 0,
        metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 },
        automationConfig: { enabled: false, triggerEvent: 'conversion_below', thresholdPercent: 10 },
      },
      {
        id: 'lego-wait',
        type: 'auto_wait',
        category: 'action',
        label: 'Espera 30m',
        x: 600,
        y: 0,
        metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 },
        automationConfig: { enabled: true, waitMinutes: 30 },
      },
      {
        id: 'lego-cond',
        type: 'auto_condition',
        category: 'action',
        label: 'Não pagou',
        x: 900,
        y: 0,
        metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 },
        automationConfig: { enabled: true, conditionKind: 'not_paid' },
      },
      {
        id: 'lego-action',
        type: 'auto_action',
        category: 'action',
        label: 'Alertar Gestor',
        x: 1200,
        y: 0,
        metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 },
        automationConfig: { enabled: true, actionKind: 'sla_alert', message: 'Conversão caiu!' },
      },
    );
    fn.edges.push(
      { id: 'le-1', source: 'lego-checkout', target: 'lego-trigger', conversionRate: 100, volume: 0 },
      { id: 'le-2', source: 'lego-trigger', target: 'lego-wait', conversionRate: 100, volume: 0 },
      { id: 'le-3', source: 'lego-wait', target: 'lego-cond', conversionRate: 100, volume: 0 },
      { id: 'le-4', source: 'lego-cond', target: 'lego-action', conversionRate: 100, volume: 0 },
    );
    await saveFunnel(fn);

    // 1. Draft trigger must NOT fire
    const draftRes = await evaluateFunnelAutomationNodes(fn.id, { triggerNodeId: 'lego-trigger' });
    expect(draftRes.jobsScheduled).toBe(0);
    expect(draftRes.flows[0].enabled).toBe(false);

    // 2. Enable trigger -> dryRun simulates without scheduling
    const fresh = (await getFunnel(fn.id))!;
    const trig = fresh.nodes.find((n) => n.id === 'lego-trigger')!;
    trig.automationConfig = { enabled: true, triggerEvent: 'conversion_below', thresholdPercent: 10 };
    await saveFunnel(fresh);

    const dryRes = await evaluateFunnelAutomationNodes(fn.id, {
      triggerNodeId: 'lego-trigger',
      dryRun: true,
    });
    expect(dryRes.flows[0].wouldFire).toBe(true);
    expect(dryRes.jobsScheduled).toBe(0);
    expect(dryRes.flows[0].steps).toHaveLength(4);

    // 3. Live run schedules job with condition=not_paid and ~30m delay
    const liveRes = await evaluateFunnelAutomationNodes(fn.id, { triggerNodeId: 'lego-trigger' });
    expect(liveRes.jobsScheduled).toBe(1);
    const job = getMaestroState().jobs.find((j) => j.id === liveRes.flows[0].enqueuedJobIds[0]);
    expect(job?.condition).toBe('not_paid');
    expect(job?.actionType).toBe('sla_alert');
    const delayDiffMin = (new Date(job!.runAt).getTime() - new Date(job!.createdAt).getTime()) / 60000;
    expect(delayDiffMin).toBeGreaterThanOrEqual(29);
  });
});
