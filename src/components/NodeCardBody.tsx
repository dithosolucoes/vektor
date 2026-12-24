import {
  AlertTriangle,
  ArrowRight,
  Award,
  BadgeDollarSign,
  Ban,
  Bell,
  Briefcase,
  Calendar,
  CalendarClock,
  CalendarX2,
  Check,
  CheckCheck,
  Clock,
  CornerDownRight,
  CreditCard,
  Eye,
  Filter,
  GitBranch,
  GitFork,
  Heart,
  Link2,
  Lock,
  Mail,
  MessageSquare,
  Mic,
  MousePointerClick,
  Play,
  QrCode,
  Repeat,
  RotateCcw,
  Share2,
  ShoppingBag,
  ShoppingCart,
  Star,
  Tag,
  ThumbsUp,
  User,
  UserX,
  Users,
  Video,
  Webhook,
  Zap,
} from 'lucide-react';
import {
  formatCurrencyBRL,
  formatNumberBR,
  getNodeDefaultDimensions,
} from '../shared/funnelMath';
import {
  AUTOMATION_ACTION_LABELS,
  AUTOMATION_CONDITION_LABELS,
  AUTOMATION_TRIGGER_LABELS,
  CATEGORY_LABELS,
  NODE_CONFIDENCE_LABELS,
  OFFER_FALLBACK_LABELS,
  OFFER_STATUS_LABELS,
  isAutomationNodeType,
  type FunnelNode,
  type NodeTypeId,
} from '../shared/types';
import { getExtendedNodeSpec } from '../shared/extendedNodeSpecs';
import { ExtendedNodeCardPreview } from './ExtendedNodeCardPreview';
import { BrandLogo, getNodeVisualMeta, resolvePlatformBrand } from './NodeIcon';

export function isWhatsAppNodeType(type: FunnelNode['type']): boolean {
  return type === 'whatsapp_blast' || type === 'whatsapp_flow' || type === 'whatsapp_group';
}

export function getNodeCardWidth(node: Pick<FunnelNode, 'type' | 'category'>): number {
  return getNodeDefaultDimensions(node).width;
}

export function getNodeCardHeight(node: Pick<FunnelNode, 'type' | 'category'>): number {
  return getNodeDefaultDimensions(node).height;
}

interface NodeCardBodyProps {
  node: FunnelNode;
  isEditingTitle: boolean;
  editingTitleValue: string;
  onStartEditTitle: () => void;
  onChangeTitleValue: (val: string) => void;
  onCommitTitle: () => void;
  onCancelTitle: () => void;
  linkedProductName?: string;
  dossierCount?: number;
  stalledLeadsCount?: number;
}

