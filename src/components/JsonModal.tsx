import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Download,
  FileText,
  Layers,
  Play,
  PlusCircle,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import {
  aiArchitectFunnelApi,
  feedIncrementalJsonApi,
  fetchLayeredJsonApi,
  type AiArchitectClientResult,
} from '../lib/api';
import {
  previewIncrementalJson,
  type IncrementalFeedMode,
  type LayeredJsonBundle,
} from '../shared/fractalFunnel';
import type {
  BrandRecord,
  CompanyRecord,
  Funnel,
  FunnelAssetRecord,
  FunnelOwnerEntityType,
  ProductRecord,
} from '../shared/types';
import type { BrainGoal, BrainItem, BrainTask } from '../shared/brainTypes';

interface JsonModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentFunnel: Funnel | null;
  allFunnels?: Funnel[];
  companies?: CompanyRecord[];
  brands?: BrandRecord[];
  products?: ProductRecord[];
  brainItems?: BrainItem[];
  brainTasks?: BrainTask[];
  brainGoals?: BrainGoal[];
  activeFunnelAssets?: FunnelAssetRecord[];
  initialTab?: 'import' | 'layers' | 'feed' | 'export' | 'optimize_ai' | 'doc_ai';
  initialFeedTarget?: { funnelId: string; label: string; ownerType?: FunnelOwnerEntityType; ownerId?: string };
  onImportJson: (parsedJson: unknown) => Promise<void>;
  onFractalChanged?: (funnel: Funnel, msg: string) => Promise<void>;
}

const SAMPLE_JSON = {
  name: 'Funil Tráfego Meta + Disparo WhatsApp',
  description: 'Criado instantaneamente via JSON com auto-layout e taxas de conversão.',
  category: 'disparo',
  mode: 'simulate',
  nodes: [
    { id: 'src1', type: 'meta_ads', label: 'Meta Ads — Lead Gen', visitors: 15000, cost: 6500 },
    { id: 'pg1', type: 'optin', label: 'Página Captura VIP', subtitle: '/vip-whatsapp' },
    { id: 'act1', type: 'whatsapp_flow', label: 'Disparo WhatsApp Boas-Vindas', openRate: 89, clickRate: 42 },
    { id: 'pg2', type: 'vsl', label: 'Página Oferta Especial', subtitle: '/oferta' },
    { id: 'pg3', type: 'checkout', label: 'Checkout Pix/Cartão' },
    { id: 'buy1', type: 'purchase', label: 'Venda Confirmada', avgTicket: 247 },
  ],
  edges: [
    { source: 'src1', target: 'pg1', label: 'Cliques', conversionRate: 100 },
    { source: 'pg1', target: 'act1', label: 'Cadastrou', conversionRate: 38 },
    { source: 'act1', target: 'pg2', label: 'Clicou no Whats', conversionRate: 42 },
    { source: 'pg2', target: 'pg3', label: 'Botão Comprar', conversionRate: 22 },
    { source: 'pg3', target: 'buy1', label: 'Pagou', conversionRate: 45 },
  ],
};

const SAMPLE_FEED_JSON = {
  name: 'Subfunil Interno · Retenção & Pitch',
  description: 'Camada alimentada incrementalmente via JSON.',
  nodes: [
    { id: 'hook', type: 'vsl', label: 'Hook (0–60s)', visitors: 10000, conversionRate: 68 },
    { id: 'hist', type: 'video_retention', label: 'História & Mecanismo', visitors: 6800, conversionRate: 45 },
    { id: 'pitch', type: 'landing', label: 'Pitch + Botão CTA', visitors: 3060, conversionRate: 28 },
    { id: 'wa', type: 'whatsapp_flow', label: 'Resgate de Quem Saiu', visitors: 2200, conversionRate: 14 },
  ],
  edges: [
    { source: 'hook', target: 'hist', label: 'Reteve 1min', conversionRate: 68 },
    { source: 'hist', target: 'pitch', label: 'Assistiu Pitch', conversionRate: 45 },
    { source: 'pitch', target: 'wa', label: 'Saiu sem clicar', conversionRate: 72, edgeKind: 'recovery' },
  ],
};

