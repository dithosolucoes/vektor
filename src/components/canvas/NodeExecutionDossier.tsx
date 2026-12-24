import { useState } from 'react';
import { Layers, X } from 'lucide-react';
import type { Funnel, FunnelNode, FunnelOwnerEntityType, NodeExecutionDossier as NodeDossier } from '../../shared/types';

interface NodeExecutionDossierProps {
  funnel: Funnel;
  selectedNode: FunnelNode;
  isReadOnlyVariation: boolean;
  updateNodeById: (id: string, patch: { dossierPatch?: Partial<NodeDossier> }) => void;
  onOpenOrCreateLinkedSubfunnel?: (
    entityType: FunnelOwnerEntityType,
    entityId: string,
    entityLabel: string,
    parentFunnelId: string,
    existingFunnelId?: string,
  ) => void;
}

export function NodeExecutionDossier({
  funnel,
  selectedNode,
  isReadOnlyVariation,
  updateNodeById,
  onOpenOrCreateLinkedSubfunnel,
}: NodeExecutionDossierProps) {
  const [dossierOpen, setDossierOpen] = useState(false);
  const [newCreativeTitle, setNewCreativeTitle] = useState('');
  const [newCreativeHook, setNewCreativeHook] = useState('');
  const [newScriptTitle, setNewScriptTitle] = useState('');
  const [newScriptBody, setNewScriptBody] = useState('');
  const [newTestResult, setNewTestResult] = useState<'vencedor_b' | 'vencedor_a' | 'empate' | 'em_teste'>('vencedor_b');
  const [newTestHyp, setNewTestHyp] = useState('');

  return (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <button
                    type="button"
                    onClick={() => setDossierOpen((v) => !v)}
                    className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-800 hover:text-blue-600 cursor-pointer"
                  >
                    <span>
                      Dossiê de Execução (
                      {(selectedNode.dossier?.creatives?.length ?? 0) +
                        (selectedNode.dossier?.scripts?.length ?? 0) +
                        (selectedNode.dossier?.testHistory?.length ?? 0)}
                      )
                    </span>
                    <span className="text-slate-400 font-normal">
                      {dossierOpen ? 'Ocultar' : 'Abrir'}
                    </span>
                  </button>

                  {dossierOpen && (
                    <div className="space-y-3 p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px]">
                      <div>
                        <label className="block text-[10.5px] font-medium text-slate-500 mb-1">
                          URL da Página / Criativo
                        </label>
                        <input
                          type="url"
                          disabled={isReadOnlyVariation}
                          value={selectedNode.dossier?.pageUrl ?? ''}
                          onChange={(e) =>
                            updateNodeById(selectedNode.id, {
                              dossierPatch: { pageUrl: e.target.value },
                            })
                          }
                          placeholder="https://..."
                          className="w-full px-2 py-1 bg-white border border-slate-200 rounded font-mono text-[11px]"
                        />
                      </div>

                      {/* Criativos / Hooks */}
                      <div className="space-y-1.5">
                        <div className="font-semibold text-slate-700">Criativos & Hooks</div>
                        {(selectedNode.dossier?.creatives ?? []).map((c) => (
                          <div
                            key={c.id}
                            className="p-2 bg-white border border-slate-200 rounded flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 truncate">{c.name}</div>
                              {c.hook && <div className="text-[10.5px] text-slate-500 truncate">{c.hook}</div>}
                            </div>
                            {!isReadOnlyVariation && (
                              <div className="flex items-center gap-1 shrink-0">
                                {onOpenOrCreateLinkedSubfunnel && (() => {
                                  const existingChildId = funnel.subfunnelLinks?.[`creative:${c.id}`];
                                  return (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenOrCreateLinkedSubfunnel(
                                          'creative',
                                          c.id,
                                          c.name,
                                          funnel.id,
                                          existingChildId,
                                        )
                                      }
                                      title={existingChildId ? 'Abrir subfunil do criativo' : 'Criar subfunil do criativo'}
                                      className={`p-0.5 rounded cursor-pointer ${
                                        existingChildId ? 'text-indigo-700 bg-indigo-50' : 'text-slate-400 hover:text-indigo-700'
                                      }`}
                                    >
                                      <Layers className="w-3 h-3" />
                                    </button>
                                  );
                                })()}
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateNodeById(selectedNode.id, {
                                      dossierPatch: {
                                        creatives: (selectedNode.dossier?.creatives ?? []).filter(
                                          (x) => x.id !== c.id,
                                        ),
                                      },
                                    })
                                  }
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                        {!isReadOnlyVariation && (
                          <div className="flex flex-col gap-1">
                            <input
                              type="text"
                              value={newCreativeTitle}
                              onChange={(e) => setNewCreativeTitle(e.target.value)}
                              placeholder="Título do criativo..."
                              className="px-2 py-1 bg-white border border-slate-200 rounded"
                            />
                            <div className="flex gap-1">
                              <input
                                type="text"
                                value={newCreativeHook}
                                onChange={(e) => setNewCreativeHook(e.target.value)}
                                placeholder="Hook / promessa..."
                                className="flex-1 px-2 py-1 bg-white border border-slate-200 rounded"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (!newCreativeTitle.trim()) return;
                                  updateNodeById(selectedNode.id, {
                                    dossierPatch: {
                                      creatives: [
                                        ...(selectedNode.dossier?.creatives ?? []),
                                        {
                                          id: `cr-${Date.now()}`,
                                          name: newCreativeTitle.trim(),
                                          hook: newCreativeHook.trim() || 'Sem hook definido',
                                          format: 'video',
                                          status: 'ativo',
                                        },
                                      ],
                                      updatedAt: new Date().toISOString(),
                                    },
                                  });
                                  setNewCreativeTitle('');
                                  setNewCreativeHook('');
                                }}
                                className="px-2 py-1 bg-slate-900 text-white rounded cursor-pointer shrink-0"
                              >
                                Add
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Scripts WhatsApp / SDR */}
                      <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
                        <div className="font-semibold text-slate-700">Scripts & Áudios</div>
                        {(selectedNode.dossier?.scripts ?? []).map((s) => (
                          <div
                            key={s.id}
                            className="p-2 bg-white border border-slate-200 rounded flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 truncate">{s.title}</div>
                              <div className="text-[10.5px] text-slate-500 line-clamp-2">{s.content}</div>
                            </div>
                            {!isReadOnlyVariation && (
                              <div className="flex items-center gap-1 shrink-0">
                                {onOpenOrCreateLinkedSubfunnel && (() => {
                                  const existingChildId = funnel.subfunnelLinks?.[`script:${s.id}`];
                                  return (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenOrCreateLinkedSubfunnel(
                                          'script',
                                          s.id,
                                          s.title,
                                          funnel.id,
                                          existingChildId,
                                        )
                                      }
                                      title={existingChildId ? 'Abrir subfunil do script' : 'Criar subfunil do script'}
                                      className={`p-0.5 rounded cursor-pointer ${
                                        existingChildId ? 'text-indigo-700 bg-indigo-50' : 'text-slate-400 hover:text-indigo-700'
                                      }`}
                                    >
                                      <Layers className="w-3 h-3" />
                                    </button>
                                  );
                                })()}
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateNodeById(selectedNode.id, {
                                      dossierPatch: {
                                        scripts: (selectedNode.dossier?.scripts ?? []).filter(
                                          (x) => x.id !== s.id,
                                        ),
                                      },
                                    })
                                  }
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                        {!isReadOnlyVariation && (
                          <div className="flex flex-col gap-1">
                            <input
                              type="text"
                              value={newScriptTitle}
                              onChange={(e) => setNewScriptTitle(e.target.value)}
                              placeholder="Título do script..."
                              className="px-2 py-1 bg-white border border-slate-200 rounded"
                            />
                            <div className="flex gap-1">
                              <input
                                type="text"
                                value={newScriptBody}
                                onChange={(e) => setNewScriptBody(e.target.value)}
                                placeholder="Texto ou resumo do áudio..."
                                className="flex-1 px-2 py-1 bg-white border border-slate-200 rounded"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (!newScriptTitle.trim() || !newScriptBody.trim()) return;
                                  updateNodeById(selectedNode.id, {
                                    dossierPatch: {
                                      scripts: [
                                        ...(selectedNode.dossier?.scripts ?? []),
                                        {
                                          id: `sc-${Date.now()}`,
                                          channel: 'whatsapp',
                                          title: newScriptTitle.trim(),
                                          content: newScriptBody.trim(),
                                        },
                                      ],
                                    },
                                  });
                                  setNewScriptTitle('');
                                  setNewScriptBody('');
                                }}
                                className="px-2 py-1 bg-slate-900 text-white rounded cursor-pointer shrink-0"
                              >
                                Add
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Histórico de Testes */}
                      <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
                        <div className="font-semibold text-slate-700">Histórico de Testes</div>
                        {(selectedNode.dossier?.testHistory ?? []).map((th) => (
                          <div
                            key={th.id}
                            className="p-2 bg-white border border-slate-200 rounded flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span
                                className={`font-semibold mr-1 ${
                                  th.result === 'vencedor_b'
                                    ? 'text-emerald-700'
                                    : th.result === 'vencedor_a'
                                      ? 'text-blue-700'
                                      : th.result === 'empate'
                                        ? 'text-slate-600'
                                        : 'text-amber-700'
                                }`}
                              >
                                [{th.result === 'vencedor_b' ? 'Venceu B' : th.result === 'vencedor_a' ? 'Venceu A' : th.result === 'empate' ? 'Empate' : 'Em teste'}]
                              </span>
                              <span className="text-slate-800">{th.hypothesis}</span>
                            </div>
                            {!isReadOnlyVariation && (
                              <div className="flex items-center gap-1 shrink-0">
                                {onOpenOrCreateLinkedSubfunnel && (() => {
                                  const existingChildId = funnel.subfunnelLinks?.[`test:${th.id}`];
                                  return (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenOrCreateLinkedSubfunnel(
                                          'test',
                                          th.id,
                                          th.hypothesis,
                                          funnel.id,
                                          existingChildId,
                                        )
                                      }
                                      title={existingChildId ? 'Abrir subfunil do teste' : 'Criar subfunil do teste'}
                                      className={`p-0.5 rounded cursor-pointer ${
                                        existingChildId ? 'text-indigo-700 bg-indigo-50' : 'text-slate-400 hover:text-indigo-700'
                                      }`}
                                    >
                                      <Layers className="w-3 h-3" />
                                    </button>
                                  );
                                })()}
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateNodeById(selectedNode.id, {
                                      dossierPatch: {
                                        testHistory: (selectedNode.dossier?.testHistory ?? []).filter(
                                          (x) => x.id !== th.id,
                                        ),
                                      },
                                    })
                                  }
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                        {!isReadOnlyVariation && (
                          <div className="flex gap-1">
                            <select
                              value={newTestResult}
                              onChange={(e) =>
                                setNewTestResult(
                                  e.target.value as 'vencedor_b' | 'vencedor_a' | 'empate' | 'em_teste',
                                )
                              }
                              className="px-1.5 py-1 bg-white border border-slate-200 rounded"
                            >
                              <option value="vencedor_b">Venceu B</option>
                              <option value="vencedor_a">Venceu A</option>
                              <option value="empate">Empate</option>
                              <option value="em_teste">Em teste</option>
                            </select>
                            <input
                              type="text"
                              value={newTestHyp}
                              onChange={(e) => setNewTestHyp(e.target.value)}
                              placeholder="Hipótese testada..."
                              className="flex-1 min-w-0 px-2 py-1 bg-white border border-slate-200 rounded"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!newTestHyp.trim()) return;
                                updateNodeById(selectedNode.id, {
                                  dossierPatch: {
                                    testHistory: [
                                      ...(selectedNode.dossier?.testHistory ?? []),
                                      {
                                        id: `th-${Date.now()}`,
                                        hypothesis: newTestHyp.trim(),
                                        variantA: 'Controle A',
                                        variantB: 'Variação B',
                                        result: newTestResult,
                                        metricDelta: 'A registrar',
                                        decidedAt: new Date().toISOString().slice(0, 10),
                                      },
                                    ],
                                    updatedAt: new Date().toISOString(),
                                  },
                                });
                                setNewTestHyp('');
                              }}
                              className="px-2 py-1 bg-slate-900 text-white rounded cursor-pointer shrink-0"
                            >
                              Add
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
  );
}