export function NodeCardBody({
  node,
  isEditingTitle,
  editingTitleValue,
  onStartEditTitle,
  onChangeTitleValue,
  onCommitTitle,
  onCancelTitle,
  linkedProductName,
  dossierCount,
  stalledLeadsCount = 0,
}: NodeCardBodyProps) {
  const meta = getNodeVisualMeta(node.type, node.category);
  const platformBrand = resolvePlatformBrand(node.externalSource);
  const isWA = isWhatsAppNodeType(node.type);
  const isEmail =
    node.type === 'email_blast' ||
    node.type === 'email_sequence' ||
    node.type === 'email_resend_unopened';
  const isMeta = node.type === 'meta_ads';
  const isTikTok = node.type === 'tiktok_ads';
  const isYoutube = node.type === 'youtube_ads';
  const isSearch = node.type === 'google_ads' || node.type === 'seo_organic';
  const isSocialSource =
    node.type === 'affiliate' ||
    node.type === 'direct_social' ||
    node.type === 'manychat_dm' ||
    node.type === 'influencer_collab' ||
    node.type === 'native_ads' ||
    node.type === 'qr_offline';
  const isPurchase =
    node.type === 'purchase' ||
    node.type === 'contract_won' ||
    node.type === 'assisted_sale' ||
    node.type === 'subscription_mrr';
  const isRefund = node.type === 'refund_chargeback';
  const isSalesCall =
    node.type === 'sdr_call' || node.type === 'closer_meeting' || node.type === 'proposal';
  const isSplit = node.type === 'split_ab';
  const isCondition = node.type === 'condition_if';
  const isDelay = node.type === 'wait_delay';
  const isSms = node.type === 'sms_push';
  const isVoice = node.type === 'voice_drop';
  const isTech =
    node.type === 'webhook_source' || node.type === 'webhook_out' || node.type === 'crm_tag';
  const isMilestone =
    node.type === 'form_submit' || node.type === 'add_to_cart' || node.type === 'video_retention';
  const isSegment = node.type === 'audience_segment';
  const isPix = node.type === 'pix_generated' || node.type === 'pix_expired';
  const isPositiveWaReaction =
    node.type === 'wa_read' ||
    node.type === 'wa_link_click' ||
    node.type === 'wa_reply' ||
    node.type === 'msg_delivered' ||
    node.type === 'msg_audio_media' ||
    node.type === 'msg_emoji_positive' ||
    node.type === 'msg_saved_contact';
  const isNegativeOrAlert =
    node.type === 'wa_no_reply' ||
    node.type === 'delivery_failed' ||
    node.type === 'opt_out' ||
    node.type === 'checkout_abandon' ||
    node.type === 'card_declined' ||
    node.type === 'no_show' ||
    node.type === 'lead_lost' ||
    node.type === 'msg_blocked' ||
    node.type === 'msg_spam' ||
    node.type === 'msg_objection' ||
    node.type === 'subscription_overdue' ||
    node.type === 'offer_sold_out' ||
    node.type === 'coupon_expired' ||
    node.type === 'plan_downgrade';
  const isLifecycleOrTrigger =
    node.type === 'lead_anonymous' ||
    node.type === 'lead_cold' ||
    node.type === 'lead_engaged' ||
    node.type === 'lead_mql' ||
    node.type === 'lead_sql' ||
    node.type === 'lead_opportunity' ||
    node.type === 'customer_active' ||
    node.type === 'customer_vip' ||
    node.type === 'lead_dormant' ||
    node.type === 'msg_sent' ||
    node.type === 'msg_typing' ||
    node.type === 'msg_ask_later' ||
    node.type === 'support_queue' ||
    node.type === 'meeting_showup' ||
    node.type === 'followup_active' ||
    node.type === 'score_trigger' ||
    node.type === 'offer_lot_change';

  const formatSlaShort = (mins: number) =>
    mins >= 1440 && mins % 1440 === 0
      ? `${mins / 1440}d`
      : mins >= 60 && mins % 60 === 0
        ? `${mins / 60}h`
        : `${mins}m`;

  const renderOfferAndSlaBar = () => {
    const offer = node.offerState;
    const sla = node.slaConfig;
    const hasOffer = Boolean(offer && offer.status);
    const hasSla = Boolean(sla && sla.maxMinutes > 0 && sla.alertEnabled);
    if (!hasOffer && !hasSla) return null;

    const isUrgentOffer =
      offer?.status === 'sold_out' ||
      offer?.status === 'closed_cart' ||
      offer?.status === 'paused';

    return (
      <div className="flex flex-wrap items-center gap-1 pt-1">
        {hasOffer && offer && (
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-medium border truncate max-w-full ${
              isUrgentOffer
                ? 'bg-[#FFF5F6] text-rose-800 border-rose-600/20'
                : offer.status === 'promo' || offer.status.startsWith('lot_')
                  ? 'bg-[#FFF8EE] text-amber-800 border-amber-600/20'
                  : 'bg-[#EEF8F2] text-emerald-800 border-emerald-700/20'
            }`}
          >
            <span className="truncate">
              {OFFER_STATUS_LABELS[offer.status]}
              {offer.priceLabel ? ` · ${offer.priceLabel}` : ''}
              {offer.fallbackAction && offer.fallbackAction !== 'none' && isUrgentOffer
                ? ` → ${OFFER_FALLBACK_LABELS[offer.fallbackAction]}`
                : ''}
            </span>
          </span>
        )}
        {hasSla && sla && (
          <span
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9.5px] font-mono tabular-nums font-semibold border ${
              stalledLeadsCount > 0
                ? 'bg-[#FFF5F6] text-rose-700 border-rose-600/25'
                : 'bg-zinc-50 text-zinc-600 border-zinc-300/70'
            }`}
          >
            <Clock className="w-2.5 h-2.5 shrink-0" />
            <span>
              SLA {formatSlaShort(sla.maxMinutes)}
              {stalledLeadsCount > 0 ? ` · ${stalledLeadsCount} parados` : ''}
            </span>
          </span>
        )}
      </div>
    );
  };

  const ticket =
    node.metrics.avgTicket ||
    (node.metrics.visitors > 0 && node.metrics.revenue > 0
      ? Math.round(node.metrics.revenue / node.metrics.visitors)
      : 0);

  const renderEditableTitle = (tone: 'dark' | 'light' = 'dark', className = '') =>
    isEditingTitle ? (
      <input
        type="text"
        autoFocus
        value={editingTitleValue}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onChange={(e) => onChangeTitleValue(e.target.value)}
        onBlur={onCommitTitle}
        onKeyDown={(e) => {
          if (e.key === 'Enter') onCommitTitle();
          if (e.key === 'Escape') onCancelTitle();
        }}
        className="w-full text-[13px] font-semibold text-slate-900 bg-blue-50 border border-blue-500 rounded px-1.5 py-0.5 focus:outline-none"
      />
    ) : (
      <div
        onDoubleClick={(e) => {
          e.stopPropagation();
          onStartEditTitle();
        }}
        title="Duplo clique para renomear"
        className={`text-[13px] font-semibold leading-snug break-words cursor-text ${
          tone === 'light' ? 'text-white' : 'text-slate-900'
        } ${className}`}
      >
        {node.label}
      </div>
    );

  // ============================================================================
  // 1. MICRO STOPWATCH PILL — Wait / Delay
  // ============================================================================
  if (isDelay) {
    const hours = node.themeConfig?.delayHours;
    const displayClock =
      hours && hours > 0
        ? hours >= 24 && hours % 24 === 0
          ? `${hours / 24}d`
          : `${hours}h`
        : '—';
    return (
      <div className="p-3.5 text-center space-y-2">
        <div className="w-10 h-10 rounded-full bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center mx-auto">
          <Clock className="w-5 h-5" />
        </div>
        <div>
          <div className="text-xl font-mono font-bold text-slate-900 tabular-nums leading-none">
            {displayClock}
          </div>
          <div className="mt-1">{renderEditableTitle('dark', 'text-[11px] font-medium text-slate-600')}</div>
        </div>
        <div className="pt-1.5 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[10px] font-mono tabular-nums text-slate-500">
          <span className="font-semibold text-slate-800">{formatNumberBR(node.metrics.visitors)}</span>
          <span>·</span>
          <span className="text-blue-600 font-semibold">{node.metrics.conversionRate}%</span>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 2. NARROW TALL 9:16 VERTICAL PHONE REEL — TikTok Ads (Official TikTok Logo)
  // ============================================================================
  if (isTikTok) {
    return (
      <div className="flex flex-col text-white">
        <div className="px-3 pt-3 pb-2 flex items-center justify-between text-[10px] text-slate-400">
          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-100">
            <span className="w-4 h-4 rounded-[5px] bg-white flex items-center justify-center">
              <BrandLogo brand="tiktok" className="w-3 h-3" />
            </span>
            TikTok 9:16
          </span>
          <span className="font-mono tabular-nums">
            {node.trafficConfig?.ctr !== undefined ? `CTR ${node.trafficConfig.ctr.toFixed(1)}%` : 'CTR —'}
          </span>
        </div>

        <div className="relative mx-2.5 h-44 rounded-xl bg-gradient-to-b from-[#17191f] via-[#13151b] to-[#23171b] border border-white/10 p-2.5 flex flex-col justify-between overflow-hidden">
          <div className="text-[10px] font-mono text-slate-300/90 truncate">
            {node.trafficConfig?.utmCampaign ? `#${node.trafficConfig.utmCampaign}` : '—'}
          </div>
          <div className="flex items-center justify-center">
            <div className="w-10 h-10 rounded-full bg-white/10 border border-white/20 backdrop-blur-xs flex items-center justify-center">
              <Play className="w-4 h-4 fill-white/95 text-white/95 ml-0.5" />
            </div>
          </div>
          <div className="pr-6 space-y-0.5">
            {renderEditableTitle('light', 'text-[12px] tracking-[0.005em]')}
            <div className="text-[10px] font-mono tabular-nums text-slate-400 truncate">
              {node.trafficConfig?.cpc !== undefined ? `CPC R$ ${node.trafficConfig.cpc.toFixed(2)}` : 'CPC —'}
            </div>
          </div>
          <div className="absolute right-2 bottom-3 flex flex-col items-center gap-2 text-slate-300/80">
            <Heart className="w-3.5 h-3.5 text-rose-300/90 fill-rose-300/90" />
            <MessageSquare className="w-3.5 h-3.5" />
            <Share2 className="w-3.5 h-3.5" />
          </div>
        </div>

        <div className="px-3 py-2.5 mt-1 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
          <span className="text-slate-200">{formatNumberBR(node.metrics.visitors)}</span>
          <span className="text-emerald-300/95 font-semibold">{formatCurrencyBRL(node.metrics.cost)}</span>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 3. WIDE 16:9 DARK CINEMA PLAYER — YouTube Ads (Official YouTube Logo)
  // ============================================================================
  if (isYoutube) {
    return (
      <div className="flex flex-col text-white">
        <div className="px-3.5 pt-2.5 pb-2 flex items-center gap-2">
          <BrandLogo brand="youtube" className="w-5 h-5 shrink-0" />
          <div className="min-w-0 flex-1">{renderEditableTitle('light', 'tracking-[0.005em]')}</div>
          <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
            {node.trafficConfig?.cpc !== undefined ? `CPC R$ ${node.trafficConfig.cpc.toFixed(2)}` : 'CPC —'}
          </span>
        </div>

        <div className="mx-3 h-20 rounded-lg bg-gradient-to-br from-[#191c22] to-[#26181c] border border-white/10 relative flex items-center justify-center">
          <BrandLogo brand="youtube" className="w-9 h-9 opacity-95" />
          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-amber-300/90 text-slate-950 text-[8.5px] font-semibold">
            Anúncio
          </span>
          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/75 border border-white/15 text-[9px] font-mono text-slate-200">
            Video Ad
          </span>
          <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-white/10 rounded-b-lg overflow-hidden" />
        </div>

        <div className="px-3.5 py-2 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400">
          <span className="text-slate-200">{formatNumberBR(node.metrics.visitors)} views</span>
          <span>{node.trafficConfig?.ctr !== undefined ? `CTR ${node.trafficConfig.ctr.toFixed(1)}%` : 'CTR —'}</span>
          <span className="text-rose-300/95 font-semibold">{formatCurrencyBRL(node.metrics.cost)}</span>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 4. GOOGLE ADS / GOOGLE SEO SERP CARD (Official Google Ads + Google G Logos)
  // ============================================================================
  if (isSearch) {
    const isPaid = node.type === 'google_ads';
    return (
      <div className="flex flex-col">
        <div className="h-[2px] w-full bg-slate-300/90 rounded-t-xl" />
        {/* Top Brand Bar */}
        <div className="px-3 py-2 border-b border-slate-100 bg-[#FAFBFD] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <BrandLogo brand={isPaid ? 'google_ads' : 'google_g'} className="w-4 h-4 shrink-0" />
            <span className="text-[11px] font-semibold text-slate-700">
              {isPaid ? 'Google Ads' : 'Google Orgânico'}
            </span>
          </div>
          <span className="text-[10px] font-mono tabular-nums text-slate-500">
            {isPaid
              ? node.trafficConfig?.cpc !== undefined
                ? `CPC R$ ${node.trafficConfig.cpc.toFixed(2)}`
                : 'CPC —'
              : 'SERP'}
          </span>
        </div>

        <div className="px-3 py-2.5 space-y-2">
          {/* Refined Google Search Bar */}
          <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-slate-200/85 text-[11px] text-slate-700">
            <BrandLogo brand="google_g" className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate font-medium">
              {node.trafficConfig?.utmCampaign || '—'}
            </span>
          </div>

          {/* SERP Listing */}
          <div className="px-0.5 space-y-1">
            <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
              <span className="font-semibold text-slate-700">
                {isPaid ? 'Patrocinado' : 'Orgânico'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-emerald-700/90 truncate">
                {node.url?.replace(/^https?:\/\//, '') || '—'}
              </span>
            </div>
            {renderEditableTitle('dark', 'text-[#1D4ED8] hover:underline')}
          </div>

          {/* Inline Metrics */}
          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
            <span className="font-semibold text-slate-900">{formatNumberBR(node.metrics.visitors)} cliques</span>
            <span>{node.trafficConfig?.ctr !== undefined ? `CTR ${node.trafficConfig.ctr.toFixed(1)}%` : 'CTR —'}</span>
            <span className="font-semibold text-slate-900">{formatCurrencyBRL(node.metrics.cost)}</span>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 5. META ADS SPONSORED FEED POST (Official Meta Logo + Visual Creative Card)
  // ============================================================================
  if (isMeta) {
    return (
      <div className="flex flex-col">
        <div className="h-[2.5px] w-full bg-[#2563EB]/85 rounded-t-xl" />
        <div className="px-3 py-2.5 bg-[#F4F7FC] border-b border-blue-900/[0.06] flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-white ring-1 ring-inset ring-slate-900/8 flex items-center justify-center shrink-0">
            <BrandLogo brand="meta" className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            {renderEditableTitle('dark', 'text-[12.5px]')}
            <div className="text-[10px] text-slate-500 truncate mt-0.5">
              Patrocinado{node.trafficConfig?.utmCampaign ? ` · ${node.trafficConfig.utmCampaign}` : ''}
            </div>
          </div>
        </div>

        <div className="p-2.5 space-y-2">
          {/* Refined Deep Slate-Navy Ad Creative */}
          <div className="rounded-lg border border-slate-200/85 overflow-hidden bg-white">
            <div className="p-2.5 bg-gradient-to-br from-[#172554] via-[#1E3A5F] to-[#1E293B] text-white space-y-1.5">
              <div className="flex items-center justify-between text-[9.5px] text-blue-100/80">
                <span className="font-medium">Feed & Reels</span>
              </div>
              <div className="text-[11px] font-semibold leading-snug text-white/95">
                {node.subtitle || '—'}
              </div>
            </div>
            <div className="px-2.5 py-1.5 bg-[#FAFBFD] flex items-center justify-between gap-2 border-t border-slate-200/75">
              <div className="flex items-center gap-2.5 text-[10px] text-slate-500 font-mono tabular-nums">
                <ThumbsUp className="w-3 h-3 text-slate-400" />
                <MessageSquare className="w-3 h-3 text-slate-400" />
              </div>
              <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[9.5px] font-medium shrink-0">
                CTA
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums text-slate-500 px-0.5">
            <span>{node.trafficConfig?.ctr !== undefined ? `CTR ${node.trafficConfig.ctr.toFixed(1)}%` : 'CTR —'}</span>
            <span>{node.trafficConfig?.cpc !== undefined ? `CPC R$ ${node.trafficConfig.cpc.toFixed(2)}` : 'CPC —'}</span>
          </div>
        </div>

        <MetricsFooter node={node} />
      </div>
    );
  }

  // ============================================================================
  // 6. REAL WHATSAPP BUSINESS CHAT / BLAST / GROUP WINDOW (Official WhatsApp Logo)
  // ============================================================================
  if (isWA) {
    const windowActive = node.whatsappConfig?.window24hActive !== false;
    const isGroup = node.type === 'whatsapp_group';
    return (
      <div className="flex flex-col">
        <div className="h-[2.5px] w-full bg-[#15803D]/80 rounded-t-xl" />
        <div className="px-3.5 py-2.5 bg-[#F2F8F5] border-b border-emerald-900/[0.07] flex items-start gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-white ring-1 ring-inset ring-emerald-900/10 flex items-center justify-center shrink-0 mt-0.5">
            <BrandLogo brand="whatsapp" className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            {renderEditableTitle('dark')}
            <div className="flex items-center gap-1.5 text-[10.5px] text-slate-500 mt-0.5 flex-wrap">
              <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                {isGroup ? <Users className="w-3 h-3 shrink-0 text-emerald-700/80" /> : <User className="w-3 h-3 shrink-0 text-emerald-700/80" />}
                {isGroup ? 'Grupo VIP' : node.whatsappConfig?.owner || 'Sem dono'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-emerald-800/90 font-medium">
                {isGroup ? 'Aviso Grupo' : windowActive ? 'Janela 24h' : 'Template HSM'}
              </span>
            </div>
          </div>
        </div>

        <div className="p-3 bg-[#F6F8F7] space-y-2">
          {node.whatsappConfig?.customerCondition && (
            <div className="text-[10.5px] text-slate-600 leading-snug break-words px-0.5">
              <span className="font-semibold text-slate-800">Condição: </span>
              {node.whatsappConfig.customerCondition}
            </div>
          )}

          <div className="rounded-lg rounded-tr-xs bg-[#E6F4EC] border border-[#C6E3D2] px-3 py-2 text-[11.5px] text-slate-800 leading-relaxed whitespace-pre-wrap break-words">
            {node.whatsappConfig?.exactMessage || '—'}
            <div className="flex items-center justify-end gap-1 mt-1 text-[9.5px] font-mono tabular-nums text-emerald-900/60">
              <span>
                {node.whatsappConfig?.followUpDeadlineHours !== undefined
                  ? `prazo ${node.whatsappConfig.followUpDeadlineHours}h`
                  : 'prazo —'}
              </span>
              <CheckCheck className="w-3.5 h-3.5 text-sky-600/85" />
            </div>
          </div>

          {!isGroup && node.whatsappConfig?.nextStep && (
            <div className="pt-1 flex items-start gap-1.5 text-[10.5px] text-slate-600 leading-snug px-0.5">
              <ArrowRight className="w-3 h-3 text-emerald-700 shrink-0 mt-0.5" />
              <span className="break-words">{node.whatsappConfig.nextStep}</span>
            </div>
          )}
        </div>

        {(node.metrics.deliveryRate !== undefined ||
          node.metrics.bounceRate !== undefined ||
          node.metrics.optOutRate !== undefined) && (
          <div className="px-3.5 py-1 bg-[#FAFBFD] border-t border-slate-100 flex items-center justify-between text-[9.5px] font-mono tabular-nums text-slate-500">
            <span>Entr. {node.metrics.deliveryRate !== undefined ? `${node.metrics.deliveryRate}%` : '—'}</span>
            <span>Bounce {node.metrics.bounceRate !== undefined ? `${node.metrics.bounceRate}%` : '—'}</span>
            <span>Opt-out {node.metrics.optOutRate !== undefined ? `${node.metrics.optOutRate}%` : '—'}</span>
          </div>
        )}

        <MetricsFooter node={node} middleLabel="Resp." />
      </div>
    );
  }

  // ============================================================================
  // 7. AUDIENCE SEGMENT / BASE DE DISPARO
  // ============================================================================
  if (isSegment) {
    return (
      <div className="flex flex-col">
        <div className="h-[2.5px] w-full bg-emerald-700/70 rounded-t-xl" />
        <div className="px-3 py-2 bg-[#F2F8F5] border-b border-emerald-900/[0.06] flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          <div className="min-w-0 flex-1">{renderEditableTitle('dark')}</div>
        </div>
        <div className="p-3 space-y-2">
          <div className="text-[11px] text-slate-600 leading-snug">
            {node.subtitle || '—'}
          </div>
          <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
            <span className="font-semibold text-slate-900">{formatNumberBR(node.metrics.visitors)} contatos</span>
            <span className="text-slate-500 font-medium">Base</span>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 8. WHATSAPP POSITIVE REACTIONS (Abriu/Leu, Clicou Link, Respondeu 24h)
  // ============================================================================
  if (isPositiveWaReaction) {
    return (
      <div className="flex flex-col">
        <div className="h-[2.5px] w-full bg-emerald-600/65 rounded-t-xl" />
        <div className="p-3 space-y-2">
          <div className="flex items-start gap-2">
            <div className={`w-7 h-7 rounded-lg ${meta.badgeBg} ${meta.badgeText} flex items-center justify-center shrink-0`}>
              {node.type === 'wa_read' ? (
                <CheckCheck className="w-4 h-4 text-sky-700" />
              ) : node.type === 'wa_link_click' ? (
                <MousePointerClick className="w-4 h-4 text-emerald-700" />
              ) : (
                <CornerDownRight className="w-4 h-4 text-emerald-700" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              {renderEditableTitle('dark')}
              <div className="text-[11px] text-slate-500">{node.subtitle || 'Reação positiva'}</div>
            </div>
          </div>
          <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono tabular-nums">
            <span className="font-semibold text-slate-900">{formatNumberBR(node.metrics.visitors)} leads</span>
            <span className="font-semibold text-emerald-700">{node.metrics.conversionRate}%</span>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 9. PIX GERADO & PIX EXPIRADO (Official Pix Diamond Logo)
  // ============================================================================
  if (isPix) {
    const expired = node.type === 'pix_expired';
    return (
      <div className="flex flex-col">
        <div
          className={`h-[2.5px] w-full rounded-t-xl ${
            expired ? 'bg-rose-600/75' : 'bg-teal-600/75'
          }`}
        />
        <div
          className={`px-3 py-2 border-b flex items-center gap-2 ${
            expired ? 'bg-[#FFF5F6] border-rose-900/[0.06]' : 'bg-[#F0FAF9] border-teal-900/[0.06]'
          }`}
        >
          <div className="w-6 h-6 rounded-md bg-white ring-1 ring-inset ring-slate-900/8 flex items-center justify-center shrink-0">
            <BrandLogo brand="pix" className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">{renderEditableTitle('dark')}</div>
        </div>
        <div className="p-3 space-y-2">
          <div className="flex items-center gap-2.5">
            <QrCode className={`w-5 h-5 shrink-0 ${expired ? 'text-rose-600/80' : 'text-teal-700/85'}`} />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold text-slate-900">
                {expired ? 'Código Pix vencido' : 'Pix Copia e Cola enviado'}
              </div>
              <div className="text-[10px] text-slate-500 truncate">
                {node.subtitle || (expired ? 'Disparar recuperação' : 'Aguardando compensação')}
              </div>
            </div>
          </div>
          <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono tabular-nums">
            <span className="font-semibold text-slate-800">{formatNumberBR(node.metrics.visitors)} pix</span>
            <span className={`font-semibold ${expired ? 'text-rose-700' : 'text-teal-700'}`}>
              {node.metrics.conversionRate}% {expired ? 'recup.' : 'pagos'}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 10. NEGATIVE REACTIONS / TIMEOUT / FAILURES / NO-SHOW / LOST
  // ============================================================================
  if (isNegativeOrAlert) {
    const isWarn = node.type === 'wa_no_reply';
    return (
      <div className="flex flex-col">
        <div className={`h-[2.5px] w-full rounded-t-xl ${isWarn ? 'bg-amber-600/70' : 'bg-rose-600/70'}`} />
        <div className="p-3 space-y-2">
          <div className="flex items-start gap-2">
            <div className={`w-7 h-7 rounded-lg ${meta.badgeBg} ${meta.badgeText} flex items-center justify-center shrink-0`}>
              {node.type === 'opt_out' ? (
                <Ban className="w-4 h-4" />
              ) : node.type === 'wa_no_reply' ? (
                <Clock className="w-4 h-4" />
              ) : node.type === 'no_show' ? (
                <CalendarX2 className="w-4 h-4" />
              ) : node.type === 'lead_lost' ? (
                <UserX className="w-4 h-4" />
              ) : (
                <AlertTriangle className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              {renderEditableTitle('dark')}
              <div className="text-[11px] text-slate-500 truncate">{node.subtitle || 'Evento de atenção'}</div>
              {renderOfferAndSlaBar()}
            </div>
          </div>
          <div
            className={`pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono tabular-nums ${
              isWarn ? 'text-amber-800' : 'text-rose-800'
            }`}
          >
            <span className="font-semibold text-slate-900">{formatNumberBR(node.metrics.visitors)} leads</span>
            <span className="font-semibold">{node.metrics.conversionRate}%</span>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 10B. AUTOMAÇÃO ATIVA (MAESTRO) — Blocos Lego (Quando / Esperar / Se / Fazer)
  // ============================================================================
  if (isAutomationNodeType(node.type)) {
    const cfg = node.automationConfig;
    const isEnabled = Boolean(cfg?.enabled);
    const barColor =
      node.type === 'auto_trigger'
        ? 'bg-amber-500'
        : node.type === 'auto_wait'
          ? 'bg-sky-500'
          : node.type === 'auto_condition'
            ? 'bg-violet-500'
            : 'bg-emerald-500';
    const headerBg =
      node.type === 'auto_trigger'
        ? 'bg-amber-50/90 border-amber-500/20'
        : node.type === 'auto_wait'
          ? 'bg-sky-50/90 border-sky-500/20'
          : node.type === 'auto_condition'
            ? 'bg-violet-50/90 border-violet-500/20'
            : 'bg-emerald-50/90 border-emerald-500/20';
    const roleTag =
      node.type === 'auto_trigger'
        ? 'QUANDO'
        : node.type === 'auto_wait'
          ? 'ESPERAR'
          : node.type === 'auto_condition'
            ? 'SE'
            : 'FAZER';

    const detailLine =
      node.type === 'auto_trigger'
        ? cfg?.triggerEvent === 'conversion_below'
          ? `Conversão < ${cfg.thresholdPercent ?? 0}%`
          : cfg?.triggerEvent
            ? AUTOMATION_TRIGGER_LABELS[cfg.triggerEvent]
            : 'Gatilho não definido'
        : node.type === 'auto_wait'
          ? (() => {
              if (cfg?.waitMinutes === undefined) return 'Tempo não definido';
              const mins = Math.max(0, Number(cfg.waitMinutes));
              return mins >= 1440 && mins % 1440 === 0
                ? `Aguardar ${mins / 1440} dia(s)`
                : mins >= 60 && mins % 60 === 0
                  ? `Aguardar ${mins / 60} hora(s)`
                  : `Aguardar ${mins} min`;
            })()
          : node.type === 'auto_condition'
            ? cfg?.conditionKind
              ? AUTOMATION_CONDITION_LABELS[cfg.conditionKind]
              : 'Condição não definida'
            : cfg?.actionKind
              ? AUTOMATION_ACTION_LABELS[cfg.actionKind]
              : 'Ação não definida';

    const subHint =
      node.type === 'auto_action'
        ? cfg?.actionKind === 'webhook_post'
          ? cfg.webhookUrl || '—'
          : cfg?.message || '—'
        : node.subtitle || '—';

    return (
      <div className="flex flex-col h-full">
        <div className={`h-[3px] w-full rounded-t-xl ${barColor}`} />
        <div className={`px-3 py-2 border-b flex items-center justify-between gap-2 ${headerBg}`}>
          <div className="flex items-center gap-1.5 min-w-0">
            <span className={`text-[9px] font-mono font-bold tracking-wider px-1.5 py-0.5 rounded bg-white/90 border border-black/10 text-slate-800 shrink-0`}>
              {roleTag}
            </span>
            <div className="min-w-0 flex-1">{renderEditableTitle('dark', 'text-[12px]')}</div>
          </div>
          {node.type === 'auto_trigger' && (
            <Zap className={`w-3.5 h-3.5 shrink-0 ${isEnabled ? 'text-amber-600' : 'text-slate-400'}`} />
          )}
        </div>
        <div className="p-3 flex-1 flex flex-col justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <div className="text-[11.5px] font-semibold text-slate-900 truncate">{detailLine}</div>
            <div className="text-[10.5px] text-slate-500 truncate">{subHint}</div>
          </div>
          <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 text-[10px] font-mono">
            <span
              className={`inline-flex items-center gap-1 font-semibold px-1.5 py-0.5 rounded border ${
                isEnabled
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-50 text-slate-500 border-dashed border-slate-300'
              }`}
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isEnabled ? 'bg-emerald-500' : 'bg-slate-400'}`} />
              {isEnabled ? 'LIGADO' : 'RASCUNHO'}
            </span>
            <span className="text-slate-400">Maestro</span>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 11. CONDITION IF/ELSE ROUTER (Bifurcação Sim / Não)
  // ============================================================================
  if (isCondition) {
    const ratioA = node.themeConfig?.splitRatioA ?? 50;
    return (
      <div className="flex flex-col">
        <div className="h-[2.5px] w-full bg-violet-600/70 rounded-t-xl" />
        <div className="px-3 py-2 bg-[#F6F4FF] border-b border-violet-900/[0.06] flex items-center gap-2">
          <GitFork className="w-3.5 h-3.5 text-violet-700 shrink-0" />
          <div className="min-w-0 flex-1">{renderEditableTitle('dark', 'text-[12px]')}</div>
        </div>
        <div className="p-3 space-y-2">
          <div className="text-[11px] text-slate-700 truncate">
            <span className="font-semibold text-violet-900">Se:</span>{' '}
            {node.themeConfig?.conditionExpr || node.subtitle || '—'}
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono tabular-nums">
            <div className="rounded-md bg-[#F0F7F4] border border-emerald-700/15 px-2 py-1 text-emerald-800 font-semibold text-center">
              Sim · {ratioA}%
            </div>
            <div className="rounded-md bg-[#FFF5F6] border border-rose-600/15 px-2 py-1 text-rose-800 font-semibold text-center">
              Não · {100 - ratioA}%
            </div>
          </div>
          <div className="text-center text-[10px] font-mono tabular-nums text-slate-500">
            {formatNumberBR(node.metrics.visitors)} avaliados
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 12. WIDE INBOX ENVELOPE BAR — Email Broadcast / Sequence / Resend
  // ============================================================================
  if (isEmail) {
    const openRate = node.metrics.openRate;
    const clickRate = node.metrics.clickRate;
    return (
      <div className="flex flex-col">
        <div className="h-[2.5px] w-full bg-amber-600/65 rounded-t-xl" />
        <div className="px-3.5 py-2 bg-[#FFFBF2] border-b border-amber-900/[0.06] flex items-center gap-2">
          <Mail className="w-3.5 h-3.5 text-amber-800 shrink-0" />
          <div className="min-w-0 flex-1">{renderEditableTitle('dark')}</div>
          <span className="text-[10px] font-mono tabular-nums font-medium text-amber-900/80 shrink-0">
            {node.type === 'email_resend_unopened' ? 'Reenvio' : openRate !== undefined ? `${openRate}% abr.` : '—'}
          </span>
        </div>

        <div className="p-3 space-y-2">
          <div className="text-[11.5px] text-slate-700 leading-snug break-words">
            <span className="font-medium text-slate-500">Assunto: </span>
            {node.themeConfig?.emailSubject || node.subtitle || '—'}
          </div>

          <div className="space-y-1.5">
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
              <div
                style={{ width: `${Math.min(100, openRate ?? 0)}%` }}
                className="bg-amber-600/75 h-full rounded-full"
              />
            </div>
            <div className="flex justify-between text-[10px] font-mono tabular-nums text-slate-500">
              <span>{formatNumberBR(node.metrics.visitors)} envios</span>
              <span>Abertura {openRate !== undefined ? `${openRate}%` : '—'}</span>
              <span className="text-slate-900 font-semibold">Clique {clickRate !== undefined ? `${clickRate}%` : '—'}</span>
            </div>
            {(node.metrics.deliveryRate !== undefined ||
              node.metrics.bounceRate !== undefined ||
              node.metrics.optOutRate !== undefined) && (
              <div className="pt-1 border-t border-slate-100 flex justify-between text-[9.5px] font-mono tabular-nums text-slate-400">
                <span>Entr. {node.metrics.deliveryRate !== undefined ? `${node.metrics.deliveryRate}%` : '—'}</span>
                <span>Bounce {node.metrics.bounceRate !== undefined ? `${node.metrics.bounceRate}%` : '—'}</span>
                <span>Descad. {node.metrics.optOutRate !== undefined ? `${node.metrics.optOutRate}%` : '—'}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 13. COMPACT DASHED-AMBER ORDER BUMP BOX
  // ============================================================================
  if (node.type === 'order_bump') {
    return (
      <div className="p-3.5 space-y-2.5">
        <div className="flex items-start gap-2.5">
          <div className="w-5 h-5 rounded-md bg-amber-600/12 ring-1 ring-inset ring-amber-700/25 flex items-center justify-center shrink-0 mt-0.5">
            <Check className="w-3.5 h-3.5 text-amber-800 stroke-[2.5]" />
          </div>
          <div className="min-w-0 flex-1">
            {renderEditableTitle('dark')}
            <div className="text-[11px] font-medium text-amber-800/90 mt-0.5">
              {node.subtitle || (ticket > 0 ? `+ ${formatCurrencyBRL(ticket)} no checkout` : '—')}
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-amber-900/[0.08] flex items-center justify-between text-[11px] font-mono tabular-nums">
          <span className="text-slate-700 font-semibold">{formatNumberBR(node.metrics.visitors)}</span>
          <span className="text-slate-600 font-medium">{node.metrics.conversionRate}%</span>
          <span className="text-emerald-700 font-semibold">{formatCurrencyBRL(node.metrics.revenue)}</span>
        </div>
        {(linkedProductName || (dossierCount && dossierCount > 0)) && (
          <div className="text-[10px] text-amber-900/70 truncate font-medium">
            {linkedProductName ? `Produto: ${linkedProductName}` : ''}
            {linkedProductName && dossierCount && dossierCount > 0 ? ' · ' : ''}
            {dossierCount && dossierCount > 0 ? `Dossiê (${dossierCount})` : ''}
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // 14. BROWSER WINDOW PAGES (Sleek monochrome architectural chrome)
  // ============================================================================
  if (node.category === 'page') {
    const cleanUrl = (node.url || node.subtitle || `/${node.type.replace(/_/g, '-')}`)
      .replace(/^https?:\/\//, '')
      .slice(0, 34);

    return (
      <div className="flex flex-col">
        <div className="bg-[#F8F9FB] border-b border-slate-200/75 px-3 py-2 rounded-t-xl flex items-center gap-2">
          <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
            <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
            <span className="w-1.5 h-1.5 rounded-full bg-slate-300" />
          </div>
          <div className="flex-1 bg-white border border-slate-200/75 rounded-md px-2 py-0.5 text-[10px] font-mono text-slate-500 truncate">
            {cleanUrl}
          </div>
        </div>

        <div className="p-3 bg-white space-y-2.5">
          <div className="flex items-start gap-2">
            <div className={`w-6 h-6 rounded-md ${meta.badgeBg} ${meta.badgeText} flex items-center justify-center shrink-0 mt-0.5`}>
              {node.type === 'checkout' && platformBrand ? (
                <BrandLogo brand={platformBrand} className="w-4 h-4" />
              ) : (
                meta.icon
              )}
            </div>
            <div className="min-w-0 flex-1">{renderEditableTitle('dark')}</div>
            {node.type === 'checkout' && platformBrand && (
              <span className="text-[9.5px] font-semibold text-slate-500 capitalize shrink-0 mt-0.5">
                {platformBrand}
              </span>
            )}
          </div>

          <FullPageAnatomy type={node.type} ticket={ticket} />
          {renderOfferAndSlaBar()}
          {(linkedProductName || (dossierCount && dossierCount > 0)) && (
            <div className="text-[10px] text-slate-500 truncate pt-1 border-t border-slate-100">
              {linkedProductName ? `Produto: ${linkedProductName}` : ''}
              {linkedProductName && dossierCount && dossierCount > 0 ? ' · ' : ''}
              {dossierCount && dossierCount > 0 ? `Dossiê (${dossierCount})` : ''}
            </div>
          )}
        </div>

        <MetricsFooter node={node} />
      </div>
    );
  }

  // ============================================================================
  // 15. EMERALD PURCHASE / ASSISTED SALE / MRR / CONTRACT RECEIPT
  // ============================================================================
  if (isPurchase) {
    const isAssisted = node.type === 'assisted_sale';
    const isMrr = node.type === 'subscription_mrr';
    return (
      <div className="flex flex-col">
        <div className="h-[2.5px] w-full bg-[#059669]/80 rounded-t-xl" />
        <div className="px-3.5 py-2.5 bg-[#F2F9F5] border-b border-emerald-900/[0.06] flex items-center gap-2">
          {isAssisted ? (
            <div className="w-6 h-6 rounded-md bg-white ring-1 ring-inset ring-emerald-900/10 flex items-center justify-center shrink-0">
              <BrandLogo brand="whatsapp" className="w-3.5 h-3.5" />
            </div>
          ) : platformBrand ? (
            <div className="w-6 h-6 rounded-md bg-white ring-1 ring-inset ring-emerald-900/10 flex items-center justify-center shrink-0">
              <BrandLogo brand={platformBrand} className="w-3.5 h-3.5" />
            </div>
          ) : isMrr ? (
            <Repeat className="w-4 h-4 text-emerald-700 shrink-0" />
          ) : (
            <BadgeDollarSign className="w-4 h-4 text-emerald-700 shrink-0" />
          )}
          <div className="min-w-0 flex-1">{renderEditableTitle('dark')}</div>
          <span className="text-[10.5px] font-mono tabular-nums font-semibold text-emerald-800 shrink-0">
            {isMrr ? 'MRR' : `${node.metrics.conversionRate}%`}
          </span>
        </div>

        <div className="p-3.5 bg-white space-y-2">
          <div className="text-[22px] font-mono font-bold text-[#065F46] tabular-nums tracking-tight leading-none">
            {formatCurrencyBRL(node.metrics.revenue)}
          </div>
          <div className="pt-2 border-t border-dashed border-emerald-900/15 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600">
            <span className="font-medium text-slate-800">
              {formatNumberBR(node.metrics.visitors)} {isMrr ? 'assin.' : 'vendas'}
            </span>
            <span>× {ticket > 0 ? formatCurrencyBRL(ticket) : '—'}</span>
          </div>
          {renderOfferAndSlaBar()}
          {(linkedProductName || (dossierCount && dossierCount > 0)) && (
            <div className="text-[10px] text-slate-500 truncate">
              {linkedProductName ? `Produto: ${linkedProductName}` : ''}
              {linkedProductName && dossierCount && dossierCount > 0 ? ' · ' : ''}
              {dossierCount && dossierCount > 0 ? `Dossiê (${dossierCount})` : ''}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // 16. REFUND / CHARGEBACK ABATEMENT CARD
  // ============================================================================
  if (isRefund) {
    return (
      <div className="flex flex-col">
        <div className="h-[2.5px] w-full bg-rose-600/75 rounded-t-xl" />
        <div className="px-3.5 py-2 bg-[#FFF5F6] border-b border-rose-900/[0.06] flex items-center gap-2">
          <RotateCcw className="w-3.5 h-3.5 text-rose-700 shrink-0" />
          <div className="min-w-0 flex-1">{renderEditableTitle('dark')}</div>
        </div>
        <div className="p-3.5 bg-white space-y-2">
          <div className="text-xl font-mono font-bold text-rose-700 tabular-nums leading-none">
            - {formatCurrencyBRL(node.metrics.revenue)}
          </div>
          <div className="pt-2 border-t border-dashed border-rose-900/15 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-500">
            <span>{formatNumberBR(node.metrics.visitors)} pedidos</span>
            <span>Abate receita</span>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 17. COMMERCIAL CALL / CLOSER CARD
  // ============================================================================
  if (isSalesCall) {
    const showRate = node.themeConfig?.showRate;
    const duration = node.themeConfig?.callDurationMin;
    return (
      <div className="flex flex-col">
        <div className="h-[2.5px] w-full bg-amber-600/75 rounded-t-xl" />
        <div className="px-3.5 py-2.5 bg-[#FFFBF2] border-b border-amber-900/[0.06] flex items-center gap-2">
          <CalendarClock className="w-3.5 h-3.5 text-amber-800 shrink-0" />
          <div className="min-w-0 flex-1">{renderEditableTitle('dark')}</div>
          <span className="text-[10px] font-mono tabular-nums text-amber-900/75 shrink-0">
            {duration !== undefined ? `${duration}m` : '—'}
          </span>
        </div>

        <div className="p-3.5 space-y-2.5">
          {node.subtitle && (
            <div className="text-[11px] text-slate-600 break-words">{node.subtitle}</div>
          )}
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-600">
              <span>Comparecimento</span>
              <span className="font-semibold text-slate-900">{showRate !== undefined ? `${showRate}%` : '—'}</span>
            </div>
            <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div style={{ width: `${Math.min(100, showRate ?? 0)}%` }} className="h-full bg-amber-600/75 rounded-full" />
            </div>
          </div>
        </div>

        <MetricsFooter node={node} />
      </div>
    );
  }

  // ============================================================================
  // 18. DARK TECHNICAL TERMINAL BAR — Webhook / CRM Tag
  // ============================================================================
  if (isTech) {
    return (
      <div className="p-3 space-y-2 text-white">
        <div className="flex items-center gap-2">
          {node.type === 'crm_tag' ? (
            <Tag className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : platformBrand ? (
            <BrandLogo brand={platformBrand} className="w-4 h-4 shrink-0" />
          ) : (
            <Webhook className="w-4 h-4 text-sky-400 shrink-0" />
          )}
          <div className="min-w-0 flex-1">{renderEditableTitle('light')}</div>
        </div>
        <div className="rounded bg-slate-900 border border-slate-800 px-2.5 py-1.5 text-[11px] font-mono text-emerald-300 break-all">
          {node.themeConfig?.webhookEndpoint ||
            (node.type === 'crm_tag' ? 'Sem tag definida' : 'Sem endpoint definido')}
        </div>
        <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-400">
          <span>{formatNumberBR(node.metrics.visitors)} eventos</span>
          <span className="text-emerald-400 font-semibold">{node.metrics.conversionRate}%</span>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 19. SPLIT A/B BRANCH ROUTER
  // ============================================================================
  if (isSplit) {
    const ratioA = node.themeConfig?.splitRatioA ?? 50;
    return (
      <div className="flex flex-col">
        <div className="h-[2.5px] w-full bg-indigo-600/70 rounded-t-xl" />
        <div className="px-3 py-2 bg-[#F4F6FD] border-b border-indigo-900/[0.06] flex items-center gap-2">
          <GitBranch className="w-3.5 h-3.5 text-indigo-700 shrink-0" />
          <div className="min-w-0 flex-1">{renderEditableTitle('dark', 'text-[12px]')}</div>
        </div>
        <div className="p-3 space-y-2">
          <div className="h-2 w-full rounded-full overflow-hidden flex bg-slate-100">
            <div style={{ width: `${ratioA}%` }} className="bg-indigo-600/80 h-full" />
            <div className="bg-slate-400/70 flex-1 h-full" />
          </div>
          <div className="flex justify-between text-[10.5px] font-mono tabular-nums">
            <span className="font-semibold text-indigo-800">A {ratioA}%</span>
            <span className="text-slate-400">{formatNumberBR(node.metrics.visitors)}</span>
            <span className="font-semibold text-slate-600">B {100 - ratioA}%</span>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 20. MOBILE LOCKSCREEN NOTIFICATION — SMS / Push & VOICE DROP
  // ============================================================================
  if (isSms || isVoice) {
    return (
      <div className="flex flex-col">
        <div className={`h-[2.5px] w-full rounded-t-xl ${isVoice ? 'bg-violet-600/65' : 'bg-orange-600/65'}`} />
        <div className="p-3 space-y-2">
          <div className="flex items-center gap-2">
            <div
              className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ring-1 ring-inset ${
                isVoice
                  ? 'bg-[#F5F3FF] text-violet-700 ring-violet-600/15'
                  : 'bg-[#FFF6F0] text-orange-700 ring-orange-600/15'
              }`}
            >
              {isVoice ? <Mic className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
            </div>
            <div className="min-w-0 flex-1">{renderEditableTitle('dark', 'text-[12px]')}</div>
            <span className="text-[10px] font-mono tabular-nums text-slate-400 shrink-0">
              {isVoice ? 'áudio' : '—'}
            </span>
          </div>
          {isVoice ? (
            <div className="rounded-lg bg-[#F7F6FC] border border-violet-900/[0.08] px-2.5 py-2 flex items-center gap-2.5">
              <div className="w-6 h-6 rounded-full bg-slate-900 text-white flex items-center justify-center shrink-0">
                <Play className="w-3 h-3 fill-white ml-0.5" />
              </div>
              <div className="flex-1 flex items-center gap-0.5 h-4">
                {[4, 8, 12, 7, 14, 10, 6, 13, 9, 5, 11, 7].map((h, idx) => (
                  <span
                    key={idx}
                    style={{ height: h }}
                    className="w-[3px] rounded-full bg-violet-300/80"
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="text-[11px] text-slate-600 leading-snug break-words">
              {node.themeConfig?.emailSubject || '—'}
            </div>
          )}
          <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-500">
            <span>{formatNumberBR(node.metrics.visitors)} envios</span>
            <span className={`font-semibold ${isVoice ? 'text-violet-800' : 'text-orange-800'}`}>
              {node.metrics.openRate !== undefined ? `${node.metrics.openRate}% leitura` : 'leitura —'}
            </span>
            <span>{node.metrics.conversionRate}% cliq.</span>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // 21. MANYCHAT DM / INSTAGRAM BIO / INFLUENCER / NATIVE / QR / AFFILIATE
  // ============================================================================
  if (isSocialSource) {
    return (
      <div className="flex flex-col">
        <div className="h-[2.5px] w-full bg-slate-400/70 rounded-t-xl" />
        <div className="p-3 space-y-2.5">
          <div className="flex items-start gap-2">
            <div className={`w-7 h-7 rounded-lg ${meta.badgeBg} ${meta.badgeText} flex items-center justify-center shrink-0`}>
              {node.type === 'manychat_dm' ? (
                <BrandLogo brand="manychat" className="w-4 h-4" />
              ) : node.type === 'direct_social' ? (
                <BrandLogo brand="instagram" className="w-4 h-4" />
              ) : node.type === 'qr_offline' ? (
                <QrCode className="w-4 h-4" />
              ) : node.type === 'influencer_collab' ? (
                <Award className="w-4 h-4" />
              ) : node.type === 'native_ads' ? (
                <Briefcase className="w-4 h-4" />
              ) : (
                <Users className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0 flex-1">{renderEditableTitle('dark')}</div>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-[10.5px] font-mono text-slate-700">
            <Link2 className="w-3 h-3 text-indigo-600 shrink-0" />
            <span className="truncate">
              {node.trafficConfig?.utmCampaign || '—'}
            </span>
          </div>
        </div>
        <MetricsFooter node={node} />
      </div>
    );
  }

  // ============================================================================
  // 22. MILESTONE ACTION — Form Submit / Add to Cart / Video 75% Retention
  // ============================================================================
  if (isMilestone) {
    return (
      <div className="p-3 space-y-2">
        <div className="flex items-center gap-2">
          <div className={`w-7 h-7 rounded-lg ${meta.badgeBg} ${meta.badgeText} flex items-center justify-center shrink-0`}>
            {node.type === 'add_to_cart' ? (
              <ShoppingCart className="w-4 h-4" />
            ) : node.type === 'video_retention' ? (
              <Video className="w-4 h-4" />
            ) : (
              <MousePointerClick className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0 flex-1">{renderEditableTitle('dark', 'text-[12px]')}</div>
        </div>
        {node.type === 'video_retention' && (
          <div className="h-1.5 w-full bg-blue-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-600 rounded-full"
              style={{ width: `${Math.min(100, Math.max(0, node.metrics.conversionRate))}%` }}
            />
          </div>
        )}
        <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono tabular-nums">
          <span className="inline-flex items-center gap-1 text-slate-800 font-semibold">
            <Eye className="w-3.5 h-3.5 text-slate-400" />
            {formatNumberBR(node.metrics.visitors)}
          </span>
          <span className="font-semibold text-emerald-700">{node.metrics.conversionRate}%</span>
        </div>
      </div>
    );
  }

  if (isLifecycleOrTrigger) {
    const isPositiveState =
      node.type === 'customer_active' ||
      node.type === 'customer_vip' ||
      node.type === 'meeting_showup' ||
      node.type === 'lead_mql' ||
      node.type === 'lead_sql' ||
      node.type === 'lead_opportunity';
    const isOfferTrigger = node.type === 'offer_lot_change';
    return (
      <div className="flex flex-col">
        <div
          className={`h-[2.5px] w-full rounded-t-xl ${
            isPositiveState
              ? 'bg-emerald-600/75'
              : isOfferTrigger
                ? 'bg-amber-600/75'
                : 'bg-zinc-400/75'
          }`}
        />
        <div className="p-3 space-y-2">
          <div className="flex items-start gap-2">
            <div
              className={`w-7 h-7 rounded-lg ${meta.badgeBg} ${meta.badgeText} flex items-center justify-center shrink-0`}
            >
              {meta.icon}
            </div>
            <div className="min-w-0 flex-1">
              {renderEditableTitle('dark')}
              <div className="text-[11px] text-slate-500 truncate">
                {node.subtitle || CATEGORY_LABELS[node.category]}
              </div>
              {renderOfferAndSlaBar()}
            </div>
          </div>
          <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-mono tabular-nums">
            <span className="font-semibold text-slate-900">
              {formatNumberBR(node.metrics.visitors)} leads
            </span>
            <span
              className={`font-semibold ${
                isPositiveState ? 'text-emerald-700' : 'text-slate-600'
              }`}
            >
              {node.metrics.conversionRate}%
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (getExtendedNodeSpec(node.type)) {
    return (
      <ExtendedNodeCardPreview
        node={node}
        titleNode={renderEditableTitle('dark')}
        offerAndSlaBar={renderOfferAndSlaBar()}
      />
    );
  }

  return (
    <div className="flex flex-col">
      <div className="p-3 space-y-2">
        <div className="flex items-start gap-2">
          <div className={`w-7 h-7 rounded-lg ${meta.badgeBg} ${meta.badgeText} flex items-center justify-center shrink-0`}>
            {meta.icon}
          </div>
          <div className="min-w-0 flex-1">
            {renderEditableTitle('dark')}
            <div className="text-[11px] text-slate-500 break-words">
              {node.subtitle || CATEGORY_LABELS[node.category]}
            </div>
            {renderOfferAndSlaBar()}
          </div>
        </div>
      </div>
      <MetricsFooter node={node} />
    </div>
  );
}

/**
 * Rich, zero-placeholder-bar page anatomies inside Browser Windows.
 */
function FullPageAnatomy({ type, ticket }: { type: NodeTypeId; ticket: number }) {
  if (type === 'vsl') {
    return (
      <div className="space-y-2.5 select-none">
        <div className="h-24 rounded-lg bg-gradient-to-br from-[#0F172A] to-[#1E293B] flex items-center justify-center relative border border-slate-900/10">
          <div className="w-9 h-9 rounded-full bg-white/12 border border-white/25 backdrop-blur-xs flex items-center justify-center">
            <Play className="w-3.5 h-3.5 fill-white text-white ml-0.5" />
          </div>
          <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-white/15 text-[7.5px] font-mono font-semibold text-white/90">
            VSL
          </span>
          <div className="absolute bottom-2 left-2.5 right-2.5 h-[3px] bg-white/15 rounded-full overflow-hidden" />
        </div>
        <div className="h-6 bg-slate-900 rounded-md text-[8.5px] font-semibold text-white flex items-center justify-center tracking-wide">
          CTA
        </div>
      </div>
    );
  }

  if (type === 'presell' || type === 'quiz_interactive') {
    const isQuiz = type === 'quiz_interactive';
    return (
      <div className="space-y-2.5 select-none">
        <div className="h-12 rounded-lg bg-gradient-to-br from-[#1E293B] to-[#312E81] text-white px-2.5 flex flex-col justify-center">
          <span className="text-[8px] font-medium text-indigo-200">
            {isQuiz ? 'Quiz' : 'Presell'}
          </span>
          <span className="text-[10px] font-semibold leading-tight mt-0.5">
            {isQuiz ? 'Perguntas' : 'Conteúdo'}
          </span>
        </div>
        <div className="space-y-1.5">
          {['A', 'B', 'C'].map((k) => (
            <div
              key={k}
              className="flex items-center gap-2 px-2 py-1 rounded-md border border-slate-200/80 bg-[#FAFBFD] text-[9.5px] text-slate-500"
            >
              <span className="font-mono font-semibold text-indigo-700">{k}</span>
              <span className="h-1.5 flex-1 rounded bg-slate-200" />
            </div>
          ))}
        </div>
        <div className="h-5 bg-slate-900 rounded-md text-[8.5px] font-semibold text-white flex items-center justify-center">
          CTA
        </div>
      </div>
    );
  }

  if (type === 'vip_group_page') {
    return (
      <div className="space-y-2.5 select-none py-1">
        <div className="rounded-lg bg-[#F2F8F5] border border-emerald-900/[0.08] p-2.5 flex items-center gap-2.5">
          <BrandLogo brand="whatsapp" className="w-6 h-6 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-semibold text-slate-900">Grupo WhatsApp</div>
            <div className="text-[8.5px] text-emerald-800/80">Entrada</div>
          </div>
        </div>
        <div className="h-6 bg-[#15803D] rounded-md text-[8.5px] font-semibold text-white flex items-center justify-center">
          CTA
        </div>
      </div>
    );
  }

  if (type === 'calendar_booking') {
    return (
      <div className="space-y-2 select-none">
        <div className="flex items-center justify-between text-[9px] font-semibold text-slate-700">
          <span className="inline-flex items-center gap-1">
            <Calendar className="w-3 h-3 text-slate-500" />
            Agenda
          </span>
          <span className="font-mono text-slate-400">—</span>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {[1, 2, 3, 4, 5, 6].map((slot) => (
            <div key={slot} className="h-5 rounded-md border bg-[#FAFBFD] border-slate-200/80" />
          ))}
        </div>
        <div className="h-5 bg-slate-900 rounded-md text-[8.5px] font-semibold text-white flex items-center justify-center">
          Confirmar
        </div>
      </div>
    );
  }

  if (type === 'ecommerce_cart') {
    return (
      <div className="space-y-2 select-none">
        <div className="rounded-lg border border-slate-200/80 bg-[#FAFBFD] p-2 flex items-center gap-2">
          <div className="w-9 h-9 rounded-md bg-[#FFF6F0] ring-1 ring-inset ring-orange-600/15 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4 text-orange-700" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-semibold text-slate-900 truncate">Carrinho</div>
            <div className="text-[9.5px] font-mono font-semibold text-emerald-700">
              {ticket > 0 ? formatCurrencyBRL(ticket) : '—'}
            </div>
          </div>
        </div>
        <div className="h-5 bg-slate-900 rounded-md text-[8.5px] font-semibold text-white flex items-center justify-center">
          Checkout
        </div>
      </div>
    );
  }

  if (type === 'members_area') {
    return (
      <div className="space-y-2 select-none">
        <div className="rounded-lg bg-[#1E1B4B] text-white p-2 flex items-center justify-between">
          <span className="text-[9.5px] font-semibold">Área de Membros</span>
        </div>
        <div className="space-y-1">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="flex items-center gap-1.5 px-2 py-1 rounded-md border border-slate-200/80 bg-[#FAFBFD] text-[9px] text-slate-500"
            >
              <Play className="w-2.5 h-2.5 shrink-0 text-indigo-600" />
              <span className="h-1.5 flex-1 rounded bg-slate-200" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (type === 'landing') {
    return (
      <div className="space-y-2 select-none">
        <div className="rounded-lg bg-gradient-to-br from-[#0F172A] to-[#1E3A5F] text-white p-2.5 space-y-1.5">
          <div className="h-2 w-4/5 rounded bg-white/75" />
          <div className="h-1.5 w-3/5 rounded bg-white/35" />
          <div className="h-4 bg-white text-slate-900 rounded text-[8px] font-semibold flex items-center justify-center w-2/5 mt-1">
            CTA
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {[1, 2, 3].map((b) => (
            <div key={b} className="h-5 rounded-md border border-slate-200/80 bg-[#FAFBFD]" />
          ))}
        </div>
      </div>
    );
  }

  if (type === 'checkout') {
    return (
      <div className="space-y-2 select-none">
        <div className="flex items-center justify-between text-[9.5px] text-emerald-800 bg-[#F2F9F5] border border-emerald-900/[0.08] rounded-md px-2 py-1">
          <span className="inline-flex items-center gap-1 font-medium">
            <Lock className="w-3 h-3 text-emerald-700" />
            Checkout
          </span>
          <span className="font-mono tabular-nums font-semibold">
            {ticket > 0 ? formatCurrencyBRL(ticket) : '—'}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-2">
          <div className="col-span-3 space-y-1.5">
            <div className="h-4 bg-[#FAFBFD] border border-slate-200 rounded" />
            <div className="grid grid-cols-2 gap-1">
              <div className="h-5 rounded bg-[#F0FAF9] border border-teal-600/40 text-[8px] font-semibold text-teal-800 flex items-center justify-center gap-1">
                <BrandLogo brand="pix" className="w-3 h-3" />
                Pix
              </div>
              <div className="h-5 rounded bg-white border border-slate-200 text-[8px] font-medium text-slate-600 flex items-center justify-center gap-1">
                <CreditCard className="w-3 h-3 text-slate-400" />
                Cartão
              </div>
            </div>
            <div className="h-5 bg-[#065F46] rounded text-[8px] font-semibold text-white flex items-center justify-center">
              Pagar
            </div>
          </div>
          <div className="col-span-2 rounded-md border border-slate-200/80 bg-[#FAFBFD] p-1.5 flex flex-col justify-between text-[8px]">
            <span className="font-semibold text-slate-700">Resumo</span>
            <div className="pt-1 border-t border-slate-200/80 font-mono tabular-nums font-semibold text-slate-900">
              {ticket > 0 ? formatCurrencyBRL(ticket) : '—'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (type === 'upsell') {
    return (
      <div className="space-y-2 py-0.5 select-none">
        <div className="flex justify-between text-[8px] font-mono text-slate-500 font-medium">
          <span>Upsell</span>
          <span className="text-emerald-700">{ticket > 0 ? formatCurrencyBRL(ticket) : '—'}</span>
        </div>
        <div className="h-1 w-full bg-slate-100 rounded-full overflow-hidden" />
        <div className="h-6 bg-[#065F46] rounded-md text-[8.5px] font-semibold text-white flex items-center justify-center">
          Aceitar
        </div>
        <div className="text-center text-[8px] text-slate-400">Recusar</div>
      </div>
    );
  }

  if (type === 'downsell') {
    return (
      <div className="space-y-2 py-1 text-center select-none">
        <div className="text-[11px] font-mono font-semibold text-slate-800">
          {ticket > 0 ? formatCurrencyBRL(ticket) : '—'}
        </div>
        <div className="text-[9.5px] text-slate-500">Downsell</div>
        <div className="h-6 bg-slate-900 rounded-md text-[8.5px] font-semibold text-white flex items-center justify-center">
          CTA
        </div>
      </div>
    );
  }

  if (type === 'webinar_live') {
    return (
      <div className="space-y-2 select-none">
        <div className="grid grid-cols-3 gap-1.5 h-24">
          <div className="col-span-2 rounded-md bg-slate-900 relative flex items-center justify-center">
            <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-rose-600/90 text-[7px] font-semibold text-white">
              Live
            </span>
            <Play className="w-5 h-5 fill-white/90 text-white/90" />
          </div>
          <div className="rounded-md bg-[#FAFBFD] border border-slate-200/80 p-1.5 flex flex-col justify-between text-[7.5px]">
            <span className="font-semibold text-slate-600">Chat</span>
            <div className="space-y-1">
              <div className="h-2.5 bg-white border border-slate-200/70 rounded" />
              <div className="h-2.5 bg-white border border-slate-200/70 rounded" />
            </div>
          </div>
        </div>
        <div className="h-5 bg-slate-900 rounded-md text-[8px] font-semibold text-white flex items-center justify-center">
          CTA
        </div>
      </div>
    );
  }

  if (type === 'webinar_reg') {
    return (
      <div className="space-y-2 select-none">
        <div className="rounded-lg bg-[#F4F6FD] border border-indigo-900/[0.08] p-2 flex items-center gap-2">
          <Video className="w-4 h-4 text-indigo-700 shrink-0" />
          <div className="min-w-0">
            <div className="text-[10px] font-semibold text-slate-900">Inscrição</div>
            <div className="text-[8.5px] text-slate-400">Data / horário —</div>
          </div>
        </div>
        <div className="h-5 bg-[#FAFBFD] border border-slate-200 rounded" />
        <div className="h-5 bg-slate-900 rounded-md text-[8.5px] font-semibold text-white flex items-center justify-center">
          CTA
        </div>
      </div>
    );
  }

  if (type === 'application') {
    return (
      <div className="space-y-2 select-none">
        <div className="flex items-center justify-between text-[8px] font-mono text-slate-500">
          <span>Formulário</span>
          <span>—</span>
        </div>
        {[1, 2].map((q) => (
          <div key={q} className="h-5 px-2 bg-[#FAFBFD] border border-slate-200/80 rounded-md" />
        ))}
        <div className="h-5 bg-slate-900 rounded-md text-[8.5px] font-semibold text-white flex items-center justify-center">
          Enviar
        </div>
      </div>
    );
  }

  if (type === 'thank_you') {
    return (
      <div className="py-2 flex flex-col items-center justify-center gap-2 select-none">
        <div className="w-8 h-8 rounded-full bg-[#F2F9F5] ring-1 ring-inset ring-emerald-700/20 flex items-center justify-center">
          <Check className="w-4 h-4 text-emerald-700 stroke-[2.5]" />
        </div>
        <div className="text-[11px] font-semibold text-slate-900">Obrigado</div>
        <div className="h-5 bg-slate-900 rounded-md w-4/5 text-[8px] font-semibold text-white flex items-center justify-center">
          CTA
        </div>
      </div>
    );
  }

  /* optin */
  return (
    <div className="space-y-2 py-1 select-none">
      <div className="h-2.5 w-3/4 rounded bg-slate-200" />
      <div className="h-5 bg-[#FAFBFD] border border-slate-200 rounded" />
      <div className="h-5 bg-slate-900 rounded-md text-[8.5px] font-semibold text-white flex items-center justify-center">
        CTA
      </div>
    </div>
  );
}

function MetricsFooter({
  node,
  middleLabel = 'Conv.',
}: {
  node: FunnelNode;
  middleLabel?: string;
}) {
  const confidenceColor =
    node.confidence === 'fact'
      ? 'text-emerald-700'
      : node.confidence === 'estimate'
        ? 'text-blue-700'
        : node.confidence === 'hypothesis'
          ? 'text-amber-700'
          : 'text-slate-500';

  return (
    <div className="border-t border-slate-100 bg-[#FAFBFD] rounded-b-xl">
      <div className="px-3.5 py-2 flex items-center justify-between text-[11px] font-mono tabular-nums">
        <div>
          <span className="text-slate-400 block text-[9.5px] font-sans">Qtd</span>
          <span className="font-semibold text-slate-900">{formatNumberBR(node.metrics.visitors)}</span>
        </div>

        <div className="text-center">
          <span className="text-slate-400 block text-[9.5px] font-sans">{middleLabel}</span>
          <span className="font-semibold text-slate-700">{node.metrics.conversionRate}%</span>
        </div>

        <div className="text-right">
          <span className="text-slate-400 block text-[9.5px] font-sans">
            {node.metrics.revenue > 0 ? 'Receita' : node.metrics.cost > 0 ? 'Custo' : 'Saída'}
          </span>
          <span
            className={`font-semibold ${
              node.metrics.revenue > 0
                ? 'text-emerald-700'
                : node.metrics.cost > 0
                  ? 'text-slate-800'
                  : 'text-slate-600'
            }`}
          >
            {node.metrics.revenue > 0
              ? formatCurrencyBRL(node.metrics.revenue)
              : node.metrics.cost > 0
                ? formatCurrencyBRL(node.metrics.cost)
                : formatNumberBR(node.metrics.conversions)}
          </span>
        </div>
      </div>
      {node.confidence && (
        <div
          title={node.confidenceNote || undefined}
          className="px-3.5 pb-1.5 flex items-center justify-between gap-2 text-[10px] border-t border-slate-100/70 pt-1"
        >
          <span className={`font-medium ${confidenceColor}`}>
            {NODE_CONFIDENCE_LABELS[node.confidence]}
          </span>
          {node.confidenceNote && (
            <span className="text-slate-400 truncate max-w-[140px]">{node.confidenceNote}</span>
          )}
        </div>
      )}
    </div>
  );
}
