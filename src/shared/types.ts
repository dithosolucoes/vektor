import {
  EXTENDED_NODE_CATALOG,
  EXTENDED_PALETTE_GROUPS,
} from './extendedNodeCatalog.ts';
import type { ExtendedNodeTypeId } from './extendedNodeTypes.ts';

export type NodeCategory = 'traffic' | 'page' | 'action' | 'sales';

export type NodeTypeId =
  // Disparo WhatsApp & Ciclo Completo Conversacional
  | 'audience_segment'
  | 'whatsapp_blast'
  | 'whatsapp_group'
  | 'whatsapp_flow'
  | 'wa_read'
  | 'wa_link_click'
  | 'wa_reply'
  | 'wa_no_reply'
  | 'delivery_failed'
  | 'opt_out'
  | 'pix_generated'
  | 'assisted_sale'
  | 'pix_expired'
  // Fontes de Tráfego & Mensageria
  | 'meta_ads'
  | 'manychat_dm'
  | 'direct_social'
  | 'influencer_collab'
  | 'native_ads'
  | 'qr_offline'
  | 'google_ads'
  | 'tiktok_ads'
  | 'youtube_ads'
  | 'seo_organic'
  | 'email_blast'
  | 'email_sequence'
  | 'email_resend_unopened'
  | 'sms_push'
  | 'voice_drop'
  | 'affiliate'
  | 'webhook_source'
  // Páginas & Ofertas
  | 'optin'
  | 'presell'
  | 'quiz_interactive'
  | 'vsl'
  | 'landing'
  | 'vip_group_page'
  | 'calendar_booking'
  | 'ecommerce_cart'
  | 'webinar_reg'
  | 'webinar_live'
  | 'checkout'
  | 'order_bump'
  | 'upsell'
  | 'downsell'
  | 'thank_you'
  | 'members_area'
  | 'application'
  // Ações, Condições, Eventos & Resultados
  | 'condition_if'
  | 'split_ab'
  | 'wait_delay'
  | 'form_submit'
  | 'add_to_cart'
  | 'checkout_abandon'
  | 'card_declined'
  | 'video_retention'
  | 'crm_tag'
  | 'webhook_out'
  | 'purchase'
  | 'subscription_mrr'
  | 'refund_chargeback'
  | 'lead_lost'
  // Comercial / High-Ticket
  | 'sdr_call'
  | 'closer_meeting'
  | 'no_show'
  | 'proposal'
  | 'contract_won'
  // Ciclo de Vida do Lead (Lifecycle / CRM)
  | 'lead_anonymous'
  | 'lead_cold'
  | 'lead_engaged'
  | 'lead_mql'
  | 'lead_sql'
  | 'lead_opportunity'
  | 'customer_active'
  | 'customer_vip'
  | 'lead_dormant'
  // Reações & Micro-Interações (WhatsApp, E-mail, Direct)
  | 'msg_sent'
  | 'msg_delivered'
  | 'msg_audio_media'
  | 'msg_emoji_positive'
  | 'msg_saved_contact'
  | 'msg_typing'
  | 'msg_ask_later'
  | 'msg_objection'
  | 'msg_blocked'
  | 'msg_spam'
  // Estados Financeiros & Carrinho Extras
  | 'subscription_overdue'
  // Estados Comerciais & Atendimento Extras
  | 'support_queue'
  | 'meeting_showup'
  | 'followup_active'
  // Lógica, Score & Gatilhos de Produto/Oferta
  | 'score_trigger'
  | 'offer_lot_change'
  | 'offer_sold_out'
  | 'coupon_expired'
  | 'plan_downgrade'
  // Automação Ativa (Maestro) — Blocos Lego opcionais (Rascunho / Ligado)
  | 'auto_trigger'
  | 'auto_wait'
  | 'auto_condition'
  | 'auto_action'
  // 158 nós estendidos de mercado (12 domínios)
  | ExtendedNodeTypeId;

export interface NodeMetrics {
  visitors: number;
  conversions: number;
  conversionRate: number;
  cost: number;
  revenue: number;
  avgTicket?: number;
  openRate?: number;
  clickRate?: number;
  deliveryRate?: number;
  bounceRate?: number;
  optOutRate?: number;
}

export interface WhatsAppNodeConfig {
  exactMessage: string;
  customerCondition: string;
  owner: string;
  window24hActive: boolean;
  followUpDeadlineHours: number;
  nextStep: string;
}

export interface TrafficNodeConfig {
  utmSource?: string;
  utmCampaign?: string;
  cpc?: number;
  ctr?: number;
}

export type EdgePort = 'top' | 'right' | 'bottom' | 'left';
export type EdgeKind = 'default' | 'positive' | 'negative' | 'recovery';

export interface NodeThemeConfig {
  emailSubject?: string;
  delayHours?: number;
  showRate?: number;
  callDurationMin?: number;
  webhookEndpoint?: string;
  splitRatioA?: number;
  conditionExpr?: string;
}

export type AutomationTriggerEvent =
  | 'pix_pending'
  | 'checkout_abandon'
  | 'lead_no_reply'
  | 'sla_overdue'
  | 'conversion_below'
  | 'purchase_approved'
  | 'webhook_received';

export type AutomationConditionKind = 'not_paid' | 'no_reply' | 'sla_overdue' | 'always';

export type AutomationActionKind =
  | 'whatsapp_message'
  | 'webhook_post'
  | 'sla_alert'
  | 'advance_lead';

export interface NodeAutomationConfig {
  /** false = Rascunho (só desenho, não dispara nada); true = Ligado no Maestro */
  enabled: boolean;
  triggerEvent?: AutomationTriggerEvent;
  thresholdPercent?: number;
  waitMinutes?: number;
  conditionKind?: AutomationConditionKind;
  actionKind?: AutomationActionKind;
  message?: string;
  webhookUrl?: string;
  targetNodeId?: string;
  lastTriggeredAt?: string;
}

export const AUTOMATION_TRIGGER_LABELS: Record<AutomationTriggerEvent, string> = {
  pix_pending: 'Gerou Pix e não pagou',
  checkout_abandon: 'Abandonou checkout',
  lead_no_reply: 'Lead ficou sem responder',
  sla_overdue: 'SLA do comercial atrasou',
  conversion_below: 'Conversão caiu abaixo de X%',
  purchase_approved: 'Compra aprovada',
  webhook_received: 'Evento externo (Webhook)',
};

export const AUTOMATION_CONDITION_LABELS: Record<AutomationConditionKind, string> = {
  not_paid: 'Ainda não pagou',
  no_reply: 'Ainda não respondeu',
  sla_overdue: 'SLA está atrasado',
  always: 'Sempre continuar',
};

export const AUTOMATION_ACTION_LABELS: Record<AutomationActionKind, string> = {
  whatsapp_message: 'Enviar WhatsApp',
  webhook_post: 'Chamar n8n / Make (Webhook)',
  sla_alert: 'Alertar equipe (SLA)',
  advance_lead: 'Mover lead de etapa',
};

export function isAutomationNodeType(type: NodeTypeId): boolean {
  return (
    type === 'auto_trigger' ||
    type === 'auto_wait' ||
    type === 'auto_condition' ||
    type === 'auto_action'
  );
}

export interface NodeOpsRules {
  phase?: string;
  criteria?: string;
  qaGate?: string;
  thinker?: string;
  example?: string;
  checklist?: string[];
}

export interface NodeSubflow {
  nodes: FunnelNode[];
  edges: FunnelEdge[];
  zones?: FunnelZone[];
}

