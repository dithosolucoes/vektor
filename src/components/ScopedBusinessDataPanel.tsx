import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  History,
  KeyRound,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  captureSnapshotApi,
  createAdSetApi,
  createCampaignApi,
  createCostApi,
  createCreativeApi,
  createOrderApi,
  deleteCostApi,
  fetchAdHierarchyApi,
  fetchBrandChannelsApi,
  fetchCustomersApi,
  fetchOrdersApi,
  fetchProfitApi,
  fetchSnapshotsApi,
  saveBrandChannelApi,
  syncCustomersApi,
  updateOrderStatusApi,
  type AdHierarchyClient,
  type BrandChannelClient,
  type CustomerProfileClient,
  type DailySnapshotClient,
  type EnterpriseScope,
  type FinanceCostClient,
  type OrderTransactionClient,
  type ProfitSummaryClient,
} from '../lib/enterpriseApi.ts';
import type { BrandRecord, CompanyRecord, Funnel, ProductRecord } from '../shared/types.ts';

export type BusinessDataSubTab = 'customers' | 'orders' | 'profit' | 'ads' | 'snapshots' | 'channels';

interface ScopedBusinessDataPanelProps {
  scope?: EnterpriseScope;
  scopeLabel?: string;
  companies?: CompanyRecord[];
  brands?: BrandRecord[];
  products?: ProductRecord[];
  funnels?: Funnel[];
  allowedTabs?: BusinessDataSubTab[];
  initialTab?: BusinessDataSubTab;
}

