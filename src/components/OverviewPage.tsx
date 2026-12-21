import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Building2,
  Code2,
  GitBranch,
  Network,
  Plus,
  Sparkles,
  TrendingUp,
  Webhook,
} from 'lucide-react';
import {
  computeBottleneckRevenueImpact,
  computeFunnelKPIs,
  computeUnitEconomics,
  formatCurrencyBRL,
  formatNumberBR,
} from '../shared/funnelMath';
import {
  FUNNEL_CATEGORY_LABELS,
  VALUE_LADDER_ROLE_LABELS,
  type BrandRecord,
  type CompanyRecord,
  type Funnel,
  type ProductRecord,
} from '../shared/types';
import { ScopedBusinessDataPanel } from './ScopedBusinessDataPanel';

interface OverviewPageProps {
  funnels: Funnel[];
  companies?: CompanyRecord[];
  brands?: BrandRecord[];
  products?: ProductRecord[];
  onOpenFunnel: (funnelId: string, subTab?: 'canvas' | 'dashboard' | 'variations') => void;
  onCreateNew: () => void;
  onOpenJsonModal: () => void;
  onOpenAiCreator?: () => void;
  onGoToIntegrations: () => void;
  onGoToCompanies?: () => void;
}

export function OverviewPage({
  funnels,
  companies = [],
  brands = [],
  products = [],
  onOpenFunnel,
  onCreateNew,
  onOpenJsonModal,
  onOpenAiCreator,
  onGoToIntegrations,
  onGoToCompanies,
}: OverviewPageProps) {
  const [companyFilter, setCompanyFilter] = useState<string>('all');
  const [brandFilter, setBrandFilter] = useState<string>('all');

  const availableBrands = useMemo(() => {
    if (companyFilter === 'all') return brands;
    return brands.filter((b) => b.companyId === companyFilter);
  }, [brands, companyFilter]);

  const filteredFunnels = useMemo(() => {
    return funnels.filter((f) => {
      if (companyFilter !== 'all' && f.companyId !== companyFilter) return false;
      if (brandFilter !== 'all' && f.brandId !== brandFilter) return false;
      return true;
    });
  }, [funnels, companyFilter, brandFilter]);

  const companyMap = useMemo(() => new Map(companies.map((c) => [c.id, c.name])), [companies]);
  const brandMap = useMemo(() => new Map(brands.map((b) => [b.id, b.name])), [brands]);

  const aggregated = useMemo(
    () =>
      filteredFunnels.reduce(
        (acc, f) => {
          const k = computeFunnelKPIs(f);
          acc.traffic += k.totalTraffic;
          acc.purchases += k.totalPurchases;
          acc.cost += k.totalCost;
          acc.revenue += k.totalRevenue;
          acc.activeVariations += f.variations.filter((v) => v.isActive).length;
          if (f.status === 'ativo') acc.activeFunnels += 1;
          return acc;
        },
        { traffic: 0, purchases: 0, cost: 0, revenue: 0, activeVariations: 0, activeFunnels: 0 },
      ),
    [filteredFunnels],
  );

  const avgRoas =
    aggregated.cost > 0 ? Number((aggregated.revenue / aggregated.cost).toFixed(2)) : 0;

  const unitEconomics = useMemo(
    () => computeUnitEconomics(filteredFunnels, products, 6.9),
    [filteredFunnels, products],
  );

  const topLevers = useMemo(() => {
    const items = filteredFunnels.flatMap((f) => computeBottleneckRevenueImpact(f, 10));
    return items
      .filter((i) => i.estimatedRevenueLift > 0)
      .sort((a, b) => b.estimatedRevenueLift - a.estimatedRevenueLift)
      .slice(0, 3);
  }, [filteredFunnels]);

  const brandRanking = useMemo(() => {
    const buckets = new Map<
      string,
      { id: string; name: string; companyName: string; funnelsCount: number; revenue: number; cost: number }
    >();
    for (const f of filteredFunnels) {
      const key = f.brandId || '__standalone__';
      const existing = buckets.get(key) ?? {
        id: key,
        name: f.brandId ? brandMap.get(f.brandId) ?? 'Marca' : 'Funis Avulsos',
        companyName: f.companyId ? companyMap.get(f.companyId) ?? '' : 'Sem empresa',
        funnelsCount: 0,
        revenue: 0,
        cost: 0,
      };
      const k = computeFunnelKPIs(f);
      existing.funnelsCount += 1;
      existing.revenue += k.totalRevenue;
      existing.cost += k.totalCost;
      buckets.set(key, existing);
    }
    return Array.from(buckets.values()).sort((a, b) => b.revenue - a.revenue);
  }, [filteredFunnels, brandMap, companyMap]);

  return (
    <div className="h-full overflow-y-auto p-6 bg-slate-50">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Hero Action Header */}
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Central de Arquitetura de Funis
            </h1>
            <p className="text-sm text-slate-500 mt-1 max-w-2xl">
              Mapeie fluxos de tráfego pago e disparos, acompanhe o LTV/CAC da Escada de Valor e descubra onde está o maior dinheiro na mesa.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {onOpenAiCreator && (
              <button
                type="button"
                onClick={onOpenAiCreator}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#09090B] hover:bg-[#1e293b] rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Criar com IA
              </button>
            )}
            <button
              type="button"
              onClick={onOpenJsonModal}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Code2 className="w-3.5 h-3.5" />
              Construir via JSON
            </button>
            <button
              type="button"
              onClick={onCreateNew}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo Funil
            </button>
          </div>
        </div>

        {/* Optional Company / Brand Context Filter */}
        {companies.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="text-slate-500 font-medium inline-flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5" />
                Visão:
              </span>
              <select
                value={companyFilter}
                onChange={(e) => {
                  setCompanyFilter(e.target.value);
                  setBrandFilter('all');
                }}
                className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                <option value="all">Todas as empresas ({companies.length})</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-slate-700 cursor-pointer"
              >
                <option value="all">Todas as marcas ({availableBrands.length})</option>
                {availableBrands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            {onGoToCompanies && (
              <button
                type="button"
                onClick={onGoToCompanies}
                className="text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer whitespace-nowrap"
              >
                Gerenciar Empresas & Marcas →
              </button>
            )}
          </div>
        )}

        {/* Consolidated KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { label: 'Funis Ativos', value: `${aggregated.activeFunnels} / ${filteredFunnels.length}` },
            { label: 'Tráfego & Disparos', value: formatNumberBR(aggregated.traffic) },
            { label: 'Conversões Totais', value: formatNumberBR(aggregated.purchases) },
            { label: 'Receita Consolidada', value: formatCurrencyBRL(aggregated.revenue), color: 'text-emerald-600' },
            { label: 'ROAS Médio Global', value: `${avgRoas}x · ${aggregated.activeVariations} var. ativas`, color: 'text-blue-600' },
          ].map((stat) => (
            <div key={stat.label} className="bg-white border border-slate-200 rounded-xl p-4">
              <span className="text-xs font-medium text-slate-500">{stat.label}</span>
              <div className={`text-xl font-mono font-bold tabular-nums mt-1.5 ${stat.color ?? 'text-slate-900'}`}>
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        {/* Unit Economics (Escada de Valor) + Top 3 Levers in R$ */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Unit Economics da Escada de Valor
                </h2>
                <p className="text-[11px] text-slate-500">
                  Receita líquida estimada descontando custos unitários do catálogo e taxa média de plataforma (6,9%).
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                <div>
                  <span className="text-slate-400 font-sans">LTV </span>
                  <span className="font-semibold text-slate-900">{formatCurrencyBRL(unitEconomics.ltv)}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-sans">CAC </span>
                  <span className="font-semibold text-slate-900">{formatCurrencyBRL(unitEconomics.cac)}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-sans">LTV/CAC </span>
                  <span className={`font-semibold ${unitEconomics.ltvCacRatio >= 3 ? 'text-emerald-600' : 'text-blue-600'}`}>
                    {unitEconomics.ltvCacRatio.toFixed(2)}x
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-sans">Payback </span>
                  <span className="font-semibold text-slate-900">
                    {unitEconomics.paybackDays > 0 ? `${unitEconomics.paybackDays.toFixed(0)}d` : '0d'}
                  </span>
                </div>
              </div>
            </div>

            {unitEconomics.tiers.length === 0 ? (
              <div className="p-6 text-xs text-slate-400">
                Nenhuma venda registrada ainda nos funis filtrados.
              </div>
            ) : (
              <div className="p-5 space-y-3">
                {unitEconomics.tiers.map((tier) => (
                  <div key={tier.role} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">
                        {VALUE_LADDER_ROLE_LABELS[tier.role as keyof typeof VALUE_LADDER_ROLE_LABELS] ?? tier.role}{' '}
                        <span className="font-mono text-[11px] text-slate-400 font-normal">
                          · {formatNumberBR(tier.salesCount)} venda(s) · {tier.sharePct.toFixed(1)}%
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {formatCurrencyBRL(tier.revenue)}{' '}
                        <span className="text-emerald-600 text-[11px]">
                          (líq. {formatCurrencyBRL(tier.netRevenue)})
                        </span>
                      </span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-blue-600 rounded-full"
                        style={{ width: `${Math.min(100, Math.max(2, tier.sharePct))}%` }}
                      />
                    </div>
                  </div>
                ))}
                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="font-sans text-slate-500">Lucro Líquido Consolidado</span>
                  <span className="font-semibold text-emerald-700">
                    {formatCurrencyBRL(unitEconomics.netProfit)} ({unitEconomics.netMarginPct.toFixed(1)}%)
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" />
              <h2 className="text-sm font-semibold text-slate-900">Top 3 Alavancas (R$/mês)</h2>
            </div>
            {topLevers.length === 0 ? (
              <div className="p-6 text-xs text-slate-400">
                Nenhum gargalo com potencial adicional detectado neste recorte.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 flex-1">
                {topLevers.map((lever, idx) => (
                  <button
                    key={`${lever.funnelId}-${lever.edgeId}`}
                    type="button"
                    onClick={() => onOpenFunnel(lever.funnelId, 'dashboard')}
                    className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors cursor-pointer space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900">
                        {idx + 1}. {lever.fromLabel} → {lever.toLabel}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                        +{formatCurrencyBRL(lever.estimatedRevenueLift)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {lever.funnelName} · {lever.currentRate.toFixed(1)}% → {lever.targetRate.toFixed(1)}%
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Active Funnels Performance List + Brand Ranking & MCP Quick Card */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Desempenho dos Funis</h2>
              <span className="text-xs text-slate-500">Clique para abrir Canvas ou Dashboard</span>
            </div>

            <div className="divide-y divide-slate-100">
              {filteredFunnels.map((funnel) => {
                const k = computeFunnelKPIs(funnel);
                const activeVars = funnel.variations.filter((v) => v.isActive).length;
                const brandName = funnel.brandId ? brandMap.get(funnel.brandId) : undefined;
                return (
                  <div
                    key={funnel.id}
                    className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>{FUNNEL_CATEGORY_LABELS[funnel.category]}</span>
                        {brandName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-700 font-medium">{brandName}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{funnel.nodes.length} nós</span>
                        <span aria-hidden="true">·</span>
                        <span className={funnel.status === 'ativo' ? 'text-emerald-600 font-medium' : ''}>
                          {funnel.status === 'ativo' ? 'Ativo' : funnel.status === 'pausado' ? 'Pausado' : 'Rascunho'}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 truncate">{funnel.name}</h3>
                    </div>

                    <div className="flex items-center gap-5 shrink-0">
                      <div className="text-right font-mono tabular-nums text-xs">
                        <div className="font-semibold text-slate-900">{formatCurrencyBRL(k.totalRevenue)}</div>
                        <div className="text-slate-500">
                          {k.globalConversionRate}% conv · {k.roas}x ROAS
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onOpenFunnel(funnel.id, 'canvas')}
                          title="Abrir Canvas Visual"
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-300 bg-white cursor-pointer"
                        >
                          <Network className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenFunnel(funnel.id, 'dashboard')}
                          title="Abrir Dashboard do Funil"
                          className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-300 bg-white cursor-pointer"
                        >
                          <BarChart3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenFunnel(funnel.id, 'variations')}
                          title={`${activeVars} variações ativas`}
                          className="px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-mono text-slate-700 hover:text-blue-600 hover:border-blue-300 bg-white flex items-center gap-1 cursor-pointer"
                        >
                          <GitBranch className="w-3.5 h-3.5" />
                          {activeVars}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-5">
            {/* Ranking de Marcas */}
            {brandRanking.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200">
                  <h2 className="text-sm font-semibold text-slate-900">Ranking por Marca</h2>
                </div>
                <div className="divide-y divide-slate-100">
                  {brandRanking.slice(0, 5).map((b) => {
                    const roas = b.cost > 0 ? (b.revenue / b.cost).toFixed(2) : '—';
                    return (
                      <div key={b.id} className="px-5 py-3 flex items-center justify-between text-xs gap-3">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">{b.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {b.companyName} · {b.funnelsCount} funil(is)
                          </div>
                        </div>
                        <div className="text-right font-mono tabular-nums shrink-0">
                          <div className="font-semibold text-slate-900">{formatCurrencyBRL(b.revenue)}</div>
                          <div className="text-[11px] text-blue-600">{roas === '—' ? '—' : `${roas}x ROAS`}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* API & MCP Quick Card */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Webhook className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-semibold text-slate-900">Conexão via API & MCP (Claude / Muse)</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Conecte o servidor MCP do VektorFunnel para que assistentes de IA criem funis do zero, leiam gargalos e alimentem métricas reais automaticamente.
                </p>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1.5 text-xs">
                  <div className="text-slate-500">Endpoint MCP (Streamable HTTP)</div>
                  <div className="font-mono text-slate-900 break-all">/api/mcp</div>
                  <div className="text-slate-500 pt-1">REST API v1</div>
                  <div className="font-mono text-slate-900 break-all">/api/v1/funnels</div>
                </div>
              </div>

              <button
                type="button"
                onClick={onGoToIntegrations}
                className="w-full py-2 px-3.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span>Configurar Chaves, API & MCP</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Consolidated Real Ledger: Clientes (LTV), Pedidos, Lucro Líquido, Ads & Histórico */}
        <section className="space-y-3 pt-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Operação Financeira & Clientes Reais
            </h2>
            <p className="text-xs text-slate-500">
              {brandFilter !== 'all'
                ? `Recorte filtrado pela marca ${brandMap.get(brandFilter) ?? ''}.`
                : companyFilter !== 'all'
                  ? `Recorte consolidado da empresa ${companyMap.get(companyFilter) ?? ''}.`
                  : 'Visão consolidada da holding: pedidos, LTV, lucro líquido real, criativos e snapshots diários.'}
            </p>
          </div>
          <ScopedBusinessDataPanel
            scope={{
              companyId: companyFilter !== 'all' ? companyFilter : undefined,
              brandId: brandFilter !== 'all' ? brandFilter : undefined,
            }}
            scopeLabel={
              brandFilter !== 'all'
                ? brandMap.get(brandFilter)
                : companyFilter !== 'all'
                  ? companyMap.get(companyFilter)
                  : 'Holding (Todas)'
            }
            companies={companies}
            brands={brands}
            products={products}
            funnels={filteredFunnels}
            allowedTabs={['profit', 'orders', 'customers', 'ads', 'snapshots']}
            initialTab="profit"
          />
        </section>
      </div>
    </div>
  );
}
