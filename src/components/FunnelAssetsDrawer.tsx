import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Eye,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileText,
  FileVideo,
  FolderOpen,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { FunnelAssetRecord, FunnelNode } from '../shared/types.ts';
import {
  auditFunnelAssetsIntegrityApi,
  deleteFunnelAssetApi,
  formatBytes,
  getFunnelAssetUrl,
  purgeMissingFunnelAssetsApi,
  replaceFunnelAssetApi,
  updateFunnelAsset,
  uploadFunnelAsset,
  type FunnelAssetIntegrityReport,
} from '../lib/funnelAssetsApi.ts';
import { AssetPreviewModal } from './AssetPreviewModal.tsx';

interface FunnelAssetsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  funnelId: string;
  funnelName: string;
  nodes: FunnelNode[];
  assets: FunnelAssetRecord[];
  onRefresh: () => void;
  onOpenImportModal?: () => void;
}

type AssetFilter = 'all' | 'unlinked' | 'linked' | 'image' | 'video' | 'audio' | 'html' | 'pdf' | 'text';

function KindBadgeIcon({ kind }: { kind: FunnelAssetRecord['kind'] }) {
  switch (kind) {
    case 'image':
      return <FileImage className="w-4 h-4 text-blue-600 shrink-0" />;
    case 'video':
      return <FileVideo className="w-4 h-4 text-indigo-600 shrink-0" />;
    case 'audio':
      return <FileAudio className="w-4 h-4 text-amber-600 shrink-0" />;
    case 'html':
      return <FileCode2 className="w-4 h-4 text-emerald-600 shrink-0" />;
    case 'archive':
      return <FileArchive className="w-4 h-4 text-slate-600 shrink-0" />;
    default:
      return <FileText className="w-4 h-4 text-slate-500 shrink-0" />;
  }
}

