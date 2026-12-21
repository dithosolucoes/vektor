import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  History,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  SYNC_ENTITY_LABELS,
  SYNC_ENTITY_ORDER,
  type EcosystemApplyResult,
  type EcosystemItemResolution,
  type EcosystemSnapshotSummary,
  type EcosystemSyncPlan,
  type SyncAction,
  type SyncPlanItem,
} from '../shared/ecosystemSyncTypes.ts';
import {
  applyEcosystemSyncApi,
  fetchEcosystemSnapshotsApi,
  getEcosystemExportUrl,
  previewEcosystemZipApi,
  restoreEcosystemSnapshotApi,
} from '../lib/ecosystemSyncApi.ts';

interface EcosystemSyncPanelProps {
  onSynced: (message: string) => Promise<void>;
}

const ACTION_META: Record<
  SyncAction,
  { label: string; badgeClass: string; borderClass: string }
> = {
  create: {
    label: 'Criar novo',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    borderClass: 'border-emerald-200',
  },
  update: {
    label: 'Atualizar',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    borderClass: 'border-blue-200',
  },
  keep: {
    label: 'Manter igual',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    borderClass: 'border-slate-200',
  },
  conflict: {
    label: 'Revisar dúvida',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    borderClass: 'border-amber-300',
  },
};

const FORMAT_LABELS: Record<EcosystemSyncPlan['detectedFormat'], string> = {
  ecosystem_zip: 'Ecossistema completo (workspace.json)',
  partial_zip: 'Pacote parcial (empresas/marcas/produtos)',
  funnel_zip: 'Funil / pacote legado',
  folder_hints: 'Estrutura por pastas detectada',
};

function formatDiffValue(val: unknown): string {
  if (val === null || val === undefined || val === '') return '(vazio)';
  if (Array.isArray(val)) return val.length === 0 ? '[]' : val.join(', ');
  if (typeof val === 'object') {
    const s = JSON.stringify(val);
    return s.length > 72 ? `${s.slice(0, 72)}…` : s;
  }
  const s = String(val);
  return s.length > 72 ? `${s.slice(0, 72)}…` : s;
}

