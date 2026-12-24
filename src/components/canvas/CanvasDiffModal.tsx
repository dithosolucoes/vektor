import { X } from 'lucide-react';

interface DraftDiffSummary {
  totalChanges: number;
  addedNodes: string[];
  removedNodes: string[];
  modifiedNodes: string[];
  addedEdgesCount: number;
  removedEdgesCount: number;
}

interface CanvasDiffModalProps {
  brandLabel?: string;
  companyLabel?: string;
  hasPublishedSnapshot: boolean;
  draftDiff: DraftDiffSummary | null;
  publishNote: string;
  setPublishNote: (note: string) => void;
  publishBusy: boolean;
  onClose: () => void;
  onDiscardDraft?: () => Promise<void>;
  onConfirmPublish: () => Promise<void>;
}

export function CanvasDiffModal({
  brandLabel,
  companyLabel,
  hasPublishedSnapshot,
  draftDiff,
  publishNote,
  setPublishNote,
  publishBusy,
  onClose,
  onDiscardDraft,
  onConfirmPublish,
}: CanvasDiffModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Publicar Versão ao Vivo</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {brandLabel ? `${brandLabel} · ` : ''}
              {companyLabel ? `${companyLabel} · ` : ''}
              Revise o que mudou antes de atualizar a versão publicada.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {draftDiff ? (
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1.5 font-mono tabular-nums text-[11px]">
            <div className="font-sans font-semibold text-slate-800">
              {draftDiff.totalChanges === 0
                ? 'Nenhuma diferença em relação à versão publicada.'
                : `${draftDiff.totalChanges} mudança(s) detectada(s)`}
            </div>
            {draftDiff.addedNodes.length > 0 && (
              <div className="text-emerald-700">+ Nós: {draftDiff.addedNodes.join(', ')}</div>
            )}
            {draftDiff.removedNodes.length > 0 && (
              <div className="text-rose-700">- Nós: {draftDiff.removedNodes.join(', ')}</div>
            )}
            {draftDiff.modifiedNodes.length > 0 && (
              <div className="text-blue-700">~ Editados: {draftDiff.modifiedNodes.join(', ')}</div>
            )}
            {(draftDiff.addedEdgesCount > 0 || draftDiff.removedEdgesCount > 0) && (
              <div className="text-slate-600">
                Conexões: +{draftDiff.addedEdgesCount} / -{draftDiff.removedEdgesCount}
              </div>
            )}
          </div>
        ) : (
          <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-800">
            Este funil ainda não possui uma versão publicada. Publicar cria o marco inicial protegido.
          </div>
        )}

        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            Nota de Publicação (Opcional)
          </label>
          <input
            type="text"
            value={publishNote}
            onChange={(e) => setPublishNote(e.target.value)}
            placeholder="Ex.: Nova oferta de order bump e script WhatsApp"
            className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          {onDiscardDraft && hasPublishedSnapshot ? (
            <button
              type="button"
              disabled={publishBusy}
              onClick={onDiscardDraft}
              className="px-3 py-1.5 text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg font-medium cursor-pointer"
            >
              Descartar Rascunho
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={publishBusy}
              onClick={onConfirmPublish}
              className="px-3.5 py-1.5 text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg font-semibold cursor-pointer"
            >
              {publishBusy ? 'Publicando...' : 'Confirmar Publicação'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
