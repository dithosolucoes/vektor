import {
  AlertCircle,
  ArrowRightLeft,
  Award,
  Bot,
  CalendarCheck,
  CalendarClock,
  CheckSquare,
  ClipboardCheck,
  Clock3,
  CornerUpLeft,
  FileAudio,
  Flame,
  Gauge,
  GitBranch,
  HeartPulse,
  Headphones,
  Layers,
  Mail,
  MailCheck,
  MailOpen,
  MailWarning,
  MessageSquare,
  MousePointerClick,
  Newspaper,
  PauseCircle,
  PhoneMissed,
  Play,
  Presentation,
  Radio,
  Repeat,
  Rocket,
  ShieldAlert,
  Sparkles,
  Tag,
  Timer,
  TrendingUp,
  UserCheck,
  Video,
  Volume2,
} from 'lucide-react';
import { hasBool, hasNum, numVal, strVal, type ExtendedCardRenderer } from './shared';

export const EMAIL_SALES_CS_AI_LAUNCH_CARDS: Record<
  | 'email_delivered'
  | 'email_opened'
  | 'email_clicked'
  | 'email_replied'
  | 'email_bounce'
  | 'email_spam_unsub'
  | 'email_double_optin'
  | 'email_newsletter'
  | 'lead_round_robin'
  | 'booking_confirmed'
  | 'booking_rescheduled'
  | 'call_no_answer'
  | 'social_seller_qualify'
  | 'technical_demo'
  | 'free_diagnosis'
  | 'credit_approval'
  | 'negotiation_counter'
  | 'sales_handoff'
  | 'support_ticket_open'
  | 'support_escalation'
  | 'loss_reason_tagged'
  | 'cs_welcome_kickoff'
  | 'cs_checkin'
  | 'cs_nps_survey'
  | 'cs_review_request'
  | 'cs_testimonial_ugc'
  | 'cs_churn_risk_alert'
  | 'cs_completion_cert'
  | 'cs_annual_renewal'
  | 'cs_reactive_support'
  | 'ai_chat_agent'
  | 'ai_voice_agent'
  | 'ai_audio_transcript'
  | 'ai_intent_sentiment'
  | 'ai_dynamic_copy'
  | 'ai_human_handoff'
  | 'flow_loop_retry'
  | 'business_hours_gate'
  | 'frequency_cap'
  | 'update_lead_field'
  | 'create_team_task'
  | 'subfunnel_call'
  | 'human_approval_gate'
  | 'launch_cpl'
  | 'launch_warmup_live'
  | 'launch_cart_open'
  | 'launch_cart_close'
  | 'launch_cart_reopen'
  | 'launch_debrief',
  ExtendedCardRenderer
