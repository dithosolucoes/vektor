import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Code2,
  GitMerge,
  Layers,
  Link2,
  Maximize2,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Unlink,
  X,
} from 'lucide-react';
import {
  computeChildFunnelRollup,
  computeFunnelDepth,
  computeInheritedContext,
  detectNodeRollupDivergence,
  getFunnelAncestors,
} from '../shared/fractalFunnel';
import {
  computeSmartEdgeGeometry,
  formatCurrencyBRL,
  formatNumberBR,
} from '../shared/funnelMath';
import {
  FUNNEL_OWNER_ENTITY_LABELS,
  type BrandRecord,
  type CompanyRecord,
  type Funnel,
  type FunnelNode,
  type FunnelOwnerEntityType,
  type ProductRecord,
} from '../shared/types';
import { getNodeCardHeight, getNodeCardWidth, NodeCardBody } from './NodeCardBody';

interface SubfunnelQuickModalProps {
  /** Stack of funnel IDs currently opened inside the quick-view popup (supports unlimited depth!). */
  initialFunnelId: string;
  allFunnels: Funnel[];
  companies: CompanyRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
  /** Optional parent node context for roll-up sync & divergence warning. */
  parentContext?: {
    parentFunnelId: string;
    nodeId?: string;
    ownerEntityType: FunnelOwnerEntityType;
    ownerEntityId: string;
    ownerEntityLabel: string;
  };
  onClose: () => void;
  onOpenFullscreen: (funnelId: string) => void;
  onOpenJsonFeeder: (targetFunnelId: string, label: string) => void;
  onCreateChildForNode: (
    parentFunnelId: string,
    node: FunnelNode,
  ) => Promise<Funnel | null>;
  onSyncRollup?: (parentFunnelId: string, nodeId: string) => Promise<void>;
  onUnlinkParent?: () => Promise<void>;
  onRefreshFunnels?: () => Promise<void>;
}

