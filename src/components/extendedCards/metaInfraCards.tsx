import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CreditCard,
  FileCode2,
  Gauge,
  KeyRound,
  Lock,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Split,
  TrendingUp,
  Webhook,
} from 'lucide-react';
import { hasBool, hasNum, numVal, strVal, type ExtendedCardRenderer } from './shared';

function statusTone(raw: string): { dot: string; text: string; bg: string; border: string } {
  const s = raw.toLowerCase();
  if (!s || s === '—') {
    return {
      dot: 'bg-slate-400',
      text: 'text-slate-600',
      bg: 'bg-slate-50',
      border: 'border-slate-200',
    };
  }
  if (s.includes('vermelho') || s.includes('restrit') || s.includes('rejeit') || s.includes('quarent')) {
    return {
      dot: 'bg-rose-500',
      text: 'text-rose-700',
      bg: 'bg-rose-50',
      border: 'border-rose-200',
    };
  }
  if (s.includes('amarelo') || s.includes('pausad') || s.includes('análise') || s.includes('analise') || s.includes('revis') || s.includes('contest') || s.includes('reaquec') || s.includes('fria') || s.includes('stand-by')) {
    return {
      dot: 'bg-amber-500',
      text: 'text-amber-800',
      bg: 'bg-amber-50',
      border: 'border-amber-200',
    };
  }
  return {
    dot: 'bg-emerald-500',
    text: 'text-emerald-700',
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
  };
}

export const META_INFRA_CARDS: Record<
  | 'meta_bm_vault'
  | 'meta_bm_operational'
  | 'meta_waba_account'
  | 'meta_wa_chip'
  | 'meta_hsm_template'
  | 'meta_health_monitor'
  | 'meta_failover_router'
  | 'meta_error_triage'
  | 'meta_warmup_ramp'
  | 'meta_quarantine_appeal',
  ExtendedCardRenderer
