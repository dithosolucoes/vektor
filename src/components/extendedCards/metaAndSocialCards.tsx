import {
  Bookmark,
  ExternalLink,
  Eye,
  Heart,
  Image as ImageIcon,
  Layers,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Play,
  Radio,
  Repeat2,
  Search,
  Send,
  Share2,
  ShoppingBag,
  Sparkles,
  Star,
  UserPlus,
  Users,
} from 'lucide-react';
import { formatCurrencyBRL, formatNumberBR } from '../../shared/funnelMath';
import { hasBool, hasNum, numVal, strVal, type ExtendedCardRenderer } from './shared';

export const META_AND_SOCIAL_CARDS: Record<
  | 'meta_campaign'
  | 'meta_ad_set'
  | 'meta_ad_creative'
  | 'meta_retargeting'
  | 'meta_custom_audience'
  | 'meta_lookalike'
  | 'meta_ctwa'
  | 'meta_ctd'
  | 'meta_lead_ads'
  | 'meta_catalog_dpa'
  | 'ig_feed_post'
  | 'ig_reels'
  | 'ig_stories'
  | 'ig_live'
  | 'ig_broadcast_channel'
  | 'ig_comment_keyword'
  | 'ig_new_follower'
  | 'ig_save_share'
  | 'ig_dm_manual'
  | 'google_search'
  | 'google_pmax'
  | 'google_display'
  | 'google_shopping'
  | 'youtube_instream'
  | 'youtube_organic'
  | 'youtube_shorts'
  | 'youtube_live'
  | 'google_business_profile'
  | 'tiktok_organic'
  | 'tiktok_shop'
  | 'spark_ads'
  | 'pinterest_channel'
  | 'kwai_channel'
  | 'x_channel',
  ExtendedCardRenderer