export function FunnelAssetsDrawer({
  isOpen,
  onClose,
  funnelId,
  funnelName,
  nodes,
  assets,
  onRefresh,
  onOpenImportModal,
}: FunnelAssetsDrawerProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<AssetFilter>('all');
  const [previewAsset, setPreviewAsset] = useState<FunnelAssetRecord | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [failedThumbs, setFailedThumbs] = useState<Record<string, boolean>>({});
  const [integrityReport, setIntegrityReport] = useState<FunnelAssetIntegrityReport | null>(null);
  const [checkingIntegrity, setCheckingIntegrity] = useState(false);
  const [purgingMissing, setPurgingMissing] = useState(false);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const triggerReplaceFor = (assetId: string) => {
    setReplaceTargetId(assetId);
    replaceInputRef.current?.click();
  };

  const handleReplaceSelectedFile = async (file: File) => {
    if (!replaceTargetId) return;
    const targetId = replaceTargetId;
    setBusyId(targetId);
    setError(null);
    try {
      await replaceFunnelAssetApi({ funnelId, assetId: targetId, file });
      setFailedThumbs((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      if (integrityReport) {
        const nextReport = await auditFunnelAssetsIntegrityApi(funnelId);
        setIntegrityReport(nextReport);
      }
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao reenviar arquivo.');
    } finally {
      setBusyId(null);
      setReplaceTargetId(null);
    }
  };

  const handleCheckIntegrity = async () => {
    setCheckingIntegrity(true);
    setError(null);
    try {
      const report = await auditFunnelAssetsIntegrityApi(funnelId);
      setIntegrityReport(report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao verificar integridade.');
    } finally {
      setCheckingIntegrity(false);
    }
  };

  const handlePurgeMissing = async () => {
    setPurgingMissing(true);
    setError(null);
    try {
      await purgeMissingFunnelAssetsApi(funnelId);
      const nextReport = await auditFunnelAssetsIntegrityApi(funnelId);
      setIntegrityReport(nextReport);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao limpar arquivos ausentes.');
    } finally {
      setPurgingMissing(false);
    }
  };

  const nodeLabelMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const n of nodes) m.set(n.id, n.label);
    return m;
  }, [nodes]);

  const counts = useMemo(() => {
    let unlinked = 0;
    let linked = 0;
    let image = 0;
    let video = 0;
    let audio = 0;
    let html = 0;
    let pdf = 0;
    let text = 0;
    for (const a of assets) {
      if (a.nodeId) linked += 1;
      else unlinked += 1;
      if (a.kind === 'image') image += 1;
      else if (a.kind === 'video') video += 1;
      else if (a.kind === 'audio') audio += 1;
      else if (a.kind === 'html') html += 1;
      else if (a.ext.toLowerCase() === '.pdf') pdf += 1;
      else if (a.kind === 'text' || a.kind === 'document') text += 1;
    }
    return { total: assets.length, unlinked, linked, image, video, audio, html, pdf, text };
  }, [assets]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets
      .filter((a) => {
        if (filter === 'unlinked' && a.nodeId) return false;
        if (filter === 'linked' && !a.nodeId) return false;
        if (filter === 'image' && a.kind !== 'image') return false;
        if (filter === 'video' && a.kind !== 'video') return false;
        if (filter === 'audio' && a.kind !== 'audio') return false;
        if (filter === 'html' && a.kind !== 'html') return false;
        if (filter === 'pdf' && a.ext.toLowerCase() !== '.pdf') return false;
        if (filter === 'text' && !(a.kind === 'text' || (a.kind === 'document' && a.ext.toLowerCase() !== '.pdf'))) {
          return false;
        }
        if (!q) return true;
        const hay = `${a.label} ${a.originalName} ${a.relativePath ?? ''} ${a.folder ?? ''}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        if (Boolean(a.isCover) !== Boolean(b.isCover)) return a.isCover ? -1 : 1;
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [assets, filter, search]);

  if (!isOpen) return null;

  const handleAssignNode = async (asset: FunnelAssetRecord, nextNodeId: string) => {
    setBusyId(asset.id);
    setError(null);
    try {
      await updateFunnelAsset(funnelId, asset.id, { nodeId: nextNodeId || null });
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao vincular arquivo.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (asset: FunnelAssetRecord) => {
    setBusyId(asset.id);
    setError(null);
    try {
      const ok = await deleteFunnelAssetApi(funnelId, asset.id);
      if (!ok) setError('Não foi possível excluir este arquivo.');
      else onRefresh();
    } finally {
      setBusyId(null);
    }
  };

  const handleUploadFiles = async (fileList: FileList) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of files) {
        await uploadFunnelAsset({ funnelId, file });
      }
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar arquivo.');
    } finally {
      setUploading(false);
    }
  };

  const filterChips: Array<{ id: AssetFilter; label: string; count: number }> = [
    { id: 'all' as const, label: 'Todos', count: counts.total },
    { id: 'unlinked' as const, label: 'Sem etapa', count: counts.unlinked },
    { id: 'linked' as const, label: 'Vinculados', count: counts.linked },
    { id: 'image' as const, label: 'Imagens', count: counts.image },
    { id: 'video' as const, label: 'Vídeos', count: counts.video },
    { id: 'audio' as const, label: 'Áudios', count: counts.audio },
    { id: 'html' as const, label: 'HTML', count: counts.html },
    { id: 'pdf' as const, label: 'PDFs', count: counts.pdf },
    { id: 'text' as const, label: 'Copy/Docs', count: counts.text },
  ].filter((c) => c.id === 'all' || c.count > 0);

  return (
    <>
      <div
        className="fixed inset-0 z-[60] bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          className="w-full max-w-5xl bg-white border border-slate-200 rounded-xl shadow-2xl flex flex-col max-h-[88vh] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <FolderOpen className="w-4 h-4 text-slate-700 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 truncate">
                  Arquivos do Funil — {funnelName}
                </div>
                <div className="text-[11px] text-slate-500">
                  {counts.total} arquivo(s) salvo(s) · {counts.linked} vinculado(s) a etapas ·{' '}
                  {counts.unlinked} sem etapa
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) void handleUploadFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <input
                ref={replaceInputRef}
                type="file"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleReplaceSelectedFile(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{uploading ? 'Enviando...' : 'Subir arquivo'}</span>
              </button>
              {onOpenImportModal && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenImportModal();
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Importar ZIP
                </button>
              )}
              <button
                type="button"
                disabled={checkingIntegrity}
                onClick={() => void handleCheckIntegrity()}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-slate-600" />
                <span>{checkingIntegrity ? 'Verificando...' : 'Verificar integridade'}</span>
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

          {integrityReport && (
            <div
              className={`px-5 py-2.5 border-b text-xs ${
                integrityReport.missingCount > 0
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  {integrityReport.missingCount > 0 ? (
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  )}
                  <span className="truncate">
                    {integrityReport.okCount} íntegro(s) · {integrityReport.missingCount} ausente(s) no servidor
                  </span>
                </div>
                {integrityReport.missingCount > 0 && (
                  <button
                    type="button"
                    disabled={purgingMissing}
                    onClick={() => void handlePurgeMissing()}
                    className="px-2.5 py-1 rounded-md bg-amber-800 hover:bg-amber-900 text-white text-[11px] font-medium cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {purgingMissing ? 'Limpando...' : 'Limpar registros ausentes'}
                  </button>
                )}
              </div>
              {integrityReport.missing.length > 0 && (
                <div className="mt-2 max-h-36 overflow-y-auto divide-y divide-amber-200/70 rounded-lg border border-amber-200 bg-white/80">
                  {integrityReport.missing.map((m) => (
                    <div
                      key={m.id}
                      className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-800 truncate block">
                          {m.label || m.originalName}
                        </span>
                        <span className="text-slate-500 truncate block">
                          {m.originalName}
                          {m.nodeId && nodeLabelMap.get(m.nodeId)
                            ? ` · ${nodeLabelMap.get(m.nodeId)}`
                            : ''}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={busyId === m.id}
                        onClick={() => triggerReplaceFor(m.id)}
                        className="px-2 py-1 rounded border border-amber-300 bg-amber-100 hover:bg-amber-200 text-amber-900 font-medium inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        <Upload className="w-3 h-3" />
                        {busyId === m.id ? 'Enviando...' : 'Reenviar arquivo'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Search & Filters */}
          <div className="px-5 py-3 border-b border-slate-100 bg-slate-50/70 space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nome ou pasta..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-slate-400"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {filterChips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setFilter(chip.id)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
                    filter === chip.id
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {chip.label} ({chip.count})
                </button>
              ))}
            </div>
            {error && (
              <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-1.5">
                {error}
              </div>
            )}
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-5">
            {filtered.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                {assets.length === 0
                  ? 'Nenhum arquivo salvo neste funil ainda.'
                  : 'Nenhum arquivo encontrado com esse filtro.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filtered.map((asset) => {
                  const isImage = asset.kind === 'image' && asset.inlineSafe;
                  const fileUrl = getFunnelAssetUrl(asset.funnelId, asset.id, false);
                  const downloadUrl = getFunnelAssetUrl(asset.funnelId, asset.id, true);
                  const linkedLabel = asset.nodeId ? nodeLabelMap.get(asset.nodeId) : undefined;
                  return (
                    <div
                      key={asset.id}
                      className="border border-slate-200 rounded-xl overflow-hidden bg-white flex flex-col hover:border-slate-300 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => setPreviewAsset(asset)}
                        className="relative h-28 bg-slate-100 flex items-center justify-center overflow-hidden border-b border-slate-100 cursor-pointer group"
                      >
                        {isImage && !failedThumbs[asset.id] ? (
                          <img
                            src={fileUrl}
                            alt={asset.label}
                            loading="lazy"
                            onError={() =>
                              setFailedThumbs((prev) =>
                                prev[asset.id] ? prev : { ...prev, [asset.id]: true },
                              )
                            }
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                          />
                        ) : isImage && failedThumbs[asset.id] ? (
                          <div className="flex flex-col items-center gap-1 px-3 text-center text-slate-500">
                            <FileImage className="w-4 h-4 text-slate-400 shrink-0" />
                            <span className="text-[10px] font-medium text-slate-600">
                              Mídia ausente no servidor
                            </span>
                            <span className="text-[9.5px] text-slate-400 truncate max-w-full">
                              {asset.originalName}
                            </span>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-1.5 text-slate-500">
                            <KindBadgeIcon kind={asset.kind} />
                            <span className="text-[10px] font-mono uppercase">
                              {asset.ext.replace('.', '') || asset.kind}
                            </span>
                          </div>
                        )}
                        {asset.isCover && (
                          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-amber-100/95 text-amber-800 border border-amber-200 text-[9px] font-semibold uppercase tracking-wide">
                            Capa
                          </span>
                        )}
                      </button>

                      <div className="p-3 flex-1 flex flex-col gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-slate-900 truncate" title={asset.originalName}>
                            {asset.label || asset.originalName}
                          </div>
                          <div className="text-[10.5px] text-slate-500 truncate">
                            {asset.folder ? `${asset.folder} · ` : ''}
                            {formatBytes(asset.sizeBytes)}
                          </div>
                        </div>

                        {nodes.length > 0 ? (
                          <select
                            value={asset.nodeId ?? ''}
                            disabled={busyId === asset.id}
                            onChange={(e) => void handleAssignNode(asset, e.target.value)}
                            className="w-full text-[11px] bg-slate-50 border border-slate-200 rounded-md px-2 py-1 text-slate-700 focus:outline-none focus:border-slate-400"
                          >
                            <option value="">Sem etapa vinculada</option>
                            {nodes.map((n) => (
                              <option key={n.id} value={n.id}>
                                {n.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="text-[10.5px] text-slate-400">
                            {linkedLabel ? `Etapa: ${linkedLabel}` : 'Sem etapa (funil vazio)'}
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-1 mt-auto border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => setPreviewAsset(asset)}
                            className="text-[11px] font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Abrir
                          </button>
                          <div className="flex items-center gap-1">
                            {failedThumbs[asset.id] && (
                              <button
                                type="button"
                                disabled={busyId === asset.id}
                                onClick={() => triggerReplaceFor(asset.id)}
                                title="Reenviar arquivo ausente"
                                className="px-1.5 py-0.5 text-[10.5px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                              >
                                <Upload className="w-3 h-3" />
                                Reenviar
                              </button>
                            )}
                            <a
                              href={downloadUrl}
                              download={asset.originalName}
                              title="Baixar arquivo"
                              className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </a>
                            <button
                              type="button"
                              disabled={busyId === asset.id}
                              onClick={() => void handleDelete(asset)}
                              title="Excluir arquivo"
                              className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer disabled:opacity-40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {previewAsset && (
        <AssetPreviewModal
          asset={previewAsset}
          onClose={() => setPreviewAsset(null)}
        />
      )}
    </>
  );
}