export function SubfunnelQuickModal({
  initialFunnelId,
  allFunnels,
  companies,
  brands,
  products,
  parentContext,
  onClose,
  onOpenFullscreen,
  onOpenJsonFeeder,
  onCreateChildForNode,
  onSyncRollup,
  onUnlinkParent,
}: SubfunnelQuickModalProps) {
  const [stack, setStack] = useState<string[]>([initialFunnelId]);
  const [zoom, setZoom] = useState(0.72);
  const [pan, setPan] = useState({ x: 36, y: 36 });
  const [draggingPan, setDraggingPan] = useState<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeFunnelId = stack[stack.length - 1];
  const funnel = useMemo(
    () => allFunnels.find((f) => f.id === activeFunnelId) ?? null,
    [allFunnels, activeFunnelId],
  );

  const rollup = useMemo(
    () => (funnel ? computeChildFunnelRollup(funnel) : null),
    [funnel],
  );

  const inheritedContext = useMemo(
    () => (funnel ? computeInheritedContext(funnel, allFunnels, companies, brands, products) : null),
    [funnel, allFunnels, companies, brands, products],
  );

  const ancestors = useMemo(
    () =>
      funnel
        ? getFunnelAncestors(allFunnels, funnel.id, companies, brands, products)
        : [],
    [allFunnels, funnel, companies, brands, products],
  );

  const depth = useMemo(
    () => (funnel ? computeFunnelDepth(allFunnels, funnel.id) : 0),
    [allFunnels, funnel],
  );

  const divergence = useMemo(() => {
    if (!parentContext?.nodeId || !funnel || stack.length > 1) return null;
    const parentFunnel = allFunnels.find((f) => f.id === parentContext.parentFunnelId);
    const node = parentFunnel?.nodes.find((n) => n.id === parentContext.nodeId);
    if (!node) return null;
    return detectNodeRollupDivergence(node, funnel);
  }, [parentContext, funnel, allFunnels, stack.length]);

  const selectedNode = useMemo(
    () => funnel?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [funnel, selectedNodeId],
  );

  if (!funnel || !rollup) return null;

  const nodesById = new Map(funnel.nodes.map((n) => [n.id, n]));
  const canvasWidth = Math.max(
    1400,
    ...funnel.nodes.map((n) => n.x + getNodeCardWidth(n) + 220),
  );
  const canvasHeight = Math.max(
    800,
    ...funnel.nodes.map((n) => n.y + getNodeCardHeight(n) + 220),
  );

  const handleDrillIntoChild = (childId: string) => {
    if (stack.includes(childId)) return; // anti-loop
    setSelectedNodeId(null);
    setStack((prev) => [...prev, childId]);
    setPan({ x: 36, y: 36 });
  };

  const handleGoBack = () => {
    if (stack.length <= 1) return;
    setSelectedNodeId(null);
    setStack((prev) => prev.slice(0, -1));
    setPan({ x: 36, y: 36 });
  };

  const handleCreateOrOpenNodeChild = async (node: FunnelNode) => {
    if (node.childFunnelId && allFunnels.some((f) => f.id === node.childFunnelId)) {
      handleDrillIntoChild(node.childFunnelId);
      return;
    }
    setBusy(true);
    try {
      const created = await onCreateChildForNode(funnel.id, node);
      if (created) {
        handleDrillIntoChild(created.id);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleFitView = () => {
    if (funnel.nodes.length === 0) return;
    const minX = Math.min(...funnel.nodes.map((n) => n.x));
    const minY = Math.min(...funnel.nodes.map((n) => n.y));
    const maxX = Math.max(...funnel.nodes.map((n) => n.x + getNodeCardWidth(n)));
    const maxY = Math.max(...funnel.nodes.map((n) => n.y + getNodeCardHeight(n)));
    const w = Math.max(300, maxX - minX);
    const h = Math.max(200, maxY - minY);
    const nextZoom = Math.max(0.35, Math.min(1.0, Math.min(820 / w, 470 / h)));
    setZoom(Number(nextZoom.toFixed(2)));
    setPan({ x: 32 - minX * nextZoom, y: 32 - minY * nextZoom });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl shadow-2xl w-full max-w-6xl h-[86vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar with Breadcrumb & Actions */}
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-white shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            {stack.length > 1 && (
              <button
                type="button"
                onClick={handleGoBack}
                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
                title="Voltar para camada anterior"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            )}
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1 text-[10.5px] text-slate-500 overflow-x-auto whitespace-nowrap">
                {ancestors.map((step, i) => (
                  <span key={`${step.kind}-${step.id}-${i}`} className="inline-flex items-center gap-1">
                    {i > 0 && <ChevronRight className="w-3 h-3 text-slate-300" />}
                    <span
                      className={
                        i === ancestors.length - 1
                          ? 'text-indigo-700 font-semibold'
                          : 'text-slate-500'
                      }
                    >
                      {step.name}
                    </span>
                  </span>
                ))}
                {funnel.ownerEntityType && (
                  <span className="ml-1 text-[10px] font-medium text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded">
                    Camada {depth} · {FUNNEL_OWNER_ENTITY_LABELS[funnel.ownerEntityType]}
                  </span>
                )}
              </div>
              <h2 className="text-sm font-bold text-slate-900 truncate">{funnel.name}</h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenJsonFeeder(funnel.id, funnel.name)}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
              title="Alimentar JSON nesta camada"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">JSON da Camada</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenFullscreen(funnel.id);
              }}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Abrir em Tela Cheia</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Roll-up KPI & Divergence Strip */}
        <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
            <div>
              <span className="text-[10px] font-sans text-slate-400 mr-1.5">Entrada</span>
              <span className="font-semibold text-slate-900">{formatNumberBR(rollup.visitors)}</span>
            </div>
            <div>
              <span className="text-[10px] font-sans text-slate-400 mr-1.5">Conv.</span>
              <span className="font-semibold text-blue-600">{rollup.conversionRate}%</span>
            </div>
            <div>
              <span className="text-[10px] font-sans text-slate-400 mr-1.5">Receita</span>
              <span className="font-semibold text-emerald-600">{formatCurrencyBRL(rollup.revenue)}</span>
            </div>
            <div>
              <span className="text-[10px] font-sans text-slate-400 mr-1.5">Etapas</span>
              <span className="font-semibold text-slate-700">{rollup.nodesCount}</span>
            </div>
            {depth > 4 && (
              <span className="font-sans text-[11px] text-amber-700 inline-flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                Nível profundo ({depth})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {divergence?.diverges && (
              <span
                className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded inline-flex items-center gap-1"
                title={divergence.reasons.join(' | ')}
              >
                <AlertTriangle className="w-3 h-3" />
                <span>Divergência com o card pai</span>
              </span>
            )}
            {parentContext?.nodeId && onSyncRollup && stack.length === 1 && (
              <button
                type="button"
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onSyncRollup(parentContext.parentFunnelId, parentContext.nodeId!);
                  } finally {
                    setBusy(false);
                  }
                }}
                disabled={busy}
                className="px-2.5 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Sincronizar pro Pai
              </button>
            )}
            {onUnlinkParent && stack.length === 1 && (
              <button
                type="button"
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onUnlinkParent();
                    onClose();
                  } finally {
                    setBusy(false);
                  }
                }}
                disabled={busy}
                className="px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-rose-600 inline-flex items-center gap-1 cursor-pointer"
                title="Desvincular sem excluir este subfunil"
              >
                <Unlink className="w-3 h-3" />
                Desvincular
              </button>
            )}
          </div>
        </div>

        {/* Body: Live Subfunnel Rich Canvas + Right Details Column */}
        <div className="flex-1 min-h-0 flex">
          <div
            className="flex-1 relative overflow-hidden funnel-dot-grid select-none cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              if ((e.target as HTMLElement).closest('[data-sub-card="true"]')) return;
              setDraggingPan({
                startX: e.clientX,
                startY: e.clientY,
                origX: pan.x,
                origY: pan.y,
              });
            }}
            onPointerMove={(e) => {
              if (!draggingPan) return;
              setPan({
                x: draggingPan.origX + (e.clientX - draggingPan.startX),
                y: draggingPan.origY + (e.clientY - draggingPan.startY),
              });
            }}
            onPointerUp={() => setDraggingPan(null)}
            onPointerLeave={() => setDraggingPan(null)}
          >
            <div
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                transformOrigin: '0 0',
                width: `${canvasWidth}px`,
                height: `${canvasHeight}px`,
                position: 'relative',
              }}
            >
              {/* Edges */}
              <svg
                width={canvasWidth}
                height={canvasHeight}
                className="absolute inset-0 pointer-events-none"
                style={{ overflow: 'visible' }}
              >
                {funnel.edges.map((edge) => {
                  const s = nodesById.get(edge.source);
                  const t = nodesById.get(edge.target);
                  if (!s || !t) return null;
                  const geom = computeSmartEdgeGeometry(
                    s,
                    t,
                    { width: getNodeCardWidth(s), height: getNodeCardHeight(s) },
                    { width: getNodeCardWidth(t), height: getNodeCardHeight(t) },
                    edge.sourcePort,
                    edge.targetPort,
                  );
                  const stroke =
                    edge.edgeKind === 'positive'
                      ? '#10b981'
                      : edge.edgeKind === 'recovery'
                        ? '#f59e0b'
                        : edge.edgeKind === 'negative'
                          ? '#f43f5e'
                          : '#94a3b8';
                  return (
                    <g key={edge.id}>
                      <path
                        d={geom.pathD}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={2}
                        strokeDasharray={edge.edgeKind === 'recovery' ? '6 4' : undefined}
                      />
                      <circle cx={geom.x2} cy={geom.y2} r={3.5} fill={stroke} />
                    </g>
                  );
                })}
              </svg>

              {/* Rich Nodes */}
              {funnel.nodes.map((node) => {
                const isSelected = selectedNodeId === node.id;
                const child = node.childFunnelId
                  ? allFunnels.find((f) => f.id === node.childFunnelId)
                  : undefined;
                return (
                  <div
                    key={node.id}
                    data-sub-card="true"
                    onClick={() => setSelectedNodeId(node.id)}
                    style={{
                      position: 'absolute',
                      left: node.x,
                      top: node.y,
                      width: getNodeCardWidth(node),
                    }}
                    className={`bg-white rounded-xl border shadow-sm cursor-pointer transition-all ${
                      isSelected
                        ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                        : 'border-slate-200 hover:border-indigo-300'
                    }`}
                  >
                    <NodeCardBody
                      node={node}
                      isEditingTitle={false}
                      editingTitleValue={node.label}
                      onStartEditTitle={() => {}}
                      onChangeTitleValue={() => {}}
                      onCommitTitle={() => {}}
                      onCancelTitle={() => {}}
                    />
                    <div className="px-3 py-1.5 border-t border-slate-100 bg-slate-50/70 rounded-b-xl flex items-center justify-between text-[10px]">
                      <span className="text-slate-400">
                        {child ? `${child.nodes.length} etapas internas` : 'Sem sub-camada'}
                      </span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleCreateOrOpenNodeChild(node);
                        }}
                        className="font-semibold text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <GitMerge className="w-3 h-3" />
                        {child ? 'Abrir subfunil' : '+ Subfunil'}
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Edge Rate Badges */}
              {funnel.edges.map((edge) => {
                const s = nodesById.get(edge.source);
                const t = nodesById.get(edge.target);
                if (!s || !t) return null;
                const geom = computeSmartEdgeGeometry(
                  s,
                  t,
                  { width: getNodeCardWidth(s), height: getNodeCardHeight(s) },
                  { width: getNodeCardWidth(t), height: getNodeCardHeight(t) },
                  edge.sourcePort,
                  edge.targetPort,
                );
                return (
                  <div
                    key={`lbl-${edge.id}`}
                    style={{
                      position: 'absolute',
                      left: geom.midX,
                      top: geom.midY,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className="pointer-events-none px-1.5 py-0.5 rounded bg-white border border-slate-200 shadow-xs text-[10px] font-mono font-semibold text-slate-700 whitespace-nowrap"
                  >
                    {edge.label ? `${edge.label} · ` : ''}
                    {edge.conversionRate}%
                  </div>
                );
              })}
            </div>

            {/* Bottom Zoom Controls */}
            <div className="absolute bottom-3 left-3 bg-white border border-slate-200 rounded-lg shadow-xs px-1.5 py-1 flex items-center gap-1 text-xs">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.3, Number((z - 0.1).toFixed(2))))}
                className="p-1 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono text-[11px] w-10 text-center tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.1).toFixed(2))))}
                className="p-1 text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleFitView}
                className="px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
              >
                Ajustar
              </button>
            </div>
          </div>

          {/* Right Panel: Interface Ports + Selected Node Action */}
          <aside className="hidden lg:flex w-72 border-l border-slate-200 bg-white flex-col overflow-y-auto p-4 space-y-4 text-xs shrink-0">
            <div>
              <div className="text-[11px] font-semibold text-slate-900 mb-2 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-indigo-600" />
                <span>Contrato Entrada / Saída</span>
              </div>
              {rollup.inPorts.length === 0 && rollup.outPorts.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Clique em &ldquo;Abrir em Tela Cheia&rdquo; e use &ldquo;Portas &amp; Herança&rdquo; para adicionar portas de entrada/saída.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {rollup.inPorts.map((p) => (
                    <div
                      key={p.id}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-50/70 border border-blue-200/80 text-blue-800 flex items-center gap-1.5 text-[11px]"
                    >
                      <ArrowRight className="w-3 h-3 shrink-0" />
                      <span className="truncate">{p.label}</span>
                    </div>
                  ))}
                  {rollup.outPorts.map((p) => (
                    <div
                      key={p.id}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-50/70 border border-emerald-200/80 text-emerald-800 text-[11px] space-y-0.5"
                    >
                      <div className="flex items-center gap-1.5">
                        <ArrowRight className="w-3 h-3 shrink-0" />
                        <span className="truncate font-medium">{p.label}</span>
                      </div>
                      {p.targetEdgeLabel && (
                        <div className="text-[10px] text-emerald-700/80 pl-4 truncate">
                          → {p.targetEdgeLabel}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {inheritedContext && (
              <div className="border-t border-slate-100 pt-3 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Contexto Herdado</span>
                </div>
                <div className="space-y-0.5 text-[10.5px] text-slate-600">
                  {inheritedContext.company && (
                    <div>
                      <span className="text-slate-400">Empresa:</span>{' '}
                      <span className="font-medium text-slate-800">{inheritedContext.company.name}</span>
                    </div>
                  )}
                  {inheritedContext.brand && (
                    <div>
                      <span className="text-slate-400">Marca:</span>{' '}
                      <span className="font-medium text-slate-800">{inheritedContext.brand.name}</span>
                    </div>
                  )}
                  {inheritedContext.product && (
                    <div>
                      <span className="text-slate-400">Produto:</span>{' '}
                      <span className="font-medium text-slate-800">{inheritedContext.product.name}</span>
                    </div>
                  )}
                  {inheritedContext.ownerRoster.length > 0 && (
                    <div className="truncate" title={inheritedContext.ownerRoster.join(', ')}>
                      <span className="text-slate-400">Equipe:</span>{' '}
                      <span className="font-medium text-slate-800">{inheritedContext.ownerRoster.join(', ')}</span>
                    </div>
                  )}
                </div>
                {inheritedContext.lgpdRules.length > 0 && (
                  <div className="bg-emerald-50 border border-emerald-200/70 rounded-lg px-2 py-1.5 text-[10px] text-emerald-900 space-y-0.5">
                    <div className="font-semibold">Regras / LGPD &amp; QA:</div>
                    {inheritedContext.lgpdRules.slice(0, 3).map((r, i) => (
                      <div key={i} className="truncate">• {r}</div>
                    ))}
                  </div>
                )}
                {inheritedContext.playbooks.length > 0 && (
                  <div className="text-[10px] text-slate-500">
                    {inheritedContext.playbooks.length} playbook(s) da marca aplicados.
                  </div>
                )}
              </div>
            )}

            <div className="border-t border-slate-100 pt-3">
              <div className="text-[11px] font-semibold text-slate-900 mb-2">
                {selectedNode ? selectedNode.label : 'Inspecionar Etapa'}
              </div>
              {selectedNode ? (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2 font-mono tabular-nums text-[11px]">
                    <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                      <span className="font-sans text-[10px] text-slate-400 block">Volume</span>
                      <span className="font-semibold text-slate-900">
                        {formatNumberBR(selectedNode.metrics.visitors)}
                      </span>
                    </div>
                    <div className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                      <span className="font-sans text-[10px] text-slate-400 block">Taxa</span>
                      <span className="font-semibold text-blue-600">
                        {selectedNode.metrics.conversionRate}%
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCreateOrOpenNodeChild(selectedNode)}
                    className="w-full py-2 px-3 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <GitMerge className="w-3.5 h-3.5" />
                    {selectedNode.childFunnelId ? 'Entrar na Sub-camada' : 'Criar Subfunil Aqui'}
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-slate-400">
                  Clique em qualquer card no mapa ao lado para inspecionar métricas ou descer mais uma camada.
                </p>
              )}
            </div>

            {stack.length > 1 && (
              <div className="border-t border-slate-100 pt-3">
                <div className="text-[10.5px] font-semibold text-slate-500 mb-1.5">
                  Pilha desta navegação
                </div>
                <div className="space-y-1">
                  {stack.map((id, idx) => {
                    const f = allFunnels.find((item) => item.id === id);
                    if (!f) return null;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setStack((prev) => prev.slice(0, idx + 1))}
                        className={`w-full text-left px-2 py-1 rounded text-[11px] truncate cursor-pointer ${
                          idx === stack.length - 1
                            ? 'bg-indigo-50 text-indigo-700 font-semibold'
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {'· '.repeat(idx)}
                        {f.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
}
