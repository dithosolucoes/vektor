import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type WheelEvent } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  FileCode2,
  FileDown,
  FileText,
  Layers,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  computeSmartEdgeGeometry,
  getNodeDefaultDimensions,
} from '../shared/funnelMath.ts';
import {
  buildPresentationBlueprint,
  formatMoney,
} from '../shared/presentationReport.ts';
import {
  pluralizePt,
  type BrainItem,
  type BrainTask,
} from '../shared/brainTypes.ts';
import {
  VALUE_LADDER_ROLE_LABELS,
  type BrandRecord,
  type Funnel,
  type FunnelAssetRecord,
  type ProductRecord,
} from '../shared/types.ts';
import { exportPresentationHtml, exportPresentationPdf } from '../lib/presentationExport.ts';
import { fetchFunnelAssets, formatBytes, getFunnelAssetUrl } from '../lib/funnelAssetsApi.ts';
import { NodeCardBody } from './NodeCardBody.tsx';
import { NodeCoverMediaStrip } from './NodeAssetsPanel.tsx';
import { AssetPreviewModal } from './AssetPreviewModal.tsx';

interface PresentationModalProps {
  funnel: Funnel;
  brand?: BrandRecord;
  products: ProductRecord[];
  brainItems?: BrainItem[];
  brainTasks?: BrainTask[];
  allFunnels?: Funnel[];
  onOpenShareModal?: () => void;
  onClose: () => void;
}

const ZONE_BG: Record<string, string> = {
  slate: 'bg-slate-100/70 border-slate-300/70 text-slate-600',
  blue: 'bg-blue-50/70 border-blue-200/80 text-blue-700',
  emerald: 'bg-emerald-50/70 border-emerald-200/80 text-emerald-700',
  amber: 'bg-amber-50/70 border-amber-200/80 text-amber-700',
  indigo: 'bg-indigo-50/70 border-indigo-200/80 text-indigo-700',
};

