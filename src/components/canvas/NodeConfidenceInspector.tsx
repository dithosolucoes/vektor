import {
  NODE_CONFIDENCE_DESCRIPTIONS,
  NODE_CONFIDENCE_LABELS,
  type FunnelNode,
  type NodeConfidenceLevel,
} from '../../shared/types';

interface NodeConfidenceInspectorProps {
  selectedNode: FunnelNode;
  readOnly: boolean;
  onUpdateNode: (id: string, patch: Partial<FunnelNode>) => void;
}

export function NodeConfidenceInspector({
  selectedNode,
  readOnly,
  onUpdateNode,
}: NodeConfidenceInspectorProps) {
  return (
    <div className="p-3 rounded-lg bg-slate-50/90 border border-slate-200/80 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-800">Grau de confiança</span>
        {selectedNode.confidence && !readOnly && (
          <button
            type="button"
            onClick={() =>
              onUpdateNode(selectedNode.id, {
                confidence: undefined,
                confidenceNote: undefined,
              })
            }
            className="text-[10.5px] text-slate-500 hover:text-slate-800 cursor-pointer"
          >
            Limpar
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        {(['fact', 'estimate', 'hypothesis', 'pending'] as NodeConfidenceLevel[]).map((lvl) => {
          const active = selectedNode.confidence === lvl;
          const activeClass =
            lvl === 'fact'
              ? 'bg-emerald-700 text-white border-emerald-700'
              : lvl === 'estimate'
                ? 'bg-blue-700 text-white border-blue-700'
                : lvl === 'hypothesis'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-slate-700 text-white border-slate-700';
          return (
            <button
              key={lvl}
              type="button"
              disabled={readOnly}
              title={NODE_CONFIDENCE_DESCRIPTIONS[lvl]}
              onClick={() =>
                onUpdateNode(selectedNode.id, {
                  confidence: active ? undefined : lvl,
                })
              }
              className={`px-2 py-1.5 text-[11px] font-medium rounded-md border transition-colors cursor-pointer disabled:opacity-50 ${
                active
                  ? activeClass
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
              }`}
            >
              {NODE_CONFIDENCE_LABELS[lvl]}
            </button>
          );
        })}
      </div>
      {selectedNode.confidence && (
        <input
          type="text"
          disabled={readOnly}
          value={selectedNode.confidenceNote ?? ''}
          onChange={(e) => onUpdateNode(selectedNode.id, { confidenceNote: e.target.value })}
          placeholder="Fonte ou o que falta confirmar..."
          className="w-full px-2.5 py-1.5 text-[11px] bg-white border border-slate-200 rounded-md text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/25 disabled:opacity-60"
        />
      )}
    </div>
  );
}
