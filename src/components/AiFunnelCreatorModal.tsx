import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { aiArchitectFunnelApi, type AiArchitectClientResult } from '../lib/api';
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

const STARTER_PROMPTS: Array<{ label: string; name: string; brief: string }> = [
  {
    label: 'Perpétuo + WhatsApp',
    name: 'Perpétuo · VSL + Recuperação WhatsApp',
    brief:
      'Funil perpétuo com tráfego Meta Ads e Google Search levando para página de captura ou VSL direta de produto R$ 197. Incluir checkout Pix/Cartão com order bump de R$ 47, upsell após compra, e fluxo de recuperação no WhatsApp para Pix expirado e abandono de checkout com regras de SLA e follow-up em 15min, 4h e 24h.',
  },
  {
    label: 'High-Ticket com Closer',
    name: 'High-Ticket · Aplicação + Reunião Closer',
    brief:
      'Funil high-ticket para mentoria de R$ 6.000. Entrada via Meta Ads e conteúdo Instagram levando para página de aplicação com qualificação (faturamento e urgência). Leads qualificados agendam call com SDR, vão para reunião de closer e recebem proposta. Incluir tratamento de no-show com reagendamento via WhatsApp, follow-up de proposta aberta e motivo de perda.',
  },
  {
    label: 'Lançamento Pago',
    name: 'Lançamento Pago · Grupo VIP',
    brief:
      'Funil de lançamento pago com captação via Meta Ads e YouTube para página de inscrição, entrada em grupo VIP no WhatsApp, sequência de aquecimento e lembretes de aula ao vivo, abertura de carrinho com checkout Pix/Cartão, resgate de quem não respondeu no WhatsApp e oferta de downsell no encerramento.',
  },
  {
    label: 'E-commerce + Recuperação Pix',
    name: 'E-commerce · Compra + Resgate Pix',
    brief:
      'Funil de e-commerce com Meta Ads e Google Shopping levando para página de produto, carrinho e checkout Pix/Cartão. Incluir recuperação automática de carrinho abandonado por e-mail e WhatsApp, alerta de Pix gerado próximo de expirar, fluxo de pós-compra com acompanhamento de entrega e oferta de recompra em 30 dias.',
  },
  {
    label: 'Disparo Ativo 1:1',
    name: 'Disparo Ativo · Base Fria para Venda',
    brief:
      'Funil de disparo ativo 1:1 no WhatsApp para base de leads antigos. Segmentar audiência antes do disparo, controlar falha de entrega e opt-out, separar quem leu, clicou no link, respondeu e não respondeu. Para quem respondeu, direcionar para atendimento consultivo com proposta e link de pagamento; para quem não respondeu, fazer follow-up educado após 24h.',
  },
];

const ZONE_FILL: Record<FunnelZone['color'], { bg: string; stroke: string; text: string }> = {
  slate: { bg: 'rgba(148,163,184,0.10)', stroke: 'rgba(100,116,139,0.35)', text: '#475569' },
  blue: { bg: 'rgba(59,130,246,0.08)', stroke: 'rgba(59,130,246,0.35)', text: '#1d4ed8' },
  emerald: { bg: 'rgba(16,185,129,0.08)', stroke: 'rgba(16,185,129,0.35)', text: '#047857' },
  amber: { bg: 'rgba(245,158,11,0.08)', stroke: 'rgba(245,158,11,0.38)', text: '#b45309' },
  indigo: { bg: 'rgba(99,102,241,0.08)', stroke: 'rgba(99,102,241,0.35)', text: '#4338ca' },
};

const EDGE_COLOR: Record<string, string> = {
  positive: '#10b981',
  negative: '#f43f5e',
  recovery: '#f59e0b',
  default: '#64748b',
};