export interface NodeCreativeItem {
  id: string;
  name: string;
  hook: string;
  format: 'video' | 'image' | 'carousel' | 'audio' | 'text';
  url?: string;
  assetPath?: string;
  status: 'ativo' | 'pausado' | 'vencedor' | 'perdedor';
  ctr?: number;
  notes?: string;
}

export interface NodeScriptItem {
  id: string;
  title: string;
  channel: 'whatsapp' | 'email' | 'sdr' | 'closer' | 'vsl';
  content: string;
  filePath?: string;
  conversionNote?: string;
}

export interface NodeTestHistoryItem {
  id: string;
  hypothesis: string;
  variantA: string;
  variantB: string;
  result: 'vencedor_b' | 'vencedor_a' | 'empate' | 'em_teste';
  metricDelta: string;
  decidedAt: string;
}

export interface NodeExecutionDossier {
  pageUrl?: string;
  creatives: NodeCreativeItem[];
  scripts: NodeScriptItem[];
  testHistory: NodeTestHistoryItem[];
  notes?: string;
  updatedAt: string;
}

export type FunnelAssetKind =
  | 'image'
  | 'video'
  | 'audio'
  | 'pdf'
  | 'html'
  | 'text'
  | 'document'
  | 'archive'
  | 'other';

export interface FunnelAssetRecord {
  id: string;
  funnelId: string;
  nodeId?: string;
  label: string;
  originalName: string;
  relativePath: string;
  folder: string;
  ext: string;
  mimeType: string;
  kind: FunnelAssetKind;
  sizeBytes: number;
  inlineSafe: boolean;
  isCover?: boolean;
  notes?: string;
  createdAt: string;
}

export type FunnelOwnerEntityType =
  | 'company'
  | 'brand'
  | 'product'
  | 'funnel'
  | 'zone'
  | 'node'
  | 'variation'
  | 'brain_item'
  | 'task'
  | 'goal'
  | 'creative'
  | 'script'
  | 'test'
  | 'asset';

export const FUNNEL_OWNER_ENTITY_LABELS: Record<FunnelOwnerEntityType, string> = {
  company: 'Empresa',
  brand: 'Marca',
  product: 'Produto',
  funnel: 'Funil',
  zone: 'Fase / Zona',
  node: 'Etapa / Card',
  variation: 'Variação A/B',
  brain_item: 'Item do Cérebro',
  task: 'Tarefa',
  goal: 'Meta / OKR',
  creative: 'Criativo',
  script: 'Script / Copy',
  test: 'Teste',
  asset: 'Arquivo / Asset',
};

export type FunnelMetricSyncMode = 'manual' | 'rollup';
export type SubfunnelRelationMode = 'owned' | 'linked';

export interface FunnelInterfacePort {
  id: string;
  direction: 'in' | 'out';
  label: string;
  nodeId?: string;
  targetEdgeLabel?: string;
}

export interface FunnelNode {
  id: string;
  type: NodeTypeId;
  category: NodeCategory;
  label: string;
  subtitle?: string;
  url?: string;
  x: number;
  y: number;
  metrics: NodeMetrics;
  externalSource?: string;
  whatsappConfig?: WhatsAppNodeConfig;
  trafficConfig?: TrafficNodeConfig;
  themeConfig?: NodeThemeConfig;
  opsRules?: NodeOpsRules;
  subflow?: NodeSubflow;
  productId?: string;
  dossier?: NodeExecutionDossier;
  coverAssetId?: string;
  media?: string;
  childFunnelId?: string;
  childFunnelRelation?: SubfunnelRelationMode;
  childFunnelSyncMode?: FunnelMetricSyncMode;
  offerState?: OfferStateConfig;
  slaConfig?: NodeSlaConfig;
  automationConfig?: NodeAutomationConfig;
  nodeSpec?: Record<string, string | number | boolean>;
  confidence?: NodeConfidenceLevel;
  confidenceNote?: string;
}

export type NodeConfidenceLevel = 'fact' | 'estimate' | 'hypothesis' | 'pending';

export const NODE_CONFIDENCE_LABELS: Record<NodeConfidenceLevel, string> = {
  fact: 'Fato',
  estimate: 'Estimativa',
  hypothesis: 'Hipótese',
  pending: 'Pendente',
};

export const NODE_CONFIDENCE_DESCRIPTIONS: Record<NodeConfidenceLevel, string> = {
  fact: 'Dado ou evidência comprovada.',
  estimate: 'Projeção ou referência calculada.',
  hypothesis: 'Proposta aguardando validação ou OK.',
  pending: 'Falta acesso, arquivo ou confirmação.',
};

export type FunnelExecutiveStatus = 'diagnostico' | 'em_revisao' | 'em_execucao';

export const FUNNEL_EXECUTIVE_STATUS_LABELS: Record<FunnelExecutiveStatus, string> = {
  diagnostico: 'Em diagnóstico',
  em_revisao: 'Em aprovação',
  em_execucao: 'Em execução',
};

export interface ExecutivePriorityItem {
  id: string;
  title: string;
  owner?: string;
  dueDate?: string;
  impact?: string;
  done?: boolean;
}

export interface FunnelExecutiveBrief {
  projectStatus: FunnelExecutiveStatus;
  headline?: string;
  findings: string[];
  risks: string[];
  priorities: ExecutivePriorityItem[];
  missingInputs: string[];
  updatedAt: string;
}

export type OfferStatus =
  | 'draft'
  | 'active'
  | 'lot_1'
  | 'lot_2'
  | 'lot_3'
  | 'promo'
  | 'paused'
  | 'sold_out'
  | 'closed_cart'
  | 'upsell_active';

export type OfferFallbackAction =
  | 'none'
  | 'waitlist'
  | 'downsell'
  | 'redirect_offer'
  | 'notify_sales';

export interface OfferStateConfig {
  status: OfferStatus;
  priceLabel?: string;
  couponCode?: string;
  spotsRemaining?: number;
  fallbackAction?: OfferFallbackAction;
  fallbackNote?: string;
}

export const OFFER_STATUS_LABELS: Record<OfferStatus, string> = {
  draft: 'Rascunho',
  active: 'Ativa',
  lot_1: 'Lote 1',
  lot_2: 'Lote 2',
  lot_3: 'Lote 3',
  promo: 'Promoção',
  paused: 'Pausada',
  sold_out: 'Esgotada',
  closed_cart: 'Carrinho Fechado',
  upsell_active: 'Upsell Ativo',
};

export const OFFER_FALLBACK_LABELS: Record<OfferFallbackAction, string> = {
  none: 'Nenhum Plano B',
  waitlist: 'Lista de espera',
  downsell: 'Oferecer Downsell',
  redirect_offer: 'Redirecionar oferta',
  notify_sales: 'Acionar comercial',
};

export interface NodeSlaConfig {
  maxMinutes: number;
  alertEnabled: boolean;
  owner?: string;
  advanceCriteria?: string;
  playbookScript?: string;
}

export const SLA_PRESETS: Array<{ label: string; minutes: number }> = [
  { label: '15m', minutes: 15 },
  { label: '1h', minutes: 60 },
  { label: '2h', minutes: 120 },
  { label: '6h', minutes: 360 },
  { label: '24h', minutes: 1440 },
  { label: '48h', minutes: 2880 },
];

export interface FunnelEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  conversionRate: number;
  volume: number;
  splitWeight?: number;
  sourcePort?: EdgePort;
  targetPort?: EdgePort;
  edgeKind?: EdgeKind;
}

