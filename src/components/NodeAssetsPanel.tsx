import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import {
  Download,
  Eye,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileText,
  FileVideo,
  Layers,
  Paperclip,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import type { FunnelAssetRecord } from '../shared/types.ts';
import {
  deleteFunnelAssetApi,
  formatBytes,
  getFunnelAssetUrl,
  updateFunnelAsset,
  uploadFunnelAsset,
} from '../lib/funnelAssetsApi.ts';
import { AssetPreviewModal } from './AssetPreviewModal.tsx';

function AssetKindIcon({ kind }: { kind: FunnelAssetRecord['kind'] }) {
  switch (kind) {
    case 'image':
      return <FileImage className="w-3.5 h-3.5 text-blue-600 shrink-0" />;
    case 'video':
      return <FileVideo className="w-3.5 h-3.5 text-indigo-600 shrink-0" />;
    case 'audio':
      return <FileAudio className="w-3.5 h-3.5 text-amber-600 shrink-0" />;
    case 'html':
      return <FileCode2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />;
    case 'archive':
      return <FileArchive className="w-3.5 h-3.5 text-slate-600 shrink-0" />;
    default:
      return <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
  }
}

/**
 * Compact real-media strip rendered above NodeCardBody ONLY when a node has
 * a cover image/video asset or attached files — zero visual change otherwise.
 */
export function NodeCoverMediaStrip({
  coverAsset,
  assetsCount,
  srcOverride,
  onClickPreview,
}: {
  coverAsset?: FunnelAssetRecord;
  assetsCount?: number;
  srcOverride?: string;
  onClickPreview?: (asset: FunnelAssetRecord) => void;
}) {
  const src =
    srcOverride ||
    (coverAsset && coverAsset.inlineSafe && (coverAsset.kind === 'image' || coverAsset.kind === 'video')
      ? getFunnelAssetUrl(coverAsset.funnelId, coverAsset.id, false)
      : '');
  const [mediaFailed, setMediaFailed] = useState(false);

  useEffect(() => {
    setMediaFailed(false);
  }, [src]);

  if (!coverAsset && (!assetsCount || assetsCount === 0)) return null;

  if (coverAsset && coverAsset.inlineSafe && coverAsset.kind === 'image') {
    return (
      <div
        className="relative w-full h-32 bg-slate-100 rounded-t-xl overflow-hidden border-b border-slate-200 cursor-pointer group"
        onClick={(e) => {
          if (!onClickPreview) return;
          e.stopPropagation();
          onClickPreview(coverAsset);
        }}
      >
        {mediaFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1 px-3 text-center bg-slate-100 text-slate-500">
            <FileImage className="w-5 h-5 text-slate-400 shrink-0" />
            <span className="text-[10.5px] font-medium text-slate-600 leading-tight">
              Mídia ausente no servidor
            </span>
            <span className="text-[9.5px] text-slate-400 truncate max-w-full" title={coverAsset.originalName}>
              {coverAsset.originalName}
            </span>
          </div>
        ) : (
          <img
            src={src}
            alt={coverAsset.label}
            referrerPolicy="no-referrer"
            onError={() => setMediaFailed(true)}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        )}
        {(assetsCount ?? 0) > 1 && (
          <div className="absolute bottom-1.5 right-1.5 bg-slate-900/75 text-white text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded">
            +{((assetsCount ?? 1) - 1)} arq.
          </div>
        )}
      </div>
    );
  }

  if (coverAsset && coverAsset.inlineSafe && coverAsset.kind === 'video') {
    return (
      <div
        className="relative w-full h-32 bg-slate-900 rounded-t-xl overflow-hidden border-b border-slate-200 cursor-pointer"
        onClick={(e) => {
          if (!onClickPreview) return;
          e.stopPropagation();
          onClickPreview(coverAsset);
        }}
      >
        {mediaFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1 px-3 text-center bg-slate-800 text-slate-300">
            <FileVideo className="w-5 h-5 text-slate-400 shrink-0" />
            <span className="text-[10.5px] font-medium leading-tight">
              Mídia ausente no servidor
            </span>
            <span className="text-[9.5px] text-slate-400 truncate max-w-full" title={coverAsset.originalName}>
              {coverAsset.originalName}
            </span>
          </div>
        ) : (
          <>
            <video
              src={src}
              muted
              playsInline
              preload="metadata"
              onError={() => setMediaFailed(true)}
              className="w-full h-full object-cover opacity-90"
            />
            <div className="absolute inset-0 flex items-center justify-center bg-black/20">
              <span className="px-2 py-0.5 rounded bg-white/90 text-slate-900 text-[10px] font-semibold">
                Vídeo · {coverAsset.ext.replace('.', '').toUpperCase() || 'MP4'}
              </span>
            </div>
          </>
        )}
        {(assetsCount ?? 0) > 1 && (
          <div className="absolute bottom-1.5 right-1.5 bg-slate-900/75 text-white text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded">
            +{((assetsCount ?? 1) - 1)} arq.
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="px-3 py-1 bg-slate-50 border-b border-slate-200 rounded-t-xl flex items-center gap-1.5 text-[10px] text-slate-600 font-medium">
      <Paperclip className="w-3 h-3 text-slate-400 shrink-0" />
      <span className="truncate">
        {assetsCount === 1 ? '1 arquivo anexado' : `${assetsCount} arquivos anexados`}
      </span>
    </div>
  );
}

interface NodeAssetsPanelProps {
  funnelId: string;
  nodeId: string;
  coverAssetId?: string;
  assets: FunnelAssetRecord[];
  onRefresh: () => void;
  onCoverChange: (assetId: string | undefined) => void;
  subfunnelLinks?: Record<string, string>;
  onOpenOrCreateAssetSubfunnel?: (asset: FunnelAssetRecord, existingChildFunnelId?: string) => void;
}

/**
 * Inspector panel for uploading, pasting (Ctrl+V), dragging, previewing,
 * setting cover media, downloading, and deleting ANY file type for a funnel node.
 */
export function NodeAssetsPanel({
  funnelId,
  nodeId,
  coverAssetId,
  assets,
  onRefresh,
  onCoverChange,
  subfunnelLinks,
  onOpenOrCreateAssetSubfunnel,
}: NodeAssetsPanelProps) {
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewAsset, setPreviewAsset] = useState<FunnelAssetRecord | null>(null);
  const [failedThumbs, setFailedThumbs] = useState<Record<string, boolean>>({});
  const inputRef = useRef<HTMLInputElement | null>(null);

  const nodeAssets = useMemo(() => {
    const filtered = assets.filter((a) => a.nodeId === nodeId);
    return filtered.sort((a, b) => {
      const aCover = coverAssetId === a.id || Boolean(a.isCover);
      const bCover = coverAssetId === b.id || Boolean(b.isCover);
      if (aCover !== bCover) return aCover ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [assets, nodeId, coverAssetId]);

  const handleFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setError(null);
    setBusy(true);
    try {
      for (let i = 0; i < files.length; i += 1) {
        const f = files[i];
        const isFirstVisual =
          !coverAssetId &&
          i === 0 &&
          (f.type.startsWith('image/') || f.type.startsWith('video/')) &&
          !f.name.toLowerCase().endsWith('.svg');
        const created = await uploadFunnelAsset({
          funnelId,
          nodeId,
          file: f,
          setAsCover: isFirstVisual,
        });
        if (created.isCover) {
          onCoverChange(created.id);
        }
      }
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar arquivo.');
    } finally {
      setBusy(false);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const list = Array.from(e.dataTransfer.files);
    void handleFiles(list);
  };

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const pastedFiles = Array.from(e.clipboardData.files);
    if (pastedFiles.length > 0) {
      e.preventDefault();
      void handleFiles(pastedFiles);
    }
  };

  const handleSetCover = async (asset: FunnelAssetRecord) => {
    setError(null);
    const nextCover = coverAssetId === asset.id ? false : true;
    try {
      await updateFunnelAsset(funnelId, asset.id, { isCover: nextCover });
      onCoverChange(nextCover ? asset.id : undefined);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao definir capa.');
    }
  };

  const handleDelete = async (asset: FunnelAssetRecord) => {
    setError(null);
    try {
      const ok = await deleteFunnelAssetApi(funnelId, asset.id);
      if (ok && coverAssetId === asset.id) {
        onCoverChange(undefined);
      }
      onRefresh();
    } catch {
      setError('Erro ao remover arquivo.');
    }
  };

  return (
    <div
      className="pt-2 border-t border-slate-100 space-y-2"
      onPaste={handlePaste}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-semibold text-slate-800">
          Mídia &amp; Arquivos ({nodeAssets.length})
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="text-blue-600 hover:underline font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50"
        >
          <Upload className="w-3 h-3" />
          Enviar arquivo
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files) void handleFiles(Array.from(e.target.files));
          e.target.value = '';
        }}
      />

      <div
        className={`rounded-lg border border-dashed px-2.5 py-2 text-[10.5px] text-center transition-colors ${
          dragOver
            ? 'border-blue-500 bg-blue-50 text-blue-700'
            : 'border-slate-200 bg-slate-50/70 text-slate-500'
        }`}
      >
        {busy
          ? 'Enviando arquivo...'
          : 'Arraste qualquer arquivo (imagem, vídeo, áudio, HTML, PDF…) ou cole print (Ctrl+V)'}
      </div>

      {error && (
        <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-2 py-1">
          {error}
        </div>
      )}

      {nodeAssets.length > 0 && (
        <div className="space-y-1.5">
          {nodeAssets.map((a) => {
            const isCover = coverAssetId === a.id || Boolean(a.isCover);
            const canCover = a.inlineSafe && (a.kind === 'image' || a.kind === 'video');
            const showThumb = a.inlineSafe && a.kind === 'image' && !failedThumbs[a.id];
            return (
              <div
                key={a.id}
                className={`border rounded-lg p-2 flex items-center gap-2 text-[11px] ${
                  isCover
                    ? 'bg-amber-50/40 border-amber-200'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setPreviewAsset(a)}
                  title="Visualizar"
                  className="w-9 h-9 rounded-md border border-slate-200 bg-white overflow-hidden flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {showThumb ? (
                    <img
                      src={getFunnelAssetUrl(funnelId, a.id, false)}
                      alt={a.label}
                      loading="lazy"
                      onError={() =>
                        setFailedThumbs((prev) => (prev[a.id] ? prev : { ...prev, [a.id]: true }))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <AssetKindIcon kind={a.kind} />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-medium text-slate-900 truncate" title={a.originalName}>
                      {a.originalName}
                    </span>
                    {isCover && (
                      <span className="shrink-0 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-semibold uppercase tracking-wide">
                        Capa
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono tabular-nums">
                    {formatBytes(a.sizeBytes)}
                    {isCover ? ' · Capa do card' : ''}
                  </div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  {onOpenOrCreateAssetSubfunnel && (() => {
                    const existingChildId = subfunnelLinks?.[`asset:${a.id}`];
                    return (
                      <button
                        type="button"
                        onClick={() => onOpenOrCreateAssetSubfunnel(a, existingChildId)}
                        title={existingChildId ? 'Abrir subfunil do arquivo' : 'Criar subfunil para este arquivo'}
                        className={`p-1 rounded cursor-pointer ${
                          existingChildId
                            ? 'text-indigo-700 bg-indigo-50 hover:bg-indigo-100'
                            : 'text-slate-400 hover:text-indigo-700 hover:bg-indigo-50'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5" />
                      </button>
                    );
                  })()}
                  {canCover && (
                    <button
                      type="button"
                      onClick={() => void handleSetCover(a)}
                      title={isCover ? 'Remover capa do card' : 'Usar como capa do card'}
                      className={`p-1 rounded cursor-pointer ${
                        isCover
                          ? 'text-amber-500 hover:bg-amber-50'
                          : 'text-slate-400 hover:text-slate-700 hover:bg-slate-200/60'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" fill={isCover ? 'currentColor' : 'none'} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewAsset(a)}
                    title="Visualizar"
                    className="p-1 text-slate-500 hover:text-blue-600 hover:bg-slate-200/60 rounded cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <a
                    href={getFunnelAssetUrl(funnelId, a.id, true)}
                    download={a.originalName}
                    title="Baixar"
                    className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleDelete(a)}
                    title="Remover"
                    className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {previewAsset && (
        <AssetPreviewModal asset={previewAsset} onClose={() => setPreviewAsset(null)} />
      )}
    </div>
  );
}