> = {
  // 8. E-mail Marketing (8)
  email_delivered: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-2 space-y-1">
      <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-teal-900 truncate">
        <MailCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" /> {strVal(spec, 'subject', '—')}
      </div>
      <div className="text-[8px] font-mono text-teal-700 truncate">Lista: {strVal(spec, 'list', '—')}</div>
    </div>
  ),

  email_opened: ({ spec }) => (
    <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-2 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="text-[9.5px] font-bold text-blue-950 truncate inline-flex items-center gap-1">
          <MailOpen className="w-3.5 h-3.5 text-blue-600 shrink-0" /> {strVal(spec, 'subject', '—')}
        </div>
        <div className="text-[8px] text-blue-700">Meta abertura</div>
      </div>
      <span className="font-mono text-[10px] font-bold text-blue-800 shrink-0">
        {hasNum(spec, 'targetRate') ? `${numVal(spec, 'targetRate')}%` : '—'}
      </span>
    </div>
  ),

  email_clicked: ({ spec }) => (
    <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-2 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="text-[9.5px] font-bold text-indigo-950 truncate inline-flex items-center gap-1">
          <MousePointerClick className="w-3.5 h-3.5 text-indigo-600 shrink-0" /> {strVal(spec, 'ctaUrl', '—')}
        </div>
        <div className="text-[8px] text-indigo-700">CTR alvo</div>
      </div>
      <span className="font-mono text-[10px] font-bold text-indigo-800 shrink-0">
        {hasNum(spec, 'targetCtr') ? `${numVal(spec, 'targetCtr')}%` : '—'}
      </span>
    </div>
  ),

  email_replied: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-900 truncate">
        <CornerUpLeft className="w-3.5 h-3.5 text-emerald-600" /> {strVal(spec, 'owner', '—')}
      </span>
      <span className="font-mono text-[8px] text-emerald-700">
        {hasNum(spec, 'slaMinutes') ? `SLA ${numVal(spec, 'slaMinutes')}m` : 'SLA —'}
      </span>
    </div>
  ),

  email_bounce: ({ spec }) => {
    const active = hasBool(spec, 'active') ? spec?.active === true : null;
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2 space-y-1">
        <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-amber-900">
          <MailWarning className="w-3.5 h-3.5 text-amber-600" /> {strVal(spec, 'bounceType', '—')}
        </div>
        <div className="text-[8px] font-mono text-amber-800">
          {active === null ? '—' : active ? 'Auto-limpeza ativa' : 'Monitorando'}
        </div>
      </div>
    );
  },

  email_spam_unsub: ({ spec }) => {
    const active = hasBool(spec, 'active') ? spec?.active === true : null;
    return (
      <div className="rounded-lg border border-red-200 bg-red-50/70 p-2 space-y-1">
        <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-red-900">
          <ShieldAlert className="w-3.5 h-3.5 text-red-600" /> {strVal(spec, 'action', '—')}
        </div>
        <div className="text-[8px] font-mono text-red-700">
          {active === null ? '—' : active ? 'BLOQUEADO' : 'Alerta'}
        </div>
      </div>
    );
  },

  email_double_optin: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-white p-2 space-y-1">
      <div className="flex items-center justify-between text-[8.5px] text-teal-800 font-semibold">
        <span className="inline-flex items-center gap-1"><Mail className="w-3 h-3" /> Confirmar e-mail</span>
        <span className="font-mono">
          {hasNum(spec, 'expireHours') ? `${numVal(spec, 'expireHours')}h` : '—'}
        </span>
      </div>
      <div className="h-4 rounded bg-teal-600 text-white text-[8px] font-bold flex items-center justify-center">
        Double opt-in
      </div>
    </div>
  ),

  email_newsletter: ({ spec }) => (
    <div className="rounded-lg border border-indigo-200 bg-white p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-indigo-950 border-b border-indigo-100 pb-0.5">
        <span className="inline-flex items-center gap-1"><Newspaper className="w-3 h-3 text-indigo-600" /> {strVal(spec, 'cadence', '—')}</span>
      </div>
      <div className="text-[8px] font-mono text-slate-500 truncate">De: {strVal(spec, 'sender', '—')}</div>
    </div>
  ),

  // 9. Comercial, Atendimento & High-Ticket (13)
  lead_round_robin: ({ spec }) => (
    <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-2 space-y-1.5">
      <div className="flex items-center justify-between">
        <div className="flex -space-x-1.5">
          {['A', 'B', 'C'].map((l, i) => (
            <span key={l} className={`w-5 h-5 rounded-full text-[8px] font-bold flex items-center justify-center border border-white ${i === 0 ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-700'}`}>
              {l}
            </span>
          ))}
        </div>
        <span className="text-[8.5px] font-bold text-indigo-900 truncate ml-2">{strVal(spec, 'team', '—')}</span>
      </div>
      <div className="text-[8px] text-indigo-700 truncate">{strVal(spec, 'rule', '—')}</div>
    </div>
  ),

  booking_confirmed: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9.5px] font-bold text-emerald-900">
        <span className="inline-flex items-center gap-1"><CalendarCheck className="w-3.5 h-3.5 text-emerald-600" /> {strVal(spec, 'owner', '—')}</span>
      </div>
      <div className="text-[8px] font-mono text-emerald-800 truncate">Lembretes: {strVal(spec, 'reminders', '—')}</div>
    </div>
  ),

  booking_rescheduled: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-amber-900">
        <CalendarClock className="w-3.5 h-3.5 text-amber-600" /> {strVal(spec, 'owner', '—')}
      </span>
      <span className="font-mono text-[8px] text-amber-800">
        {hasNum(spec, 'maxReschedules') ? `Máx ${numVal(spec, 'maxReschedules')}x` : '—'}
      </span>
    </div>
  ),

  call_no_answer: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-amber-900">
        <PhoneMissed className="w-3.5 h-3.5 text-amber-600" />
        {hasNum(spec, 'nextTryHours') ? `+${numVal(spec, 'nextTryHours')}h` : '—'}
      </span>
      <span className="px-1.5 py-0.5 rounded bg-white border border-amber-200 text-[8px] font-semibold text-slate-700">
        → {strVal(spec, 'fallback', '—')}
      </span>
    </div>
  ),

  social_seller_qualify: ({ spec }) => (
    <div className="rounded-lg border border-violet-200 bg-violet-50/50 p-2 space-y-1">
      <div className="flex justify-between text-[8.5px] font-bold text-violet-900">
        <span className="truncate">{strVal(spec, 'owner', '—')}</span>
        <span className="font-mono">{hasNum(spec, 'slaMinutes') ? `${numVal(spec, 'slaMinutes')}m` : '—'}</span>
      </div>
      <div className="text-[8.5px] text-slate-600 truncate">{strVal(spec, 'message', '—')}</div>
    </div>
  ),

  technical_demo: ({ spec }) => (
    <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-blue-900 truncate">
        <Presentation className="w-3.5 h-3.5 text-blue-600" /> {strVal(spec, 'owner', '—')}
      </span>
      <span className="font-mono text-[8.5px] text-blue-700">
        {hasNum(spec, 'durationMin') ? `${numVal(spec, 'durationMin')} min` : '—'}
      </span>
    </div>
  ),

  free_diagnosis: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-teal-50/40 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-teal-900">
        <span className="inline-flex items-center gap-1"><ClipboardCheck className="w-3.5 h-3.5 text-teal-600" /> Diagnóstico</span>
        <span className="font-mono">{hasNum(spec, 'durationMin') ? `${numVal(spec, 'durationMin')}m` : '—'}</span>
      </div>
      <div className="text-[8px] text-slate-600 truncate">{strVal(spec, 'deliverable', '—')}</div>
    </div>
  ),

  credit_approval: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-900 truncate">
        <Gauge className="w-3.5 h-3.5 text-emerald-600" /> {strVal(spec, 'partner', '—')}
      </span>
      <span className="font-mono text-[8px] text-emerald-700">
        {hasNum(spec, 'slaMinutes') ? `${numVal(spec, 'slaMinutes')}m` : '—'}
      </span>
    </div>
  ),

  negotiation_counter: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-amber-900 truncate">
        <ArrowRightLeft className="w-3.5 h-3.5 text-amber-600" /> {strVal(spec, 'owner', '—')}
      </span>
      <span className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 font-mono text-[8px] text-amber-900">
        {hasNum(spec, 'maxDiscountPct') ? `Teto -${numVal(spec, 'maxDiscountPct')}%` : 'Teto —'}
      </span>
    </div>
  ),

  sales_handoff: ({ spec }) => {
    const active = hasBool(spec, 'active') ? spec?.active === true : null;
    return (
      <div className="rounded-lg border border-indigo-200 bg-white p-2 space-y-1">
        <div className="text-[9.5px] font-bold text-indigo-900 text-center">{strVal(spec, 'fromTo', '—')}</div>
        <div className="text-[8px] text-center font-mono text-emerald-700">
          {active === null ? '—' : active ? 'Exige resumo' : 'Passagem livre'}
        </div>
      </div>
    );
  },

  support_ticket_open: ({ spec }) => (
    <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-sky-900">
        <MessageSquare className="w-3.5 h-3.5 text-sky-600" /> Prior.: {strVal(spec, 'priority', '—')}
      </span>
      <span className="font-mono text-[8px] text-sky-700">
        {hasNum(spec, 'slaMinutes') ? `SLA ${numVal(spec, 'slaMinutes')}m` : 'SLA —'}
      </span>
    </div>
  ),

  support_escalation: ({ spec }) => (
    <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-rose-900">
        <span className="inline-flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5 text-rose-600" /> {strVal(spec, 'owner', '—')}</span>
        <span className="font-mono text-rose-700">{hasNum(spec, 'slaMinutes') ? `${numVal(spec, 'slaMinutes')}m` : '—'}</span>
      </div>
      <div className="text-[8px] text-rose-700 truncate">{strVal(spec, 'reason', '—')}</div>
    </div>
  ),

  loss_reason_tagged: ({ spec }) => (
    <div className="rounded-lg border border-slate-300 bg-slate-100 p-2 space-y-1">
      <div className="inline-flex items-center gap-1 text-[9px] font-bold text-slate-800 truncate">
        <Tag className="w-3 h-3 text-slate-500" /> {strVal(spec, 'reason', '—')}
      </div>
      <div className="text-[8px] font-mono text-slate-500">
        {hasNum(spec, 'recycleDays') ? `Reciclar em D+${numVal(spec, 'recycleDays')}` : 'Reciclar: —'}
      </div>
    </div>
  ),

  // 10. Pós-Venda, Retenção, CS & Prova Social (9)
  cs_welcome_kickoff: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-emerald-900">
        <span className="inline-flex items-center gap-1"><UserCheck className="w-3.5 h-3.5 text-emerald-600" /> {strVal(spec, 'owner', '—')}</span>
        <span className="font-mono text-[8px]">{hasNum(spec, 'slaMinutes') ? `${numVal(spec, 'slaMinutes')}m` : '—'}</span>
      </div>
      <div className="text-[8px] text-emerald-800 truncate">{strVal(spec, 'checklist', '—')}</div>
    </div>
  ),

  cs_checkin: ({ spec }) => {
    const milestone = strVal(spec, 'milestone', '');
    return (
      <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-2 space-y-1.5">
        <div className="flex justify-between text-[9px] font-bold text-teal-900">
          <span>Marco {milestone || '—'}</span>
          <span className="text-teal-700 font-normal truncate ml-1">{strVal(spec, 'owner', '—')}</span>
        </div>
        <div className="grid grid-cols-4 gap-1 text-[7px] font-mono text-center">
          {['D+7', 'D+15', 'D+30', 'D+90'].map((m) => (
            <span key={m} className={`py-0.5 rounded ${milestone === m ? 'bg-teal-600 text-white font-bold' : 'bg-white text-slate-500'}`}>{m}</span>
          ))}
        </div>
      </div>
    );
  },

  cs_nps_survey: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-white p-2 space-y-1.5">
      <div className="grid grid-cols-11 gap-0.5">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
          <span
            key={n}
            className={`h-3.5 rounded-[2px] text-[7px] font-mono flex items-center justify-center ${
              n <= 6 ? 'bg-rose-100 text-rose-700' : n <= 8 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-200 text-emerald-900 font-bold'
            }`}
          >
            {n}
          </span>
        ))}
      </div>
      <div className="flex justify-between text-[8px] text-slate-500">
        <span>Meta: <b className="text-emerald-700">{hasNum(spec, 'targetScore') ? numVal(spec, 'targetScore') : '—'}</b></span>
        <span className="truncate ml-1">≤6: {strVal(spec, 'detractorAction', '—')}</span>
      </div>
    </div>
  ),

  cs_review_request: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-2 space-y-1">
      <div className="text-[8.5px] font-semibold text-emerald-900 truncate">{strVal(spec, 'platform', '—')}</div>
    </div>
  ),

  cs_testimonial_ugc: ({ spec }) => (
    <div className="rounded-lg border border-pink-200 bg-pink-50/50 p-2 flex items-center gap-2">
      <div className="w-7 h-7 rounded-md bg-pink-600 text-white flex items-center justify-center shrink-0">
        <Video className="w-3.5 h-3.5" />
      </div>
      <div className="min-w-0">
        <div className="text-[9.5px] font-bold text-pink-950 truncate">{strVal(spec, 'format', '—')}</div>
        <div className="text-[8px] text-pink-700 truncate">{strVal(spec, 'incentive', '—')}</div>
      </div>
    </div>
  ),

  cs_churn_risk_alert: ({ spec }) => {
    const hasScore = hasNum(spec, 'healthThreshold');
    const score = hasScore ? Math.min(100, Math.max(0, numVal(spec, 'healthThreshold'))) : 0;
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[9px] font-bold text-rose-900">
          <span className="inline-flex items-center gap-1">
            <HeartPulse className="w-3.5 h-3.5 text-rose-600" />
            {hasScore ? `Saúde < ${score}` : 'Saúde: —'}
          </span>
          <span className="text-[8px] truncate">{strVal(spec, 'owner', '—')}</span>
        </div>
        <div className="h-1.5 rounded-full bg-rose-200 overflow-hidden">
          {score > 0 && <div className="h-full bg-rose-600 rounded-full" style={{ width: `${score}%` }} />}
        </div>
      </div>
    );
  },

  cs_completion_cert: ({ spec }) => {
    const active = hasBool(spec, 'active') ? spec?.active === true : null;
    return (
      <div className="rounded-lg border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-2 flex items-center gap-2">
        <Award className="w-5 h-5 text-emerald-600 shrink-0" />
        <div className="min-w-0">
          <div className="text-[9.5px] font-bold text-emerald-950">
            {hasNum(spec, 'triggerPct') ? `${numVal(spec, 'triggerPct')}% concluído` : 'Meta: —'}
          </div>
          <div className="text-[8px] text-emerald-700">
            {active === null ? '—' : active ? 'Ofertar próximo nível' : 'Emitir certificado'}
          </div>
        </div>
      </div>
    );
  },

  cs_annual_renewal: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-2 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="text-[9.5px] font-bold text-teal-950 truncate">{strVal(spec, 'bonus', '—')}</div>
        <div className="text-[8px] text-teal-700">Renovação</div>
      </div>
      <span className="font-mono text-[8.5px] font-bold text-teal-800 shrink-0">
        {hasNum(spec, 'advanceDays') ? `D-${numVal(spec, 'advanceDays')}` : '—'}
      </span>
    </div>
  ),

  cs_reactive_support: ({ spec }) => (
    <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-blue-900 truncate">
        <Headphones className="w-3.5 h-3.5 text-blue-600" /> {strVal(spec, 'channel', '—')}
      </span>
      <span className="font-mono text-[8px] text-blue-700">
        {hasNum(spec, 'slaMinutes') ? `SLA ${numVal(spec, 'slaMinutes')}m` : 'SLA —'}
      </span>
    </div>
  ),

  // 11. IA, Agentes & Automação Avançada (13)
  ai_chat_agent: ({ spec }) => (
    <div className="rounded-lg border border-violet-200 bg-violet-50/70 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9.5px] font-bold text-violet-950">
        <span className="inline-flex items-center gap-1 truncate"><Bot className="w-3.5 h-3.5 text-violet-600" /> {strVal(spec, 'role', '—')}</span>
      </div>
      <div className="text-[8px] text-violet-700 truncate">{strVal(spec, 'message', '—')}</div>
    </div>
  ),

  ai_voice_agent: ({ spec }) => (
    <div className="rounded-lg bg-violet-950 text-white p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[8.5px]">
        <span className="inline-flex items-center gap-1 font-bold"><Volume2 className="w-3 h-3 text-violet-300" /> {strVal(spec, 'goal', '—')}</span>
        <span className="font-mono text-violet-200">{hasNum(spec, 'maxSec') ? `${numVal(spec, 'maxSec')}s` : '—'}</span>
      </div>
      <div className="flex items-center gap-0.5 h-3">
        {[25, 65, 90, 45, 75, 100, 50, 80, 35, 60].map((h, i) => (
          <span key={i} className="flex-1 rounded-full bg-violet-400/35" style={{ height: `${h}%` }} />
        ))}
      </div>
    </div>
  ),

  ai_audio_transcript: ({ spec }) => (
    <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-2 space-y-1">
      <div className="flex items-center gap-1 text-[9px] font-bold text-indigo-900">
        <FileAudio className="w-3.5 h-3.5 text-indigo-600" /> {strVal(spec, 'source', '—')}
      </div>
      <div className="space-y-0.5">
        <div className="h-1 w-full rounded bg-indigo-200" />
        <div className="h-1 w-4/5 rounded bg-indigo-100" />
      </div>
    </div>
  ),

  ai_intent_sentiment: ({ spec }) => (
    <div className="rounded-lg border border-violet-200 bg-white p-2 space-y-1.5">
      <div className="text-[8.5px] text-slate-600 truncate">{strVal(spec, 'buckets', '—')}</div>
    </div>
  ),

  ai_dynamic_copy: ({ spec }) => (
    <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-2 space-y-1">
      <div className="flex items-center gap-1 text-[9px] font-bold text-indigo-900">
        <Sparkles className="w-3.5 h-3.5 text-indigo-600" /> Tom: {strVal(spec, 'tone', '—')}
      </div>
    </div>
  ),

  ai_human_handoff: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-2 space-y-1">
      <div className="flex items-center justify-center gap-1.5 text-[9px] font-bold text-teal-900">
        <Bot className="w-3.5 h-3.5 text-violet-600" /> → <UserCheck className="w-3.5 h-3.5 text-teal-600" />
        <span className="truncate">{strVal(spec, 'owner', '—')}</span>
      </div>
      <div className="text-[8px] text-center text-teal-700 truncate">Se: {strVal(spec, 'trigger', '—')}</div>
    </div>
  ),

  flow_loop_retry: ({ spec }) => (
    <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-sky-900">
        <Repeat className="w-3.5 h-3.5 text-sky-600" />
        {hasNum(spec, 'maxRetries') ? `${numVal(spec, 'maxRetries')}x loop` : 'Loop: —'}
      </span>
      <span className="font-mono text-[8.5px] text-sky-700">
        {hasNum(spec, 'intervalHours') ? `a cada ${numVal(spec, 'intervalHours')}h` : '—'}
      </span>
    </div>
  ),

  business_hours_gate: ({ spec }) => {
    const start = strVal(spec, 'startHour', '—');
    const end = strVal(spec, 'endHour', '—');
    const tz = strVal(spec, 'timezone', '—').replace('America/', '');
    const weekdaysOnly = hasBool(spec, 'weekdaysOnly') ? spec?.weekdaysOnly === true : null;
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50/60 p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[9.5px] font-bold text-amber-950 gap-1">
          <span className="inline-flex items-center gap-1 min-w-0 truncate">
            <Clock3 className="w-3.5 h-3.5 text-amber-600 shrink-0" /> {start}–{end}
          </span>
          <span className="text-[7.5px] font-mono text-amber-800 shrink-0">
            {weekdaysOnly === null ? tz : `${weekdaysOnly ? 'Seg–Sex' : 'Todos dias'} · ${tz}`}
          </span>
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-[7px] font-mono text-center">
          {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((d, i) => (
            <span
              key={i}
              className={`py-0.5 rounded ${
                weekdaysOnly === null
                  ? 'bg-amber-100 text-amber-700'
                  : !weekdaysOnly || i < 5
                    ? 'bg-amber-500 text-white font-bold'
                    : 'bg-amber-100 text-amber-700'
              }`}
            >
              {d}
            </span>
          ))}
        </div>
      </div>
    );
  },

  frequency_cap: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-amber-950">
        <span>Throttle</span>
        <span className="font-mono">
          {hasNum(spec, 'maxPerDay') ? `${numVal(spec, 'maxPerDay')}/d` : '—'} ·{' '}
          {hasNum(spec, 'maxPerWeek') ? `${numVal(spec, 'maxPerWeek')}/s` : '—'}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-amber-100 overflow-hidden" />
    </div>
  ),

  update_lead_field: ({ spec }) => (
    <div className="rounded-lg bg-slate-900 text-sky-200 p-2 font-mono text-[8.5px] space-y-0.5">
      <div className="text-slate-400">SET lead.{strVal(spec, 'fieldName', '—')}</div>
      <div className="text-white font-bold truncate">= {strVal(spec, 'fieldValue', '—')}</div>
    </div>
  ),

  create_team_task: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2 flex items-center justify-between gap-2">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-900 truncate">
        <CheckSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> {strVal(spec, 'owner', '—')}
      </span>
      <span className="px-1.5 py-0.5 rounded bg-white border border-emerald-200 text-[7.5px] font-mono text-emerald-800 shrink-0">
        {strVal(spec, 'channel', '—').split(' ')[0]}
      </span>
    </div>
  ),

  subfunnel_call: ({ spec }) => (
    <div className="rounded-lg border-2 border-dashed border-indigo-300 bg-indigo-50/50 p-2 flex items-center justify-between gap-2">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-indigo-950 truncate">
        <Layers className="w-3.5 h-3.5 text-indigo-600 shrink-0" /> {strVal(spec, 'targetFunnel', '—')}
      </span>
      <GitBranch className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
    </div>
  ),

  human_approval_gate: ({ spec }) => (
    <div className="rounded-lg border border-amber-300 bg-amber-50/80 p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[9px] font-bold text-amber-950">
        <span className="inline-flex items-center gap-1"><PauseCircle className="w-3.5 h-3.5 text-amber-600" /> {strVal(spec, 'owner', '—')}</span>
        <span className="font-mono text-[8px] text-amber-800">
          {hasNum(spec, 'slaMinutes') ? `${numVal(spec, 'slaMinutes')}m` : '—'}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1 text-[7.5px] font-bold text-center">
        <span className="py-0.5 rounded bg-emerald-600 text-white">Aprovar</span>
        <span className="py-0.5 rounded bg-white border border-rose-200 text-rose-700">Recusar</span>
      </div>
    </div>
  ),

  // 12. Lançamento & Eventos Ao Vivo (6)
  launch_cpl: ({ spec }) => {
    const epVal = strVal(spec, 'episode', '');
    return (
      <div className="rounded-lg bg-gradient-to-br from-violet-950 to-slate-900 text-white p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[8px] font-mono text-violet-200">
          <span className="inline-flex items-center gap-1"><Play className="w-2.5 h-2.5 fill-violet-300" /> {epVal || '—'}</span>
          <span>{strVal(spec, 'releaseDate', '—')}</span>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {['CPL 1', 'CPL 2', 'CPL 3'].map((ep) => (
            <span key={ep} className={`py-0.5 rounded text-[7px] font-mono text-center ${epVal === ep ? 'bg-violet-500 text-white font-bold' : 'bg-white/10 text-white/60'}`}>{ep}</span>
          ))}
        </div>
      </div>
    );
  },

  launch_warmup_live: ({ spec }) => (
    <div className="rounded-lg bg-gradient-to-br from-rose-950 to-slate-900 text-white p-2 space-y-1">
      <div className="flex items-center justify-between text-[8px]">
        <span className="px-1.5 py-0.5 rounded bg-rose-600 font-bold inline-flex items-center gap-1"><Radio className="w-2.5 h-2.5" /> AQUECIM.</span>
        <span className="font-mono text-rose-200">{strVal(spec, 'schedule', '—')}</span>
      </div>
      <div className="text-[9.5px] font-semibold truncate">{strVal(spec, 'day', '—')}</div>
    </div>
  ),

  launch_cart_open: ({ spec }) => (
    <div className="rounded-lg bg-emerald-950 text-white p-2 space-y-1 border border-emerald-700/60">
      <div className="flex items-center justify-between text-[8px] font-mono">
        <span className="inline-flex items-center gap-1 text-emerald-300 font-bold"><Rocket className="w-3 h-3" /> ABERTURA</span>
        <span>{strVal(spec, 'openAt', '—')}</span>
      </div>
      <div className="text-[9px] text-emerald-100 truncate">Bônus: {strVal(spec, 'bonus', '—')}</div>
    </div>
  ),

  launch_cart_close: ({ spec }) => (
    <div className="rounded-lg bg-red-950 text-white p-2 space-y-1 border border-red-700/60">
      <div className="flex items-center justify-between text-[8px] font-mono">
        <span className="inline-flex items-center gap-1 text-red-300 font-bold"><Timer className="w-3 h-3" /> FECHAMENTO</span>
        <span>{strVal(spec, 'closeAt', '—')}</span>
      </div>
      <div className="text-[8.5px] text-red-100">
        {hasNum(spec, 'touches') ? `${numVal(spec, 'touches')} avisos` : 'Avisos: —'}
      </div>
    </div>
  ),

  launch_cart_reopen: ({ spec }) => (
    <div className="rounded-lg bg-amber-950 text-white p-2 space-y-1 border border-amber-700/60">
      <div className="flex items-center justify-between text-[8px] font-mono">
        <span className="inline-flex items-center gap-1 text-amber-300 font-bold"><Flame className="w-3 h-3" /> REABERTURA</span>
        <span>{hasNum(spec, 'durationHours') ? `${numVal(spec, 'durationHours')}h` : '—'}</span>
      </div>
      <div className="text-[9px] text-amber-100 truncate">{strVal(spec, 'reason', '—')}</div>
    </div>
  ),

  launch_debrief: ({ spec }) => (
    <div className="rounded-lg border border-slate-300 bg-slate-100 p-2 space-y-1">
      <div className="flex items-center gap-1 text-[9px] font-bold text-slate-800 truncate">
        <TrendingUp className="w-3.5 h-3.5 text-slate-600" /> {strVal(spec, 'surveyGoal', '—')}
      </div>
    </div>
  ),
};
