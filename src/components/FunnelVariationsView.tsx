import { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  GitBranch,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { computeAbTestSignificance, computeFunnelKPIs, formatCurrencyBRL } from '../shared/funnelMath';
import type { AbTestStatsInput, Funnel, FunnelVariation } from '../shared/types';

interface FunnelVariationsViewProps {
  funnel: Funnel;
  onGenerateAiVariations: (focusGoal?: string) => Promise<void>;
  onCreateManualVariation: (payload: Partial<FunnelVariation>) => Promise<void>;
  onToggleVariation: (variationId: string, isActive: boolean) => Promise<void>;
  onApplyVariation: (variationId: string) => Promise<void>;
  onDeleteVariation: (variationId: string) => Promise<void>;
  onPreviewInCanvas: (variationId: string) => void;
  onSaveAbStats?: (variationId: string, abStats: AbTestStatsInput) => Promise<void>;
  onOpenOrCreateVariationSubfunnel?: (variation: FunnelVariation, existingChildFunnelId?: string) => void;
}

export function FunnelVariationsView({
  funnel,
  onGenerateAiVariations,
  onCreateManualVariation,
  onToggleVariation,
  onApplyVariation,
  onDeleteVariation,
  onPreviewInCanvas,
  onSaveAbStats,
  onOpenOrCreateVariationSubfunnel,
}: FunnelVariationsViewProps) {
  const [abDrafts, setAbDrafts] = useState<Record<string, AbTestStatsInput>>({});
  const [savingAbId, setSavingAbId] = useState<string | null>(null);
  const [focusGoal, setFocusGoal] = useState('');
  const [generating, setGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [showManualForm, setShowManualForm] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualHypothesis, setManualHypothesis] = useState('');
  const [manualBottleneck, setManualBottleneck] = useState('');
  const [manualLift, setManualLift] = useState(18);
  const [creatingManual, setCreatingManual] = useState(false);

  const baseKpis = computeFunnelKPIs(funnel);
  const activeCount = funnel.variations.filter((v) => v.isActive).length;

  const handleGenerateAi = async () => {
    setAiError(null);
    setGenerating(true);
    try {
      await onGenerateAiVariations(focusGoal.trim() || undefined);
      setFocusGoal('');
    } catch (err: unknown) {
      setAiError(err instanceof Error ? err.message : 'Erro ao gerar sugestões inteligentes.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim()) return;
    setCreatingManual(true);
    try {
      await onCreateManualVariation({
        name: manualName.trim(),
        hypothesis: manualHypothesis.trim() || 'Hipótese de otimização de conversão',
        bottleneckDetected: manualBottleneck.trim() || 'Etapa personalizada',
        expectedLiftPct: manualLift,
        projectedRevenueDelta: Math.round(baseKpis.totalRevenue * (manualLift / 100)),
        projectedConversionRate: Number((baseKpis.globalConversionRate * (1 + manualLift / 100)).toFixed(2)),
        isActive: true,
        source: 'manual',
        changesSummary: ['Variação criada manualmente com clone do grafo atual'],
        nodes: funnel.nodes,
        edges: funnel.edges,
      });
      setManualName('');
      setManualHypothesis('');
      setManualBottleneck('');
      setShowManualForm(false);
    } finally {
      setCreatingManual(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-6 bg-slate-50">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header & AI Variation Generator Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Laboratório de Variações & Otimização Inteligente
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Analise hipóteses de melhoria para este funil, ative ou pause variações em teste e aplique vencedoras direto no canvas.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="text-slate-500 font-mono tabular-nums">
                {activeCount} ativa{activeCount === 1 ? '' : 's'} · {funnel.variations.length} total
              </span>
              <button
                type="button"
                onClick={() => setShowManualForm((s) => !s)}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Nova Variação Manual
              </button>
            </div>
          </div>

          {/* AI Generator Input Row */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2 border-t border-slate-100">
            <input
              type="text"
              value={focusGoal}
              onChange={(e) => setFocusGoal(e.target.value)}
              placeholder="Objetivo opcional (ex: Aumentar conversão do checkout ou criar sequência de recuperação WhatsApp)"
              className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              disabled={generating || funnel.nodes.length === 0}
              onClick={handleGenerateAi}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {generating ? 'Analisando Funil...' : 'Sugerir Variações com IA'}
            </button>
          </div>

          {aiError && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {aiError}
            </div>
          )}

          {showManualForm && (
            <form onSubmit={handleCreateManual} className="pt-3 border-t border-slate-100 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="Nome da variação (ex: Teste VSL 5min)"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
                <input
                  type="text"
                  value={manualBottleneck}
                  onChange={(e) => setManualBottleneck(e.target.value)}
                  placeholder="Gargalo alvo"
                  className="px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 whitespace-nowrap">Lift est. %</span>
                  <input
                    type="number"
                    value={manualLift}
                    onChange={(e) => setManualLift(Number(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
              <textarea
                rows={2}
                value={manualHypothesis}
                onChange={(e) => setManualHypothesis(e.target.value)}
                placeholder="Descreva a hipótese desta variação..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowManualForm(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={creatingManual}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
                >
                  {creatingManual ? 'Salvando...' : 'Criar Variação'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Variations List */}
        {funnel.variations.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <GitBranch className="w-7 h-7 text-slate-400 mx-auto mb-2.5" />
            <h3 className="text-sm font-semibold text-slate-900">Nenhuma variação criada ainda</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Use o botão &ldquo;Sugerir Variações com IA&rdquo; acima para que o sistema analise gargalos do seu funil e proponha variações prontas, ou crie manualmente.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {funnel.variations.map((v) => (
              <div
                key={v.id}
                className={`bg-white border rounded-xl p-5 transition-colors ${
                  v.isActive ? 'border-blue-300 ring-1 ring-blue-500/10' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>
                        {v.source === 'ai_suggested'
                          ? 'Sugerida por IA'
                          : v.source === 'mcp'
                            ? 'Criada via MCP'
                            : 'Variação Manual'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={v.isActive ? 'text-emerald-600 font-semibold' : 'text-slate-500'}>
                        {v.isActive ? 'Ativa para análise' : 'Inativa / Pausada'}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">{v.name}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{v.hypothesis}</p>
                  </div>

                  {/* Active / Inactive Toggle Switch + Subfunil Button */}
                  <div className="flex items-center gap-3 shrink-0">
                    {onOpenOrCreateVariationSubfunnel && (() => {
                      const existingChildId = funnel.subfunnelLinks?.[`variation:${v.id}`];
                      return (
                        <button
                          type="button"
                          onClick={() => onOpenOrCreateVariationSubfunnel(v, existingChildId)}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                            existingChildId
                              ? 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                              : 'border-slate-200 bg-white text-slate-600 hover:text-indigo-700 hover:border-indigo-300'
                          }`}
                          title={existingChildId ? 'Abrir subfunil da variação' : 'Criar subfunil para esta variação'}
                        >
                          <Layers className="w-3.5 h-3.5" />
                          {existingChildId ? 'Subfunil' : '+ Subfunil'}
                        </button>
                      );
                    })()}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={v.isActive}
                      onClick={() => onToggleVariation(v.id, !v.isActive)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                        v.isActive ? 'bg-blue-600' : 'bg-slate-200'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform shadow-xs ${
                          v.isActive ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                    <span className="text-xs font-medium text-slate-700 w-12">
                      {v.isActive ? 'Ativa' : 'Pausada'}
                    </span>
                  </div>
                </div>

                {/* Impact Metrics + Bottleneck */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-4 pt-4 border-t border-slate-100 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
                    <span className="text-[11px] text-slate-500 block">Gargalo Endereçado</span>
                    <span className="font-medium text-slate-800 mt-0.5 block">{v.bottleneckDetected}</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] text-slate-500 block">Ganho Estimado</span>
                      <span className="font-mono font-semibold text-emerald-600 text-sm tabular-nums mt-0.5 block">
                        +{v.expectedLiftPct}% conversão
                      </span>
                    </div>
                    <TrendingUp className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/70">
                    <span className="text-[11px] text-slate-500 block">Impacto em Receita</span>
                    <span className="font-mono font-semibold text-slate-900 text-sm tabular-nums mt-0.5 block">
                      +{formatCurrencyBRL(v.projectedRevenueDelta)}
                    </span>
                  </div>
                </div>

                {/* Changes Checklist */}
                {v.changesSummary.length > 0 && (
                  <ul className="mt-3.5 space-y-1.5">
                    {v.changesSummary.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-xs text-slate-600">
                        <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {/* Side-by-Side Control vs Variation Diff */}
                {(() => {
                  const origMap = new Map(funnel.nodes.map((n) => [n.id, n]));
                  const diffs = v.nodes
                    .map((vn) => {
                      const orig = origMap.get(vn.id);
                      if (!orig) {
                        return {
                          id: vn.id,
                          label: vn.label,
                          kind: 'added' as const,
                          before: 'Não existia',
                          after: `${vn.metrics.conversionRate}% conv.`,
                        };
                      }
                      if (orig.metrics.conversionRate !== vn.metrics.conversionRate || orig.label !== vn.label) {
                        return {
                          id: vn.id,
                          label: vn.label,
                          kind: 'modified' as const,
                          before: `${orig.metrics.conversionRate}%`,
                          after: `${vn.metrics.conversionRate}%`,
                        };
                      }
                      return null;
                    })
                    .filter((d): d is NonNullable<typeof d> => d !== null);

                  const varKpis = computeFunnelKPIs({ nodes: v.nodes, edges: v.edges });

                  return (
                    <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">Comparação: Controle vs. Variação</span>
                        <div className="flex items-center gap-4 font-mono tabular-nums text-[11px]">
                          <span className="text-slate-500">
                            Original: <strong className="text-slate-800">{formatCurrencyBRL(baseKpis.totalRevenue)}</strong> ({baseKpis.globalConversionRate}%)
                          </span>
                          <span className="text-emerald-700">
                            Projetado: <strong>{formatCurrencyBRL(Math.max(varKpis.totalRevenue, baseKpis.totalRevenue + v.projectedRevenueDelta))}</strong> ({v.projectedConversionRate || varKpis.globalConversionRate}%)
                          </span>
                        </div>
                      </div>

                      {diffs.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {diffs.map((d) => (
                            <div
                              key={d.id}
                              className="bg-white border border-slate-200 rounded-md px-2.5 py-1.5 flex items-center justify-between gap-2"
                            >
                              <span className="truncate font-medium text-slate-800">{d.label}</span>
                              <span className="font-mono text-[11px] shrink-0">
                                <span className="text-slate-400">{d.before}</span>{' '}
                                <span className="text-slate-400">→</span>{' '}
                                <span className={d.kind === 'added' ? 'text-emerald-600 font-semibold' : 'text-blue-600 font-semibold'}>
                                  {d.after}
                                </span>
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Statistical A/B Calculator (Z-test, Confidence, Expected Loss, Stopping Rule) */}
                {(() => {
                  const defaultStats: AbTestStatsInput = v.abStats ?? {
                    visitorsA: Math.max(100, baseKpis.totalTraffic > 0 ? Math.min(2000, Math.round(baseKpis.totalTraffic * 0.5)) : 500),
                    conversionsA: Math.max(5, baseKpis.totalPurchases > 0 ? Math.min(200, Math.round(baseKpis.totalPurchases * 0.5)) : 25),
                    visitorsB: Math.max(100, baseKpis.totalTraffic > 0 ? Math.min(2000, Math.round(baseKpis.totalTraffic * 0.5)) : 500),
                    conversionsB: Math.max(
                      6,
                      baseKpis.totalPurchases > 0
                        ? Math.min(260, Math.round(baseKpis.totalPurchases * 0.5 * (1 + v.expectedLiftPct / 100)))
                        : 32,
                    ),
                    mdePct: 15,
                  };
                  const current = abDrafts[v.id] ?? defaultStats;
                  const ev = computeAbTestSignificance(current);

                  const updateField = (field: keyof AbTestStatsInput, val: number) => {
                    setAbDrafts((prev) => ({
                      ...prev,
                      [v.id]: { ...current, [field]: Math.max(0, val) },
                    }));
                  };

                  return (
                    <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3.5 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-semibold text-slate-900">
                            Experimento A/B Estatístico (Z-Test)
                          </span>
                          <span className="text-[11px] text-slate-500 ml-2">
                            Confiança mínima de 95% · Poder 80%
                          </span>
                        </div>
                        <span
                          className={`font-semibold text-[11px] ${
                            ev.winner === 'B'
                              ? 'text-emerald-700'
                              : ev.winner === 'A'
                                ? 'text-rose-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {ev.winner === 'B'
                            ? 'Vencedor: Variação B'
                            : ev.winner === 'A'
                              ? 'Vencedor: Controle A'
                              : 'Inconclusivo'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        <div>
                          <label className="block text-[10.5px] text-slate-500 mb-0.5">Visitas A</label>
                          <input
                            type="number"
                            min={0}
                            value={current.visitorsA}
                            onChange={(e) => updateField('visitorsA', Number(e.target.value) || 0)}
                            className="w-full px-2 py-1 text-xs font-mono border border-slate-200 rounded-md"
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] text-slate-500 mb-0.5">Conv. A</label>
                          <input
                            type="number"
                            min={0}
                            value={current.conversionsA}
                            onChange={(e) => updateField('conversionsA', Number(e.target.value) || 0)}
                            className="w-full px-2 py-1 text-xs font-mono border border-slate-200 rounded-md"
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] text-slate-500 mb-0.5">Visitas B</label>
                          <input
                            type="number"
                            min={0}
                            value={current.visitorsB}
                            onChange={(e) => updateField('visitorsB', Number(e.target.value) || 0)}
                            className="w-full px-2 py-1 text-xs font-mono border border-slate-200 rounded-md"
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] text-slate-500 mb-0.5">Conv. B</label>
                          <input
                            type="number"
                            min={0}
                            value={current.conversionsB}
                            onChange={(e) => updateField('conversionsB', Number(e.target.value) || 0)}
                            className="w-full px-2 py-1 text-xs font-mono border border-slate-200 rounded-md"
                          />
                        </div>
                        <div>
                          <label className="block text-[10.5px] text-slate-500 mb-0.5">MDE (%)</label>
                          <input
                            type="number"
                            min={1}
                            max={100}
                            value={current.mdePct ?? 15}
                            onChange={(e) => updateField('mdePct', Math.max(1, Number(e.target.value) || 15))}
                            className="w-full px-2 py-1 text-xs font-mono border border-slate-200 rounded-md"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 font-mono tabular-nums text-[11px]">
                        <div className="p-2 rounded-md bg-slate-50">
                          <span className="text-slate-400 font-sans block text-[10px]">Taxa A vs. B</span>
                          <span className="font-semibold text-slate-900">
                            {ev.rateA}% vs {ev.rateB}%
                          </span>
                        </div>
                        <div className="p-2 rounded-md bg-slate-50">
                          <span className="text-slate-400 font-sans block text-[10px]">Confiança</span>
                          <span className="font-semibold text-blue-700">{ev.confidencePct}%</span>
                        </div>
                        <div className="p-2 rounded-md bg-slate-50">
                          <span className="text-slate-400 font-sans block text-[10px]">Perda Esperada</span>
                          <span className="font-semibold text-slate-900">{ev.expectedLossPct}%</span>
                        </div>
                        <div className="p-2 rounded-md bg-slate-50">
                          <span className="text-slate-400 font-sans block text-[10px]">Amostra Mín./Var.</span>
                          <span className="font-semibold text-slate-900">
                            {ev.requiredSamplePerVariant.toLocaleString('pt-BR')} ({ev.sampleProgressPct}%)
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="text-slate-600">{ev.stoppingRuleMessage}</span>
                        {onSaveAbStats && (
                          <button
                            type="button"
                            disabled={savingAbId === v.id}
                            onClick={async () => {
                              setSavingAbId(v.id);
                              try {
                                await onSaveAbStats(v.id, current);
                              } finally {
                                setSavingAbId(null);
                              }
                            }}
                            className="px-2.5 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {savingAbId === v.id ? 'Salvando...' : 'Salvar Dados A/B'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Card Footer Actions */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onPreviewInCanvas(v.id)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Comparar no Canvas
                    </button>
                    <button
                      type="button"
                      onClick={() => onApplyVariation(v.id)}
                      className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg flex items-center gap-1.5 cursor-pointer"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Aplicar como Funil Principal
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeleteVariation(v.id)}
                    className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-rose-600 flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remover
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
