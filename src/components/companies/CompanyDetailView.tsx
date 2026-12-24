import { ArrowRight, Layers, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  computeFunnelKPIs,
  formatCurrencyBRL,
  sortProductsByValueLadder,
  type CompanyPerformance,
} from '../../shared/funnelMath';
import {
  FUNNEL_CATEGORY_LABELS,
  type BrandRecord,
  type CompanyRecord,
  type Funnel,
  type FunnelOwnerEntityType,
  type ProductRecord,
} from '../../shared/types.ts';
import { ScopedBusinessDataPanel } from '../ScopedBusinessDataPanel.tsx';
import type { ConfirmDeleteTarget, SelectionScope } from './companiesTypes.ts';

interface CompanyDetailViewProps {
  activeCompanyPerf: CompanyPerformance;
  companyFunnels: Funnel[];
  companies: CompanyRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
  companyTab: 'brands' | 'funnels' | 'roster' | 'finance';
  setCompanyTab: (tab: 'brands' | 'funnels' | 'roster' | 'finance') => void;
  confirmDelete: ConfirmDeleteTarget;
  setConfirmDelete: (target: ConfirmDeleteTarget) => void;
  busyAction: boolean;
  newOwnerName: string;
  setNewOwnerName: (value: string) => void;
  onSelect: (scope: SelectionScope) => void;
  onOpenFunnel: (funnelId: string, tab?: 'canvas' | 'leads' | 'dashboard') => void;
  onOpenOrCreateEntityFunnel?: (
    entityType: 'company' | 'brand' | 'product',
    entityId: string,
    entityLabel: string,
    existingFunnelId?: string,
  ) => void;
  onEditCompany: (company: CompanyRecord) => void;
  onNewBrand: (companyId: string) => void;
  onExecuteDelete: () => void;
  onAddOwner: (target: { kind: 'company'; item: CompanyRecord }) => void;
  onRemoveOwner: (target: { kind: 'company'; item: CompanyRecord }, owner: string) => void;
}

