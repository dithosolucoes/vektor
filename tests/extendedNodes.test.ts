import { describe, expect, it } from 'vitest';
import {
  EXTENDED_NODE_CATALOG,
  EXTENDED_NODE_FLOW_RECOMMENDATIONS,
} from '../src/shared/extendedNodeCatalog.ts';
import {
  EXTENDED_NODE_SPECS,
  getExtendedNodeDefaultSpec,
  getExtendedNodeSpec,
  sanitizeNodeSpec,
} from '../src/shared/extendedNodeSpecs.ts';
import { getNodeDefaultDimensions, inferEdgeKind } from '../src/shared/funnelMath.ts';
import { NODE_CATALOG, PALETTE_SOURCE_GROUPS } from '../src/shared/types.ts';
import { processProviderWebhook } from '../src/server/webhooks.ts';
import { createFunnel, deleteFunnel, getFunnel } from '../src/server/store.ts';

describe('Extended 158 node types — full specs, sizing, edges, persistence & webhooks', () => {
  it('covers all 266 unique NODE_CATALOG types inside PALETTE_SOURCE_GROUPS with zero orphans', () => {
    const types = NODE_CATALOG.map((c) => c.type);
    expect(types.length).toBe(266);
    expect(new Set(types).size).toBe(266);
    const inGroups = new Set(PALETTE_SOURCE_GROUPS.flatMap((g) => g.types));
    for (const t of types) {
      expect(inGroups.has(t), `Node ${t} missing from PALETTE_SOURCE_GROUPS`).toBe(true);
    }
  });

  it('gives every single one of the 168 extended nodes a typed spec, >=2 editable fields, custom dimensions, and recommendations', () => {
    expect(EXTENDED_NODE_CATALOG.length).toBe(168);
    for (const item of EXTENDED_NODE_CATALOG) {
      const spec = getExtendedNodeSpec(item.type);
      expect(spec, `Missing EXTENDED_NODE_SPECS entry for ${item.type}`).not.toBeNull();
      expect(spec!.fields.length, `Expected >=2 fields for ${item.type}`).toBeGreaterThanOrEqual(2);

      const dims = getNodeDefaultDimensions({ type: item.type, category: item.category });
      expect(dims.width).toBe(spec!.width);
      expect(dims.height).toBe(spec!.height);

      const recs = (EXTENDED_NODE_FLOW_RECOMMENDATIONS as Record<string, string[]>)[item.type];
      expect(recs?.length).toBeGreaterThanOrEqual(2);
    }
    expect(Object.keys(EXTENDED_NODE_SPECS).length).toBe(168);
  });

  it('sanitizes nodeSpec cleanly and produces valid default specs', () => {
    const metaDef = getExtendedNodeDefaultSpec('meta_campaign');
    expect(metaDef?.objective).toBe('Vendas');

    const cleaned = sanitizeNodeSpec({
      objective: 'Leads',
      dailyBudget: 250,
      excludeBuyers: true,
      badNan: Number.NaN,
      badNested: { a: 1 },
    });
    expect(cleaned).toEqual({
      objective: 'Leads',
      dailyBudget: 250,
      excludeBuyers: true,
    });
    expect(sanitizeNodeSpec(null)).toBeUndefined();
    expect(sanitizeNodeSpec([])).toBeUndefined();
  });

  it('classifies negative, recovery, and positive extended edge kinds accurately', () => {
    expect(inferEdgeKind('ecom_shipped_tracking', 'ecom_delivery_issue')).toBe('negative');
    expect(inferEdgeKind('saas_trial_started', 'churn_confirmed')).toBe('negative');
    expect(inferEdgeKind('email_blast', 'email_bounce')).toBe('negative');
    expect(inferEdgeKind('purchase', 'chargeback_dispute')).toBe('negative');

    expect(inferEdgeKind('meta_ads', 'meta_retargeting')).toBe('recovery');
    expect(inferEdgeKind('checkout_abandon', 'ecom_cart_recovery')).toBe('recovery');
    expect(inferEdgeKind('card_declined', 'dunning_retry')).toBe('recovery');
    expect(inferEdgeKind('ai_chat_agent', 'business_hours_gate')).toBe('recovery');

    expect(inferEdgeKind('saas_trial_started', 'saas_activation')).toBe('positive');
    expect(inferEdgeKind('saas_paywall_limit', 'saas_plan_upgrade')).toBe('positive');
    expect(inferEdgeKind('ecom_shipped_tracking', 'ecom_delivered')).toBe('positive');
    expect(inferEdgeKind('proposal', 'contract_signed_kyc')).toBe('positive');
  });

  it('persists nodeSpec on create/read and routes meta_leads + stripe webhooks to extended nodes', async () => {
    const funnel = await createFunnel({
      name: 'Teste Nós Estendidos',
      category: 'trafego',
      nodes: [
        {
          id: 'n-lead-ads',
          type: 'meta_lead_ads',
          category: 'traffic',
          label: 'Lead Ads Form',
          x: 0,
          y: 0,
          metrics: { visitors: 0, conversions: 0, conversionRate: 36, cost: 0, revenue: 0 },
          nodeSpec: { formName: 'Form VIP Pet', questions: 3 },
        },
        {
          id: 'n-dispute',
          type: 'chargeback_dispute',
          category: 'action',
          label: 'Disputa Chargeback',
          x: 320,
          y: 0,
          metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 },
          nodeSpec: { deadlineDays: 7 },
        },
        {
          id: 'n-upgrade',
          type: 'saas_plan_upgrade',
          category: 'sales',
          label: 'Upgrade Pro',
          x: 640,
          y: 0,
          metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 },
          nodeSpec: { targetPlan: 'Pro', deltaMrr: 199 },
        },
      ],
      edges: [],
    });

    try {
      const reloaded = await getFunnel(funnel.id);
      const leadNode = reloaded?.nodes.find((n) => n.id === 'n-lead-ads');
      expect(leadNode?.nodeSpec?.formName).toBe('Form VIP Pet');
      expect(leadNode?.nodeSpec?.questions).toBe(3);

      const metaRes = await processProviderWebhook('meta_leads', funnel.id, {
        id: 'evt-meta-1',
        name: 'Maria Lead Ads',
        email: 'maria-ext@teste.com',
        phone: '+5511988887777',
      });
      const maria = metaRes.funnel.leads.find((l) => l.email === 'maria-ext@teste.com');
      expect(maria?.currentNodeId).toBe('n-lead-ads');

      const stripeRes = await processProviderWebhook('stripe', funnel.id, {
        id: 'evt-stripe-dispute-1',
        type: 'charge.dispute.created',
        data: {
          object: {
            id: 'dp_1',
            amount: 19700,
            customer_details: { name: 'João Disputa', email: 'joao-disp@teste.com' },
          },
        },
      });
      const joao = stripeRes.funnel.leads.find((l) => l.email === 'joao-disp@teste.com');
      expect(joao?.currentNodeId).toBe('n-dispute');

      const upRes = await processProviderWebhook('stripe', funnel.id, {
        id: 'evt-stripe-up-1',
        type: 'customer.subscription.updated',
        data: {
          object: {
            id: 'sub_1',
            amount_total: 29900,
            customer_details: { name: 'Ana Upgrade', email: 'ana-up@teste.com' },
          },
        },
      });
      const ana = upRes.funnel.leads.find((l) => l.email === 'ana-up@teste.com');
      expect(ana?.currentNodeId).toBe('n-upgrade');
    } finally {
      await deleteFunnel(funnel.id);
    }
  });

  it('has a dedicated bespoke renderer for every single one of the 168 extended nodes', async () => {
    const { EXTENDED_NODE_CARD_RENDERERS } = await import(
      '../src/components/ExtendedNodeCardPreview.tsx'
    );
    const keys = Object.keys(EXTENDED_NODE_CARD_RENDERERS);
    expect(keys.length).toBe(168);
    for (const item of EXTENDED_NODE_CATALOG) {
      expect(
        typeof EXTENDED_NODE_CARD_RENDERERS[item.type as keyof typeof EXTENDED_NODE_CARD_RENDERERS],
        `Missing bespoke renderer for ${item.type}`,
      ).toBe('function');
    }
  });

  it('enforces real business hours deferral, frequency cap, and human approval queue in Maestro', async () => {
    const {
      approveMaestroJob,
      computeNextBusinessWindowDate,
      evaluateFunnelAutomationNodes,
      getMaestroState,
      rejectMaestroJob,
      resetMaestroStoreForTests,
      scheduleMaestroJob,
    } = await import('../src/server/maestroEngine.ts');

    resetMaestroStoreForTests();

    // 1. Business hours deferral (Sunday 22:00 -> Monday 09:00)
    const sundayNight = new Date('2026-12-20T22:00:00');
    const shifted = computeNextBusinessWindowDate(sundayNight, {
      startHour: '09:00',
      endHour: '18:00',
      weekdaysOnly: true,
      timezone: 'America/Sao_Paulo',
    });
    expect(shifted.deferred).toBe(true);
    expect(shifted.date.toISOString()).toBe('2026-12-21T12:00:00.000Z');

    // 2. Human approval queue + Frequency cap inside a real automation chain
    const funnel = await createFunnel({
      name: 'Teste Gates Maestro',
      category: 'trafego',
      nodes: [
        {
          id: 't-1',
          type: 'auto_trigger',
          category: 'action',
          label: 'Gatilho Teste',
          x: 0,
          y: 0,
          metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 },
          automationConfig: { enabled: true, triggerEvent: 'pix_pending' },
        },
        {
          id: 'g-approval',
          type: 'human_approval_gate',
          category: 'action',
          label: 'Aprovação Gestor',
          x: 280,
          y: 0,
          metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 },
          nodeSpec: { owner: 'Diretoria', active: true },
        },
        {
          id: 'a-1',
          type: 'auto_action',
          category: 'action',
          label: 'Ação Enviar WhatsApp',
          x: 560,
          y: 0,
          metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 },
          automationConfig: { enabled: true, actionKind: 'sla_alert', message: 'Aviso aprovado' },
        },
      ],
      edges: [
        { id: 'e-1', source: 't-1', target: 'g-approval', conversionRate: 100, volume: 0 },
        { id: 'e-2', source: 'g-approval', target: 'a-1', conversionRate: 100, volume: 0 },
      ],
    });

    try {
      const evalRes = await evaluateFunnelAutomationNodes(funnel.id, { triggerNodeId: 't-1' });
      expect(evalRes.jobsScheduled).toBe(1);
      const st1 = getMaestroState();
      expect(st1.stats.awaitingApproval).toBe(1);
      expect(st1.pendingApprovals.length).toBe(1);

      const jobId = st1.pendingApprovals[0].id;
      const approved = approveMaestroJob(jobId, 'Gabriel');
      expect(approved?.status).toBe('scheduled');
      expect(getMaestroState().stats.awaitingApproval).toBe(0);

      const pendingReject = scheduleMaestroJob({
        funnelId: funnel.id,
        label: 'Ação p/ recusar',
        actionType: 'sla_alert',
        initialStatus: 'awaiting_approval',
        approval: {
          gateNodeId: 'g-approval',
          gateLabel: 'Aprovação Gestor',
          owner: 'Diretoria',
          requestedAt: new Date().toISOString(),
        },
      });
      const rejected = rejectMaestroJob(pendingReject.id, 'Gabriel', 'Fora do contexto');
      expect(rejected?.status).toBe('canceled');
    } finally {
      resetMaestroStoreForTests();
      await deleteFunnel(funnel.id);
    }
  });

  it('routes semantic e-commerce, email, CS, SaaS, booking and LGPD webhook events to exact extended nodes', async () => {
    const funnel = await createFunnel({
      name: 'Teste Roteamento Semântico',
      category: 'trafego',
      nodes: [
        { id: 'n-nfe', type: 'ecom_nfe_issued', category: 'action', label: 'NF-e', x: 0, y: 0, metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 } },
        { id: 'n-track', type: 'ecom_shipped_tracking', category: 'action', label: 'Rastreio', x: 200, y: 0, metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 } },
        { id: 'n-delay', type: 'ecom_delivery_issue', category: 'action', label: 'Atraso', x: 400, y: 0, metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 } },
        { id: 'n-bounce', type: 'email_bounce', category: 'action', label: 'Bounce', x: 600, y: 0, metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 } },
        { id: 'n-nps', type: 'cs_nps_survey', category: 'action', label: 'NPS', x: 800, y: 0, metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 } },
        { id: 'n-book', type: 'booking_confirmed', category: 'sales', label: 'Confirmado', x: 1000, y: 0, metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 } },
      ],
      edges: [],
    });

    try {
      const cases = [
        { event: 'ecom.nfe_issued', email: 'nfe@teste.com', expectNode: 'n-nfe' },
        { event: 'ecom.shipped_tracking', email: 'track@teste.com', expectNode: 'n-track' },
        { event: 'ecom.delivery_issue', email: 'delay@teste.com', expectNode: 'n-delay' },
        { event: 'email.hard_bounce', email: 'bounce@teste.com', expectNode: 'n-bounce' },
        { event: 'cs.nps_response', email: 'nps@teste.com', expectNode: 'n-nps' },
        { event: 'booking.confirmed', email: 'book@teste.com', expectNode: 'n-book' },
      ];
      for (const c of cases) {
        const res = await processProviderWebhook('generic', funnel.id, {
          id: `sem-${c.event}`,
          event: c.event,
          name: c.event,
          email: c.email,
        });
        const lead = res.funnel.leads.find((l) => l.email === c.email);
        expect(lead?.currentNodeId, `Event ${c.event} should route to ${c.expectNode}`).toBe(c.expectNode);
      }
    } finally {
      await deleteFunnel(funnel.id);
    }
  });

  it('renders all 168 extended node card previews cleanly via SSR with empty and populated specs (no errors or NaN)', async () => {
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { EXTENDED_NODE_CARD_RENDERERS } = await import('../src/components/ExtendedNodeCardPreview.tsx');
    const { EXTENDED_NODE_SPECS } = await import('../src/shared/extendedNodeSpecs.ts');

    const ids = Object.keys(EXTENDED_NODE_SPECS) as Array<keyof typeof EXTENDED_NODE_SPECS>;
    expect(ids.length).toBe(168);

    for (const id of ids) {
      const def = EXTENDED_NODE_SPECS[id];
      const renderer = EXTENDED_NODE_CARD_RENDERERS[id];
      expect(typeof renderer).toBe('function');

      const dummyNode = {
        id: `ssr-${id}`,
        type: id,
        category: 'action' as const,
        label: `Card ${id}`,
        x: 0,
        y: 0,
        metrics: { visitors: 120, conversions: 24, conversionRate: 20, cost: 350, revenue: 1800 },
        nodeSpec: {},
      };

      const baseCtx = {
        node: dummyNode,
        spec: {},
        specDef: def,
        pillClass: 'bg-slate-100 text-slate-700',
        barClass: 'bg-slate-500',
      };
      const emptyHtml = renderToStaticMarkup(createElement(renderer, baseCtx));
      expect(emptyHtml.length, `Empty render for ${id}`).toBeGreaterThan(20);
      expect(emptyHtml, `NaN leak in empty render for ${id}`).not.toMatch(/>NaN<|\bInfinity\b|\bundefined\b/);

      const populated: Record<string, string | number | boolean> = {};
      for (const f of def.fields) {
        if (f.type === 'number') populated[f.key] = typeof f.defaultValue === 'number' ? f.defaultValue : 42;
        else if (f.type === 'boolean') populated[f.key] = true;
        else if (f.type === 'select' && f.options?.length) populated[f.key] = f.options[0];
        else populated[f.key] = f.placeholder || 'Valor teste';
      }
      const fullHtml = renderToStaticMarkup(
        createElement(renderer, { ...baseCtx, node: { ...dummyNode, nodeSpec: populated }, spec: populated }),
      );
      expect(fullHtml.length, `Full render for ${id}`).toBeGreaterThan(20);
      expect(fullHtml, `NaN leak in full render for ${id}`).not.toMatch(/>NaN<|\bInfinity\b|\bundefined\b/);
    }
  });

  it('enforces America/Sao_Paulo timezone on business_hours_gate even on UTC servers', async () => {
    const { computeNextBusinessWindowDate } = await import('../src/server/maestroEngine.ts');
    const rule = { startHour: '09:00', endHour: '18:00', weekdaysOnly: true, timezone: 'America/Sao_Paulo' };

    // Monday 11:00 UTC = Monday 08:00 BRT -> must defer to Monday 09:00 BRT = 12:00 UTC
    const monMorningEarlyUtc = new Date('2026-12-21T11:00:00Z');
    const res1 = computeNextBusinessWindowDate(monMorningEarlyUtc, rule);
    expect(res1.deferred).toBe(true);
    expect(res1.timezone).toBe('America/Sao_Paulo');
    expect(res1.date.toISOString()).toBe('2026-12-21T12:00:00.000Z');

    // Monday 14:00 UTC = Monday 11:00 BRT -> inside window (no deferral)
    const monInsideUtc = new Date('2026-12-21T14:00:00Z');
    const res2 = computeNextBusinessWindowDate(monInsideUtc, rule);
    expect(res2.deferred).toBe(false);

    // Sunday 23:00 UTC = Sunday 20:00 BRT -> Monday 09:00 BRT = 12:00 UTC
    const sunNightUtc = new Date('2026-12-20T23:00:00Z');
    const res3 = computeNextBusinessWindowDate(sunNightUtc, rule);
    expect(res3.deferred).toBe(true);
    expect(res3.date.toISOString()).toBe('2026-12-21T12:00:00.000Z');
  });

  it('blocks real outbound Maestro sends on frequency_cap (24h/7d) and LGPD suppression webhooks', async () => {
    const {
      resetMaestroStoreForTests,
      scheduleMaestroJob,
      runMaestroTick,
      evaluateFunnelAutomationNodes,
      getMaestroState,
    } = await import('../src/server/maestroEngine.ts');
    const { createOrUpsertLead, isContactSuppressed, removeSuppressionEntry, listSuppressionEntries } = await import('../src/server/store.ts');

    resetMaestroStoreForTests();
    const funnel = await createFunnel({
      name: 'Teste Cap & LGPD',
      category: 'trafego',
      nodes: [
        {
          id: 't-cap',
          type: 'auto_trigger',
          category: 'action',
          label: 'Gatilho Cap',
          x: 0,
          y: 0,
          metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 },
          automationConfig: { enabled: true, triggerEvent: 'pix_pending' },
        },
        {
          id: 'g-cap',
          type: 'frequency_cap',
          category: 'action',
          label: 'Limite 1/dia',
          x: 200,
          y: 0,
          metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 },
          nodeSpec: { maxPerDay: 1, maxPerWeek: 2 },
        },
        {
          id: 'a-cap',
          type: 'auto_action',
          category: 'action',
          label: 'Enviar WhatsApp',
          x: 400,
          y: 0,
          metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 },
          automationConfig: { enabled: true, actionKind: 'whatsapp_message', message: 'Oi!' },
        },
        {
          id: 'n-sup',
          type: 'suppression_list',
          category: 'action',
          label: 'Lista Supressão',
          x: 600,
          y: 0,
          metrics: { visitors: 0, conversions: 0, conversionRate: 100, cost: 0, revenue: 0 },
        },
      ],
      edges: [
        { id: 'ec-1', source: 't-cap', target: 'g-cap', conversionRate: 100, volume: 0 },
        { id: 'ec-2', source: 'g-cap', target: 'a-cap', conversionRate: 100, volume: 0 },
      ],
    });

    try {
      const leadRes = await createOrUpsertLead(funnel.id, {
        name: 'Lead Frequencia',
        email: 'freq@teste.com',
        phone: '5511999990001',
        currentNodeId: 't-cap',
        stageStatus: 'novo',
        classification: 'quente',
        owner: 'SDR',
      });
      const leadId = leadRes!.lead.id;

      // 1. First outbound job runs (awaiting_api because no WA keys, counts toward cap!)
      const j1 = scheduleMaestroJob({
        funnelId: funnel.id,
        leadId,
        label: 'Msg 1',
        actionType: 'whatsapp_message',
        delayMinutes: 0,
        payload: { phone: '5511999990001', message: 'Primeira msg' },
      });
      await runMaestroTick({ forceJobId: j1.id });

      // 2. Second outbound job WITH frequency_cap 1/dia must be canceled with skipped_frequency_cap proof
      const j2 = scheduleMaestroJob({
        funnelId: funnel.id,
        leadId,
        label: 'Msg 2 cap',
        actionType: 'whatsapp_message',
        delayMinutes: 0,
        payload: {
          phone: '5511999990001',
          message: 'Segunda msg',
          frequencyCap: { maxPerDay: 1, maxPerWeek: 2 },
        },
      });
      await runMaestroTick({ forceJobId: j2.id });
      const stAfterCap = getMaestroState();
      expect(stAfterCap.jobs.find((j) => j.id === j2.id)?.status).toBe('canceled');
      expect(stAfterCap.proofs.some((p) => p.jobId === j2.id && p.status === 'skipped_frequency_cap')).toBe(true);

      // 3. Flow evaluation itself must block scheduling when cap is already reached
      const evalBlocked = await evaluateFunnelAutomationNodes(funnel.id, {
        triggerNodeId: 't-cap',
        leadId,
        phone: '5511999990001',
      });
      expect(evalBlocked.jobsScheduled).toBe(0);

      // 4. Suppression webhook records real LGPD opt-out and blocks Maestro outbound sends
      await processProviderWebhook('generic', funnel.id, {
        id: 'sup-test-1',
        event: 'email.spam_complaint',
        name: 'Lead Frequencia',
        email: 'freq@teste.com',
        phone: '5511999990001',
      });
      expect(isContactSuppressed({ email: 'freq@teste.com', phone: '5511999990001', brandId: funnel.brandId })).toBe(true);

      const j3 = scheduleMaestroJob({
        funnelId: funnel.id,
        leadId,
        label: 'Msg 3 LGPD',
        actionType: 'whatsapp_message',
        delayMinutes: 0,
        payload: { phone: '5511999990001', message: 'Não deve sair!' },
      });
      await runMaestroTick({ forceJobId: j3.id });
      const stAfterLgpd = getMaestroState();
      expect(stAfterLgpd.jobs.find((j) => j.id === j3.id)?.status).toBe('canceled');
      expect(stAfterLgpd.proofs.some((p) => p.jobId === j3.id && p.status === 'blocked_lgpd')).toBe(true);
    } finally {
      const entries = await listSuppressionEntries();
      for (const e of entries) {
        if (e.email === 'freq@teste.com') await removeSuppressionEntry(e.id);
      }
      resetMaestroStoreForTests();
      await deleteFunnel(funnel.id);
    }
  });

  it('resolves tricky collision-prone semantic webhook events and native SaaS payload adapters cleanly', async () => {
    const { resolveSemanticWebhookRoute, normalizeNativeWebhookPayload } = await import('../src/server/webhooks.ts');

    const routeChecks: Array<[string, string]> = [
      ['suppression.add', 'suppression_list'],
      ['lgpd.consent_accepted', 'lgpd_consent'],
      ['email.hard_bounce', 'email_bounce'],
      ['newsletter_bounce', 'email_bounce'],
      ['email.spam_complaint', 'email_spam_unsub'],
      ['email.double_optin', 'email_double_optin'],
      ['email.replied', 'email_replied'],
      ['email.clicked', 'email_clicked'],
      ['email.opened', 'email_opened'],
      ['email.delivered', 'email_delivered'],
      ['newsletter.sent', 'email_newsletter'],
      ['antifraud.manual_review', 'antifraud_review'],
      ['cs.churn_risk', 'cs_churn_risk_alert'],
      ['churn.confirmed', 'churn_confirmed'],
      ['churn.requested', 'churn_request'],
      ['trial.expiring', 'saas_trial_expiring'],
      ['trial.started', 'saas_trial_started'],
      ['saas.activation', 'saas_activation'],
      ['saas.paywall_limit', 'saas_paywall_limit'],
      ['plan.upgrade', 'saas_plan_upgrade'],
      ['contract.signed', 'contract_signed_kyc'],
      ['b2b.invoice', 'b2b_invoice'],
      ['partial_payment', 'partial_payment'],
      ['commission.released', 'commission_released'],
      ['customer.winback', 'customer_winback'],
      ['payment_link.sent', 'payment_link_sent'],
      ['payment.overdue', 'dunning_retry'],
      ['cart.reopen', 'launch_cart_reopen'],
      ['cart.open', 'launch_cart_open'],
      ['cart.close', 'launch_cart_close'],
      ['ecom.delivery_issue', 'ecom_delivery_issue'],
      ['shipping_calc', 'ecom_coupon_shipping'],
      ['ecom.cart_recovery', 'ecom_cart_recovery'],
      ['ecom.nfe_issued', 'ecom_nfe_issued'],
      ['ecom.picking', 'ecom_order_picking'],
      ['ecom.shipped_tracking', 'ecom_shipped_tracking'],
      ['ecom.delivered', 'ecom_delivered'],
      ['ecom.return_requested', 'ecom_return_exchange'],
      ['ecom.reorder', 'ecom_reorder'],
      ['ecom.view_item', 'ecom_view_item'],
      ['ecom.wishlist', 'ecom_wishlist'],
      ['cs.nps_survey', 'cs_nps_survey'],
      ['cs.review_request', 'cs_review_request'],
      ['cs.testimonial', 'cs_testimonial_ugc'],
      ['cs.welcome_kickoff', 'cs_welcome_kickoff'],
      ['cs.checkin', 'cs_checkin'],
      ['cs.completion_cert', 'cs_completion_cert'],
      ['cs.annual_renewal', 'cs_annual_renewal'],
      ['booking.rescheduled', 'booking_rescheduled'],
      ['booking.confirmed', 'booking_confirmed'],
      ['call.no_answer', 'call_no_answer'],
      ['support.escalated', 'support_escalation'],
      ['support.ticket_open', 'support_ticket_open'],
      ['loss_reason.tagged', 'loss_reason_tagged'],
      ['utm.shortlink', 'utm_shortlink'],
      ['cta.click', 'cta_click_event'],
      ['page.scroll', 'page_engagement_event'],
      ['lead.enriched', 'data_enrichment'],
      ['profile.dedupe', 'profile_dedupe'],
    ];

    for (const [ev, expectedTag] of routeChecks) {
      const hit = resolveSemanticWebhookRoute(ev);
      expect(hit?.actionTag, `Event "${ev}" should match "${expectedTag}"`).toBe(expectedTag);
    }

    // Native third-party payload normalization checks
    const tf = normalizeNativeWebhookPayload({
      event_type: 'form_response',
      form_response: {
        answers: [
          { type: 'text', text: 'Maria Teste' },
          { type: 'email', email: 'maria@tf.com' },
          { type: 'phone_number', phone_number: '+5511999991111' },
        ],
      },
    });
    expect(tf.sourceLabel).toBe('typeform');
    expect(tf.email).toBe('maria@tf.com');
    expect(tf.rawEvent).toBe('multistep_form_response');

    const bling = normalizeNativeWebhookPayload({
      nfe: { numero: '1042', valorNota: 499.9, cliente: { nome: 'Loja XP', email: 'loja@xp.com' } },
    });
    expect(bling.sourceLabel).toBe('bling_tiny_erp');
    expect(bling.dealValue).toBe(499.9);
    expect(bling.rawEvent).toBe('ecom.nfe_issued');

    const melhorEnvio = normalizeNativeWebhookPayload({
      event: 'order.posted',
      data: { tracking: 'BR123456', customer_email: 'envio@me.com' },
    });
    expect(melhorEnvio.sourceLabel).toBe('melhor_envio');
    expect(melhorEnvio.rawEvent).toBe('ecom.shipped_tracking');

    const asaas = normalizeNativeWebhookPayload({
      event: 'PAYMENT_OVERDUE',
      payment: { customerName: 'João', customerEmail: 'joao@asaas.com', value: 197 },
    });
    expect(asaas.sourceLabel).toBe('asaas');
    expect(asaas.rawEvent).toBe('dunning_retry');

    const resend = normalizeNativeWebhookPayload({
      type: 'email.bounced',
      data: { to: ['bad@domain.com'], bounce: { type: 'Hard' } },
    });
    expect(resend.sourceLabel).toBe('resend_email');
    expect(resend.forceHardBounceSuppress).toBe(true);

    const zendesk = normalizeNativeWebhookPayload({
      ticket: { subject: 'Erro pedido', priority: 'urgent', requester_email: 'ajuda@cli.com' },
    });
    expect(zendesk.sourceLabel).toBe('zendesk_intercom');
    expect(zendesk.rawEvent).toBe('support.escalated');
  });
});
