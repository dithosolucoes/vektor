import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDown, Activity, RefreshCw, SlidersHorizontal, TrendingUp } from 'lucide-react';
import {
  applyPeriodFilterToFunnel,
  buildWaterfallSteps,
  computeBottleneckRevenueImpact,
  computeChannelBreakdown,
  computeFunnelKPIs,
  computeScenarioSimulation,
  computeUnitEconomics,
  formatCurrencyBRL,
  formatNumberBR,
} from '../shared/funnelMath';
import {
  CATEGORY_LABELS,
  VALUE_LADDER_ROLE_LABELS,
  type AttributionModel,
  type BrandRecord,
  type CompanyRecord,
  type DateRangePeriod,
  type Funnel,
  type ProductRecord,
} from '../shared/types';
import { getNodeVisualMeta } from './NodeIcon';
import { ScopedBusinessDataPanel } from './ScopedBusinessDataPanel';

interface FunnelDashboardViewProps {
  funnel: Funnel;
  companies?: CompanyRecord[];
  brands?: BrandRecord[];
  products?: ProductRecord[];
  period: DateRangePeriod;
  onChangePeriod: (p: DateRangePeriod) => void;
  onGoToVariations: () => void;
  onSyncRecords: () => Promise<void>;
}

export function FunnelDashboardView({
  funnel,
  companies = [],
  brands = [],
  products = [],
  period,
  onChangePeriod,
  onGoToVariations,
  onSyncRecords,
}: FunnelDashboardViewProps) {
  const [attributionModel, setAttributionModel] = useState<AttributionModel>('proportional');
  const [subView, setSubView] = useState<'analytics' | 'simulator' | 'economics'>('analytics');

  // "E se?" Scenario Simulator state
  const [budgetMultiplier, setBudgetMultiplier] = useState(1.5);
  const [conversionBoostPct, setConversionBoostPct] = useState(15);
  const [ticketBoostPct, setTicketBoostPct] = useState(10);
  const [leadsPerSdrMonth, setLeadsPerSdrMonth] = useState(180);
  const [callsPerCloserMonth, setCallsPerCloserMonth] = useState(45);
  const [platformFeePct, setPlatformFeePct] = useState(6.9);

  const filtered = applyPeriodFilterToFunnel(funnel, period);
  const scopedFunnel: Funnel = {
    ...funnel,
    nodes: filtered.nodes,
    edges: filtered.edges,
    leads: filtered.leads,
  };
  const kpis = computeFunnelKPIs(scopedFunnel);
  const steps = buildWaterfallSteps(scopedFunnel);
  const channels = computeChannelBreakdown(scopedFunnel, attributionModel);
  const topLevers = useMemo(
    () => computeBottleneckRevenueImpact(scopedFunnel, 10).slice(0, 3),
    [scopedFunnel.nodes, scopedFunnel.edges],
  );
  const unitEcon = useMemo(
    () => computeUnitEconomics([scopedFunnel], products, platformFeePct),
    [scopedFunnel.nodes, scopedFunnel.edges, products, platformFeePct],
  );
  const simResult = useMemo(
    () =>
      computeScenarioSimulation(scopedFunnel, {
        budgetMultiplier,
        conversionBoostPct,
        ticketBoostPct,
        platformFeePct,
        leadsPerSdrMonth,
        callsPerCloserMonth,
      }),
    [
      scopedFunnel.nodes,
      scopedFunnel.edges,
      budgetMultiplier,
      conversionBoostPct,
      ticketBoostPct,
      platformFeePct,
      leadsPerSdrMonth,
      callsPerCloserMonth,
    ],
  );

  const applyPreset = (preset: 'conservador' | 'meta' | 'escala') => {
    if (preset === 'conservador') {
      setBudgetMultiplier(1.0);
      setConversionBoostPct(8);
      setTicketBoostPct(0);
    } else if (preset === 'meta') {
      setBudgetMultiplier(1.5);
      setConversionBoostPct(18);
      setTicketBoostPct(10);
    } else {
      setBudgetMultiplier(2.5);
      setConversionBoostPct(25);
      setTicketBoostPct(18);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-6 bg-slate-50">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Sub-view Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-0">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'analytics', label: 'Análise & Gargalos', icon: Activity },
                { id: 'simulator', label: 'Simulador "E se?"', icon: SlidersHorizontal },
                { id: 'economics', label: 'Unit Economics (LTV/CAC)', icon: TrendingUp },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = subView === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubView(t.id)}
                  className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-blue-600 text-blue-600'
                      : 'border-transparent text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
          {topLevers.length > 0 && subView === 'analytics' && (
            <div className="text-[11px] font-mono tabular-nums text-emerald-700 pb-2 whitespace-nowrap">
              Potencial Top Alavanca: +{formatCurrencyBRL(topLevers[0].estimatedRevenueLift)}/mês
            </div>
          )}
        </div>

        {subView === 'simulator' && (
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">Simulador &ldquo;E se?&rdquo; de Cenários</h2>
                  <p className="text-xs text-slate-500">
                    Ajuste verba, ganho de conversão e ticket médio para projetar lucro, break-even CPA e time necessário.
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyPreset('conservador')}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Conservador
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('meta')}
                    className="px-3 py-1.5 text-xs font-medium bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Meta
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('escala')}
                    className="px-3 py-1.5 text-xs font-medium bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Escala
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600 font-medium">Multiplicador de Verba</span>
                    <span className="font-mono font-semibold text-slate-900">{budgetMultiplier.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={5}
                    step={0.1}
                    value={budgetMultiplier}
                    onChange={(e) => setBudgetMultiplier(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                  <div className="text-[11px] font-mono text-slate-400">
                    Verba projetada: {formatCurrencyBRL(simResult.cost)}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600 font-medium">Ganho de Conversão</span>
                    <span className="font-mono font-semibold text-slate-900">+{conversionBoostPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={-20}
                    max={60}
                    step={1}
                    value={conversionBoostPct}
                    onChange={(e) => setConversionBoostPct(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                  <div className="text-[11px] font-mono text-slate-400">
                    Vendas projetadas: {formatNumberBR(simResult.purchases)}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-600 font-medium">Aumento de Ticket Médio</span>
                    <span className="font-mono font-semibold text-slate-900">+{ticketBoostPct}%</span>
                  </div>
                  <input
                    type="range"
                    min={-20}
                    max={50}
                    step={1}
                    value={ticketBoostPct}
                    onChange={(e) => setTicketBoostPct(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                  <div className="text-[11px] font-mono text-slate-400">
                    Taxa plataforma: {platformFeePct.toFixed(1)}%
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-100 text-xs">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Leads / SDR por mês</label>
                  <input
                    type="number"
                    min={20}
                    value={leadsPerSdrMonth}
                    onChange={(e) => setLeadsPerSdrMonth(Math.max(20, Number(e.target.value) || 180))}
                    className="w-full px-2.5 py-1.5 font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Calls / Closer por mês</label>
                  <input
                    type="number"
                    min={10}
                    value={callsPerCloserMonth}
                    onChange={(e) => setCallsPerCloserMonth(Math.max(10, Number(e.target.value) || 45))}
                    className="w-full px-2.5 py-1.5 font-mono border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Taxa Média Plataforma (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    step={0.1}
                    value={platformFeePct}
                    onChange={(e) => setPlatformFeePct(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2.5 py-1.5 font-mono border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                {
                  label: 'Receita Bruta Projetada',
                  val: formatCurrencyBRL(simResult.grossRevenue),
                  sub: `${simResult.revenueDelta >= 0 ? '+' : ''}${formatCurrencyBRL(simResult.revenueDelta)}`,
                  color: 'text-emerald-700',
                },
                {
                  label: 'Lucro Líquido Projetado',
                  val: formatCurrencyBRL(simResult.profit),
                  sub: `${simResult.profitDelta >= 0 ? '+' : ''}${formatCurrencyBRL(simResult.profitDelta)}`,
                  color: simResult.profit >= 0 ? 'text-emerald-700' : 'text-rose-600',
                },
                {
                  label: 'ROAS / Break-Even CPA',
                  val: `${simResult.roas}x`,
                  sub: `CPA Máx ${formatCurrencyBRL(simResult.breakEvenCpa)}`,
                  color: 'text-blue-600',
                },
                {
                  label: 'SDRs Necessários',
                  val: `${simResult.sdrsNeeded} SDR(s)`,
                  sub: `${formatNumberBR(simResult.leads)} leads/mês`,
                  color: 'text-slate-900',
                },
                {
                  label: 'Closers Necessários',
                  val: `${simResult.closersNeeded} closer(s)`,
                  sub: `${formatNumberBR(simResult.purchases)} vendas`,
                  color: 'text-slate-900',
                },
              ].map((card) => (
                <div key={card.label} className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] text-slate-500 font-medium">{card.label}</div>
                  <div className={`text-xl font-mono font-bold tabular-nums mt-1 ${card.color}`}>
                    {card.val}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5">{card.sub}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {subView === 'economics' && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {[
                { label: 'LTV Líquido', val: formatCurrencyBRL(unitEcon.ltv), color: 'text-slate-900' },
                { label: 'CAC Real', val: formatCurrencyBRL(unitEcon.cac), color: 'text-slate-900' },
                {
                  label: 'Relação LTV / CAC',
                  val: `${unitEcon.ltvCacRatio.toFixed(2)}x`,
                  color: unitEcon.ltvCacRatio >= 3 ? 'text-emerald-700' : 'text-blue-600',
                },
                {
                  label: 'Payback Estimado',
                  val: unitEcon.paybackDays > 0 ? `${unitEcon.paybackDays} ${Math.round(unitEcon.paybackDays) === 1 ? 'dia' : 'dias'}` : 'Imediato',
                  color: 'text-slate-900',
                },
                {
                  label: 'Multiplicador Escada',
                  val: `${unitEcon.ladderMultiplier.toFixed(2)}x`,
                  color: 'text-indigo-700',
                },
              ].map((m) => (
                <div key={m.label} className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] font-medium text-slate-500">{m.label}</div>
                  <div className={`text-xl font-mono font-bold tabular-nums mt-1 ${m.color}`}>{m.val}</div>
                </div>
              ))}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Receita & Margem por Nível da Escada de Valor
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Desconta custos unitários do catálogo de produtos e taxa média de plataforma ({platformFeePct.toFixed(1)}%).
                  </p>
                </div>
                <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700">
                  Margem Líquida: {unitEcon.netMarginPct.toFixed(1)}%
                </span>
              </div>
              {unitEcon.tiers.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  Sem receita registrada por etapa neste funil.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] text-slate-500 font-medium">
                        <th className="py-2.5 px-4">Nível da Escada</th>
                        <th className="py-2.5 px-4 text-right">Vendas</th>
                        <th className="py-2.5 px-4 text-right">Share %</th>
                        <th className="py-2.5 px-4 text-right">Receita Bruta</th>
                        <th className="py-2.5 px-4 text-right">Custos/Taxas</th>
                        <th className="py-2.5 px-4 text-right">Receita Líquida</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {unitEcon.tiers.map((tier) => (
                        <tr key={tier.role}>
                          <td className="py-2.5 px-4 font-sans font-medium text-slate-900">
                            {VALUE_LADDER_ROLE_LABELS[tier.role as keyof typeof VALUE_LADDER_ROLE_LABELS] ?? tier.role}
                          </td>
                          <td className="py-2.5 px-4 text-right">{formatNumberBR(tier.salesCount)}</td>
                          <td className="py-2.5 px-4 text-right text-slate-500">{tier.sharePct.toFixed(1)}%</td>
                          <td className="py-2.5 px-4 text-right">{formatCurrencyBRL(tier.revenue)}</td>
                          <td className="py-2.5 px-4 text-right text-rose-600">
                            -{formatCurrencyBRL(tier.unitCostTotal)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-semibold text-emerald-700">
                            {formatCurrencyBRL(tier.netRevenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {subView === 'analytics' && (
        <>
        {/* Period Filter & Censo Real Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">Dashboard Analítico do Funil</h2>
            <p className="text-xs text-slate-500">
              Cascata de retenção, gargalos e eventos ingeridos filtrados por janela temporal.
            </p>
          </div>
            <div className="flex flex-wrap items-center gap-2">
              {period !== 'all' && (
                <span
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                    filtered.isEstimatedPeriod
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {filtered.isEstimatedPeriod
                    ? 'Estimativa proporcional (sem eventos na janela)'
                    : `${filtered.realEventsCount} eventos reais na janela`}
                </span>
              )}
              <div className="flex items-center p-1 bg-white border border-slate-200 rounded-lg">
                {(
                  [
                    { id: 'today', label: 'Hoje' },
                    { id: '7d', label: '7 dias' },
                    { id: '30d', label: '30 dias' },
                    { id: 'all', label: 'Todo período' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChangePeriod(p.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      period === p.id ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onSyncRecords}
                className="px-3 py-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Recalcular (Censo Real)</span>
              </button>
            </div>
        </div>

        {/* Top Metrics Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { label: 'Tráfego / Base', value: formatNumberBR(kpis.totalTraffic) },
            { label: 'Leads Captados', value: formatNumberBR(kpis.totalLeads) },
            { label: 'Vendas Totais', value: formatNumberBR(kpis.totalPurchases) },
            { label: 'Conv. Global', value: `${kpis.globalConversionRate}%`, highlight: 'text-blue-600' },
            { label: 'Investimento', value: formatCurrencyBRL(kpis.totalCost) },
            { label: 'Receita Bruta', value: formatCurrencyBRL(kpis.totalRevenue), highlight: 'text-emerald-600' },
            { label: 'Lucro Líquido', value: formatCurrencyBRL(kpis.profit), highlight: kpis.profit >= 0 ? 'text-emerald-600' : 'text-rose-600' },
            { label: 'Margem Líquida', value: `${kpis.profitMarginPct}%`, highlight: kpis.profitMarginPct >= 0 ? 'text-emerald-600' : 'text-rose-600' },
            { label: 'ACV / CPA Equilíbrio', value: kpis.acv > 0 ? formatCurrencyBRL(kpis.acv) : '—' },
            { label: 'ROAS / CPL', value: `${kpis.roas}x · ${kpis.cpl > 0 ? formatCurrencyBRL(kpis.cpl) : '—'}` },
          ].map((metric) => (
            <div
              key={metric.label}
              className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between"
            >
              <span className="text-[11px] font-medium text-slate-500">{metric.label}</span>
              <span
                className={`text-base font-mono font-semibold tabular-nums mt-1 ${
                  metric.highlight ?? 'text-slate-900'
                }`}
              >
                {metric.value}
              </span>
            </div>
          ))}
        </div>

        {/* Visual Funnel Waterfall + Bottleneck Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Tapered Funnel Visualization */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Visualização em Funil & Retenção</h2>
                <p className="text-xs text-slate-500">
                  Fluxo progressivo por etapa mostrando volume, taxa de passagem e perda entre etapas.
                </p>
              </div>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {steps.length} etapas mapeadas
              </span>
            </div>

            {steps.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">
                Adicione nós no Canvas Visual para visualizar o funil detalhado.
              </div>
            ) : (
              <div className="space-y-3">
                {steps.map((step, idx) => {
                  const meta = getNodeVisualMeta(step.type, step.category);
                  const barWidth = Math.max(8, Math.min(100, step.cumulativeRate));

                  return (
                    <div key={step.nodeId} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[11px] text-slate-400 w-5 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span
                            className={`w-6 h-6 rounded-md ${meta.badgeBg} ${meta.badgeText} flex items-center justify-center shrink-0`}
                          >
                            {meta.icon}
                          </span>
                          <span className="font-medium text-slate-900 truncate">{step.label}</span>
                          <span className="text-slate-400 hidden sm:inline">· {CATEGORY_LABELS[step.category]}</span>
                        </div>

                        <div className="flex items-center gap-4 font-mono tabular-nums shrink-0">
                          <span className="font-semibold text-slate-900">{formatNumberBR(step.visitors)}</span>
                          <span className="text-blue-600 font-semibold w-14 text-right">
                            {step.cumulativeRate}%
                          </span>
                          {idx > 0 ? (
                            <span
                              className={`w-16 text-right ${
                                step.dropOffFromPrev > 70 ? 'text-rose-600 font-medium' : 'text-slate-500'
                              }`}
                            >
                              -{step.dropOffFromPrev}%
                            </span>
                          ) : (
                            <span className="w-16 text-right text-slate-400">Topo</span>
                          )}
                        </div>
                      </div>

                      {/* Tapered Funnel Bar */}
                      <div className="h-7 bg-slate-100 rounded-lg overflow-hidden relative flex items-center">
                        <div
                          style={{ width: `${barWidth}%` }}
                          className={`h-full rounded-lg transition-all flex items-center px-2.5 ${
                            step.revenue > 0
                              ? 'bg-emerald-600/90 text-white'
                              : step.category === 'traffic'
                                ? 'bg-indigo-600/85 text-white'
                                : 'bg-blue-600/85 text-white'
                          }`}
                        >
                          {barWidth > 22 && (
                            <span className="text-[11px] font-mono tabular-nums font-medium truncate">
                              {step.revenue > 0
                                ? formatCurrencyBRL(step.revenue)
                                : `${step.stepRate}% da etapa anterior`}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bottleneck Diagnosis & Live Ingestion Feed */}
          <div className="space-y-5">
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center gap-2 text-amber-700 mb-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <h3 className="text-sm font-semibold text-slate-900">Gargalo Principal Detectado</h3>
              </div>

              {kpis.bottleneckEdge ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    A maior perda de fluxo ocorre na transição entre{' '}
                    <strong className="text-slate-900">{kpis.bottleneckEdge.fromLabel}</strong> e{' '}
                    <strong className="text-slate-900">{kpis.bottleneckEdge.toLabel}</strong>.
                  </p>

                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 block text-[11px]">Taxa de Passagem</span>
                      <span className="font-mono font-semibold text-slate-900 text-sm tabular-nums">
                        {kpis.bottleneckEdge.conversionRate}%
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[11px]">Perda (Drop-off)</span>
                      <span className="font-mono font-semibold text-rose-600 text-sm tabular-nums">
                        -{kpis.bottleneckEdge.dropOffPct}%
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={onGoToVariations}
                    className="w-full py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    Criar ou Gerar Variações para este Gargalo
                  </button>

                  {topLevers.length > 0 && (
                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      <div className="text-[11px] font-semibold text-slate-700">
                        Top 3 Alavancas em R$ (+10 p.p.)
                      </div>
                      {topLevers.map((lever, idx) => (
                        <div key={lever.edgeId} className="text-[11px] space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-slate-700 font-medium truncate">
                              {idx + 1}. {lever.fromLabel} → {lever.toLabel}
                            </span>
                            <span className="font-mono tabular-nums font-semibold text-emerald-700 shrink-0">
                              +{formatCurrencyBRL(lever.estimatedRevenueLift)}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-400">
                            {lever.currentRate}% → {lever.targetRate}% · {lever.recommendation}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Conecte nós com volume para identificar automaticamente gargalos de conversão.
                </p>
              )}
            </div>

            {/* Live Events Log */}
            <div className="bg-white border border-slate-200 rounded-xl p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-blue-600" />
                  <h3 className="text-sm font-semibold text-slate-900">Eventos Recentes (API / MCP)</h3>
                </div>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {kpis.uniqueLeadEventsCount} únicos · {kpis.totalRawEventsCount} brutos
                </span>
              </div>

              {!funnel.recentEvents || funnel.recentEvents.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Nenhum evento recebido via API/MCP ainda. Envie eventos pelo endpoint{' '}
                  <code className="font-mono text-slate-700">/events</code> ou teste direto no Canvas.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-52 overflow-y-auto">
                  {funnel.recentEvents.slice(0, 8).map((ev) => (
                    <div key={ev.id} className="py-2 flex items-center justify-between text-xs">
                      <div className="min-w-0">
                        <span className="font-medium text-slate-800">{ev.eventType}</span>
                        <span className="text-slate-400 ml-1.5 font-mono text-[11px]">
                          · {ev.source}
                        </span>
                      </div>
                      <div className="font-mono tabular-nums text-right shrink-0">
                        <span className="text-slate-700">+{ev.quantity}</span>
                        {ev.value > 0 && (
                          <span className="text-emerald-600 ml-2">{formatCurrencyBRL(ev.value)}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Stage-by-Stage Data Grid */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Detalhamento por Etapa do Funil</h3>
            <span className="text-xs text-slate-500">Métricas consolidadas e origem de dados</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-medium">
                  <th className="py-2.5 px-4">Etapa</th>
                  <th className="py-2.5 px-4">Categoria</th>
                  <th className="py-2.5 px-4 text-right">Volume / Visitas</th>
                  <th className="py-2.5 px-4 text-right">Conversões</th>
                  <th className="py-2.5 px-4 text-right">Taxa Etapa</th>
                  <th className="py-2.5 px-4 text-right">Acumulado</th>
                  <th className="py-2.5 px-4 text-right">Custo</th>
                  <th className="py-2.5 px-4 text-right">Receita</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {steps.map((s) => (
                  <tr key={s.nodeId} className="hover:bg-slate-50/80 h-10">
                    <td className="px-4 font-medium text-slate-900">{s.label}</td>
                    <td className="px-4 text-slate-500">{CATEGORY_LABELS[s.category]}</td>
                    <td className="px-4 text-right font-mono tabular-nums text-slate-900">
                      {formatNumberBR(s.visitors)}
                    </td>
                    <td className="px-4 text-right font-mono tabular-nums text-slate-700">
                      {formatNumberBR(s.conversions)}
                    </td>
                    <td className="px-4 text-right font-mono tabular-nums text-blue-600 font-medium">
                      {s.stepRate}%
                    </td>
                    <td className="px-4 text-right font-mono tabular-nums text-slate-600">
                      <span className="inline-flex items-center gap-0.5">
                        <ArrowDown className="w-3 h-3 text-slate-400" />
                        {s.cumulativeRate}%
                      </span>
                    </td>
                    <td className="px-4 text-right font-mono tabular-nums text-slate-600">
                      {s.cost > 0 ? formatCurrencyBRL(s.cost) : '—'}
                    </td>
                    <td className="px-4 text-right font-mono tabular-nums text-emerald-600 font-semibold">
                      {s.revenue > 0 ? formatCurrencyBRL(s.revenue) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Channel ROI Attribution Breakdown */}
        {channels.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">ROI & Atribuição por Canal de Entrada</h3>
                <p className="text-xs text-slate-500">
                  Participação de cada fonte de tráfego ou disparo nas compras e receita final do funil.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200/70">
                {(
                  [
                    { id: 'proportional', label: 'Proporcional' },
                    { id: 'first_touch', label: 'First-Touch' },
                    { id: 'last_touch', label: 'Last-Touch' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setAttributionModel(m.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                      attributionModel === m.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-medium">
                    <th className="py-2.5 px-4">Canal / Origem</th>
                    <th className="py-2.5 px-4 text-right">Volume Entrada</th>
                    <th className="py-2.5 px-4 text-right">Share</th>
                    <th className="py-2.5 px-4 text-right">Compras Atribuídas</th>
                    <th className="py-2.5 px-4 text-right">Investimento</th>
                    <th className="py-2.5 px-4 text-right">CPA</th>
                    <th className="py-2.5 px-4 text-right">Receita Atribuída</th>
                    <th className="py-2.5 px-4 text-right">ROAS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {channels.map((ch) => (
                    <tr key={ch.nodeId} className="hover:bg-slate-50/80 h-10">
                      <td className="px-4 font-medium text-slate-900">{ch.label}</td>
                      <td className="px-4 text-right font-mono tabular-nums text-slate-800">
                        {formatNumberBR(ch.visitors)}
                      </td>
                      <td className="px-4 text-right font-mono tabular-nums text-slate-500">
                        {ch.sharePct}%
                      </td>
                      <td className="px-4 text-right font-mono tabular-nums text-slate-800">
                        {formatNumberBR(ch.attributedPurchases)}
                      </td>
                      <td className="px-4 text-right font-mono tabular-nums text-slate-600">
                        {ch.cost > 0 ? formatCurrencyBRL(ch.cost) : '—'}
                      </td>
                      <td className="px-4 text-right font-mono tabular-nums text-slate-700">
                        {ch.cpa > 0 ? formatCurrencyBRL(ch.cpa) : '—'}
                      </td>
                      <td className="px-4 text-right font-mono tabular-nums text-emerald-600 font-semibold">
                        {formatCurrencyBRL(ch.attributedRevenue)}
                      </td>
                      <td className="px-4 text-right font-mono tabular-nums font-semibold text-blue-600">
                        {ch.roas > 0 ? `${ch.roas}x` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        </>
        )}

        {/* Real Funnel-Scoped Ledger: Profit, Orders, Customers (LTV), Ads */}
        <section className="space-y-3 pt-2 border-t border-slate-200/80">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Pedidos, Clientes (LTV), Lucro Real & Criativos deste Funil
            </h3>
            <p className="text-xs text-slate-500">
              Dados financeiros e de atribuição vinculados diretamente a &ldquo;{funnel.name}&rdquo;.
            </p>
          </div>
          <ScopedBusinessDataPanel
            scope={{
              companyId: funnel.companyId,
              brandId: funnel.brandId,
              funnelId: funnel.id,
            }}
            scopeLabel={funnel.name}
            companies={companies}
            brands={brands}
            products={products}
            funnels={[funnel]}
            allowedTabs={['profit', 'orders', 'customers', 'ads']}
            initialTab="profit"
          />
        </section>
      </div>
    </div>
  );
}