export type LeadClassification = 'quente' | 'vip' | 'morno' | 'frio';
export type LeadStageStatus =
  | 'novo'
  | 'em_conversa'
  | 'qualificado'
  | 'aguardando_pagamento'
  | 'ganho'
  | 'perdido';

export interface LeadMessageEntry {
  id: string;
  direction: 'inbound' | 'outbound' | 'system';
  text: string;
  sender: string;
  channel: 'whatsapp' | 'email' | 'sms' | 'system';
  templateName?: string;
  createdAt: string;
}

export type LegalBasisType = 'consentimento' | 'execucao_contrato' | 'legitimo_interesse' | 'obrigacao_legal';

export const LEGAL_BASIS_LABELS: Record<LegalBasisType, string> = {
  consentimento: 'Consentimento (Opt-in)',
  execucao_contrato: 'Execução de Contrato',
  legitimo_interesse: 'Legítimo Interesse',
  obrigacao_legal: 'Obrigação Legal',
};

export interface LeadTouchpoint {
  id: string;
  type: 'ad_click' | 'page_view' | 'form_submit' | 'whatsapp_reply' | 'checkout' | 'purchase' | 'refund' | 'opt_out' | 'manual';
  label: string;
  source?: string;
  utmCampaign?: string;
  cookieId?: string;
  nodeId?: string;
  value?: number;
  createdAt: string;
}

export interface LeadRecord {
  id: string;
  funnelId: string;
  currentNodeId: string;
  name: string;
  phone: string;
  email: string;
  stageStatus: LeadStageStatus;
  classification: LeadClassification;
  owner: string;
  utmSource?: string;
  utmCampaign?: string;
  cookieId?: string;
  identityAliases?: string[];
  touchpoints?: LeadTouchpoint[];
  legalBasis?: LegalBasisType;
  consentedAt?: string;
  optedOut?: boolean;
  optedOutAt?: string;
  anonymized?: boolean;
  anonymizedAt?: string;
  lastMessage?: string;
  messages?: LeadMessageEntry[];
  whatsappWindowExpiresAt?: string | null;
  nextFollowUpAt?: string | null;
  nextStep: string;
  dealValue: number;
  source: string;
  createdAt: string;
  updatedAt: string;
}

export interface AbTestStatsInput {
  visitorsA: number;
  conversionsA: number;
  visitorsB: number;
  conversionsB: number;
  mdePct?: number;
}

export interface FunnelVariation {
  id: string;
  funnelId: string;
  name: string;
  hypothesis: string;
  bottleneckDetected: string;
  isActive: boolean;
  source: 'ai_suggested' | 'manual' | 'mcp';
  expectedLiftPct: number;
  projectedRevenueDelta: number;
  projectedConversionRate: number;
  changesSummary: string[];
  abStats?: AbTestStatsInput;
  nodes: FunnelNode[];
  edges: FunnelEdge[];
  createdAt: string;
}

export interface FunnelEventRecord {
  id: string;
  funnelId: string;
  nodeId: string;
  leadId?: string;
  sessionId?: string;
  cookieId?: string;
  idempotencyKey?: string;
  identityKey?: string;
  unattributed?: boolean;
  reconciledAt?: string;
  receivedLate?: boolean;
  eventType:
    | 'page_view'
    | 'lead'
    | 'purchase'
    | 'dispatch_sent'
    | 'dispatch_open'
    | 'dispatch_click'
    | 'whatsapp_reply'
    | 'call_booked';
  value: number;
  quantity: number;
  source: string;
  utmSource?: string;
  utmCampaign?: string;
  createdAt: string;
}

export type DateRangePeriod = 'today' | '7d' | '30d' | 'all';
export type AttributionModel = 'proportional' | 'first_touch' | 'last_touch';
export type FunnelCategory = 'trafego' | 'disparo' | 'lancamento' | 'perpetuo' | 'high_ticket' | 'ecommerce';
export type FunnelStatus = 'ativo' | 'rascunho' | 'pausado';
export type FunnelMode = 'live' | 'simulate';