> = {
  // 1. Meta Ads & Instagram (19)
  meta_campaign: ({ spec }) => {
    const obj = strVal(spec, 'objective', '—');
    const bid = strVal(spec, 'bidStrategy', '—');
    const status = strVal(spec, 'status', '—');
    const budget = numVal(spec, 'dailyBudget', 0);
    return (
      <div className="rounded-lg border border-blue-200/80 bg-blue-50/40 p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[9.5px]">
          <span className="inline-flex items-center gap-1 font-bold text-blue-800">
            <span className={`w-1.5 h-1.5 rounded-full ${status !== '—' ? 'bg-emerald-500' : 'bg-slate-300'}`} />
            {status}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-white border border-blue-200 text-blue-700 font-semibold">
            {obj}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1 text-[8px] font-mono text-center">
          <div className="py-1 rounded bg-blue-600 text-white font-bold">Camp.</div>
          <div className="py-1 rounded bg-white border border-blue-200/80 text-slate-500">Ad Set</div>
          <div className="py-1 rounded bg-white border border-blue-200/80 text-slate-500">Criat.</div>
        </div>
        <div className="flex items-center justify-between text-[9.5px] text-slate-600">
          <span className="truncate">{bid}</span>
          <span className="font-mono font-semibold text-slate-800">
            {budget > 0 ? `${formatCurrencyBRL(budget)}/d` : '—'}
          </span>
        </div>
      </div>
    );
  },

  meta_ad_set: ({ spec }) => {
    const placement = strVal(spec, 'placement', '—');
    const attr = strVal(spec, 'attribution', '—');
    const aud = strVal(spec, 'audience', '—');
    const budget = numVal(spec, 'dailyBudget', 0);
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 space-y-1.5">
        <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-800">
          <Layers className="w-3 h-3 text-blue-600 shrink-0" />
          <span className="truncate">{aud}</span>
        </div>
        <div className="flex items-center justify-between gap-1 text-[8.5px] font-mono">
          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 truncate">
            {placement}
          </span>
          <span className="text-slate-500 shrink-0">{budget > 0 ? `${formatCurrencyBRL(budget)}/d` : '—'}</span>
        </div>
        <div className="text-[8.5px] text-slate-500 flex items-center justify-between border-t border-slate-200/70 pt-1">
          <span>Atribuição</span>
          <span className="font-mono text-slate-700">{attr}</span>
        </div>
      </div>
    );
  },

  meta_ad_creative: ({ spec }) => {
    const fmt = strVal(spec, 'format', '—');
    const headline = strVal(spec, 'headline', '—');
    const cta = strVal(spec, 'cta', 'CTA');
    return (
      <div className="rounded-lg border border-indigo-200/80 overflow-hidden bg-white">
        <div className="h-14 bg-gradient-to-br from-indigo-950 via-slate-900 to-blue-950 p-2 flex flex-col justify-between text-white">
          <div className="flex items-center justify-between text-[8px] font-mono text-indigo-200">
            <span>{fmt}</span>
            <ImageIcon className="w-3 h-3" />
          </div>
          <div className="text-[9.5px] font-semibold leading-tight line-clamp-2">{headline}</div>
        </div>
        <div className="px-2 py-1.5 bg-slate-50 flex items-center justify-between text-[9px]">
          <span className="text-slate-500">Patrocinado</span>
          <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white font-semibold inline-flex items-center gap-0.5">
            {cta} <ExternalLink className="w-2.5 h-2.5" />
          </span>
        </div>
      </div>
    );
  },

  meta_retargeting: ({ spec }) => {
    const src = strVal(spec, 'source', '—');
    const win = strVal(spec, 'window', '—');
    const hasExcl = hasBool(spec, 'excludeBuyers');
    const excl = spec?.excludeBuyers === true;
    return (
      <div className="rounded-lg border border-violet-200 bg-violet-50/50 p-2 space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-violet-900">
            <Repeat2 className="w-3.5 h-3.5 text-violet-600" /> Retargeting
          </span>
          <span className="px-1.5 py-0.5 rounded bg-violet-600 text-white font-mono text-[8.5px]">{win}</span>
        </div>
        <div className="px-2 py-1 rounded bg-white border border-violet-200/70 text-[9.5px] text-slate-700 truncate">
          Origem: {src}
        </div>
        <div className="flex items-center gap-1 text-[8.5px] font-medium text-slate-600">
          <span className={`w-1.5 h-1.5 rounded-full ${excl ? 'bg-emerald-500' : 'bg-slate-300'}`} />
          {hasExcl ? (excl ? 'Excluindo compradores' : 'Sem exclusão') : 'Exclusão: —'}
        </div>
      </div>
    );
  },

  meta_custom_audience: ({ spec }) => {
    const src = strVal(spec, 'source', '—');
    const size = numVal(spec, 'estimatedSize', 0);
    const win = strVal(spec, 'window', '—');
    return (
      <div className="rounded-lg border border-blue-200/80 bg-slate-50 p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[9.5px]">
          <span className="inline-flex items-center gap-1 font-semibold text-blue-900 truncate">
            <Users className="w-3 h-3 text-blue-600" /> {src}
          </span>
          <span className="font-mono text-[8.5px] text-slate-500">{win}</span>
        </div>
        <div className="space-y-1">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-1.5 rounded-full bg-slate-200 overflow-hidden" />
          ))}
        </div>
        <div className="text-[9px] font-mono text-slate-600">
          {size > 0 ? `~${formatNumberBR(size)} contatos` : '—'}
        </div>
      </div>
    );
  },

  meta_lookalike: ({ spec }) => {
    const pct = strVal(spec, 'percent', '—');
    const seed = strVal(spec, 'seed', '—');
    const country = strVal(spec, 'country', '—');
    const fillMap: Record<string, string> = { '1%': '20%', '1% - 2%': '35%', '3%': '50%', '5%': '70%', '10%': '100%' };
    return (
      <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[9.5px] font-semibold">
          <span className="text-indigo-900">Similaridade {pct}</span>
          <span className="text-[8.5px] font-mono text-slate-500">{country}</span>
        </div>
        <div className="h-2 rounded-full bg-indigo-100 overflow-hidden">
          {fillMap[pct] && <div className="h-full bg-indigo-600 rounded-full" style={{ width: fillMap[pct] }} />}
        </div>
        <div className="text-[9px] text-slate-600 truncate">Semente: {seed}</div>
      </div>
    );
  },

  meta_ctwa: ({ spec }) => {
    const msg = strVal(spec, 'message', '—');
    const dest = strVal(spec, 'destination', '—');
    return (
      <div className="rounded-lg border border-emerald-200 bg-[#EFEAE2] p-2 space-y-1.5">
        <div className="bg-white rounded-lg rounded-tl-none px-2 py-1.5 text-[9.5px] text-slate-800 shadow-sm line-clamp-2">
          {msg}
        </div>
        <div className="h-5 rounded-md bg-emerald-600 text-white text-[9px] font-semibold flex items-center justify-center gap-1">
          <MessageCircle className="w-3 h-3" /> WhatsApp · {dest.slice(0, 14)}
        </div>
      </div>
    );
  },

  meta_ctd: ({ spec }) => {
    const msg = strVal(spec, 'message', '—');
    const profile = strVal(spec, 'profile', '—');
    return (
      <div className="rounded-lg border border-pink-200 bg-gradient-to-br from-pink-50 to-purple-50 p-2 space-y-1.5">
        <div className="flex items-center gap-1 text-[9px] font-semibold text-pink-900">
          <span className="w-3.5 h-3.5 rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600" />
          <span className="truncate">{profile}</span>
        </div>
        <div className="bg-gradient-to-r from-pink-500 to-purple-600 text-white rounded-xl rounded-br-none px-2 py-1.5 text-[9px] line-clamp-2">
          {msg}
        </div>
        <div className="text-[8.5px] font-mono text-pink-700 text-right">Direct IG</div>
      </div>
    );
  },

  meta_lead_ads: ({ spec }) => {
    const formName = strVal(spec, 'formName', '—');
    const formType = strVal(spec, 'formType', '—');
    const qs = hasNum(spec, 'questions') ? `${numVal(spec, 'questions')} perg.` : '—';
    return (
      <div className="rounded-lg border border-blue-200 bg-white p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[9px]">
          <span className="font-bold text-blue-900 truncate">{formName}</span>
          <span className="px-1 py-0.5 rounded bg-blue-50 text-blue-700 text-[8px] shrink-0">{qs}</span>
        </div>
        <div className="space-y-1">
          <div className="h-3.5 rounded border border-slate-200 bg-slate-50" />
          <div className="h-3.5 rounded border border-slate-200 bg-slate-50" />
        </div>
        <div className="h-4 rounded bg-blue-600 text-white text-[8px] font-semibold flex items-center justify-center">
          {formType}
        </div>
      </div>
    );
  },

  meta_catalog_dpa: ({ spec }) => {
    const cat = strVal(spec, 'catalogId', '—');
    const mode = strVal(spec, 'mode', '—');
    return (
      <div className="rounded-lg border border-blue-200/80 bg-slate-50 p-2 space-y-1.5">
        <div className="grid grid-cols-3 gap-1">
          {[1, 2, 3].map((i) => (
            <div key={i} className="rounded border border-slate-200 bg-white p-1 space-y-1">
              <div className="h-7 rounded bg-gradient-to-br from-blue-100 to-slate-100 flex items-center justify-center">
                <ShoppingBag className="w-3 h-3 text-blue-600" />
              </div>
              <div className="h-1 w-3/4 rounded bg-slate-200" />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between text-[8.5px] text-slate-600">
          <span className="truncate font-medium">{cat}</span>
          <span className="text-blue-700 font-semibold shrink-0">{mode}</span>
        </div>
      </div>
    );
  },

  ig_feed_post: ({ spec }) => {
    const fmt = strVal(spec, 'format', '—');
    const goal = strVal(spec, 'goal', '—');
    const kw = strVal(spec, 'keyword', '');
    return (
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="h-16 bg-gradient-to-br from-pink-100 via-rose-50 to-amber-50 p-2 flex flex-col justify-end">
          <span className="text-[9.5px] font-semibold text-slate-800 truncate">{fmt}</span>
        </div>
        <div className="px-2 py-1.5 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-slate-600">
            <Heart className="w-3 h-3" />
            <MessageCircle className="w-3 h-3" />
            <Send className="w-3 h-3" />
          </div>
          <div className="flex items-center gap-1 text-[8.5px] text-pink-700 font-semibold">
            {kw ? `"${kw}"` : goal}
            <Bookmark className="w-3 h-3 text-slate-600" />
          </div>
        </div>
      </div>
    );
  },

  ig_reels: ({ spec }) => {
    const hook = strVal(spec, 'hook', '—');
    const dur = hasNum(spec, 'durationSec') ? `${numVal(spec, 'durationSec')}s` : '—';
    const kw = strVal(spec, 'keyword', '');
    return (
      <div className="h-32 rounded-lg bg-gradient-to-b from-slate-900 via-pink-950/90 to-black text-white p-2 flex relative overflow-hidden">
        <div className="flex-1 flex flex-col justify-between pr-5">
          <div className="flex items-center gap-1 text-[8.5px] font-mono text-pink-300">
            <Play className="w-2.5 h-2.5 fill-pink-300" /> {dur}
          </div>
          <div className="text-[9.5px] font-medium leading-snug line-clamp-3">{hook}</div>
          {kw && <div className="text-[8px] bg-white/15 rounded px-1.5 py-0.5 truncate">Comente: {kw}</div>}
        </div>
        <div className="absolute right-1.5 bottom-2 flex flex-col items-center gap-2 text-white/85">
          <Heart className="w-3 h-3" />
          <MessageCircle className="w-3 h-3" />
          <Share2 className="w-3 h-3" />
        </div>
      </div>
    );
  },

  ig_stories: ({ spec }) => {
    const fmt = strVal(spec, 'format', '—');
    const kw = strVal(spec, 'keyword', '');
    return (
      <div className="h-32 rounded-lg bg-gradient-to-b from-amber-500/80 via-pink-600/85 to-purple-800 text-white p-2 flex flex-col justify-between">
        <div className="grid grid-cols-4 gap-0.5">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="h-0.5 rounded-full bg-white/40" />
          ))}
        </div>
        <div className="bg-white/95 text-slate-900 rounded-lg p-1.5 text-center shadow-sm">
          <div className="text-[8px] uppercase font-mono text-pink-700 font-bold">Sticker</div>
          <div className="text-[9.5px] font-semibold truncate">{fmt}</div>
        </div>
        <div className="text-[8px] text-center bg-black/25 rounded-full py-0.5 px-2 truncate">
          {kw ? `Responder: ${kw}` : '—'}
        </div>
      </div>
    );
  },

  ig_live: ({ spec }) => {
    const topic = strVal(spec, 'topic', '—');
    const schedule = strVal(spec, 'schedule', '—');
    return (
      <div className="h-20 rounded-lg bg-gradient-to-br from-rose-950 via-slate-900 to-black text-white p-2 flex flex-col justify-between">
        <div className="flex items-center justify-between text-[8px]">
          <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white font-bold inline-flex items-center gap-1">
            <Radio className="w-2.5 h-2.5" /> LIVE
          </span>
          <span className="inline-flex items-center gap-0.5 font-mono text-white/80">
            <Eye className="w-2.5 h-2.5" /> {schedule}
          </span>
        </div>
        <div className="text-[10px] font-semibold line-clamp-2">{topic}</div>
      </div>
    );
  },

  ig_broadcast_channel: ({ spec }) => {
    const name = strVal(spec, 'channelName', '—');
    const msg = strVal(spec, 'message', '—');
    return (
      <div className="rounded-lg border border-pink-200 bg-pink-50/40 p-2 space-y-1.5">
        <div className="text-[9.5px] font-bold text-pink-950 truncate flex items-center gap-1">
          <Send className="w-3 h-3 text-pink-600" /> {name}
        </div>
        <div className="bg-white border border-pink-200/70 rounded-lg p-1.5 text-[9px] text-slate-700 line-clamp-2">
          {msg}
        </div>
      </div>
    );
  },

  ig_comment_keyword: ({ spec }) => {
    const kw = strVal(spec, 'keyword', '—');
    const act = strVal(spec, 'replyAction', '—');
    const active = hasBool(spec, 'active') ? spec?.active === true : null;
    return (
      <div className="rounded-lg border border-pink-200 bg-white p-2 space-y-1.5">
        <div className="flex items-center gap-1.5 text-[9px]">
          <span className="w-4 h-4 rounded-full bg-pink-100 text-pink-700 font-bold flex items-center justify-center text-[8px]">@</span>
          <span className="px-1.5 py-0.5 rounded bg-pink-600 text-white font-mono font-bold truncate">
            {kw}
          </span>
        </div>
        <div className="text-[8.5px] text-slate-500 flex items-center justify-between">
          <span className="truncate">↪ {act}</span>
          {active !== null && (
            <span className={active ? 'text-emerald-600 font-bold' : 'text-slate-400 font-bold'}>
              {active ? 'ON' : 'OFF'}
            </span>
          )}
        </div>
      </div>
    );
  },

  ig_new_follower: ({ spec }) => {
    const trig = strVal(spec, 'trigger', '—');
    const msg = strVal(spec, 'message', '—');
    return (
      <div className="rounded-lg border border-pink-200/80 bg-pink-50/40 p-2 flex items-center gap-2">
        <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-400 via-pink-500 to-purple-600 p-0.5 shrink-0">
          <div className="w-full h-full rounded-full bg-white flex items-center justify-center">
            <UserPlus className="w-3.5 h-3.5 text-pink-600" />
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[9.5px] font-bold text-slate-900 truncate">{trig}</div>
          <div className="text-[8.5px] text-slate-500 truncate">{msg}</div>
        </div>
      </div>
    );
  },

  ig_save_share: ({ spec }) => {
    const sig = strVal(spec, 'signal', '—');
    const bonus = hasNum(spec, 'scoreBonus') ? `+${numVal(spec, 'scoreBonus')} pts` : '—';
    return (
      <div className="rounded-lg border border-violet-200 bg-violet-50/50 p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[9.5px] font-semibold text-violet-900">
          <span className="inline-flex items-center gap-1">
            <Bookmark className="w-3 h-3 text-violet-600 fill-violet-200" /> {sig}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-violet-600 text-white font-mono text-[8.5px]">{bonus}</span>
        </div>
        <div className="text-[8.5px] text-violet-700 flex items-center gap-1">
          <Sparkles className="w-2.5 h-2.5" /> Lead Score
        </div>
      </div>
    );
  },

  ig_dm_manual: ({ spec }) => {
    const owner = strVal(spec, 'owner', '—');
    const sla = hasNum(spec, 'slaMinutes') ? `SLA ${numVal(spec, 'slaMinutes')}m` : 'SLA —';
    const script = strVal(spec, 'message', '—');
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2 space-y-1">
        <div className="flex items-center justify-between text-[8.5px]">
          <span className="font-bold text-slate-800 truncate">{owner}</span>
          <span className="font-mono text-amber-700">{sla}</span>
        </div>
        <div className="rounded-lg bg-white border border-slate-200 px-2 py-1 text-[9px] text-slate-600 line-clamp-2">
          {script}
        </div>
      </div>
    );
  },

  // 2. Google Ads, YouTube & TikTok (15)
  google_search: ({ spec }) => {
    const kw = strVal(spec, 'keyword', '—');
    const match = strVal(spec, 'matchType', '—');
    const budget = numVal(spec, 'dailyBudget', 0);
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-2 space-y-1.5">
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-slate-50 border border-slate-200 text-[9px] text-slate-700">
          <Search className="w-3 h-3 text-blue-600 shrink-0" />
          <span className="truncate font-medium">{kw}</span>
        </div>
        <div className="px-1 space-y-0.5">
          <div className="text-[7.5px] font-bold text-slate-500">Patrocinado · {match}</div>
          <div className="h-1.5 w-4/5 rounded bg-blue-200" />
        </div>
        {budget > 0 && <div className="text-[8.5px] font-mono text-right text-slate-600">{formatCurrencyBRL(budget)}/d</div>}
      </div>
    );
  },

  google_pmax: ({ spec }) => {
    const goal = strVal(spec, 'goal', '—');
    const group = strVal(spec, 'assetGroup', '—');
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[9px]">
          <span className="font-bold text-amber-900 truncate">{group}</span>
          <span className="px-1 py-0.5 rounded bg-white border border-amber-200 text-amber-800 font-mono text-[8px]">{goal}</span>
        </div>
        <div className="grid grid-cols-5 gap-1 text-[7.5px] font-mono text-center text-slate-600">
          {['SRC', 'YT', 'DSP', 'SHP', 'MAP'].map((ch) => (
            <span key={ch} className="py-0.5 rounded bg-white border border-amber-200/70">{ch}</span>
          ))}
        </div>
      </div>
    );
  },

  google_display: ({ spec }) => {
    const fmt = strVal(spec, 'format', '—');
    const aud = strVal(spec, 'audience', '—');
    return (
      <div className="rounded-lg border border-blue-200 bg-slate-50 p-2 space-y-1.5">
        <div className="h-11 rounded border border-dashed border-blue-300 bg-gradient-to-r from-blue-50 to-sky-50 flex items-center justify-between px-2">
          <div className="space-y-1">
            <div className="h-1.5 w-16 rounded bg-blue-300" />
            <div className="h-1 w-10 rounded bg-slate-300" />
          </div>
          <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[7.5px] font-bold">BANNER</span>
        </div>
        <div className="flex items-center justify-between text-[8.5px] text-slate-600">
          <span className="truncate">{aud}</span>
          <span className="text-blue-700 font-mono shrink-0">{fmt.split(' ')[0]}</span>
        </div>
      </div>
    );
  },

  google_shopping: ({ spec }) => {
    const feed = strVal(spec, 'feedName', '—');
    const roas = hasNum(spec, 'margin') ? `Alvo ${numVal(spec, 'margin')}x` : 'Alvo —';
    return (
      <div className="rounded-lg border border-emerald-200 bg-white p-2 space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5">
          {[0, 1].map((idx) => (
            <div key={idx} className="rounded border border-slate-200 p-1 bg-slate-50 text-center">
              <div className="h-6 rounded bg-emerald-100/70 flex items-center justify-center mb-1">
                <ShoppingBag className="w-3 h-3 text-emerald-700" />
              </div>
              <div className="h-1.5 w-2/3 mx-auto rounded bg-slate-200" />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between text-[8.5px] text-slate-500">
          <span className="truncate">{feed}</span>
          <span className="font-mono font-semibold text-emerald-700">{roas}</span>
        </div>
      </div>
    );
  },

  youtube_instream: ({ spec }) => {
    const fmt = strVal(spec, 'format', '—');
    const hook = strVal(spec, 'hook', '—');
    return (
      <div className="h-20 rounded-lg bg-slate-950 text-white p-2 flex flex-col justify-between relative overflow-hidden">
        <div className="flex items-center justify-between text-[8px] font-mono text-white/75">
          <span className="px-1 rounded bg-amber-500 text-slate-950 font-bold">AD</span>
          <span>{fmt}</span>
        </div>
        <div className="text-[9.5px] font-medium line-clamp-1 pr-14">{hook}</div>
        <span className="absolute right-2 bottom-2 px-1.5 py-0.5 rounded bg-white/20 border border-white/30 text-[7.5px] font-mono">
          Video Ad
        </span>
      </div>
    );
  },

  youtube_organic: ({ spec }) => {
    const title = strVal(spec, 'title', '—');
    const dur = hasNum(spec, 'durationMin') ? `${numVal(spec, 'durationMin')}:00` : '—';
    return (
      <div className="rounded-lg border border-slate-200 overflow-hidden bg-white">
        <div className="h-14 bg-gradient-to-br from-red-700 via-slate-900 to-black flex items-center justify-center relative">
          <div className="w-7 h-5 rounded bg-red-600 flex items-center justify-center">
            <Play className="w-3 h-3 fill-white text-white ml-0.5" />
          </div>
          <span className="absolute right-1.5 bottom-1 px-1 rounded bg-black/80 text-white text-[7.5px] font-mono">{dur}</span>
        </div>
        <div className="px-2 py-1 text-[9px] font-semibold text-slate-800 truncate">{title}</div>
      </div>
    );
  },

  youtube_shorts: ({ spec }) => {
    const hook = strVal(spec, 'hook', '—');
    const dur = hasNum(spec, 'durationSec') ? `${numVal(spec, 'durationSec')}s` : '—';
    return (
      <div className="h-28 rounded-lg bg-gradient-to-b from-red-950 via-slate-900 to-black text-white p-2 flex flex-col justify-between">
        <div className="flex items-center justify-between text-[8px] font-mono">
          <span className="px-1.5 py-0.5 rounded bg-red-600 font-bold">SHORTS</span>
          <span>{dur}</span>
        </div>
        <div className="text-[9.5px] font-medium line-clamp-3">{hook}</div>
        <div className="h-1 rounded-full bg-white/25 overflow-hidden" />
      </div>
    );
  },

  youtube_live: ({ spec }) => {
    const topic = strVal(spec, 'topic', '—');
    const sched = strVal(spec, 'schedule', '—');
    return (
      <div className="rounded-lg bg-slate-950 text-white p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[8px]">
          <span className="px-1.5 py-0.5 rounded bg-red-600 font-bold inline-flex items-center gap-1">
            <Radio className="w-2.5 h-2.5" /> LIVE
          </span>
          <span className="font-mono text-white/75">{sched}</span>
        </div>
        <div className="text-[9.5px] font-semibold line-clamp-1">{topic}</div>
      </div>
    );
  },

  google_business_profile: ({ spec }) => {
    const loc = strVal(spec, 'location', '—');
    const hasRating = hasNum(spec, 'rating');
    const rating = numVal(spec, 'rating', 0);
    const action = strVal(spec, 'action', 'Ação');
    return (
      <div className="rounded-lg border border-blue-200 bg-white p-2 space-y-1.5">
        <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-slate-900">
          <MapPin className="w-3.5 h-3.5 text-red-500 shrink-0" />
          <span className="truncate">{loc}</span>
        </div>
        <div className="flex items-center gap-1 text-[9px] text-slate-500 font-bold">
          {hasRating ? (
            <>
              <span className="text-amber-500">{rating.toFixed(1)}</span>
              <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-400" />
            </>
          ) : (
            <span className="font-mono font-normal">Nota —</span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1 text-[8px] font-semibold text-blue-700">
          <span className="py-0.5 rounded bg-blue-50 text-center inline-flex items-center justify-center gap-0.5">
            <Navigation className="w-2.5 h-2.5" /> Rota
          </span>
          <span className="py-0.5 rounded bg-blue-600 text-white text-center inline-flex items-center justify-center gap-0.5">
            <Phone className="w-2.5 h-2.5" /> {action}
          </span>
        </div>
      </div>
    );
  },

  tiktok_organic: ({ spec }) => {
    const hook = strVal(spec, 'hook', '—');
    const fmt = strVal(spec, 'format', '—');
    return (
      <div className="h-28 rounded-lg bg-black text-white p-2 flex flex-col justify-between border border-slate-800 relative overflow-hidden">
        <div className="flex items-center justify-between text-[8px] font-mono">
          <span className="text-cyan-300 font-bold">{fmt}</span>
          <span className="text-pink-400">♪</span>
        </div>
        <div className="text-[9.5px] font-semibold line-clamp-3 pr-4">{hook}</div>
        <div className="flex items-center justify-between text-[7.5px] text-white/60">
          <span>Orgânico</span>
          <span className="w-3.5 h-3.5 rounded-full border-2 border-cyan-300 border-t-pink-500" />
        </div>
      </div>
    );
  },

  tiktok_shop: ({ spec }) => {
    const prod = strVal(spec, 'product', '—');
    const comm = hasNum(spec, 'commission') ? `Com. ${numVal(spec, 'commission')}%` : 'Com. —';
    return (
      <div className="h-28 rounded-lg bg-gradient-to-b from-slate-900 to-black text-white p-2 flex flex-col justify-between">
        <span className="self-start px-1.5 py-0.5 rounded bg-pink-600 text-[7.5px] font-bold">SHOP</span>
        <div className="bg-white text-slate-900 rounded-md p-1.5 space-y-1">
          <div className="flex items-center gap-1 text-[9px] font-bold truncate">
            <ShoppingBag className="w-3 h-3 text-pink-600 shrink-0" /> {prod}
          </div>
          <div className="flex items-center justify-between text-[8px] font-mono">
            <span className="text-emerald-700 font-bold">{comm}</span>
            <span className="px-1 rounded bg-pink-600 text-white">CTA</span>
          </div>
        </div>
      </div>
    );
  },

  spark_ads: ({ spec }) => {
    const creator = strVal(spec, 'creator', '—');
    const budget = numVal(spec, 'dailyBudget', 0);
    return (
      <div className="rounded-lg bg-gradient-to-br from-violet-950 via-slate-900 to-pink-950 text-white p-2.5 space-y-2">
        <div className="flex items-center justify-between text-[8px] font-mono">
          <span className="px-1.5 py-0.5 rounded bg-violet-500 text-white font-bold inline-flex items-center gap-0.5">
            <Sparkles className="w-2.5 h-2.5" /> BOOST
          </span>
          <span>{budget > 0 ? `${formatCurrencyBRL(budget)}/d` : '—'}</span>
        </div>
        <div className="text-[10px] font-semibold truncate">{creator}</div>
        <div className="text-[8.5px] text-white/75">{strVal(spec, 'cta', 'CTA')} ↗</div>
      </div>
    );
  },

  pinterest_channel: ({ spec }) => {
    const fmt = strVal(spec, 'format', '—');
    const kw = strVal(spec, 'keyword', '—');
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50/40 p-2 space-y-1.5">
        <div className="grid grid-cols-2 gap-1">
          <div className="h-10 rounded bg-rose-200/70 p-1 text-[7.5px] font-bold text-rose-900 flex items-end">{fmt}</div>
          <div className="space-y-1">
            <div className="h-4 rounded bg-rose-100" />
            <div className="h-5 rounded bg-rose-300/60" />
          </div>
        </div>
        <div className="text-[8.5px] text-rose-800 truncate">{kw}</div>
      </div>
    );
  },

  kwai_channel: ({ spec }) => {
    const fmt = strVal(spec, 'format', '—');
    const budget = numVal(spec, 'dailyBudget', 0);
    return (
      <div className="h-24 rounded-lg bg-gradient-to-b from-amber-500 via-orange-600 to-slate-900 text-white p-2 flex flex-col justify-between">
        <div className="flex items-center justify-between text-[8px] font-mono">
          <span className="font-bold">KWAI</span>
          <span>{budget > 0 ? `${formatCurrencyBRL(budget)}/d` : '—'}</span>
        </div>
        <div className="text-[10px] font-bold">{fmt}</div>
        <div className="h-4 rounded bg-white text-orange-700 text-[8px] font-bold flex items-center justify-center">
          {strVal(spec, 'cta', 'CTA')}
        </div>
      </div>
    );
  },

  x_channel: ({ spec }) => {
    const fmt = strVal(spec, 'format', '—');
    const topic = strVal(spec, 'topic', '—');
    return (
      <div className="rounded-lg border border-slate-300 bg-white p-2 space-y-1.5">
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-4 rounded-full bg-slate-900 text-white text-[8px] font-bold flex items-center justify-center">𝕏</div>
          <span className="text-[8.5px] font-mono text-slate-500">{fmt}</span>
        </div>
        <div className="pl-2 border-l-2 border-slate-200 text-[9.5px] text-slate-800 line-clamp-2">{topic}</div>
      </div>
    );
  },
};