function getNodeShortType(type: FunnelNode['type']): string {
  const spec = NODE_CATALOG.find((item) => item.type === type);
  return spec?.label ?? type.replace(/_/g, ' ');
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
    const viewWidth = 840;
    const viewHeight = 320;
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

    const contentW = Math.max(maxX - minX, 300);
    const contentH = Math.max(maxY - minY, 180);
    const scale = Math.min((viewWidth - pad * 2) / contentW, (viewHeight - pad * 2) / contentH, 1);
    const offsetX = (viewWidth - contentW * scale) / 2 - minX * scale;
    const offsetY = (viewHeight - contentH * scale) / 2 - minY * scale;

    return { viewWidth, viewHeight, scale, offsetX, offsetY, boxes, empty: false };
  }, [nodes, zones]);

  if (layout.empty) {
    return (
      <div className="h-[220px] rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-slate-500">
        Nenhuma etapa gerada para pré-visualizar.
      </div>
    );
  }

  const tx = (x: number) => x * layout.scale + layout.offsetX;
  const ty = (y: number) => y * layout.scale + layout.offsetY;
  const ts = (v: number) => v * layout.scale;

  return (
    <div
      className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden"
      style={{
        backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
        backgroundSize: '18px 18px',
      }}
    >
      <svg
        viewBox={`0 0 ${layout.viewWidth} ${layout.viewHeight}`}
        className="w-full h-[290px] block"
        role="img"
        aria-label="Pré-visualização do mapa do funil gerado"
      >
        <defs>
          {(['default', 'positive', 'negative', 'recovery'] as const).map((kind) => (
            <marker
              key={kind}
              id={`ai-prev-arrow-${kind}`}
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 1 L 10 5 L 0 9 z" fill={EDGE_COLOR[kind]} />
            </marker>
          ))}
        </defs>

        {zones.map((z) => {
          const style = ZONE_FILL[z.color] ?? ZONE_FILL.slate;
          const zx = tx(z.x);
          const zy = ty(z.y);
          const zw = Math.max(ts(z.width), 36);
          const zh = Math.max(ts(z.height), 28);
          return (
            <g key={z.id}>
              <rect
                x={zx}
                y={zy}
                width={zw}
                height={zh}
                rx={8}
                fill={style.bg}
                stroke={style.stroke}
                strokeWidth={1}
                strokeDasharray="4 3"
              />
              <text
                x={zx + 8}
                y={zy + 13}
                fill={style.text}
                fontSize={10}
                fontWeight={600}
                fontFamily="system-ui, sans-serif"
              >
                {z.label.slice(0, 28)}
              </text>
            </g>
          );
        })}

        {edges.map((e) => {
          const s = layout.boxes.get(e.source);
          const t = layout.boxes.get(e.target);
          if (!s || !t) return null;
          const x1 = tx(s.x + s.w);
          const y1 = ty(s.y + s.h * 0.5);
          const x2 = tx(t.x);
          const y2 = ty(t.y + t.h * 0.5);
          const kind = e.edgeKind && EDGE_COLOR[e.edgeKind] ? e.edgeKind : 'default';
          const color = EDGE_COLOR[kind];
          const dx = Math.max(Math.abs(x2 - x1) * 0.45, 22);
          const path =
            x2 >= x1 - 4
              ? `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`
              : `M ${tx(s.x + s.w * 0.5)} ${ty(s.y + s.h)} C ${tx(s.x + s.w * 0.5)} ${ty(s.y + s.h) + 28}, ${tx(t.x + t.w * 0.5)} ${ty(t.y + t.h) + 28}, ${tx(t.x + t.w * 0.5)} ${ty(t.y + t.h)}`;
          return (
            <path
              key={e.id}
              d={path}
              fill="none"
              stroke={color}
              strokeWidth={1.6}
              strokeOpacity={0.82}
              markerEnd={`url(#ai-prev-arrow-${kind})`}
            />
          );
        })}

        {nodes.map((n) => {
          const b = layout.boxes.get(n.id);
          if (!b) return null;
          const nx = tx(b.x);
          const ny = ty(b.y);
          const nw = Math.max(ts(b.w), 58);
          const nh = Math.max(ts(b.h), 26);
          const fontSize = Math.max(Math.min(11 * layout.scale + 2, 10.5), 7.5);
          const maxChars = Math.max(8, Math.floor((nw - 10) / (fontSize * 0.56)));
          const title = n.label.length > maxChars ? `${n.label.slice(0, maxChars - 1)}…` : n.label;
          const typeLabel = getNodeShortType(n.type);
          const typeText = typeLabel.length > maxChars ? `${typeLabel.slice(0, maxChars - 1)}…` : typeLabel;

          return (
            <g key={n.id}>
              <rect
                x={nx}
                y={ny}
                width={nw}
                height={nh}
                rx={6}
                fill="#ffffff"
                stroke="#cbd5e1"
                strokeWidth={1}
              />
              <text
                x={nx + 6}
                y={ny + Math.min(nh * 0.48, 16)}
                fill="#0f172a"
                fontSize={fontSize}
                fontWeight={600}
                fontFamily="system-ui, sans-serif"
              >
                {title}
              </text>
              {nh >= 30 && (
                <text
                  x={nx + 6}
                  y={ny + Math.min(nh * 0.78, 29)}
                  fill="#64748b"
                  fontSize={Math.max(fontSize - 1.5, 6.5)}
                  fontFamily="system-ui, sans-serif"
                >
                  {typeText}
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
  const [funnelName, setFunnelName] = useState('');
  const [brandId, setBrandId] = useState(defaultBrandId ?? '');
  const [brief, setBrief] = useState('');
  const [detailLevel, setDetailLevel] = useState<'standard' | 'deep'>('deep');
  const [generating, setGenerating] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AiArchitectClientResult | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setBrandId((prev) => prev || defaultBrandId || '');
  }, [isOpen, defaultBrandId]);

  useEffect(() => {
    if (!generating) {
      setElapsedSec(0);
      return;
    }
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [generating]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !generating && !committing) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, generating, committing, onClose]);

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

  const handleGenerate = async () => {
    const trimmed = brief.trim();
    if (trimmed.length < 15) {
      setError('Descreva com um pouco mais de detalhe o funil desejado (ex: canal de entrada, oferta e follow-ups).');
      return;
    }
    setGenerating(true);
    setError(null);
    try {
      const res = await aiArchitectFunnelApi({
        mode: 'from_doc',
        rawInput: trimmed,
        funnelName: funnelName.trim() || undefined,
        brandId: brandId || undefined,
        detailLevel,
      });
      setResult(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Não foi possível gerar o funil agora.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCommit = async () => {
    if (!result) return;
    setCommitting(true);
    setError(null);
    try {
      const payload = {
        ...result.funnelPayload,
        name: funnelName.trim() || result.funnelPayload.name,
        ...(selectedBrand
          ? {
              brandId: selectedBrand.id,
              companyId: selectedBrand.companyId,
            }
          : {}),
      };
      await onImportJson(payload);
      setResult(null);
      setBrief('');
      setFunnelName('');
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar o funil no Canvas.');
    } finally {
      setCommitting(false);
    }
  };

  const previewNodes = result?.funnelPayload.nodes ?? [];
  const previewEdges = result?.funnelPayload.edges ?? [];
  const previewZones = result?.funnelPayload.zones ?? [];

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={() => {
        if (!generating && !committing) onClose();
      }}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#09090B] text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                Criar funil com IA
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {result
                  ? 'Revise o mapa desenhado antes de abrir no Canvas.'
                  : 'Descreva o que você precisa e a IA monta etapas, conexões, fases e regras.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={generating || committing}
            aria-label="Fechar"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-40 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-rose-800">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!result ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nome do funil (opcional)
                  </label>
                  <input
                    type="text"
                    value={funnelName}
                    onChange={(e) => setFunnelName(e.target.value)}
                    disabled={generating}
                    placeholder="Ex: Perpétuo Q1 · Mentoria Pro"
                    className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Marca / contexto (opcional)
                  </label>
                  <select
                    value={brandId}
                    onChange={(e) => setBrandId(e.target.value)}
                    disabled={generating || brands.length === 0}
                    className="w-full px-3 py-2 text-xs text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 disabled:bg-slate-50 disabled:text-slate-400"
                  >
                    <option value="">
                      {brands.length === 0 ? 'Nenhuma marca cadastrada' : 'Sem marca específica'}
                    </option>
                    {brands.map((b) => {
                      const compName = companyNameById.get(b.companyId);
                      return (
                        <option key={b.id} value={b.id}>
                          {compName ? `${b.name} · ${compName}` : b.name}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nível de detalhe da geração por IA
                  </span>
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                    <button
                      type="button"
                      disabled={generating}
                      onClick={() => setDetailLevel('standard')}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer whitespace-nowrap ${
                        detailLevel === 'standard'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Padrão (enxuto)
                    </button>
                    <button
                      type="button"
                      disabled={generating}
                      onClick={() => setDetailLevel('deep')}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer whitespace-nowrap ${
                        detailLevel === 'deep'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      Enterprise (sem compressão)
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <span className="block text-[11px] font-medium text-slate-600 mb-1.5">
                  Modelos rápidos para começar
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {STARTER_PROMPTS.map((starter) => (
                    <button
                      key={starter.label}
                      type="button"
                      disabled={generating}
                      onClick={() => {
                        setBrief(starter.brief);
                        if (!funnelName.trim()) setFunnelName(starter.name);
                        setError(null);
                      }}
                      className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      {starter.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  O que você quer que tenha no funil?
                </label>
                <textarea
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                  disabled={generating}
                  rows={7}
                  placeholder="Ex: Quero tráfego no Meta Ads e Google Search levando para uma VSL de um curso de R$ 297, checkout Pix/Cartão com order bump, upsell e recuperação automática no WhatsApp para quem gerou Pix e não pagou..."
                  className="w-full px-3.5 py-2.5 text-xs leading-relaxed text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/10 focus:border-slate-400 resize-y"
                />
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Dica: mencione canais de entrada, oferta/ticket, ramificações de recuperação (WhatsApp, e-mail, Pix) e regras de passagem entre fases.
                  {selectedBrand ? ` Os produtos e playbooks da marca "${selectedBrand.name}" serão enviados como contexto.` : ''}
                </p>
              </div>

              {generating && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs text-slate-700">
                    <Loader2 className="w-4 h-4 animate-spin text-slate-900 shrink-0" />
                    <span>Montando etapas, conexões, fases e layout sem sobreposição…</span>
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                    {elapsedSec}s
                  </span>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 truncate">
                    {funnelName.trim() || result.funnelPayload.name}
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                    {result.summary}
                  </p>
                </div>
                <div className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap shrink-0">
                  {previewNodes.length} etapas · {previewZones.length} fases · {previewEdges.length} conexões ·{' '}
                  {result.stats.rulesPreservedCount} com regras
                </div>
              </div>

              <FunnelMiniMapPreview
                nodes={previewNodes}
                edges={previewEdges}
                zones={previewZones}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-0.5 bg-slate-500 rounded-full" /> Fluxo principal
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-0.5 bg-emerald-500 rounded-full" /> Avanço / conversão
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-0.5 bg-amber-500 rounded-full" /> Recuperação
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-0.5 bg-rose-500 rounded-full" /> Perda / saída
                  </span>
                </div>
                {previewZones.length > 0 && (
                  <span className="truncate max-w-md">
                    Fases: {previewZones.map((z) => z.label).join(' · ')}
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {!result ? (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={generating}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-40"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating || brief.trim().length < 5}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#09090B] hover:bg-[#1e293b] disabled:opacity-45 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Gerando funil…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Gerar prévia do funil
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setResult(null)}
                  disabled={generating || committing}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Ajustar pedido
                </button>
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={generating || committing}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45"
                >
                  {generating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  Gerar novamente
                </button>
              </div>
              <button
                type="button"
                onClick={handleCommit}
                disabled={committing || generating || previewNodes.length === 0}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#09090B] hover:bg-[#1e293b] disabled:opacity-45 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {committing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Salvando…
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Criar no Canvas
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