export interface FunnelZone {
  id: string;
  label: string;
  color: 'slate' | 'blue' | 'emerald' | 'amber' | 'indigo';
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FunnelDocumentRecord {
  id: string;
  title: string;
  kind: 'doc' | 'json' | 'pipeline_sync';
  content: string;
  summary: string;
  appliedChanges?: string[];
  createdAt: string;
}

export interface FunnelVersionRecord {
  id: string;
  versionNumber: number;
  label: string;
  source: 'import_json' | 'manual_save' | 'ai_optimize' | 'ai_doc_patch' | 'restore';
  summary: string;
  reasons?: string[];
  nodes: FunnelNode[];
  edges: FunnelEdge[];
  zones?: FunnelZone[];
  mode: FunnelMode;
  createdAt: string;
}

export type ValueLadderRole =
  | 'lead_magnet'
  | 'entry'
  | 'order_bump'
  | 'core'
  | 'upsell'
  | 'downsell'
  | 'recurring'
  | 'high_ticket';

export const VALUE_LADDER_ROLE_ORDER: ValueLadderRole[] = [
  'lead_magnet',
  'entry',
  'order_bump',
  'core',
  'upsell',
  'downsell',
  'recurring',
  'high_ticket',
];

export const VALUE_LADDER_ROLE_LABELS: Record<ValueLadderRole, string> = {
  lead_magnet: 'Isca Digital',
  entry: 'Entrada / Tripwire',
  order_bump: 'Order Bump',
  core: 'Produto Core',
  upsell: 'Upsell (OTO)',
  downsell: 'Downsell',
  recurring: 'Recorrência / MRR',
  high_ticket: 'High-Ticket / Mentoria',
};

export type BrandPlaybookCategory = 'oferta' | 'disparo' | 'comercial' | 'qa' | 'geral';

export const BRAND_PLAYBOOK_CATEGORY_LABELS: Record<BrandPlaybookCategory, string> = {
  oferta: 'Oferta & Copy',
  disparo: 'Disparo & WhatsApp',
  comercial: 'Comercial & Script',
  qa: 'Regras & QA',
  geral: 'Diretrizes Gerais',
};

export interface BrandPlaybookRecord {
  id: string;
  title: string;
  category: BrandPlaybookCategory;
  content: string;
  updatedAt: string;
}

export interface CompanyRecord {
  id: string;
  name: string;
  segment?: string;
  cnpj?: string;
  website?: string;
  color?: string;
  ownerRoster?: string[];
  childFunnelId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BrandRecord {
  id: string;
  companyId: string;
  name: string;
  positioning?: string;
  toneOfVoice?: string;
  website?: string;
  ownerRoster?: string[];
  playbooks?: BrandPlaybookRecord[];
  childFunnelId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductRecord {
  id: string;
  companyId: string;
  brandId: string;
  name: string;
  role: ValueLadderRole;
  avgTicket: number;
  unitCost?: number;
  platform?: string;
  checkoutUrl?: string;
  description?: string;
  status: 'ativo' | 'rascunho' | 'arquivado';
  childFunnelId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FunnelPublishedSnapshot {
  versionNumber: number;
  label: string;
  nodes: FunnelNode[];
  edges: FunnelEdge[];
  zones?: FunnelZone[];
  mode: FunnelMode;
  publishedAt: string;
  publishedBy: string;
  note?: string;
}

export interface SuppressionEntry {
  id: string;
  brandId?: string;
  email?: string;
  phone?: string;
  reason: string;
  legalBasis: LegalBasisType;
  sourceFunnelId?: string;
  createdAt: string;
}

export type AlertEventType =
  | 'delivery_fail_high'
  | 'window_24h_expiring'
  | 'roas_below_breakeven'
  | 'hot_lead_sla'
  | 'funnel_published'
  | 'unattributed_purchase';

export const ALERT_EVENT_LABELS: Record<AlertEventType, string> = {
  delivery_fail_high: 'Falha de entrega > 8%',
  window_24h_expiring: 'Janelas 24h vencendo',
  roas_below_breakeven: 'ROAS abaixo do break-even',
  hot_lead_sla: 'SLA de lead quente atrasado',
  funnel_published: 'Funil publicado (Rascunho -> No Ar)',
  unattributed_purchase: 'Compra sem origem detectada',
};

export interface OutboundWebhookRule {
  id: string;
  name: string;
  url: string;
  brandId?: string;
  events: AlertEventType[];
  active: boolean;
  secretHeader?: string;
  lastTriggeredAt?: string | null;
  createdAt: string;
}

export interface WebhookDeliveryLog {
  id: string;
  direction: 'inbound' | 'outbound';
  provider: string;
  funnelId?: string;
  ruleId?: string;
  targetUrl?: string;
  eventKey?: string;
  status: 'success' | 'failed' | 'duplicate' | 'reconciled' | 'blocked_lgpd';
  httpStatus?: number;
  attempts: number;
  payloadSummary: string;
  errorMessage?: string;
  rawPayload?: Record<string, unknown>;
  createdAt: string;
  lastAttemptAt: string;
}

export interface AuditLogEntry {
  id: string;
  funnelId?: string;
  actor: string;
  action: string;
  summary: string;
  createdAt: string;
}

export interface Funnel {
  id: string;
  name: string;
  description: string;
  category: FunnelCategory;
  status: FunnelStatus;
  mode: FunnelMode;
  currency: 'BRL' | 'USD';
  companyId?: string;
  brandId?: string;
  parentFunnelId?: string;
  ownerEntityType?: FunnelOwnerEntityType;
  ownerEntityId?: string;
  ownerEntityLabel?: string;
  isSubfunnel?: boolean;
  interfacePorts?: FunnelInterfacePort[];
  metricSyncMode?: FunnelMetricSyncMode;
  subfunnelLinks?: Record<string, string>;
  nodes: FunnelNode[];
  edges: FunnelEdge[];
  leads: LeadRecord[];
  variations: FunnelVariation[];
  zones?: FunnelZone[];
  ownerRoster?: string[];
  documents?: FunnelDocumentRecord[];
  versions?: FunnelVersionRecord[];
  activeVersionId?: string;
  publishedSnapshot?: FunnelPublishedSnapshot;
  hasUnpublishedChanges?: boolean;
  publishedAt?: string;
  publishedBy?: string;
  executiveBrief?: FunnelExecutiveBrief;
  recentEvents?: FunnelEventRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface ApiKeyRecord {
  id: string;
  name: string;
  prefix: string;
  maskedKey: string;
  scopes: string[];
  lastUsedAt: string | null;
  createdAt: string;
}

export interface NodeCatalogItem {
  type: NodeTypeId;
  category: NodeCategory;
  label: string;
  shortDesc: string;
  defaultConversionRate: number;
  isDispatch?: boolean;
  isRevenue?: boolean;
  isWhatsApp?: boolean;
}

export const NODE_CATALOG: NodeCatalogItem[] = [
  // 1. Ecossistema Completo de Disparo WhatsApp (Ciclo 100%)
  { type: 'audience_segment', category: 'traffic', label: 'Base / Segmento de Lista', shortDesc: 'Ex-clientes, Frios 90d, CSV', defaultConversionRate: 100 },
  { type: 'whatsapp_blast', category: 'traffic', label: 'Disparo WhatsApp em Massa', shortDesc: 'HSM oficial ou broadcast', defaultConversionRate: 34, isDispatch: true, isWhatsApp: true },
  { type: 'whatsapp_group', category: 'traffic', label: 'Disparo em Grupo / VIP', shortDesc: 'Mensagem em comunidade VIP', defaultConversionRate: 28, isDispatch: true, isWhatsApp: true },
  { type: 'whatsapp_flow', category: 'action', label: 'Conversa WhatsApp 1:1', shortDesc: 'Janela 24h, dono & SLA', defaultConversionRate: 38, isDispatch: true, isWhatsApp: true },
  { type: 'wa_read', category: 'action', label: 'Abriu / Leu (Tick Azul)', shortDesc: 'Confirmação de leitura', defaultConversionRate: 84, isDispatch: true, isWhatsApp: true },
  { type: 'wa_link_click', category: 'action', label: 'Clicou no Link / Botão', shortDesc: 'Interação no CTA do chat', defaultConversionRate: 36, isDispatch: true, isWhatsApp: true },
  { type: 'wa_reply', category: 'action', label: 'Respondeu no Chat', shortDesc: 'Abriu janela 24h Meta', defaultConversionRate: 42, isDispatch: true, isWhatsApp: true },
  { type: 'wa_no_reply', category: 'action', label: 'Sem Resposta (Timeout)', shortDesc: 'Dispara follow-up D+1 / D+3', defaultConversionRate: 58, isDispatch: true, isWhatsApp: true },
  { type: 'delivery_failed', category: 'action', label: 'Não Entregue / Inválido', shortDesc: 'Número bloqueado ou sem Whats', defaultConversionRate: 100 },
  { type: 'opt_out', category: 'action', label: 'Pediu SAIR (Opt-out)', shortDesc: 'Descadastro / bloqueio', defaultConversionRate: 100 },
  { type: 'pix_generated', category: 'action', label: 'Pix / Boleto Gerado', shortDesc: 'Aguardando pagamento chat', defaultConversionRate: 62 },
  { type: 'assisted_sale', category: 'sales', label: 'Venda Assistida 1:1', shortDesc: 'Fechou direto no chat', defaultConversionRate: 100, isRevenue: true },
  { type: 'pix_expired', category: 'action', label: 'Pix / Boleto Expirado', shortDesc: 'Venceu sem pagamento', defaultConversionRate: 100 },

  // 2. Fontes de Tráfego & Mensageria
  { type: 'meta_ads', category: 'traffic', label: 'Meta Ads', shortDesc: 'Facebook & Instagram Ads', defaultConversionRate: 100 },
  { type: 'manychat_dm', category: 'traffic', label: 'ManyChat / Automação DM', shortDesc: 'Comentário & Direct IG', defaultConversionRate: 48, isDispatch: true },
  { type: 'direct_social', category: 'traffic', label: 'Social / Link na Bio', shortDesc: 'Orgânico Instagram & Direct', defaultConversionRate: 100 },
  { type: 'influencer_collab', category: 'traffic', label: 'Influenciador / Publi', shortDesc: 'Stories, cupom e collab', defaultConversionRate: 100 },
  { type: 'native_ads', category: 'traffic', label: 'Native / LinkedIn Ads', shortDesc: 'Taboola, Outbrain & B2B', defaultConversionRate: 100 },
  { type: 'qr_offline', category: 'traffic', label: 'QR Code / Evento / Loja', shortDesc: 'Tráfego físico rastreado', defaultConversionRate: 100 },
  { type: 'google_ads', category: 'traffic', label: 'Google Ads', shortDesc: 'Search, PMax & Display', defaultConversionRate: 100 },
  { type: 'tiktok_ads', category: 'traffic', label: 'TikTok Ads', shortDesc: 'Vídeos curtos 9:16 pagos', defaultConversionRate: 100 },
  { type: 'youtube_ads', category: 'traffic', label: 'YouTube Ads', shortDesc: 'In-stream & Discovery 16:9', defaultConversionRate: 100 },
  { type: 'seo_organic', category: 'traffic', label: 'SEO / Orgânico', shortDesc: 'Busca orgânica e blog', defaultConversionRate: 100 },
  { type: 'email_blast', category: 'traffic', label: 'Disparo E-mail', shortDesc: 'Broadcast para lista', defaultConversionRate: 18, isDispatch: true },
  { type: 'email_sequence', category: 'action', label: 'Fluxo de E-mails', shortDesc: 'Sequência automatizada', defaultConversionRate: 22, isDispatch: true },
  { type: 'email_resend_unopened', category: 'action', label: 'Reenvio Não-Abertos', shortDesc: 'Novo assunto após 24h', defaultConversionRate: 14, isDispatch: true },
  { type: 'sms_push', category: 'traffic', label: 'Disparo SMS / Push', shortDesc: 'Notificação direta na tela', defaultConversionRate: 14, isDispatch: true },
  { type: 'voice_drop', category: 'traffic', label: 'Torpedo de Voz / URA', shortDesc: 'Áudio gravado automático', defaultConversionRate: 19, isDispatch: true },
  { type: 'affiliate', category: 'traffic', label: 'Afiliados', shortDesc: 'Parceiros e coprodutores', defaultConversionRate: 100 },
  { type: 'webhook_source', category: 'traffic', label: 'Webhook / API Entrada', shortDesc: 'Evento externo programático', defaultConversionRate: 100 },

  // 3. Páginas & Ofertas
  { type: 'optin', category: 'page', label: 'Página de Captura', shortDesc: 'Opt-in de leads', defaultConversionRate: 32 },
  { type: 'presell', category: 'page', label: 'Advertorial / Presell', shortDesc: 'Matéria pré-oferta', defaultConversionRate: 45 },
  { type: 'quiz_interactive', category: 'page', label: 'Quiz Interativo', shortDesc: 'Diagnóstico + segmentação', defaultConversionRate: 54 },
  { type: 'vsl', category: 'page', label: 'Página VSL / Vendas', shortDesc: 'Pitch principal em vídeo', defaultConversionRate: 14 },
  { type: 'landing', category: 'page', label: 'Landing Page', shortDesc: 'Página de conversão direta', defaultConversionRate: 22 },
  { type: 'vip_group_page', category: 'page', label: 'Página Grupo VIP', shortDesc: 'Entrada comunidade WhatsApp', defaultConversionRate: 64 },
  { type: 'calendar_booking', category: 'page', label: 'Página Agenda / Call', shortDesc: 'Agendamento Calendly / Cal', defaultConversionRate: 42 },
  { type: 'ecommerce_cart', category: 'page', label: 'Produto / Carrinho Loja', shortDesc: 'PDP + Carrinho E-commerce', defaultConversionRate: 24 },
  { type: 'webinar_reg', category: 'page', label: 'Inscrição Webinar', shortDesc: 'Registro para aula ao vivo', defaultConversionRate: 38 },
  { type: 'webinar_live', category: 'page', label: 'Sala Ao Vivo / Replay', shortDesc: 'Transmissão e pitch', defaultConversionRate: 12 },
  { type: 'checkout', category: 'page', label: 'Checkout', shortDesc: 'Pix, Cartão & Boleto', defaultConversionRate: 42 },
  { type: 'order_bump', category: 'page', label: 'Order Bump', shortDesc: 'Adicional no checkout', defaultConversionRate: 28, isRevenue: true },
  { type: 'upsell', category: 'page', label: 'Upsell (OTO)', shortDesc: 'Oferta pós-compra 1-clique', defaultConversionRate: 18, isRevenue: true },
  { type: 'downsell', category: 'page', label: 'Downsell', shortDesc: 'Oferta alternativa desconto', defaultConversionRate: 12, isRevenue: true },
  { type: 'thank_you', category: 'page', label: 'Página de Obrigado', shortDesc: 'Confirmação e instruções', defaultConversionRate: 100 },
  { type: 'members_area', category: 'page', label: 'Área de Membros', shortDesc: 'Onboarding e acesso curso', defaultConversionRate: 100 },
  { type: 'application', category: 'page', label: 'Aplicação High-Ticket', shortDesc: 'Formulário qualificação', defaultConversionRate: 26 },

  // 4. Condições, Reações & Eventos
  { type: 'condition_if', category: 'action', label: 'Condição (Se / Então)', shortDesc: 'Bifurcação Sim / Não', defaultConversionRate: 50 },
  { type: 'split_ab', category: 'action', label: 'Teste A/B (Split)', shortDesc: 'Divisão percentual de rotas', defaultConversionRate: 50 },
  { type: 'wait_delay', category: 'action', label: 'Aguardar / Delay', shortDesc: 'Espera de minutos/horas/dias', defaultConversionRate: 92 },
  { type: 'form_submit', category: 'action', label: 'Lead Capturado', shortDesc: 'Submissão de formulário', defaultConversionRate: 65 },
  { type: 'add_to_cart', category: 'action', label: 'Iniciou Checkout', shortDesc: 'Intenção de pagamento', defaultConversionRate: 55 },
  { type: 'checkout_abandon', category: 'action', label: 'Abandonou Checkout', shortDesc: 'Saiu sem pagar -> resgate', defaultConversionRate: 100 },
  { type: 'card_declined', category: 'action', label: 'Cartão Recusado', shortDesc: 'Falha pagamento -> link Pix', defaultConversionRate: 100 },
  { type: 'video_retention', category: 'action', label: 'Assistiu 75% do Vídeo', shortDesc: 'Gatilho de retenção VSL', defaultConversionRate: 48 },
  { type: 'crm_tag', category: 'action', label: 'Tag / CRM Sync', shortDesc: 'Atualização de pipeline', defaultConversionRate: 100 },
  { type: 'webhook_out', category: 'action', label: 'Disparo Webhook', shortDesc: 'Notifica API externa', defaultConversionRate: 100 },

  // 5. Comercial High-Ticket
  { type: 'sdr_call', category: 'sales', label: 'Ligação / Triagem SDR', shortDesc: 'Pré-qualificação comercial', defaultConversionRate: 52 },
  { type: 'closer_meeting', category: 'sales', label: 'Reunião Closer', shortDesc: 'Call de fechamento', defaultConversionRate: 35 },
  { type: 'no_show', category: 'sales', label: 'No-Show (Faltou Call)', shortDesc: 'Reagendamento urgente', defaultConversionRate: 100 },
  { type: 'proposal', category: 'sales', label: 'Proposta Enviada', shortDesc: 'Orçamento formalizado', defaultConversionRate: 48 },
  { type: 'contract_won', category: 'sales', label: 'Contrato Fechado', shortDesc: 'Venda high-ticket concluída', defaultConversionRate: 100, isRevenue: true },

  // 6. Resultados Finais
  { type: 'purchase', category: 'action', label: 'Compra Aprovada', shortDesc: 'Conversão confirmada', defaultConversionRate: 100, isRevenue: true },
  { type: 'subscription_mrr', category: 'sales', label: 'Assinatura / MRR', shortDesc: 'Receita recorrente mensal', defaultConversionRate: 100, isRevenue: true },
  { type: 'refund_chargeback', category: 'action', label: 'Reembolso / Chargeback', shortDesc: 'Abate da receita líquida', defaultConversionRate: 100 },
  { type: 'lead_lost', category: 'action', label: 'Lead Perdido', shortDesc: 'Desqualificado / encerrado', defaultConversionRate: 100 },

  // 7. Ciclo de Vida do Lead (Lifecycle / CRM)
  { type: 'lead_anonymous', category: 'traffic', label: 'Visitante Anônimo', shortDesc: 'Acessou sem deixar dados', defaultConversionRate: 100 },
  { type: 'lead_cold', category: 'action', label: 'Lead Capturado (Frio)', shortDesc: 'Deixou contato, sem interação', defaultConversionRate: 45 },
  { type: 'lead_engaged', category: 'action', label: 'Lead Engajado (Morno)', shortDesc: 'Abriu, clicou ou consumiu', defaultConversionRate: 52 },
  { type: 'lead_mql', category: 'action', label: 'MQL (Qualificado Mkt)', shortDesc: 'Pontuação mínima ou VIP', defaultConversionRate: 48 },
  { type: 'lead_sql', category: 'sales', label: 'SQL (Qualificado Vendas)', shortDesc: 'Pediu preço ou agendou call', defaultConversionRate: 40 },
  { type: 'lead_opportunity', category: 'sales', label: 'Oportunidade / Negociação', shortDesc: 'Recebeu checkout ou proposta', defaultConversionRate: 35 },
  { type: 'customer_active', category: 'sales', label: 'Cliente Ativo', shortDesc: 'Pagamento aprovado e ativo', defaultConversionRate: 100, isRevenue: true },
  { type: 'customer_vip', category: 'sales', label: 'Cliente Recorrente / VIP', shortDesc: 'Comprou upsell ou renovou', defaultConversionRate: 100, isRevenue: true },
  { type: 'lead_dormant', category: 'action', label: 'Lead Inativo (Dormant)', shortDesc: 'Sem interação há X dias', defaultConversionRate: 100 },

  // 8. Reações & Micro-Interações (WhatsApp, E-mail, Direct)
  { type: 'msg_sent', category: 'action', label: 'Enviado (1 Tick)', shortDesc: 'Mensagem saiu do servidor', defaultConversionRate: 96, isWhatsApp: true },
  { type: 'msg_delivered', category: 'action', label: 'Entregue (2 Ticks)', shortDesc: 'Chegou no aparelho', defaultConversionRate: 92, isWhatsApp: true },
  { type: 'msg_audio_media', category: 'action', label: 'Enviou Áudio / Mídia', shortDesc: 'Sinal alto de interesse', defaultConversionRate: 68, isWhatsApp: true },
  { type: 'msg_emoji_positive', category: 'action', label: 'Reagiu com Emoji +', shortDesc: 'Reação positiva rápida', defaultConversionRate: 58, isWhatsApp: true },
  { type: 'msg_saved_contact', category: 'action', label: 'Salvou Contato', shortDesc: 'Entregabilidade protegida', defaultConversionRate: 85, isWhatsApp: true },
  { type: 'msg_typing', category: 'action', label: 'Digitando...', shortDesc: 'Lead online respondendo', defaultConversionRate: 75, isWhatsApp: true },
  { type: 'msg_ask_later', category: 'action', label: 'Pediu p/ Falar Depois', shortDesc: 'Agendar retomada gentil', defaultConversionRate: 44, isWhatsApp: true },
  { type: 'msg_objection', category: 'action', label: 'Respondeu Objeção', shortDesc: 'Caro, sem tempo ou dúvida', defaultConversionRate: 38, isWhatsApp: true },
  { type: 'msg_blocked', category: 'action', label: 'Bloqueou o Número', shortDesc: 'Remover da cadência', defaultConversionRate: 100 },
  { type: 'msg_spam', category: 'action', label: 'Marcou como Spam', shortDesc: 'Alerta de saúde do chip', defaultConversionRate: 100 },

  // 9. Financeiro & Carrinho Extras
  { type: 'subscription_overdue', category: 'action', label: 'Assinatura Atrasada', shortDesc: 'Falha na renovação mensal', defaultConversionRate: 100 },

  // 10. Comercial & Atendimento Extras
  { type: 'support_queue', category: 'sales', label: 'Aguardando Fila (SLA)', shortDesc: 'Esperando SDR ou atendente', defaultConversionRate: 82 },
  { type: 'meeting_showup', category: 'sales', label: 'Compareceu (Show-up)', shortDesc: 'Participou da apresentação', defaultConversionRate: 68 },
  { type: 'followup_active', category: 'sales', label: 'Follow-up Ativo', shortDesc: 'Acompanhamento pós-proposta', defaultConversionRate: 42 },

  // 11. Lógica, Score & Gatilhos de Produto/Oferta
  { type: 'score_trigger', category: 'action', label: 'Gatilho de Tag / Score', shortDesc: 'Soma pontos e aplica tag', defaultConversionRate: 100 },
  { type: 'offer_lot_change', category: 'page', label: 'Virada de Lote', shortDesc: 'Troca preço e urgência', defaultConversionRate: 100 },
  { type: 'offer_sold_out', category: 'page', label: 'Oferta Esgotada', shortDesc: 'Ativa lista ou downsell', defaultConversionRate: 100 },
  { type: 'coupon_expired', category: 'action', label: 'Cupom Expirado', shortDesc: 'Gera última chamada', defaultConversionRate: 100 },
  { type: 'plan_downgrade', category: 'sales', label: 'Downgrade / Retenção', shortDesc: 'Migração para plano menor', defaultConversionRate: 35 },

  // 12. Automação Ativa (Maestro) — Blocos Lego opcionais
  { type: 'auto_trigger', category: 'action', label: 'Gatilho (Quando)', shortDesc: 'Inicia fluxo automático', defaultConversionRate: 100 },
  { type: 'auto_wait', category: 'action', label: 'Espera (Aguardar)', shortDesc: 'Pausa antes de agir', defaultConversionRate: 100 },
  { type: 'auto_condition', category: 'action', label: 'Condição (Se)', shortDesc: 'Checa regra antes de seguir', defaultConversionRate: 100 },
  { type: 'auto_action', category: 'action', label: 'Ação (Fazer)', shortDesc: 'WhatsApp, n8n/Make ou alerta', defaultConversionRate: 100 },

  // Catálogo estendido de mercado (158 novos nós em 12 domínios)
  ...EXTENDED_NODE_CATALOG,
];

export interface PaletteSourceSection {
  label: string;
  types: NodeTypeId[];
}

export interface PaletteSourceGroup {
  id: string;
  title: string;
  subtitle: string;
  badgeType: NodeTypeId;
  badgeCategory: NodeCategory;
  defaultOpen?: boolean;
  highlight?: boolean;
  types: NodeTypeId[];
  sections?: PaletteSourceSection[];
}

export const PALETTE_SOURCE_GROUPS: PaletteSourceGroup[] = [
  {
    id: 'whatsapp_disparo',
    title: 'Disparo WhatsApp',
    subtitle: 'Ciclo 100%: base, envio, reações, Plano B, Pix & fechamento',
    badgeType: 'whatsapp_blast',
    badgeCategory: 'traffic',
    defaultOpen: true,
    highlight: true,
    types: [
      'audience_segment',
      'whatsapp_blast',
      'whatsapp_group',
      'whatsapp_flow',
      'wa_read',
      'wa_link_click',
      'wa_reply',
      'wa_no_reply',
      'delivery_failed',
      'opt_out',
      'condition_if',
      'wait_delay',
      'split_ab',
      'sms_push',
      'email_blast',
      'voice_drop',
      'crm_tag',
      'webhook_out',
      'vsl',
      'landing',
      'vip_group_page',
      'checkout',
      'checkout_abandon',
      'card_declined',
      'pix_generated',
      'pix_expired',
      'assisted_sale',
      'purchase',
      'order_bump',
      'upsell',
      'downsell',
      'subscription_mrr',
      'refund_chargeback',
      'lead_lost',
    ],
    sections: [
      {
        label: '1. Base & Disparo',
        types: ['audience_segment', 'whatsapp_blast', 'whatsapp_group', 'whatsapp_flow'],
      },
      {
        label: '2. Reações & Entregabilidade',
        types: ['wa_read', 'wa_link_click', 'wa_reply', 'wa_no_reply', 'delivery_failed', 'opt_out'],
      },
      {
        label: '3. Lógica, Delays & Plano B',
        types: ['condition_if', 'wait_delay', 'split_ab', 'sms_push', 'email_blast', 'voice_drop', 'crm_tag', 'webhook_out'],
      },
      {
        label: '4. Páginas, Checkout & Pix',
        types: ['vsl', 'landing', 'vip_group_page', 'checkout', 'checkout_abandon', 'card_declined', 'pix_generated', 'pix_expired'],
      },
      {
        label: '5. Vendas, Escada & Perdas',
        types: ['assisted_sale', 'purchase', 'order_bump', 'upsell', 'downsell', 'subscription_mrr', 'refund_chargeback', 'lead_lost'],
      },
    ],
  },
  {
    id: 'maestro_automation',
    title: 'Automação Ativa (Maestro)',
    subtitle: '4 blocos Lego opcionais: só ligue onde quiser ação real',
    badgeType: 'auto_trigger',
    badgeCategory: 'action',
    defaultOpen: true,
    highlight: true,
    types: ['auto_trigger', 'auto_wait', 'auto_condition', 'auto_action'],
  },
  {
    id: 'meta_social',
    title: 'Meta Ads, Instagram & Social',
    subtitle: 'Campanha, Conjunto, Criativo, CTWA, Lead Ads, Orgânico & Venda',
    badgeType: 'meta_ads',
    badgeCategory: 'traffic',
    types: [
      'meta_ads',
      'meta_campaign',
      'meta_ad_set',
      'meta_ad_creative',
      'meta_retargeting',
      'meta_custom_audience',
      'meta_lookalike',
      'meta_ctwa',
      'meta_ctd',
      'meta_lead_ads',
      'meta_catalog_dpa',
      'manychat_dm',
      'direct_social',
      'ig_feed_post',
      'ig_reels',
      'ig_stories',
      'ig_live',
      'ig_broadcast_channel',
      'ig_comment_keyword',
      'ig_new_follower',
      'ig_save_share',
      'ig_dm_manual',
      'influencer_collab',
      'native_ads',
      'affiliate',
      'qr_offline',
      'presell',
      'quiz_interactive',
      'optin',
      'vsl',
      'video_retention',
      'form_submit',
      'whatsapp_flow',
      'add_to_cart',
      'checkout',
      'checkout_abandon',
      'card_declined',
      'pix_generated',
      'order_bump',
      'upsell',
      'thank_you',
      'crm_tag',
      'purchase',
      'lead_lost',
    ],
    sections: [
      {
        label: 'Estrutura & Tráfego Pago Meta',
        types: [
          'meta_ads',
          'meta_campaign',
          'meta_ad_set',
          'meta_ad_creative',
          'meta_retargeting',
          'meta_custom_audience',
          'meta_lookalike',
          'meta_ctwa',
          'meta_ctd',
          'meta_lead_ads',
          'meta_catalog_dpa',
        ],
      },
      {
        label: 'Instagram Orgânico & Sinais',
        types: [
          'direct_social',
          'manychat_dm',
          'ig_feed_post',
          'ig_reels',
          'ig_stories',
          'ig_live',
          'ig_broadcast_channel',
          'ig_comment_keyword',
          'ig_new_follower',
          'ig_save_share',
          'ig_dm_manual',
          'influencer_collab',
          'native_ads',
          'affiliate',
          'qr_offline',
        ],
      },
      {
        label: 'Destino, Eventos & Conversão Meta',
        types: [
          'presell',
          'quiz_interactive',
          'optin',
          'vsl',
          'video_retention',
          'form_submit',
          'whatsapp_flow',
          'add_to_cart',
          'checkout',
          'checkout_abandon',
          'card_declined',
          'pix_generated',
          'order_bump',
          'upsell',
          'thank_you',
          'crm_tag',
          'purchase',
          'lead_lost',
        ],
      },
    ],
  },
  {
    id: 'google_video',
    title: 'Google Ads, YouTube & TikTok',
    subtitle: 'Search, PMax, Shopping, YouTube, Maps, TikTok, Pinterest, Kwai & X',
    badgeType: 'google_ads',
    badgeCategory: 'traffic',
    types: [
      'google_ads',
      'google_search',
      'google_pmax',
      'google_display',
      'google_shopping',
      'google_business_profile',
      'seo_organic',
      'youtube_ads',
      'youtube_instream',
      'youtube_organic',
      'youtube_shorts',
      'youtube_live',
      'tiktok_ads',
      'tiktok_organic',
      'tiktok_shop',
      'spark_ads',
      'pinterest_channel',
      'kwai_channel',
      'x_channel',
      'presell',
      'landing',
      'vsl',
      'video_retention',
      'ecommerce_cart',
      'checkout',
      'order_bump',
      'upsell',
      'purchase',
    ],
    sections: [
      {
        label: 'Google Ads, Busca & Local',
        types: ['google_ads', 'google_search', 'google_pmax', 'google_display', 'google_shopping', 'google_business_profile', 'seo_organic'],
      },
      {
        label: 'YouTube, TikTok & Vídeo Curto',
        types: ['youtube_ads', 'youtube_instream', 'youtube_organic', 'youtube_shorts', 'youtube_live', 'tiktok_ads', 'tiktok_organic', 'tiktok_shop', 'spark_ads', 'pinterest_channel', 'kwai_channel', 'x_channel'],
      },
      {
        label: 'Fluxo Pós-Clique',
        types: ['presell', 'landing', 'vsl', 'video_retention', 'ecommerce_cart', 'checkout', 'order_bump', 'upsell', 'purchase'],
      },
    ],
  },
  {
    id: 'email_sms_voice',
    title: 'E-mail, SMS & Torpedo de Voz',
    subtitle: 'Broadcast, micro-eventos de e-mail, bounce, SMS, RCS & URA',
    badgeType: 'email_blast',
    badgeCategory: 'traffic',
    types: [
      'audience_segment',
      'email_blast',
      'email_sequence',
      'email_resend_unopened',
      'email_newsletter',
      'email_double_optin',
      'email_delivered',
      'email_opened',
      'email_clicked',
      'email_replied',
      'email_bounce',
      'email_spam_unsub',
      'sms_push',
      'rcs_message',
      'app_web_push',
      'voice_drop',
      'condition_if',
      'wait_delay',
      'delivery_failed',
      'opt_out',
      'checkout',
      'downsell',
      'purchase',
    ],
    sections: [
      {
        label: 'Envios & Alternativas',
        types: ['audience_segment', 'email_blast', 'email_sequence', 'email_resend_unopened', 'email_newsletter', 'email_double_optin', 'sms_push', 'rcs_message', 'app_web_push', 'voice_drop'],
      },
      {
        label: 'Eventos & Saúde de E-mail',
        types: ['email_delivered', 'email_opened', 'email_clicked', 'email_replied', 'email_bounce', 'email_spam_unsub'],
      },
      {
        label: 'Regras & Resgate',
        types: ['condition_if', 'wait_delay', 'delivery_failed', 'opt_out', 'checkout', 'downsell', 'purchase'],
      },
    ],
  },
  {
    id: 'pages_offers',
    title: 'Páginas & Escada de Valor',
    subtitle: 'Home, PDP, Simulador, Planos, Captura, VSL, Checkout, OTO & Membros',
    badgeType: 'vsl',
    badgeCategory: 'page',
    types: [
      'home_page',
      'category_page',
      'product_pdp',
      'blog_article',
      'optin',
      'presell',
      'quiz_interactive',
      'interactive_simulator',
      'multistep_form',
      'pricing_table',
      'faq_proof_page',
      'case_study_page',
      'lead_magnet_download',
      'promo_wheel_page',
      'popup_exit_intent',
      'waitlist_page',
      'preorder_reserve',
      'vsl',
      'landing',
      'vip_group_page',
      'calendar_booking',
      'ecommerce_cart',
      'webinar_reg',
      'webinar_live',
      'checkout',
      'order_bump',
      'upsell',
      'downsell',
      'thank_you',
      'members_area',
      'application',
      'offboarding_page',
      'affiliate_portal',
    ],
  },
  {
    id: 'conditions_events',
    title: 'Condições, Eventos & Webhooks',
    subtitle: 'Se/Então, Split A/B, Delays, Abandono, Cartão & CRM',
    badgeType: 'condition_if',
    badgeCategory: 'action',
    types: [
      'condition_if',
      'split_ab',
      'wait_delay',
      'form_submit',
      'add_to_cart',
      'checkout_abandon',
      'card_declined',
      'video_retention',
      'crm_tag',
      'webhook_source',
      'webhook_out',
    ],
  },
  {
    id: 'lead_lifecycle',
    title: 'Ciclo de Vida (Leads)',
    subtitle: 'Visitante, Frio, Morno, MQL, SQL, VIP, Inativo & Opt-out',
    badgeType: 'lead_mql',
    badgeCategory: 'action',
    types: [
      'lead_anonymous',
      'form_submit',
      'lead_cold',
      'lead_engaged',
      'lead_mql',
      'lead_sql',
      'lead_opportunity',
      'customer_active',
      'customer_vip',
      'lead_dormant',
      'opt_out',
    ],
  },
  {
    id: 'reactions_micro',
    title: 'Reações & Micro-interações',
    subtitle: 'Ticks, leitura, áudio, emoji, vácuo, objeção, bloqueio & spam',
    badgeType: 'msg_delivered',
    badgeCategory: 'action',
    types: [
      'msg_sent',
      'msg_delivered',
      'delivery_failed',
      'wa_read',
      'wa_reply',
      'wa_link_click',
      'msg_audio_media',
      'msg_emoji_positive',
      'msg_saved_contact',
      'msg_typing',
      'wa_no_reply',
      'msg_ask_later',
      'msg_objection',
      'opt_out',
      'msg_blocked',
      'msg_spam',
    ],
    sections: [
      {
        label: 'Status de Entrega & Leitura',
        types: ['msg_sent', 'msg_delivered', 'delivery_failed', 'wa_read'],
      },
      {
        label: 'Reações Positivas',
        types: ['wa_reply', 'wa_link_click', 'msg_audio_media', 'msg_emoji_positive', 'msg_saved_contact'],
      },
      {
        label: 'Espera & Neutras',
        types: ['msg_typing', 'wa_no_reply', 'msg_ask_later'],
      },
      {
        label: 'Objeção, Saída & Risco',
        types: ['msg_objection', 'opt_out', 'msg_blocked', 'msg_spam'],
      },
    ],
  },
  {
    id: 'financial_cart',
    title: 'Financeiro & Carrinho',
    subtitle: 'Checkout, abandono, Pix, cartão, aprovado, atraso & estorno',
    badgeType: 'pix_generated',
    badgeCategory: 'action',
    types: [
      'add_to_cart',
      'checkout_abandon',
      'pix_generated',
      'pix_expired',
      'card_declined',
      'purchase',
      'assisted_sale',
      'subscription_mrr',
      'subscription_overdue',
      'refund_chargeback',
    ],
  },
  {
    id: 'sales_highticket',
    title: 'Comercial & Atendimento',
    subtitle: 'Roleta, SLA, SDR, Social Seller, Demo, Closer, Ticket & Perda',
    badgeType: 'closer_meeting',
    badgeCategory: 'sales',
    types: [
      'lead_round_robin',
      'support_queue',
      'social_seller_qualify',
      'sdr_call',
      'call_no_answer',
      'calendar_booking',
      'booking_confirmed',
      'booking_rescheduled',
      'meeting_showup',
      'no_show',
      'free_diagnosis',
      'technical_demo',
      'closer_meeting',
      'credit_approval',
      'proposal',
      'negotiation_counter',
      'followup_active',
      'sales_handoff',
      'contract_won',
      'contract_signed_kyc',
      'support_ticket_open',
      'support_escalation',
      'loss_reason_tagged',
      'lead_lost',
    ],
  },
  {
    id: 'logic_offer_triggers',
    title: 'Lógica, Tempo & Oferta',
    subtitle: 'Delay, Se/Então, Split A/B, Score, Lote, Esgotado & Cupom',
    badgeType: 'offer_lot_change',
    badgeCategory: 'action',
    types: [
      'wait_delay',
      'condition_if',
      'split_ab',
      'score_trigger',
      'crm_tag',
      'webhook_source',
      'webhook_out',
      'video_retention',
      'offer_lot_change',
      'offer_sold_out',
      'coupon_expired',
      'plan_downgrade',
    ],
    sections: [
      {
        label: 'Lógica & Roteamento',
        types: ['wait_delay', 'condition_if', 'split_ab', 'score_trigger', 'crm_tag', 'webhook_source', 'webhook_out', 'video_retention'],
      },
      {
        label: 'Estados de Produto & Oferta',
        types: ['offer_lot_change', 'offer_sold_out', 'coupon_expired', 'plan_downgrade'],
      },
    ],
  },
  ...EXTENDED_PALETTE_GROUPS,
];

export const CATEGORY_LABELS: Record<NodeCategory, string> = {
  traffic: 'Fontes de Tráfego',
  page: 'Páginas',
  action: 'Ações & Conversas',
  sales: 'Comercial',
};

export const FUNNEL_CATEGORY_LABELS: Record<FunnelCategory, string> = {
  trafego: 'Tráfego Pago',
  disparo: 'Funil de Disparo',
  lancamento: 'Lançamento',
  perpetuo: 'Perpétuo / VSL',
  high_ticket: 'High-Ticket',
  ecommerce: 'E-commerce',
};

export const FUNNEL_STATUS_LABELS: Record<FunnelStatus, string> = {
  ativo: 'Ativo',
  rascunho: 'Rascunho',
  pausado: 'Pausado',
};

export const LEAD_CLASSIFICATION_LABELS: Record<LeadClassification, string> = {
  vip: 'VIP',
  quente: 'Quente',
  morno: 'Morno',
  frio: 'Frio',
};

export const LEAD_STAGE_LABELS: Record<LeadStageStatus, string> = {
  novo: 'Novo',
  em_conversa: 'Em Conversa',
  qualificado: 'Qualificado',
  aguardando_pagamento: 'Aguardando Pagamento',
  ganho: 'Ganho',
  perdido: 'Perdido',
};
