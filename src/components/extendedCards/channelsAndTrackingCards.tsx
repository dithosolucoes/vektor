import {
  Activity,
  Bell,
  Briefcase,
  Coins,
  Download,
  Flame,
  Gift,
  Handshake,
  Link2,
  Mail,
  Megaphone,
  MessageSquare,
  Mic,
  MousePointerClick,
  Newspaper,
  PhoneCall,
  PhoneIncoming,
  QrCode,
  ScrollText,
  Send,
  ShieldBan,
  ShieldCheck,
  Sparkles,
  Store,
  Users,
} from 'lucide-react';
import { formatCurrencyBRL } from '../../shared/funnelMath';
import { hasBool, hasNum, numVal, strVal, type ExtendedCardRenderer } from './shared';

export const CHANNELS_AND_TRACKING_CARDS: Record<
  | 'linkedin_ads'
  | 'linkedin_outreach'
  | 'cold_call'
  | 'cold_email'
  | 'telegram_channel'
  | 'community_hub'
  | 'podcast_guest'
  | 'pr_media'
  | 'referral_program'
  | 'loyalty_cashback'
  | 'comarketing_partner'
  | 'offline_event'
  | 'wa_status'
  | 'rcs_message'
  | 'app_web_push'
  | 'live_chat_widget'
  | 'inbound_call'
  | 'offline_media'
  | 'marketplace_channel'
  | 'app_store_install'
  | 'pixel_browser_event'
  | 'capi_server_event'
  | 'utm_shortlink'
  | 'lgpd_consent'
  | 'page_engagement_event'
  | 'cta_click_event'
  | 'suppression_list'
  | 'data_enrichment'
  | 'profile_dedupe'
  | 'heatmap_replay',
  ExtendedCardRenderer