> = {
  meta_bm_vault: ({ spec }) => {
    const bmId = strVal(spec, 'bmId', '—');
    const cnpj = strVal(spec, 'cnpj', '—');
    const admins = hasNum(spec, 'adminsCount') ? `${numVal(spec, 'adminsCount')} admins` : 'Admins: —';
    const verified = strVal(spec, 'verifiedStatus', '—');
    const st = statusTone(verified);
    return (
      <div className="rounded-lg border border-indigo-200/80 bg-indigo-50/45 p-2 space-y-1.5">
        <div className="flex items-center justify-between gap-1 text-[9.5px]">
          <span className="inline-flex items-center gap-1 font-bold text-indigo-800">
            <Lock className="w-3 h-3" />
            COFRE
          </span>
          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-semibold ${st.bg} ${st.border} ${st.text}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
            {verified}
          </span>
        </div>
        <div className="rounded bg-white border border-indigo-100 px-2 py-1 space-y-0.5">
          <div className="text-[10px] font-mono font-semibold text-slate-800 truncate">{bmId}</div>
          <div className="text-[9px] text-slate-500 truncate">{cnpj}</div>
        </div>
        <div className="flex items-center justify-between text-[9px] text-indigo-700 font-medium px-0.5">
          <span className="inline-flex items-center gap-1">
            <KeyRound className="w-2.5 h-2.5" />
            {admins}
          </span>
          <span>Matriz</span>
        </div>
      </div>
    );
  },

  meta_bm_operational: ({ spec }) => {
    const role = strVal(spec, 'role', '—');
    const cnpj = strVal(spec, 'cnpj', '—');
    const admins = hasNum(spec, 'adminsCount') ? `${numVal(spec, 'adminsCount')} admins` : 'Admins: —';
    const status = strVal(spec, 'status', '—');
    const st = statusTone(status);
    return (
      <div className="rounded-lg border border-blue-200/80 bg-blue-50/40 p-2 space-y-1.5">
        <div className="flex items-center justify-between gap-1 text-[9.5px]">
          <span className="inline-flex items-center gap-1 font-bold text-blue-800 truncate">
            <Building2 className="w-3 h-3 shrink-0" />
            <span className="truncate">{role}</span>
          </span>
          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-semibold shrink-0 ${st.bg} ${st.border} ${st.text}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
            {status === '—' ? '—' : status.split(' ')[0]}
          </span>
        </div>
        <div className="rounded bg-white border border-blue-100 px-2 py-1 text-[9.5px] font-mono text-slate-700 truncate">
          {cnpj}
        </div>
        <div className="flex items-center justify-between text-[9px] text-slate-600 px-0.5">
          <span className="inline-flex items-center gap-1">
            <KeyRound className="w-2.5 h-2.5 text-blue-600" />
            {admins}
          </span>
          <span className="text-blue-700 font-medium">BM</span>
        </div>
      </div>
    );
  },

  meta_waba_account: ({ spec }) => {
    const parentBm = strVal(spec, 'parentBm', '—');
    const card = strVal(spec, 'billingCard', '—');
    const limit = strVal(spec, 'dailyLimit', '—');
    const status = strVal(spec, 'webhookStatus', '—');
    const st = statusTone(status);
    return (
      <div className="rounded-lg border border-sky-200/80 bg-sky-50/45 p-2 space-y-1.5">
        <div className="flex items-center justify-between gap-1 text-[9.5px]">
          <span className="inline-flex items-center gap-1 font-semibold text-sky-900 truncate">
            <Webhook className="w-3 h-3 shrink-0 text-sky-600" />
            <span className="truncate">{parentBm}</span>
          </span>
          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-semibold shrink-0 ${st.bg} ${st.border} ${st.text}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
            {status}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1 text-[9px]">
          <div className="rounded bg-white border border-sky-100 px-1.5 py-1 flex items-center gap-1 text-slate-700 truncate">
            <CreditCard className="w-2.5 h-2.5 text-sky-600 shrink-0" />
            <span className="truncate">{card}</span>
          </div>
          <div className="rounded bg-white border border-sky-100 px-1.5 py-1 font-mono text-slate-700 truncate text-right">
            {limit}
          </div>
        </div>
      </div>
    );
  },

  meta_wa_chip: ({ spec }) => {
    const phone = strVal(spec, 'phoneMask', '—');
    const wabaRef = strVal(spec, 'wabaRef', '—');
    const quality = strVal(spec, 'qualityRating', '—');
    const tier = strVal(spec, 'tierLimit', '—');
    const role = strVal(spec, 'chipRole', '—');
    const hasThrottle = hasNum(spec, 'throttlePct');
    const throttle = hasThrottle ? Math.max(0, Math.min(100, numVal(spec, 'throttlePct'))) : 0;
    const st = statusTone(quality);
    const barColor =
      st.dot === 'bg-rose-500'
        ? 'bg-rose-500'
        : st.dot === 'bg-amber-500'
          ? 'bg-amber-500'
          : st.dot === 'bg-emerald-500'
            ? 'bg-emerald-500'
            : 'bg-slate-300';
    return (
      <div className={`rounded-lg border ${st.border} ${st.bg}/60 p-2 space-y-1.5`}>
        <div className="flex items-center justify-between gap-1 text-[9.5px]">
          <span className={`inline-flex items-center gap-1 font-bold uppercase ${st.text}`}>
            <span className={`w-2 h-2 rounded-full ${st.dot}`} />
            {quality}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 font-mono font-bold text-slate-800">
            {tier !== '—' ? `Tier ${tier}` : 'Tier —'}
          </span>
        </div>
        <div className="rounded bg-white border border-slate-200/80 px-2 py-1 flex items-center justify-between gap-1">
          <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-slate-900 truncate">
            <Smartphone className="w-3 h-3 text-slate-500 shrink-0" />
            {phone}
          </span>
          <span className="text-[8.5px] font-medium text-slate-500 truncate">{wabaRef}</span>
        </div>
        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[9px] text-slate-600">
            <span className="font-medium truncate">{role}</span>
            <span className="font-mono tabular-nums">{hasThrottle ? `Cap ${throttle}%` : 'Cap —'}</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white border border-slate-200/70 overflow-hidden">
            {throttle > 0 && <div className={`h-full rounded-full ${barColor}`} style={{ width: `${throttle}%` }} />}
          </div>
        </div>
      </div>
    );
  },

  meta_hsm_template: ({ spec }) => {
    const name = strVal(spec, 'templateName', '—');
    const category = strVal(spec, 'templateCategory', '—');
    const version = strVal(spec, 'version', '—');
    const approval = strVal(spec, 'approvalStatus', '—');
    const st = statusTone(approval);
    return (
      <div className="rounded-lg border border-violet-200/80 bg-violet-50/40 p-2 space-y-1.5">
        <div className="flex items-center justify-between gap-1 text-[9.5px]">
          <span className="inline-flex items-center gap-1 font-bold text-violet-800">
            <FileCode2 className="w-3 h-3" />
            {category}
          </span>
          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-semibold ${st.bg} ${st.border} ${st.text}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
            {approval}
          </span>
        </div>
        <div className="rounded bg-white border border-violet-100 px-2 py-1 text-[9.5px] font-mono text-slate-800 truncate">
          {name}
        </div>
        <div className="flex items-center justify-between text-[9px] text-violet-700 font-medium px-0.5">
          <span>Versão: {version}</span>
          <span>HSM</span>
        </div>
      </div>
    );
  },

  meta_health_monitor: ({ spec }) => {
    const green = strVal(spec, 'greenRule', '—');
    const yellow = strVal(spec, 'yellowRule', '—');
    const red = strVal(spec, 'redRule', '—');
    const maxSpam = hasNum(spec, 'maxSpamPct') ? `${numVal(spec, 'maxSpamPct')}%` : '—';
    return (
      <div className="rounded-lg border border-amber-200/80 bg-amber-50/40 p-2 space-y-1">
        <div className="flex items-center gap-1.5 text-[9px] bg-white rounded border border-emerald-100 px-1.5 py-0.5 text-slate-700">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
          <span className="truncate">{green}</span>
        </div>
        <div className="flex items-center gap-1.5 text-[9px] bg-white rounded border border-amber-200/70 px-1.5 py-0.5 text-slate-700">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
          <span className="truncate">{yellow}</span>
        </div>
        <div className="flex items-center gap-1.5 text-[9px] bg-white rounded border border-rose-200/70 px-1.5 py-0.5 text-slate-700">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" />
          <span className="truncate">{red}</span>
        </div>
        <div className="flex items-center justify-between text-[8.5px] font-mono text-amber-800 px-0.5 pt-0.5">
          <span className="inline-flex items-center gap-1">
            <Gauge className="w-2.5 h-2.5" />
            Saúde
          </span>
          <span>Spam máx. {maxSpam}</span>
        </div>
      </div>
    );
  },

  meta_failover_router: ({ spec }) => {
    const trigger = strVal(spec, 'triggerEvent', '—');
    const src = strVal(spec, 'sourcePool', '—');
    const target = strVal(spec, 'targetBackup', '—');
    const idemp = hasBool(spec, 'idempotency') ? spec?.idempotency === true : false;
    return (
      <div className="rounded-lg border border-amber-200/80 bg-amber-50/45 p-2 space-y-1.5">
        <div className="flex items-center justify-between gap-1 text-[9px]">
          <span className="inline-flex items-center gap-1 font-bold text-amber-800 truncate">
            <Split className="w-3 h-3 shrink-0" />
            {trigger}
          </span>
          {idemp && (
            <span className="inline-flex items-center gap-0.5 px-1 py-0.5 rounded bg-white border border-amber-200 text-amber-800 font-semibold shrink-0">
              <ShieldCheck className="w-2.5 h-2.5" />
              Idemp.
            </span>
          )}
        </div>
        <div className="rounded bg-white border border-amber-100 px-2 py-1.5 flex items-center justify-between gap-1.5 text-[9.5px] font-mono text-slate-800">
          <span className="truncate">{src}</span>
          <ArrowRight className="w-3 h-3 text-amber-600 shrink-0" />
          <span className="truncate font-semibold text-emerald-700">{target}</span>
        </div>
      </div>
    );
  },

  meta_error_triage: ({ spec }) => {
    const rawCodes = strVal(spec, 'errorCodes', '');
    const action = strVal(spec, 'autoAction', '—');
    const threshold = hasNum(spec, 'alertThreshold') ? `${numVal(spec, 'alertThreshold')} erros` : '—';
    const codes = rawCodes
      .split(/[·,|/\s]+/)
      .map((c) => c.trim())
      .filter(Boolean)
      .slice(0, 4);
    return (
      <div className="rounded-lg border border-rose-200/80 bg-rose-50/45 p-2 space-y-1.5">
        <div className="flex flex-wrap gap-1">
          {codes.length > 0 ? (
            codes.map((c) => (
              <span
                key={c}
                className="px-1.5 py-0.5 rounded bg-white border border-rose-200 text-[9px] font-mono font-bold text-rose-700"
              >
                {c}
              </span>
            ))
          ) : (
            <span className="text-[8.5px] font-mono text-slate-400">Códigos: —</span>
          )}
        </div>
        <div className="rounded bg-white border border-rose-100 px-2 py-1 flex items-center gap-1.5 text-[9.5px] text-slate-700">
          <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" />
          <span className="truncate">{action}</span>
        </div>
        <div className="text-[8.5px] font-mono text-rose-700 px-0.5">
          Alerta: {threshold}
        </div>
      </div>
    );
  },

  meta_warmup_ramp: ({ spec }) => {
    const stage = strVal(spec, 'rampStage', '—');
    const audience = strVal(spec, 'allowedAudience', '—');
    const days = hasNum(spec, 'stableDays') ? `${numVal(spec, 'stableDays')}d estáveis` : '—';
    const activeIdx =
      stage === '—'
        ? -1
        : stage.includes('100K')
          ? 3
          : stage.includes('10K')
            ? 2
            : stage.includes('1K')
              ? 1
              : 0;
    const heights = ['h-2', 'h-3', 'h-4', 'h-5'];
    return (
      <div className="rounded-lg border border-teal-200/80 bg-teal-50/45 p-2 space-y-1.5">
        <div className="flex items-end justify-between gap-2">
          <div className="flex items-end gap-1 h-5">
            {heights.map((h, idx) => (
              <div
                key={h}
                className={`w-3 rounded-t ${h} ${idx <= activeIdx ? 'bg-teal-600' : 'bg-teal-200/70'}`}
              />
            ))}
          </div>
          <span className="inline-flex items-center gap-1 text-[9.5px] font-mono font-bold text-teal-800">
            <TrendingUp className="w-3 h-3" />
            {stage}
          </span>
        </div>
        <div className="rounded bg-white border border-teal-100 px-2 py-1 text-[9.5px] text-slate-700 truncate">
          {audience}
        </div>
        <div className="flex items-center justify-between text-[8.5px] text-teal-700 font-medium px-0.5">
          <span className="inline-flex items-center gap-1">
            <Radio className="w-2.5 h-2.5" />
            Rampa
          </span>
          <span className="font-mono">{days}</span>
        </div>
      </div>
    );
  },

  meta_quarantine_appeal: ({ spec }) => {
    const asset = strVal(spec, 'assetRef', '—');
    const cause = strVal(spec, 'rootCause', '—');
    const ticket = strVal(spec, 'ticketCode', '—');
    const status = strVal(spec, 'appealStatus', '—');
    const st = statusTone(status);
    return (
      <div className="rounded-lg border border-red-200/80 bg-red-50/45 p-2 space-y-1.5">
        <div className="flex items-center justify-between gap-1 text-[9.5px]">
          <span className="inline-flex items-center gap-1 font-bold text-red-800 truncate">
            <ShieldAlert className="w-3 h-3 shrink-0" />
            <span className="truncate">{asset}</span>
          </span>
          <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-semibold shrink-0 ${st.bg} ${st.border} ${st.text}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
            {status}
          </span>
        </div>
        <div className="rounded bg-white border border-red-100 px-2 py-1 space-y-0.5">
          <div className="text-[9.5px] text-slate-700 truncate">{cause}</div>
          <div className="text-[8.5px] font-mono text-slate-500 truncate">Ticket: {ticket}</div>
        </div>
      </div>
    );
  },
};
