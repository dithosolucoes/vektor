import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileArchive,
  FolderUp,
  Layers,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import type { Funnel, FunnelAssetRecord } from '../shared/types.ts';
import {
  formatBytes,
  getBoilerplateZipUrl,
  getExportFunnelPackageUrl,
  initFunnelPackageApi,
  uploadFunnelAssetDetailed,
  type PackageImportResponse,
} from '../lib/funnelAssetsApi.ts';
import {
  scanSmartFolderList,
  scanSmartZipFile,
  type DiscoveredAssetSource,
  type SmartScanResult,
} from '../lib/smartPackageScanner.ts';
import { linkExistingSubfunnelApi } from '../lib/api.ts';
import { EcosystemSyncPanel } from './EcosystemSyncPanel.tsx';

interface FunnelPackageModalProps {
  activeFunnel?: Funnel | null;
  onImported: (result: PackageImportResponse) => void;
  onEcosystemSynced?: (message: string) => Promise<void>;
  onOpenAssets?: () => void;
  onClose: () => void;
}

interface UploadProgressState {
  done: number;
  total: number;
  currentLabel: string;
}

const MAX_UPLOAD_CONCURRENCY = 3;
const MAX_SINGLE_FILE_BYTES = 250 * 1024 * 1024; // 250 MB

async function linkSubfunnelViaApi(params: {
  childFunnelId: string;
  parentFunnelId: string;
  parentNodeId?: string;
  ownerEntityLabel?: string;
}): Promise<{ ok: boolean; parentFunnel?: Funnel | null }> {
  const ownerEntityType = params.parentNodeId ? 'node' : 'funnel';
  const ownerEntityId = params.parentNodeId || params.parentFunnelId;
  try {
    const data = await linkExistingSubfunnelApi({
      childFunnelId: params.childFunnelId,
      ownerEntityType,
      ownerEntityId,
      ownerEntityLabel: params.ownerEntityLabel,
      parentFunnelId: params.parentFunnelId,
      relation: 'owned',
    });
    return { ok: true, parentFunnel: data?.parentFunnel ?? null };
  } catch {
    return { ok: false };
  }
}