export function CompanyDetailView({
  activeCompanyPerf,
  companyFunnels,
  companies,
  brands,
  products,
  companyTab,
  setCompanyTab,
  confirmDelete,
  setConfirmDelete,
  busyAction,
  newOwnerName,
  setNewOwnerName,
  onSelect,
  onOpenFunnel,
  onOpenOrCreateEntityFunnel,
  onEditCompany,
  onNewBrand,
  onExecuteDelete,
  onAddOwner,
  onRemoveOwner,
}: CompanyDetailViewProps) {
  return (
    <>
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <span
            className="w-11 h-11 rounded-xl text-white text-sm font-bold flex items-center justify-center shrink-0"
            style={{ backgroundColor: activeCompanyPerf.company.color || '#2563EB' }}
          >
            {activeCompanyPerf.company.name.slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <button
                type="button"
                onClick={() => onSelect({ kind: 'holding' })}
                className="hover:text-blue-600 cursor-pointer"
              >
                Dono / Holding
              </button>
              <span>/</span>
              <span className="font-semibold text-slate-700">Empresa</span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 tracking-tight truncate">
              {activeCompanyPerf.company.name}
            </h1>
            <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
              <span>{activeCompanyPerf.company.segment || 'Sem segmento'}</span>
              {activeCompanyPerf.company.website && (
                <>
                  <span>·</span>
                  <span className="font-mono">{activeCompanyPerf.company.website}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenOrCreateEntityFunnel && (
            <button
              type="button"
              onClick={() =>
                onOpenOrCreateEntityFunnel(
                  'company',
                  activeCompanyPerf.company.id,
                  activeCompanyPerf.company.name,
                  activeCompanyPerf.company.childFunnelId,
                )
              }
              className="px-3 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5" />
              {activeCompanyPerf.company.childFunnelId ? 'Funil da Empresa' : '+ Funil Macro'}
            </button>
          )}
          <button
            type="button"
            onClick={() => onEditCompany(activeCompanyPerf.company)}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Pencil className="w-3.5 h-3.5" />
            Editar
          </button>
          {confirmDelete?.kind === 'company' && confirmDelete.id === activeCompanyPerf.company.id ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={busyAction}
                onClick={onExecuteDelete}
                className="px-3 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer whitespace-nowrap"
              >
                Confirmar Exclusão
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-2.5 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete({ kind: 'company', id: activeCompanyPerf.company.id })}
              className="px-3 py-2 text-xs font-medium text-rose-600 bg-white border border-slate-200 hover:bg-rose-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Excluir
            </button>
          )}
          <button
            type="button"
            onClick={() => onNewBrand(activeCompanyPerf.company.id)}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Nova Marca
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Marcas', value: `${activeCompanyPerf.brandsCount}` },
          { label: 'Ofertas no Catálogo', value: `${activeCompanyPerf.productsCount}` },
          {
            label: 'Funis Vinculados',
            value: `${activeCompanyPerf.activeFunnelsCount} ativos / ${activeCompanyPerf.funnelsCount}`,
          },
          {
            label: 'Receita & ROAS',
            value: `${formatCurrencyBRL(activeCompanyPerf.totalRevenue)} · ${activeCompanyPerf.roas}x`,
            color: 'text-emerald-600',
          },
        ].map((stat) => (
          <div key={stat.label} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-medium text-slate-500">{stat.label}</div>
            <div className={`text-lg font-mono font-bold tabular-nums mt-1.5 ${stat.color ?? 'text-slate-900'}`}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      {/* Company Internal Tabs */}
      <div className="border-b border-slate-200 flex items-center gap-5">
        {[
          { id: 'brands' as const, label: `Marcas (${activeCompanyPerf.brandsCount})` },
          { id: 'funnels' as const, label: `Funis da Empresa (${companyFunnels.length})` },
          { id: 'finance' as const, label: 'Financeiro & Clientes' },
          {
            id: 'roster' as const,
            label: `Equipe Padrão (${(activeCompanyPerf.company.ownerRoster ?? []).length})`,
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setCompanyTab(t.id)}
            className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              companyTab === t.id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {companyTab === 'brands' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activeCompanyPerf.brandPerformances.length === 0 ? (
            <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <Package className="w-8 h-8 text-slate-300 mx-auto" />
              <div className="text-sm font-semibold text-slate-800">Nenhuma marca nesta empresa</div>
              <p className="text-xs text-slate-500">
                Crie a primeira marca para cadastrar sua escada de produtos, playbooks e funis.
              </p>
              <button
                type="button"
                onClick={() => onNewBrand(activeCompanyPerf.company.id)}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Criar Marca
              </button>
            </div>
          ) : (
            activeCompanyPerf.brandPerformances.map((bp) => {
              const orderedProducts = sortProductsByValueLadder(
                bp.productPerformances.map((pp) => pp.product),
              );
              return (
                <div
                  key={bp.brand.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 hover:border-blue-300 transition-colors flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 truncate">{bp.brand.name}</h3>
                      <p className="text-xs text-slate-500 line-clamp-2 mt-1">
                        {bp.brand.positioning || 'Sem posicionamento cadastrado'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-mono font-bold text-emerald-700 tabular-nums">
                        {formatCurrencyBRL(bp.totalRevenue)}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {bp.funnelsCount} funis · {bp.roas}x
                      </div>
                    </div>
                  </div>

                  <div className="bg-slate-50/90 rounded-lg px-3 py-2.5 text-[11px]">
                    <div className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] mb-1">
                      Escada de Valor ({orderedProducts.length} ofertas)
                    </div>
                    {orderedProducts.length === 0 ? (
                      <span className="text-slate-500">Sem produtos cadastrados</span>
                    ) : (
                      <div className="font-mono text-slate-700 truncate">
                        {orderedProducts
                          .slice(0, 4)
                          .map((p) => `${p.name} (${formatCurrencyBRL(p.avgTicket)})`)
                          .join(' → ')}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500">
                      {(bp.brand.playbooks ?? []).length} playbooks IA · {(bp.brand.ownerRoster ?? []).length} membros
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelect({ kind: 'brand', brandId: bp.brand.id })}
                      className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      Abrir Marca
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {companyTab === 'funnels' && (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {companyFunnels.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Nenhum funil vinculado às marcas desta empresa ainda.
            </div>
          ) : (
            companyFunnels.map((f) => {
              const k = computeFunnelKPIs(f);
              const br = brands.find((b) => b.id === f.brandId);
              return (
                <div
                  key={f.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500">
                      {br?.name ?? 'Marca'} · {FUNNEL_CATEGORY_LABELS[f.category]} · {f.nodes.length} nós
                    </div>
                    <div className="text-sm font-semibold text-slate-900 truncate mt-0.5">{f.name}</div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right font-mono tabular-nums text-xs">
                      <div className="font-semibold text-emerald-700">{formatCurrencyBRL(k.totalRevenue)}</div>
                      <div className="text-slate-500">{k.roas}x ROAS</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenFunnel(f.id, 'canvas')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Abrir Canvas
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {companyTab === 'roster' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Equipe Comercial Padrão da Empresa</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Herdada automaticamente em novos funis quando a marca não define um time próprio de Round-Robin.
            </p>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newOwnerName}
              onChange={(e) => setNewOwnerName(e.target.value)}
              placeholder="Ex: Juliana · Closer B2B"
              className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
            <button
              type="button"
              disabled={busyAction || !newOwnerName.trim()}
              onClick={() => onAddOwner({ kind: 'company', item: activeCompanyPerf.company })}
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Adicionar Membro
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {(activeCompanyPerf.company.ownerRoster ?? []).map((owner) => (
              <div key={owner} className="py-2.5 flex items-center justify-between text-xs">
                <span className="font-medium text-slate-800">{owner}</span>
                <button
                  type="button"
                  onClick={() =>
                    onRemoveOwner({ kind: 'company', item: activeCompanyPerf.company }, owner)
                  }
                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  Remover
                </button>
              </div>
            ))}
            {(activeCompanyPerf.company.ownerRoster ?? []).length === 0 && (
              <div className="py-4 text-xs text-slate-400">Nenhum membro cadastrado na empresa.</div>
            )}
          </div>
        </div>
      )}

      {companyTab === 'finance' && (
        <ScopedBusinessDataPanel
          scope={{ companyId: activeCompanyPerf.company.id }}
          scopeLabel={activeCompanyPerf.company.name}
          companies={companies}
          brands={brands.filter((b) => b.companyId === activeCompanyPerf.company.id)}
          products={products.filter((p) => p.companyId === activeCompanyPerf.company.id)}
          funnels={companyFunnels}
          allowedTabs={['profit', 'orders', 'customers', 'ads', 'snapshots']}
          initialTab="profit"
        />
      )}
    </>
  );
}
