import { useEffect } from 'react';
import { ArrowRight, FlaskConical, ShieldCheck, X } from 'lucide-react';
import {
  TEMPLATE_CHANNEL_LABELS,
  TEMPLATE_COLLECTION_LABELS,
  TEMPLATE_COMPLEXITY_LABELS,
  TEMPLATE_OBJECTIVE_LABELS,
  TEMPLATE_TICKET_LABELS,
  type EnrichedFunnelTemplate,
} from '../shared/templateLibrary.ts';
import { getNodeVisualMeta } from './NodeIcon.tsx';
import { TemplateMiniMap } from './TemplateMiniMap.tsx';

interface TemplatePreviewModalProps {
  template: EnrichedFunnelTemplate;
  onClose: () => void;
  onUse: (template: EnrichedFunnelTemplate, opts?: { startEmpty?: boolean }) => void;
}

export function TemplatePreviewModal({
  template,
  onClose,
  onUse,
}: TemplatePreviewModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const { meta } = template;

  return (
    <div
      className="fixed inset-0 z-[75] bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] bg-white border border-slate-200 rounded-xl shadow-2xl flex flex-col overflow-hidden text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              <span>{TEMPLATE_COLLECTION_LABELS[meta.collection]}</span>
              <span aria-hidden="true">·</span>
              <span>{TEMPLATE_OBJECTIVE_LABELS[meta.objective]}</span>
              <span aria-hidden="true">·</span>
              <span>{TEMPLATE_TICKET_LABELS[meta.ticketTier]}</span>
              <span aria-hidden="true">·</span>
              <span>{TEMPLATE_COMPLEXITY_LABELS[meta.complexity]}</span>
            </div>
            <h2 className="text-base font-semibold text-slate-900">{template.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="Fechar prévia"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <p className="text-xs text-slate-600 leading-relaxed">{template.description}</p>

          <TemplateMiniMap
            nodes={template.nodes}
            edges={template.edges}
            zones={template.zones}
            heightClass="h-56"
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">Etapas</div>
              <div className="font-semibold text-slate-900 tabular-nums mt-0.5">{template.nodes.length} nós</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">ROAS de referência</div>
              <div className="font-semibold text-emerald-700 tabular-nums mt-0.5">{template.estimatedROAS}</div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">Canais</div>
              <div className="font-medium text-slate-800 mt-0.5 truncate">
                {meta.channels.map((c) => TEMPLATE_CHANNEL_LABELS[c]).join(', ')}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
              <div className="text-[11px] text-slate-500">Sandbox</div>
              <div className="font-semibold text-indigo-700 mt-0.5 flex items-center gap-1">
                {meta.sandboxReady ? (
                  <>
                    <FlaskConical className="w-3.5 h-3.5" />
                    Pronto p/ ensaio
                  </>
                ) : (
                  <span className="text-slate-600">Fluxo operacional</span>
                )}
              </div>
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-emerald-50/60 border border-emerald-200/80 text-xs space-y-1.5">
            <div className="font-semibold text-emerald-900 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Travas e cuidados recomendados
            </div>
            <div className="text-emerald-800">{meta.guardrailsSummary}</div>
            {meta.suggestedScript && (
              <div className="pt-1.5 border-t border-emerald-200/60 text-slate-700">
                <span className="font-medium text-slate-900">Script sugerido: </span>
                “{meta.suggestedScript}”
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-900">Etapas incluídas no mapa</h3>
            <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
              {template.nodes.map((n, idx) => {
                const vm = getNodeVisualMeta(n.type, n.category);
                return (
                  <div key={n.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-[11px] font-mono text-slate-400 w-5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className={`${vm.badgeText} shrink-0`}>{vm.icon}</span>
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 truncate">{n.label}</div>
                        {n.subtitle && (
                          <div className="text-[11px] text-slate-500 truncate">{n.subtitle}</div>
                        )}
                      </div>
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-slate-500 shrink-0">
                      {n.metrics.conversionRate > 0 ? `${n.metrics.conversionRate}% conv.` : '—'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Fechar
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUse(template, { startEmpty: true })}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer"
            >
              Criar zerado
            </button>
            <button
              type="button"
              onClick={() => onUse(template, { startEmpty: false })}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <span>Usar com números de referência</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
