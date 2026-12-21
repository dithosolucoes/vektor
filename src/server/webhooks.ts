import crypto from 'node:crypto';
import type { Funnel } from '../shared/types.ts';
import { addSuppressionEntry, createOrUpsertLead, getFunnel, recordInboundWebhookLog } from './store.ts';
import { appendAuditLog, recordOrderTransaction } from './enterpriseLedger.ts';

export type WebhookProvider = 'hotmart' | 'kiwify' | 'stripe' | 'whatsapp' | 'meta_leads' | 'generic';

export interface WebhookProcessResult {
  provider: WebhookProvider;
  processed: boolean;
  action: string;
  duplicate?: boolean;
  funnel: Funnel;
}

export interface WebhookAuthHeaders {
  hotmartHottok?: string;
  kiwifyToken?: string;
  stripeSignature?: string;
  rawBody?: string;
}

export function validateProviderToken(
  provider: WebhookProvider,
  headers: WebhookAuthHeaders,
  payload: Record<string, unknown>,
): boolean {
  const isProd = process.env.NODE_ENV === 'production';
  const allowUnsigned = process.env.ALLOW_UNSIGNED_WEBHOOKS === 'true';

  if (provider === 'hotmart') {
    const expected = process.env.HOTMART_HOTTOK?.trim();
    if (expected) {
      const token = headers.hotmartHottok || String(payload.hottok ?? '');
      return token === expected;
    }
    if (isProd && !allowUnsigned) return false;
  }

  if (provider === 'kiwify') {
    const expected = process.env.KIWIFY_TOKEN?.trim();
    if (expected) {
      const token = headers.kiwifyToken || String(payload.token ?? '');
      return token === expected;
    }
    if (isProd && !allowUnsigned) return false;
  }

  if (provider === 'stripe') {
    const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (secret) {
      const sigHeader = headers.stripeSignature || '';
      const raw = headers.rawBody ?? JSON.stringify(payload);
      return verifyStripeSignatureHeader(raw, sigHeader, secret);
    }
    if (isProd && !allowUnsigned) return false;
  }

  return true;
}

