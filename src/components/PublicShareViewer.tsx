import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type WheelEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  FileCode2,
  FileDown,
  GitBranch,
  Layers,
  List,
  Loader2,
  Lock,
  Maximize2,
  MessageSquare,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import {
  computeSmartEdgeGeometry,
  getNodeDefaultDimensions,
} from '../shared/funnelMath.ts';
import { getExtendedNodeSpec } from '../shared/extendedNodeSpecs.ts';
import { nodeMatchesConfidenceFilter } from '../shared/executiveBrief.ts';
import { buildPresentationBlueprint, formatMoney } from '../shared/presentationReport.ts';
import {
  NODE_CONFIDENCE_LABELS,
  VALUE_LADDER_ROLE_LABELS,
  type Funnel,
  type FunnelAssetRecord,
  type FunnelNode,
  type NodeConfidenceLevel,
  type ProductRecord,
} from '../shared/types.ts';
import type {
  PublicShareAssetMeta,
  PublicShareSnapshot,
  ShareReviewKind,
} from '../shared/shareTypes.ts';
import { exportPresentationHtml, exportPresentationPdf } from '../lib/presentationExport.ts';
import {
  fetchPublicShareSnapshot,
  getPublicShareAssetUrl,
  submitPublicShareReviewApi,
  unlockPublicShareApi,
} from '../lib/shareLinksApi.ts';
import { ExecutiveSummaryView } from './ExecutiveSummaryView.tsx';
import { NodeCardBody } from './NodeCardBody.tsx';
import { NodeCoverMediaStrip } from './NodeAssetsPanel.tsx';
import { ShareMobileListView } from './ShareMobileListView.tsx';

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
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [passwordTitle, setPasswordTitle] = useState<string | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [unlockToken, setUnlockToken] = useState<string | null>(null);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<PublicShareSnapshot | null>(null);
  const [reviewAuthor, setReviewAuthor] = useState('');
  const [reviewMessage, setReviewMessage] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const [activeFunnelId, setActiveFunnelId] = useState<string | null>(null);
  const [navStack, setNavStack] = useState<string[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'summary' | 'canvas' | 'list' | 'approvals'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'list' : 'canvas',
  );
  const [confidenceFilter, setConfidenceFilter] = useState<'all' | NodeConfidenceLevel>('all');
  const initialViewAppliedRef = useRef(false);

  const [scale, setScale] = useState(0.72);
  const [pan, setPan] = useState({ x: 40, y: 40 });
  const stageRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);

  const [pdfBusy, setPdfBusy] = useState(false);
  const [htmlBusy, setHtmlBusy] = useState(false);
  const [exportErr, setExportErr] = useState<string | null>(null);

  const loadSnapshot = useCallback(
    async (uToken?: string | null) => {
      setLoading(true);
      setErrorMsg(null);
      setErrorStatus(null);
      try {
        const data = await fetchPublicShareSnapshot(token, uToken);
        setPasswordRequired(false);
        setSnapshot(data);
        const startId = data.share.rootFunnelId || data.funnels[0]?.id || null;
        setActiveFunnelId((prev) => prev ?? startId);
        setNavStack((prev) => (prev.length > 0 ? prev : startId ? [startId] : []));
        if (!initialViewAppliedRef.current) {
          initialViewAppliedRef.current = true;
          if (data.share.openInExecutiveSummary !== false) {
            setViewMode('summary');
          } else {
            setViewMode(
              typeof window !== 'undefined' && window.innerWidth < 768 ? 'list' : 'canvas',
            );
          }
        }
        document.title = `${data.share.title} — Visualização compartilhada`;
      } catch (err: unknown) {
        const e = err as { status?: number; passwordRequired?: boolean; title?: string };
        if (e?.passwordRequired) {
          setPasswordRequired(true);
          setPasswordTitle(e.title ?? null);
          return;
        }
        setErrorStatus(e?.status ?? null);
        setErrorMsg(
          err instanceof Error ? err.message : 'Não foi possível carregar este link compartilhado.',
        );
      } finally {
        setLoading(false);
      }
    },
    [token],
  );

  useEffect(() => {
    void loadSnapshot(unlockToken);
  }, [loadSnapshot, unlockToken]);

  const handleUnlockSubmit = async () => {
    if (!passwordInput.trim()) return;
    setUnlockBusy(true);
    setUnlockError(null);
    try {
      const nextUnlock = await unlockPublicShareApi(token, passwordInput);
      setUnlockToken(nextUnlock);
      setPasswordInput('');
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : 'Senha incorreta.');
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleSubmitReview = async (kind: ShareReviewKind) => {
    if (!activeFunnel || !selectedNodeId) return;
    if (!reviewAuthor.trim()) {
      setReviewError('Digite seu nome.');
      return;
    }
    if (kind !== 'approved' && !reviewMessage.trim()) {
      setReviewError('Escreva um comentário ou o ajuste desejado.');
      return;
    }
    setReviewBusy(true);
    setReviewError(null);
    try {
      const created = await submitPublicShareReviewApi(
        token,
        {
          funnelId: activeFunnel.id,
          nodeId: selectedNodeId,
          kind,
          authorName: reviewAuthor.trim(),
          message: reviewMessage.trim(),
        },
        unlockToken,
      );
      setSnapshot((prev) => (prev ? { ...prev, reviews: [created, ...prev.reviews] } : prev));
      setReviewMessage('');
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Erro ao enviar feedback.');
    } finally {
      setReviewBusy(false);
    }
  };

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
    if (!activeFunnel || viewMode !== 'canvas') return;
    const raf = requestAnimationFrame(fitToViewport);
    const timer = setTimeout(fitToViewport, 80);
    const onResize = () => fitToViewport();
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, [activeFunnel, selectedNodeId, viewMode, fitToViewport]);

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

  if (passwordRequired) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-white border border-slate-200 rounded-xl p-7">
          <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center mb-4">
            <Lock className="w-4 h-4" />
          </div>
          <h1 className="text-base font-semibold text-slate-900">
            {passwordTitle || 'Acesso protegido'}
          </h1>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            Digite a senha enviada para abrir esta visualização compartilhada.
          </p>
          <form
            className="mt-5 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void handleUnlockSubmit();
            }}
          >
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Senha de acesso"
              autoFocus
              className="w-full h-9 px-3 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
            {unlockError && <div className="text-xs text-rose-700">{unlockError}</div>}
            <button
              type="submit"
              disabled={unlockBusy || !passwordInput.trim()}
              className="w-full h-9 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-medium rounded-lg cursor-pointer"
            >
              {unlockBusy ? 'Verificando...' : 'Abrir visualização'}
            </button>
          </form>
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

  const safeBrandLogoUrl = safeHttpHref(share.brandLogoUrl);
  const safeBrandColor =
    share.brandColor && /^#[0-9a-fA-F]{6}$/.test(share.brandColor) ? share.brandColor : '#0F172A';

  return (
    <div className="fixed inset-0 bg-[#F8FAFC] flex flex-col overflow-hidden text-slate-900">
      {/* Isolated Read-Only Header */}
      <header className="h-14 shrink-0 bg-white border-b border-slate-200 px-4 sm:px-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {safeBrandLogoUrl ? (
            <img
              src={safeBrandLogoUrl}
              alt={share.brandName || share.title}
              className="w-8 h-8 rounded-lg object-contain border border-slate-200 bg-white shrink-0"
            />
          ) : (
            <svg viewBox="0 0 28 28" className="w-7 h-7 shrink-0" aria-hidden="true">
              <rect width="28" height="28" rx="8" fill={safeBrandColor} />
              <path
                d="M7.5 8.5h13l-4.5 6v4.3l-4 1.6v-5.9l-4.5-6z"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-semibold text-slate-900 truncate">{share.title}</span>
              {share.brandName && (
                <span className="hidden sm:inline text-[11px] font-medium text-slate-500 truncate">
                  {share.brandName}
                </span>
              )}
            </div>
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

          <nav
            aria-label="Visualizações compartilhadas"
            className="flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg shrink-0"
          >
            {(
              [
                { id: 'summary', label: 'Resumo' },
                { id: 'canvas', label: 'Mapa' },
                { id: 'list', label: 'Lista' },
                { id: 'approvals', label: 'Aprovações' },
              ] as const
            ).map((tab) => {
              const isActive = viewMode === tab.id;
              const pendingCount =
                tab.id === 'approvals'
                  ? (snapshot.reviews ?? []).filter((r) => !r.resolved && r.kind !== 'approved').length
                  : 0;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setViewMode(tab.id);
                    if (tab.id === 'summary' || tab.id === 'approvals') {
                      setSelectedNodeId(null);
                    }
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-white text-slate-900 font-semibold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.id === 'canvas' && <Layers className="w-3.5 h-3.5 hidden sm:inline" />}
                  {tab.id === 'list' && <List className="w-3.5 h-3.5 hidden sm:inline" />}
                  <span>{tab.label}</span>
                  {pendingCount > 0 && (
                    <span className="font-mono text-[10.5px] font-semibold tabular-nums text-amber-700">
                      {pendingCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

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

      {/* Confidence filter strip for Map & List views */}
      {(viewMode === 'canvas' || viewMode === 'list') && (() => {
        const nodes = activeFunnel.nodes ?? [];
        const counts = {
          all: nodes.length,
          fact: nodes.filter((n) => n.confidence === 'fact').length,
          estimate: nodes.filter((n) => n.confidence === 'estimate').length,
          hypothesis: nodes.filter((n) => n.confidence === 'hypothesis').length,
          pending: nodes.filter((n) => n.confidence === 'pending').length,
        };
        const hasAnyConfidence = counts.fact + counts.estimate + counts.hypothesis + counts.pending > 0;
        if (!hasAnyConfidence && confidenceFilter === 'all') return null;
        return (
          <div className="h-9 shrink-0 bg-white border-b border-slate-200 px-4 sm:px-5 flex items-center gap-1 overflow-x-auto text-xs">
            <span className="text-[11px] font-medium text-slate-400 mr-2 shrink-0">Confiança:</span>
            {(
              [
                { id: 'all', label: 'Tudo', count: counts.all },
                { id: 'fact', label: 'Fatos', count: counts.fact },
                { id: 'estimate', label: 'Estimativas', count: counts.estimate },
                { id: 'hypothesis', label: 'Hipóteses', count: counts.hypothesis },
                { id: 'pending', label: 'Pendentes', count: counts.pending },
              ] as const
            ).map((opt) => {
              const active = confidenceFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setConfidenceFilter(opt.id)}
                  className={`px-2 py-1 rounded-md text-[11.5px] whitespace-nowrap shrink-0 cursor-pointer transition-colors tabular-nums ${
                    active
                      ? 'bg-slate-900 text-white font-medium'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {opt.label} <span className={active ? 'text-slate-300' : 'text-slate-400'}>{opt.count}</span>
                </button>
              );
            })}
          </div>
        );
      })()}

      {/* Main Split: Summary / Approvals / List / Interactive Canvas + Optional Read-Only Details Drawer */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {viewMode === 'summary' ? (
          <div className="flex-1 overflow-y-auto bg-[#F8FAFC]">
            <ExecutiveSummaryView
              mode="share"
              rootFunnel={activeFunnel}
              scopeFunnels={snapshot.funnels}
              brandName={share.brandName || activeBrandName}
              brandColor={safeBrandColor}
              showMetrics={share.showMetrics}
              showFinancials={share.showFinancials}
              assetsByFunnelId={snapshot.assetsByFunnelId}
              reviews={snapshot.reviews ?? []}
              shareToken={token}
              unlockToken={unlockToken}
              onOpenMap={(filter) => {
                if (filter) setConfidenceFilter(filter);
                setViewMode('canvas');
              }}
              onOpenList={(filter) => {
                if (filter) setConfidenceFilter(filter);
                setViewMode('list');
              }}
              onOpenApprovals={() => setViewMode('approvals')}
              onJumpToNode={(funnelId, nodeId) => {
                if (funnelId !== activeFunnel.id && funnelsById.has(funnelId)) {
                  setActiveFunnelId(funnelId);
                  setNavStack((prev) => (prev.includes(funnelId) ? prev : [...prev, funnelId]));
                }
                setSelectedNodeId(nodeId);
                setViewMode(
                  typeof window !== 'undefined' && window.innerWidth < 768 ? 'list' : 'canvas',
                );
              }}
              onOpenSubfunnel={(fid) => {
                navigateToFunnel(fid, true);
                setViewMode(
                  typeof window !== 'undefined' && window.innerWidth < 768 ? 'list' : 'canvas',
                );
              }}
            />
          </div>
        ) : viewMode === 'approvals' ? (
          <div className="flex-1 overflow-y-auto bg-[#F8FAFC] px-4 sm:px-8 py-6">
            <div className="max-w-3xl mx-auto space-y-5">
              <div className="pb-4 border-b border-slate-200 flex items-end justify-between gap-4">
                <div>
                  <h1 className="text-lg font-semibold text-slate-900">Aprovações e comentários</h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Histórico consolidado de revisões nos fluxos compartilhados.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500 shrink-0">
                  {(snapshot.reviews ?? []).length} registro{(snapshot.reviews ?? []).length === 1 ? '' : 's'}
                </span>
              </div>

              {(snapshot.reviews ?? []).length === 0 ? (
                <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl bg-white">
                  <MessageSquare className="w-5 h-5 text-slate-300 mx-auto mb-2" />
                  <p className="text-sm font-medium text-slate-700">Nenhuma revisão registrada ainda</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Abra uma etapa no Mapa ou na Lista para aprovar, comentar ou pedir ajuste.
                  </p>
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {(snapshot.reviews ?? []).map((rev) => {
                    const revFunnel = funnelsById.get(rev.funnelId);
                    const revNode = revFunnel?.nodes.find((n) => n.id === rev.nodeId);
                    const kindLabel =
                      rev.kind === 'approved'
                        ? 'Aprovado'
                        : rev.kind === 'changes_requested'
                          ? 'Ajuste pedido'
                          : 'Comentário';
                    const kindTone =
                      rev.kind === 'approved'
                        ? 'text-emerald-700'
                        : rev.kind === 'changes_requested'
                          ? 'text-amber-700'
                          : 'text-slate-600';
                    return (
                      <button
                        key={rev.id}
                        type="button"
                        onClick={() => {
                          if (revFunnel) {
                            setActiveFunnelId(revFunnel.id);
                            setNavStack((prev) =>
                              prev.includes(revFunnel.id) ? prev : [...prev, revFunnel.id],
                            );
                          }
                          setSelectedNodeId(rev.nodeId);
                          setViewMode(
                            typeof window !== 'undefined' && window.innerWidth < 768
                              ? 'list'
                              : 'canvas',
                          );
                        }}
                        className="w-full text-left px-4 py-3.5 hover:bg-slate-50 flex items-start justify-between gap-4 cursor-pointer transition-colors"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 text-xs flex-wrap">
                            <span className={`font-semibold ${kindTone}`}>{kindLabel}</span>
                            <span className="text-slate-300" aria-hidden="true">·</span>
                            <span className="font-medium text-slate-900 truncate">
                              {revNode?.label ?? 'Etapa'}
                            </span>
                            {revFunnel && (
                              <>
                                <span className="text-slate-300" aria-hidden="true">·</span>
                                <span className="text-slate-500 truncate">{revFunnel.name}</span>
                              </>
                            )}
                          </div>
                          {rev.message && (
                            <p className="text-xs text-slate-600 leading-relaxed">{rev.message}</p>
                          )}
                          <div className="text-[11px] text-slate-400">
                            {rev.authorName}
                            {rev.createdAt ? ` · ${new Date(rev.createdAt).toLocaleDateString('pt-BR')}` : ''}
                            {rev.resolved ? ' · Resolvido' : ''}
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-300 shrink-0 mt-1" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : viewMode === 'list' ? (
          <ShareMobileListView
            token={token}
            unlockToken={unlockToken}
            funnel={activeFunnel}
            assets={activeAssets}
            reviews={snapshot.reviews ?? []}
            showMetrics={share.showMetrics}
            showFinancials={share.showFinancials}
            confidenceFilter={confidenceFilter}
            selectedNodeId={selectedNodeId}
            onSelectNode={(nodeId) => setSelectedNodeId(nodeId)}
            onOpenSubfunnel={(childId) => navigateToFunnel(childId, true)}
            authorizedFunnelIds={new Set(funnelsById.keys())}
          />
        ) : (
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
                const edgeMatches =
                  confidenceFilter === 'all' ||
                  nodeMatchesConfidenceFilter(src, confidenceFilter) ||
                  nodeMatchesConfidenceFilter(dst, confidenceFilter);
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
                    strokeOpacity={edgeMatches ? 1 : 0.18}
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

              const matchesConfidence = nodeMatchesConfidenceFilter(node, confidenceFilter);
              return (
                <div
                  key={node.id}
                  data-share-card="true"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedNodeId(node.id);
                  }}
                  style={{ position: 'absolute', left: node.x, top: node.y, width: dim.width }}
                  className={`rounded-xl bg-white border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-blue-600 ring-2 ring-blue-500/20 shadow-md'
                      : 'border-slate-200 hover:border-blue-400 shadow-sm'
                  } ${matchesConfidence ? 'opacity-100' : 'opacity-25 hover:opacity-80'}`}
                >
                  <div className="pointer-events-none">
                    {coverMeta && (
                      <NodeCoverMediaStrip
                        coverAsset={toAssetRecord(coverMeta)}
                        assetsCount={nodeFiles.length}
                        srcOverride={getPublicShareAssetUrl(token, activeFunnel.id, coverMeta.id, unlockToken)}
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
                  {(() => {
                    const nReviews = snapshot.reviews.filter(
                      (r) => r.funnelId === activeFunnel.id && r.nodeId === node.id,
                    );
                    if (nReviews.length === 0) return null;
                    const isApproved = nReviews.some((r) => r.kind === 'approved');
                    return (
                      <div className="px-3 py-1.5 border-t border-slate-100 text-[10.5px] text-slate-600 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 tabular-nums">
                          <MessageSquare className="w-3 h-3 text-slate-400" />
                          {nReviews.length} feedback{nReviews.length === 1 ? '' : 's'}
                        </span>
                        {isApproved && (
                          <span className="flex items-center gap-1 text-emerald-700 font-medium">
                            <CheckCircle2 className="w-3 h-3" />
                            Aprovada
                          </span>
                        )}
                      </div>
                    );
                  })()}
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
        )}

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
              {selectedNode.confidence && (
                <div className="pb-3 border-b border-slate-100">
                  <div className="text-[11px] font-medium text-slate-500">Grau de confiança</div>
                  <div
                    className={`text-xs font-semibold mt-0.5 ${
                      selectedNode.confidence === 'fact'
                        ? 'text-emerald-700'
                        : selectedNode.confidence === 'estimate'
                          ? 'text-blue-700'
                          : selectedNode.confidence === 'hypothesis'
                            ? 'text-amber-700'
                            : 'text-slate-600'
                    }`}
                  >
                    {NODE_CONFIDENCE_LABELS[selectedNode.confidence]}
                  </div>
                  {selectedNode.confidenceNote && (
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      {selectedNode.confidenceNote}
                    </p>
                  )}
                </div>
              )}

              {(() => {
                const proofs = activeAssets.filter(
                  (a) => a.nodeId === selectedNode.id && a.kind === 'image' && a.inlineSafe,
                );
                if (proofs.length === 0) return null;
                return (
                  <div className="pb-3 border-b border-slate-100 space-y-2">
                    <div className="text-[11px] font-medium text-slate-500">Provas visuais</div>
                    <div className="grid grid-cols-1 gap-2">
                      {proofs.slice(0, 4).map((img) => (
                        <figure key={img.id} className="space-y-1">
                          <img
                            src={getPublicShareAssetUrl(token, activeFunnel.id, img.id, unlockToken)}
                            alt={img.label || selectedNode.label}
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 object-cover max-h-48"
                            loading="lazy"
                          />
                          {img.label && (
                            <figcaption className="text-[11px] text-slate-500 truncate">
                              {img.label}
                            </figcaption>
                          )}
                        </figure>
                      ))}
                    </div>
                  </div>
                );
              })()}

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

              {share.allowComments && (
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="text-[11px] font-semibold text-slate-800">
                    Revisão e comentários
                  </div>
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={reviewAuthor}
                      onChange={(e) => setReviewAuthor(e.target.value)}
                      placeholder="Seu nome"
                      className="w-full h-8 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    />
                    <textarea
                      rows={2}
                      value={reviewMessage}
                      onChange={(e) => setReviewMessage(e.target.value)}
                      placeholder="Escreva um comentário ou ajuste desejado..."
                      className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30 resize-none"
                    />
                    {reviewError && <div className="text-[11px] text-rose-700">{reviewError}</div>}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={reviewBusy}
                        onClick={() => void handleSubmitReview('approved')}
                        className="flex-1 h-8 px-2 text-[11px] font-medium bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Aprovar
                      </button>
                      <button
                        type="button"
                        disabled={reviewBusy}
                        onClick={() => void handleSubmitReview('changes_requested')}
                        className="flex-1 h-8 px-2 text-[11px] font-medium bg-amber-700 hover:bg-amber-800 disabled:opacity-50 text-white rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Pedir ajuste
                      </button>
                      <button
                        type="button"
                        disabled={reviewBusy}
                        onClick={() => void handleSubmitReview('comment')}
                        className="flex-1 h-8 px-2 text-[11px] font-medium bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 border border-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Comentar
                      </button>
                    </div>
                  </div>

                  {(() => {
                    const list = snapshot.reviews.filter(
                      (r) => r.funnelId === activeFunnel.id && r.nodeId === selectedNode.id,
                    );
                    if (list.length === 0) return null;
                    return (
                      <div className="space-y-2 pt-2 border-t border-slate-100">
                        {list.map((rev) => (
                          <div key={rev.id} className="text-xs border-b border-slate-100 pb-2 last:border-b-0">
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                              <span className="font-medium text-slate-800">{rev.authorName}</span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {rev.kind === 'approved'
                                  ? 'Aprovou'
                                  : rev.kind === 'changes_requested'
                                    ? 'Ajuste'
                                    : 'Comentário'}
                              </span>
                            </div>
                            {rev.message && (
                              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{rev.message}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