export function PresentationModal({
  funnel,
  brand,
  products,
  brainItems = [],
  brainTasks = [],
  allFunnels = [],
  onOpenShareModal,
  onClose,
}: PresentationModalProps) {
  const [copied, setCopied] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfDone, setPdfDone] = useState(false);
  const [htmlBusy, setHtmlBusy] = useState(false);
  const [htmlDone, setHtmlDone] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [showInsightsDrawer, setShowInsightsDrawer] = useState(true);
  const [showEconomics, setShowEconomics] = useState(true);
  const [showEvidence, setShowEvidence] = useState(true);
  const [includeSubfunnels, setIncludeSubfunnels] = useState(false);
  const [scale, setScale] = useState(0.65);
  const [pan, setPan] = useState({ x: 40, y: 40 });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);
  const [funnelAssets, setFunnelAssets] = useState<FunnelAssetRecord[]>([]);
  const [previewAsset, setPreviewAsset] = useState<FunnelAssetRecord | null>(null);

  useEffect(() => {
    void fetchFunnelAssets(funnel.id).then(setFunnelAssets);
  }, [funnel.id]);

  const report = useMemo(
    () =>
      buildPresentationBlueprint({
        funnel,
        brand,
        products,
        brainItems,
        brainTasks,
        allFunnels,
        includeSubfunnels,
      }),
    [funnel, brand, products, brainItems, brainTasks, allFunnels, includeSubfunnels],
  );

  const fmt = useCallback((v: number) => formatMoney(v, report.currency), [report.currency]);
  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const nodeMap = useMemo(() => new Map(funnel.nodes.map((n) => [n.id, n])), [funnel.nodes]);
  const { bounds } = report.diagram;

  const fitToViewport = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nextScale = Math.max(
      0.22,
      Math.min(1.05, Math.min(rect.width / bounds.width, rect.height / bounds.height) * 0.94),
    );
    const renderedW = bounds.width * nextScale;
    const renderedH = bounds.height * nextScale;
    setScale(nextScale);
    setPan({
      x: (rect.width - renderedW) / 2 - bounds.minX * nextScale,
      y: (rect.height - renderedH) / 2 - bounds.minY * nextScale,
    });
  }, [bounds]);

  const isSideOpen = Boolean(selectedNodeId || showInsightsDrawer);

  useEffect(() => {
    const id = requestAnimationFrame(fitToViewport);
    const timer = setTimeout(fitToViewport, 80);
    const onResize = () => fitToViewport();
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(id);
      clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, [fitToViewport, isSideOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedNodeId) setSelectedNodeId(null);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedNodeId, onClose]);

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const delta = e.deltaY < 0 ? 1.12 : 0.89;
    const nextScale = Math.max(0.2, Math.min(1.6, scale * delta));
    const ratio = nextScale / scale;
    setScale(nextScale);
    setPan((prev) => ({
      x: mx - (mx - prev.x) * ratio,
      y: my - (my - prev.y) * ratio,
    }));
  };

  const handleMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-present-card]')) return;
    dragRef.current = { startX: e.clientX, startY: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d) return;
    setPan({
      x: d.panX + (e.clientX - d.startX),
      y: d.panY + (e.clientY - d.startY),
    });
  };

  const handleMouseUp = () => {
    dragRef.current = null;
  };

  const handleCopyShareLink = async () => {
    if (onOpenShareModal) {
      onOpenShareModal();
      return;
    }
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('present', funnel.id);
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const handleExportPdf = async () => {
    setExportError(null);
    setPdfBusy(true);
    try {
      await exportPresentationPdf(report, worldRef.current);
      setPdfDone(true);
      setTimeout(() => setPdfDone(false), 2500);
    } catch {
      setExportError('Não foi possível gerar o PDF neste navegador.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleExportHtml = async () => {
    setExportError(null);
    setHtmlBusy(true);
    try {
      await exportPresentationHtml(report, worldRef.current);
      setHtmlDone(true);
      setTimeout(() => setHtmlDone(false), 2500);
    } catch {
      setExportError('Não foi possível baixar o arquivo HTML.');
    } finally {
      setHtmlBusy(false);
    }
  };

  const selectedDetail = selectedNodeId ? report.nodeDetails[selectedNodeId] ?? null : null;
  const noop = () => {};

  const healthColorClass =
    report.verdict.health === 'healthy'
      ? 'text-emerald-700'
      : report.verdict.health === 'attention'
        ? 'text-amber-700'
        : 'text-rose-700';

  return (
    <div className="fixed inset-0 z-50 bg-[#F8FAFC] flex flex-col overflow-hidden">
      {/* Executive Header */}
      <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-4 sm:px-5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M4 5h16l-5.5 7.2v5.3l-5 2v-7.3L4 5z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">{funnel.name}</div>
            <div className="text-[11px] text-slate-500 truncate">
              {[brand?.name, report.objectiveLabel, report.context.versionLabel, 'Sem dados pessoais']
                .filter(Boolean)
                .join(' · ')}
            </div>
          </div>
        </div>

        {/* Compact KPI Strip on very wide screens */}
        <div className="hidden 2xl:flex items-center gap-5 px-4 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-mono tabular-nums text-xs shrink-0">
          {report.scorecard.slice(0, 4).map((kpi) => (
            <div key={kpi.label} className="whitespace-nowrap">
              <span className="text-slate-400 mr-1.5 font-sans">{kpi.label}</span>
              <span className="font-semibold text-slate-900">{kpi.value}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {(report.subfunnelsCountAvailable ?? 0) > 0 && (
            <div className="hidden sm:flex items-center bg-slate-100 border border-slate-200 rounded-lg p-0.5 text-[11px] font-medium shrink-0">
              <button
                type="button"
                onClick={() => setIncludeSubfunnels(false)}
                className={`px-2 py-1 rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                  !includeSubfunnels ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Só esta camada
              </button>
              <button
                type="button"
                onClick={() => setIncludeSubfunnels(true)}
                className={`px-2 py-1 rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                  includeSubfunnels ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Incluir subfunis ({report.subfunnelsCountAvailable})
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={pdfBusy}
            title="Baixar apresentação completa em PDF (mapa + blocos)"
            className="px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-60 border border-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            {pdfBusy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
            ) : pdfDone ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            <span className="hidden md:inline">{pdfDone ? 'PDF Baixado' : 'Baixar PDF'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportHtml}
            disabled={htmlBusy}
            title="Baixar página index.html interativa offline"
            className="px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-60 border border-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            {htmlBusy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
            ) : htmlDone ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <FileCode2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden md:inline">{htmlDone ? 'HTML Baixado' : 'Baixar HTML'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyShareLink}
            title={onOpenShareModal ? 'Gerar link isolado de visualização' : 'Copiar link de apresentação'}
            className="px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden lg:inline">
              {copied ? 'Copiado' : onOpenShareModal ? 'Compartilhar' : 'Link'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowInsightsDrawer((v) => !v)}
            className={`px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg border flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              showInsightsDrawer
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Blueprint</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <X className="w-3.5 h-3.5" />
            Sair
          </button>
        </div>
      </header>

      {exportError && (
        <div className="shrink-0 bg-rose-50 border-b border-rose-200 px-4 py-2 text-xs text-rose-700 flex items-center justify-between">
          <span>{exportError}</span>
          <button
            type="button"
            onClick={() => setExportError(null)}
            className="text-rose-700 hover:underline cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Main Rich Read-Only Canvas Stage + Right 8-Block Blueprint Column */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        <div
          ref={stageRef}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className="flex-1 relative overflow-hidden cursor-grab active:cursor-grabbing select-none"
          style={{
            backgroundImage: 'radial-gradient(#cbd5e1 1px, transparent 1px)',
            backgroundSize: '20px 20px',
            backgroundColor: '#F8FAFC',
          }}
        >
          <div
            ref={worldRef}
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
              transformOrigin: '0 0',
              position: 'absolute',
              left: 0,
              top: 0,
              width: 1,
              height: 1,
            }}
          >
            {(funnel.zones ?? []).map((zone) => (
              <div
                key={zone.id}
                style={{
                  position: 'absolute',
                  left: zone.x,
                  top: zone.y,
                  width: zone.width,
                  height: zone.height,
                }}
                className={`rounded-2xl border border-dashed pointer-events-none ${
                  ZONE_BG[zone.color] ?? ZONE_BG.slate
                }`}
              >
                <div className="px-4 py-2 text-xs font-semibold tracking-wider opacity-80">
                  {zone.label}
                </div>
              </div>
            ))}

            {/* Smart Bezier Edges */}
            <svg
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                overflow: 'visible',
                pointerEvents: 'none',
              }}
              width={1}
              height={1}
            >
              <defs>
                <marker id="present-arrow-default" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
                </marker>
                <marker id="present-arrow-positive" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#10B981" />
                </marker>
                <marker id="present-arrow-negative" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#F43F5E" />
                </marker>
                <marker id="present-arrow-recovery" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#D97706" />
                </marker>
              </defs>

              {funnel.edges.map((edge) => {
                const src = nodeMap.get(edge.source);
                const dst = nodeMap.get(edge.target);
                if (!src || !dst) return null;
                const sSize = getNodeDefaultDimensions(src);
                const dSize = getNodeDefaultDimensions(dst);
                const geo = computeSmartEdgeGeometry(
                  src,
                  dst,
                  sSize,
                  dSize,
                  edge.sourcePort,
                  edge.targetPort,
                );
                const kind = edge.edgeKind ?? 'default';
                const stroke =
                  kind === 'positive'
                    ? '#10B981'
                    : kind === 'negative'
                      ? '#F43F5E'
                      : kind === 'recovery'
                        ? '#D97706'
                        : '#94A3B8';
                return (
                  <path
                    key={edge.id}
                    d={geo.pathD}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={2.2}
                    strokeDasharray={kind === 'recovery' ? '6 5' : undefined}
                    markerEnd={`url(#present-arrow-${kind})`}
                  />
                );
              })}
            </svg>

            {/* Real Rich Read-Only Cards */}
            {funnel.nodes.map((node) => {
              const dim = getNodeDefaultDimensions(node);
              const isSelected = selectedNodeId === node.id;
              const linkedProduct = node.productId ? productById.get(node.productId) : undefined;
              const dossierCount =
                (node.dossier?.creatives?.length ?? 0) +
                (node.dossier?.scripts?.length ?? 0) +
                (node.dossier?.testHistory?.length ?? 0);

              return (
                <div
                  key={node.id}
                  data-present-card="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedNodeId(node.id);
                  }}
                  style={{
                    position: 'absolute',
                    left: node.x,
                    top: node.y,
                    width: dim.width,
                  }}
                  className={`rounded-xl bg-white border transition-shadow cursor-pointer ${
                    isSelected
                      ? 'border-blue-600 ring-2 ring-blue-500/20 shadow-md'
                      : 'border-slate-200 hover:border-blue-400 shadow-sm'
                  }`}
                >
                  <div className="pointer-events-none">
                    {(() => {
                      const nodeFiles = funnelAssets.filter((a) => a.nodeId === node.id);
                      const cover =
                        (node.coverAssetId
                          ? nodeFiles.find((a) => a.id === node.coverAssetId)
                          : undefined) ?? nodeFiles.find((a) => a.isCover);
                      return (
                        <NodeCoverMediaStrip coverAsset={cover} assetsCount={nodeFiles.length} />
                      );
                    })()}
                    <NodeCardBody
                      node={node}
                      isEditingTitle={false}
                      editingTitleValue={node.label}
                      onStartEditTitle={noop}
                      onChangeTitleValue={noop}
                      onCommitTitle={noop}
                      onCancelTitle={noop}
                      linkedProductName={linkedProduct?.name}
                      dossierCount={dossierCount}
                    />
                  </div>
                </div>
              );
            })}

            {/* Edge labels rendered above cards so percentages are never clipped */}
            <svg
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                overflow: 'visible',
                pointerEvents: 'none',
                zIndex: 10,
              }}
              width={1}
              height={1}
            >
              {report.diagram.edges.map((edge) => {
                const stroke =
                  edge.kind === 'positive'
                    ? '#047857'
                    : edge.kind === 'negative'
                      ? '#E11D48'
                      : edge.kind === 'recovery'
                        ? '#B45309'
                        : '#334155';
                const labelText = `${edge.conversionRate.toFixed(0)}%${
                  edge.volume > 0 ? ` · ${edge.volume.toLocaleString('pt-BR')}` : ''
                }`;
                const boxW = Math.max(54, labelText.length * 6.4 + 14);
                return (
                  <g key={`lbl-${edge.id}`} transform={`translate(${edge.midX}, ${edge.midY})`}>
                    <rect
                      x={-boxW / 2}
                      y={-11}
                      width={boxW}
                      height={22}
                      rx={6}
                      fill="#FFFFFF"
                      stroke="#CBD5E1"
                      strokeWidth={1}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize="10.5"
                      fontWeight="600"
                      fill={stroke}
                      fontFamily="JetBrains Mono, ui-monospace, monospace"
                    >
                      {labelText}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Floating Read-Only Zoom Controls */}
          <div className="absolute bottom-4 left-4 bg-white border border-slate-200 rounded-lg px-2 py-1 flex items-center gap-1 shadow-sm">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.2, s * 0.85))}
              title="Diminuir zoom"
              className="p-1.5 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono tabular-nums text-slate-700 px-1.5 min-w-[44px] text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(1.6, s * 1.15))}
              title="Aumentar zoom"
              className="p-1.5 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-slate-200 mx-0.5" />
            <button
              type="button"
              onClick={fitToViewport}
              title="Enquadrar funil inteiro"
              className="px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 rounded flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Maximize2 className="w-3 h-3" />
              Ajustar
            </button>
            <button
              type="button"
              onClick={() => {
                setScale(1);
                setPan({ x: 60, y: 60 });
              }}
              title="Zoom 100%"
              className="p-1.5 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="absolute top-3 left-4 bg-white/95 border border-slate-200 rounded-lg px-3 py-1.5 text-[11px] text-slate-600 font-medium">
            {pluralizePt(funnel.nodes.length, 'etapa', 'etapas')} ·{' '}
            {pluralizePt(funnel.edges.length, 'conexão', 'conexões')} · Clique em qualquer card para consultar
          </div>
        </div>

        {/* Right Executive Blueprint Column (All 8 Universal Blocks, Open by Default) */}
        {(selectedDetail || showInsightsDrawer) && (
          <aside className="w-full sm:w-[400px] xl:w-[428px] shrink-0 bg-white border-l border-slate-200 flex flex-col overflow-hidden absolute sm:relative inset-y-0 right-0 z-20">
            <div className="h-12 shrink-0 px-4 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70">
              <div className="text-xs font-semibold text-slate-900 truncate flex items-center gap-2">
                {selectedDetail ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setSelectedNodeId(null)}
                      title="Voltar ao Blueprint Executivo"
                      className="p-1 -ml-1 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded cursor-pointer shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <Layers className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span className="truncate">{selectedDetail.label}</span>
                  </>
                ) : (
                  <>
                    <TrendingUp className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span>Blueprint Executivo · 8 Blocos</span>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (selectedDetail) setSelectedNodeId(null);
                  else setShowInsightsDrawer(false);
                }}
                title={selectedDetail ? 'Fechar detalhe da etapa' : 'Ocultar coluna lateral'}
                className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
              {selectedDetail ? (
                <>
                  <div className="text-[11px] text-slate-500">
                    {selectedDetail.categoryLabel}
                    {selectedDetail.productName ? ` · ${selectedDetail.productName}` : ''}
                    {selectedDetail.productRoleLabel ? ` (${selectedDetail.productRoleLabel})` : ''}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <div className="text-[11px] text-slate-500">Volume</div>
                      <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                        {selectedDetail.visitors.toLocaleString('pt-BR')}
                      </div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <div className="text-[11px] text-slate-500">Conversão</div>
                      <div className="text-sm font-semibold font-mono tabular-nums text-blue-700 mt-0.5">
                        {selectedDetail.conversionRate.toFixed(1)}%
                      </div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <div className="text-[11px] text-slate-500">Receita</div>
                      <div className="text-sm font-semibold font-mono tabular-nums text-emerald-700 mt-0.5">
                        {fmt(selectedDetail.revenue)}
                      </div>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                      <div className="text-[11px] text-slate-500">Custo</div>
                      <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                        {fmt(selectedDetail.cost)}
                      </div>
                    </div>
                  </div>

                  {selectedDetail.pageUrl && (
                    <div className="border-t border-slate-100 pt-3">
                      <div className="text-[11px] font-semibold text-slate-500 mb-1">Página</div>
                      <div className="text-[11px] text-blue-700 break-all">{selectedDetail.pageUrl}</div>
                    </div>
                  )}

                  {(() => {
                    const nodeFiles = funnelAssets.filter((a) => a.nodeId === selectedDetail.id);
                    if (nodeFiles.length === 0) return null;
                    return (
                      <div className="border-t border-slate-100 pt-3 space-y-1.5">
                        <div className="text-[11px] font-semibold text-slate-500">
                          Mídia &amp; Arquivos ({nodeFiles.length})
                        </div>
                        {nodeFiles.map((a) => (
                          <div
                            key={a.id}
                            className="bg-slate-50 border border-slate-200 rounded-lg p-2 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 truncate">{a.originalName}</div>
                              <div className="text-[10px] font-mono tabular-nums text-slate-400">
                                {formatBytes(a.sizeBytes)}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setPreviewAsset(a)}
                                className="text-[11px] font-medium text-blue-600 hover:underline cursor-pointer"
                              >
                                Abrir
                              </button>
                              <a
                                href={getFunnelAssetUrl(funnel.id, a.id, true)}
                                download={a.originalName}
                                className="text-[11px] font-medium text-slate-600 hover:underline"
                              >
                                Baixar
                              </a>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })()}

                  {selectedDetail.creatives.length > 0 && (
                    <div className="border-t border-slate-100 pt-3 space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-500">
                        Criativos ({selectedDetail.creatives.length})
                      </div>
                      {selectedDetail.creatives.map((c) => (
                        <div key={c.id} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                          <div className="font-medium text-slate-900">{c.name}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{c.hook}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedDetail.scripts.length > 0 && (
                    <div className="border-t border-slate-100 pt-3 space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-500">
                        Scripts ({selectedDetail.scripts.length})
                      </div>
                      {selectedDetail.scripts.map((s) => (
                        <div key={s.id} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                          <div className="font-medium text-slate-900">{s.title}</div>
                          <div className="text-[11px] text-slate-600 mt-0.5 whitespace-pre-wrap line-clamp-5">
                            {s.content}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedDetail.brainNotes.length > 0 && (
                    <div className="border-t border-slate-100 pt-3 space-y-2">
                      <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                        <FileText className="w-3 h-3" />
                        Cérebro Conectado ({selectedDetail.brainNotes.length})
                      </div>
                      {selectedDetail.brainNotes.map((item) => (
                        <div key={item.id} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                          <div className="text-[10px] text-slate-500">
                            {item.kindLabel} · {item.statusLabel}
                          </div>
                          <div className="font-semibold text-slate-900 mt-0.5">{item.title}</div>
                          {item.summary && (
                            <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-3">
                              {item.summary}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedDetail.tasks.length > 0 && (
                    <div className="border-t border-slate-100 pt-3 space-y-1">
                      <div className="text-[11px] font-semibold text-slate-500">
                        Tarefas da Etapa ({selectedDetail.tasks.length})
                      </div>
                      {selectedDetail.tasks.map((t) => (
                        <div key={t.id} className="flex items-center justify-between gap-2 py-1.5 border-b border-slate-100 last:border-0">
                          <span className="text-slate-800 truncate">{t.title}</span>
                          <span className="text-[10px] text-slate-500 shrink-0">{t.statusLabel}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {/* 1. Contexto & Confiabilidade */}
                  <section className="space-y-1.5">
                    <h3 className="text-[11px] font-semibold text-slate-500">
                      01. Contexto &amp; Confiabilidade
                    </h3>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1 text-[11px] text-slate-600">
                      <div className="font-medium text-slate-900">
                        {report.objectiveLabel} · {report.categoryLabel}
                      </div>
                      <div>
                        {report.context.versionLabel} · {report.context.modeLabel} · Atualizado{' '}
                        {report.context.updatedAtLabel}
                      </div>
                      <div className="font-mono tabular-nums text-[10.5px] text-slate-500">
                        {pluralizePt(report.context.dedupedEvents, 'evento único', 'eventos únicos')}
                        {report.context.attributionCoveragePct !== null
                          ? ` · ${report.context.attributionCoveragePct}% atribuídos`
                          : ' · Sem trilha de eventos'}
                        {' · Zero PII'}
                      </div>
                    </div>
                  </section>

                  {/* 2. Veredito Executivo */}
                  <section className="border-t border-slate-100 pt-3.5 space-y-1.5">
                    <h3 className="text-[11px] font-semibold text-slate-500">
                      02. Veredito Executivo
                    </h3>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
                      <div className={`text-xs font-semibold ${healthColorClass}`}>
                        {report.verdict.healthLabel} — {report.verdict.healthReason}
                      </div>
                      <div className="space-y-1 text-[11.5px] leading-relaxed text-slate-700">
                        {report.verdict.narrativeLines.map((line, i) => (
                          <p key={i}>{line}</p>
                        ))}
                      </div>
                    </div>
                  </section>

                  {/* 3. Placar Principal Adaptativo */}
                  <section className="border-t border-slate-100 pt-3.5 space-y-2">
                    <h3 className="text-[11px] font-semibold text-slate-500">
                      03. Placar Principal
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      {report.scorecard.map((card) => {
                        const tone =
                          card.tone === 'positive'
                            ? 'text-emerald-700'
                            : card.tone === 'warning'
                              ? 'text-amber-700'
                              : card.tone === 'danger'
                                ? 'text-rose-700'
                                : 'text-slate-900';
                        return (
                          <div key={card.label} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                            <div className="text-[10.5px] text-slate-500">{card.label}</div>
                            <div className={`text-[15px] font-semibold font-mono tabular-nums mt-0.5 ${tone}`}>
                              {card.value}
                            </div>
                            <div className="text-[10px] font-mono tabular-nums text-slate-500 mt-0.5">
                              {card.helper}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* 4. Fluxo em Cascata & Camadas */}
                  <section className="border-t border-slate-100 pt-3.5 space-y-2.5">
                    <h3 className="text-[11px] font-semibold text-slate-500">
                      04. Fluxo &amp; Camadas de Resultado
                    </h3>
                    <div className="space-y-2.5">
                      {report.layers.map((layer) => {
                        const barColor =
                          layer.key === 'recovery'
                            ? 'bg-amber-500'
                            : layer.key === 'expansion'
                              ? 'bg-emerald-600'
                              : 'bg-blue-600';
                        return (
                          <div key={layer.key} className="space-y-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-medium text-slate-900">{layer.label}</span>
                              <span className="font-mono tabular-nums text-[11px] text-slate-700 whitespace-nowrap">
                                <span className="font-semibold text-slate-900">
                                  {report.objectiveType === 'revenue'
                                    ? fmt(layer.revenue)
                                    : `${layer.volume.toLocaleString('pt-BR')} un.`}
                                </span>{' '}
                                · {layer.sharePct.toFixed(1)}%
                              </span>
                            </div>
                            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${barColor}`}
                                style={{ width: `${Math.max(3, Math.min(100, layer.sharePct))}%` }}
                              />
                            </div>
                            <div className="text-[10px] text-slate-500">{layer.description}</div>
                          </div>
                        );
                      })}
                    </div>

                    {report.waterfall.length > 0 && (
                      <div className="pt-1 overflow-x-auto">
                        <table className="w-full text-[11px]">
                          <thead>
                            <tr className="text-slate-400 border-b border-slate-200">
                              <th className="text-left font-medium py-1">Etapa</th>
                              <th className="text-right font-medium py-1">Vol.</th>
                              <th className="text-right font-medium py-1">Passo</th>
                              <th className="text-right font-medium py-1">Acum.</th>
                            </tr>
                          </thead>
                          <tbody className="font-mono tabular-nums">
                            {report.waterfall.slice(0, 8).map((step) => (
                              <tr key={step.nodeId} className="border-b border-slate-100 last:border-0">
                                <td className="font-sans text-slate-800 py-1.5 pr-2 truncate max-w-[175px]">
                                  {step.label}
                                </td>
                                <td className="text-right text-slate-700 py-1.5 whitespace-nowrap">
                                  {step.visitors.toLocaleString('pt-BR')}
                                </td>
                                <td className="text-right text-slate-600 py-1.5 whitespace-nowrap">
                                  {step.stepRate.toFixed(1)}%
                                </td>
                                <td className="text-right text-slate-500 py-1.5 whitespace-nowrap">
                                  {step.cumulativeRate.toFixed(1)}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {/* 5. Desempenho por Origem */}
                  <section className="border-t border-slate-100 pt-3.5 space-y-2">
                    <h3 className="text-[11px] font-semibold text-slate-500">
                      05. Desempenho por Origem
                    </h3>
                    {report.channels.length === 0 ? (
                      <div className="text-slate-400">Sem fontes de entrada registradas ainda.</div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-[11px]">
                          <thead>
                            <tr className="text-slate-400 border-b border-slate-200">
                              <th className="text-left font-medium py-1">Origem</th>
                              <th className="text-right font-medium py-1">Entr.</th>
                              <th className="text-right font-medium py-1">Receita</th>
                              <th className="text-right font-medium py-1">ROAS</th>
                            </tr>
                          </thead>
                          <tbody className="font-mono tabular-nums">
                            {report.channels.map((ch) => (
                              <tr key={ch.nodeId} className="border-b border-slate-100 last:border-0">
                                <td className="font-sans text-slate-800 py-1.5 pr-2 truncate max-w-[140px]">
                                  {ch.label}
                                </td>
                                <td className="text-right text-slate-700 py-1.5 whitespace-nowrap">
                                  {ch.visitors.toLocaleString('pt-BR')}
                                </td>
                                <td className="text-right text-slate-700 py-1.5 whitespace-nowrap">
                                  {fmt(ch.attributedRevenue)}
                                </td>
                                <td
                                  className={`text-right font-semibold py-1.5 whitespace-nowrap ${
                                    ch.roas >= 2 ? 'text-emerald-700' : 'text-slate-900'
                                  }`}
                                >
                                  {ch.roas.toFixed(2)}x
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {/* 6. Top 3 Alavancas & Alertas */}
                  <section className="border-t border-slate-100 pt-3.5 space-y-2">
                    <h3 className="text-[11px] font-semibold text-slate-500">
                      06. Top 3 Alavancas &amp; Alertas
                    </h3>
                    {report.levers.length === 0 ? (
                      <div className="text-slate-400">Nenhum gargalo com ganho adicional estimado.</div>
                    ) : (
                      <div className="space-y-2">
                        {report.levers.map((lever, idx) => (
                          <div key={lever.edgeId} className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                            <div className="font-medium text-slate-900">
                              {idx + 1}. {lever.fromLabel} → {lever.toLabel}
                            </div>
                            <div className="flex items-center justify-between mt-1 font-mono tabular-nums gap-2">
                              <span className="text-[10px] text-slate-500">
                                {lever.currentRate.toFixed(1)}% → {lever.targetRate.toFixed(1)}% ({lever.sourceVolume.toLocaleString('pt-BR')} leads)
                              </span>
                              <span className="font-semibold text-emerald-700 whitespace-nowrap">
                                +{fmt(lever.estimatedRevenueLift)}/mês
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {report.alerts.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {report.alerts.map((a) => (
                          <div key={a.id} className="text-[11px] text-slate-600 leading-snug">
                            <span
                              className={`font-semibold ${
                                a.severity === 'critical'
                                  ? 'text-rose-700'
                                  : a.severity === 'warning'
                                    ? 'text-amber-700'
                                    : 'text-slate-800'
                              }`}
                            >
                              {a.title}:
                            </span>{' '}
                            {a.detail}
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* 7. Economia da Estrutura & Capacidade (Collapsible) */}
                  <section className="border-t border-slate-100 pt-3.5">
                    <button
                      type="button"
                      onClick={() => setShowEconomics((v) => !v)}
                      className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <span>07. Economia da Estrutura &amp; Capacidade</span>
                      {showEconomics ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {showEconomics && (
                      <div className="mt-2.5 space-y-2.5">
                        {report.unitEconomics.tiers.length === 0 ? (
                          <div className="text-slate-400">Sem receita por nível registrada ainda.</div>
                        ) : (
                          report.unitEconomics.tiers.map((tier) => (
                            <div key={tier.role} className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <div>
                                  <div className="font-medium text-slate-900">
                                    {VALUE_LADDER_ROLE_LABELS[
                                      tier.role as keyof typeof VALUE_LADDER_ROLE_LABELS
                                    ] ?? tier.role}
                                  </div>
                                  <div className="text-[10px] font-mono tabular-nums text-slate-400">
                                    {pluralizePt(tier.salesCount, 'venda', 'vendas')} · {tier.sharePct.toFixed(1)}%
                                  </div>
                                </div>
                                <div className="text-right font-mono tabular-nums">
                                  <div className="font-semibold text-slate-900">{fmt(tier.revenue)}</div>
                                  <div className="text-[10px] text-emerald-700">líq. {fmt(tier.netRevenue)}</div>
                                </div>
                              </div>
                              <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-blue-600 rounded-full"
                                  style={{ width: `${Math.max(4, Math.min(100, tier.sharePct))}%` }}
                                />
                              </div>
                            </div>
                          ))
                        )}
                        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 font-mono tabular-nums text-[10.5px] text-slate-600">
                          {report.capacity.dailyTraffic.toLocaleString('pt-BR')} entradas/dia ·{' '}
                          {report.capacity.dailyLeads.toLocaleString('pt-BR')} leads/dia ·{' '}
                          {report.capacity.hotLeadsCount} quentes ativos · Cap. sugerida:{' '}
                          {pluralizePt(report.capacity.suggestedHandlers, 'atendente', 'atendentes')}
                        </div>
                      </div>
                    )}
                  </section>

                  {/* 8. Experimentos, Decisões & Próximos Passos (Collapsible) */}
                  <section className="border-t border-slate-100 pt-3.5 pb-2">
                    <button
                      type="button"
                      onClick={() => setShowEvidence((v) => !v)}
                      className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <span>08. Experimentos, Decisões &amp; Próximos Passos</span>
                      {showEvidence ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {showEvidence && (
                      <div className="mt-2.5 space-y-2.5">
                        {report.experiments.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="text-[10.5px] font-medium text-slate-500">Experimentos A/B</div>
                            {report.experiments.slice(0, 4).map((ex) => (
                              <div key={ex.id} className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                                <div className="font-medium text-slate-900">{ex.name}</div>
                                <div className="text-[10px] font-mono tabular-nums text-slate-500 mt-0.5">
                                  {ex.hasStats
                                    ? `Conf. ${ex.confidencePct.toFixed(0)}% · Amostra ${ex.sampleProgressPct.toFixed(0)}% · ${
                                        ex.winner === 'inconclusive'
                                          ? 'Inconclusivo'
                                          : `Vencedor ${ex.winner}`
                                      }`
                                    : `Lift esperado +${ex.relativeLiftPct.toFixed(1)}%`}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {report.decisionsAndLearnings.length > 0 && (
                          <div className="space-y-1">
                            <div className="text-[10.5px] font-medium text-slate-500">
                              Decisões &amp; Aprendizados
                            </div>
                            {report.decisionsAndLearnings.map((item) => (
                              <div key={item.id} className="py-1 border-b border-slate-100 last:border-0">
                                <span className="font-medium text-slate-800">{item.title}</span>{' '}
                                <span className="text-[10px] text-slate-500">
                                  · {item.kindLabel} · {item.statusLabel}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {report.openTasks.length > 0 && (
                          <div className="space-y-1">
                            <div className="text-[10.5px] font-medium text-slate-500">Próximas Ações</div>
                            {report.openTasks.map((t) => (
                              <div
                                key={t.id}
                                className="flex items-center justify-between gap-2 py-1 border-b border-slate-100 last:border-0"
                              >
                                <span className="text-slate-800 truncate">{t.title}</span>
                                <span className="text-[10px] text-slate-500 shrink-0 whitespace-nowrap">
                                  {t.statusLabel} · {t.dueDate}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {report.experiments.length === 0 &&
                          report.decisionsAndLearnings.length === 0 &&
                          report.openTasks.length === 0 && (
                            <div className="text-slate-400">
                              Sem experimentos, decisões ou tarefas vinculadas a este funil ainda.
                            </div>
                          )}
                      </div>
                    )}
                  </section>

                  {report.includeSubfunnels && report.subfunnels && report.subfunnels.length > 0 && (
                    <section className="pt-3 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-indigo-900">
                        <span className="flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-indigo-600" />
                          9. Camadas Internas ({report.subfunnels.length})
                        </span>
                      </div>
                      <div className="space-y-1.5 text-[11px]">
                        {report.subfunnels.map((sf) => (
                          <div
                            key={sf.id}
                            style={{ marginLeft: `${Math.min(20, (sf.depth - 1) * 8)}px` }}
                            className="bg-indigo-50/50 border border-indigo-100 rounded-lg p-2 space-y-0.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900 truncate">
                                N{sf.depth} · {sf.name}
                              </span>
                              <span className="font-mono text-[10px] text-indigo-700 shrink-0">
                                {sf.nodesCount} nós
                              </span>
                            </div>
                            <div className="text-[10px] font-mono tabular-nums text-slate-600">
                              {sf.ownerEntityLabel} · {sf.conversionRate}% · {fmt(sf.revenue)} · ROAS {sf.roas}x
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}
            </div>
          </aside>
        )}
      </div>

      {previewAsset && (
        <AssetPreviewModal asset={previewAsset} onClose={() => setPreviewAsset(null)} />
      )}
    </div>
  );
}