export function verifyStripeSignatureHeader(
  rawBody: string,
  sigHeader: string,
  secret: string,
  toleranceSec = 300,
): boolean {
  if (!sigHeader || !secret) return false;
  const parts = Object.fromEntries(
    sigHeader.split(',').map((pair) => {
      const [k, v] = pair.split('=');
      return [k?.trim(), v?.trim()];
    }),
  ) as { t?: string; v1?: string };
  if (!parts.t || !parts.v1) return false;
  const ts = Number(parts.t);
  if (!Number.isFinite(ts)) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - ts) > toleranceSec) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${parts.t}.${rawBody}`)
    .digest('hex');
  const a = Buffer.from(parts.v1);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function extractIdempotencyKey(
  provider: WebhookProvider,
  payload: Record<string, unknown>,
  nested?: Record<string, unknown>,
): string | undefined {
  const raw =
    payload.idempotencyKey ??
    payload.idempotency_key ??
    nested?.transaction ??
    payload.order_id ??
    payload.message_id ??
    payload.id;
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return `${provider}:${raw.trim()}`;
  }
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return `${provider}:${raw}`;
  }
  return undefined;
}

export interface SemanticWebhookRoute {
  match: RegExp;
  nodeTypes: string[];
  stageStatus?: 'novo' | 'em_conversa' | 'aguardando_pagamento' | 'ganho' | 'perdido';
  classification?: 'vip' | 'quente' | 'morno' | 'frio';
  actionTag: string;
  lgpdSuppress?: boolean;
}

/**
 * Collision-free, specificity-ordered semantic webhook route table.
 * More specific patterns (e.g., email.delivered, delivery_issue, shipping_calc, antifraud_review, churn_risk)
 * MUST come before broader substrings (e.g., delivered, ship, review, churn).
 */
export const SEMANTIC_WEBHOOK_ROUTES: SemanticWebhookRoute[] = [
  // Tracking, LGPD & Suppression (highest priority for compliance)
  { match: /suppress|blacklist|blocklist|opt[._\-\s]?out/, nodeTypes: ['suppression_list', 'opt_out'], stageStatus: 'perdido', classification: 'frio', actionTag: 'suppression_list', lgpdSuppress: true },
  { match: /lgpd|consent|cookie/, nodeTypes: ['lgpd_consent', 'optin'], actionTag: 'lgpd_consent' },
  // Email Marketing micro-events (before generic e-commerce delivered/return/open)
  { match: /email[._\-\s]?(?:hard|soft)?[._\-\s]?bounce|(?:hard|soft)[._\-\s]?bounce|newsletter[._\-\s]?bounce|mail[._\-\s]?bounce/, nodeTypes: ['email_bounce', 'delivery_failed'], classification: 'frio', actionTag: 'email_bounce' },
  { match: /email[._\-\s]?spam|spam[._\-\s]?complaint|complaint|unsub|descadastr/, nodeTypes: ['email_spam_unsub', 'suppression_list', 'opt_out'], stageStatus: 'perdido', classification: 'frio', actionTag: 'email_spam_unsub', lgpdSuppress: true },
  { match: /double[._\-\s]?optin|confirm[._\-\s]?email/, nodeTypes: ['email_double_optin', 'optin'], actionTag: 'email_double_optin' },
  { match: /email[._\-\s]?repl/, nodeTypes: ['email_replied', 'wa_reply'], stageStatus: 'em_conversa', classification: 'quente', actionTag: 'email_replied' },
  { match: /email[._\-\s]?click/, nodeTypes: ['email_clicked', 'wa_link_click'], classification: 'quente', actionTag: 'email_clicked' },
  { match: /email[._\-\s]?open/, nodeTypes: ['email_opened', 'wa_read'], classification: 'morno', actionTag: 'email_opened' },
  { match: /email[._\-\s]?deliver/, nodeTypes: ['email_delivered', 'email_blast'], actionTag: 'email_delivered' },
  { match: /newsletter/, nodeTypes: ['email_newsletter', 'email_blast'], actionTag: 'email_newsletter' },
  // SaaS, Billing & Contracts (before CS review / churn)
  { match: /antifraud|fraud[._\-\s]?review|manual[._\-\s]?review/, nodeTypes: ['antifraud_review', 'checkout'], stageStatus: 'aguardando_pagamento', actionTag: 'antifraud_review' },
  { match: /churn[._\-\s]?risk|health[._\-\s]?score|risco[._\-\s]?churn/, nodeTypes: ['cs_churn_risk_alert', 'churn_request'], classification: 'morno', actionTag: 'cs_churn_risk_alert' },
  { match: /churn[._\-\s]?confirm/, nodeTypes: ['churn_confirmed', 'refund_chargeback'], stageStatus: 'perdido', classification: 'frio', actionTag: 'churn_confirmed' },
  { match: /churn[._\-\s]?request|cancel[._\-\s]?request/, nodeTypes: ['churn_request', 'offboarding_page'], actionTag: 'churn_request' },
  { match: /trial[._\-\s]?expir/, nodeTypes: ['saas_trial_expiring', 'saas_trial_started'], classification: 'quente', actionTag: 'saas_trial_expiring' },
  { match: /trial[._\-\s]?start|free[._\-\s]?trial/, nodeTypes: ['saas_trial_started', 'optin'], classification: 'quente', actionTag: 'saas_trial_started' },
  { match: /activation|aha[._\-\s]?moment/, nodeTypes: ['saas_activation', 'saas_trial_started'], classification: 'quente', actionTag: 'saas_activation' },
  { match: /paywall|usage[._\-\s]?limit/, nodeTypes: ['saas_paywall_limit', 'pricing_table'], classification: 'quente', actionTag: 'saas_paywall_limit' },
  { match: /upgrade|expansion[._\-\s]?mrr/, nodeTypes: ['saas_plan_upgrade', 'upsell'], stageStatus: 'ganho', classification: 'vip', actionTag: 'saas_plan_upgrade' },
  { match: /contract[._\-\s]?signed|kyc|assinad/, nodeTypes: ['contract_signed_kyc', 'contract_closed'], stageStatus: 'ganho', classification: 'vip', actionTag: 'contract_signed_kyc' },
  { match: /b2b[._\-\s]?invoice|fatura[._\-\s]?b2b/, nodeTypes: ['b2b_invoice', 'payment_link_sent'], stageStatus: 'aguardando_pagamento', actionTag: 'b2b_invoice' },
  { match: /partial[._\-\s]?payment|sinal|entrada/, nodeTypes: ['partial_payment', 'preorder_reserve'], stageStatus: 'aguardando_pagamento', actionTag: 'partial_payment' },
  { match: /commission|comissao/, nodeTypes: ['commission_released', 'affiliate_portal'], actionTag: 'commission_released' },
  { match: /win[._\-\s]?back|reativac/, nodeTypes: ['customer_winback', 'lead_lost'], classification: 'quente', actionTag: 'customer_winback' },
  { match: /payment[._\-\s]?link/, nodeTypes: ['payment_link_sent', 'checkout'], stageStatus: 'aguardando_pagamento', actionTag: 'payment_link_sent' },
  { match: /dunning|payment[._\-\s]?overdue|overdue/, nodeTypes: ['dunning_retry', 'card_declined'], stageStatus: 'aguardando_pagamento', actionTag: 'dunning_retry' },
  // Launch phases (before generic cart / open)
  { match: /cart[._\-\s]?reopen|reabertura/, nodeTypes: ['launch_cart_reopen', 'checkout'], actionTag: 'launch_cart_reopen' },
  { match: /cart[._\-\s]?open|abertura[._\-\s]?carrinho/, nodeTypes: ['launch_cart_open', 'checkout'], actionTag: 'launch_cart_open' },
  { match: /cart[._\-\s]?close|fechamento[._\-\s]?carrinho/, nodeTypes: ['launch_cart_close', 'offer_soldout'], actionTag: 'launch_cart_close' },
  // E-commerce & Logistics (specific exceptions BEFORE generic ship/delivered)
  { match: /delivery[._\-\s]?issue|atraso|extravio|delivery[._\-\s]?fail|undeliver/, nodeTypes: ['ecom_delivery_issue', 'support_escalation', 'support_ticket_open'], actionTag: 'ecom_delivery_issue' },
  { match: /coupon|cupom|frete|shipping[._\-\s]?calc/, nodeTypes: ['ecom_coupon_shipping', 'ecommerce_cart'], actionTag: 'ecom_coupon_shipping' },
  { match: /cart[._\-\s]?recovery|cart[._\-\s]?abandon|abandono/, nodeTypes: ['ecom_cart_recovery', 'checkout_abandon'], stageStatus: 'aguardando_pagamento', classification: 'quente', actionTag: 'ecom_cart_recovery' },
  { match: /nfe|nf[._\-\s]?e|invoice[._\-\s]?issued|nota[._\-\s]?fiscal/, nodeTypes: ['ecom_nfe_issued', 'ecom_order_picking'], stageStatus: 'ganho', actionTag: 'ecom_nfe_issued' },
  { match: /picking|separac|faturad/, nodeTypes: ['ecom_order_picking', 'ecom_nfe_issued'], stageStatus: 'ganho', actionTag: 'ecom_order_picking' },
  { match: /shipped|tracking|rastreio|despach|order[._\-\s]?posted|melhor[._\-\s]?envio/, nodeTypes: ['ecom_shipped_tracking', 'ecom_delivered'], stageStatus: 'ganho', actionTag: 'ecom_shipped_tracking' },
  { match: /ecom[._\-\s]?delivered|order[._\-\s]?delivered|\bdelivered\b|entregue/, nodeTypes: ['ecom_delivered', 'cs_welcome_kickoff'], stageStatus: 'ganho', classification: 'vip', actionTag: 'ecom_delivered' },
  { match: /return|exchange|troca|devoluc/, nodeTypes: ['ecom_return_exchange', 'refund_chargeback'], actionTag: 'ecom_return_exchange' },
  { match: /reorder|recompra|reposic/, nodeTypes: ['ecom_reorder', 'customer_winback'], stageStatus: 'ganho', classification: 'vip', actionTag: 'ecom_reorder' },
  { match: /view[._\-\s]?item|product[._\-\s]?view/, nodeTypes: ['ecom_view_item', 'product_pdp'], actionTag: 'ecom_view_item' },
  { match: /wishlist|favorit|avise[._\-\s]?me/, nodeTypes: ['ecom_wishlist', 'ecom_view_item'], actionTag: 'ecom_wishlist' },
  // CS & Retention
  { match: /nps/, nodeTypes: ['cs_nps_survey', 'cs_checkin'], actionTag: 'cs_nps_survey' },
  { match: /cs[._\-\s]?review|review[._\-\s]?request|avaliac|trustpilot|\breview\b/, nodeTypes: ['cs_review_request', 'cs_testimonial_ugc'], actionTag: 'cs_review_request' },
  { match: /testimonial|ugc|depoimento/, nodeTypes: ['cs_testimonial_ugc', 'cs_review_request'], actionTag: 'cs_testimonial_ugc' },
  { match: /kickoff|welcome[._\-\s]?cs|boas[._\-\s]?vindas/, nodeTypes: ['cs_welcome_kickoff', 'members_area'], stageStatus: 'ganho', actionTag: 'cs_welcome_kickoff' },
  { match: /check[._\-\s]?in/, nodeTypes: ['cs_checkin', 'cs_welcome_kickoff'], actionTag: 'cs_checkin' },
  { match: /certif|completion[._\-\s]?cert|course[._\-\s]?complete|conclus/, nodeTypes: ['cs_completion_cert', 'members_area'], stageStatus: 'ganho', actionTag: 'cs_completion_cert' },
  { match: /renewal|renovac/, nodeTypes: ['cs_annual_renewal', 'subscription_mrr'], actionTag: 'cs_annual_renewal' },
  // Commercial & Support
  { match: /booking[._\-\s]?resched|reagend/, nodeTypes: ['booking_rescheduled', 'booking_confirmed'], actionTag: 'booking_rescheduled' },
  { match: /booking[._\-\s]?confirm|agend.*confirm/, nodeTypes: ['booking_confirmed', 'calendar_booking'], classification: 'quente', actionTag: 'booking_confirmed' },
  { match: /no[._\-\s]?answer|caixa[._\-\s]?postal|nao[._\-\s]?atendeu/, nodeTypes: ['call_no_answer', 'sdr_call'], actionTag: 'call_no_answer' },
  { match: /support[._\-\s]?escalat|nivel[._\-\s]?2/, nodeTypes: ['support_escalation', 'support_ticket_open'], actionTag: 'support_escalation' },
  { match: /support[._\-\s]?ticket|ticket[._\-\s]?open|zendesk|intercom/, nodeTypes: ['support_ticket_open', 'cs_reactive_support'], actionTag: 'support_ticket_open' },
  { match: /loss[._\-\s]?reason|motivo[._\-\s]?perda/, nodeTypes: ['loss_reason_tagged', 'lead_lost'], stageStatus: 'perdido', classification: 'frio', actionTag: 'loss_reason_tagged' },
  // Other Tracking & Attribution
  { match: /utm|shortlink/, nodeTypes: ['utm_shortlink', 'pixel_browser_event'], actionTag: 'utm_shortlink' },
  { match: /cta[._\-\s]?click|button[._\-\s]?click/, nodeTypes: ['cta_click_event', 'wa_link_click'], classification: 'quente', actionTag: 'cta_click_event' },
  { match: /scroll|engagement|tempo[._\-\s]?pagina/, nodeTypes: ['page_engagement_event', 'pixel_browser_event'], classification: 'morno', actionTag: 'page_engagement_event' },
  { match: /enrich|validat/, nodeTypes: ['data_enrichment', 'crm_tag'], actionTag: 'data_enrichment' },
  { match: /dedupe|merge[._\-\s]?profile/, nodeTypes: ['profile_dedupe', 'crm_tag'], actionTag: 'profile_dedupe' },
];

export function resolveSemanticWebhookRoute(rawEvent: string): SemanticWebhookRoute | undefined {
  const clean = rawEvent.toLowerCase().trim();
  if (!clean) return undefined;
  return SEMANTIC_WEBHOOK_ROUTES.find((r) => r.match.test(clean));
}

export interface NormalizedWebhookFields {
  rawEvent: string;
  name?: string;
  email?: string;
  phone?: string;
  dealValue?: number;
  message?: string;
  sourceLabel?: string;
  forceHardBounceSuppress?: boolean;
}

/**
 * Native payload adapters for major BR & global SaaS tools:
 * Bling / Tiny ERP (NF-e), Melhor Envio / Correios (rastreio),
 * Resend / SendGrid / Mailgun / Postmark / RD Station (email events),
 * Typeform / Tally (multi-step form), Zendesk / Intercom (support tickets),
 * Asaas / Mercado Pago (payments & overdue dunning).
 */
export function normalizeNativeWebhookPayload(payload: Record<string, unknown>): NormalizedWebhookFields {
  const rawEventField = String(payload.event ?? payload.event_type ?? payload.type ?? '').toLowerCase().trim();

  // 1. Typeform / Tally native form_response
  const formResponse = payload.form_response as Record<string, unknown> | undefined;
  if (rawEventField === 'form_response' && formResponse && typeof formResponse === 'object') {
    const answers = Array.isArray(formResponse.answers) ? formResponse.answers : [];
    let email: string | undefined;
    let phone: string | undefined;
    let name: string | undefined;
    for (const ans of answers as Array<Record<string, unknown>>) {
      if (ans.type === 'email' && typeof ans.email === 'string') email = ans.email;
      if (ans.type === 'phone_number' && typeof ans.phone_number === 'string') phone = ans.phone_number;
      if (ans.type === 'text' && typeof ans.text === 'string' && !name) name = ans.text;
    }
    return {
      rawEvent: 'multistep_form_response',
      name: name ?? String(payload.name ?? 'Lead Formulário'),
      email,
      phone,
      sourceLabel: 'typeform',
      message: 'Formulário multi-etapas respondido',
    };
  }

  // 2. Resend / Postmark / SendGrid email webhook formats
  const dataObj = (payload.data && typeof payload.data === 'object' ? payload.data : undefined) as Record<string, unknown> | undefined;
  if (rawEventField.startsWith('email.') && dataObj) {
    const toList = Array.isArray(dataObj.to) ? dataObj.to : [];
    const email = typeof toList[0] === 'string' ? toList[0] : typeof dataObj.email === 'string' ? dataObj.email : undefined;
    const bounceObj = dataObj.bounce as Record<string, unknown> | undefined;
    const bounceType = String(bounceObj?.type ?? dataObj.bounce_type ?? '').toLowerCase();
    return {
      rawEvent: rawEventField,
      email,
      name: email ? email.split('@')[0] : undefined,
      sourceLabel: 'resend_email',
      message: `Evento de e-mail: ${rawEventField}`,
      forceHardBounceSuppress: rawEventField.includes('bounce') && bounceType.includes('hard'),
    };
  }

  // 3. Bling / Tiny ERP NF-e payload
  const retorno = (payload.retorno && typeof payload.retorno === 'object' ? payload.retorno : undefined) as Record<string, unknown> | undefined;
  const nfeNode = (payload.notaFiscal ?? payload.nfe ?? retorno?.notasfiscais) as Record<string, unknown> | undefined;
  if (nfeNode || rawEventField.includes('notafiscal') || rawEventField.includes('nfe')) {
    const cliente = ((nfeNode?.cliente ?? payload.cliente ?? payload.contato) && typeof (nfeNode?.cliente ?? payload.cliente ?? payload.contato) === 'object'
      ? (nfeNode?.cliente ?? payload.cliente ?? payload.contato)
      : {}) as Record<string, unknown>;
    return {
      rawEvent: rawEventField || 'ecom.nfe_issued',
      name: String(cliente.nome ?? payload.name ?? 'Cliente NF-e'),
      email: typeof cliente.email === 'string' ? cliente.email : undefined,
      phone: typeof cliente.telefone === 'string' ? cliente.telefone : typeof cliente.celular === 'string' ? cliente.celular : undefined,
      dealValue: Number(nfeNode?.valorNota ?? payload.valor ?? payload.dealValue ?? 0) || undefined,
      sourceLabel: 'bling_tiny_erp',
      message: `NF-e emitida${nfeNode?.numero ? ` #${String(nfeNode.numero)}` : ''}`,
    };
  }

  // 4. Melhor Envio / Correios tracking payload
  const orderTracking = (dataObj?.tracking ?? payload.tracking ?? payload.codigo_rastreio) as string | undefined;
  if (rawEventField.startsWith('order.') && (orderTracking || rawEventField.includes('posted') || rawEventField.includes('delivered') || rawEventField.includes('undelivered'))) {
    const mapped = rawEventField.includes('undelivered') || rawEventField.includes('fail')
      ? 'ecom.delivery_issue'
      : rawEventField.includes('delivered')
        ? 'ecom.delivered'
        : 'ecom.shipped_tracking';
    return {
      rawEvent: mapped,
      name: String(dataObj?.customer_name ?? payload.name ?? 'Cliente Entrega'),
      email: typeof dataObj?.customer_email === 'string' ? dataObj.customer_email : undefined,
      phone: typeof dataObj?.customer_phone === 'string' ? dataObj.customer_phone : undefined,
      sourceLabel: 'melhor_envio',
      message: `Rastreio ${orderTracking ?? rawEventField}`,
    };
  }

  // 5. Asaas native payment webhook (PAYMENT_RECEIVED, PAYMENT_OVERDUE, PAYMENT_REFUNDED)
  if (rawEventField.startsWith('payment_') && payload.payment && typeof payload.payment === 'object') {
    const p = payload.payment as Record<string, unknown>;
    const mapped = rawEventField === 'payment_overdue'
      ? 'dunning_retry'
      : rawEventField === 'payment_refunded'
        ? 'chargeback_dispute'
        : rawEventField === 'payment_received' || rawEventField === 'payment_confirmed'
          ? 'purchase'
          : rawEventField;
    return {
      rawEvent: mapped,
      name: String(p.customerName ?? payload.name ?? 'Cliente Asaas'),
      email: typeof p.customerEmail === 'string' ? p.customerEmail : undefined,
      phone: typeof p.customerPhone === 'string' ? p.customerPhone : undefined,
      dealValue: Number(p.value ?? 0) || undefined,
      sourceLabel: 'asaas',
      message: `Asaas ${rawEventField.toUpperCase()}`,
    };
  }

  // 6. Zendesk / Intercom support ticket payload
  if (payload.ticket && typeof payload.ticket === 'object') {
    const t = payload.ticket as Record<string, unknown>;
    const isEsc = String(t.priority ?? '').toLowerCase() === 'urgent' || rawEventField.includes('escalat');
    return {
      rawEvent: isEsc ? 'support.escalated' : 'support.ticket_open',
      name: String(t.requester_name ?? payload.name ?? 'Cliente Suporte'),
      email: typeof t.requester_email === 'string' ? t.requester_email : undefined,
      sourceLabel: 'zendesk_intercom',
      message: String(t.subject ?? 'Ticket de suporte aberto'),
    };
  }

  return {
    rawEvent: rawEventField,
    forceHardBounceSuppress: rawEventField.includes('hard') && rawEventField.includes('bounce'),
  };
}

function extractCookieId(payload: Record<string, unknown>): string | undefined {
  const raw = payload.cookieId ?? payload.cookie_id ?? payload.visitor_id ?? payload.fbp;
  if (typeof raw === 'string' && raw.trim().length > 0) return raw.trim();
  return undefined;
}

/**
 * Parses real external webhook payloads (Hotmart, Kiwify, WhatsApp Cloud / Evolution API, Meta Lead Ads)
 * into real LeadRecords and FunnelEvents with idempotency keys, cookie stitching, and inbound logs.
 */
export async function processProviderWebhook(
  provider: WebhookProvider,
  funnelId: string,
  payload: Record<string, unknown>,
): Promise<WebhookProcessResult> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) {
    await recordInboundWebhookLog({
      provider,
      funnelId,
      eventKey: `${provider}:not_found`,
      status: 'failed',
      errorMessage: `Funil "${funnelId}" não encontrado.`,
      payloadSummary: JSON.stringify(payload).slice(0, 280),
      rawPayload: payload,
    }).catch(() => undefined);
    throw new Error(`Funil "${funnelId}" não encontrado.`);
  }

  const findNodeByTypes = (types: string[]): string => {
    const found = funnel.nodes.find((n) => types.includes(n.type));
    return found?.id ?? funnel.nodes[0]?.id ?? 'root';
  };

  const cookieId = extractCookieId(payload);
  const summary = JSON.stringify(payload).slice(0, 280);

  try {
    if (provider === 'hotmart') {
      const eventName = String(payload.event ?? payload.status ?? 'PURCHASE_APPROVED').toUpperCase();
      const data = (payload.data && typeof payload.data === 'object' ? payload.data : payload) as Record<string, unknown>;
      const buyer = (data.buyer && typeof data.buyer === 'object' ? data.buyer : {}) as Record<string, unknown>;
      const purchase = (data.purchase && typeof data.purchase === 'object' ? data.purchase : {}) as Record<string, unknown>;
      const priceObj = (purchase.price && typeof purchase.price === 'object' ? purchase.price : {}) as Record<string, unknown>;

      const buyerName = String(buyer.name ?? payload.name ?? 'Comprador Hotmart');
      const buyerEmail = String(buyer.email ?? payload.email ?? '');
      const buyerPhone = String(buyer.checkout_phone ?? payload.phone ?? '');
      const amount = Number(priceObj.value ?? purchase.full_price ?? payload.value ?? 0) || 0;
      const idempotencyKey = extractIdempotencyKey('hotmart', payload, purchase);

      const isAbandon = eventName.includes('CART') || eventName.includes('ABANDON');
      const isApproved = eventName.includes('APPROVED') || eventName.includes('COMPLETE');

      const isRefundOrDispute = eventName.includes('REFUND') || eventName.includes('CHARGEBACK') || eventName.includes('DISPUTE');
      const isBoleto = eventName.includes('BILLET') || eventName.includes('BOLETO');
      const targetNodeId = isRefundOrDispute
        ? findNodeByTypes(['chargeback_dispute', 'refund_chargeback', 'churn_confirmed'])
        : isAbandon
          ? findNodeByTypes(['ecom_cart_recovery', 'checkout_abandon', 'whatsapp_flow', 'checkout'])
          : isApproved
            ? findNodeByTypes(['purchase', 'ecom_delivered', 'thank_you', 'customer_active'])
            : isBoleto
              ? findNodeByTypes(['boleto_status', 'pix_generated', 'checkout'])
              : findNodeByTypes(['checkout', 'payment_link_sent']);

      const res = await createOrUpsertLead(funnelId, {
        name: buyerName,
        email: buyerEmail,
        phone: buyerPhone,
        cookieId,
        idempotencyKey,
        currentNodeId: targetNodeId,
        stageStatus: isApproved ? 'ganho' : 'aguardando_pagamento',
        classification: isApproved ? 'vip' : 'quente',
        owner: isAbandon ? 'Ana · Recuperação' : 'Hotmart Webhook',
        lastMessage: isAbandon ? 'Abandonou carrinho na Hotmart' : `Evento Hotmart: ${eventName}`,
        nextFollowUpAt: isApproved ? null : new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        nextStep: isApproved ? 'Compra aprovada' : 'Iniciar recuperação WhatsApp em 15 min',
        dealValue: amount,
        source: 'hotmart_webhook',
      });

      const isDup = Boolean((res as { duplicate?: boolean } | null)?.duplicate);
      if (!isDup && (isApproved || eventName.includes('REFUND') || eventName.includes('CHARGEBACK'))) {
        const isRef = eventName.includes('REFUND') || eventName.includes('CHARGEBACK');
        recordOrderTransaction({
          externalId: idempotencyKey,
          provider: 'hotmart',
          status: isRef ? 'refunded' : 'paid',
          companyId: funnel.companyId,
          brandId: funnel.brandId,
          funnelId,
          nodeId: targetNodeId,
          customerName: buyerName,
          customerEmail: buyerEmail,
          customerPhone: buyerPhone,
          grossAmount: amount,
        });
        appendAuditLog({
          actorName: 'Hotmart Webhook',
          actorRole: 'webhook',
          action: isRef ? 'order_refunded' : 'order_paid',
          entityType: 'order',
          entityId: idempotencyKey,
          summary: `Hotmart ${eventName}: ${buyerName} (R$ ${amount.toFixed(2)})`,
        });
      }
      await recordInboundWebhookLog({
        provider,
        funnelId,
        eventKey: idempotencyKey ?? `hotmart:${eventName}`,
        status: isDup ? 'duplicate' : 'success',
        payloadSummary: summary,
        rawPayload: payload,
      });

      return {
        provider,
        processed: true,
        duplicate: isDup,
        action: `hotmart:${eventName}`,
        funnel: res!.funnel,
      };
    }

    if (provider === 'kiwify') {
      const orderStatus = String(payload.order_status ?? payload.webhook_event_type ?? 'paid').toLowerCase();
      const customer = (payload.Customer && typeof payload.Customer === 'object'
        ? payload.Customer
        : payload.customer && typeof payload.customer === 'object'
          ? payload.customer
          : {}) as Record<string, unknown>;
      const commissions = (payload.Commissions && typeof payload.Commissions === 'object'
        ? payload.Commissions
        : {}) as Record<string, unknown>;

      const isPaid = orderStatus.includes('paid') || orderStatus.includes('approved');
      const isAbandon = orderStatus.includes('abandon') || orderStatus.includes('waiting_payment');
      const rawCharge = Number(commissions.charge_amount ?? payload.amount ?? payload.value ?? 0) || 0;
      const amount = commissions.charge_amount !== undefined && rawCharge > 0
        ? rawCharge / 100
        : Number(payload.value ?? payload.amount ?? 0) || 0;
      const idempotencyKey = extractIdempotencyKey('kiwify', payload);

      const isRefundKw = orderStatus.includes('refund') || orderStatus.includes('chargeback');
      const isBoletoKw = orderStatus.includes('billet') || orderStatus.includes('boleto');
      const targetNodeId = isRefundKw
        ? findNodeByTypes(['chargeback_dispute', 'refund_chargeback', 'churn_confirmed'])
        : isPaid
          ? findNodeByTypes(['purchase', 'ecom_delivered', 'thank_you', 'customer_active'])
          : isAbandon
            ? findNodeByTypes(['ecom_cart_recovery', 'checkout_abandon', 'whatsapp_flow', 'checkout'])
            : isBoletoKw
              ? findNodeByTypes(['boleto_status', 'pix_generated', 'checkout'])
              : findNodeByTypes(['checkout', 'payment_link_sent']);

      const kiwifyName = String(customer.full_name ?? customer.name ?? payload.name ?? 'Cliente Kiwify');
      const kiwifyEmail = String(customer.email ?? payload.email ?? '');
      const kiwifyPhone = String(customer.mobile ?? payload.phone ?? '');

      const res = await createOrUpsertLead(funnelId, {
        name: kiwifyName,
        email: kiwifyEmail,
        phone: kiwifyPhone,
        cookieId,
        idempotencyKey,
        currentNodeId: targetNodeId,
        stageStatus: isPaid ? 'ganho' : 'aguardando_pagamento',
        classification: 'quente',
        owner: isPaid ? 'Kiwify Webhook' : 'Bruno · Closer WhatsApp',
        lastMessage: `Status Kiwify: ${orderStatus}`,
        nextFollowUpAt: isPaid ? null : new Date(Date.now() + 20 * 60 * 1000).toISOString(),
        nextStep: isPaid ? 'Acesso liberado' : 'Enviar lembrete Pix Kiwify',
        dealValue: amount,
        source: 'kiwify_webhook',
      });

      const isDup = Boolean((res as { duplicate?: boolean } | null)?.duplicate);
      if (!isDup && (isPaid || orderStatus.includes('refund') || orderStatus.includes('chargeback'))) {
        const isRef = orderStatus.includes('refund') || orderStatus.includes('chargeback');
        recordOrderTransaction({
          externalId: idempotencyKey,
          provider: 'kiwify',
          status: isRef ? 'refunded' : 'paid',
          companyId: funnel.companyId,
          brandId: funnel.brandId,
          funnelId,
          nodeId: targetNodeId,
          customerName: kiwifyName,
          customerEmail: kiwifyEmail,
          customerPhone: kiwifyPhone,
          grossAmount: amount,
        });
        appendAuditLog({
          actorName: 'Kiwify Webhook',
          actorRole: 'webhook',
          action: isRef ? 'order_refunded' : 'order_paid',
          entityType: 'order',
          entityId: idempotencyKey,
          summary: `Kiwify ${orderStatus}: ${kiwifyName} (R$ ${amount.toFixed(2)})`,
        });
      }
      await recordInboundWebhookLog({
        provider,
        funnelId,
        eventKey: idempotencyKey ?? `kiwify:${orderStatus}`,
        status: isDup ? 'duplicate' : 'success',
        payloadSummary: summary,
        rawPayload: payload,
      });

      return {
        provider,
        processed: true,
        duplicate: isDup,
        action: `kiwify:${orderStatus}`,
        funnel: res!.funnel,
      };
    }

    if (provider === 'whatsapp') {
      const contactName = String(payload.pushName ?? payload.name ?? 'Contato WhatsApp');
      const phone = String(payload.from ?? payload.remoteJid ?? payload.phone ?? '').replace('@s.whatsapp.net', '');
      const messageText = String(payload.message ?? payload.text ?? payload.body ?? 'Respondeu no WhatsApp');
      const idempotencyKey = extractIdempotencyKey('whatsapp', payload);

      const isHotIntent = /quero|pix|link|comprar|pagar|boleto|preço|valor/i.test(messageText);
      const targetNodeId = findNodeByTypes([
        'meta_ctwa',
        'whatsapp_flow',
        'ai_chat_agent',
        'social_seller_qualify',
        'whatsapp_blast',
        'sdr_call',
      ]);

      const window24h = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const followUp = new Date(Date.now() + (isHotIntent ? 15 : 60) * 60 * 1000).toISOString();

      const res = await createOrUpsertLead(funnelId, {
        name: contactName,
        phone,
        cookieId,
        idempotencyKey,
        currentNodeId: targetNodeId,
        stageStatus: 'em_conversa',
        classification: isHotIntent ? 'quente' : 'morno',
        owner: 'Atendimento WhatsApp',
        lastMessage: messageText,
        whatsappWindowExpiresAt: window24h,
        nextFollowUpAt: followUp,
        nextStep: isHotIntent ? 'Enviar link de pagamento imediato (intenção alta)' : 'Responder dúvida dentro da janela 24h',
        dealValue: Number(payload.dealValue ?? 0) || 0,
        source: 'whatsapp_webhook',
      });

      const isDup = Boolean((res as { duplicate?: boolean } | null)?.duplicate);
      await recordInboundWebhookLog({
        provider,
        funnelId,
        eventKey: idempotencyKey ?? 'whatsapp:message_in',
        status: isDup ? 'duplicate' : 'success',
        payloadSummary: summary,
        rawPayload: payload,
      });

      return {
        provider,
        processed: true,
        duplicate: isDup,
        action: 'whatsapp:window_24h_renewed',
        funnel: res!.funnel,
      };
    }

    if (provider === 'stripe') {
      const eventType = String(payload.type ?? 'checkout.session.completed').toLowerCase();
      const dataObj =
        payload.data && typeof payload.data === 'object'
          ? ((payload.data as Record<string, unknown>).object as Record<string, unknown> | undefined) ?? {}
          : payload;
      const custDetails =
        dataObj.customer_details && typeof dataObj.customer_details === 'object'
          ? (dataObj.customer_details as Record<string, unknown>)
          : {};
      const email = String(custDetails.email ?? dataObj.receipt_email ?? dataObj.customer_email ?? '');
      const buyerName = String(custDetails.name ?? dataObj.name ?? 'Cliente Stripe');
      const phone = String(custDetails.phone ?? '');
      const amountCents = Number(dataObj.amount_total ?? dataObj.amount_received ?? dataObj.amount ?? 0);
      const amount = amountCents > 0 ? amountCents / 100 : Number(payload.dealValue ?? 0);
      const idempotencyKey = extractIdempotencyKey('stripe', payload, dataObj);

      const isRefund = eventType.includes('refund') || eventType.includes('dispute');
      const isFailed = eventType.includes('failed') || eventType.includes('expired');
      const isApproved =
        !isRefund &&
        !isFailed &&
        (eventType.includes('completed') || eventType.includes('succeeded') || eventType.includes('paid'));

      const isSubUpgrade = eventType.includes('subscription.updated');
      const isCanceled = eventType.includes('subscription.deleted') || eventType.includes('canceled');
      const targetNodeId = isRefund
        ? findNodeByTypes(['chargeback_dispute', 'refund_chargeback', 'churn_confirmed'])
        : isCanceled
          ? findNodeByTypes(['churn_confirmed', 'churn_request', 'refund_chargeback'])
          : isFailed
            ? findNodeByTypes(['dunning_retry', 'card_declined', 'ecom_cart_recovery', 'checkout_abandon', 'checkout'])
            : isSubUpgrade
              ? findNodeByTypes(['saas_plan_upgrade', 'subscription_mrr', 'purchase'])
              : findNodeByTypes(['purchase', 'partial_payment', 'subscription_mrr', 'thank_you']);

      const res = await createOrUpsertLead(funnelId, {
        name: buyerName,
        email,
        phone,
        cookieId,
        idempotencyKey,
        currentNodeId: targetNodeId,
        stageStatus: isApproved ? 'ganho' : isRefund ? 'perdido' : 'aguardando_pagamento',
        classification: isApproved ? 'vip' : isRefund ? 'frio' : 'quente',
        owner: 'Checkout Stripe',
        lastMessage: isApproved
          ? `Pagamento Stripe aprovado (${eventType})`
          : isRefund
            ? `Estorno/disputa Stripe (${eventType})`
            : `Evento Stripe (${eventType})`,
        nextStep: isApproved
          ? 'Liberar acesso e onboarding'
          : isRefund
            ? 'Verificar motivo do estorno'
            : 'Acionar recuperação de pagamento',
        dealValue: amount,
        source: 'stripe_webhook',
      });

      const isDup = Boolean((res as { duplicate?: boolean } | null)?.duplicate);
      if (!isDup && (isApproved || isRefund)) {
        recordOrderTransaction({
          externalId: idempotencyKey,
          provider: 'stripe',
          status: isRefund ? 'refunded' : 'paid',
          companyId: funnel.companyId,
          brandId: funnel.brandId,
          funnelId,
          nodeId: targetNodeId,
          customerName: buyerName,
          customerEmail: email,
          customerPhone: phone,
          grossAmount: amount,
        });
        appendAuditLog({
          actorName: 'Stripe Webhook',
          actorRole: 'webhook',
          action: isRefund ? 'order_refunded' : 'order_paid',
          entityType: 'order',
          entityId: idempotencyKey,
          summary: `Stripe ${eventType}: ${buyerName} (R$ ${amount.toFixed(2)})`,
        });
      }
      await recordInboundWebhookLog({
        provider,
        funnelId,
        eventKey: idempotencyKey ?? `stripe:${eventType}`,
        status: isDup ? 'duplicate' : 'success',
        payloadSummary: summary,
        rawPayload: payload,
      });

      return {
        provider,
        processed: true,
        duplicate: isDup,
        action: `stripe:${eventType}`,
        funnel: res!.funnel,
      };
    }

    // Native third-party adapter normalization + collision-free semantic event routing
    const normalized = normalizeNativeWebhookPayload(payload);
    const rawEvent = normalized.rawEvent;
    const matchedRoute = resolveSemanticWebhookRoute(rawEvent);

    const targetNodeId = matchedRoute
      ? findNodeByTypes(matchedRoute.nodeTypes)
      : rawEvent === 'multistep_form_response'
        ? findNodeByTypes(['multistep_form', 'form_submit', 'optin'])
        : rawEvent === 'purchase'
          ? findNodeByTypes(['purchase', 'thank_you', 'customer_active'])
          : rawEvent === 'chargeback_dispute'
            ? findNodeByTypes(['chargeback_dispute', 'refund_chargeback', 'churn_confirmed'])
            : provider === 'meta_leads'
              ? findNodeByTypes([
                  'meta_lead_ads',
                  'meta_ctd',
                  'ig_comment_keyword',
                  'ig_dm_manual',
                  'manychat_dm',
                  'optin',
                  'form_submit',
                  'multistep_form',
                  'interactive_simulator',
                  'application',
                  'whatsapp_flow',
                ])
              : findNodeByTypes([
                  'webhook_source',
                  'capi_server_event',
                  'pixel_browser_event',
                  'optin',
                  'form_submit',
                  'multistep_form',
                  'interactive_simulator',
                  'application',
                  'whatsapp_flow',
                  'ai_chat_agent',
                ]);
    const idempotencyKey = extractIdempotencyKey(provider, payload);
    const leadEmail = normalized.email ?? String(payload.email ?? '');
    const leadPhone = normalized.phone ?? String(payload.phone ?? payload.phone_number ?? '');
    const shouldSuppressLgpd = Boolean(matchedRoute?.lgpdSuppress || normalized.forceHardBounceSuppress);

    if (shouldSuppressLgpd && (leadEmail.trim() || leadPhone.trim())) {
      await addSuppressionEntry({
        brandId: funnel.brandId,
        email: leadEmail.trim() || undefined,
        phone: leadPhone.trim() || undefined,
        reason: normalized.forceHardBounceSuppress
          ? `Hard bounce automático via webhook (${rawEvent})`
          : `Opt-out / supressão automática via webhook (${rawEvent || matchedRoute?.actionTag})`,
        legalBasis: 'consentimento',
        sourceFunnelId: funnelId,
      });
    }

    const res = await createOrUpsertLead(funnelId, {
      name: normalized.name ?? String(payload.name ?? payload.full_name ?? 'Novo Lead API'),
      email: leadEmail,
      phone: leadPhone,
      cookieId,
      idempotencyKey,
      currentNodeId: targetNodeId,
      stageStatus: shouldSuppressLgpd ? 'perdido' : (matchedRoute?.stageStatus ?? (rawEvent === 'purchase' ? 'ganho' : 'novo')),
      classification: shouldSuppressLgpd
        ? 'frio'
        : ((payload.classification as 'quente' | 'vip' | 'morno' | 'frio') ??
            matchedRoute?.classification ??
            (rawEvent === 'purchase' ? 'vip' : 'quente')),
      owner: String(payload.owner ?? 'SDR Entrada'),
      utmSource: String(payload.utm_source ?? normalized.sourceLabel ?? provider),
      utmCampaign: payload.utm_campaign ? String(payload.utm_campaign) : undefined,
      lastMessage: String(
        normalized.message ??
          payload.message ??
          (matchedRoute ? `Evento ${rawEvent} → ${matchedRoute.actionTag}` : 'Entrou via Webhook'),
      ),
      nextFollowUpAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      nextStep: String(payload.nextStep ?? 'Primeiro contato em até 30 min'),
      dealValue: normalized.dealValue ?? Number(payload.dealValue ?? 0),
      source: `${normalized.sourceLabel ?? provider}_webhook`,
    });

    const isDup = Boolean((res as { duplicate?: boolean } | null)?.duplicate);
    const actionLabel = matchedRoute
      ? `${provider}:${matchedRoute.actionTag}`
      : normalized.sourceLabel
        ? `${normalized.sourceLabel}:${rawEvent || 'event'}`
        : `${provider}:lead_created`;
    await recordInboundWebhookLog({
      provider,
      funnelId,
      eventKey: idempotencyKey ?? actionLabel,
      status: isDup ? 'duplicate' : 'success',
      payloadSummary: summary,
      rawPayload: payload,
    });

    return {
      provider,
      processed: true,
      duplicate: isDup,
      action: actionLabel,
      funnel: res!.funnel,
    };
  } catch (err) {
    await recordInboundWebhookLog({
      provider,
      funnelId,
      eventKey: `${provider}:error`,
      status: 'failed',
      errorMessage: err instanceof Error ? err.message : 'Erro desconhecido ao processar webhook.',
      payloadSummary: summary,
      rawPayload: payload,
    }).catch(() => undefined);
    throw err;
  }
}