export function JsonModal({
  isOpen,
  onClose,
  currentFunnel,
  allFunnels = [],
  companies = [],
  brands = [],
  products = [],
  brainItems = [],
  brainTasks = [],
  brainGoals = [],
  activeFunnelAssets = [],
  initialTab,
  initialFeedTarget,
  onImportJson,
  onFractalChanged,
}: JsonModalProps) {
  const [tab, setTab] = useState<'import' | 'layers' | 'feed' | 'export' | 'optimize_ai' | 'doc_ai'>(
    initialTab ?? 'layers',
  );
  const [layerView, setLayerView] = useState<'macro' | 'parent' | 'current' | 'expanded'>('macro');
  const [layeredBundle, setLayeredBundle] = useState<LayeredJsonBundle | null>(null);
  const [loadingLayers, setLoadingLayers] = useState(false);

  const [jsonText, setJsonText] = useState(() => JSON.stringify(SAMPLE_JSON, null, 2));
  const [feedText, setFeedText] = useState(() => JSON.stringify(SAMPLE_FEED_JSON, null, 2));
  const [feedMode, setFeedMode] = useState<IncrementalFeedMode>('attach_child');
  const [feedTargetKey, setFeedTargetKey] = useState<string>('');

  const [rawOptimizeText, setRawOptimizeText] = useState('');
  const [docFunnelName, setDocFunnelName] = useState('');
  const [docText, setDocText] = useState('');
  const [selectedBrandId, setSelectedBrandId] = useState('');
  const [aiResult, setAiResult] = useState<AiArchitectClientResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiElapsedSec, setAiElapsedSec] = useState(0);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialTab) setTab(initialTab);
    if (initialFeedTarget) {
      if (initialFeedTarget.ownerType && initialFeedTarget.ownerId) {
        setFeedTargetKey(`${initialFeedTarget.ownerType}:${initialFeedTarget.ownerId}:${initialFeedTarget.funnelId}`);
      } else {
        setFeedTargetKey(`funnel:${initialFeedTarget.funnelId}:${initialFeedTarget.funnelId}`);
      }
    } else if (currentFunnel && !feedTargetKey) {
      setFeedTargetKey(`funnel:${currentFunnel.id}:${currentFunnel.id}`);
    }
  }, [isOpen, initialTab, initialFeedTarget, currentFunnel]);

  useEffect(() => {
    if (!isOpen || tab !== 'layers') return;
    setLoadingLayers(true);
    fetchLayeredJsonApi(currentFunnel?.id)
      .then((bundle) => setLayeredBundle(bundle))
      .catch(() => {})
      .finally(() => setLoadingLayers(false));
  }, [isOpen, tab, currentFunnel?.id]);

  useEffect(() => {
    if (!aiLoading) {
      setAiElapsedSec(0);
      return;
    }
    const id = setInterval(() => setAiElapsedSec((s) => Number((s + 0.5).toFixed(1))), 500);
    return () => clearInterval(id);
  }, [aiLoading]);

  const feedTargetOptions = useMemo(() => {
    const opts: Array<{
      key: string;
      group: string;
      label: string;
      ownerType: FunnelOwnerEntityType;
      ownerId: string;
      funnelId?: string;
    }> = [];

    for (const c of companies) {
      opts.push({
        key: `company:${c.id}:`,
        group: 'Empresas (Macro)',
        label: `Empresa · ${c.name}`,
        ownerType: 'company',
        ownerId: c.id,
      });
    }
    for (const b of brands) {
      opts.push({
        key: `brand:${b.id}:`,
        group: 'Marcas',
        label: `Marca · ${b.name}`,
        ownerType: 'brand',
        ownerId: b.id,
      });
    }
    for (const p of products) {
      opts.push({
        key: `product:${p.id}:`,
        group: 'Produtos',
        label: `Produto · ${p.name}`,
        ownerType: 'product',
        ownerId: p.id,
      });
    }
    for (const f of allFunnels) {
      opts.push({
        key: `funnel:${f.id}:${f.id}`,
        group: 'Funis',
        label: `Funil · ${f.name}`,
        ownerType: 'funnel',
        ownerId: f.id,
        funnelId: f.id,
      });
    }
    if (currentFunnel) {
      for (const n of currentFunnel.nodes) {
        opts.push({
          key: `node:${n.id}:${currentFunnel.id}`,
          group: `Etapas de "${currentFunnel.name}"`,
          label: `Card · ${n.label}`,
          ownerType: 'node',
          ownerId: n.id,
          funnelId: currentFunnel.id,
        });
      }
      for (const z of currentFunnel.zones ?? []) {
        opts.push({
          key: `zone:${z.id}:${currentFunnel.id}`,
          group: `Fases de "${currentFunnel.name}"`,
          label: `Fase · ${z.label}`,
          ownerType: 'zone',
          ownerId: z.id,
          funnelId: currentFunnel.id,
        });
      }
      for (const v of currentFunnel.variations ?? []) {
        opts.push({
          key: `variation:${v.id}:${currentFunnel.id}`,
          group: `Variações A/B de "${currentFunnel.name}"`,
          label: `Variação · ${v.name}`,
          ownerType: 'variation',
          ownerId: v.id,
          funnelId: currentFunnel.id,
        });
      }
      for (const n of currentFunnel.nodes) {
        for (const cr of n.dossier?.creatives ?? []) {
          opts.push({
            key: `creative:${cr.id}:${currentFunnel.id}`,
            group: 'Criativos (Dossiê)',
            label: `Criativo · ${cr.name} (${n.label})`,
            ownerType: 'creative',
            ownerId: cr.id,
            funnelId: currentFunnel.id,
          });
        }
        for (const sc of n.dossier?.scripts ?? []) {
          opts.push({
            key: `script:${sc.id}:${currentFunnel.id}`,
            group: 'Scripts (Dossiê)',
            label: `Script · ${sc.title} (${n.label})`,
            ownerType: 'script',
            ownerId: sc.id,
            funnelId: currentFunnel.id,
          });
        }
        for (const th of n.dossier?.testHistory ?? []) {
          opts.push({
            key: `test:${th.id}:${currentFunnel.id}`,
            group: 'Testes (Dossiê)',
            label: `Teste · ${th.hypothesis} (${n.label})`,
            ownerType: 'test',
            ownerId: th.id,
            funnelId: currentFunnel.id,
          });
        }
      }
      for (const asset of activeFunnelAssets) {
        opts.push({
          key: `asset:${asset.id}:${currentFunnel.id}`,
          group: 'Arquivos / Assets',
          label: `Asset · ${asset.originalName}`,
          ownerType: 'asset',
          ownerId: asset.id,
          funnelId: currentFunnel.id,
        });
      }
    }
    for (const item of brainItems) {
      opts.push({
        key: `brain_item:${item.id}:${item.funnelId ?? ''}`,
        group: 'Cérebro (Itens)',
        label: `Cérebro · ${item.title}`,
        ownerType: 'brain_item',
        ownerId: item.id,
        funnelId: item.funnelId,
      });
    }
    for (const task of brainTasks) {
      opts.push({
        key: `task:${task.id}:${task.funnelId ?? ''}`,
        group: 'Cérebro (Tarefas)',
        label: `Tarefa · ${task.title}`,
        ownerType: 'task',
        ownerId: task.id,
        funnelId: task.funnelId,
      });
    }
    for (const goal of brainGoals) {
      opts.push({
        key: `goal:${goal.id}:`,
        group: 'Cérebro (Metas / OKRs)',
        label: `Meta · ${goal.title}`,
        ownerType: 'goal',
        ownerId: goal.id,
      });
    }
    return opts;
  }, [companies, brands, products, allFunnels, currentFunnel, brainItems, brainTasks, brainGoals, activeFunnelAssets]);

  const selectedFeedTarget = useMemo(
    () => feedTargetOptions.find((o) => o.key === feedTargetKey) ?? feedTargetOptions[0] ?? null,
    [feedTargetOptions, feedTargetKey],
  );

  const feedPreview = useMemo(() => {
    if (tab !== 'feed') return null;
    return previewIncrementalJson({
      allFunnels,
      mode: feedMode,
      targetFunnelId: selectedFeedTarget?.funnelId,
      targetLabel: selectedFeedTarget?.label ?? 'Destino selecionado',
      rawText: feedText,
    });
  }, [tab, allFunnels, feedMode, selectedFeedTarget, feedText]);

  const groupedTargets = useMemo(() => {
    const map = new Map<string, typeof feedTargetOptions>();
    for (const opt of feedTargetOptions) {
      const arr = map.get(opt.group) ?? [];
      arr.push(opt);
      map.set(opt.group, arr);
    }
    return Array.from(map.entries());
  }, [feedTargetOptions]);

  if (!isOpen) return null;

  const activeLayerJson = (() => {
    if (!layeredBundle) return '';
    if (layerView === 'macro') return JSON.stringify(layeredBundle.macro, null, 2);
    if (layerView === 'parent') {
      return layeredBundle.parent
        ? JSON.stringify(layeredBundle.parent, null, 2)
        : '// Este funil já é uma camada Macro (não possui funil mãe acima).';
    }
    if (layerView === 'expanded') return JSON.stringify(layeredBundle.expanded, null, 2);
    return JSON.stringify(layeredBundle.current, null, 2);
  })();

  const exportPayload = currentFunnel
    ? JSON.stringify(
        {
          id: currentFunnel.id,
          name: currentFunnel.name,
          description: currentFunnel.description,
          category: currentFunnel.category,
          mode: currentFunnel.mode,
          companyId: currentFunnel.companyId,
          brandId: currentFunnel.brandId,
          parentFunnelId: currentFunnel.parentFunnelId,
          ownerEntityType: currentFunnel.ownerEntityType,
          ownerEntityId: currentFunnel.ownerEntityId,
          ownerEntityLabel: currentFunnel.ownerEntityLabel,
          interfacePorts: currentFunnel.interfacePorts ?? [],
          subfunnelLinks: currentFunnel.subfunnelLinks ?? {},
          zones: currentFunnel.zones ?? [],
          ownerRoster: currentFunnel.ownerRoster ?? [],
          nodes: currentFunnel.nodes,
          edges: currentFunnel.edges,
          documents: currentFunnel.documents ?? [],
        },
        null,
        2,
      )
    : '';

  const handleImport = async () => {
    setError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      setError('JSON com erro de sintaxe. Verifique vírgulas, aspas e chaves.');
      return;
    }

    setSubmitting(true);
    try {
      const selectedBrand = selectedBrandId ? brands.find((b) => b.id === selectedBrandId) : undefined;
      const enriched =
        selectedBrand && parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? { ...(parsed as Record<string, unknown>), companyId: selectedBrand.companyId, brandId: selectedBrand.id }
          : parsed;
      await onImportJson(enriched);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao construir funil via JSON.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFeedApply = async () => {
    if (!feedPreview?.valid || !selectedFeedTarget) return;
    setError(null);
    setSubmitting(true);
    try {
      const parsed = JSON.parse(feedText);
      const res = await feedIncrementalJsonApi({
        mode: feedMode,
        targetOwnerType: selectedFeedTarget.ownerType,
        targetOwnerId: selectedFeedTarget.ownerId,
        targetOwnerLabel: selectedFeedTarget.label,
        targetFunnelId: selectedFeedTarget.funnelId,
        payload: parsed,
      });
      const msg =
        feedMode === 'attach_child'
          ? `Subfunil "${res.funnel.name}" acoplado em ${selectedFeedTarget.label}${res.nestedCreatedCount > 0 ? ` (+${res.nestedCreatedCount} sub-camada(s))` : ''}.`
          : feedMode === 'merge_current'
            ? `Camada mesclada em ${selectedFeedTarget.label} (snapshot salvo).`
            : `Camada substituída em ${selectedFeedTarget.label} (snapshot salvo).`;
      if (onFractalChanged) {
        await onFractalChanged(res.funnel, msg);
      }
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao alimentar JSON incremental.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunAiArchitect = async (mode: 'optimize_json' | 'from_doc') => {
    setError(null);
    setAiResult(null);
    const rawInput = mode === 'optimize_json' ? rawOptimizeText : docText;
    if (!rawInput.trim()) {
      setError(
        mode === 'optimize_json'
          ? 'Cole o JSON bruto que você deseja limpar e otimizar com a IA.'
          : 'Cole o texto, playbook ou documento da operação para gerar o funil.',
      );
      return;
    }

    setAiLoading(true);
    try {
      const res = await aiArchitectFunnelApi({
        mode,
        rawInput,
        funnelName: mode === 'from_doc' && docFunnelName.trim() ? docFunnelName.trim() : undefined,
        brandId: selectedBrandId || undefined,
      });
      setAiResult(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Falha ao gerar estrutura com IA.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleApplyAiResult = async () => {
    if (!aiResult) return;
    setError(null);
    setSubmitting(true);
    try {
      const selectedBrand = selectedBrandId ? brands.find((b) => b.id === selectedBrandId) : undefined;
      const payload = selectedBrand
        ? { ...aiResult.funnelPayload, companyId: selectedBrand.companyId, brandId: selectedBrand.id }
        : aiResult.funnelPayload;
      await onImportJson(payload);
      setAiResult(null);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao construir funil otimizado no canvas.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyText = async (text: string) => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadText = (text: string, filename: string) => {
    if (!text) return;
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-4xl flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                JSON em Camadas, Alimentador & Arquiteto IA
              </h2>
              <p className="text-xs text-slate-500">
                Visualize o JSON Macro, Mãe, Camada atual ou Expandido — e vá jogando novos JSONs em qualquer peça.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setTab('layers');
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                tab === 'layers' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Camadas (JSON)
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('feed');
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                tab === 'feed' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              Alimentar (Incremental)
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('import');
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'import' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Importar Novo
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('optimize_ai');
                setError(null);
                setAiResult(null);
                if (!rawOptimizeText && currentFunnel) {
                  setRawOptimizeText(exportPayload);
                }
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                tab === 'optimize_ai'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5" />
              Otimizar IA
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('doc_ai');
                setError(null);
                setAiResult(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                tab === 'doc_ai'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Via Doc (IA)
            </button>
            <button
              type="button"
              disabled={!currentFunnel}
              onClick={() => {
                setTab('export');
                setError(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'export'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : !currentFunnel
                    ? 'text-slate-400 cursor-not-allowed'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Exportar Atual
            </button>
          </div>

          {brands.length > 0 && (tab === 'import' || tab === 'optimize_ai' || tab === 'doc_ai') && (
            <select
              value={selectedBrandId}
              onChange={(e) => setSelectedBrandId(e.target.value)}
              className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 cursor-pointer"
            >
              <option value="">Avulso (sem marca)</option>
              {brands.map((b) => {
                const comp = companies.find((c) => c.id === b.companyId);
                return (
                  <option key={b.id} value={b.id}>
                    {comp ? `${comp.name} · ` : ''}
                    {b.name}
                  </option>
                );
              })}
            </select>
          )}
        </div>

        <div className="p-5 flex-1 overflow-y-auto flex flex-col gap-3">
          {/* TAB: LAYERED JSON VIEW */}
          {tab === 'layers' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {([
                    { id: 'macro', label: 'JSON Macro (Árvore Leve)' },
                    { id: 'parent', label: 'JSON Mãe' },
                    { id: 'current', label: 'Camada Atual' },
                    { id: 'expanded', label: 'Completo (Expandido)' },
                  ] as const).map((lv) => (
                    <button
                      key={lv.id}
                      type="button"
                      onClick={() => setLayerView(lv.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                        layerView === lv.id
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-800'
                          : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {lv.label}
                    </button>
                  ))}
                </div>
                {layeredBundle && (
                  <div className="text-[11px] font-mono text-slate-500">
                    {layeredBundle.stats.rootFunnels} macro · {layeredBundle.stats.subfunnels} subfunis · nível atual {layeredBundle.stats.currentDepth}
                  </div>
                )}
              </div>

              <pre className="w-full h-80 overflow-auto font-mono text-[11px] bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-slate-800">
                {loadingLayers ? 'Montando árvore de camadas JSON...' : activeLayerJson}
              </pre>

              <div className="flex items-center justify-between pt-1">
                <p className="text-xs text-slate-500">
                  {layerView === 'macro'
                    ? 'Visão leve com Empresas, Marcas, Produtos e referências de todos os funis.'
                    : layerView === 'parent'
                      ? 'Funil mãe imediatamente acima da camada aberta.'
                      : layerView === 'expanded'
                        ? 'Inclui todos os subfunis filhos expandidos recursivamente.'
                        : 'Apenas a camada aberta, com IDs leves apontando para os filhos.'}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleDownloadText(activeLayerJson, `vektor-${layerView}-${currentFunnel?.id ?? 'all'}.json`)
                    }
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Baixar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyText(activeLayerJson)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copiado' : 'Copiar Camada'}
                  </button>
                </div>
              </div>
            </>
          )}

          {/* TAB: INCREMENTAL JSON FEEDER */}
          {tab === 'feed' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Onde encaixar este JSON?
                  </label>
                  <select
                    value={selectedFeedTarget?.key ?? ''}
                    onChange={(e) => setFeedTargetKey(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
                  >
                    {groupedTargets.map(([group, opts]) => (
                      <optgroup key={group} label={group}>
                        {opts.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Modo de alimentação
                  </label>
                  <select
                    value={feedMode}
                    onChange={(e) => setFeedMode(e.target.value as IncrementalFeedMode)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-800"
                  >
                    <option value="attach_child">Anexar como Subfunil Filho (nova camada)</option>
                    <option
                      value="merge_current"
                      disabled={!selectedFeedTarget?.funnelId}
                    >
                      Mesclar na Camada Atual (mantém o existente)
                    </option>
                    <option
                      value="replace_current"
                      disabled={!selectedFeedTarget?.funnelId}
                    >
                      Substituir Conteúdo da Camada (salva snapshot antes)
                    </option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-600">
                  Cole o JSON parcial ou completo (suporta sub-camadas aninhadas em expandedChildFunnel):
                </span>
                <button
                  type="button"
                  onClick={() => setFeedText(JSON.stringify(SAMPLE_FEED_JSON, null, 2))}
                  className="text-[11px] font-medium text-emerald-700 hover:underline cursor-pointer"
                >
                  Carregar exemplo de subfunil
                </button>
              </div>

              <textarea
                value={feedText}
                onChange={(e) => setFeedText(e.target.value)}
                spellCheck={false}
                className="w-full h-52 font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 resize-y"
              />

              {/* Live Safe Preview / Diff */}
              {feedPreview && (
                <div
                  className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
                    feedPreview.valid
                      ? 'bg-emerald-50/50 border-emerald-200 text-emerald-950'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  <div className="font-semibold flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5" />
                    <span>{feedPreview.valid ? 'Prévia Segura (pronto para alimentar)' : 'Ajuste necessário'}</span>
                  </div>
                  {feedPreview.error && <p>{feedPreview.error}</p>}
                  {feedPreview.summaryLines.map((line, i) => (
                    <p key={i} className="text-[11.5px] opacity-90">
                      • {line}
                    </p>
                  ))}
                  {feedPreview.warnings.map((w, i) => (
                    <p key={i} className="text-[11px] text-amber-800 flex items-center gap-1 pt-0.5">
                      <AlertTriangle className="w-3 h-3 shrink-0" />
                      <span>{w}</span>
                    </p>
                  ))}
                </div>
              )}

              {error && (
                <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={!feedPreview?.valid || submitting || !selectedFeedTarget}
                  onClick={handleFeedApply}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  {submitting ? 'Alimentando...' : 'Aplicar nesta Camada'}
                </button>
              </div>
            </>
          )}

          {/* TAB: IMPORT */}
          {tab === 'import' && (
            <>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setJsonText(JSON.stringify(SAMPLE_JSON, null, 2));
                    setError(null);
                  }}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer"
                >
                  Carregar Exemplo Completo
                </button>
              </div>
              <textarea
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                spellCheck={false}
                className="w-full h-80 font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 resize-none"
                placeholder='{"name": "Meu Funil", "nodes": [...], "edges": [...]}'
              />
              {error && (
                <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {error}
                </div>
              )}
              <div className="flex items-center justify-between pt-1 gap-3">
                <p className="text-xs text-slate-500">
                  Cria um novo funil Macro no Canvas a partir deste JSON.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleImport}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {submitting ? 'Construindo...' : 'Construir Funil no Canvas'}
                  </button>
                </div>
              </div>
            </>
          )}

          {/* TAB: AI ARCHITECT */}
          {(tab === 'optimize_ai' || tab === 'doc_ai') && (
            <>
              {tab === 'doc_ai' && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Nome do Novo Funil (opcional)
                  </label>
                  <input
                    type="text"
                    value={docFunnelName}
                    onChange={(e) => setDocFunnelName(e.target.value)}
                    placeholder="Ex: Funil Operacional Disparo WhatsApp + Closer"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500"
                  />
                </div>
              )}
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  {tab === 'optimize_ai'
                    ? 'Cole o JSON bruto (mesmo cheio de condition_if ou muitos cards):'
                    : 'Cole o SOP, playbook, briefing ou transcrição do funil:'}
                </label>
                <textarea
                  value={tab === 'optimize_ai' ? rawOptimizeText : docText}
                  onChange={(e) =>
                    tab === 'optimize_ai'
                      ? setRawOptimizeText(e.target.value)
                      : setDocText(e.target.value)
                  }
                  spellCheck={false}
                  className={`w-full ${aiResult ? 'h-40' : 'h-64'} ${
                    tab === 'optimize_ai' ? 'font-mono' : 'font-sans'
                  } text-xs bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 resize-y`}
                />
              </div>

              {error && (
                <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {error}
                </div>
              )}

              {aiResult && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
                  <div className="text-xs font-semibold text-indigo-950 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                    <span>{aiResult.funnelPayload.name}</span>
                  </div>
                  <p className="text-xs text-slate-700">{aiResult.summary}</p>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={aiLoading}
                  onClick={() => handleRunAiArchitect(tab === 'optimize_ai' ? 'optimize_json' : 'from_doc')}
                  className="px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-60 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  {aiLoading
                    ? `Arquitetando (${aiElapsedSec}s)...`
                    : aiResult
                      ? 'Gerar Novamente'
                      : tab === 'optimize_ai'
                        ? 'Reconstruir JSON (IA)'
                        : 'Gerar Funil com IA'}
                </button>
                {aiResult && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleApplyAiResult}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {submitting ? 'Construindo...' : 'Construir no Canvas'}
                  </button>
                )}
              </div>
            </>
          )}

          {/* TAB: EXPORT */}
          {tab === 'export' && (
            <>
              <pre className="w-full h-80 overflow-auto font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-slate-800">
                {exportPayload}
              </pre>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleDownloadText(exportPayload, `${currentFunnel?.id ?? 'funnel'}.json`)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Baixar .json
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyText(exportPayload)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copiado' : 'Copiar JSON'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