> = {
  // 3. Outros Canais & Aquisição (20)
  linkedin_ads: ({ spec }) => (
    <div className="rounded-lg border border-blue-200 bg-white p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[8.5px]">
        <span className="inline-flex items-center gap-1 font-bold text-blue-800">
          <Briefcase className="w-3 h-3" /> B2B · {strVal(spec, 'format', '—').split(' ')[0]}
        </span>
        {numVal(spec, 'dailyBudget', 0) > 0 && (
          <span className="font-mono text-slate-700">{formatCurrencyBRL(numVal(spec, 'dailyBudget'))}/d</span>
        )}
      </div>
      <div className="px-2 py-1 rounded bg-blue-50/70 text-[9.5px] font-medium text-blue-950 truncate">
        {strVal(spec, 'role', '—')}
      </div>
    </div>
  ),

  linkedin_outreach: ({ spec }) => (
    <div className="rounded-lg border border-blue-200 bg-slate-50 p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[8.5px] text-blue-900 font-semibold">
        <span className="truncate">{strVal(spec, 'role', '—')}</span>
        <span className="font-mono text-slate-500">
          {hasNum(spec, 'dailyLimit') ? `${numVal(spec, 'dailyLimit')}/dia` : '—'}
        </span>
      </div>
      <div className="bg-white border border-slate-200 rounded px-2 py-1 text-[9px] text-slate-600 line-clamp-2">
        {strVal(spec, 'message', '—')}
      </div>
    </div>
  ),

  cold_call: ({ spec }) => {
    const hasAttempts = hasNum(spec, 'attempts');
    const attempts = hasAttempts ? Math.min(6, Math.max(1, numVal(spec, 'attempts'))) : 0;
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[9px]">
          <span className="inline-flex items-center gap-1 font-bold text-amber-900">
            <PhoneCall className="w-3 h-3 text-amber-600" /> {strVal(spec, 'owner', '—')}
          </span>
          <span className="font-mono text-[8px] text-amber-800">{hasAttempts ? `${attempts}x` : '—'}</span>
        </div>
        {attempts > 0 && (
          <div className="flex gap-1">
            {Array.from({ length: attempts }).map((_, i) => (
              <span key={i} className="h-1.5 flex-1 rounded-full bg-amber-200" />
            ))}
          </div>
        )}
        <div className="text-[8.5px] text-slate-600 truncate">{strVal(spec, 'message', '—')}</div>
      </div>
    );
  },

  cold_email: ({ spec }) => {
    const hasSteps = hasNum(spec, 'steps');
    const steps = hasSteps ? Math.min(6, Math.max(1, numVal(spec, 'steps'))) : 0;
    return (
      <div className="rounded-lg border border-indigo-200 bg-white p-2 space-y-1.5">
        <div className="flex items-center gap-1 text-[9.5px] font-semibold text-indigo-950 truncate">
          <Mail className="w-3 h-3 text-indigo-600 shrink-0" />
          <span className="truncate">{strVal(spec, 'subject', '—')}</span>
        </div>
        <div className="flex items-center gap-1">
          {steps > 0 ? (
            Array.from({ length: steps }).map((_, i) => (
              <span key={i} className="px-1 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-[7.5px] font-mono text-indigo-700">
                E{i + 1}
              </span>
            ))
          ) : (
            <span className="text-[8px] font-mono text-slate-400">Etapas: —</span>
          )}
          <span className="ml-auto text-[8px] font-mono text-slate-500">
            {hasNum(spec, 'dailyLimit') ? `${numVal(spec, 'dailyLimit')}/d` : '—'}
          </span>
        </div>
      </div>
    );
  },

  telegram_channel: ({ spec }) => (
    <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-sky-900">
        <span className="inline-flex items-center gap-1 truncate">
          <Send className="w-3 h-3 text-sky-600" /> {strVal(spec, 'handle', '—')}
        </span>
        <span className="font-mono text-[8px] text-sky-700">{strVal(spec, 'format', '—')}</span>
      </div>
      <div className="bg-white rounded-lg rounded-bl-none px-2 py-1 text-[9px] text-slate-700 border border-sky-200/60 line-clamp-1">
        {strVal(spec, 'message', '—')}
      </div>
    </div>
  ),

  community_hub: ({ spec }) => {
    const active = hasBool(spec, 'active') ? spec?.active === true : null;
    return (
      <div className="rounded-lg border border-violet-200 bg-violet-50/50 p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[9px] font-bold text-violet-900">
          <span className="inline-flex items-center gap-1">
            <Users className="w-3 h-3 text-violet-600" /> {strVal(spec, 'platform', '—')}
          </span>
          {active !== null && (
            <span className={`text-[7.5px] px-1 rounded ${active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
              {active ? 'ON' : 'OFF'}
            </span>
          )}
        </div>
        <div className="text-[8.5px] font-mono text-violet-800 truncate">
          {strVal(spec, 'space', '—')}
        </div>
      </div>
    );
  },

  podcast_guest: ({ spec }) => (
    <div className="rounded-lg bg-slate-900 text-white p-2 space-y-1.5">
      <div className="flex items-center gap-1.5 text-[9.5px] font-semibold truncate">
        <Mic className="w-3.5 h-3.5 text-violet-400 shrink-0" />
        <span className="truncate">{strVal(spec, 'show', '—')}</span>
      </div>
      <div className="flex items-center gap-0.5 h-4">
        {[35, 70, 50, 90, 40, 80, 60, 45, 95, 55, 75, 30].map((h, i) => (
          <span key={i} className="flex-1 rounded-full bg-violet-400/35" style={{ height: `${h}%` }} />
        ))}
      </div>
      <div className="text-[8px] font-mono text-violet-200 truncate">Cupom: {strVal(spec, 'coupon', '—')}</div>
    </div>
  ),

  pr_media: ({ spec }) => (
    <div className="rounded-lg border border-slate-300 bg-[#FBFBF9] p-2 space-y-1">
      <div className="flex items-center gap-1 text-[8.5px] font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-0.5">
        <Newspaper className="w-3 h-3" /> {strVal(spec, 'outlet', '—')}
      </div>
      <div className="h-1.5 w-full rounded bg-slate-800/40" />
      <div className="h-1 w-4/5 rounded bg-slate-300" />
      <div className="h-1 w-3/5 rounded bg-slate-200" />
    </div>
  ),

  referral_program: ({ spec }) => {
    const twoSided = hasBool(spec, 'twoSided') ? spec?.twoSided === true : null;
    return (
      <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2 space-y-1.5">
        <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-emerald-900">
          <Gift className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <span className="truncate">{strVal(spec, 'reward', '—')}</span>
        </div>
        <div className="flex items-center justify-between text-[8.5px] font-mono text-emerald-800">
          <span className="px-1.5 py-0.5 rounded bg-white border border-emerald-200">Origem</span>
          <span>→</span>
          <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white">
            {twoSided === null ? '—' : twoSided ? 'Duplo' : 'Indicado'}
          </span>
        </div>
      </div>
    );
  },

  loyalty_cashback: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-gradient-to-r from-amber-50 to-yellow-50 p-2 flex items-center justify-between">
      <div className="flex items-center gap-2 min-w-0">
        <Coins className="w-5 h-5 text-amber-500 shrink-0" />
        <div className="min-w-0">
          <div className="text-[11px] font-mono font-bold text-amber-900">
            {hasNum(spec, 'percent') ? `${numVal(spec, 'percent')}%` : '—'}
          </div>
          <div className="text-[8px] text-amber-700">
            {hasNum(spec, 'expiryDays') ? `Validade ${numVal(spec, 'expiryDays')} dias` : 'Validade —'}
          </div>
        </div>
      </div>
      <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[8px] font-bold">PTS</span>
    </div>
  ),

  comarketing_partner: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-teal-50/40 p-2 space-y-1.5">
      <div className="flex items-center justify-center gap-2 text-[9px] font-bold text-teal-900">
        <span className="px-1.5 py-0.5 rounded bg-white border border-teal-200">Marca</span>
        <Handshake className="w-3.5 h-3.5 text-teal-600" />
        <span className="px-1.5 py-0.5 rounded bg-white border border-teal-200 truncate max-w-[90px]">
          {strVal(spec, 'partner', '—')}
        </span>
      </div>
      <div className="text-[8.5px] text-center text-teal-700 font-medium">{strVal(spec, 'format', '—')}</div>
    </div>
  ),

  offline_event: ({ spec }) => (
    <div className="rounded-lg border-2 border-dashed border-amber-300 bg-amber-50/40 p-2 flex items-center gap-2">
      <div className="w-9 h-9 rounded bg-white border border-amber-200 flex items-center justify-center shrink-0">
        <QrCode className="w-5 h-5 text-slate-800" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[9.5px] font-bold text-slate-900 truncate">{strVal(spec, 'eventName', '—')}</div>
        <div className="text-[8.5px] text-amber-800 font-mono">via {strVal(spec, 'capture', '—')}</div>
      </div>
    </div>
  ),

  wa_status: ({ spec }) => (
    <div className="rounded-lg bg-gradient-to-br from-emerald-800 to-teal-950 text-white p-2 space-y-1.5">
      <div className="grid grid-cols-3 gap-1">
        <span className="h-0.5 rounded-full bg-white/40" />
        <span className="h-0.5 rounded-full bg-white/40" />
        <span className="h-0.5 rounded-full bg-white/40" />
      </div>
      <div className="text-[9.5px] font-semibold truncate">{strVal(spec, 'format', '—')}</div>
      <div className="text-[8px] text-emerald-200 truncate">
        {strVal(spec, 'message', strVal(spec, 'keyword', '—'))}
      </div>
    </div>
  ),

  rcs_message: ({ spec }) => (
    <div className="rounded-lg border border-sky-200 bg-white p-2 space-y-1.5">
      <div className="text-[8.5px] font-bold text-sky-800 flex items-center gap-1">
        <ShieldCheck className="w-3 h-3 text-sky-500" /> {strVal(spec, 'sender', '—')}
      </div>
      <div className="text-[9px] text-slate-600 line-clamp-1">{strVal(spec, 'message', '—')}</div>
      <div className="flex gap-1 text-[8px] font-semibold">
        <span className="flex-1 py-0.5 rounded bg-sky-600 text-white text-center">{strVal(spec, 'cta', 'CTA')}</span>
      </div>
    </div>
  ),

  app_web_push: ({ spec }) => (
    <div className="rounded-lg border border-slate-200 bg-slate-900 text-white p-2 flex items-start gap-2 shadow-sm">
      <div className="w-6 h-6 rounded-md bg-indigo-500 flex items-center justify-center shrink-0">
        <Bell className="w-3.5 h-3.5 text-white" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[8px] text-slate-400 font-mono">{strVal(spec, 'format', '—').split(' ')[0]}</div>
        <div className="text-[9.5px] font-semibold leading-tight line-clamp-2">{strVal(spec, 'title', '—')}</div>
      </div>
    </div>
  ),

  live_chat_widget: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-teal-50/40 p-2 space-y-1.5">
      <div className="bg-white border border-teal-200/80 rounded-lg rounded-bl-none p-1.5 text-[9px] text-slate-700 line-clamp-2">
        {strVal(spec, 'message', '—')}
      </div>
      <div className="flex items-center justify-between text-[8px] font-mono text-teal-800">
        <span className="inline-flex items-center gap-1"><MessageSquare className="w-2.5 h-2.5" /> {strVal(spec, 'triggerPage', '—')}</span>
        <span>{hasNum(spec, 'slaMinutes') ? `SLA ${numVal(spec, 'slaMinutes')}m` : 'SLA —'}</span>
      </div>
    </div>
  ),

  inbound_call: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
          <PhoneIncoming className="w-3.5 h-3.5" />
        </div>
        <div className="min-w-0">
          <div className="text-[9.5px] font-mono font-bold text-emerald-950 truncate">{strVal(spec, 'phone', '—')}</div>
          <div className="text-[8px] text-emerald-700 truncate">{strVal(spec, 'owner', '—')}</div>
        </div>
      </div>
      <span className="text-[8px] font-mono text-emerald-800 shrink-0">
        {hasNum(spec, 'slaMinutes') ? `${numVal(spec, 'slaMinutes')}m` : '—'}
      </span>
    </div>
  ),

  offline_media: ({ spec }) => (
    <div className="rounded-lg border border-slate-300 bg-slate-100 p-2 space-y-1">
      <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-slate-800">
        <Megaphone className="w-3.5 h-3.5 text-slate-600" />
        <span className="truncate">{strVal(spec, 'format', '—')}</span>
      </div>
      <div className="text-[8.5px] font-mono text-slate-500 truncate">Praça: {strVal(spec, 'region', '—')}</div>
    </div>
  ),

  marketplace_channel: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-2 flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 min-w-0">
        <Store className="w-4 h-4 text-amber-600 shrink-0" />
        <span className="text-[9.5px] font-bold text-slate-900 truncate">{strVal(spec, 'platform', '—')}</span>
      </div>
      <span className="px-1.5 py-0.5 rounded bg-white border border-amber-200 font-mono text-[8.5px] text-amber-800 shrink-0">
        {hasNum(spec, 'feePercent') ? `-${numVal(spec, 'feePercent')}%` : '—'}
      </span>
    </div>
  ),

  app_store_install: ({ spec }) => (
    <div className="rounded-lg border border-blue-200 bg-slate-50 p-2 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="text-[9.5px] font-bold text-slate-900 truncate">{strVal(spec, 'appName', '—')}</div>
        <div className="text-[8px] text-slate-500 truncate">{strVal(spec, 'platform', '—')}</div>
      </div>
      <span className="px-1.5 py-1 rounded bg-blue-600 text-white text-[8.5px] font-bold inline-flex items-center gap-0.5 shrink-0">
        <Download className="w-2.5 h-2.5" /> {numVal(spec, 'cpiTarget', 0) > 0 ? formatCurrencyBRL(numVal(spec, 'cpiTarget')) : '—'}
      </span>
    </div>
  ),

  // 4. Rastreamento, Dados & Atribuição (10)
  pixel_browser_event: ({ spec }) => {
    const active = hasBool(spec, 'active') ? spec?.active === true : null;
    return (
      <div className="rounded-lg bg-slate-950 text-indigo-200 p-2 font-mono space-y-1 text-[8.5px]">
        <div className="flex items-center justify-between text-slate-400">
          <span>pixel</span>
          <span className={active ? 'text-emerald-400' : 'text-slate-400'}>
            {active === null ? '—' : active ? '● ON' : '○ OFF'}
          </span>
        </div>
        <div className="text-[10px] font-bold text-white truncate">{strVal(spec, 'eventName', '—')}</div>
        <div className="text-[7.5px] text-slate-400">{strVal(spec, 'platform', '—')}</div>
      </div>
    );
  },

  capi_server_event: ({ spec }) => {
    const active = hasBool(spec, 'active') ? spec?.active === true : null;
    return (
      <div className="rounded-lg bg-slate-950 text-white p-2 font-mono space-y-1 text-[8.5px]">
        <div className="flex items-center justify-between text-indigo-300">
          <span>SRV → CAPI</span>
          <span className="text-slate-400">{active === null ? '—' : active ? 'ativo' : 'inativo'}</span>
        </div>
        <div className="text-[10px] font-bold truncate">{strVal(spec, 'eventName', '—')}</div>
        <div className="text-[7.5px] text-slate-400 flex justify-between">
          <span>{strVal(spec, 'platform', '—')}</span>
          <span>{active === null ? '—' : active ? 'dedupe' : 'sem dedupe'}</span>
        </div>
      </div>
    );
  },

  utm_shortlink: ({ spec }) => (
    <div className="rounded-lg bg-slate-900 text-sky-200 p-2 font-mono space-y-1 text-[8px]">
      <div className="flex items-center gap-1 text-white font-semibold">
        <Link2 className="w-3 h-3 text-sky-400" />
        <span className="truncate">utm_source={strVal(spec, 'utmSource', '—')}</span>
      </div>
      <div className="text-sky-300/80 truncate">utm_medium={strVal(spec, 'utmMedium', '—')}</div>
      <div className="text-slate-400 truncate">utm_campaign={strVal(spec, 'utmCampaign', '—')}</div>
    </div>
  ),

  lgpd_consent: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-white p-2 space-y-1.5">
      <div className="flex items-center gap-1 text-[9px] font-bold text-teal-900">
        <ShieldCheck className="w-3.5 h-3.5 text-teal-600" /> {strVal(spec, 'policy', '—')}
      </div>
      <div className="grid grid-cols-2 gap-1 text-[8px] font-semibold">
        <span className="py-0.5 rounded bg-teal-600 text-white text-center">Aceitar</span>
        <span className="py-0.5 rounded bg-slate-100 text-slate-600 text-center">Recusar</span>
      </div>
    </div>
  ),

  page_engagement_event: ({ spec }) => {
    const hasPct = hasNum(spec, 'scrollPct');
    const pct = hasPct ? Math.min(100, Math.max(0, numVal(spec, 'scrollPct'))) : 0;
    return (
      <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[9px] font-mono text-sky-900">
          <span className="inline-flex items-center gap-1 font-bold">
            <ScrollText className="w-3 h-3" /> {hasPct ? `Scroll ${pct}%` : 'Scroll —'}
          </span>
          <span>{hasNum(spec, 'minSeconds') ? `${numVal(spec, 'minSeconds')}s` : '—'}</span>
        </div>
        <div className="h-2 rounded-full bg-sky-200 overflow-hidden">
          {pct > 0 && <div className="h-full bg-sky-600 rounded-full" style={{ width: `${pct}%` }} />}
        </div>
      </div>
    );
  },

  cta_click_event: ({ spec }) => (
    <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-2 flex items-center justify-center relative">
      <div className="px-3 py-1.5 rounded-md bg-blue-600 text-white text-[9.5px] font-bold shadow-sm truncate max-w-full">
        {strVal(spec, 'element', '—')}
      </div>
      <MousePointerClick className="w-4 h-4 text-slate-900 absolute right-3 bottom-1 drop-shadow" />
    </div>
  ),

  suppression_list: ({ spec }) => {
    const active = hasBool(spec, 'active') ? spec?.active === true : null;
    return (
      <div className="rounded-lg border border-red-200 bg-red-50/60 p-2 space-y-1">
        <div className="flex items-center gap-1 text-[9.5px] font-bold text-red-800">
          <ShieldBan className="w-3.5 h-3.5 text-red-600 shrink-0" />
          <span className="truncate">{strVal(spec, 'reason', '—')}</span>
        </div>
        <div className="text-[8px] font-mono text-red-700">
          {active === null ? '—' : active ? 'BLOQUEIO ATIVO' : 'Inativo'}
        </div>
      </div>
    );
  },

  data_enrichment: ({ spec }) => (
    <div className="rounded-lg border border-violet-200 bg-violet-50/50 p-2 space-y-1 text-[8.5px]">
      <div className="font-bold text-violet-900 inline-flex items-center gap-1 truncate max-w-full">
        <Sparkles className="w-3 h-3 text-violet-600 shrink-0" /> {strVal(spec, 'checks', '—')}
      </div>
    </div>
  ),

  profile_dedupe: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-slate-50 p-2 space-y-1">
      <div className="flex items-center justify-center gap-1.5 text-[8.5px] font-mono">
        <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200">ID A</span>
        <span className="text-slate-400">+</span>
        <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200">ID B</span>
        <span className="text-teal-600 font-bold">→</span>
        <span className="px-1.5 py-0.5 rounded bg-teal-600 text-white font-bold">1 ID</span>
      </div>
      <div className="text-[8px] text-center text-slate-500">Chave: {strVal(spec, 'matchKey', '—')}</div>
    </div>
  ),

  heatmap_replay: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-slate-900 p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[8px] font-mono text-amber-200">
        <span className="inline-flex items-center gap-1"><Flame className="w-3 h-3 text-orange-400" /> {strVal(spec, 'platform', '—')}</span>
        <span>{hasNum(spec, 'samplePct') ? `${numVal(spec, 'samplePct')}%` : '—'}</span>
      </div>
      <div className="h-4 rounded bg-gradient-to-r from-blue-600 via-amber-400 to-red-600 opacity-75 flex items-center justify-center">
        <Activity className="w-3.5 h-3.5 text-white drop-shadow" />
      </div>
    </div>
  ),
};
