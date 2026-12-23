import { GitMerge, X } from 'lucide-react';
import type { FunnelSnapshotDiff } from '../../shared/funnelDiff.ts';

interface CanvasDiffBannerProps {
  diff: FunnelSnapshotDiff;
  onClose: () => void;
}

export function CanvasDiffBanner({ diff, onClose }: CanvasDiffBannerProps) {
  return (
    <div
      data-canvas-ui="true"
      className="absolute top-3 left-1/2 -translate-x-1/2 z-20 bg-[#18181B]/95 backdrop-blur-md border border-[#CBD5E1]/25 shadow-xl rounded-xl px-3.5 py-1.5 flex items-center gap-3 text-xs"
    >
      <GitMerge className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
      <span className="font-medium text-[#F4F4F5] whitespace-nowrap">
        Comparando com publicado
      </span>
      <span className="font-mono text-[11px] text-emerald-300 whitespace-nowrap">
        +{diff.addedNodes.length} novas
      </span>
      <span className="font-mono text-[11px] text-blue-300 whitespace-nowrap">
        ~{diff.modifiedNodes.length} alteradas
      </span>
      <span className="font-mono text-[11px] text-rose-300 whitespace-nowrap">
        -{diff.removedNodes.length} removidas
      </span>
      {diff.addedEdges.length + diff.removedEdges.length > 0 && (
        <span className="font-mono text-[11px] text-[#A1A1AA] whitespace-nowrap">
          {diff.addedEdges.length + diff.removedEdges.length} conexão(ões)
        </span>
      )}
      <button
        type="button"
        onClick={onClose}
        className="text-[#CBD5E1] hover:text-white cursor-pointer"
        title="Fechar comparação"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
