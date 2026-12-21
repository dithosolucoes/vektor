import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  Download,
  Fingerprint,
  Flame,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import {
  computeLeadUrgency,
  formatCurrencyBRL,
  formatRemainingClock,
} from '../shared/funnelMath';
import {
  LEAD_CLASSIFICATION_LABELS,
  LEAD_STAGE_LABELS,
  LEGAL_BASIS_LABELS,
  type Funnel,
  type LeadClassification,
  type LeadRecord,
  type LeadStageStatus,
  type LegalBasisType,
} from '../shared/types';

interface HotQueueViewProps {
  funnel: Funnel;
  onCreateLead: (payload: Partial<LeadRecord>) => Promise<void>;
  onUpdateLead: (leadId: string, patch: Partial<LeadRecord>) => Promise<void>;
  onAdvanceLead: (leadId: string, targetNodeId?: string) => Promise<void>;
  onSendMessage: (
    leadId: string,
    payload: { text: string; templateName?: string; channel?: 'whatsapp' | 'email' | 'sms' },
  ) => Promise<void>;
  onUpdateRoster?: (roster: string[]) => Promise<void>;
  onSyncRecords: () => Promise<void>;
  onOptOutLead?: (leadId: string, reason?: string) => Promise<void>;
  onAnonymizeLead?: (leadId: string) => Promise<void>;
  onExportLeadLgpd?: (leadId: string) => Promise<void>;
}

const HSM_TEMPLATES = [
  { id: 'reabertura_pix_7d', label: 'Reabertura Pix + Garantia 7d', preview: 'Oi! Liberamos sua condição especial no Pix para retomar sua inscrição hoje.' },
  { id: 'lembrete_oferta_vip', label: 'Lembrete Oferta VIP', preview: 'Olá! Sua vaga reservada está prestes a expirar. Quer que eu reenvie o link?' },
  { id: 'followup_duvida_suporte', label: 'Follow-up Dúvida / Suporte', preview: 'Oi! Conseguiu tirar todas as dúvidas sobre o acesso? Posso te ajudar por aqui.' },
];

type QueueFilter = 'all' | 'urgent' | 'vip' | 'quente' | 'morno';

function toLocalDateTimeInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function HotQueueView({
  funnel,
  onCreateLead,
  onUpdateLead,
  onAdvanceLead,
  onSendMessage,
  onUpdateRoster,
  onSyncRecords,
  onOptOutLead,
  onAnonymizeLead,
  onExportLeadLgpd,
}: HotQueueViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [filter, setFilter] = useState<QueueFilter>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [showNewForm, setShowNewForm] = useState(false);
  const [busyLeadId, setBusyLeadId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [drawerLeadId, setDrawerLeadId] = useState<string | null>(null);
  const [confirmAnonLeadId, setConfirmAnonLeadId] = useState<string | null>(null);
  const [lgpdBusy, setLgpdBusy] = useState(false);

  // Conversation composer & Round-Robin roster state
  const [composerText, setComposerText] = useState('');
  const [selectedHsm, setSelectedHsm] = useState(HSM_TEMPLATES[0].id);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [msgError, setMsgError] = useState<string | null>(null);
  const [rosterInput, setRosterInput] = useState(
    (funnel.ownerRoster ?? ['Ana · Recuperação', 'Bruno · Closer']).join(', '),
  );

  // New lead form state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [classification, setClassification] = useState<LeadClassification>('quente');
  const [owner, setOwner] = useState('Ana · Recuperação');
  const [currentNodeId, setCurrentNodeId] = useState(
    funnel.nodes.find((n) => n.type.includes('whatsapp') || n.type === 'checkout')?.id ??
      funnel.nodes[0]?.id ??
      '',
  );
  const [dealValue, setDealValue] = useState(297);
  const [lastMessage, setLastMessage] = useState('');
  const [nextStep, setNextStep] = useState('Enviar oferta e confirmar fechamento');
  const [followUpMinutes, setFollowUpMinutes] = useState(30);
  const [openWindow24h, setOpenWindow24h] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Live clock tick every 10s
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 10000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    setDrawerLeadId(null);
    setOwnerFilter('all');
    setCurrentNodeId(
      funnel.nodes.find((n) => n.type.includes('whatsapp') || n.type === 'checkout')?.id ??
        funnel.nodes[0]?.id ??
        '',
    );
  }, [funnel.id, funnel.nodes]);

  const nodeMap = useMemo(
    () => new Map(funnel.nodes.map((n) => [n.id, n])),
    [funnel.nodes],
  );

  const enrichedLeads = useMemo(() => {
    return (funnel.leads ?? [])
      .map((lead) => ({
        lead,
        urgency: computeLeadUrgency(lead, nowMs),
        node: nodeMap.get(lead.currentNodeId) ?? null,
      }))
      .sort((a, b) => b.urgency.urgencyScore - a.urgency.urgencyScore);
  }, [funnel.leads, nowMs, nodeMap]);

  const ownersList = useMemo(() => {
    const set = new Set<string>();
    for (const { lead } of enrichedLeads) {
      if (lead.owner.trim()) set.add(lead.owner.trim());
    }
    return Array.from(set);
  }, [enrichedLeads]);

  const stats = useMemo(() => {
    let overdueOrDue = 0;
    let windowExpiring = 0;
    let pipelineValue = 0;
    for (const { lead, urgency } of enrichedLeads) {
      if (ownerFilter !== 'all' && lead.owner !== ownerFilter) continue;
      if (urgency.followUpStatus === 'overdue' || urgency.followUpStatus === 'due_soon') {
        overdueOrDue += 1;
      }
      if (urgency.whatsappWindowStatus === 'expiring_soon') {
        windowExpiring += 1;
      }
      if (lead.stageStatus !== 'ganho' && lead.stageStatus !== 'perdido') {
        pipelineValue += lead.dealValue || 0;
      }
    }
    return {
      total:
        ownerFilter === 'all'
          ? enrichedLeads.length
          : enrichedLeads.filter((e) => e.lead.owner === ownerFilter).length,
      overdueOrDue,
      windowExpiring,
      pipelineValue,
    };
  }, [enrichedLeads, ownerFilter]);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedLeads.filter(({ lead, urgency }) => {
      if (ownerFilter !== 'all' && lead.owner !== ownerFilter) return false;
      if (filter === 'urgent') {
        const isUrgent =
          urgency.followUpStatus === 'overdue' ||
          urgency.followUpStatus === 'due_soon' ||
          urgency.whatsappWindowStatus === 'expiring_soon';
        if (!isUrgent) return false;
      } else if (filter !== 'all' && lead.classification !== filter) {
        return false;
      }
      if (!q) return true;
      return (
        lead.name.toLowerCase().includes(q) ||
        lead.phone.toLowerCase().includes(q) ||
        lead.owner.toLowerCase().includes(q) ||
        (lead.lastMessage ?? '').toLowerCase().includes(q) ||
        lead.nextStep.toLowerCase().includes(q)
      );
    });
  }, [enrichedLeads, filter, ownerFilter, search]);

  const activeDrawerEntry = useMemo(
    () => enrichedLeads.find((e) => e.lead.id === drawerLeadId) ?? null,
    [enrichedLeads, drawerLeadId],
  );

  const drawerTimeline = useMemo(() => {
    if (!activeDrawerEntry) return [];
    return (funnel.recentEvents ?? []).filter(
      (ev) => ev.leadId === activeDrawerEntry.lead.id || ev.nodeId === activeDrawerEntry.lead.currentNodeId,
    );
  }, [funnel.recentEvents, activeDrawerEntry]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await onCreateLead({
        name: name.trim(),
        phone: phone.trim() || '+55 11 99999-0000',
        email: email.trim(),
        classification,
        owner: owner.trim() || 'Atendimento',
        currentNodeId,
        dealValue: Number(dealValue) || 0,
        lastMessage: lastMessage.trim() || 'Entrou em contato',
        nextStep: nextStep.trim() || 'Realizar primeiro atendimento',
        nextFollowUpAt: new Date(Date.now() + followUpMinutes * 60 * 1000).toISOString(),
        whatsappWindowExpiresAt: openWindow24h
          ? new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
          : null,
        stageStatus: 'em_conversa',
        source: 'fila_quente_manual',
      });
      setName('');
      setPhone('');
      setEmail('');
      setLastMessage('');
      setShowNewForm(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdvance = async (leadId: string) => {
    setBusyLeadId(leadId);
    try {
      await onAdvanceLead(leadId);
    } finally {
      setBusyLeadId(null);
    }
  };

  const handleRenewWindow = async (lead: LeadRecord) => {
    setBusyLeadId(lead.id);
    try {
      await onUpdateLead(lead.id, {
        whatsappWindowExpiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        nextFollowUpAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
      });
    } finally {
      setBusyLeadId(null);
    }
  };

  const handleMarkWon = async (lead: LeadRecord) => {
    setBusyLeadId(lead.id);
    try {
      await onUpdateLead(lead.id, {
        stageStatus: 'ganho',
        nextFollowUpAt: null,
        nextStep: 'Compra confirmada — onboarding',
      });
    } finally {
      setBusyLeadId(null);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSyncRecords();
    } finally {
      setSyncing(false);
    }
  };

  const handleSendDrawerMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDrawerEntry) return;
    setMsgError(null);
    const isWindowExpired = activeDrawerEntry.urgency.whatsappWindowStatus === 'expired';
    const tpl = HSM_TEMPLATES.find((t) => t.id === selectedHsm);
    const textToSend = isWindowExpired ? tpl?.preview ?? composerText : composerText;
    if (!textToSend.trim()) return;

    setSendingMsg(true);
    try {
      await onSendMessage(activeDrawerEntry.lead.id, {
        text: textToSend.trim(),
        templateName: isWindowExpired ? selectedHsm : undefined,
        channel: 'whatsapp',
      });
      setComposerText('');
    } catch (err: unknown) {
      setMsgError(err instanceof Error ? err.message : 'Erro ao enviar mensagem.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSaveRoster = async () => {
    if (!onUpdateRoster) return;
    const list = rosterInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (list.length > 0) {
      await onUpdateRoster(list);
    }
  };

  return (
    <div className="h-full flex min-h-0 bg-slate-50 relative">
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-6xl mx-auto space-y-5">
          {/* Header + Action Strip */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                Fila Quente & Leads Individuais
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Prioridade operacional em tempo real por vencimento de follow-up, janela 24h do WhatsApp e classificação.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={syncing}
                onClick={handleSync}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>Recalcular Funil (Censo Real)</span>
              </button>
              <button
                type="button"
                onClick={() => setShowNewForm((v) => !v)}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Novo Lead</span>
              </button>
            </div>
          </div>

          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <span className="text-[11px] font-medium text-slate-500 block">Leads Rastreados</span>
              <span className="text-lg font-mono font-bold text-slate-900 tabular-nums mt-0.5 block">
                {stats.total}
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <span className="text-[11px] font-medium text-slate-500 block">Follow-up Vencendo / Atrasado</span>
              <span
                className={`text-lg font-mono font-bold tabular-nums mt-0.5 block ${
                  stats.overdueOrDue > 0 ? 'text-rose-600' : 'text-slate-900'
                }`}
              >
                {stats.overdueOrDue}
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <span className="text-[11px] font-medium text-slate-500 block">Janela 24h WhatsApp Expirando</span>
              <span
                className={`text-lg font-mono font-bold tabular-nums mt-0.5 block ${
                  stats.windowExpiring > 0 ? 'text-amber-600' : 'text-slate-900'
                }`}
              >
                {stats.windowExpiring}
              </span>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-3.5">
              <span className="text-[11px] font-medium text-slate-500 block">Valor Aberto na Fila</span>
              <span className="text-lg font-mono font-bold text-emerald-600 tabular-nums mt-0.5 block">
                {formatCurrencyBRL(stats.pipelineValue)}
              </span>
            </div>
          </div>

          {/* Round-Robin Distribution Bar */}
          {onUpdateRoster && (
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-slate-700 font-medium shrink-0">
                <Users className="w-3.5 h-3.5 text-blue-600" />
                <span>Roleta Round-Robin (novos leads):</span>
              </div>
              <div className="flex items-center gap-2 flex-1 min-w-[240px]">
                <input
                  type="text"
                  value={rosterInput}
                  onChange={(e) => setRosterInput(e.target.value)}
                  placeholder="Ana · Recuperação, Bruno · Closer"
                  className="flex-1 px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
                />
                <button
                  type="button"
                  onClick={handleSaveRoster}
                  className="px-3 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer whitespace-nowrap"
                >
                  Salvar Roleta
                </button>
              </div>
            </div>
          )}

          {/* Inline New Lead Form */}
          {showNewForm && (
            <form
              onSubmit={handleCreateSubmit}
              className="bg-white border border-blue-200 rounded-xl p-4 space-y-3 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900">Registrar Lead na Fila do Funil</span>
                <button
                  type="button"
                  onClick={() => setShowNewForm(false)}
                  className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  Fechar
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nome completo do lead"
                  className="px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="WhatsApp (ex: +55 11 99812-3310)"
                  className="px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-500"
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="E-mail (opcional)"
                  className="px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Etapa Atual no Canvas</label>
                  <select
                    value={currentNodeId}
                    onChange={(e) => setCurrentNodeId(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {funnel.nodes.map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Classificação</label>
                  <select
                    value={classification}
                    onChange={(e) => setClassification(e.target.value as LeadClassification)}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="vip">VIP</option>
                    <option value="quente">Quente</option>
                    <option value="morno">Morno</option>
                    <option value="frio">Frio</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Dono / Responsável</label>
                  <input
                    type="text"
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Valor Potencial (R$)</label>
                  <input
                    type="number"
                    min={0}
                    value={dealValue}
                    onChange={(e) => setDealValue(Number(e.target.value) || 0)}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <input
                  type="text"
                  value={lastMessage}
                  onChange={(e) => setLastMessage(e.target.value)}
                  placeholder="Última mensagem recebida/enviada"
                  className="px-3 py-2 border border-slate-200 rounded-lg"
                />
                <input
                  type="text"
                  value={nextStep}
                  onChange={(e) => setNextStep(e.target.value)}
                  placeholder="Próximo passo combinado"
                  className="px-3 py-2 border border-slate-200 rounded-lg"
                />
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-1.5 flex-1">
                    <span className="text-[11px] text-slate-500 whitespace-nowrap">SLA (min)</span>
                    <input
                      type="number"
                      min={1}
                      value={followUpMinutes}
                      onChange={(e) => setFollowUpMinutes(Number(e.target.value) || 15)}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={openWindow24h}
                      onChange={(e) => setOpenWindow24h(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span className="text-[11px] text-slate-700">Janela 24h ativa</span>
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  {submitting ? 'Salvando...' : 'Adicionar à Fila'}
                </button>
              </div>
            </form>
          )}

          {/* Filter, Owner Filter & Search Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center p-1 bg-white border border-slate-200 rounded-lg">
                {(
                  [
                    { id: 'all', label: 'Todos' },
                    { id: 'urgent', label: 'Vencendo Agora' },
                    { id: 'vip', label: 'VIP' },
                    { id: 'quente', label: 'Quente' },
                    { id: 'morno', label: 'Morno' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      filter === tab.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <select
                value={ownerFilter}
                onChange={(e) => setOwnerFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                <option value="all">Todos os Donos</option>
                {ownersList.map((ow) => (
                  <option key={ow} value={ow}>
                    Dono: {ow}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar lead, telefone, dono..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* Lead Queue List */}
          {filteredLeads.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <Flame className="w-7 h-7 text-slate-400 mx-auto mb-2" />
              <h3 className="text-sm font-semibold text-slate-900">Nenhum lead nesta seleção</h3>
              <p className="text-xs text-slate-500 mt-1">
                Cadastre um lead acima ou conecte webhooks reais (WhatsApp, Hotmart, Kiwify) na aba API & MCP.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredLeads.map(({ lead, urgency, node }) => {
                const isBusy = busyLeadId === lead.id;
                const isClosed = lead.stageStatus === 'ganho' || lead.stageStatus === 'perdido';
                const isDrawerOpen = drawerLeadId === lead.id;

                return (
                  <div
                    key={lead.id}
                    onClick={() => setDrawerLeadId(lead.id)}
                    className={`bg-white border rounded-xl p-4 transition-colors cursor-pointer ${
                      isDrawerOpen
                        ? 'border-blue-600 ring-2 ring-blue-500/15'
                        : urgency.followUpStatus === 'overdue'
                          ? 'border-rose-300 bg-rose-50/15'
                          : urgency.whatsappWindowStatus === 'expiring_soon' || urgency.followUpStatus === 'due_soon'
                            ? 'border-amber-300'
                            : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-2 flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">{lead.name}</span>

                          <span
                            className={`px-2 py-0.5 text-[11px] font-semibold rounded border ${
                              lead.classification === 'vip'
                                ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                : lead.classification === 'quente'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : lead.classification === 'morno'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {LEAD_CLASSIFICATION_LABELS[lead.classification]}
                          </span>

                          <span className="text-xs text-slate-500 font-mono">{lead.phone}</span>

                          <span className="text-xs text-slate-400">·</span>

                          <span className="text-xs font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                            {node ? node.label : lead.currentNodeId}
                          </span>

                          <span className="text-xs text-slate-500">
                            ({LEAD_STAGE_LABELS[lead.stageStatus]})
                          </span>
                        </div>

                        {lead.lastMessage && (
                          <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200/70 rounded-lg px-3 py-2 flex items-start gap-2">
                            <MessageCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span className="leading-relaxed">&ldquo;{lead.lastMessage}&rdquo;</span>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <User className="w-3.5 h-3.5 text-slate-400" />
                            Dono: <strong className="text-slate-700 font-medium">{lead.owner}</strong>
                          </span>
                          <span>
                            Próximo passo: <strong className="text-slate-800 font-medium">{lead.nextStep}</strong>
                          </span>
                        </div>
                      </div>

                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-3 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100"
                      >
                        <div className="flex flex-wrap items-center gap-2.5 font-mono text-xs tabular-nums">
                          {lead.dealValue > 0 && (
                            <span className="font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-1 rounded-md">
                              {formatCurrencyBRL(lead.dealValue)}
                            </span>
                          )}

                          {urgency.followUpStatus !== 'none' && (
                            <span
                              className={`px-2 py-1 rounded-md border inline-flex items-center gap-1 font-semibold ${
                                urgency.followUpStatus === 'overdue'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : urgency.followUpStatus === 'due_soon'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-slate-50 text-slate-700 border-slate-200'
                              }`}
                            >
                              <Clock className="w-3 h-3" />
                              <span>Follow-up: {formatRemainingClock(urgency.followUpRemainingMs)}</span>
                            </span>
                          )}

                          {urgency.whatsappWindowStatus !== 'none' && (
                            <span
                              className={`px-2 py-1 rounded-md border inline-flex items-center gap-1 font-semibold ${
                                urgency.whatsappWindowStatus === 'expired'
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : urgency.whatsappWindowStatus === 'expiring_soon'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              <Phone className="w-3 h-3" />
                              <span>
                                24h WA:{' '}
                                {urgency.whatsappWindowStatus === 'expired'
                                  ? 'Expirada'
                                  : formatRemainingClock(urgency.whatsappWindowRemainingMs)}
                              </span>
                            </span>
                          )}
                        </div>

                        {!isClosed && (
                          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleRenewWindow(lead)}
                              className="flex-1 sm:flex-initial min-h-[40px] sm:min-h-0 px-3 py-2 sm:px-2.5 sm:py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              Renovar 24h
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleMarkWon(lead)}
                              className="flex-1 sm:flex-initial min-h-[40px] sm:min-h-0 px-3 py-2 sm:px-2.5 sm:py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                              Ganho
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAdvance(lead.id)}
                              className="w-full sm:w-auto min-h-[42px] sm:min-h-0 px-3.5 py-2 sm:px-3 sm:py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <span>Avançar Etapa</span>
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Lead Detail & Conversation Timeline Drawer */}
      {activeDrawerEntry && (
        <aside className="fixed inset-0 sm:static sm:w-96 shrink-0 bg-white sm:border-l border-slate-200 flex flex-col min-h-0 z-30 sm:z-20">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900 truncate">
                {activeDrawerEntry.lead.name}
              </h3>
              <p className="text-[11px] font-mono text-slate-500 truncate">
                {activeDrawerEntry.lead.phone} · {activeDrawerEntry.lead.email || 'sem e-mail'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDrawerLeadId(null)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Etapa no Funil</label>
                <select
                  value={activeDrawerEntry.lead.currentNodeId}
                  onChange={(e) =>
                    onUpdateLead(activeDrawerEntry.lead.id, { currentNodeId: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  {funnel.nodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      {n.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Status</label>
                <select
                  value={activeDrawerEntry.lead.stageStatus}
                  onChange={(e) =>
                    onUpdateLead(activeDrawerEntry.lead.id, {
                      stageStatus: e.target.value as LeadStageStatus,
                    })
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  {Object.entries(LEAD_STAGE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Dono Responsável</label>
                <input
                  type="text"
                  defaultValue={activeDrawerEntry.lead.owner}
                  key={`ow-${activeDrawerEntry.lead.id}`}
                  onBlur={(e) => {
                    if (e.target.value !== activeDrawerEntry.lead.owner) {
                      onUpdateLead(activeDrawerEntry.lead.id, { owner: e.target.value });
                    }
                  }}
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Classificação</label>
                <select
                  value={activeDrawerEntry.lead.classification}
                  onChange={(e) =>
                    onUpdateLead(activeDrawerEntry.lead.id, {
                      classification: e.target.value as LeadClassification,
                    })
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="vip">VIP</option>
                  <option value="quente">Quente</option>
                  <option value="morno">Morno</option>
                  <option value="frio">Frio</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Reagendar Prazo de Follow-up
              </label>
              <input
                type="datetime-local"
                value={toLocalDateTimeInput(activeDrawerEntry.lead.nextFollowUpAt)}
                onChange={(e) => {
                  const val = e.target.value;
                  onUpdateLead(activeDrawerEntry.lead.id, {
                    nextFollowUpAt: val ? new Date(val).toISOString() : null,
                  });
                }}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Próximo Passo</label>
              <input
                type="text"
                defaultValue={activeDrawerEntry.lead.nextStep}
                key={`ns-${activeDrawerEntry.lead.id}`}
                onBlur={(e) => {
                  if (e.target.value !== activeDrawerEntry.lead.nextStep) {
                    onUpdateLead(activeDrawerEntry.lead.id, { nextStep: e.target.value });
                  }
                }}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
              />
            </div>

            {/* Full WhatsApp Conversation Thread & Active Outbound Dispatch */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                  Conversa WhatsApp ({(activeDrawerEntry.lead.messages ?? []).length})
                </span>
                <span
                  className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded ${
                    activeDrawerEntry.urgency.whatsappWindowStatus === 'expired'
                      ? 'bg-rose-50 text-rose-700 border border-rose-200'
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  }`}
                >
                  {activeDrawerEntry.urgency.whatsappWindowStatus === 'expired'
                    ? '24h Expirada (HSM)'
                    : 'Janela 24h Ativa'}
                </span>
              </div>

              <div className="rounded-xl bg-[#EFEAE2] border border-stone-200 p-2.5 space-y-2 max-h-56 overflow-y-auto">
                {(activeDrawerEntry.lead.messages && activeDrawerEntry.lead.messages.length > 0
                  ? activeDrawerEntry.lead.messages
                  : activeDrawerEntry.lead.lastMessage
                    ? [
                        {
                          id: 'legacy-last',
                          direction: 'inbound' as const,
                          text: activeDrawerEntry.lead.lastMessage,
                          sender: activeDrawerEntry.lead.name,
                          channel: 'whatsapp' as const,
                          createdAt: activeDrawerEntry.lead.updatedAt,
                        },
                      ]
                    : []
                ).map((m) =>
                  m.direction === 'system' ? (
                    <div
                      key={m.id}
                      className="text-center text-[10px] font-mono text-slate-600 bg-white/80 rounded-md py-1 px-2"
                    >
                      {m.text}
                    </div>
                  ) : (
                    <div
                      key={m.id}
                      className={`flex flex-col ${
                        m.direction === 'outbound' ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`max-w-[88%] rounded-xl px-2.5 py-1.5 text-[11.5px] leading-snug shadow-2xs ${
                          m.direction === 'outbound'
                            ? 'bg-[#D9FDD3] text-slate-900 rounded-tr-xs'
                            : 'bg-white text-slate-900 rounded-tl-xs'
                        }`}
                      >
                        <div className="text-[9.5px] font-semibold text-slate-500 mb-0.5">
                          {m.sender}
                        </div>
                        <div className="whitespace-pre-wrap break-words">{m.text}</div>
                        <div className="text-[9px] font-mono text-slate-400 text-right mt-0.5">
                          {new Date(m.createdAt).toLocaleTimeString('pt-BR', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      </div>
                    </div>
                  ),
                )}
                {(!activeDrawerEntry.lead.messages || activeDrawerEntry.lead.messages.length === 0) &&
                  !activeDrawerEntry.lead.lastMessage && (
                    <p className="text-[11px] text-slate-500 text-center py-3">
                      Sem mensagens trocadas ainda. Envie a primeira mensagem abaixo.
                    </p>
                  )}
              </div>

              {msgError && (
                <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-700">
                  {msgError}
                </div>
              )}

              <form onSubmit={handleSendDrawerMessage} className="space-y-2">
                {activeDrawerEntry.urgency.whatsappWindowStatus === 'expired' ? (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>Janela 24h expirada — texto livre bloqueado pela Meta</span>
                    </div>
                    <select
                      value={selectedHsm}
                      onChange={(e) => setSelectedHsm(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-amber-300 rounded-lg"
                    >
                      {HSM_TEMPLATES.map((t) => (
                        <option key={t.id} value={t.id}>
                          HSM: {t.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-[10.5px] text-amber-900/80 leading-snug">
                      {HSM_TEMPLATES.find((t) => t.id === selectedHsm)?.preview}
                    </p>
                    <button
                      type="submit"
                      disabled={sendingMsg}
                      className="w-full py-1.5 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {sendingMsg ? 'Disparando...' : 'Enviar Template HSM de Reabertura'}
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={composerText}
                      onChange={(e) => setComposerText(e.target.value)}
                      placeholder="Responder no WhatsApp dentro da janela 24h..."
                      className="flex-1 px-2.5 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-emerald-600"
                    />
                    <button
                      type="submit"
                      disabled={sendingMsg || !composerText.trim()}
                      className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Enviar
                    </button>
                  </div>
                )}
              </form>
            </div>

            {/* Event & Interaction Timeline */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                <Activity className="w-3.5 h-3.5 text-blue-600" />
                <span>Histórico na Etapa & Lead</span>
              </div>
              {drawerTimeline.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Nenhum evento granular registrado ainda para este lead/etapa.
                </p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {drawerTimeline.slice(0, 8).map((ev) => (
                    <div
                      key={ev.id}
                      className="p-2 rounded-lg bg-slate-50 border border-slate-200/70 flex items-center justify-between text-[11px]"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-800">{ev.eventType}</span>
                        <span className="text-slate-400 ml-1.5 font-mono">· {ev.source}</span>
                      </div>
                      <span className="font-mono text-slate-600 shrink-0">
                        {new Date(ev.createdAt).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Identity & Unified Touchpoints Timeline */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                  <Fingerprint className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Identidade & Pontos de Contato</span>
                </span>
                <span className="text-[10px] font-mono text-slate-400">
                  {(activeDrawerEntry.lead.identityAliases ?? []).length} alias(es)
                </span>
              </div>
              {activeDrawerEntry.lead.cookieId && (
                <div className="text-[10.5px] font-mono text-slate-500 truncate">
                  Cookie: {activeDrawerEntry.lead.cookieId}
                </div>
              )}
              {(activeDrawerEntry.lead.touchpoints ?? []).length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Origem: {activeDrawerEntry.lead.source || 'direto'}
                </p>
              ) : (
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {(activeDrawerEntry.lead.touchpoints ?? []).map((tp, i) => (
                    <div
                      key={`${tp.id}-${i}`}
                      className="px-2 py-1.5 rounded-md bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-2 text-[10.5px]"
                    >
                      <span className="truncate text-slate-700 font-medium">
                        {tp.label}
                        {tp.source ? ` · ${tp.source}` : ''}
                      </span>
                      <span className="font-mono text-slate-400 shrink-0">
                        {new Date(tp.createdAt).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* LGPD Privacy & Consent Controls */}
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Privacidade & LGPD</span>
                </span>
                {activeDrawerEntry.lead.anonymized ? (
                  <span className="text-[10px] font-medium text-slate-500">Anonimizado</span>
                ) : activeDrawerEntry.lead.optedOut ? (
                  <span className="text-[10px] font-medium text-rose-700">Opt-out ativo</span>
                ) : null}
              </div>

              <div>
                <label className="block text-[10.5px] font-medium text-slate-500 mb-1">Base Legal</label>
                <select
                  value={activeDrawerEntry.lead.legalBasis ?? 'consentimento'}
                  disabled={activeDrawerEntry.lead.anonymized}
                  onChange={(e) =>
                    onUpdateLead(activeDrawerEntry.lead.id, {
                      legalBasis: e.target.value as LegalBasisType,
                    })
                  }
                  className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-[11px]"
                >
                  {Object.entries(LEGAL_BASIS_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {onOptOutLead && !activeDrawerEntry.lead.optedOut && !activeDrawerEntry.lead.anonymized && (
                  <button
                    type="button"
                    disabled={lgpdBusy}
                    onClick={async () => {
                      setLgpdBusy(true);
                      try {
                        await onOptOutLead(activeDrawerEntry.lead.id, 'Opt-out solicitado no atendimento');
                      } finally {
                        setLgpdBusy(false);
                      }
                    }}
                    className="px-2.5 py-1.5 text-[11px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <Ban className="w-3 h-3" />
                    Pedir SAIR (Global)
                  </button>
                )}

                {onExportLeadLgpd && (
                  <button
                    type="button"
                    disabled={lgpdBusy}
                    onClick={async () => {
                      setLgpdBusy(true);
                      try {
                        await onExportLeadLgpd(activeDrawerEntry.lead.id);
                      } finally {
                        setLgpdBusy(false);
                      }
                    }}
                    className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    Exportar Dados
                  </button>
                )}

                {onAnonymizeLead && !activeDrawerEntry.lead.anonymized && (
                  confirmAnonLeadId === activeDrawerEntry.lead.id ? (
                    <div className="w-full p-2 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-between gap-2 text-[10.5px]">
                      <span className="text-rose-800 font-medium">
                        Confirmar anonimização irreversível?
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmAnonLeadId(null)}
                          className="px-2 py-1 text-slate-600 bg-white border border-slate-200 rounded cursor-pointer"
                        >
                          Não
                        </button>
                        <button
                          type="button"
                          disabled={lgpdBusy}
                          onClick={async () => {
                            setLgpdBusy(true);
                            try {
                              await onAnonymizeLead(activeDrawerEntry.lead.id);
                              setConfirmAnonLeadId(null);
                            } finally {
                              setLgpdBusy(false);
                            }
                          }}
                          className="px-2 py-1 text-white bg-rose-600 hover:bg-rose-700 rounded font-semibold cursor-pointer"
                        >
                          Anonimizar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={lgpdBusy}
                      onClick={() => setConfirmAnonLeadId(activeDrawerEntry.lead.id)}
                      className="px-2.5 py-1.5 text-[11px] font-medium text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg cursor-pointer"
                    >
                      Anonimizar Lead (LGPD)
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