function brl(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function ScopedBusinessDataPanel({
  scope,
  scopeLabel,
  companies = [],
  brands = [],
  products = [],
  funnels = [],
  allowedTabs,
  initialTab,
}: ScopedBusinessDataPanelProps) {
  const defaultTabs: BusinessDataSubTab[] = allowedTabs ?? [
    'customers',
    'orders',
    'profit',
    'ads',
    'snapshots',
    ...(scope?.brandId || brands.length > 0 ? (['channels'] as const) : []),
  ];
  const [sub, setSub] = useState<BusinessDataSubTab>(initialTab ?? defaultTabs[0] ?? 'profit');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [customers, setCustomers] = useState<CustomerProfileClient[]>([]);
  const [orders, setOrders] = useState<OrderTransactionClient[]>([]);
  const [profit, setProfit] = useState<ProfitSummaryClient | null>(null);
  const [costs, setCosts] = useState<FinanceCostClient[]>([]);
  const [snapshots, setSnapshots] = useState<DailySnapshotClient[]>([]);
  const [ads, setAds] = useState<AdHierarchyClient>({ campaigns: [], adSets: [], creatives: [] });
  const [channels, setChannels] = useState<BrandChannelClient[]>([]);

  // Order form
  const [ordName, setOrdName] = useState('');
  const [ordEmail, setOrdEmail] = useState('');
  const [ordGross, setOrdGross] = useState('');
  const [ordFee, setOrdFee] = useState('');
  const [ordTax, setOrdTax] = useState('');
  const [ordProductId, setOrdProductId] = useState('');

  // Cost form
  const [costLabel, setCostLabel] = useState('');
  const [costAmount, setCostAmount] = useState('');
  const [costCat, setCostCat] = useState<FinanceCostClient['category']>('fixed');

  // Ads form
  const [campName, setCampName] = useState('');
  const [campSpend, setCampSpend] = useState('');
  const [adSetName, setAdSetName] = useState('');
  const [creativeName, setCreativeName] = useState('');
  const [creativeSpend, setCreativeSpend] = useState('');
  const [creativeRev, setCreativeRev] = useState('');

  // Brand channel form (pre-selected from scope.brandId — no manual ID typing!)
  const [selectedBrandId, setSelectedBrandId] = useState(scope?.brandId ?? brands[0]?.id ?? '');
  const [waPhoneId, setWaPhoneId] = useState('');
  const [waToken, setWaToken] = useState('');
  const [metaAccount, setMetaAccount] = useState('');
  const [metaToken, setMetaToken] = useState('');
  const [n8nUrl, setN8nUrl] = useState('');

  useEffect(() => {
    if (scope?.brandId) {
      setSelectedBrandId(scope.brandId);
    } else if (!selectedBrandId && brands[0]?.id) {
      setSelectedBrandId(brands[0].id);
    }
  }, [scope?.brandId, brands, selectedBrandId]);

  const scopeKey = `${scope?.companyId ?? ''}|${scope?.brandId ?? ''}|${scope?.funnelId ?? ''}`;

  const load = useCallback(
    async (target: BusinessDataSubTab) => {
      setErr(null);
      try {
        if (target === 'customers') {
          const res = await fetchCustomersApi('', scope);
          setCustomers(res.customers);
        } else if (target === 'orders') {
          const res = await fetchOrdersApi(scope);
          setOrders(res.orders);
        } else if (target === 'profit') {
          const res = await fetchProfitApi(undefined, scope);
          setProfit(res.profit);
          setCosts(res.costs);
        } else if (target === 'snapshots') {
          const res = await fetchSnapshotsApi();
          setSnapshots(res.snapshots);
        } else if (target === 'ads') {
          const res = await fetchAdHierarchyApi(scope);
          setAds(res);
        } else if (target === 'channels') {
          const res = await fetchBrandChannelsApi(scope?.brandId);
          setChannels(res.channels);
        }
      } catch (e) {
        setErr(e instanceof Error ? e.message : 'Erro ao carregar dados.');
      }
    },
    [scopeKey],
  );

  useEffect(() => {
    void load(sub);
  }, [sub, load]);

  const runAction = async (fn: () => Promise<string>) => {
    setBusy(true);
    setErr(null);
    setMsg(null);
    try {
      const m = await fn();
      setMsg(m);
      await load(sub);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Falha na operação.');
    } finally {
      setBusy(false);
    }
  };

  const tabMeta: Record<BusinessDataSubTab, { label: string; icon: typeof Users }> = {
    customers: { label: 'Clientes (LTV)', icon: Users },
    orders: { label: 'Pedidos', icon: Receipt },
    profit: { label: 'Lucro Líquido', icon: TrendingUp },
    ads: { label: 'Criativos & Ads', icon: BarChart3 },
    snapshots: { label: 'Histórico Diário', icon: History },
    channels: { label: 'Canais da Marca', icon: KeyRound },
  };

  const scopedProducts = products.filter((p) => {
    if (scope?.brandId && p.brandId !== scope.brandId) return false;
    if (scope?.companyId && p.companyId !== scope.companyId) return false;
    return true;
  });

  const activeBrandChannel = channels.find((c) => c.brandId === selectedBrandId);
  const currentContextBrand = brands.find((b) => b.id === selectedBrandId);
  const effectiveCompanyId =
    scope?.companyId ??
    currentContextBrand?.companyId ??
    (scope?.funnelId ? funnels.find((f) => f.id === scope.funnelId)?.companyId : undefined);
  const effectiveBrandId =
    scope?.brandId ??
    (scope?.funnelId ? funnels.find((f) => f.id === scope.funnelId)?.brandId : undefined);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-1.5">
          {defaultTabs.map((id) => {
            const meta = tabMeta[id];
            const Icon = meta.icon;
            const active = sub === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSub(id);
                  setMsg(null);
                  setErr(null);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#000000] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{meta.label}</span>
              </button>
            );
          })}
        </div>
        {scopeLabel && (
          <span className="text-[11px] text-slate-500 font-medium">
            Escopo: <span className="text-slate-900">{scopeLabel}</span>
          </span>
        )}
      </div>

      {msg && (
        <div className="text-xs px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800">
          {msg}
        </div>
      )}
      {err && (
        <div className="text-xs px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700">
          {err}
        </div>
      )}

      {sub === 'customers' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-600">
              Ficha única por cliente {scopeLabel ? `em ${scopeLabel}` : 'cruzando todos os funis'}, com compras e LTV real.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(async () => {
                  const res = await syncCustomersApi();
                  return `${res.customersCount} clientes consolidados (${res.syncedLeads} leads analisados).`;
                })
              }
              className="px-3 py-1.5 text-xs font-semibold bg-[#000000] text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              <span>Sincronizar Funis</span>
            </button>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2">Cliente</th>
                  <th className="px-3 py-2">Funis</th>
                  <th className="px-3 py-2">Pedidos</th>
                  <th className="px-3 py-2 text-right">LTV Bruto</th>
                  <th className="px-3 py-2 text-right">LTV Líquido</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-slate-400">
                      Nenhum cliente encontrado neste escopo ainda. Clique em &ldquo;Sincronizar Funis&rdquo; ou registre um pedido.
                    </td>
                  </tr>
                ) : (
                  customers.map((c) => (
                    <tr key={c.id}>
                      <td className="px-3 py-2">
                        <div className="font-semibold text-slate-900">{c.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {c.email || c.phone || 'sem contato'}
                        </div>
                      </td>
                      <td className="px-3 py-2 font-mono">{c.funnelIds.length}</td>
                      <td className="px-3 py-2 font-mono">{c.ordersCount}</td>
                      <td className="px-3 py-2 text-right font-mono">{brl(c.ltvGross)}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-700">
                        {brl(c.ltvNet)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sub === 'orders' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <input
              placeholder="Cliente"
              value={ordName}
              onChange={(e) => setOrdName(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg col-span-2 sm:col-span-1"
            />
            <input
              placeholder="E-mail"
              value={ordEmail}
              onChange={(e) => setOrdEmail(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg col-span-2 sm:col-span-1"
            />
            <input
              placeholder="Bruto R$"
              type="number"
              value={ordGross}
              onChange={(e) => setOrdGross(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
            />
            <input
              placeholder="Taxa R$"
              type="number"
              value={ordFee}
              onChange={(e) => setOrdFee(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
            />
            {scopedProducts.length > 0 ? (
              <select
                value={ordProductId}
                onChange={(e) => setOrdProductId(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
              >
                <option value="">Produto (opcional)</option>
                {scopedProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            ) : (
              <input
                placeholder="Imposto R$"
                type="number"
                value={ordTax}
                onChange={(e) => setOrdTax(e.target.value)}
                className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
              />
            )}
            <button
              type="button"
              disabled={busy || !Number(ordGross)}
              onClick={() =>
                runAction(async () => {
                  await createOrderApi({
                    provider: 'manual',
                    status: 'paid',
                    companyId: effectiveCompanyId,
                    brandId: effectiveBrandId,
                    productId: ordProductId || undefined,
                    funnelId: scope?.funnelId,
                    customerName: ordName || 'Cliente',
                    customerEmail: ordEmail || undefined,
                    grossAmount: Number(ordGross) || 0,
                    gatewayFee: Number(ordFee) || 0,
                    taxAmount: Number(ordTax) || 0,
                  });
                  setOrdName('');
                  setOrdEmail('');
                  setOrdGross('');
                  setOrdFee('');
                  setOrdTax('');
                  setOrdProductId('');
                  return 'Pedido registrado neste escopo e LTV recalculado.';
                })
              }
              className="px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg flex items-center justify-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Lançar</span>
            </button>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2">Origem</th>
                  <th className="px-3 py-2">Cliente</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Bruto</th>
                  <th className="px-3 py-2 text-right">Líquido</th>
                  <th className="px-3 py-2 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                      Nenhum pedido registrado neste escopo ainda. Vendas via Hotmart, Kiwify e Stripe entram automaticamente.
                    </td>
                  </tr>
                ) : (
                  orders.map((o) => (
                    <tr key={o.id}>
                      <td className="px-3 py-2 font-mono uppercase text-[10px]">{o.provider}</td>
                      <td className="px-3 py-2">{o.customerName || o.customerEmail || '—'}</td>
                      <td className="px-3 py-2 font-mono">{o.status}</td>
                      <td className="px-3 py-2 text-right font-mono">{brl(o.grossAmount)}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-700">
                        {brl(o.netAmount)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        {o.status === 'paid' && (
                          <button
                            type="button"
                            onClick={() =>
                              runAction(async () => {
                                await updateOrderStatusApi(o.id, 'refunded');
                                return 'Pedido marcado como estornado e LTV atualizado.';
                              })
                            }
                            className="text-[11px] text-rose-600 hover:underline cursor-pointer"
                          >
                            Estornar
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sub === 'profit' && profit && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60">
              <div className="text-[11px] text-slate-500">Receita Bruta</div>
              <div className="text-base font-mono font-bold text-slate-900 mt-0.5">{brl(profit.grossRevenue)}</div>
              <div className="text-[10px] text-slate-400">
                {profit.revenueSource === 'orders_ledger' ? 'Pedidos reais' : 'Reportado nos funis'}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60">
              <div className="text-[11px] text-slate-500">Anúncios + Custos</div>
              <div className="text-base font-mono font-bold text-rose-700 mt-0.5">
                {brl(profit.adSpend + profit.operationalCosts + profit.gatewayFees + profit.taxes + profit.commissions)}
              </div>
              <div className="text-[10px] text-slate-400">
                Ads {brl(profit.adSpend)} · Fixos {brl(profit.operationalCosts)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60">
              <div className="text-[11px] text-slate-500">Lucro Líquido Real</div>
              <div
                className={`text-base font-mono font-bold mt-0.5 ${
                  profit.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {brl(profit.netProfit)}
              </div>
            </div>
            <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60">
              <div className="text-[11px] text-slate-500">Margem Real</div>
              <div className="text-base font-mono font-bold text-slate-900 mt-0.5">{profit.marginPct}%</div>
              <div className="text-[10px] text-slate-400">Mês {profit.competenceMonth}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <select
              value={costCat}
              onChange={(e) => setCostCat(e.target.value as FinanceCostClient['category'])}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              <option value="fixed">Custo Fixo</option>
              <option value="tax">Imposto</option>
              <option value="commission">Comissão</option>
              <option value="gateway">Taxa Gateway</option>
              <option value="software">Software/Ferramenta</option>
              <option value="payroll">Equipe/Salário</option>
              <option value="other">Outro</option>
            </select>
            <input
              placeholder="Descrição (ex.: Servidor, Imposto DAS)"
              value={costLabel}
              onChange={(e) => setCostLabel(e.target.value)}
              className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            />
            <input
              placeholder="Valor R$"
              type="number"
              value={costAmount}
              onChange={(e) => setCostAmount(e.target.value)}
              className="w-28 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
            />
            <button
              type="button"
              disabled={busy || !costLabel.trim() || !Number(costAmount)}
              onClick={() =>
                runAction(async () => {
                  await createCostApi({
                    companyId: effectiveCompanyId,
                    brandId: effectiveBrandId,
                    funnelId: scope?.funnelId,
                    category: costCat,
                    label: costLabel,
                    amount: Number(costAmount) || 0,
                    competenceMonth: profit.competenceMonth,
                  });
                  setCostLabel('');
                  setCostAmount('');
                  return 'Custo adicionado ao lucro líquido deste escopo.';
                })
              }
              className="px-3 py-1.5 text-xs font-semibold bg-[#000000] text-white rounded-lg cursor-pointer"
            >
              Adicionar Custo
            </button>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {costs.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                Nenhum custo operacional lançado neste escopo no mês {profit.competenceMonth}.
              </div>
            ) : (
              costs.map((c) => (
                <div key={c.id} className="px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-slate-900">{c.label}</span>
                    <span className="ml-2 text-[10px] font-mono text-slate-500">{c.category}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono font-semibold text-slate-800">{brl(c.amount)}</span>
                    <button
                      type="button"
                      onClick={() =>
                        runAction(async () => {
                          await deleteCostApi(c.id);
                          return 'Custo removido.';
                        })
                      }
                      className="text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {sub === 'snapshots' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-600">Retratos diários consolidados para comparar a evolução.</p>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(async () => {
                  const res = await captureSnapshotApi();
                  return `Retrato salvo para ${res.snapshot.dateKey}.`;
                })
              }
              className="px-3 py-1.5 text-xs font-semibold bg-[#000000] text-white rounded-lg cursor-pointer"
            >
              Capturar Hoje
            </button>
          </div>
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2">Data</th>
                  <th className="px-3 py-2 text-right">Cliques</th>
                  <th className="px-3 py-2 text-right">Leads</th>
                  <th className="px-3 py-2 text-right">Pedidos</th>
                  <th className="px-3 py-2 text-right">Receita</th>
                  <th className="px-3 py-2 text-right">Lucro</th>
                  <th className="px-3 py-2 text-right">ROAS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {snapshots.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-6 text-center text-slate-400">
                      Nenhum retrato diário salvo ainda.
                    </td>
                  </tr>
                ) : (
                  snapshots.map((s) => (
                    <tr key={s.id}>
                      <td className="px-3 py-2 font-mono">{s.dateKey}</td>
                      <td className="px-3 py-2 text-right font-mono">{s.clicks}</td>
                      <td className="px-3 py-2 text-right font-mono">{s.leads}</td>
                      <td className="px-3 py-2 text-right font-mono">{s.orders}</td>
                      <td className="px-3 py-2 text-right font-mono">{brl(s.grossRevenue)}</td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-700">{brl(s.netProfit)}</td>
                      <td className="px-3 py-2 text-right font-mono">{s.roas}x</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {sub === 'ads' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <input
              placeholder="Nova campanha (Meta/Google)"
              value={campName}
              onChange={(e) => setCampName(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            />
            <input
              placeholder="Gasto R$"
              type="number"
              value={campSpend}
              onChange={(e) => setCampSpend(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
            />
            <button
              type="button"
              disabled={busy || !campName.trim()}
              onClick={() =>
                runAction(async () => {
                  const cmp = await createCampaignApi({
                    companyId: effectiveCompanyId,
                    brandId: effectiveBrandId,
                    funnelId: scope?.funnelId,
                    platform: 'meta',
                    name: campName,
                    spend: Number(campSpend) || 0,
                  });
                  if (adSetName.trim()) {
                    const as = await createAdSetApi({
                      campaignId: cmp.campaign.id,
                      name: adSetName,
                    });
                    if (creativeName.trim()) {
                      await createCreativeApi({
                        adSetId: as.adSet.id,
                        name: creativeName,
                        format: 'video',
                        spend: Number(creativeSpend) || 0,
                        revenue: Number(creativeRev) || 0,
                      });
                    }
                  }
                  setCampName('');
                  setCampSpend('');
                  setAdSetName('');
                  setCreativeName('');
                  setCreativeSpend('');
                  setCreativeRev('');
                  return 'Campanha / criativo salvo neste escopo.';
                })
              }
              className="px-3 py-1.5 text-xs font-semibold bg-[#000000] text-white rounded-lg cursor-pointer"
            >
              Salvar Campanha / Criativo
            </button>
            <input
              placeholder="Conjunto (opcional)"
              value={adSetName}
              onChange={(e) => setAdSetName(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            />
            <input
              placeholder="Criativo (opcional)"
              value={creativeName}
              onChange={(e) => setCreativeName(e.target.value)}
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            />
            <div className="flex gap-1.5">
              <input
                placeholder="Gasto criat."
                type="number"
                value={creativeSpend}
                onChange={(e) => setCreativeSpend(e.target.value)}
                className="w-1/2 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
              />
              <input
                placeholder="Receita"
                type="number"
                value={creativeRev}
                onChange={(e) => setCreativeRev(e.target.value)}
                className="w-1/2 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
              />
            </div>
          </div>
          <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
            {ads.campaigns.length === 0 ? (
              <div className="p-4 text-center text-slate-400">
                Nenhuma campanha cadastrada neste escopo ainda.
              </div>
            ) : (
              ads.campaigns.map((c) => (
                <div key={c.id} className="p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">
                      {c.name} <span className="text-[10px] font-mono text-slate-500">({c.platform})</span>
                    </span>
                    <span className="font-mono text-slate-700">Gasto: {brl(c.spend)}</span>
                  </div>
                  {ads.creatives
                    .filter((cr) => ads.adSets.some((as) => as.id === cr.adSetId && as.campaignId === c.id))
                    .map((cr) => (
                      <div key={cr.id} className="pl-3 text-[11px] flex items-center justify-between text-slate-600">
                        <span>Criativo: {cr.name}</span>
                        <span className="font-mono">
                          ROAS {cr.roas}x · Receita {brl(cr.revenue)}
                        </span>
                      </div>
                    ))}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {sub === 'channels' && (
        <div className="space-y-3">
          <p className="text-xs text-slate-600">
            Configure os canais da marca (tokens gravados criptografados no servidor e ocultos na leitura).
          </p>
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            {!scope?.brandId && (
              <select
                value={selectedBrandId}
                onChange={(e) => setSelectedBrandId(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                {brands.length === 0 && <option value="">Nenhuma marca cadastrada</option>}
                {brands.map((b) => {
                  const comp = companies.find((c) => c.id === b.companyId)?.name;
                  return (
                    <option key={b.id} value={b.id}>
                      {b.name}
                      {comp ? ` (${comp})` : ''}
                    </option>
                  );
                })}
              </select>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                placeholder={activeBrandChannel?.whatsappPhoneId ? `WhatsApp Phone ID (atual: ${activeBrandChannel.whatsappPhoneId})` : 'WhatsApp Phone ID'}
                value={waPhoneId}
                onChange={(e) => setWaPhoneId(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <input
                placeholder={activeBrandChannel?.whatsappTokenConfigured ? 'Token WhatsApp (já configurado — preencha para trocar)' : 'Token WhatsApp'}
                type="password"
                value={waToken}
                onChange={(e) => setWaToken(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <input
                placeholder={activeBrandChannel?.metaAdAccountId ? `Meta Ad Account (atual: ${activeBrandChannel.metaAdAccountId})` : 'Meta Ad Account ID'}
                value={metaAccount}
                onChange={(e) => setMetaAccount(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <input
                placeholder={activeBrandChannel?.metaTokenConfigured ? 'Token Meta (já configurado — preencha para trocar)' : 'Token Meta Ads'}
                type="password"
                value={metaToken}
                onChange={(e) => setMetaToken(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <input
                placeholder={activeBrandChannel?.n8nWebhookUrl ? `Webhook n8n (atual: ${activeBrandChannel.n8nWebhookUrl})` : 'URL Webhook n8n / Make'}
                value={n8nUrl}
                onChange={(e) => setN8nUrl(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg sm:col-span-2"
              />
            </div>

            <button
              type="button"
              disabled={busy || !selectedBrandId}
              onClick={() =>
                runAction(async () => {
                  await saveBrandChannelApi({
                    brandId: selectedBrandId,
                    whatsappPhoneId: waPhoneId || undefined,
                    whatsappToken: waToken || undefined,
                    metaAdAccountId: metaAccount || undefined,
                    metaToken: metaToken || undefined,
                    n8nWebhookUrl: n8nUrl || undefined,
                  });
                  setWaToken('');
                  setMetaToken('');
                  return 'Canais da marca salvos com criptografia.';
                })
              }
              className="px-4 py-2 text-xs font-semibold bg-[#000000] text-white rounded-lg cursor-pointer"
            >
              Salvar Canais da Marca
            </button>

            {channels.length > 0 && (
              <div className="pt-2 border-t border-slate-200 space-y-1.5">
                {channels.map((ch) => {
                  const brandName = brands.find((b) => b.id === ch.brandId)?.name ?? ch.brandId;
                  return (
                    <div key={ch.brandId} className="text-[11px] text-slate-600 flex flex-wrap justify-between gap-2">
                      <span className="font-medium text-slate-800">{brandName}</span>
                      <span className="font-mono text-[10.5px]">
                        WA: {ch.whatsappTokenConfigured ? 'OK' : '—'} · Meta: {ch.metaTokenConfigured ? 'OK' : '—'} · n8n:{' '}
                        {ch.n8nWebhookUrl ? 'OK' : '—'}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
