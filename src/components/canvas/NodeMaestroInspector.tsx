import { Zap } from 'lucide-react';
import { evaluateFunnelAutomationApi } from '../../lib/productionApi';
import {
  AUTOMATION_ACTION_LABELS,
  AUTOMATION_CONDITION_LABELS,
  AUTOMATION_TRIGGER_LABELS,
  isAutomationNodeType,
  type AutomationActionKind,
  type AutomationConditionKind,
  type NodeAutomationConfig,
  type AutomationTriggerEvent,
  type FunnelNode,
} from '../../shared/types';

interface NodeMaestroInspectorProps {
  funnelId: string;
  selectedNode: FunnelNode;
  workingNodes: FunnelNode[];
  isReadOnlyVariation: boolean;
  updateNodeById: (id: string, patch: { automationPatch?: Partial<NodeAutomationConfig> }) => void;
  automationFeedback: string | null;
  setAutomationFeedback: (msg: string | null) => void;
}

export function NodeMaestroInspector({
  funnelId,
  selectedNode,
  workingNodes,
  isReadOnlyVariation,
  updateNodeById,
  automationFeedback,
  setAutomationFeedback,
}: NodeMaestroInspectorProps) {
  const funnel = { id: funnelId };
  return (
    <>
                {isAutomationNodeType(selectedNode.type) && (
                  <div className="p-3 rounded-lg bg-amber-50/60 border border-amber-300/80 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[11px] font-semibold text-amber-950 flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-amber-600" />
                        <span>Automação Ativa (Maestro)</span>
                      </div>
                      <label className="flex items-center gap-1.5 text-[10.5px] font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedNode.automationConfig?.enabled)}
                          disabled={isReadOnlyVariation}
                          onChange={(e) =>
                            updateNodeById(selectedNode.id, {
                              automationPatch: { enabled: e.target.checked },
                            })
                          }
                          className="rounded border-amber-400"
                        />
                        <span
                          className={
                            selectedNode.automationConfig?.enabled
                              ? 'text-emerald-700'
                              : 'text-slate-600'
                          }
                        >
                          {selectedNode.automationConfig?.enabled ? 'Ligado' : 'Rascunho'}
                        </span>
                      </label>
                    </div>

                    {selectedNode.type === 'auto_trigger' && (
                      <div className="space-y-2">
                        <div>
                          <label className="block text-[10.5px] text-slate-600 mb-0.5">
                            Quando acontecer:
                          </label>
                          <select
                            value={selectedNode.automationConfig?.triggerEvent ?? 'pix_pending'}
                            disabled={isReadOnlyVariation}
                            onChange={(e) =>
                              updateNodeById(selectedNode.id, {
                                automationPatch: {
                                  triggerEvent: e.target.value as AutomationTriggerEvent,
                                },
                              })
                            }
                            className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                          >
                            {(Object.keys(AUTOMATION_TRIGGER_LABELS) as AutomationTriggerEvent[]).map(
                              (ev) => (
                                <option key={ev} value={ev}>
                                  {AUTOMATION_TRIGGER_LABELS[ev]}
                                </option>
                              ),
                            )}
                          </select>
                        </div>
                        {selectedNode.automationConfig?.triggerEvent === 'conversion_below' && (
                          <div>
                            <label className="block text-[10.5px] text-slate-600 mb-0.5">
                              Disparar se conversão cair abaixo de (%):
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={selectedNode.automationConfig?.thresholdPercent ?? 10}
                              disabled={isReadOnlyVariation}
                              onChange={(e) =>
                                updateNodeById(selectedNode.id, {
                                  automationPatch: {
                                    thresholdPercent: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                                  },
                                })
                              }
                              className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-mono text-slate-800"
                            />
                            <p className="text-[10px] text-amber-800 mt-1">
                              Conecte a etapa que deseja monitorar (ex.: Checkout ou Página) antes deste gatilho.
                            </p>
                          </div>
                        )}
                        <div className="flex gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await evaluateFunnelAutomationApi({
                                  funnelId: funnel.id,
                                  triggerNodeId: selectedNode.id,
                                  dryRun: true,
                                });
                                const flow = res.flows[0];
                                setAutomationFeedback(
                                  flow
                                    ? `Simulação: ${flow.reason} (${flow.steps.length} etapa(s) conectadas)`
                                    : 'Nenhuma cadeia conectada.',
                                );
                              } catch (err) {
                                setAutomationFeedback(err instanceof Error ? err.message : 'Erro ao simular.');
                              }
                            }}
                            className="flex-1 px-2 py-1.5 text-[10.5px] font-medium bg-white border border-amber-300 text-amber-900 rounded hover:bg-amber-100/50 cursor-pointer"
                          >
                            Simular Fluxo
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await evaluateFunnelAutomationApi({
                                  funnelId: funnel.id,
                                  triggerNodeId: selectedNode.id,
                                  dryRun: false,
                                });
                                setAutomationFeedback(
                                  res.jobsScheduled > 0
                                    ? `${res.jobsScheduled} ação(ões) enviada(s) para o Maestro Ativo!`
                                    : res.flows[0]?.reason || 'Nenhuma ação enfileirada.',
                                );
                              } catch (err) {
                                setAutomationFeedback(err instanceof Error ? err.message : 'Erro ao disparar.');
                              }
                            }}
                            className="flex-1 px-2 py-1.5 text-[10.5px] font-semibold bg-amber-600 text-white rounded hover:bg-amber-700 cursor-pointer"
                          >
                            Testar no Maestro
                          </button>
                        </div>
                        {automationFeedback && (
                          <div className="text-[10.5px] text-amber-950 bg-white/90 border border-amber-200 rounded px-2 py-1.5">
                            {automationFeedback}
                          </div>
                        )}
                        <p className="text-[10px] text-slate-500">
                          Salve o funil antes de testar se acabou de mudar a chave ou as setas.
                        </p>
                      </div>
                    )}

                    {selectedNode.type === 'auto_wait' && (
                      <div className="space-y-2">
                        <label className="block text-[10.5px] text-slate-600">
                          Tempo de espera (minutos):
                        </label>
                        <div className="flex flex-wrap gap-1">
                          {[
                            { label: '15m', m: 15 },
                            { label: '1h', m: 60 },
                            { label: '2h', m: 120 },
                            { label: '24h', m: 1440 },
                            { label: '7d', m: 10080 },
                          ].map((p) => (
                            <button
                              key={p.label}
                              type="button"
                              disabled={isReadOnlyVariation}
                              onClick={() =>
                                updateNodeById(selectedNode.id, {
                                  automationPatch: { waitMinutes: p.m },
                                })
                              }
                              className={`px-2 py-1 text-[10.5px] font-mono rounded border cursor-pointer ${
                                (selectedNode.automationConfig?.waitMinutes ?? 15) === p.m
                                  ? 'bg-sky-600 text-white border-sky-600'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                        <input
                          type="number"
                          min={0}
                          max={43200}
                          value={selectedNode.automationConfig?.waitMinutes ?? 15}
                          disabled={isReadOnlyVariation}
                          onChange={(e) =>
                            updateNodeById(selectedNode.id, {
                              automationPatch: { waitMinutes: Math.max(0, Number(e.target.value) || 0) },
                            })
                          }
                          className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-mono text-slate-800"
                        />
                      </div>
                    )}

                    {selectedNode.type === 'auto_condition' && (
                      <div>
                        <label className="block text-[10.5px] text-slate-600 mb-0.5">
                          Checar antes de continuar:
                        </label>
                        <select
                          value={selectedNode.automationConfig?.conditionKind ?? 'not_paid'}
                          disabled={isReadOnlyVariation}
                          onChange={(e) =>
                            updateNodeById(selectedNode.id, {
                              automationPatch: {
                                conditionKind: e.target.value as AutomationConditionKind,
                              },
                            })
                          }
                          className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                        >
                          {(Object.keys(AUTOMATION_CONDITION_LABELS) as AutomationConditionKind[]).map(
                            (ck) => (
                              <option key={ck} value={ck}>
                                {AUTOMATION_CONDITION_LABELS[ck]}
                              </option>
                            ),
                          )}
                        </select>
                      </div>
                    )}

                    {selectedNode.type === 'auto_action' && (
                      <div className="space-y-2">
                        <div>
                          <label className="block text-[10.5px] text-slate-600 mb-0.5">
                            Ação a executar:
                          </label>
                          <select
                            value={selectedNode.automationConfig?.actionKind ?? 'whatsapp_message'}
                            disabled={isReadOnlyVariation}
                            onChange={(e) =>
                              updateNodeById(selectedNode.id, {
                                automationPatch: {
                                  actionKind: e.target.value as AutomationActionKind,
                                },
                              })
                            }
                            className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                          >
                            {(Object.keys(AUTOMATION_ACTION_LABELS) as AutomationActionKind[]).map(
                              (ak) => (
                                <option key={ak} value={ak}>
                                  {AUTOMATION_ACTION_LABELS[ak]}
                                </option>
                              ),
                            )}
                          </select>
                        </div>
                        {selectedNode.automationConfig?.actionKind === 'webhook_post' ? (
                          <div>
                            <label className="block text-[10.5px] text-slate-600 mb-0.5">
                              URL n8n / Make / API:
                            </label>
                            <input
                              type="url"
                              placeholder="https://hook.make.com/..."
                              value={selectedNode.automationConfig?.webhookUrl ?? ''}
                              disabled={isReadOnlyVariation}
                              onChange={(e) =>
                                updateNodeById(selectedNode.id, {
                                  automationPatch: { webhookUrl: e.target.value },
                                })
                              }
                              className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-mono text-slate-800"
                            />
                          </div>
                        ) : selectedNode.automationConfig?.actionKind === 'advance_lead' ? (
                          <div>
                            <label className="block text-[10.5px] text-slate-600 mb-0.5">
                              Mover lead para etapa:
                            </label>
                            <select
                              value={selectedNode.automationConfig?.targetNodeId ?? ''}
                              disabled={isReadOnlyVariation}
                              onChange={(e) =>
                                updateNodeById(selectedNode.id, {
                                  automationPatch: { targetNodeId: e.target.value },
                                })
                              }
                              className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                            >
                              <option value="">Selecione...</option>
                              {workingNodes
                                .filter((wn) => wn.id !== selectedNode.id && !isAutomationNodeType(wn.type))
                                .map((wn) => (
                                  <option key={wn.id} value={wn.id}>
                                    {wn.label}
                                  </option>
                                ))}
                            </select>
                          </div>
                        ) : (
                          <div>
                            <label className="block text-[10.5px] text-slate-600 mb-0.5">
                              Mensagem / texto do aviso:
                            </label>
                            <textarea
                              rows={2}
                              placeholder="Ex.: Oi! Vi que seu Pix ficou pendente..."
                              value={selectedNode.automationConfig?.message ?? ''}
                              disabled={isReadOnlyVariation}
                              onChange={(e) =>
                                updateNodeById(selectedNode.id, {
                                  automationPatch: { message: e.target.value },
                                })
                              }
                              className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800 resize-none"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
    </>
  );
}
