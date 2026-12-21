import { ArrowRight } from 'lucide-react';
import { FUNNEL_TEMPLATES, type FunnelTemplate } from '../shared/templates';
import { FUNNEL_CATEGORY_LABELS } from '../shared/types';
import { getNodeVisualMeta } from './NodeIcon';

interface TemplatesPageProps {
  onUseTemplate: (template: FunnelTemplate) => Promise<void>;
}

export function TemplatesPage({ onUseTemplate }: TemplatesPageProps) {
  return (
    <div className="h-full overflow-y-auto p-6 bg-slate-50">
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">Modelos de Funil Validados</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Arquiteturas completas inspiradas no Funnelytics com métricas de referência. Escolha um modelo para gerar no canvas.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {FUNNEL_TEMPLATES.map((tpl) => (
            <div
              key={tpl.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between hover:border-blue-300 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>{FUNNEL_CATEGORY_LABELS[tpl.category]}</span>
                  <span className="font-mono tabular-nums">
                    {tpl.nodeCount} nós · ROAS ref. {tpl.estimatedROAS}
                  </span>
                </div>

                <h2 className="text-base font-semibold text-slate-900 mt-2">{tpl.name}</h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{tpl.description}</p>

                {/* Mini Flowchart Node Chain Preview */}
                <div className="mt-4 p-3 rounded-lg bg-slate-50 border border-slate-200/80 flex flex-wrap items-center gap-1.5">
                  {tpl.nodes.slice(0, 9).map((n, idx) => {
                    const meta = getNodeVisualMeta(n.type, n.category);
                    const isLastShown = idx === Math.min(tpl.nodes.length, 9) - 1;
                    return (
                      <div key={n.id} className="flex items-center gap-1.5">
                        <div className="px-2 py-1 rounded-md bg-white border border-slate-200 flex items-center gap-1.5 text-[11px] text-slate-700">
                          <span className={`${meta.badgeText}`}>{meta.icon}</span>
                          <span className="truncate max-w-[115px]">{n.label}</span>
                        </div>
                        {!isLastShown && (
                          <ArrowRight className="w-3 h-3 text-slate-300 shrink-0" />
                        )}
                      </div>
                    );
                  })}
                  {tpl.nodes.length > 9 && (
                    <span className="px-2 py-1 text-[11px] font-mono tabular-nums text-slate-500">
                      +{tpl.nodes.length - 9} etapas
                    </span>
                  )}
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-100 flex justify-end">
                <button
                  type="button"
                  onClick={() => onUseTemplate(tpl)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Usar este Modelo</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
