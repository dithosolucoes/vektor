import {
  AlertCircle,
  ArrowRightLeft,
  Award,
  Bot,
  CalendarCheck,
  CalendarClock,
  Check,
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
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  Timer,
  TrendingUp,
  UserCheck,
  Users,
  Video,
  Volume2,
} from 'lucide-react';
import { boolVal, numVal, strVal, type ExtendedCardRenderer } from './shared';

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
        <MailCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" /> {strVal(spec, 'subject', 'Assunto entregue')}
      </div>
      <div className="text-[8px] font-mono text-teal-700 truncate">Lista: {strVal(spec, 'list', 'Leads Ativos')}</div>
    </div>
  ),

  email_opened: ({ spec }) => (
    <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-2 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="text-[9.5px] font-bold text-blue-950 truncate inline-flex items-center gap-1">
          <MailOpen className="w-3.5 h-3.5 text-blue-600 shrink-0" /> {strVal(spec, 'subject', 'Abertura registrada')}
        </div>
        <div className="text-[8px] text-blue-700">Meta taxa aberta</div>
      </div>
      <span className="font-mono text-[10px] font-bold text-blue-800 shrink-0">{numVal(spec, 'targetRate', 30)}%</span>
    </div>
  ),

  email_clicked: ({ spec }) => (
    <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-2 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="text-[9.5px] font-bold text-indigo-950 truncate inline-flex items-center gap-1">
          <MousePointerClick className="w-3.5 h-3.5 text-indigo-600 shrink-0" /> {strVal(spec, 'ctaUrl', 'Link do CTA')}
        </div>
        <div className="text-[8px] text-indigo-700">CTR alvo</div>
      </div>
      <span className="font-mono text-[10px] font-bold text-indigo-800 shrink-0">{numVal(spec, 'targetCtr', 4)}%</span>
    </div>
  ),

  email_replied: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-900 truncate">
        <CornerUpLeft className="w-3.5 h-3.5 text-emerald-600" /> {strVal(spec, 'owner', 'Atendimento / SDR')}
      </span>
      <span className="font-mono text-[8px] text-emerald-700">SLA {numVal(spec, 'slaMinutes', 60)}m</span>
    </div>
  ),

  email_bounce: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2 space-y-1">
      <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-amber-900">
        <MailWarning className="w-3.5 h-3.5 text-amber-600" /> {strVal(spec, 'bounceType', 'Hard Bounce')}
      </div>
      <div className="text-[8px] font-mono text-amber-800">{boolVal(spec, 'active', true) ? 'Auto-limpeza após 3x' : 'Monitorando'}</div>
    </div>
  ),

  email_spam_unsub: ({ spec }) => (
    <div className="rounded-lg border border-red-200 bg-red-50/70 p-2 space-y-1">
      <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-red-900">
        <ShieldAlert className="w-3.5 h-3.5 text-red-600" /> {strVal(spec, 'action', 'Supressão imediata')}
      </div>
      <div className="text-[8px] font-mono text-red-700">{boolVal(spec, 'active', true) ? 'BLOQUEADO' : 'Alerta'}</div>
    </div>
  ),

  email_double_optin: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-white p-2 space-y-1">
      <div className="flex items-center justify-between text-[8.5px] text-teal-800 font-semibold">
        <span className="inline-flex items-center gap-1"><Mail className="w-3 h-3" /> Confirmar e-mail</span>
        <span className="font-mono">{numVal(spec, 'expireHours', 48)}h</span>
      </div>
      <div className="h-4 rounded bg-teal-600 text-white text-[8px] font-bold flex items-center justify-center">
        ✓ Sim, confirmar assinatura
      </div>
    </div>
  ),

  email_newsletter: ({ spec }) => (
    <div className="rounded-lg border border-indigo-200 bg-white p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-indigo-950 border-b border-indigo-100 pb-0.5">
        <span className="inline-flex items-center gap-1"><Newspaper className="w-3 h-3 text-indigo-600" /> {strVal(spec, 'cadence', 'Semanal')}</span>
      </div>
      <div className="text-[8px] font-mono text-slate-500 truncate">De: {strVal(spec, 'sender', 'nome@marca.com')}</div>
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
        <span className="text-[8.5px] font-bold text-indigo-900 truncate ml-2">{strVal(spec, 'team', 'SDRs')}</span>
      </div>
      <div className="text-[8px] text-indigo-700 truncate">{strVal(spec, 'rule', 'Round-Robin igualitário')}</div>
    </div>
  ),

  booking_confirmed: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9.5px] font-bold text-emerald-900">
        <span className="inline-flex items-center gap-1"><CalendarCheck className="w-3.5 h-3.5 text-emerald-600" /> {strVal(spec, 'owner', 'Closer')}</span>
      </div>
      <div className="text-[8px] font-mono text-emerald-800 truncate">Lembretes: {strVal(spec, 'reminders', 'D-1, 3h e 15min')}</div>
    </div>
  ),

  booking_rescheduled: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-amber-900">
        <CalendarClock className="w-3.5 h-3.5 text-amber-600" /> {strVal(spec, 'owner', 'SDR')}
      </span>
      <span className="font-mono text-[8px] text-amber-800">Máx {numVal(spec, 'maxReschedules', 2)}x</span>
    </div>
  ),

  call_no_answer: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-amber-900">
        <PhoneMissed className="w-3.5 h-3.5 text-amber-600" /> +{numVal(spec, 'nextTryHours', 4)}h
      </span>
      <span className="px-1.5 py-0.5 rounded bg-white border border-amber-200 text-[8px] font-semibold text-slate-700">
        → {strVal(spec, 'fallback', 'WhatsApp')}
      </span>
    </div>
  ),

  social_seller_qualify: ({ spec }) => (
    <div className="rounded-lg border border-violet-200 bg-violet-50/50 p-2 space-y-1">
      <div className="flex justify-between text-[8.5px] font-bold text-violet-900">
        <span className="truncate">{strVal(spec, 'owner', 'Social Seller')}</span>
        <span className="font-mono">{numVal(spec, 'slaMinutes', 20)}m</span>
      </div>
      <div className="text-[8.5px] text-slate-600 truncate">{strVal(spec, 'message', 'Pergunta filtro DM/WA')}</div>
    </div>
  ),

  technical_demo: ({ spec }) => (
    <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-blue-900 truncate">
        <Presentation className="w-3.5 h-3.5 text-blue-600" /> {strVal(spec, 'owner', 'Especialista / SE')}
      </span>
      <span className="font-mono text-[8.5px] text-blue-700">{numVal(spec, 'durationMin', 30)} min</span>
    </div>
  ),

  free_diagnosis: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-teal-50/40 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-teal-900">
        <span className="inline-flex items-center gap-1"><ClipboardCheck className="w-3.5 h-3.5 text-teal-600" /> Diagnóstico</span>
        <span className="font-mono">{numVal(spec, 'durationMin', 25)}m</span>
      </div>
      <div className="text-[8px] text-slate-600 truncate">{strVal(spec, 'deliverable', 'Plano de ação 1 página')}</div>
    </div>
  ),

  credit_approval: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-900 truncate">
        <Gauge className="w-3.5 h-3.5 text-emerald-600" /> {strVal(spec, 'partner', 'Análise crédito')}
      </span>
      <span className="font-mono text-[8px] text-emerald-700">{numVal(spec, 'slaMinutes', 240)}m</span>
    </div>
  ),

  negotiation_counter: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-amber-900 truncate">
        <ArrowRightLeft className="w-3.5 h-3.5 text-amber-600" /> {strVal(spec, 'owner', 'Closer / Gestor')}
      </span>
      <span className="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 font-mono text-[8px] text-amber-900">
        Teto -{numVal(spec, 'maxDiscountPct', 15)}%
      </span>
    </div>
  ),

  sales_handoff: ({ spec }) => (
    <div className="rounded-lg border border-indigo-200 bg-white p-2 space-y-1">
      <div className="text-[9.5px] font-bold text-indigo-900 text-center">{strVal(spec, 'fromTo', 'SDR → Closer')}</div>
      <div className="text-[8px] text-center font-mono text-emerald-700">
        {boolVal(spec, 'active', true) ? 'Exige resumo do lead' : 'Passagem livre'}
      </div>
    </div>
  ),

  support_ticket_open: ({ spec }) => (
    <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-sky-900">
        <MessageSquare className="w-3.5 h-3.5 text-sky-600" /> Prior.: {strVal(spec, 'priority', 'Normal')}
      </span>
      <span className="font-mono text-[8px] text-sky-700">SLA {numVal(spec, 'slaMinutes', 60)}m</span>
    </div>
  ),

  support_escalation: ({ spec }) => (
    <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-rose-900">
        <span className="inline-flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5 text-rose-600" /> {strVal(spec, 'owner', 'Nível 2')}</span>
        <span className="font-mono text-rose-700">{numVal(spec, 'slaMinutes', 15)}m</span>
      </div>
      <div className="text-[8px] text-rose-700 truncate">{strVal(spec, 'reason', 'Caso crítico / VIP')}</div>
    </div>
  ),

  loss_reason_tagged: ({ spec }) => (
    <div className="rounded-lg border border-slate-300 bg-slate-100 p-2 space-y-1">
      <div className="inline-flex items-center gap-1 text-[9px] font-bold text-slate-800 truncate">
        <Tag className="w-3 h-3 text-slate-500" /> {strVal(spec, 'reason', 'Preço / Orçamento')}
      </div>
      <div className="text-[8px] font-mono text-slate-500">Reciclar em D+{numVal(spec, 'recycleDays', 90)}</div>
    </div>
  ),

  // 10. Pós-Venda, Retenção, CS & Prova Social (9)
  cs_welcome_kickoff: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-emerald-900">
        <span className="inline-flex items-center gap-1"><UserCheck className="w-3.5 h-3.5 text-emerald-600" /> {strVal(spec, 'owner', 'Analista CS')}</span>
        <span className="font-mono text-[8px]">{numVal(spec, 'slaMinutes', 1440)}m</span>
      </div>
      <div className="text-[8px] text-emerald-800 truncate">✓ {strVal(spec, 'checklist', 'Acesso + kickoff')}</div>
    </div>
  ),

  cs_checkin: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-2 space-y-1.5">
      <div className="flex justify-between text-[9px] font-bold text-teal-900">
        <span>Marco {strVal(spec, 'milestone', 'D+30')}</span>
        <span className="text-teal-700 font-normal truncate ml-1">{strVal(spec, 'owner', 'CS')}</span>
      </div>
      <div className="grid grid-cols-4 gap-1 text-[7px] font-mono text-center">
        {['D+7', 'D+15', 'D+30', 'D+90'].map((m) => (
          <span key={m} className={`py-0.5 rounded ${strVal(spec, 'milestone', 'D+30') === m ? 'bg-teal-600 text-white font-bold' : 'bg-white text-slate-500'}`}>{m}</span>
        ))}
      </div>
    </div>
  ),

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
        <span>Meta: <b className="text-emerald-700">{numVal(spec, 'targetScore', 75)}</b></span>
        <span className="truncate ml-1">≤6: {strVal(spec, 'detractorAction', 'Ticket urgente')}</span>
      </div>
    </div>
  ),

  cs_review_request: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-2 space-y-1">
      <div className="flex items-center gap-0.5 text-amber-500">
        {[1, 2, 3, 4, 5].map((n) => <Star key={n} className="w-3.5 h-3.5 fill-amber-400" />)}
      </div>
      <div className="text-[8.5px] font-semibold text-emerald-900 truncate">{strVal(spec, 'platform', 'Google Maps')}</div>
    </div>
  ),

  cs_testimonial_ugc: ({ spec }) => (
    <div className="rounded-lg border border-pink-200 bg-pink-50/50 p-2 flex items-center gap-2">
      <div className="w-7 h-7 rounded-md bg-pink-600 text-white flex items-center justify-center shrink-0">
        <Video className="w-3.5 h-3.5" />
      </div>
      <div className="min-w-0">
        <div className="text-[9.5px] font-bold text-pink-950 truncate">{strVal(spec, 'format', 'Vídeo curto')}</div>
        <div className="text-[8px] text-pink-700 truncate">{strVal(spec, 'incentive', 'Prova social / Case')}</div>
      </div>
    </div>
  ),

  cs_churn_risk_alert: ({ spec }) => {
    const score = Math.min(100, Math.max(5, numVal(spec, 'healthThreshold', 40)));
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[9px] font-bold text-rose-900">
          <span className="inline-flex items-center gap-1"><HeartPulse className="w-3.5 h-3.5 text-rose-600" /> Saúde &lt; {score}</span>
          <span className="text-[8px] truncate">{strVal(spec, 'owner', 'CS')}</span>
        </div>
        <div className="h-1.5 rounded-full bg-rose-200 overflow-hidden"><div className="h-full bg-rose-600 rounded-full" style={{ width: `${score}%` }} /></div>
      </div>
    );
  },

  cs_completion_cert: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-gradient-to-r from-emerald-50 to-teal-50 p-2 flex items-center gap-2">
      <Award className="w-5 h-5 text-emerald-600 shrink-0" />
      <div className="min-w-0">
        <div className="text-[9.5px] font-bold text-emerald-950">{numVal(spec, 'triggerPct', 100)}% concluído</div>
        <div className="text-[8px] text-emerald-700">{boolVal(spec, 'active', true) ? 'Ofertar próximo nível' : 'Emitir certificado'}</div>
      </div>
    </div>
  ),

  cs_annual_renewal: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-2 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="text-[9.5px] font-bold text-teal-950 truncate">{strVal(spec, 'bonus', '2 meses off')}</div>
        <div className="text-[8px] text-teal-700">Renovação anual</div>
      </div>
      <span className="font-mono text-[8.5px] font-bold text-teal-800 shrink-0">D-{numVal(spec, 'advanceDays', 45)}</span>
    </div>
  ),

  cs_reactive_support: ({ spec }) => (
    <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-blue-900 truncate">
        <Headphones className="w-3.5 h-3.5 text-blue-600" /> {strVal(spec, 'channel', 'WhatsApp')}
      </span>
      <span className="font-mono text-[8px] text-blue-700">SLA {numVal(spec, 'slaMinutes', 60)}m</span>
    </div>
  ),

  // 11. IA, Agentes & Automação Avançada (13)
  ai_chat_agent: ({ spec }) => (
    <div className="rounded-lg border border-violet-200 bg-violet-50/70 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9.5px] font-bold text-violet-950">
        <span className="inline-flex items-center gap-1 truncate"><Bot className="w-3.5 h-3.5 text-violet-600" /> {strVal(spec, 'role', 'SDR Qualificação')}</span>
        <span className="flex gap-0.5"><span className="w-1 h-1 rounded-full bg-violet-500" /><span className="w-1 h-1 rounded-full bg-violet-400" /><span className="w-1 h-1 rounded-full bg-violet-300" /></span>
      </div>
      <div className="text-[8px] text-violet-700 truncate">{strVal(spec, 'message', 'Atendimento IA 24/7')}</div>
    </div>
  ),

  ai_voice_agent: ({ spec }) => (
    <div className="rounded-lg bg-violet-950 text-white p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[8.5px]">
        <span className="inline-flex items-center gap-1 font-bold"><Volume2 className="w-3 h-3 text-violet-300" /> {strVal(spec, 'goal', 'Confirmar call')}</span>
        <span className="font-mono text-violet-200">{numVal(spec, 'maxSec', 180)}s</span>
      </div>
      <div className="flex items-center gap-0.5 h-3">
        {[25, 65, 90, 45, 75, 100, 50, 80, 35, 60].map((h, i) => (
          <span key={i} className="flex-1 rounded-full bg-violet-400" style={{ height: `${h}%` }} />
        ))}
      </div>
    </div>
  ),

  ai_audio_transcript: ({ spec }) => (
    <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-2 space-y-1">
      <div className="flex items-center gap-1 text-[9px] font-bold text-indigo-900">
        <FileAudio className="w-3.5 h-3.5 text-indigo-600" /> {strVal(spec, 'source', 'Áudio WhatsApp')}
      </div>
      <div className="space-y-0.5">
        <div className="h-1 w-full rounded bg-indigo-300" />
        <div className="h-1 w-4/5 rounded bg-indigo-200" />
      </div>
    </div>
  ),

  ai_intent_sentiment: ({ spec }) => (
    <div className="rounded-lg border border-violet-200 bg-white p-2 space-y-1.5">
      <div className="flex gap-1 text-[7.5px] font-bold">
        <span className="flex-1 py-0.5 rounded bg-emerald-100 text-emerald-800 text-center">Quente</span>
        <span className="flex-1 py-0.5 rounded bg-amber-100 text-amber-800 text-center">Dúvida</span>
        <span className="flex-1 py-0.5 rounded bg-rose-100 text-rose-800 text-center">Objeção</span>
      </div>
      <div className="text-[8px] text-slate-500 truncate">{strVal(spec, 'buckets', 'Classificação automática')}</div>
    </div>
  ),

  ai_dynamic_copy: ({ spec }) => (
    <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-2 space-y-1">
      <div className="flex items-center gap-1 text-[9px] font-bold text-indigo-900">
        <Sparkles className="w-3.5 h-3.5 text-indigo-600" /> Tom: {strVal(spec, 'tone', 'Consultivo')}
      </div>
      <div className="font-mono text-[8px] text-indigo-700 truncate">{'{{nome}}'} · {'{{contexto}}'}</div>
    </div>
  ),

  ai_human_handoff: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-teal-50/50 p-2 space-y-1">
      <div className="flex items-center justify-center gap-1.5 text-[9px] font-bold text-teal-900">
        <Bot className="w-3.5 h-3.5 text-violet-600" /> → <UserCheck className="w-3.5 h-3.5 text-teal-600" />
        <span className="truncate">{strVal(spec, 'owner', 'Atendente')}</span>
      </div>
      <div className="text-[8px] text-center text-teal-700 truncate">Se: {strVal(spec, 'trigger', 'Pediu humano')}</div>
    </div>
  ),

  flow_loop_retry: ({ spec }) => (
    <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-sky-900">
        <Repeat className="w-3.5 h-3.5 text-sky-600" /> {numVal(spec, 'maxRetries', 3)}x loop
      </span>
      <span className="font-mono text-[8.5px] text-sky-700">a cada {numVal(spec, 'intervalHours', 24)}h</span>
    </div>
  ),

  business_hours_gate: ({ spec }) => {
    const tz = strVal(spec, 'timezone', 'America/Sao_Paulo').replace('America/', '');
    return (
      <div className="rounded-lg border border-amber-300 bg-amber-50/60 p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[9.5px] font-bold text-amber-950 gap-1">
          <span className="inline-flex items-center gap-1 min-w-0 truncate"><Clock3 className="w-3.5 h-3.5 text-amber-600 shrink-0" /> {strVal(spec, 'startHour', '09:00')}–{strVal(spec, 'endHour', '18:00')}</span>
          <span className="text-[7.5px] font-mono text-amber-800 shrink-0">{boolVal(spec, 'weekdaysOnly', true) ? 'Seg–Sex' : 'Todos dias'} · {tz}</span>
        </div>
        <div className="grid grid-cols-7 gap-0.5 text-[7px] font-mono text-center">
          {['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((d, i) => (
            <span key={i} className={`py-0.5 rounded ${!boolVal(spec, 'weekdaysOnly', true) || i < 5 ? 'bg-amber-500 text-white font-bold' : 'bg-amber-100 text-amber-700'}`}>{d}</span>
          ))}
        </div>
      </div>
    );
  },

  frequency_cap: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-amber-950">
        <span>Throttle real</span>
        <span className="font-mono">{numVal(spec, 'maxPerDay', 2)}/d · {numVal(spec, 'maxPerWeek', 5)}/s</span>
      </div>
      <div className="h-1.5 rounded-full bg-amber-100 overflow-hidden"><div className="h-full w-2/5 bg-amber-500 rounded-full" /></div>
    </div>
  ),

  update_lead_field: ({ spec }) => (
    <div className="rounded-lg bg-slate-900 text-sky-200 p-2 font-mono text-[8.5px] space-y-0.5">
      <div className="text-slate-400">SET lead.{strVal(spec, 'fieldName', 'campo')}</div>
      <div className="text-white font-bold truncate">= "{strVal(spec, 'fieldValue', 'valor')}"</div>
    </div>
  ),

  create_team_task: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2 flex items-center justify-between gap-2">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-900 truncate">
        <CheckSquare className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> {strVal(spec, 'owner', 'Equipe')}
      </span>
      <span className="px-1.5 py-0.5 rounded bg-white border border-emerald-200 text-[7.5px] font-mono text-emerald-800 shrink-0">
        {strVal(spec, 'channel', 'Cérebro').split(' ')[0]}
      </span>
    </div>
  ),

  subfunnel_call: ({ spec }) => (
    <div className="rounded-lg border-2 border-dashed border-indigo-300 bg-indigo-50/50 p-2 flex items-center justify-between gap-2">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-indigo-950 truncate">
        <Layers className="w-3.5 h-3.5 text-indigo-600 shrink-0" /> {strVal(spec, 'targetFunnel', 'Subfunil destino')}
      </span>
      <GitBranch className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
    </div>
  ),

  human_approval_gate: ({ spec }) => (
    <div className="rounded-lg border border-amber-300 bg-amber-50/80 p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[9px] font-bold text-amber-950">
        <span className="inline-flex items-center gap-1"><PauseCircle className="w-3.5 h-3.5 text-amber-600" /> {strVal(spec, 'owner', 'Aprovador')}</span>
        <span className="font-mono text-[8px] text-amber-800">{numVal(spec, 'slaMinutes', 60)}m</span>
      </div>
      <div className="grid grid-cols-2 gap-1 text-[7.5px] font-bold text-center">
        <span className="py-0.5 rounded bg-emerald-600 text-white">✓ Aprovar</span>
        <span className="py-0.5 rounded bg-white border border-rose-200 text-rose-700">✕ Recusar</span>
      </div>
    </div>
  ),

  // 12. Lançamento & Eventos Ao Vivo (6)
  launch_cpl: ({ spec }) => (
    <div className="rounded-lg bg-gradient-to-br from-violet-950 to-slate-900 text-white p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[8px] font-mono text-violet-200">
        <span className="inline-flex items-center gap-1"><Play className="w-2.5 h-2.5 fill-violet-300" /> {strVal(spec, 'episode', 'CPL 1')}</span>
        <span>{strVal(spec, 'releaseDate', 'Seg · 08h')}</span>
      </div>
      <div className="grid grid-cols-3 gap-1">
        {['CPL 1', 'CPL 2', 'CPL 3'].map((ep) => (
          <span key={ep} className={`py-0.5 rounded text-[7px] font-mono text-center ${strVal(spec, 'episode', 'CPL 1') === ep ? 'bg-violet-500 text-white font-bold' : 'bg-white/10 text-white/60'}`}>{ep}</span>
        ))}
      </div>
    </div>
  ),

  launch_warmup_live: ({ spec }) => (
    <div className="rounded-lg bg-gradient-to-br from-rose-950 to-slate-900 text-white p-2 space-y-1">
      <div className="flex items-center justify-between text-[8px]">
        <span className="px-1.5 py-0.5 rounded bg-rose-600 font-bold inline-flex items-center gap-1"><Radio className="w-2.5 h-2.5" /> AQUECIM.</span>
        <span className="font-mono text-rose-200">{strVal(spec, 'schedule', '20h')}</span>
      </div>
      <div className="text-[9.5px] font-semibold truncate">{strVal(spec, 'day', 'Dia 1 de 5')}</div>
    </div>
  ),

  launch_cart_open: ({ spec }) => (
    <div className="rounded-lg bg-emerald-950 text-white p-2 space-y-1 border border-emerald-700/60">
      <div className="flex items-center justify-between text-[8px] font-mono">
        <span className="inline-flex items-center gap-1 text-emerald-300 font-bold"><Rocket className="w-3 h-3" /> CARRINHO ABERTO</span>
        <span>{strVal(spec, 'openAt', 'Qui · 08h')}</span>
      </div>
      <div className="text-[9px] text-emerald-100 truncate">Bônus: {strVal(spec, 'bonus', 'Mentoria ao vivo')}</div>
    </div>
  ),

  launch_cart_close: ({ spec }) => (
    <div className="rounded-lg bg-red-950 text-white p-2 space-y-1 border border-red-700/60">
      <div className="flex items-center justify-between text-[8px] font-mono">
        <span className="inline-flex items-center gap-1 text-red-300 font-bold"><Timer className="w-3 h-3" /> ÚLTIMA CHAMADA</span>
        <span>{strVal(spec, 'closeAt', 'Dom · 23h59')}</span>
      </div>
      <div className="text-[8.5px] text-red-100">{numVal(spec, 'touches', 4)} avisos nas últimas 24h</div>
    </div>
  ),

  launch_cart_reopen: ({ spec }) => (
    <div className="rounded-lg bg-amber-950 text-white p-2 space-y-1 border border-amber-700/60">
      <div className="flex items-center justify-between text-[8px] font-mono">
        <span className="inline-flex items-center gap-1 text-amber-300 font-bold"><Flame className="w-3 h-3" /> REABERTURA</span>
        <span>{numVal(spec, 'durationHours', 24)}h</span>
      </div>
      <div className="text-[9px] text-amber-100 truncate">{strVal(spec, 'reason', 'Vagas liberadas boleto')}</div>
    </div>
  ),

  launch_debrief: ({ spec }) => (
    <div className="rounded-lg border border-slate-300 bg-slate-100 p-2 space-y-1">
      <div className="flex items-center gap-1 text-[9px] font-bold text-slate-800 truncate">
        <TrendingUp className="w-3.5 h-3.5 text-slate-600" /> {strVal(spec, 'surveyGoal', 'Pesquisa pós-lançamento')}
      </div>
      <div className="text-[8px] text-slate-500 flex items-center gap-1"><Check className="w-2.5 h-2.5 text-emerald-600" /> Lições e objeções salvas</div>
    </div>
  ),
};
