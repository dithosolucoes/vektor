import { useState } from 'react';
import { Check, Clock, Copy, Route, X } from 'lucide-react';
import type { LeadPathResult } from '../shared/funnelMath';
import { LEAD_STAGE_LABELS, type LeadRecord } from '../shared/types';

interface LeadPathBannerProps {
  lead: LeadRecord;
  path: LeadPathResult;
  onClose: () => void;
}

function formatDuration(mins: number): string {
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h < 24) return m > 0 ? `${h}h ${m}m` : `${h}h`;
  const d = Math.floor(h / 24);
  return `${d}d ${h % 24}h`;
}

export function LeadPathBanner({ lead, path, onClose }: LeadPathBannerProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(path.scriptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored in restricted clipboard contexts
    }
  };

  return (
    <div
      className="fixed bottom-16 left-1/2 -translate-x-1/2 z-40 w-[560px] max-w-[94vw] rounded-2xl bg-[#18181B] border border-[#D4D4D8]/24 text-[#F4F4F5] shadow-2xl overflow-hidden"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="px-4 py-2.5 bg-[#09090B] border-b border-[#D4D4D8]/14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Route className="w-4 h-4 text-[#F4F4F5] shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">
              {lead.name}{' '}
              <span className="text-[#A1A1AA] font-normal">
                · {LEAD_STAGE_LABELS[lead.stageStatus]}
              </span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold border ${
              path.slaBreached
                ? 'bg-rose-500/15 border-rose-400/35 text-rose-300'
                : 'bg-[#18181B] border-[#D4D4D8]/20 text-[#D4D4D8]'
            }`}
          >
            <Clock className="w-3 h-3" />
            <span>
              {formatDuration(path.timeStuckMinutes)}
              {path.slaBreached ? ' · SLA estourou' : ' parado'}
            </span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#A1A1AA] hover:text-white rounded-md hover:bg-white/[0.08] cursor-pointer"
            title="Sair do rastro"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-[#A1A1AA]">
          <span className="font-medium text-[#D4D4D8]">Etapa atual:</span>
          <span className="text-white font-semibold">
            {path.currentNode?.label ?? 'Não vinculado'}
          </span>
          <span className="text-[#71717A]">·</span>
          <span>{path.orderedNodes.length} etapas percorridas</span>
        </div>

        <div className="text-[11px] text-[#D4D4D8] leading-snug">
          <span className="text-[#A1A1AA] font-medium">Próximo passo: </span>
          {path.recommendedNextStep}
        </div>

        <div className="flex items-center gap-2 p-2 rounded-xl bg-[#09090B]/80 border border-[#D4D4D8]/12">
          <p className="flex-1 text-[11px] text-[#F4F4F5] line-clamp-2 leading-snug">
            &ldquo;{path.scriptText}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="px-2.5 py-1.5 rounded-lg bg-[#F4F4F5] hover:bg-white text-[#09090B] text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Copiado!' : 'Copiar Script'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