export function EcosystemSyncPanel({ onSynced }: EcosystemSyncPanelProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<EcosystemSyncPlan | null>(null);
  const [resolutions, setResolutions] = useState<Record<string, EcosystemItemResolution>>({});
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(new Set());
  const [filterAction, setFilterAction] = useState<'all' | SyncAction>('all');
  const [applyResult, setApplyResult] = useState<EcosystemApplyResult | null>(null);
  const [snapshots, setSnapshots] = useState<EcosystemSnapshotSummary[]>([]);
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const loadSnapshots = async () => {
    try {
      const res = await fetchEcosystemSnapshotsApi();
      setSnapshots(res.snapshots);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    void loadSnapshots();
  }, []);

  const handleFile = async (file: File) => {
    setBusy(true);
    setError(null);
    setApplyResult(null);
    try {
      const { plan: nextPlan } = await previewEcosystemZipApi(file);
      setPlan(nextPlan);
      const initial: Record<string, EcosystemItemResolution> = {};
      const autoExpand = new Set<string>();
      for (const item of nextPlan.items) {
        initial[item.key] = {
          action: item.defaultResolution,
          targetId: item.matchedId,
        };
        if (item.action === 'conflict' || item.diffs.length > 0) {
          autoExpand.add(item.key);
        }
      }
      setResolutions(initial);
      setExpandedKeys(autoExpand);
      setFilterAction(nextPlan.summary.conflict > 0 ? 'conflict' : 'all');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao analisar o arquivo ZIP.');
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleApply = async () => {
    if (!plan) return;
    setBusy(true);
    setError(null);
    try {
      const res = await applyEcosystemSyncApi({
        planId: plan.planId,
        resolutions,
      });
      setApplyResult(res);
      setPlan(null);
      await loadSnapshots();
      await onSynced(
        `Ecossistema sincronizado: ${res.created} criado(s), ${res.updated} atualizado(s), ${res.assetsImported} arquivo(s).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao aplicar sincronização.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (snapshotId: string) => {
    setRestoringId(snapshotId);
    setError(null);
    try {
      await restoreEcosystemSnapshotApi(snapshotId);
      setApplyResult(null);
      await loadSnapshots();
      await onSynced('Ponto de restauração aplicado com sucesso (leads e eventos preservados).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao restaurar ponto de segurança.');
    } finally {
      setRestoringId(null);
    }
  };

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const visibleItems: SyncPlanItem[] = plan
    ? [...plan.items]
        .sort(
          (a, b) =>
            SYNC_ENTITY_ORDER.indexOf(a.entityType) - SYNC_ENTITY_ORDER.indexOf(b.entityType),
        )
        .filter((i) => filterAction === 'all' || i.action === filterAction)
    : [];

  const plannedChangesCount = plan
    ? plan.items.filter((i) => {
        const res = resolutions[i.key]?.action ?? i.defaultResolution;
        return res !== 'skip';
      }).length
    : 0;

  return (
    <div className="space-y-4">
      <input
        ref={fileRef}
        type="file"
        accept=".zip,application/zip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
        }}
      />

      {/* Top banner: Safety guarantees + Export full ecosystem */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-slate-900 font-semibold text-xs">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            Sincronização Macro → Micro (com Modo Raio-X)
          </div>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Suporta Empresas, Marcas, Produtos, Funis, Etapas, Tarefas e Arquivos em um único ZIP (completo ou parcial).
            <strong> Nada é apagado automaticamente</strong> e um ponto de restauração é salvo antes de aplicar.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href={getEcosystemExportUrl()}
            download
            className="px-3 py-2 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg text-[11px] font-medium text-slate-800 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Tudo (.ZIP)
          </a>
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
            Analisar ZIP
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-[11px] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Done state with 1-click Undo */}
      {applyResult && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-emerald-900 text-xs">
                  Sincronização aplicada com segurança!
                </div>
                <div className="text-[11px] text-emerald-800 mt-0.5">
                  {applyResult.created} criado(s) · {applyResult.updated} atualizado(s) ·{' '}
                  {applyResult.kept} mantido(s) · {applyResult.skipped} ignorado(s) ·{' '}
                  {applyResult.assetsImported} arquivo(s) anexado(s)
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={restoringId === applyResult.snapshotId}
              onClick={() => void handleRestore(applyResult.snapshotId)}
              className="px-2.5 py-1.5 bg-white hover:bg-emerald-100 border border-emerald-300 text-emerald-900 rounded-lg text-[11px] font-medium flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              {restoringId === applyResult.snapshotId ? 'Desfazendo...' : 'Desfazer tudo'}
            </button>
          </div>
          {applyResult.errors.length > 0 && (
            <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5 space-y-0.5">
              {applyResult.errors.map((e, i) => (
                <div key={i}>• {e}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Empty upload prompt when no plan is open */}
      {!plan && !applyResult && (
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="w-full py-10 px-6 border-2 border-dashed border-slate-300 hover:border-slate-500 rounded-xl bg-white hover:bg-slate-50/80 transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
        >
          {busy ? (
            <>
              <Loader2 className="w-7 h-7 text-slate-600 animate-spin" />
              <div className="text-xs font-semibold text-slate-800">Fazendo Raio-X do pacote...</div>
              <div className="text-[11px] text-slate-500">Nada foi alterado ainda.</div>
            </>
          ) : (
            <>
              <Upload className="w-7 h-7 text-slate-400" />
              <div className="text-xs font-semibold text-slate-800">
                Enviar arquivo .ZIP para prévia inteligente
              </div>
              <div className="text-[11px] text-slate-500 max-w-md">
                Aceita o ecossistema completo (exportado acima), um pacote parcial (ex.: só produtos ou só tarefas) ou pastas organizadas por empresa/marca/funil.
              </div>
            </>
          )}
        </button>
      )}

      {/* Preview of Impact (Raio-X) */}
      {plan && (
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-slate-900">
                Prévia de Impacto: {plan.sourceLabel}
              </div>
              <div className="text-[11px] text-slate-500">
                {FORMAT_LABELS[plan.detectedFormat]} · {plan.items.length} item(ns) analisado(s) ·{' '}
                {plan.summary.assetsCount} arquivo(s) anexo(s)
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `Todos (${plan.items.length})` },
                  { id: 'create', label: `Criar (${plan.summary.create})` },
                  { id: 'update', label: `Atualizar (${plan.summary.update})` },
                  { id: 'keep', label: `Manter (${plan.summary.keep})` },
                  { id: 'conflict', label: `Dúvidas (${plan.summary.conflict})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterAction(f.id)}
                  className={`px-2 py-1 rounded text-[10px] font-medium border cursor-pointer ${
                    filterAction === f.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {visibleItems.length === 0 ? (
              <div className="p-6 text-center text-[11px] text-slate-400">
                Nenhum item neste filtro.
              </div>
            ) : (
              visibleItems.map((item) => {
                const meta = ACTION_META[item.action];
                const isExpanded = expandedKeys.has(item.key);
                const resolution = resolutions[item.key] ?? {
                  action: item.defaultResolution,
                  targetId: item.matchedId,
                };

                return (
                  <div key={item.key} className="p-3 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleExpand(item.key)}
                          className="mt-0.5 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                        >
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                              {SYNC_ENTITY_LABELS[item.entityType]}
                            </span>
                            <span className="text-xs font-semibold text-slate-900 truncate">
                              {item.label}
                            </span>
                            <span
                              className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${meta.badgeClass}`}
                            >
                              {meta.label}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 mt-0.5">
                            {item.hierarchyPath} · {item.reason}
                          </div>
                        </div>
                      </div>

                      {/* Resolution selector */}
                      <select
                        value={
                          resolution.action === 'update' && resolution.targetId
                            ? `update:${resolution.targetId}`
                            : resolution.action
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val.startsWith('update:')) {
                            setResolutions((prev) => ({
                              ...prev,
                              [item.key]: { action: 'update', targetId: val.slice(7) },
                            }));
                          } else {
                            setResolutions((prev) => ({
                              ...prev,
                              [item.key]: {
                                action: val as EcosystemItemResolution['action'],
                                targetId: val === 'update' ? item.matchedId : undefined,
                              },
                            }));
                          }
                        }}
                        className="px-2 py-1 border border-slate-200 rounded text-[11px] bg-white text-slate-800 shrink-0 cursor-pointer"
                      >
                        <option value="skip">Ignorar / Manter</option>
                        <option value="create">Criar como novo</option>
                        {item.matchedId && (
                          <option value={`update:${item.matchedId}`}>Atualizar existente</option>
                        )}
                        {item.candidateMatches?.map((cand) => (
                          <option key={cand.id} value={`update:${cand.id}`}>
                            Atualizar: {cand.label} {cand.hint ? `(${cand.hint})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    {isExpanded && item.diffs.length > 0 && (
                      <div className="ml-6 rounded-lg bg-slate-50 border border-slate-200 p-2.5 space-y-1">
                        {item.diffs.map((d, idx) => (
                          <div
                            key={`${d.field}-${idx}`}
                            className="flex flex-wrap items-center gap-1.5 text-[10px]"
                          >
                            <span className="font-semibold text-slate-600">{d.label}:</span>
                            <span className="text-slate-400 line-through">
                              {formatDiffValue(d.before)}
                            </span>
                            <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="text-slate-900 font-medium">
                              {formatDiffValue(d.after)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {plan.summary.skippedFiles.length > 0 && (
            <div className="px-4 py-2 bg-amber-50/70 border-t border-amber-200 text-[10px] text-amber-800">
              Arquivos ignorados ({plan.summary.skippedFiles.length}):{' '}
              {plan.summary.skippedFiles.slice(0, 4).join(', ')}
              {plan.summary.skippedFiles.length > 4 ? '…' : ''}
            </div>
          )}

          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setPlan(null)}
              className="px-3 py-1.5 border border-slate-200 bg-white hover:bg-slate-100 rounded-lg text-[11px] font-medium text-slate-700 cursor-pointer"
            >
              Cancelar prévia
            </button>
            <button
              type="button"
              disabled={busy || (plannedChangesCount === 0 && plan.summary.assetsCount === 0)}
              onClick={() => void handleApply()}
              className="px-4 py-1.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              Aplicar com segurança ({plannedChangesCount} alteração(ões))
            </button>
          </div>
        </div>
      )}

      {/* Safety Snapshots History */}
      {snapshots.length > 0 && (
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
          <button
            type="button"
            onClick={() => setShowSnapshots((v) => !v)}
            className="w-full px-4 py-2.5 flex items-center justify-between text-left hover:bg-slate-50 cursor-pointer"
          >
            <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-700">
              <History className="w-3.5 h-3.5 text-slate-400" />
              Pontos de restauração automáticos ({snapshots.length})
            </div>
            {showSnapshots ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>
          {showSnapshots && (
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {snapshots.map((s) => (
                <div
                  key={s.id}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 text-[11px]"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 truncate">{s.label}</div>
                    <div className="text-[10px] text-slate-400">
                      {new Date(s.createdAt).toLocaleString('pt-BR')} · {s.stats.companies} emp. ·{' '}
                      {s.stats.brands} marcas · {s.stats.products} prod. · {s.stats.funnels} funis
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={restoringId === s.id}
                    onClick={() => void handleRestore(s.id)}
                    className="px-2.5 py-1 border border-slate-200 hover:bg-slate-100 rounded text-[10px] font-medium text-slate-700 flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    {restoringId === s.id ? 'Restaurando...' : 'Restaurar'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
