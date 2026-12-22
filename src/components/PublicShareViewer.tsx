import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type WheelEvent } from 'react';
import {
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  FileCode2,
  FileDown,
  GitBranch,
  Layers,
  Loader2,
  Lock,
  Maximize2,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import {
  computeSmartEdgeGeometry,
  getNodeDefaultDimensions,
} from '../shared/funnelMath.ts';
import { getExtendedNodeSpec } from '../shared/extendedNodeSpecs.ts';
import { buildPresentationBlueprint, formatMoney } from '../shared/presentationReport.ts';
import {
  VALUE_LADDER_ROLE_LABELS,
  type Funnel,
  type FunnelAssetRecord,
  type FunnelNode,
  type ProductRecord,
} from '../shared/types.ts';
import type { PublicShareAssetMeta, PublicShareSnapshot } from '../shared/shareTypes.ts';
import { exportPresentationHtml, exportPresentationPdf } from '../lib/presentationExport.ts';
import { fetchPublicShareSnapshot, getPublicShareAssetUrl } from '../lib/shareLinksApi.ts';
import { NodeCardBody } from './NodeCardBody.tsx';
import { NodeCoverMediaStrip } from './NodeAssetsPanel.tsx';

const ZONE_BG: Record<string, string> = {
  slate: 'bg-slate-100/70 border-slate-300/70 text-slate-600',
  blue: 'bg-blue-50/70 border-blue-200/80 text-blue-700',
  emerald: 'bg-emerald-50/70 border-emerald-200/80 text-emerald-700',
  amber: 'bg-amber-50/70 border-amber-200/80 text-amber-700',
  indigo: 'bg-indigo-50/70 border-indigo-200/80 text-indigo-700',
};

const CATEGORY_LABELS: Record<string, string> = {
  traffic: 'Tráfego',
  page: 'Página',
  action: 'Ação / Automação',
  sales: 'Vendas / Receita',
  social: 'Social',
  milestone: 'Marco',
};

function safeHttpHref(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function toAssetRecord(meta: PublicShareAssetMeta): FunnelAssetRecord {
  return {
    id: meta.id,
    funnelId: meta.funnelId,
    nodeId: meta.nodeId,
    kind: meta.kind,
    ext: meta.ext,
    label: meta.label,
    originalName: meta.originalName,
    isCover: meta.isCover,
    inlineSafe: meta.inlineSafe,
    sizeBytes: meta.sizeBytes,
    mimeType: '',
    folder: '',
    relativePath: meta.originalName,
    createdAt: '',
  };
}

export function PublicShareViewer({ token }: { token: string }) {
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [snapshot, setSnapshot] = useState<PublicShareSnapshot | null>(null);

  const [activeFunnelId, setActiveFunnelId] = useState<string | null>(null);
  const [navStack, setNavStack] = useState<string[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const [scale, setScale] = useState(0.72);
  const [pan, setPan] = useState({ x: 40, y: 40 });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);

  const [pdfBusy, setPdfBusy] = useState(false);
  const [htmlBusy, setHtmlBusy] = useState(false);
  const [exportErr, setExportErr] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg(null);
    setErrorStatus(null);
    void fetchPublicShareSnapshot(token)
      .then((data) => {
        if (!active) return;
        setSnapshot(data);
        const startId = data.share.rootFunnelId || data.funnels[0]?.id || null;
        setActiveFunnelId(startId);
        setNavStack(startId ? [startId] : []);
        document.title = `${data.share.title} — Visualização compartilhada`;
      })
      .catch((err: unknown) => {
        if (!active) return;
        const status = (err as { status?: number })?.status ?? null;
        setErrorStatus(status);
        setErrorMsg(
          err instanceof Error ? err.message : 'Não foi possível carregar este link compartilhado.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const funnelsById = useMemo(
    () => new Map((snapshot?.funnels ?? []).map((f) => [f.id, f])),
    [snapshot],
  );

  const activeFunnel: Funnel | null = useMemo(() => {
    if (!snapshot) return null;
    if (activeFunnelId && funnelsById.has(activeFunnelId)) {
      return funnelsById.get(activeFunnelId) ?? null;
    }
    return snapshot.funnels[0] ?? null;
  }, [snapshot, activeFunnelId, funnelsById]);

  const nodeMap = useMemo(
    () => new Map((activeFunnel?.nodes ?? []).map((n) => [n.id, n])),
    [activeFunnel],
  );

  const products = useMemo<ProductRecord[]>(
    () =>
      (snapshot?.products ?? []).map((p) => ({
        id: p.id,
        companyId: '',
        brandId: '',
        name: p.name,
        role: p.role,
        avgTicket: p.avgTicket,
        description: p.description,
        status: 'ativo' as const,
        createdAt: '',
        updatedAt: '',
      })),
    [snapshot],
  );

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const activeAssets = useMemo(
    () => (activeFunnel && snapshot ? (snapshot.assetsByFunnelId[activeFunnel.id] ?? []) : []),
    [activeFunnel, snapshot],
  );

  const bounds = useMemo(() => {
    const nodes = activeFunnel?.nodes ?? [];
    if (nodes.length === 0) {
      return { minX: 0, minY: 0, width: 960, height: 540 };
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const n of nodes) {
      const dim = getNodeDefaultDimensions(n);
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + dim.width);
      maxY = Math.max(maxY, n.y + dim.height);
    }
    const pad = 90;
    return {
      minX: minX - pad,
      minY: minY - pad,
      width: Math.max(600, maxX - minX + pad * 2),
      height: Math.max(420, maxY - minY + pad * 2),
    };
  }, [activeFunnel]);

  const fitToViewport = useCallback(() => {
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nextScale = Math.max(
      0.2,
      Math.min(1.05, Math.min(rect.width / bounds.width, rect.height / bounds.height) * 0.92),
    );
    const renderedW = bounds.width * nextScale;
    const renderedH = bounds.height * nextScale;
    setScale(nextScale);
    setPan({
      x: (rect.width - renderedW) / 2 - bounds.minX * nextScale,
      y: (rect.height - renderedH) / 2 - bounds.minY * nextScale,
    });
  }, [bounds]);

  useEffect(() => {
    if (!activeFunnel) return;
    const raf = requestAnimationFrame(fitToViewport);
    const timer = setTimeout(fitToViewport, 80);
    const onResize = () => fitToViewport();
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, [activeFunnel, selectedNodeId, fitToViewport]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedNodeId) {
        setSelectedNodeId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedNodeId]);

  const navigateToFunnel = (id: string, pushToStack: boolean) => {
    if (!funnelsById.has(id)) return;
    setSelectedNodeId(null);
    setActiveFunnelId(id);
    if (pushToStack) {
      setNavStack((prev) => (prev[prev.length - 1] === id ? prev : [...prev, id]));
    } else {
      const idx = navStack.indexOf(id);
      setNavStack(idx >= 0 ? navStack.slice(0, idx + 1) : [id]);
    }
  };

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
    if ((e.target as HTMLElement).closest('[data-share-card]')) return;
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

  const handleExport = async (kind: 'pdf' | 'html') => {
    if (!snapshot || !activeFunnel || !snapshot.share.allowExport) return;
    setExportErr(null);
    if (kind === 'pdf') setPdfBusy(true);
    else setHtmlBusy(true);
    try {
      const brandName = snapshot.brandNamesByFunnelId[activeFunnel.id];
      const report = buildPresentationBlueprint({
        funnel: activeFunnel,
        brand: brandName ? ({ id: 'shared-brand', name: brandName } as never) : undefined,
        products,
        brainItems: [],
        brainTasks: [],
        allFunnels: snapshot.funnels,
        includeSubfunnels: snapshot.share.includeSubfunnels,
      });
      if (kind === 'pdf') {
        await exportPresentationPdf(report, worldRef.current);
      } else {
        await exportPresentationHtml(report, worldRef.current);
      }
    } catch {
      setExportErr(
        kind === 'pdf'
          ? 'Não foi possível gerar o PDF neste navegador.'
          : 'Não foi possível baixar o arquivo HTML.',
      );
    } finally {
      if (kind === 'pdf') setPdfBusy(false);
      else setHtmlBusy(false);
    }
  };

  const selectedNode: FunnelNode | null = selectedNodeId
    ? nodeMap.get(selectedNodeId) ?? null
    : null;

  const selectedSpecDef = useMemo(
    () => (selectedNode ? getExtendedNodeSpec(selectedNode.type) : null),
    [selectedNode],
  );

  const selectedSpecEntries = useMemo(() => {
    if (!selectedNode?.nodeSpec || !selectedSpecDef) return [];
    const raw = selectedNode.nodeSpec as Record<string, unknown>;
    return selectedSpecDef.fields
      .map((field) => {
        const val = raw[field.key];
        if (val === undefined || val === null || val === '') return null;
        let display = String(val);
        if (typeof val === 'boolean') display = val ? 'Sim' : 'Não';
        else if (typeof val === 'number') {
          display = `${val.toLocaleString('pt-BR')}${field.suffix ? ` ${field.suffix}` : ''}`;
        } else if (field.suffix) {
          display = `${display} ${field.suffix}`;
        }
        return { key: field.key, label: field.label, value: display };
      })
      .filter((x): x is { key: string; label: string; value: string } => x !== null);
  }, [selectedNode, selectedSpecDef]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        <div className="h-14 bg-white border-b border-slate-200 px-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-slate-200 animate-pulse" />
            <div className="h-4 w-48 rounded bg-slate-200 animate-pulse" />
          </div>
          <div className="h-7 w-24 rounded-lg bg-slate-100 animate-pulse" />
        </div>
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="flex items-center gap-2.5 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
            <span>Carregando visualização compartilhada...</span>
          </div>
        </div>
      </div>
    );
  }

  if (errorMsg || !snapshot || !activeFunnel) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
          <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 text-slate-500 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="text-lg font-semibold text-slate-900 mb-2">
            {errorStatus === 410 ? 'Link indisponível' : 'Acesso não encontrado'}
          </h1>
          <p className="text-sm text-slate-500 leading-relaxed">
            {errorMsg || 'Este link não está disponível ou foi desativado pelo proprietário.'}
          </p>
        </div>
      </div>
    );
  }

  const noop = () => {};
  const share = snapshot.share;
  const activeBrandName = snapshot.brandNamesByFunnelId[activeFunnel.id];
  const selectedSafeUrl = safeHttpHref(selectedNode?.url);
  const selectedProduct = selectedNode?.productId ? productById.get(selectedNode.productId) : undefined;
  const selectedChildFunnel =
    selectedNode?.childFunnelId && funnelsById.has(selectedNode.childFunnelId)
      ? funnelsById.get(selectedNode.childFunnelId)
      : undefined;

  return (
    <div className="fixed inset-0 bg-[#F8FAFC] flex flex-col overflow-hidden text-slate-900">
      {/* Isolated Read-Only Header */}
      <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-4 sm:px-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M4 5h16l-5.5 7.2v5.3l-5 2v-7.3L4 5z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">{share.title}</div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 truncate">
              <span>Somente leitura</span>
              {activeBrandName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="truncate">{activeBrandName}</span>
                </>
              )}
              {snapshot.funnels.length > 1 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{snapshot.funnels.length} fluxos liberados</span>
                </>
              )}
              {share.expiresAt && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Válido até {new Date(share.expiresAt).toLocaleDateString('pt-BR')}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {snapshot.funnels.length > 1 && (
            <label className="sr-only" htmlFor="share-funnel-select">
              Selecionar fluxo
            </label>
          )}
          {snapshot.funnels.length > 1 && (
            <select
              id="share-funnel-select"
              value={activeFunnel.id}
              onChange={(e) => navigateToFunnel(e.target.value, false)}
              className="h-8 max-w-[210px] px-2.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 truncate"
            >
              {snapshot.funnels.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          )}

          {share.allowExport && (
            <>
              <button
                type="button"
                onClick={() => void handleExport('pdf')}
                disabled={pdfBusy}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-60 border border-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {pdfBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileDown className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">PDF</span>
              </button>
              <button
                type="button"
                onClick={() => void handleExport('html')}
                disabled={htmlBusy}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-60 border border-slate-200 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                {htmlBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileCode2 className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">HTML</span>
              </button>
            </>
          )}
        </div>
      </header>

      {/* In-share breadcrumb when drilling into authorized subfunnels */}
      {navStack.length > 1 && (
        <div className="h-9 shrink-0 bg-white border-b border-slate-200 px-4 sm:px-5 flex items-center gap-1.5 text-xs text-slate-600 overflow-x-auto">
          <button
            type="button"
            onClick={() => navigateToFunnel(navStack[navStack.length - 2], false)}
            className="flex items-center gap-1 text-slate-700 hover:text-slate-900 font-medium cursor-pointer whitespace-nowrap shrink-0 mr-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar
          </button>
          <span aria-hidden="true" className="text-slate-300">|</span>
          {navStack.map((fid, idx) => {
            const f = funnelsById.get(fid);
            if (!f) return null;
            const isLast = idx === navStack.length - 1;
            return (
              <div key={fid} className="flex items-center gap-1.5 whitespace-nowrap shrink-0">
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-300" />}
                <button
                  type="button"
                  onClick={() => navigateToFunnel(fid, false)}
                  className={isLast ? 'font-semibold text-slate-900' : 'hover:text-slate-900 cursor-pointer'}
                >
                  {f.name}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {exportErr && (
        <div className="bg-amber-50 border-b border-amber-200 px-5 py-2 text-xs text-amber-800 flex items-center justify-between">
          <span>{exportErr}</span>
          <button type="button" onClick={() => setExportErr(null)} className="cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Split: Interactive Canvas + Optional Read-Only Details Drawer */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        <div
          ref={stageRef}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onClick={() => setSelectedNodeId(null)}
          className="flex-1 relative overflow-hidden cursor-grab active:cursor-grabbing"
          style={{
            backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.35) 1px, transparent 1px)',
            backgroundSize: '22px 22px',
          }}
        >
          <div
            ref={worldRef}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})`,
              transformOrigin: '0 0',
              willChange: 'transform',
            }}
          >
            {/* Zones */}
            {(activeFunnel.zones ?? []).map((zone) => (
              <div
                key={zone.id}
                style={{
                  position: 'absolute',
                  left: zone.x,
                  top: zone.y,
                  width: zone.width,
                  height: zone.height,
                }}
                className={`rounded-2xl border border-dashed ${ZONE_BG[zone.color ?? 'slate'] ?? ZONE_BG.slate} pointer-events-none`}
              >
                <div className="px-4 py-2 text-xs font-semibold opacity-80">{zone.label}</div>
              </div>
            ))}

            {/* Edges */}
            <svg
              style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }}
              width={1}
              height={1}
            >
              <defs>
                <marker id="share-arrow-default" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
                </marker>
                <marker id="share-arrow-positive" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#10B981" />
                </marker>
                <marker id="share-arrow-negative" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#F43F5E" />
                </marker>
                <marker id="share-arrow-recovery" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#D97706" />
                </marker>
              </defs>
              {(activeFunnel.edges ?? []).map((edge) => {
                const src = nodeMap.get(edge.source);
                const dst = nodeMap.get(edge.target);
                if (!src || !dst) return null;
                const geo = computeSmartEdgeGeometry(
                  src,
                  dst,
                  getNodeDefaultDimensions(src),
                  getNodeDefaultDimensions(dst),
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
                    markerEnd={`url(#share-arrow-${kind})`}
                  />
                );
              })}
            </svg>

            {/* Real Read-Only Cards */}
            {(activeFunnel.nodes ?? []).map((node) => {
              const dim = getNodeDefaultDimensions(node);
              const isSelected = selectedNodeId === node.id;
              const linkedProduct = node.productId ? productById.get(node.productId) : undefined;
              const dossierCount = share.showDossier
                ? (node.dossier?.creatives?.length ?? 0) +
                  (node.dossier?.scripts?.length ?? 0) +
                  (node.dossier?.testHistory?.length ?? 0)
                : 0;
              const nodeFiles = activeAssets.filter((a) => a.nodeId === node.id);
              const coverMeta =
                (node.coverAssetId ? nodeFiles.find((a) => a.id === node.coverAssetId) : undefined) ??
                nodeFiles.find((a) => a.isCover);
              const authorizedChild =
                node.childFunnelId && funnelsById.has(node.childFunnelId)
                  ? funnelsById.get(node.childFunnelId)
                  : undefined;

              return (
                <div
                  key={node.id}
                  data-share-card="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedNodeId(node.id);
                  }}
                  style={{ position: 'absolute', left: node.x, top: node.y, width: dim.width }}
                  className={`rounded-xl bg-white border transition-shadow cursor-pointer ${
                    isSelected
                      ? 'border-blue-600 ring-2 ring-blue-500/20 shadow-md'
                      : 'border-slate-200 hover:border-blue-400 shadow-sm'
                  }`}
                >
                  <div className="pointer-events-none">
                    {coverMeta && (
                      <NodeCoverMediaStrip
                        coverAsset={toAssetRecord(coverMeta)}
                        assetsCount={nodeFiles.length}
                        srcOverride={getPublicShareAssetUrl(token, activeFunnel.id, coverMeta.id)}
                      />
                    )}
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
                  {authorizedChild && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigateToFunnel(authorizedChild.id, true);
                      }}
                      className="w-full px-3 py-2 border-t border-slate-100 bg-slate-50 hover:bg-blue-50 text-xs font-medium text-slate-700 hover:text-blue-700 rounded-b-xl flex items-center justify-between gap-2 cursor-pointer transition-colors"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <Layers className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Abrir subfunil: {authorizedChild.name}</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                    </button>
                  )}
                </div>
              );
            })}

            {/* Edge labels */}
            <svg
              style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 10 }}
              width={1}
              height={1}
            >
              {(activeFunnel.edges ?? []).map((edge) => {
                const src = nodeMap.get(edge.source);
                const dst = nodeMap.get(edge.target);
                if (!src || !dst) return null;
                const labelText = edge.label?.trim();
                const rateText =
                  share.showMetrics && typeof edge.conversionRate === 'number'
                    ? `${edge.conversionRate}%`
                    : '';
                const combined = [labelText, rateText].filter(Boolean).join(' · ');
                if (!combined) return null;
                const geo = computeSmartEdgeGeometry(
                  src,
                  dst,
                  getNodeDefaultDimensions(src),
                  getNodeDefaultDimensions(dst),
                  edge.sourcePort,
                  edge.targetPort,
                );
                const w = Math.max(44, Math.min(220, combined.length * 6.5 + 16));
                return (
                  <g key={`lbl-${edge.id}`} transform={`translate(${geo.midX}, ${geo.midY})`}>
                    <rect
                      x={-w / 2}
                      y={-11}
                      width={w}
                      height={22}
                      rx={6}
                      fill="#0F172A"
                      fillOpacity={0.9}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={10.5}
                      fontWeight={600}
                      fill="#FFFFFF"
                    >
                      {combined.length > 30 ? `${combined.slice(0, 29)}…` : combined}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Floating Zoom Controls */}
          <div
            data-share-card="true"
            className="absolute bottom-4 left-4 flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-1 shadow-sm"
          >
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.2, Number((s * 0.85).toFixed(2))))}
              className="w-7 h-7 flex items-center justify-center rounded text-slate-600 hover:bg-slate-100 cursor-pointer"
              title="Diminuir zoom"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-xs font-mono tabular-nums text-slate-600 min-w-[46px] text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(1.6, Number((s * 1.18).toFixed(2))))}
              className="w-7 h-7 flex items-center justify-center rounded text-slate-600 hover:bg-slate-100 cursor-pointer"
              title="Aumentar zoom"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-slate-200 mx-0.5" />
            <button
              type="button"
              onClick={fitToViewport}
              className="px-2 h-7 flex items-center gap-1 rounded text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap"
              title="Ajustar à tela"
            >
              <Maximize2 className="w-3 h-3" />
              Ajustar
            </button>
          </div>
        </div>

        {/* Read-Only Card Details Drawer */}
        {selectedNode && (
          <aside className="w-full sm:w-[340px] max-w-full shrink-0 bg-white border-l border-slate-200 flex flex-col overflow-hidden z-20">
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[11px] text-slate-500">
                  {CATEGORY_LABELS[selectedNode.category] ?? selectedNode.category}
                  {selectedSpecDef ? ` · ${selectedSpecDef.badgeTag}` : ''}
                </div>
                <h2 className="text-sm font-semibold text-slate-900 mt-0.5 break-words">
                  {selectedNode.label}
                </h2>
                {selectedNode.subtitle && (
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{selectedNode.subtitle}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
                aria-label="Fechar detalhes"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              {selectedChildFunnel && (
                <button
                  type="button"
                  onClick={() => navigateToFunnel(selectedChildFunnel.id, true)}
                  className="w-full px-3.5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg flex items-center justify-between gap-2 cursor-pointer transition-colors"
                >
                  <span className="flex items-center gap-2 truncate">
                    <GitBranch className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Entrar no subfunil: {selectedChildFunnel.name}</span>
                  </span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                </button>
              )}

              {selectedSafeUrl && (
                <div>
                  <div className="text-[11px] font-medium text-slate-500 mb-1">Link da etapa</div>
                  <a
                    href={selectedSafeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-blue-600 hover:underline flex items-center gap-1.5 break-all"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>{selectedSafeUrl}</span>
                  </a>
                </div>
              )}

              {selectedProduct && (
                <div className="pt-3 border-t border-slate-100">
                  <div className="text-[11px] font-medium text-slate-500 mb-1">Produto vinculado</div>
                  <div className="text-xs font-medium text-slate-900">{selectedProduct.name}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {VALUE_LADDER_ROLE_LABELS[selectedProduct.role] ?? selectedProduct.role}
                    {share.showFinancials && selectedProduct.avgTicket > 0
                      ? ` · ${formatMoney(selectedProduct.avgTicket, activeFunnel.currency ?? 'BRL')}`
                      : ''}
                  </div>
                </div>
              )}

              {share.showMetrics && (
                <div className="pt-3 border-t border-slate-100">
                  <div className="text-[11px] font-medium text-slate-500 mb-2.5">Métricas</div>
                  <div className="grid grid-cols-2 gap-y-3 gap-x-4 text-xs tabular-nums">
                    <div>
                      <div className="text-slate-400">Volume</div>
                      <div className="font-mono font-semibold text-slate-900 mt-0.5">
                        {(selectedNode.metrics?.visitors ?? 0).toLocaleString('pt-BR')}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Conversões</div>
                      <div className="font-mono font-semibold text-slate-900 mt-0.5">
                        {(selectedNode.metrics?.conversions ?? 0).toLocaleString('pt-BR')}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-400">Taxa</div>
                      <div className="font-mono font-semibold text-slate-900 mt-0.5">
                        {(selectedNode.metrics?.conversionRate ?? 0).toLocaleString('pt-BR')}%
                      </div>
                    </div>
                    {share.showFinancials && (
                      <>
                        <div>
                          <div className="text-slate-400">Custo</div>
                          <div className="font-mono font-semibold text-slate-900 mt-0.5">
                            {formatMoney(selectedNode.metrics?.cost ?? 0, 'BRL')}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-400">Receita</div>
                          <div className="font-mono font-semibold text-slate-900 mt-0.5">
                            {formatMoney(selectedNode.metrics?.revenue ?? 0, 'BRL')}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                </div>
              )}

              {selectedSpecEntries.length > 0 && (
                <div className="pt-3 border-t border-slate-100">
                  <div className="text-[11px] font-medium text-slate-500 mb-2">Configuração da etapa</div>
                  <dl className="divide-y divide-slate-100 text-xs">
                    {selectedSpecEntries.map((item) => (
                      <div key={item.key} className="py-2 flex items-start justify-between gap-3">
                        <dt className="text-slate-500 shrink-0">{item.label}</dt>
                        <dd className="text-slate-900 font-medium text-right break-words tabular-nums">
                          {item.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}

              {share.showDossier && (selectedNode.dossier?.scripts?.length ?? 0) > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="text-[11px] font-medium text-slate-500">Scripts e mensagens</div>
                  {selectedNode.dossier!.scripts.map((sc) => (
                    <div key={sc.id} className="border-b border-slate-100 pb-2.5 last:border-b-0">
                      <div className="text-xs font-medium text-slate-900">{sc.title}</div>
                      <p className="text-xs text-slate-600 mt-1 whitespace-pre-wrap leading-relaxed">
                        {sc.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {share.showDossier && (selectedNode.dossier?.creatives?.length ?? 0) > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="text-[11px] font-medium text-slate-500">Criativos</div>
                  {selectedNode.dossier!.creatives.map((cr) => (
                    <div key={cr.id} className="border-b border-slate-100 pb-2 last:border-b-0">
                      <div className="text-xs font-medium text-slate-900">{cr.name}</div>
                      {cr.hook && (
                        <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{cr.hook}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
