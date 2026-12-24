import { ArrowRight, Building2, ChevronRight, Plus } from 'lucide-react';
import {
  formatCurrencyBRL,
  formatNumberBR,
  type CompanyPerformance,
  type ProductPerformance,
} from '../../shared/funnelMath';
import {
  VALUE_LADDER_ROLE_LABELS,
  type BrandRecord,
  type CompanyRecord,
  type ProductRecord,
} from '../../shared/types.ts';
import { getRoleAccentText, type SelectionScope } from './companiesTypes.ts';

interface HoldingOverviewViewProps {
  companies: CompanyRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
  companyPerfs: CompanyPerformance[];
  productPerfs: ProductPerformance[];
  holdingTotals: {
    totalRevenue: number;
    roas: number;
    activeFunnels: number;
    standaloneCount: number;
  };
  onOpenNewCompanyModal: () => void;
  onSelect: (scope: SelectionScope) => void;
}

export function HoldingOverviewView({
  companies,
  brands,
  products,
  companyPerfs,
  productPerfs,
  holdingTotals,
  onOpenNewCompanyModal,
  onSelect,
}: HoldingOverviewViewProps) {
  return (
    <>
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-600">
              Nível Central · Dono / Holding
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight mt-0.5">
              Painel do Dono — Empresas, Marcas & Escada de Valor
            </h1>
            <p className="text-sm text-slate-500 mt-1 max-w-2xl">
              Visão consolidada de toda a operação sob o mesmo comando central, conectando empresas, marcas, produtos, funis, nós e peças.
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onOpenNewCompanyModal}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Nova Empresa
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100 text-[11px] text-slate-600">
          {[
            'Dono',
            'Empresa',
            'Marca',
            'Produto',
            'Funil',
            'Zona',
            'Nó',
            'Subfunil',
            'Peça',
          ].map((lvl, idx, arr) => (
            <span key={lvl} className="inline-flex items-center gap-1.5">
              <span
                className={`px-2 py-0.5 rounded font-medium ${
                  idx === 0
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                }`}
              >
                {lvl}
              </span>
              {idx < arr.length - 1 && <ChevronRight className="w-3 h-3 text-slate-400" />}
            </span>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Empresas & Marcas', value: `${companies.length} emp · ${brands.length} marcas` },
          { label: 'Ofertas no Catálogo', value: `${products.length} produtos` },
          {
            label: 'Funis Ativos / Avulsos',
            value: `${holdingTotals.activeFunnels} ativos · ${holdingTotals.standaloneCount} avulsos`,
          },
          {
            label: 'Receita & ROAS Global',
            value: `${formatCurrencyBRL(holdingTotals.totalRevenue)} · ${holdingTotals.roas}x`,
            color: 'text-emerald-600',
          },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
            <div className={`text-lg font-mono font-bold tabular-nums mt-1.5 ${kpi.color ?? 'text-slate-900'}`}>
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Company Cards Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Empresas Cadastradas</h2>
          <span className="text-xs text-slate-500">Selecione uma empresa para gerenciar marcas e funis</span>
        </div>

        {companyPerfs.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
            <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-semibold text-slate-800">Nenhuma empresa cadastrada</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Crie sua primeira empresa ou holding para organizar suas marcas, escada de produtos e playbooks.
            </p>
            <button
              type="button"
              onClick={onOpenNewCompanyModal}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Criar Primeira Empresa
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {companyPerfs.map((cp) => (
              <div
                key={cp.company.id}
                className="bg-white border border-slate-200 rounded-xl p-5 hover:border-blue-300 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className="w-9 h-9 rounded-lg text-white text-xs font-bold flex items-center justify-center shrink-0"
                      style={{ backgroundColor: cp.company.color || '#2563EB' }}
                    >
                      {cp.company.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{cp.company.name}</h3>
                      <div className="text-xs text-slate-500 truncate mt-0.5">
                        {cp.company.segment || 'Sem segmento definido'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-mono font-bold tabular-nums text-emerald-700">
                      {formatCurrencyBRL(cp.totalRevenue)}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                      {cp.roas}x ROAS
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 bg-slate-50/90 rounded-lg px-3 py-2.5 text-xs">
                  <div>
                    <div className="text-slate-500">Marcas</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums">{cp.brandsCount}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Ofertas</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums">{cp.productsCount}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Funis</div>
                    <div className="font-mono font-semibold text-slate-900 tabular-nums">
                      {cp.activeFunnelsCount}/{cp.funnelsCount}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="text-[11px] text-slate-500 truncate">
                    {cp.brandPerformances.map((bp) => bp.brand.name).join(' · ') || 'Nenhuma marca ainda'}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelect({ kind: 'company', companyId: cp.company.id })}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Gerenciar
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Top Products Table across Holding */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Ranking de Produtos & Ofertas (Todas as Marcas)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Receita atribuída automaticamente pelos cards de venda vinculados a cada produto
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">{productPerfs.length} ofertas</span>
        </div>

        {productPerfs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Cadastre produtos dentro de uma marca para acompanhar a receita por oferta.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Produto</th>
                  <th className="py-2.5 px-4 font-semibold">Papel na Escada</th>
                  <th className="py-2.5 px-4 font-semibold">Marca</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Ticket</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Vendas</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Receita Real</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Funis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {[...productPerfs]
                  .sort((a, b) => b.revenue - a.revenue)
                  .map((pp) => {
                    const brand = brands.find((b) => b.id === pp.product.brandId);
                    return (
                      <tr
                        key={pp.product.id}
                        onClick={() => brand && onSelect({ kind: 'brand', brandId: brand.id })}
                        className="hover:bg-slate-50/70 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          <div>{pp.product.name}</div>
                          {pp.product.platform && (
                            <div className="text-[11px] font-normal text-slate-500">{pp.product.platform}</div>
                          )}
                        </td>
                        <td className={`py-3 px-4 font-medium ${getRoleAccentText(pp.product.role)}`}>
                          {VALUE_LADDER_ROLE_LABELS[pp.product.role]}
                        </td>
                        <td className="py-3 px-4 text-slate-600">{brand?.name ?? '—'}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatCurrencyBRL(pp.product.avgTicket)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {formatNumberBR(pp.salesCount)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700">
                          {formatCurrencyBRL(pp.revenue)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                          {pp.linkedFunnelsCount}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
