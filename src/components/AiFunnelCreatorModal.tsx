import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Brain,
  Check,
  CheckCircle2,
  Compass,
  Layers,
  Loader2,
  MessageSquare,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import {
  aiStudioBuildApi,
  aiStudioRefineApi,
  aiStudioStrategyApi,
} from '../lib/api';
import type {
  AiStudioAnswer,
  AiStudioBuildResponse,
  AiStudioChatMessage,
  AiStudioCritiqueReport,
  AiStudioFocusMode,
  AiStudioFunnelPayload,
  AiStudioQuestion,
  FunnelStrategyBlueprint,
} from '../shared/aiStudioTypes';
import { getNodeDefaultDimensions } from '../shared/funnelMath';
import {
  NODE_CATALOG,
  type BrandRecord,
  type CompanyRecord,
  type FunnelEdge,
  type FunnelNode,
  type FunnelZone,
} from '../shared/types';

interface AiFunnelCreatorModalProps {
  isOpen: boolean;
  onClose: () => void;
  companies?: CompanyRecord[];
  brands?: BrandRecord[];
  defaultBrandId?: string;
  onImportJson: (payload: unknown) => Promise<void>;
}

type StudioStage = 'brief' | 'questions' | 'strategy' | 'preview';
type PreviewTab = 'map' | 'critique' | 'strategy';

const COMMERCIAL_STARTERS: Array<{ label: string; name: string; brief: string }> = [
  {
    label: 'Perpétuo + WhatsApp',
    name: 'Perpétuo · VSL + Recuperação WhatsApp',
    brief:
      'Funil perpétuo com Meta Ads e Google Search levando para VSL de produto R$ 197. Checkout Pix/Cartão com order bump de R$ 47, upsell após compra, e recuperação no WhatsApp para Pix expirado e abandono em 15min, 4h e 24h.',
  },
  {
    label: 'High-Ticket com Closer',
    name: 'High-Ticket · Aplicação + Closer',
    brief:
      'Mentoria de R$ 6.000 para empresários. Entrada por Meta Ads e Instagram para página de aplicação qualificando faturamento e urgência, agendamento com SDR, reunião de closer, proposta e resgate de no-show e proposta parada.',
  },
  {
    label: 'Lançamento Pago',
    name: 'Lançamento Pago · Grupo VIP',
    brief:
      'Lançamento pago captando via Meta Ads e YouTube para grupo VIP no WhatsApp, aquecimento e lembretes da aula ao vivo, abertura de carrinho com Pix/Cartão, resgate de quem não respondeu e downsell no fechamento.',
  },
  {
    label: 'E-commerce + Resgate Pix',
    name: 'E-commerce · Compra + Resgate Pix',
    brief:
      'E-commerce com Meta Ads e Google Shopping para página de produto e checkout Pix/Cartão. Recuperação de carrinho por e-mail e WhatsApp, alerta de Pix perto de expirar, acompanhamento de entrega e oferta de recompra em 30 dias.',
  },
  {
    label: 'Quero ajuda pra estruturar',
    name: '',
    brief: 'Quero criar um funil de vendas pelo WhatsApp para vender meu serviço, mas quero ajuda para pensar a estratégia inteira.',
  },
];

const INFRA_STARTERS: Array<{ label: string; name: string; brief: string }> = [
  {
    label: 'Contingência Meta API (4 BMs)',
    name: 'Infra Meta · Pool 4 BMs + Failover',
    brief:
      'Arquitetura resiliente de disparo WhatsApp API com 1 BM Matriz Cofre, 3 BMs operacionais/reserva, 6 WABAs, 6 chips com semáforo de qualidade Verde/Amarelo/Vermelho, templates HSM versionados A/B, failover automático sem duplicar fila, triagem de erros 131026/131048/130429 e quarentena.',
  },
  {
    label: 'Esteira de Aquecimento',
    name: 'Infra · Aquecimento & Rampa de Tier',
    brief:
      'Esteira de aquecimento e rampa de tier para 4 números novos WhatsApp API (250 → 1K → 10K → 100K/dia), com controle de frequência, janela de horário comercial, opt-out global, monitoramento de spam e contestação Meta.',
  },
];

const COMMERCIAL_REFINE_CHIPS = [
  'Reforçar recuperação de Pix expirado',
  'Adicionar quebra de objeção de preço',
  'Trocar fechamento para call com Closer',
  'Melhorar a copy das mensagens no WhatsApp',
  'Simplificar o mapa sem perder conversão',
  'Adicionar order bump e upsell',
];

const INFRA_REFINE_CHIPS = [
  'Adicionar rota de failover entre chips',
  'Incluir triagem de erros 131026 e 131048',
  'Adicionar trava de opt-out global e LGPD',
  'Detalhar regras de qualidade nos monitores',
];

const ZONE_FILL: Record<FunnelZone['color'], { bg: string; stroke: string; text: string }> = {
  slate: { bg: 'rgba(148,163,184,0.10)', stroke: 'rgba(100,116,139,0.34)', text: '#475569' },
  blue: { bg: 'rgba(59,130,246,0.08)', stroke: 'rgba(59,130,246,0.34)', text: '#1d4ed8' },
  emerald: { bg: 'rgba(16,185,129,0.08)', stroke: 'rgba(16,185,129,0.34)', text: '#047857' },
  amber: { bg: 'rgba(245,158,11,0.08)', stroke: 'rgba(245,158,11,0.36)', text: '#b45309' },
  indigo: { bg: 'rgba(99,102,241,0.08)', stroke: 'rgba(99,102,241,0.34)', text: '#4338ca' },
};

const EDGE_COLOR: Record<string, string> = {
  positive: '#059669',
  negative: '#dc2626',
  recovery: '#d97706',
  default: '#2563eb',
};

