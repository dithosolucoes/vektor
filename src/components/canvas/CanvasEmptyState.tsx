import { FolderOpen, MousePointer2, Sparkles } from 'lucide-react';

interface CanvasEmptyStateProps {
  funnelAssetsCount: number;
  hasActiveParentSubflow: boolean;
  onOpenAiCreator?: () => void;
  onOpenJsonModal: () => void;
  onViewAssets: () => void;
}

export function CanvasEmptyState({
  funnelAssetsCount,
  hasActiveParentSubflow,
  onOpenAiCreator,
  onOpenJsonModal,
  onViewAssets,
}: CanvasEmptyStateProps) {
  return (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
      <div
        data-canvas-ui="true"
        className="bg-white border border-slate-200 rounded-xl p-6 text-center max-w-sm shadow-lg pointer-events-auto text-slate-900"
      >
        {funnelAssetsCount > 0 && !hasActiveParentSubflow ? (
          <>
            <FolderOpen className="w-6 h-6 text-slate-700 mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-slate-900">
              {funnelAssetsCount} arquivos salvos neste funil
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Nenhuma etapa foi desenhada ainda, mas todos os seus arquivos importados estão
              guardados e prontos para abrir.
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {onOpenAiCreator && (
                <button
                  type="button"
                  onClick={onOpenAiCreator}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-[#09090B] hover:bg-[#1e293b] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Criar com IA
                </button>
              )}
              <button
                type="button"
                onClick={onViewAssets}
                className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
              >
                Ver arquivos ({funnelAssetsCount})
              </button>
              <button
                type="button"
                onClick={onOpenJsonModal}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                Construir via JSON
              </button>
            </div>
          </>
        ) : (
          <>
            <MousePointer2 className="w-6 h-6 text-slate-700 mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-slate-900">
              {hasActiveParentSubflow ? 'Sub-fluxo vazio' : 'Canvas pronto para construir'}
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              {hasActiveParentSubflow
                ? 'Arraste ou clique nos componentes da paleta à esquerda para detalhar esta etapa sem poluir o funil principal.'
                : 'Descreva o funil para a IA montar com layout e conexões prontas, arraste blocos da paleta ou importe um JSON.'}
            </p>
            {!hasActiveParentSubflow && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {onOpenAiCreator && (
                  <button
                    type="button"
                    onClick={onOpenAiCreator}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-[#09090B] hover:bg-[#1e293b] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Criar com IA
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenJsonModal}
                  className={`px-3.5 py-2 text-xs rounded-lg cursor-pointer whitespace-nowrap ${
                    onOpenAiCreator
                      ? 'font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50'
                      : 'font-semibold text-white bg-[#09090B] hover:bg-[#1e293b]'
                  }`}
                >
                  Construir via JSON
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
