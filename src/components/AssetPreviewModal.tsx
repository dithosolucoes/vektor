import { useEffect, useState } from 'react';
import { Code2, Download, Eye, FileText, Loader2, X } from 'lucide-react';
import type { FunnelAssetRecord } from '../shared/types.ts';
import {
  fetchFunnelAssetTextPreview,
  formatBytes,
  getFunnelAssetUrl,
} from '../lib/funnelAssetsApi.ts';

interface AssetPreviewModalProps {
  asset: FunnelAssetRecord;
  onClose: () => void;
}

export function AssetPreviewModal({ asset, onClose }: AssetPreviewModalProps) {
  const [textContent, setTextContent] = useState<string | null>(null);
  const [textTruncated, setTextTruncated] = useState(false);
  const [loadingText, setLoadingText] = useState(false);
  const [htmlMode, setHtmlMode] = useState<'visual' | 'code'>('visual');
  const [mediaFailed, setMediaFailed] = useState(false);

  useEffect(() => {
    setMediaFailed(false);
  }, [asset.funnelId, asset.id]);

  const isTextCapable =
    asset.kind === 'html' ||
    asset.kind === 'text' ||
    ['.html', '.htm', '.txt', '.md', '.json', '.csv', '.css', '.js', '.xml', '.svg'].includes(
      asset.ext.toLowerCase(),
    );

  useEffect(() => {
    let active = true;
    if (!isTextCapable) return;
    setLoadingText(true);
    fetchFunnelAssetTextPreview(asset.funnelId, asset.id)
      .then((res) => {
        if (!active) return;
        if (res) {
          setTextContent(res.content);
          setTextTruncated(res.truncated);
        }
      })
      .finally(() => {
        if (active) setLoadingText(false);
      });
    return () => {
      active = false;
    };
  }, [asset.funnelId, asset.id, isTextCapable]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const inlineUrl = getFunnelAssetUrl(asset.funnelId, asset.id, false);
  const downloadUrl = getFunnelAssetUrl(asset.funnelId, asset.id, true);

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] bg-white border border-slate-200 rounded-xl shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-13 shrink-0 px-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-900 truncate">{asset.originalName}</div>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
              {asset.relativePath} · {formatBytes(asset.sizeBytes)}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {asset.kind === 'html' && (
              <div className="flex items-center gap-0.5 p-0.5 bg-slate-200/70 rounded-lg">
                <button
                  type="button"
                  onClick={() => setHtmlMode('visual')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md flex items-center gap-1 cursor-pointer ${
                    htmlMode === 'visual' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  Visual
                </button>
                <button
                  type="button"
                  onClick={() => setHtmlMode('code')}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md flex items-center gap-1 cursor-pointer ${
                    htmlMode === 'code' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  <Code2 className="w-3 h-3" />
                  Código
                </button>
              </div>
            )}
            <a
              href={downloadUrl}
              download={asset.originalName}
              className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/60 rounded-lg cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-center justify-center min-h-[320px]">
          {asset.kind === 'image' && asset.inlineSafe ? (
            mediaFailed ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-md space-y-2">
                <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="text-sm font-semibold text-slate-900">Mídia ausente no servidor</div>
                <div className="text-xs text-slate-500">
                  O registro existe neste card, mas o arquivo físico <strong>{asset.originalName}</strong> não está na pasta do funil. Reenvie o pacote ZIP ou a pasta para restaurá-lo.
                </div>
              </div>
            ) : (
              <img
                src={inlineUrl}
                alt={asset.label}
                onError={() => setMediaFailed(true)}
                className="max-w-full max-h-[72vh] object-contain rounded-lg border border-slate-200 bg-white shadow-xs"
              />
            )
          ) : asset.kind === 'video' && asset.inlineSafe ? (
            mediaFailed ? (
              <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-md space-y-2">
                <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="text-sm font-semibold text-slate-900">Vídeo ausente no servidor</div>
                <div className="text-xs text-slate-500">
                  O arquivo físico <strong>{asset.originalName}</strong> não foi encontrado no servidor. Reenvie o pacote ZIP ou a pasta para restaurá-lo.
                </div>
              </div>
            ) : (
              <video
                src={inlineUrl}
                controls
                playsInline
                onError={() => setMediaFailed(true)}
                className="max-w-full max-h-[72vh] rounded-lg border border-slate-200 bg-black"
              />
            )
          ) : asset.kind === 'audio' && asset.inlineSafe ? (
            <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 text-center space-y-4">
              <div className="text-sm font-semibold text-slate-900">{asset.originalName}</div>
              {mediaFailed ? (
                <div className="text-xs text-slate-500">
                  O arquivo de áudio não foi encontrado no servidor.
                </div>
              ) : (
                <audio src={inlineUrl} controls onError={() => setMediaFailed(true)} className="w-full" />
              )}
            </div>
          ) : asset.kind === 'pdf' && asset.inlineSafe ? (
            <iframe
              src={inlineUrl}
              title={asset.originalName}
              className="w-full h-[72vh] rounded-lg border border-slate-200 bg-white"
            />
          ) : asset.kind === 'html' && htmlMode === 'visual' ? (
            loadingText ? (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                Carregando prévia isolada...
              </div>
            ) : (
              <iframe
                title={asset.originalName}
                sandbox=""
                srcDoc={textContent ?? ''}
                className="w-full h-[72vh] rounded-lg border border-slate-200 bg-white"
              />
            )
          ) : isTextCapable ? (
            loadingText ? (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                Carregando conteúdo...
              </div>
            ) : (
              <div className="w-full h-[72vh] bg-white border border-slate-200 rounded-lg overflow-auto p-4">
                {textTruncated && (
                  <div className="text-[11px] text-amber-700 mb-2">
                    Exibindo os primeiros 250 KB. Baixe o arquivo para ver completo.
                  </div>
                )}
                <pre className="text-xs font-mono text-slate-800 whitespace-pre-wrap break-words">
                  {textContent ?? 'Não foi possível ler a prévia de texto.'}
                </pre>
              </div>
            )
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-md space-y-3">
              <FileText className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-900">{asset.originalName}</div>
              <div className="text-xs text-slate-500">
                Formato salvo integralmente no acervo ({formatBytes(asset.sizeBytes)}). Clique em{' '}
                <strong>Baixar</strong> para abrir no aplicativo nativo.
              </div>
              <a
                href={downloadUrl}
                download={asset.originalName}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                Baixar Arquivo
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