function getNodeShortType(type: FunnelNode['type']): string {
  const spec = NODE_CATALOG.find((item) => item.type === type);
  return spec?.label ?? type.replace(/_/g, ' ');
}

function getScoreTone(score: number): {
  text: string;
  bg: string;
  border: string;
  bar: string;
} {
  if (score >= 85) {
    return {
      text: 'text-emerald-700',
      bg: 'bg-emerald-50',
      border: 'border-emerald-200',
      bar: 'bg-emerald-600',
    };
  }
  if (score >= 70) {
    return {
      text: 'text-amber-700',
      bg: 'bg-amber-50',
      border: 'border-amber-200',
      bar: 'bg-amber-500',
    };
  }
  return {
    text: 'text-rose-700',
    bg: 'bg-rose-50',
    border: 'border-rose-200',
    bar: 'bg-rose-600',
  };
}

function FunnelMiniMapPreview({
  nodes,
  edges,
  zones = [],
}: {
  nodes: FunnelNode[];
  edges: FunnelEdge[];
  zones?: FunnelZone[];
}) {
  const layout = useMemo(() => {
    const viewWidth = 860;
    const viewHeight = 360;
    const pad = 28;

    if (nodes.length === 0) {
      return { viewWidth, viewHeight, scale: 1, offsetX: 0, offsetY: 0, boxes: new Map(), empty: true };
    }

    const boxes = new Map<string, { x: number; y: number; w: number; h: number }>();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const n of nodes) {
      const dim = getNodeDefaultDimensions(n);
      const w = Math.max(dim.width, 190);
      const h = Math.max(dim.height, 92);
      boxes.set(n.id, { x: n.x, y: n.y, w, h });
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + w);
      maxY = Math.max(maxY, n.y + h);
    }

    for (const z of zones) {
      minX = Math.min(minX, z.x);
      minY = Math.min(minY, z.y);
      maxX = Math.max(maxX, z.x + z.width);
      maxY = Math.max(maxY, z.y + z.height);
    }

    const contentW = Math.max(maxX - minX, 1);
    const contentH = Math.max(maxY - minY, 1);
    const scale = Math.min((viewWidth - pad * 2) / contentW, (viewHeight - pad * 2) / contentH, 1);
    const offsetX = (viewWidth - contentW * scale) / 2 - minX * scale;
    const offsetY = (viewHeight - contentH * scale) / 2 - minY * scale;

    return { viewWidth, viewHeight, scale, offsetX, offsetY, boxes, empty: false };
  }, [nodes, zones]);

  if (layout.empty) {
    return (
      <div className="h-[260px] rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-xs text-slate-500">
        Nenhum card gerado ainda.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 funnel-dot-grid overflow-hidden">
      <svg
        viewBox={`0 0 ${layout.viewWidth} ${layout.viewHeight}`}
        className="w-full h-[300px] sm:h-[340px] block"
        role="img"
        aria-label="Pré-visualização do funil gerado pela IA"
      >
        <defs>
          {Object.entries(EDGE_COLOR).map(([key, color]) => (
            <marker
              key={key}
              id={`studio-arrow-${key}`}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 9 5 L 0 9 L 2.2 5 z" fill={color} />
            </marker>
          ))}
        </defs>

        {zones.map((z) => {
          const style = ZONE_FILL[z.color] ?? ZONE_FILL.slate;
          const x = z.x * layout.scale + layout.offsetX;
          const y = z.y * layout.scale + layout.offsetY;
          const w = z.width * layout.scale;
          const h = z.height * layout.scale;
          return (
            <g key={z.id}>
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx={8}
                fill={style.bg}
                stroke={style.stroke}
                strokeDasharray="4 3"
                strokeWidth={1}
              />
              <text
                x={x + 8}
                y={y + 13}
                fontSize={Math.max(8, Math.min(11, 13 * layout.scale))}
                fontWeight={700}
                fill={style.text}
              >
                {z.label.slice(0, 26)}
              </text>
            </g>
          );
        })}

        {edges.map((e) => {
          const s = layout.boxes.get(e.source);
          const t = layout.boxes.get(e.target);
          if (!s || !t) return null;
          const x1 = (s.x + s.w) * layout.scale + layout.offsetX;
          const y1 = (s.y + s.h / 2) * layout.scale + layout.offsetY;
          const x2 = t.x * layout.scale + layout.offsetX;
          const y2 = (t.y + t.h / 2) * layout.scale + layout.offsetY;
          const kind = e.edgeKind && EDGE_COLOR[e.edgeKind] ? e.edgeKind : 'default';
          const color = EDGE_COLOR[kind];
          const isBack = x2 < x1 - 12;
          const c = Math.max(24, Math.abs(x2 - x1) * 0.45);
          const d = isBack
            ? `M ${x1} ${y1} C ${x1 + 24} ${y1 + 48}, ${x2 - 24} ${y2 + 48}, ${x2} ${y2}`
            : `M ${x1} ${y1} C ${x1 + c} ${y1}, ${x2 - c} ${y2}, ${x2} ${y2}`;
          return (
            <path
              key={e.id}
              d={d}
              fill="none"
              stroke={color}
              strokeWidth={1.9}
              strokeOpacity={0.85}
              strokeDasharray={kind === 'negative' ? '4 3' : undefined}
              markerEnd={`url(#studio-arrow-${kind})`}
            />
          );
        })}

        {nodes.map((n) => {
          const box = layout.boxes.get(n.id);
          if (!box) return null;
          const x = box.x * layout.scale + layout.offsetX;
          const y = box.y * layout.scale + layout.offsetY;
          const w = Math.max(box.w * layout.scale, 60);
          const h = Math.max(box.h * layout.scale, 30);
          const accent =
            n.category === 'traffic'
              ? '#2563eb'
              : n.category === 'page'
                ? '#0ea5e9'
                : n.category === 'sales'
                  ? '#047857'
                  : n.type.includes('wa') || n.type.includes('whatsapp')
                    ? '#10b981'
                    : '#475569';
          const showMeta = h >= 36 && w >= 78;
          return (
            <g key={n.id}>
              <title>{`${n.label} — ${getNodeShortType(n.type)}${n.whatsappConfig?.exactMessage ? `\nCopy: ${n.whatsappConfig.exactMessage.slice(0, 120)}` : ''}`}</title>
              <rect
                x={x}
                y={y}
                width={w}
                height={h}
                rx={6}
                fill="#ffffff"
                stroke="#cbd5e1"
                strokeWidth={1}
              />
              <rect
                x={x}
                y={y}
                width={w}
                height={Math.min(3.5, h * 0.14)}
                rx={2}
                fill={accent}
              />
              <text
                x={x + 6}
                y={y + (showMeta ? h * 0.44 : h * 0.58)}
                fontSize={Math.max(7.5, Math.min(10.5, 11 * layout.scale + 2.5))}
                fontWeight={600}
                fill="#0f172a"
              >
                {n.label.length > 21 ? `${n.label.slice(0, 20)}…` : n.label}
              </text>
              {showMeta && (
                <text
                  x={x + 6}
                  y={y + h * 0.72}
                  fontSize={Math.max(6.5, Math.min(8.5, 9 * layout.scale + 2))}
                  fill="#64748b"
                >
                  {`${getNodeShortType(n.type).slice(0, 16)} · ${n.metrics.conversionRate}%`}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function AiFunnelCreatorModal({
  isOpen,
  onClose,
  companies = [],
  brands = [],
  defaultBrandId,
  onImportJson,
}: AiFunnelCreatorModalProps) {
  const [stage, setStage] = useState<StudioStage>('brief');
  const [focusMode, setFocusMode] = useState<AiStudioFocusMode>('commercial');
  const [funnelName, setFunnelName] = useState('');
  const [brandId, setBrandId] = useState(defaultBrandId ?? '');
  const [brief, setBrief] = useState('');

  // Stage 2: Strategist questions
  const [strategistNote, setStrategistNote] = useState('');
  const [questions, setQuestions] = useState<AiStudioQuestion[]>([]);
  const [answerMap, setAnswerMap] = useState<Record<string, string>>({});

  // Stage 3: Strategy blueprint
  const [strategy, setStrategy] = useState<FunnelStrategyBlueprint | null>(null);
  const [strategyAdjustText, setStrategyAdjustText] = useState('');

  // Stage 4: Built funnel + Critic + Refinement chat
  const [buildResult, setBuildResult] = useState<AiStudioBuildResponse | null>(null);
  const [currentPayload, setCurrentPayload] = useState<AiStudioFunnelPayload | null>(null);
  const [currentCritique, setCurrentCritique] = useState<AiStudioCritiqueReport | null>(null);
  const [currentStats, setCurrentStats] = useState<AiStudioBuildResponse['stats'] | null>(null);
  const [previewTab, setPreviewTab] = useState<PreviewTab>('map');
  const [chatHistory, setChatHistory] = useState<AiStudioChatMessage[]>([]);
  const [refineInput, setRefineInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Loading & error states
  const [busyMode, setBusyMode] = useState<'none' | 'strategy' | 'build' | 'refine' | 'commit'>('none');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const isBusy = busyMode !== 'none';

  useEffect(() => {
    if (!isOpen) return;
    setBrandId((prev) => prev || defaultBrandId || '');
  }, [isOpen, defaultBrandId]);

  useEffect(() => {
    if (!isBusy || busyMode === 'commit') {
      setElapsedSec(0);
      return;
    }
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [isBusy, busyMode]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, busyMode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isBusy, onClose]);

  const companyNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of companies) map.set(c.id, c.name);
    return map;
  }, [companies]);

  const selectedBrand = useMemo(
    () => brands.find((b) => b.id === brandId) ?? null,
    [brands, brandId],
  );

  if (!isOpen) return null;

  const resetAll = () => {
    setStage('brief');
    setStrategistNote('');
    setQuestions([]);
    setAnswerMap({});
    setStrategy(null);
    setStrategyAdjustText('');
    setBuildResult(null);
    setCurrentPayload(null);
    setCurrentCritique(null);
    setCurrentStats(null);
    setChatHistory([]);
    setRefineInput('');
    setPreviewTab('map');
    setError(null);
  };

  const handleAnalyzeBrief = async (skipQuestions = false) => {
    const trimmed = brief.trim();
    if (trimmed.length < 10) {
      setError('Descreva pelo menos em 1 frase o negócio, oferta ou objetivo do funil.');
      return;
    }
    setBusyMode('strategy');
    setError(null);
    try {
      const res = await aiStudioStrategyApi({
        brief: trimmed,
        focusMode,
        funnelName: funnelName.trim() || undefined,
        brandId: brandId || undefined,
        skipQuestions,
      });
      setStrategistNote(res.strategistNote);
      if (res.status === 'needs_clarification' && res.questions && res.questions.length > 0) {
        setQuestions(res.questions);
        setAnswerMap({});
        setStage('questions');
      } else if (res.strategy) {
        setStrategy(res.strategy);
        setStage('strategy');
      } else {
        setError('Não consegui consolidar o plano agora. Tente detalhar um pouco mais.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao consultar o Estrategista.');
    } finally {
      setBusyMode('none');
    }
  };

  const handleSubmitAnswers = async (skipRemaining = false) => {
    const formattedAnswers: AiStudioAnswer[] = questions
      .map((q) => ({
        id: q.id,
        question: q.question,
        answer: (answerMap[q.id] ?? '').trim() || (skipRemaining ? 'Não informado (use a melhor recomendação de mercado)' : ''),
      }))
      .filter((a) => a.answer.length > 0);

    setBusyMode('strategy');
    setError(null);
    try {
      const res = await aiStudioStrategyApi({
        brief: brief.trim(),
        focusMode,
        funnelName: funnelName.trim() || undefined,
        brandId: brandId || undefined,
        answers: formattedAnswers,
        skipQuestions: true,
      });
      if (res.strategy) {
        setStrategistNote(res.strategistNote);
        setStrategy(res.strategy);
        setStage('strategy');
      } else {
        setError('Não consegui montar o plano com essas respostas. Tente novamente.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao consolidar o plano estratégico.');
    } finally {
      setBusyMode('none');
    }
  };

  const handleAdjustStrategy = async () => {
    if (!strategy || !strategyAdjustText.trim()) return;
    setBusyMode('strategy');
    setError(null);
    try {
      const res = await aiStudioStrategyApi({
        brief: brief.trim(),
        focusMode,
        funnelName: funnelName.trim() || undefined,
        brandId: brandId || undefined,
        previousStrategy: strategy,
        adjustmentNote: strategyAdjustText.trim(),
        skipQuestions: true,
      });
      if (res.strategy) {
        setStrategistNote(res.strategistNote);
        setStrategy(res.strategy);
        setStrategyAdjustText('');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao ajustar o plano.');
    } finally {
      setBusyMode('none');
    }
  };

  const handleBuildFunnel = async () => {
    if (!strategy) return;
    setBusyMode('build');
    setError(null);
    try {
      const res = await aiStudioBuildApi({
        brief: brief.trim(),
        strategy,
        focusMode,
        funnelName: funnelName.trim() || undefined,
        brandId: brandId || undefined,
      });
      setBuildResult(res);
      setCurrentPayload(res.funnelPayload);
      setCurrentCritique(res.critique);
      setCurrentStats(res.stats);
      setStrategy(res.strategy);
      setPreviewTab('map');
      setChatHistory([
        {
          role: 'assistant',
          content: `Pronto! O **Arquiteto Visual** montou ${res.stats.nodesCount} cards em ${res.stats.zonesCount} fases e o **Head de Conversão** auditou com nota **${res.critique.score}/100**${
            res.stats.autoFixesCount > 0
              ? `, aplicando ${res.stats.autoFixesCount} correção(ões) automática(s).`
              : '.'
          } Quer ajustar alguma etapa, oferta ou copy antes de abrir no Canvas?`,
          timestamp: new Date().toISOString(),
        },
      ]);
      setStage('preview');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao construir o funil.');
    } finally {
      setBusyMode('none');
    }
  };

  const handleRefine = async (instructionOverride?: string) => {
    const text = (instructionOverride ?? refineInput).trim();
    if (!text || !currentPayload || !strategy) return;

    const userMsg: AiStudioChatMessage = {
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...chatHistory, userMsg];
    setChatHistory(nextHistory);
    setRefineInput('');
    setBusyMode('refine');
    setError(null);
    try {
      const res = await aiStudioRefineApi({
        instruction: text,
        funnelPayload: currentPayload,
        strategy,
        focusMode,
        brandId: brandId || undefined,
        history: nextHistory,
      });
      setCurrentPayload(res.funnelPayload);
      setCurrentCritique(res.critique);
      setCurrentStats(res.stats);
      setStrategy(res.strategy);
      setChatHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.explanation,
          changesApplied: res.changesApplied,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao aplicar ajuste fino.');
    } finally {
      setBusyMode('none');
    }
  };

  const handleCommit = async () => {
    if (!currentPayload) return;
    setBusyMode('commit');
    setError(null);
    try {
      const payload = {
        ...currentPayload,
        name: funnelName.trim() || currentPayload.name,
        ...(selectedBrand
          ? {
              brandId: selectedBrand.id,
              companyId: selectedBrand.companyId,
            }
          : {}),
      };
      await onImportJson(payload);
      resetAll();
      setBrief('');
      setFunnelName('');
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar o funil no Canvas.');
    } finally {
      setBusyMode('none');
    }
  };

  const starters = focusMode === 'infra' ? INFRA_STARTERS : COMMERCIAL_STARTERS;
  const refineChips = focusMode === 'infra' ? INFRA_REFINE_CHIPS : COMMERCIAL_REFINE_CHIPS;
  const scoreTone = currentCritique ? getScoreTone(currentCritique.score) : getScoreTone(80);

  const stageItems: Array<{ id: StudioStage; label: string; step: number }> = [
    { id: 'brief', label: 'Briefing', step: 1 },
    { id: 'questions', label: 'Diagnóstico', step: 2 },
    { id: 'strategy', label: 'Plano Estratégico', step: 3 },
    { id: 'preview', label: 'Mapa & Ajustes', step: 4 },
  ];
  const currentStepIdx = stageItems.findIndex((s) => s.id === stage);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 backdrop-blur-[3px] p-3 sm:p-5"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <div
        className={`w-full ${
          stage === 'preview' ? 'max-w-6xl' : 'max-w-4xl'
        } max-h-[92vh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-slate-900 transition-all`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-3.5 border-b border-slate-200 bg-white flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#09090B] text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 truncate">
                  Estúdio de Funis com IA
                </h2>
                <span className="hidden sm:inline-flex items-center text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                  3 Especialistas
                </span>
              </div>
              <p className="text-[11.5px] text-slate-500 truncate">
                Estrategista de Negócio → Arquiteto Visual → Head de Conversão
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Step Progress Pills */}
            <div className="hidden md:flex items-center gap-1 bg-slate-100 p-1 rounded-lg border border-slate-200/80">
              {stageItems.map((item, idx) => {
                const isActive = item.id === stage;
                const isDone = idx < currentStepIdx;
                return (
                  <span
                    key={item.id}
                    className={`px-2 py-1 rounded-md text-[10.5px] font-medium flex items-center gap-1 ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-xs'
                        : isDone
                          ? 'text-emerald-700'
                          : 'text-slate-400'
                    }`}
                  >
                    {isDone ? <Check className="w-3 h-3" /> : <span>{item.step}.</span>}
                    {item.label}
                  </span>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                if (!isBusy) onClose();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5 bg-[#FAFBFD]">
          {error && (
            <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[12.5px]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span className="flex-1">{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="text-rose-500 hover:text-rose-800 text-xs font-medium"
              >
                Fechar
              </button>
            </div>
          )}

          {/* STAGE 1: BRIEFING */}
          {stage === 'brief' && (
            <div className="space-y-4">
              {/* Focus mode switch */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-xl border border-slate-200/90">
                <div>
                  <div className="text-[12px] font-semibold text-slate-900">
                    Qual é o foco da criação?
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {focusMode === 'commercial'
                      ? 'Foco em oferta, ticket, objeções, conversão e recuperação — sem poluição técnica.'
                      : 'Foco em Meta BMs, WABAs, chips, templates HSM, failover, erros e LGPD.'}
                  </div>
                </div>
                <div className="inline-flex p-1 rounded-lg bg-slate-100 border border-slate-200 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setFocusMode('commercial')}
                    className={`px-3 py-1.5 rounded-md text-[11.5px] font-medium transition-all ${
                      focusMode === 'commercial'
                        ? 'bg-[#09090B] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Estratégia Comercial
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => setFocusMode('infra')}
                    className={`px-3 py-1.5 rounded-md text-[11.5px] font-medium transition-all ${
                      focusMode === 'infra'
                        ? 'bg-[#09090B] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Técnico & Infra
                  </button>
                </div>
              </div>

              {/* Name + Brand */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11.5px] font-medium text-slate-700">
                    Nome do funil <span className="text-slate-400 font-normal">(opcional)</span>
                  </span>
                  <input
                    type="text"
                    value={funnelName}
                    onChange={(e) => setFunnelName(e.target.value)}
                    disabled={isBusy}
                    placeholder="Ex: High-Ticket · Mentoria 2027"
                    className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-[13px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11.5px] font-medium text-slate-700">
                    Marca / Empresa <span className="text-slate-400 font-normal">(usa produtos e playbooks reais)</span>
                  </span>
                  <select
                    value={brandId}
                    onChange={(e) => setBrandId(e.target.value)}
                    disabled={isBusy}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-slate-200 text-[13px] text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                  >
                    <option value="">Sem marca específica (livre)</option>
                    {brands.map((b) => {
                      const comp = companyNameById.get(b.companyId);
                      return (
                        <option key={b.id} value={b.id}>
                          {comp ? `${comp} · ` : ''}
                          {b.name}
                        </option>
                      );
                    })}
                  </select>
                </label>
              </div>

              {/* Brief Textarea */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[12px] font-semibold text-slate-800">
                    Conte o negócio, a oferta ou o que você quer construir
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Se faltar contexto, o Estrategista te faz 3–4 perguntas rápidas antes de desenhar
                  </span>
                </div>
                <textarea
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                  disabled={isBusy}
                  rows={6}
                  placeholder={
                    focusMode === 'commercial'
                      ? 'Ex: Quero vender uma mentoria de R$ 4.000 para donos de clínica estética usando anúncios no Instagram e fechamento no WhatsApp. Quero filtrar curiosos antes da call e resgatar quem sumiu...'
                      : 'Ex: Preciso de uma arquitetura de contingência WhatsApp API com 3 BMs, 6 chips com semáforo de qualidade, failover automático sem duplicar fila e quarentena...'
                  }
                  className="w-full px-3.5 py-3 rounded-xl bg-white border border-slate-200 text-[13.5px] leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 resize-y"
                />
                <div className="flex flex-wrap gap-1.5">
                  {starters.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setBrief(s.brief);
                        if (s.name) setFunnelName(s.name);
                        setError(null);
                      }}
                      className="px-2.5 py-1 rounded-full bg-white hover:bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-600 hover:text-slate-900 transition-colors"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3-Specialist explanation bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                <div className="p-3 rounded-xl bg-white border border-slate-200/80 flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                    <Compass className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="text-[11.5px] font-semibold text-slate-900">1. Estrategista</div>
                    <div className="text-[10.5px] text-slate-500 leading-snug">
                      Diagnostica oferta, objeções, escada de valor e metas antes de desenhar.
                    </div>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200/80 flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-violet-50 text-violet-700 flex items-center justify-center shrink-0">
                    <Layers className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="text-[11.5px] font-semibold text-slate-900">2. Arquiteto Visual</div>
                    <div className="text-[10.5px] text-slate-500 leading-snug">
                      Traduz o plano aprovado em fases, cards, copy real e matemática coerente.
                    </div>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-white border border-slate-200/80 flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="text-[11.5px] font-semibold text-slate-900">3. Head de Conversão</div>
                    <div className="text-[10.5px] text-slate-500 leading-snug">
                      Audita vazamentos, dá nota real e corrige buracos antes de mostrar.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STAGE 2: DIAGNOSTIC QUESTIONS */}
          {stage === 'questions' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-white border border-blue-200/80 flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 mt-0.5">
                  <Brain className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[12px] font-semibold text-blue-900">
                    Estrategista pediu um diagnóstico rápido antes de desenhar
                  </div>
                  <p className="text-[12.5px] text-slate-600 mt-0.5 leading-relaxed">
                    {strategistNote}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {questions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="p-4 rounded-xl bg-white border border-slate-200/90 space-y-2.5"
                  >
                    <div className="text-[13px] font-semibold text-slate-900">
                      <span className="text-slate-400 font-mono mr-1.5">{idx + 1}.</span>
                      {q.question}
                    </div>
                    {q.options && q.options.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {q.options.map((opt) => {
                          const selected = (answerMap[q.id] ?? '').trim() === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              disabled={isBusy}
                              onClick={() => setAnswerMap((prev) => ({ ...prev, [q.id]: opt }))}
                              className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium border transition-colors ${
                                selected
                                  ? 'bg-[#09090B] text-white border-[#09090B]'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                              }`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    <input
                      type="text"
                      value={answerMap[q.id] ?? ''}
                      onChange={(e) => setAnswerMap((prev) => ({ ...prev, [q.id]: e.target.value }))}
                      disabled={isBusy}
                      placeholder={q.placeholder}
                      className="w-full px-3 py-2 rounded-lg bg-slate-50/70 border border-slate-200 text-[12.5px] text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STAGE 3: STRATEGIC BLUEPRINT */}
          {stage === 'strategy' && strategy && (
            <div className="space-y-4">
              {/* Thesis Hero */}
              <div className="p-5 rounded-2xl bg-[#09090B] text-white space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-blue-300">
                    <Compass className="w-3.5 h-3.5" />
                    Plano Estratégico Aprovável
                  </span>
                  <span className="text-[11px] font-mono text-white/70">
                    ~{strategy.suggestedNodesCount} · Ticket médio R$ {strategy.avgTicketEstimate}
                  </span>
                </div>
                <h3 className="text-lg font-semibold tracking-tight leading-snug">
                  {strategy.title}
                </h3>
                <p className="text-[13px] text-white/85 leading-relaxed">
                  {strategy.businessThesis}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-white/10 text-[11.5px]">
                  <div>
                    <div className="text-white/50 text-[10.5px]">Público-alvo</div>
                    <div className="text-white/95 font-medium mt-0.5">{strategy.targetAudience}</div>
                  </div>
                  <div>
                    <div className="text-white/50 text-[10.5px]">Oferta principal</div>
                    <div className="text-white/95 font-medium mt-0.5">{strategy.coreOffer}</div>
                  </div>
                  <div>
                    <div className="text-white/50 text-[10.5px]">Meta & Economia</div>
                    <div className="text-white/95 font-medium mt-0.5">{strategy.revenueGoalNote}</div>
                  </div>
                </div>
              </div>

              {/* Value Ladder */}
              <div className="p-4 rounded-xl bg-white border border-slate-200/90 space-y-2.5">
                <div className="text-[12px] font-semibold text-slate-900">Escada de Valor</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {strategy.valueLadder.map((step, i) => (
                    <div
                      key={`${step.stage}-${i}`}
                      className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-700">
                          {step.stage}
                        </span>
                        <span className="text-[11px] font-mono font-semibold text-emerald-700">
                          {step.price}
                        </span>
                      </div>
                      <div className="text-[12px] font-semibold text-slate-900 leading-snug">
                        {step.offer}
                      </div>
                      <div className="text-[11px] text-slate-500 leading-snug">{step.purpose}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Objections + Recovery */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                <div className="p-4 rounded-xl bg-white border border-slate-200/90 space-y-2.5">
                  <div className="text-[12px] font-semibold text-slate-900">
                    Objeções Reais & Como Matar
                  </div>
                  <div className="space-y-2">
                    {strategy.objections.map((obj, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/70 text-[11.5px]"
                      >
                        <div className="font-semibold text-slate-900">"{obj.objection}"</div>
                        <div className="text-slate-600 mt-0.5">{obj.counterMove}</div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          Onde tratar: {obj.whereHandled}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3.5">
                  <div className="p-4 rounded-xl bg-white border border-slate-200/90 space-y-2">
                    <div className="text-[12px] font-semibold text-slate-900">
                      Plano de Recuperação & Vazamentos
                    </div>
                    <ul className="space-y-1.5 text-[11.5px] text-slate-700">
                      {strategy.recoveryPlan.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="p-4 rounded-xl bg-white border border-slate-200/90 space-y-2.5">
                    <div className="text-[12px] font-semibold text-slate-900">
                      Benchmarks & Maior Risco
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/70">
                        <div className="text-[10px] text-slate-500">Tráfego → Lead</div>
                        <div className="text-[12.5px] font-mono font-semibold text-slate-900 mt-0.5">
                          {strategy.expectedBenchmarks.trafficToLeadPct}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/70">
                        <div className="text-[10px] text-slate-500">Lead → Oferta</div>
                        <div className="text-[12.5px] font-mono font-semibold text-slate-900 mt-0.5">
                          {strategy.expectedBenchmarks.leadToCheckoutPct}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/70">
                        <div className="text-[10px] text-slate-500">Oferta → Venda</div>
                        <div className="text-[12.5px] font-mono font-semibold text-slate-900 mt-0.5">
                          {strategy.expectedBenchmarks.checkoutToSalePct}
                        </div>
                      </div>
                    </div>
                    <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200/80 rounded-lg px-2.5 py-2">
                      <strong>Maior risco:</strong> {strategy.expectedBenchmarks.biggestRisk}
                    </div>
                  </div>
                </div>
              </div>

              {/* Smart Recommendations */}
              <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200/80 space-y-2">
                <div className="text-[12px] font-semibold text-blue-900 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Sacadas do Estrategista
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11.5px] text-slate-700">
                  {strategy.smartRecommendations.map((rec, i) => (
                    <div key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                      <span>{rec}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Inline Strategy Adjustment */}
              <div className="p-3 rounded-xl bg-white border border-slate-200/90 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={strategyAdjustText}
                  onChange={(e) => setStrategyAdjustText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isBusy) handleAdjustStrategy();
                  }}
                  disabled={isBusy}
                  placeholder="Quer mudar algo na estratégia antes de desenhar? (ex: tira o upsell, coloca call com closer)"
                  className="flex-1 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-slate-400"
                />
                <button
                  type="button"
                  disabled={isBusy || !strategyAdjustText.trim()}
                  onClick={handleAdjustStrategy}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[12px] font-medium text-slate-800 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Ajustar plano
                </button>
              </div>
            </div>
          )}

          {/* STAGE 4: BUILT MAP + CRITIQUE + LIVE REFINEMENT CHAT */}
          {stage === 'preview' && currentPayload && currentCritique && currentStats && (
            <div className="grid grid-cols-1 lg:grid-cols-[1fr_350px] gap-4 min-h-[460px]">
              {/* Left: Map / Critique / Strategy Tabs */}
              <div className="space-y-3 min-w-0">
                {/* Agent Trace Pills + Tabs */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex p-1 rounded-lg bg-white border border-slate-200">
                    <button
                      type="button"
                      onClick={() => setPreviewTab('map')}
                      className={`px-3 py-1 rounded-md text-[11.5px] font-medium transition-colors ${
                        previewTab === 'map'
                          ? 'bg-[#09090B] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Mapa ({currentStats.nodesCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('critique')}
                      className={`px-3 py-1 rounded-md text-[11.5px] font-medium transition-colors flex items-center gap-1.5 ${
                        previewTab === 'critique'
                          ? 'bg-[#09090B] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Auditoria
                      <span
                        className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                          previewTab === 'critique'
                            ? 'bg-white/20 text-white'
                            : `${scoreTone.bg} ${scoreTone.text}`
                        }`}
                      >
                        {currentCritique.score}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('strategy')}
                      className={`px-3 py-1 rounded-md text-[11.5px] font-medium transition-colors ${
                        previewTab === 'strategy'
                          ? 'bg-[#09090B] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Plano
                    </button>
                  </div>

                  <div className="flex items-center gap-2 text-[11px] font-mono text-slate-600">
                    <span>{currentStats.zonesCount} fases</span>
                    <span>·</span>
                    <span>{currentStats.edgesCount} setas</span>
                    <span>·</span>
                    <span>{currentStats.rulesPreservedCount} c/ QA</span>
                  </div>
                </div>

                {previewTab === 'map' && (
                  <div className="space-y-2.5">
                    <FunnelMiniMapPreview
                      nodes={currentPayload.nodes}
                      edges={currentPayload.edges}
                      zones={currentPayload.zones}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[10.5px] text-slate-500">
                      <div className="flex items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-0.5 bg-blue-600 inline-block" /> Principal
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-0.5 bg-emerald-600 inline-block" /> Positivo / Venda
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-0.5 bg-amber-500 inline-block" /> Recuperação
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2.5 h-0.5 bg-rose-600 inline-block" /> Perda / Recusa
                        </span>
                      </div>
                      <span>Passe o mouse nos cards p/ ver copy · Plano salvo em Arquivos</span>
                    </div>

                    {buildResult?.agentTrace && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {buildResult.agentTrace.map((t) => (
                          <div
                            key={t.agent}
                            className="p-2.5 rounded-lg bg-white border border-slate-200/80 text-[10.5px]"
                          >
                            <div className="font-semibold text-slate-800">{t.label}</div>
                            <div className="text-slate-500 mt-0.5 leading-snug">{t.detail}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {previewTab === 'critique' && (
                  <div className="space-y-3">
                    <div className={`p-4 rounded-xl border ${scoreTone.bg} ${scoreTone.border} flex items-center justify-between gap-4`}>
                      <div>
                        <div className={`text-[11px] font-semibold uppercase tracking-wide ${scoreTone.text}`}>
                          Nota do Head de Conversão
                        </div>
                        <p className="text-[12.5px] text-slate-800 mt-0.5">{currentCritique.verdict}</p>
                      </div>
                      <div className={`text-3xl font-mono font-bold tabular-nums ${scoreTone.text}`}>
                        {currentCritique.score}
                        <span className="text-sm font-normal opacity-60">/100</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { label: 'Estratégia', val: currentCritique.pillars.strategy },
                        { label: 'Recuperação', val: currentCritique.pillars.conversionAndRecovery },
                        { label: 'Copy', val: currentCritique.pillars.copyAndMessages },
                        { label: 'Clareza', val: currentCritique.pillars.visualClarity },
                      ].map((p) => {
                        const tone = getScoreTone(p.val);
                        return (
                          <div key={p.label} className="p-3 rounded-xl bg-white border border-slate-200">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="text-slate-500">{p.label}</span>
                              <span className="font-mono font-semibold text-slate-900">{p.val}</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-100 mt-2 overflow-hidden">
                              <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${p.val}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {currentCritique.fixesApplied.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-white border border-emerald-200 space-y-1.5">
                        <div className="text-[11.5px] font-semibold text-emerald-800 flex items-center gap-1.5">
                          <Wrench className="w-3.5 h-3.5" />
                          Correções aplicadas automaticamente
                        </div>
                        <ul className="space-y-1 text-[11.5px] text-slate-700">
                          {currentCritique.fixesApplied.map((f, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                              <span>{f}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {currentCritique.remainingWarnings.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-white border border-amber-200 space-y-1.5">
                        <div className="text-[11.5px] font-semibold text-amber-800">
                          Pontos de atenção ao rodar tráfego real
                        </div>
                        <ul className="space-y-1 text-[11.5px] text-slate-700">
                          {currentCritique.remainingWarnings.map((w, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                              <span>{w}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {previewTab === 'strategy' && strategy && (
                  <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3 text-[12px]">
                    <div>
                      <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                        Tese de Negócio
                      </div>
                      <p className="text-slate-800 mt-1 leading-relaxed">{strategy.businessThesis}</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
                        <div className="text-[10.5px] font-semibold text-slate-500">Escada de Valor</div>
                        <ul className="mt-1 space-y-1 text-slate-700">
                          {strategy.valueLadder.map((v, i) => (
                            <li key={i}>
                              <strong>{v.stage}:</strong> {v.offer} ({v.price})
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
                        <div className="text-[10.5px] font-semibold text-slate-500">Recuperação</div>
                        <ul className="mt-1 space-y-1 text-slate-700">
                          {strategy.recoveryPlan.map((r, i) => (
                            <li key={i}>• {r}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Right: Live Conversational Refinement Panel */}
              <div className="flex flex-col rounded-xl border border-slate-200 bg-white overflow-hidden h-[460px]">
                <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center gap-2 shrink-0">
                  <MessageSquare className="w-3.5 h-3.5 text-slate-700" />
                  <div>
                    <div className="text-[12px] font-semibold text-slate-900 leading-tight">
                      Ajuste fino sem refazer tudo
                    </div>
                    <div className="text-[10.5px] text-slate-500">
                      Peça mudanças cirúrgicas no mapa, oferta ou copy
                    </div>
                  </div>
                </div>

                {/* Chat messages */}
                <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                  {chatHistory.map((m, i) => (
                    <div
                      key={i}
                      className={`rounded-xl px-3 py-2 text-[11.5px] leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-[#09090B] text-white ml-6'
                          : 'bg-slate-100 text-slate-800 mr-4'
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{m.content.replace(/\*\*/g, '')}</div>
                      {m.changesApplied && m.changesApplied.length > 0 && (
                        <ul className="mt-1.5 pt-1.5 border-t border-slate-200/80 space-y-0.5 text-[10.5px] text-emerald-800">
                          {m.changesApplied.map((ch, ci) => (
                            <li key={ci}>✓ {ch}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                  {busyMode === 'refine' && (
                    <div className="rounded-xl px-3 py-2 text-[11.5px] bg-slate-100 text-slate-600 mr-6 inline-flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Aplicando ajuste cirúrgico... ({elapsedSec}s)
                    </div>
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Quick chips */}
                <div className="px-3 py-2 border-t border-slate-100 flex gap-1.5 overflow-x-auto shrink-0">
                  {refineChips.slice(0, 4).map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRefine(chip)}
                      className="px-2 py-1 rounded-full bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[10px] font-medium text-slate-600 whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      {chip}
                    </button>
                  ))}
                </div>

                {/* Input */}
                <div className="p-2.5 border-t border-slate-200 flex items-center gap-2 shrink-0 bg-white">
                  <input
                    type="text"
                    value={refineInput}
                    onChange={(e) => setRefineInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !isBusy && refineInput.trim()) handleRefine();
                    }}
                    disabled={isBusy}
                    placeholder="Ex: adiciona áudio de 20s após 24h..."
                    className="flex-1 px-2.5 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[12px] text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-slate-400"
                  />
                  <button
                    type="button"
                    disabled={isBusy || !refineInput.trim()}
                    onClick={() => handleRefine()}
                    className="p-2 rounded-lg bg-[#09090B] hover:bg-slate-800 text-white disabled:opacity-40 transition-colors shrink-0"
                    aria-label="Aplicar ajuste"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Live busy banner for strategy/build */}
          {(busyMode === 'strategy' || busyMode === 'build') && (
            <div className="p-3.5 rounded-xl bg-white border border-slate-200 flex items-center gap-3">
              <Loader2 className="w-4 h-4 animate-spin text-[#09090B] shrink-0" />
              <div className="text-[12px] text-slate-700">
                {busyMode === 'strategy' ? (
                  <>
                    <strong>Estrategista de Negócio</strong> analisando oferta, público, objeções e metas...{' '}
                    <span className="font-mono text-slate-400">{elapsedSec}s</span>
                  </>
                ) : elapsedSec < 16 ? (
                  <>
                    <strong>Arquiteto Visual</strong> montando fases, cards, copy real e matemática do funil...{' '}
                    <span className="font-mono text-slate-400">{elapsedSec}s</span>
                  </>
                ) : (
                  <>
                    <strong>Head de Conversão</strong> auditando vazamentos e aplicando correções automáticas...{' '}
                    <span className="font-mono text-slate-400">{elapsedSec}s</span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div>
            {stage === 'brief' && (
              <button
                type="button"
                disabled={isBusy || brief.trim().length < 10}
                onClick={() => handleAnalyzeBrief(true)}
                className="text-[11.5px] font-medium text-slate-500 hover:text-slate-900 disabled:opacity-40"
              >
                Pular perguntas e gerar plano direto →
              </button>
            )}
            {stage === 'questions' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setStage('brief')}
                className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Voltar
              </button>
            )}
            {stage === 'strategy' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setStage(questions.length > 0 ? 'questions' : 'brief')}
                className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Voltar
              </button>
            )}
            {stage === 'preview' && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => setStage('strategy')}
                className="inline-flex items-center gap-1.5 text-[12px] font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Ver / editar plano
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {stage === 'brief' && (
              <button
                type="button"
                disabled={isBusy || brief.trim().length < 10}
                onClick={() => handleAnalyzeBrief(false)}
                className="px-4 py-2 rounded-lg bg-[#09090B] hover:bg-slate-800 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40 transition-colors"
              >
                {busyMode === 'strategy' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Compass className="w-3.5 h-3.5" />
                )}
                Analisar Estratégia
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {stage === 'questions' && (
              <>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleSubmitAnswers(true)}
                  className="px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[12px] font-medium"
                >
                  Decidir por mim
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => handleSubmitAnswers(false)}
                  className="px-4 py-2 rounded-lg bg-[#09090B] hover:bg-slate-800 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  {busyMode === 'strategy' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Fechar Plano Estratégico
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            {stage === 'strategy' && (
              <button
                type="button"
                disabled={isBusy || !strategy}
                onClick={handleBuildFunnel}
                className="px-4 py-2 rounded-lg bg-[#09090B] hover:bg-slate-800 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                {busyMode === 'build' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                Aprovar & Construir Funil
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}

            {stage === 'preview' && (
              <button
                type="button"
                disabled={isBusy || !currentPayload}
                onClick={handleCommit}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
              >
                {busyMode === 'commit' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                Salvar e Abrir no Canvas
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
