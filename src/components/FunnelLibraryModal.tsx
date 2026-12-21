import { useState } from 'react';
import {
  BookOpen,
  Check,
  Code2,
  FileText,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  aiPatchApplyApi,
  aiPatchPreviewApi,
  deleteFunnelDocumentApi,
  syncPipelineSnapshotApi,
  type AiPatchPreviewResult,
} from '../lib/api';
import type { Funnel, FunnelDocumentRecord } from '../shared/types';

interface FunnelLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  funnel: Funnel | null;
  onFunnelUpdated: (nextFunnel: Funnel, toastMsg?: string) => void;
}

export function FunnelLibraryModal({
  isOpen,
  onClose,
  funnel,
  onFunnelUpdated,
}: FunnelLibraryModalProps) {
  const [activeTab, setActiveTab] = useState<'patch_doc' | 'pipeline_sync'>('patch_doc');
  const [selectedDoc, setSelectedDoc] = useState<FunnelDocumentRecord | null>(null);

  // Fase 5: Encaixe Cirúrgico de Documento
  const [docTitle, setDocTitle] = useState('');
  const [docContent, setDocContent] = useState('');
  const [previewResult, setPreviewResult] = useState<AiPatchPreviewResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [applying, setApplying] = useState(false);

  // Fase 6: Sync Pipeline Snapshot
  const [snapshotTitle, setSnapshotTitle] = useState('');
  const [snapshotText, setSnapshotText] = useState('');
  const [syncingPipeline, setSyncingPipeline] = useState(false);

  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !funnel) return null;

  const docs = funnel.documents ?? [];

  const handleAnalyzePatch = async () => {
    setError(null);
    setPreviewResult(null);
    if (!docContent.trim()) {
      setError('Cole o texto do documento, regra ou atualização para a IA analisar.');
      return;
    }

    setAnalyzing(true);
    try {
      const res = await aiPatchPreviewApi(funnel.id, {
        docTitle: docTitle.trim() || `Documento ${docs.length + 1}`,
        docContent,
      });
      setPreviewResult(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao analisar documento.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApplyPatch = async () => {
    if (!previewResult) return;
    setError(null);
    setApplying(true);
    try {
      const res = await aiPatchApplyApi(funnel.id, {
        patch: previewResult.patch,
        docTitle: docTitle.trim() || `Documento ${docs.length + 1}`,
        docContent,
      });
      onFunnelUpdated(
        res.funnel,
        `Funil atualizado (${res.appliedChanges.length} alterações) e salvo na Biblioteca.`,
      );
      setPreviewResult(null);
      setDocTitle('');
      setDocContent('');
      setSelectedDoc(res.funnel.documents?.[0] ?? null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao aplicar atualização no funil.');
    } finally {
      setApplying(false);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    setError(null);
    try {
      const res = await deleteFunnelDocumentApi(funnel.id, docId);
      onFunnelUpdated(res.funnel, 'Documento removido da biblioteca.');
      if (selectedDoc?.id === docId) {
        setSelectedDoc(null);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao remover documento.');
    }
  };

  const handleSyncPipeline = async () => {
    setError(null);
    let parsed: unknown;
    try {
      parsed = JSON.parse(snapshotText);
    } catch {
      setError('JSON de snapshot inválido. Verifique a formatação.');
      return;
    }

    setSyncingPipeline(true);
    try {
      const res = await syncPipelineSnapshotApi(funnel.id, {
        snapshot: parsed,
        title: snapshotTitle.trim() || undefined,
      });
      onFunnelUpdated(
        res.funnel,
        `${res.matchedNodesCount} etapas sincronizadas com o snapshot do pipeline.`,
      );
      setSnapshotTitle('');
      setSnapshotText('');
      setSelectedDoc(res.funnel.documents?.[0] ?? null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao sincronizar números do pipeline.');
    } finally {
      setSyncingPipeline(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-5xl flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Biblioteca Viva do Funil — {funnel.name}
              </h2>
              <p className="text-xs text-slate-500">
                Adicione novos documentos para encaixe cirúrgico sem quebrar seu layout atual, ou sincronize números reais de pipeline.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Left Column: Document History */}
          <aside className="w-full md:w-72 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50/70 flex flex-col min-h-0 max-h-60 md:max-h-none">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                Documentos Salvos ({docs.length})
              </span>
              {selectedDoc && (
                <button
                  type="button"
                  onClick={() => setSelectedDoc(null)}
                  className="text-[11px] font-medium text-indigo-600 hover:underline cursor-pointer"
                >
                  + Novo Encaixe
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {docs.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  Nenhum documento salvo ainda. Cole o primeiro documento ao lado para começar a biblioteca deste funil.
                </div>
              ) : (
                docs.map((doc) => {
                  const isSel = selectedDoc?.id === doc.id;
                  return (
                    <div
                      key={doc.id}
                      onClick={() => setSelectedDoc(doc)}
                      className={`p-2.5 rounded-lg border transition-colors cursor-pointer group ${
                        isSel
                          ? 'bg-white border-indigo-400 shadow-2xs'
                          : 'bg-white/80 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {doc.kind === 'json' ? (
                            <Code2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          ) : doc.kind === 'pipeline_sync' ? (
                            <RefreshCw className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                          )}
                          <span className="text-xs font-semibold text-slate-900 truncate">
                            {doc.title}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteDoc(doc.id);
                          }}
                          title="Remover documento"
                          className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      {doc.summary && (
                        <p className="text-[11px] text-slate-600 line-clamp-2 mt-1">{doc.summary}</p>
                      )}
                      <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mt-1.5">
                        <span>{new Date(doc.createdAt).toLocaleDateString('pt-BR')}</span>
                        {doc.appliedChanges && doc.appliedChanges.length > 0 && (
                          <span className="text-indigo-700 font-semibold">
                            {doc.appliedChanges.length} alt.
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Column: Inspector for selected doc OR New AI Patch / Pipeline Sync */}
          <div className="flex-1 min-h-0 flex flex-col overflow-y-auto p-5 gap-4">
            {selectedDoc ? (
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{selectedDoc.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Salvo em {new Date(selectedDoc.createdAt).toLocaleString('pt-BR')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedDoc(null)}
                    className="px-3 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 cursor-pointer"
                  >
                    + Encaixar Novo Documento
                  </button>
                </div>

                {selectedDoc.summary && (
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    {selectedDoc.summary}
                  </div>
                )}

                {selectedDoc.appliedChanges && selectedDoc.appliedChanges.length > 0 && (
                  <div>
                    <h4 className="text-[11px] font-semibold text-slate-600 mb-1.5">
                      Alterações Aplicadas no Funil
                    </h4>
                    <ul className="space-y-1">
                      {selectedDoc.appliedChanges.map((ch, idx) => (
                        <li
                          key={`${idx}-${ch}`}
                          className="px-2.5 py-1.5 bg-emerald-50/60 border border-emerald-200 rounded-md text-xs text-emerald-950"
                        >
                          {ch}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <h4 className="text-[11px] font-semibold text-slate-600 mb-1.5">
                    Conteúdo Original Arquivado
                  </h4>
                  <pre className="w-full max-h-72 overflow-auto font-mono text-[11px] bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-800 whitespace-pre-wrap">
                    {selectedDoc.content}
                  </pre>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('patch_doc');
                      setError(null);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      activeTab === 'patch_doc'
                        ? 'bg-white text-indigo-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Encaixar Documento (IA)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('pipeline_sync');
                      setError(null);
                    }}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      activeTab === 'pipeline_sync'
                        ? 'bg-white text-emerald-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Sincronizar Pipeline JSON
                  </button>
                </div>

                {activeTab === 'patch_doc' ? (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Título do Documento / Atualização
                      </label>
                      <input
                        type="text"
                        value={docTitle}
                        onChange={(e) => setDocTitle(e.target.value)}
                        placeholder="Ex: Nova Regra de Áudio + Checklist QA Comercial v2"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Conteúdo do Documento / Regra / Briefing
                      </label>
                      <textarea
                        value={docContent}
                        onChange={(e) => setDocContent(e.target.value)}
                        rows={previewResult ? 5 : 8}
                        placeholder="Cole novas regras de QA, scripts de WhatsApp, exceções de follow-up ou novas etapas. A IA lê seu mapa atual e faz um encaixe cirúrgico sem mover os cards que você já organizou..."
                        className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-800 focus:outline-none focus:border-indigo-500"
                      />
                    </div>

                    {error && (
                      <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                        {error}
                      </div>
                    )}

                    {previewResult && (
                      <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
                        <div className="text-xs font-semibold text-indigo-950">
                          Pré-visualização do Encaixe Cirúrgico
                        </div>
                        <p className="text-xs text-slate-700">{previewResult.patch.explanation}</p>
                        {previewResult.appliedChanges.length > 0 ? (
                          <ul className="space-y-1 max-h-40 overflow-y-auto">
                            {previewResult.appliedChanges.map((ch, idx) => (
                              <li
                                key={`${idx}-${ch}`}
                                className="px-2.5 py-1 bg-white border border-indigo-200/80 rounded text-xs font-medium text-slate-800"
                              >
                                {ch}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <div className="text-xs text-slate-500">
                            Nenhuma alteração estrutural detectada — documento será apenas arquivado se aplicado.
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={analyzing}
                        onClick={handleAnalyzePatch}
                        className="px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-60 rounded-lg flex items-center gap-1.5 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {analyzing ? 'Analisando Mapa + Doc...' : 'Analisar & Pré-visualizar Encaixe'}
                      </button>
                      {previewResult && (
                        <button
                          type="button"
                          disabled={applying}
                          onClick={handleApplyPatch}
                          className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          {applying ? 'Aplicando...' : 'Aplicar no Funil (Sem Quebrar Layout)'}
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Identificação do Snapshot (opcional)
                      </label>
                      <input
                        type="text"
                        value={snapshotTitle}
                        onChange={(e) => setSnapshotTitle(e.target.value)}
                        placeholder="Ex: Registro Pipeline — Semana 16/12"
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Cole seu registro-pipeline.json (contagem por etapa)
                      </label>
                      <textarea
                        value={snapshotText}
                        onChange={(e) => setSnapshotText(e.target.value)}
                        rows={8}
                        spellCheck={false}
                        placeholder='{"disparo_inicial": 1240, "respondeu": 318, "proposta": 74, "fechamento": 19}'
                        className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-800 focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    {error && (
                      <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                        {error}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <p className="text-xs text-slate-500">
                        Atualiza volumes reais nos cards correspondentes e registra o histórico na Biblioteca Viva.
                      </p>
                      <button
                        type="button"
                        disabled={syncingPipeline}
                        onClick={handleSyncPipeline}
                        className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${syncingPipeline ? 'animate-spin' : ''}`} />
                        {syncingPipeline ? 'Sincronizando...' : 'Sincronizar Números Agora'}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