export function FunnelPackageModal({
  activeFunnel,
  onImported,
  onEcosystemSynced,
  onOpenAssets,
  onClose,
}: FunnelPackageModalProps) {
  const [tab, setTab] = useState<'import' | 'ecosystem' | 'boilerplate' | 'export'>('import');
  const [scan, setScan] = useState<SmartScanResult | null>(null);
  const [autoLinkToRoot, setAutoLinkToRoot] = useState(true);
  const [assetTargetMode, setAssetTargetMode] = useState<'active' | 'new'>(
    activeFunnel ? 'active' : 'new',
  );
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<UploadProgressState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doneResult, setDoneResult] = useState<
    (PackageImportResponse & { funnelsCreated?: number; layersLinked?: number }) | null
  >(null);

  const zipInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const handleZipSelected = async (file: File) => {
    setError(null);
    setDoneResult(null);
    setProgress(null);
    setBusy(true);
    try {
      const result = await scanSmartZipFile(file);
      setScan(result);
    } catch {
      setError(
        'Não foi possível ler este arquivo .zip. Se ele for muito grande, extraia e use "Selecionar Pasta Normal".',
      );
      setScan(null);
    } finally {
      setBusy(false);
    }
  };

  const handleFolderSelected = async (fileList: FileList) => {
    setError(null);
    setDoneResult(null);
    setProgress(null);
    setBusy(true);
    try {
      if (fileList.length === 0) return;
      const result = await scanSmartFolderList(fileList);
      setScan(result);
    } catch {
      setError('Não foi possível ler a pasta selecionada.');
      setScan(null);
    } finally {
      setBusy(false);
    }
  };

  const uploadBatch = async (
    funnelId: string,
    sources: DiscoveredAssetSource[],
    progressState: { done: number; total: number },
    skippedFiles: string[],
    assetsImported: FunnelAssetRecord[],
    onMatch: () => void,
    labelPrefix = '',
  ) => {
    const orderedSources = [...sources].sort((a, b) => {
      const score = (s: DiscoveredAssetSource) => {
        const lower = `${s.relativePath} ${s.displayName}`.toLowerCase();
        if (/_capa\./.test(lower) || /(^|[/_-])capa([._-]|$)/.test(lower)) return 0;
        if (/cover/.test(lower)) return 1;
        return 2;
      };
      return score(a) - score(b);
    });
    let cursor = 0;
    const worker = async () => {
      while (cursor < orderedSources.length) {
        const idx = cursor;
        cursor += 1;
        const item = orderedSources[idx];
        setProgress({
          done: progressState.done,
          total: progressState.total,
          currentLabel: `${labelPrefix}${item.displayName}`,
        });
        try {
          const file = await item.resolveFile();
          if (!file) continue;
          if (file.size > MAX_SINGLE_FILE_BYTES) {
            skippedFiles.push(`${item.relativePath} (acima de 250 MB)`);
            continue;
          }
          const res = await uploadFunnelAssetDetailed({
            funnelId,
            file,
            relativePath: item.relativePath,
            autoMatch: true,
          });
          assetsImported.push(res.asset);
          if (res.matchedNodeId) onMatch();
        } catch (uploadErr) {
          const reason = uploadErr instanceof Error ? uploadErr.message : 'erro no envio';
          skippedFiles.push(`${item.relativePath} (${reason})`);
        } finally {
          progressState.done += 1;
          setProgress({
            done: progressState.done,
            total: progressState.total,
            currentLabel: `${labelPrefix}${item.displayName}`,
          });
        }
      }
    };

    await Promise.all(
      Array.from({ length: Math.min(MAX_UPLOAD_CONCURRENCY, Math.max(1, sources.length)) }, () =>
        worker(),
      ),
    );
  };

  const handleConfirmImport = async () => {
    if (!scan || scan.error) return;
    setError(null);
    setBusy(true);
    setProgress(null);

    try {
      const skippedFiles: string[] = [...scan.warnings];
      const assetsImported: FunnelAssetRecord[] = [];
      let matchedToNodes = 0;
      let brainItemsImported = 0;
      let brainTasksImported = 0;

      // Case 1: Assets-only ZIP / folder (no funnel.json found anywhere)
      if (scan.kind === 'assets_only') {
        let targetFunnel = activeFunnel ?? null;
        if (assetTargetMode === 'new' || !targetFunnel) {
          const init = await initFunnelPackageApi({
            funnelJson: {
              name: `Acervo — ${scan.sourceLabel.replace(/\.zip$/i, '')}`,
              description: 'Criado automaticamente a partir de um pacote de arquivos sem funnel.json.',
              mode: 'simulate',
              nodes: [
                {
                  id: 'n-acervo',
                  type: 'landing',
                  category: 'page',
                  label: 'Acervo Principal',
                  subtitle: `${scan.looseAssets.length} arquivos importados`,
                  x: 120,
                  y: 120,
                  metrics: { visitors: 0, conversionRate: 100, cost: 0, revenue: 0 },
                },
              ],
              edges: [],
            },
          });
          targetFunnel = init.funnel;
        }

        const progressState = { done: 0, total: scan.looseAssets.length };
        setProgress({ done: 0, total: progressState.total, currentLabel: 'Enviando arquivos...' });
        await uploadBatch(
          targetFunnel.id,
          scan.looseAssets,
          progressState,
          skippedFiles,
          assetsImported,
          () => {
            matchedToNodes += 1;
          },
        );

        const done: PackageImportResponse & { funnelsCreated?: number; layersLinked?: number } = {
          funnel: targetFunnel,
          assetsImported,
          brainItemsImported: 0,
          brainTasksImported: 0,
          matchedToNodes,
          skippedFiles,
          funnelsCreated: assetTargetMode === 'new' || !activeFunnel ? 1 : 0,
          layersLinked: 0,
        };
        setDoneResult(done);
        onImported(done);
        return;
      }

      // Case 2: Single OR Multi-layer / Master ZIP (like pacotes/*.zip + MANIFESTO*.json)
      const totalAssetsCount =
        scan.packages.reduce((acc, p) => acc + p.assets.length, 0) + scan.looseAssets.length;
      const progressState = { done: 0, total: totalAssetsCount };
      const createdByKey = new Map<string, Funnel>();
      const createdByDeclaredId = new Map<string, Funnel>();

      setProgress({
        done: 0,
        total: Math.max(1, totalAssetsCount),
        currentLabel: `Criando ${scan.packages.length} funil(is)...`,
      });

      let rootFunnel: Funnel | null = null;
      for (let i = 0; i < scan.packages.length; i += 1) {
        const pkg = scan.packages[i];
        const init = await initFunnelPackageApi({
          funnelJson: pkg.funnelJson,
          brainItems: pkg.brainItems,
          brainTasks: pkg.brainTasks,
        });
        brainItemsImported += init.brainItemsImported;
        brainTasksImported += init.brainTasksImported;
        createdByKey.set(pkg.key, init.funnel);
        if (pkg.declaredId) {
          createdByDeclaredId.set(pkg.declaredId.toLowerCase(), init.funnel);
        }
        if (!rootFunnel) rootFunnel = init.funnel;

        if (pkg.assets.length > 0) {
          const prefix =
            scan.packages.length > 1 ? `[${i + 1}/${scan.packages.length}] ${pkg.name}: ` : '';
          await uploadBatch(
            init.funnel.id,
            pkg.assets,
            progressState,
            skippedFiles,
            assetsImported,
            () => {
              matchedToNodes += 1;
            },
            prefix,
          );
        }
      }

      if (!rootFunnel) {
        throw new Error('Nenhum funil válido foi criado.');
      }

      // Upload loose top-level files (e.g., prints/*.png, relatórios) into the root funnel
      if (scan.looseAssets.length > 0) {
        await uploadBatch(
          rootFunnel.id,
          scan.looseAssets,
          progressState,
          skippedFiles,
          assetsImported,
          () => {
            matchedToNodes += 1;
          },
          'Arquivos gerais: ',
        );
      }

      // Wire parent -> child subfunnel layers cleanly
      let layersLinked = 0;
      if (scan.packages.length > 1) {
        const latestFunnelById = new Map<string, Funnel>();
        for (const f of createdByKey.values()) {
          latestFunnelById.set(f.id, f);
        }

        for (let i = 0; i < scan.packages.length; i += 1) {
          const pkg = scan.packages[i];
          const child = createdByKey.get(pkg.key);
          if (!child || child.id === rootFunnel.id) continue;

          let parentFunnel: Funnel | undefined;
          if (pkg.declaredParentKey) {
            const declaredLow = pkg.declaredParentKey.toLowerCase();
            parentFunnel =
              createdByKey.get(pkg.declaredParentKey) ||
              createdByDeclaredId.get(declaredLow) ||
              Array.from(createdByDeclaredId.entries()).find(
                ([idKey]) => idKey.replace(/[^a-z0-9]+/g, '-') === declaredLow,
              )?.[1];
          }
          if (!parentFunnel) {
            // Check if any imported funnel already has a node referencing this child's id or declaredId
            parentFunnel = Array.from(latestFunnelById.values()).find(
              (candidate) =>
                candidate.id !== child.id &&
                candidate.nodes.some(
                  (n) =>
                    n.childFunnelId === child.id ||
                    (pkg.declaredId && n.childFunnelId === pkg.declaredId),
                ),
            );
          }
          if (!parentFunnel && autoLinkToRoot) {
            parentFunnel = rootFunnel;
          }
          if (!parentFunnel || parentFunnel.id === child.id) continue;

          const latestParent = latestFunnelById.get(parentFunnel.id) ?? parentFunnel;
          const explicitNode =
            pkg.declaredParentNodeId
              ? latestParent.nodes.find((n) => n.id === pkg.declaredParentNodeId)
              : undefined;
          const referencedNode =
            explicitNode ??
            latestParent.nodes.find(
              (n) =>
                n.childFunnelId === child.id ||
                (pkg.declaredId && n.childFunnelId === pkg.declaredId),
            );

          const linked = await linkSubfunnelViaApi({
            childFunnelId: child.id,
            parentFunnelId: latestParent.id,
            parentNodeId: referencedNode?.id,
            ownerEntityLabel: referencedNode?.label || pkg.name,
          });
          if (linked.ok) {
            layersLinked += 1;
            if (linked.parentFunnel) {
              latestFunnelById.set(linked.parentFunnel.id, linked.parentFunnel);
              if (linked.parentFunnel.id === rootFunnel.id) {
                rootFunnel = linked.parentFunnel;
              }
            }
          }
        }
      }

      const done: PackageImportResponse & { funnelsCreated?: number; layersLinked?: number } = {
        funnel: rootFunnel,
        assetsImported,
        brainItemsImported,
        brainTasksImported,
        matchedToNodes,
        skippedFiles,
        funnelsCreated: scan.packages.length,
        layersLinked,
      };
      setDoneResult(done);
      onImported(done);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao importar pacote.');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[65] bg-slate-900/45 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileArchive className="w-4 h-4 text-slate-700 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 truncate">
                Importar Pacote (qualquer .ZIP ou Pasta)
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                Reconhece funil único, super-pacote com camadas/ZIPs aninhados ou pasta só de arquivos
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-2.5 flex items-center gap-1 border-b border-slate-200 bg-slate-50/50">
          {[
            { id: 'import' as const, label: 'Importar Pasta / ZIP' },
            { id: 'ecosystem' as const, label: 'Sincronizar Ecossistema' },
            { id: 'boilerplate' as const, label: 'Baixar Boilerplate' },
            { id: 'export' as const, label: 'Exportar Funil Atual' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTab(t.id);
                setError(null);
              }}
              className={`px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {tab === 'ecosystem' && (
            <EcosystemSyncPanel
              onSynced={async (msg) => {
                if (onEcosystemSynced) {
                  await onEcosystemSynced(msg);
                }
              }}
            />
          )}

          {tab === 'import' && (
            <>
              <input
                ref={zipInputRef}
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleZipSelected(f);
                  e.target.value = '';
                }}
              />
              <input
                ref={folderInputRef}
                type="file"
                className="hidden"
                multiple
                webkitdirectory=""
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    void handleFolderSelected(e.target.files);
                  }
                  e.target.value = '';
                }}
              />

              <div className="grid sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => zipInputRef.current?.click()}
                  className="border border-dashed border-slate-300 hover:border-blue-500 bg-slate-50/70 hover:bg-blue-50/40 rounded-xl p-5 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Upload className="w-5 h-5 text-blue-600" />
                  <span className="font-semibold text-slate-900">Enviar arquivo .ZIP</span>
                  <span className="text-[11px] text-slate-500 text-center">
                    Qualquer estrutura · lê ZIPs internos e lotes
                  </span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => folderInputRef.current?.click()}
                  className="border border-dashed border-slate-300 hover:border-blue-500 bg-slate-50/70 hover:bg-blue-50/40 rounded-xl p-5 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <FolderUp className="w-5 h-5 text-slate-700" />
                  <span className="font-semibold text-slate-900">Selecionar Pasta Normal</span>
                  <span className="text-[11px] text-slate-500 text-center">
                    Sem limite total · envio direto em partes
                  </span>
                </button>
              </div>

              {busy && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2 text-slate-700">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                      <span className="truncate font-medium">
                        {progress
                          ? `Enviando ${progress.done} de ${progress.total} arquivos...`
                          : 'Analisando conteúdo do pacote...'}
                      </span>
                    </div>
                    {progress && progress.total > 0 && (
                      <span className="font-mono tabular-nums text-[11px] text-slate-700 shrink-0">
                        {Math.round((progress.done / progress.total) * 100)}%
                      </span>
                    )}
                  </div>
                  {progress && progress.total > 0 && (
                    <>
                      <div className="h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-600 transition-all duration-150"
                          style={{
                            width: `${Math.min(100, Math.round((progress.done / progress.total) * 100))}%`,
                          }}
                        />
                      </div>
                      <div className="text-[10.5px] text-slate-500 truncate">{progress.currentLabel}</div>
                    </>
                  )}
                </div>
              )}

              {error && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-lg p-3">
                  {error}
                </div>
              )}

              {doneResult && (
                <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg p-4 space-y-3">
                  <div className="space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      Importado: {doneResult.funnel.name}
                    </div>
                    <div className="text-[11px] text-emerald-800">
                      {(doneResult.funnelsCreated ?? 1) > 1
                        ? `${doneResult.funnelsCreated} funis criados (${doneResult.layersLinked ?? 0} conectados como camadas) · `
                        : `${doneResult.funnel.nodes.length} etapas · ${doneResult.funnel.edges.length} conexões · `}
                      {doneResult.assetsImported.length} arquivos salvos ({doneResult.matchedToNodes}{' '}
                      vinculados a etapas)
                      {doneResult.brainItemsImported > 0
                        ? ` · ${doneResult.brainItemsImported} itens no Cérebro`
                        : ''}
                      {doneResult.brainTasksImported > 0
                        ? ` · ${doneResult.brainTasksImported} tarefas`
                        : ''}
                    </div>
                    {doneResult.funnel.nodes.length === 0 && doneResult.assetsImported.length > 0 && (
                      <div className="text-[11px] text-emerald-900/90 bg-white/70 border border-emerald-200 rounded-md px-2.5 py-1.5 mt-1.5">
                        Nenhuma etapa foi desenhada porque este pacote não tinha um{' '}
                        <span className="font-mono">funnel.json</span>. Todos os{' '}
                        <strong>{doneResult.assetsImported.length} arquivos</strong> estão salvos e
                        prontos para abrir em <strong>Arquivos</strong>.
                      </div>
                    )}
                    {doneResult.skippedFiles.length > 0 && (
                      <div className="text-[10.5px] text-amber-800 pt-1">
                        Avisos ({doneResult.skippedFiles.length}):{' '}
                        {doneResult.skippedFiles.slice(0, 4).join(', ')}
                        {doneResult.skippedFiles.length > 4
                          ? ` e mais ${doneResult.skippedFiles.length - 4}`
                          : ''}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    {onOpenAssets && doneResult.assetsImported.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenAssets();
                        }}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                      >
                        Ver arquivos ({doneResult.assetsImported.length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-3.5 py-1.5 text-xs font-semibold text-emerald-900 bg-white border border-emerald-300 hover:bg-emerald-100 rounded-lg cursor-pointer"
                    >
                      Ir para o Canvas
                    </button>
                  </div>
                </div>
              )}

              {scan && !doneResult && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        {scan.kind === 'multi_layer' && (
                          <Layers className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        )}
                        <span className="truncate">
                          {scan.kind === 'multi_layer'
                            ? `Pacote em Camadas (${scan.packages.length} funis encontrados)`
                            : scan.kind === 'single'
                              ? scan.packages[0]?.name || scan.sourceLabel
                              : `Pacote de Arquivos (${scan.looseAssets.length} arquivos)`}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                        {scan.sourceLabel} · {scan.totalFiles} arquivos · {formatBytes(scan.totalBytes)}
                      </div>
                    </div>
                  </div>

                  {scan.error ? (
                    <div className="text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                      {scan.error}
                    </div>
                  ) : (
                    <>
                      {scan.kind === 'single' && scan.packages[0] && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
                          <div className="bg-white border border-slate-200 rounded-lg p-2">
                            <div className="text-[10px] font-sans text-slate-500">Etapas</div>
                            <div className="font-semibold text-slate-900">
                              {scan.packages[0].nodesCount}
                            </div>
                          </div>
                          <div className="bg-white border border-slate-200 rounded-lg p-2">
                            <div className="text-[10px] font-sans text-slate-500">Conexões</div>
                            <div className="font-semibold text-slate-900">
                              {scan.packages[0].edgesCount}
                            </div>
                          </div>
                          <div className="bg-white border border-slate-200 rounded-lg p-2">
                            <div className="text-[10px] font-sans text-slate-500">Arquivos</div>
                            <div className="font-semibold text-slate-900">
                              {scan.packages[0].assets.length}
                            </div>
                          </div>
                          <div className="bg-white border border-slate-200 rounded-lg p-2">
                            <div className="text-[10px] font-sans text-slate-500">Cérebro</div>
                            <div className="font-semibold text-slate-900">
                              {scan.packages[0].brainItems || scan.packages[0].brainTasks
                                ? 'Incluído'
                                : 'Opcional'}
                            </div>
                          </div>
                        </div>
                      )}

                      {scan.kind === 'multi_layer' && (
                        <div className="space-y-2">
                          <div className="max-h-44 overflow-y-auto bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                            {scan.packages.map((p, idx) => (
                              <div
                                key={p.key + idx}
                                className="px-3 py-2 flex items-center justify-between gap-2"
                              >
                                <div className="min-w-0">
                                  <div className="font-medium text-slate-900 truncate">
                                    {idx === 0 ? 'Principal · ' : `Camada ${idx} · `}
                                    {p.name}
                                  </div>
                                  <div className="text-[10.5px] text-slate-500 truncate">
                                    {p.sourceLabel}
                                  </div>
                                </div>
                                <div className="font-mono tabular-nums text-[10.5px] text-slate-600 shrink-0">
                                  {p.nodesCount} nós · {p.assets.length} arq.
                                </div>
                              </div>
                            ))}
                          </div>
                          <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={autoLinkToRoot}
                              onChange={(e) => setAutoLinkToRoot(e.target.checked)}
                              className="rounded border-slate-300 text-blue-600"
                            />
                            Conectar automaticamente os subfunis ao funil principal (quando não houver vínculo no manifesto)
                          </label>
                          {scan.manifestSummary && (
                            <div className="text-[10.5px] text-slate-500">
                              Manifesto detectado: <span className="font-mono">{scan.manifestSummary.fileName}</span>
                              {scan.manifestSummary.linksFound > 0
                                ? ` (${scan.manifestSummary.linksFound} vínculo(s) lidos)`
                                : ''}
                            </div>
                          )}
                        </div>
                      )}

                      {scan.kind === 'assets_only' && (
                        <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
                          <div className="text-slate-700 leading-relaxed">
                            Nenhum <span className="font-mono">funnel.json</span> encontrado — este
                            pacote vai subir como <strong>arquivos do acervo</strong> (sem desenhar
                            etapas automáticas). Escolha onde salvar os{' '}
                            <strong>{scan.looseAssets.length} arquivos</strong>:
                          </div>
                          <div className="flex flex-wrap gap-3 text-[11px]">
                            {activeFunnel && (
                              <label className="flex items-center gap-1.5 cursor-pointer">
                                <input
                                  type="radio"
                                  name="assetTarget"
                                  checked={assetTargetMode === 'active'}
                                  onChange={() => setAssetTargetMode('active')}
                                />
                                Anexar em "{activeFunnel.name}"
                                {activeFunnel.nodes.length === 0 ? ' (canvas vazio)' : ''}
                              </label>
                            )}
                            <label className="flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="radio"
                                name="assetTarget"
                                checked={assetTargetMode === 'new' || !activeFunnel}
                                onChange={() => setAssetTargetMode('new')}
                              />
                              Criar funil novo com card "Acervo Principal"
                            </label>
                          </div>
                        </div>
                      )}

                      <div className="text-[11px] text-slate-600">
                        {Object.entries(scan.kindCounts)
                          .map(([k, v]) => `${k}: ${v}`)
                          .join(' · ')}
                      </div>

                      {scan.warnings.length > 0 && (
                        <div className="text-[10.5px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                          {scan.warnings.slice(0, 3).join(' · ')}
                        </div>
                      )}

                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setScan(null)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/70 rounded-lg cursor-pointer"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleConfirmImport}
                          className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg cursor-pointer"
                        >
                          {scan.kind === 'multi_layer'
                            ? `Importar ${scan.packages.length} Funis`
                            : scan.kind === 'assets_only'
                              ? `Importar ${scan.looseAssets.length} Arquivos`
                              : 'Confirmar Importação'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}

          {tab === 'boilerplate' && (
            <div className="space-y-4">
              <p className="text-slate-600 leading-relaxed">
                Baixe o modelo flexível em <strong className="text-slate-900">.ZIP</strong> pronto para
                preencher (ou gerar com IA). Você pode subir funil único, pasta com vários subfunis/ZIPs
                ou apenas uma pasta de arquivos.
              </p>
              <pre className="bg-slate-50 border border-slate-200 rounded-xl p-4 font-mono text-[11px] text-slate-700 overflow-x-auto leading-relaxed">
{`meu-funil/
├── funnel.json            ← etapas, conexões, métricas e dossiê
├── assets/
│   ├── criativos/         ← .png, .jpg, .webp, .mp4, .svg...
│   ├── paginas/           ← prints ou arquivos .html reais
│   ├── videos/            ← .mp4, .webm, .mov...
│   ├── audios/            ← .mp3, .wav, .ogg, .m4a...
│   └── docs/              ← PDFs, propostas, contratos, qualquer arquivo
├── copy/                  ← roteiros e scripts (.md, .txt)
└── brain/                 ← opcional: items.json e tasks.json`}
              </pre>
              <a
                href={getBoilerplateZipUrl()}
                download="boilerplate-funil-vektor.zip"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                Baixar Boilerplate (.ZIP)
              </a>
            </div>
          )}

          {tab === 'export' && (
            <div className="space-y-4">
              {activeFunnel ? (
                <>
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1">
                    <div className="font-semibold text-slate-900">{activeFunnel.name}</div>
                    <div className="text-[11px] text-slate-500">
                      Inclui <span className="font-mono">funnel.json</span> (sem dados pessoais de leads),
                      todos os arquivos reais enviados em <span className="font-mono">assets/</span>,
                      scripts em <span className="font-mono">copy/</span> e itens/tarefas do Cérebro
                      vinculados.
                    </div>
                  </div>
                  <a
                    href={getExportFunnelPackageUrl(activeFunnel.id)}
                    download
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Exportar Funil Completo (.ZIP)
                  </a>
                </>
              ) : (
                <div className="text-slate-500">Abra um funil primeiro para exportá-lo em pacote .ZIP.</div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
