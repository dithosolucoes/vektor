import { useEffect, useState } from 'react';
import {
  BarChart3,
  History,
  KeyRound,
  Loader2,
  Plus,
  Receipt,
  RefreshCw,
  ShieldCheck,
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
  fetchAuditLogsApi,
  fetchBrandChannelsApi,
  fetchCustomersApi,
  fetchOrdersApi,
  fetchProfitApi,
  fetchSnapshotsApi,
  saveBrandChannelApi,
  syncCustomersApi,
  updateOrderStatusApi,
  type AdHierarchyClient,
  type AuditLogClient,
  type BrandChannelClient,
  type CustomerProfileClient,
  type DailySnapshotClient,
  type FinanceCostClient,
  type OrderTransactionClient,
  type ProfitSummaryClient,
} from '../lib/enterpriseApi.ts';

type SubTab = 'customers' | 'orders' | 'profit' | 'snapshots' | 'ads' | 'audit';

function brl(v: number): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function EnterpriseDataTab() {
  const [sub, setSub] = useState<SubTab>('customers');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [customers, setCustomers] = useState<CustomerProfileClient[]>([]);
  const [orders, setOrders] = useState<OrderTransactionClient[]>([]);
  const [profit, setProfit] = useState<ProfitSummaryClient | null>(null);
  const [costs, setCosts] = useState<FinanceCostClient[]>([]);
  const [snapshots, setSnapshots] = useState<DailySnapshotClient[]>([]);
  const [ads, setAds] = useState<AdHierarchyClient>({ campaigns: [], adSets: [], creatives: [] });
  const [auditLogs, setAuditLogs] = useState<AuditLogClient[]>([]);
  const [channels, setChannels] = useState<BrandChannelClient[]>([]);

  // Forms
  const [ordName, setOrdName] = useState('');
  const [ordEmail, setOrdEmail] = useState('');
  const [ordGross, setOrdGross] = useState('');
  const [ordFee, setOrdFee] = useState('');
  const [ordTax, setOrdTax] = useState('');
  const [ordComm, setOrdComm] = useState('');

  const [costLabel, setCostLabel] = useState('');
  const [costAmount, setCostAmount] = useState('');
  const [costCat, setCostCat] = useState<FinanceCostClient['category']>('fixed');

  const [campName, setCampName] = useState('');
  const [campSpend, setCampSpend] = useState('');
  const [adSetName, setAdSetName] = useState('');
  const [creativeName, setCreativeName] = useState('');
  const [creativeSpend, setCreativeSpend] = useState('');
  const [creativeRev, setCreativeRev] = useState('');

  const [brandId, setBrandId] = useState('');
  const [waPhoneId, setWaPhoneId] = useState('');
  const [waToken, setWaToken] = useState('');
  const [metaAccount, setMetaAccount] = useState('');
  const [n8nUrl, setN8nUrl] = useState('');

  const load = async (target: SubTab) => {
    setErr(null);
    try {
      if (target === 'customers') {
        const res = await fetchCustomersApi();
        setCustomers(res.customers);
      } else if (target === 'orders') {
        const res = await fetchOrdersApi();
        setOrders(res.orders);
      } else if (target === 'profit') {
        const res = await fetchProfitApi();
        setProfit(res.profit);
        setCosts(res.costs);
      } else if (target === 'snapshots') {
        const res = await fetchSnapshotsApi();
        setSnapshots(res.snapshots);
      } else if (target === 'ads') {
        const res = await fetchAdHierarchyApi();
        setAds(res);
      } else {
        const [a, ch] = await Promise.all([fetchAuditLogsApi(), fetchBrandChannelsApi()]);
        setAuditLogs(a.logs);
        setChannels(ch.channels);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Erro ao carregar dados.');
    }
  };

  useEffect(() => {
    void load(sub);
  }, [sub]);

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

  const tabs: Array<{ id: SubTab; label: string; icon: typeof Users }> = [
    { id: 'customers', label: 'Clientes (LTV)', icon: Users },
    { id: 'orders', label: 'Pedidos', icon: Receipt },
    { id: 'profit', label: 'Lucro Líquido', icon: TrendingUp },
    { id: 'snapshots', label: 'Histórico Diário', icon: History },
    { id: 'ads', label: 'Criativos & Ads', icon: BarChart3 },
    { id: 'audit', label: 'Auditoria & Canais', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-slate-200">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = sub === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSub(t.id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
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
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-600">
              Ficha única por cliente cruzando todos os funis, pedidos pagos e LTV real.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(async () => {
                  const res = await syncCustomersApi();
                  return `${res.customersCount} clientes únicos consolidados (${res.syncedLeads} leads analisados).`;
                })
              }
              className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg flex items-center gap-1.5 cursor-pointer"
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
                      Nenhum cliente consolidado ainda. Clique em &ldquo;Sincronizar Funis&rdquo;.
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
              className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg col-span-2 sm:col-span-1"
            />
            <input
              placeholder="E-mail"
              value={ordEmail}
              onChange={(e) => setOrdEmail(e.target.value)}
              className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg col-span-2 sm:col-span-1"
            />
            <input
              placeholder="Bruto R$"
              type="number"
              value={ordGross}
              onChange={(e) => setOrdGross(e.target.value)}
              className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
            />
            <input
              placeholder="Taxa R$"
              type="number"
              value={ordFee}
              onChange={(e) => setOrdFee(e.target.value)}
              className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
            />
            <input
              placeholder="Imposto R$"
              type="number"
              value={ordTax}
              onChange={(e) => setOrdTax(e.target.value)}
              className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
            />
            <button
              type="button"
              disabled={busy || !Number(ordGross)}
              onClick={() =>
                runAction(async () => {
                  await createOrderApi({
                    provider: 'manual',
                    status: 'paid',
                    customerName: ordName || 'Cliente',
                    customerEmail: ordEmail || undefined,
                    grossAmount: Number(ordGross) || 0,
                    gatewayFee: Number(ordFee) || 0,
                    taxAmount: Number(ordTax) || 0,
                    commissionAmount: Number(ordComm) || 0,
                  });
                  setOrdName('');
                  setOrdEmail('');
                  setOrdGross('');
                  setOrdFee('');
                  setOrdTax('');
                  setOrdComm('');
                  return 'Pedido real registrado e LTV recalculado.';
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
                      Nenhum pedido registrado ainda. Vendas reais via Hotmart, Kiwify e Stripe entram aqui automaticamente.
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
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl border border-slate-200 bg-white">
              <div className="text-[10.5px] text-slate-500">Receita Bruta</div>
              <div className="text-base font-mono font-bold text-slate-900">{brl(profit.grossRevenue)}</div>
              <div className="text-[10px] text-slate-400">
                {profit.revenueSource === 'orders_ledger' ? 'Pedidos reais' : 'Somado nos funis'}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 bg-white">
              <div className="text-[10.5px] text-slate-500">Anúncios + Custos</div>
              <div className="text-base font-mono font-bold text-rose-700">
                {brl(profit.adSpend + profit.operationalCosts + profit.gatewayFees + profit.taxes + profit.commissions)}
              </div>
              <div className="text-[10px] text-slate-400">Ads {brl(profit.adSpend)} · Fixos {brl(profit.operationalCosts)}</div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 bg-white">
              <div className="text-[10.5px] text-slate-500">Lucro Líquido Real</div>
              <div
                className={`text-base font-mono font-bold ${
                  profit.netProfit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {brl(profit.netProfit)}
              </div>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 bg-white">
              <div className="text-[10.5px] text-slate-500">Margem Real</div>
              <div className="text-base font-mono font-bold text-slate-900">{profit.marginPct}%</div>
              <div className="text-[10px] text-slate-400">Mês {profit.competenceMonth}</div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 p-3 bg-slate-50 border border-slate-200 rounded-xl">
            <select
              value={costCat}
              onChange={(e) => setCostCat(e.target.value as FinanceCostClient['category'])}
              className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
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
              className="flex-1 min-w-[160px] px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            />
            <input
              placeholder="Valor R$"
              type="number"
              value={costAmount}
              onChange={(e) => setCostAmount(e.target.value)}
              className="w-28 px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
            />
            <button
              type="button"
              disabled={busy || !costLabel.trim() || !Number(costAmount)}
              onClick={() =>
                runAction(async () => {
                  await createCostApi({
                    category: costCat,
                    label: costLabel,
                    amount: Number(costAmount) || 0,
                    competenceMonth: profit.competenceMonth,
                  });
                  setCostLabel('');
                  setCostAmount('');
                  return 'Custo adicionado ao lucro líquido.';
                })
              }
              className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer"
            >
              Adicionar Custo
            </button>
          </div>

          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {costs.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">Nenhum custo operacional lançado neste mês.</div>
            ) : (
              costs.map((c) => (
                <div key={c.id} className="px-3 py-2 flex items-center justify-between text-xs">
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
            <p className="text-xs text-slate-600">Retratos reais por data para comparar evolução dia a dia.</p>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(async () => {
                  const res = await captureSnapshotApi();
                  return `Retrato salvo para ${res.snapshot.dateKey}.`;
                })
              }
              className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer"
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
              className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            />
            <input
              placeholder="Gasto R$"
              type="number"
              value={campSpend}
              onChange={(e) => setCampSpend(e.target.value)}
              className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
            />
            <button
              type="button"
              disabled={busy || !campName.trim()}
              onClick={() =>
                runAction(async () => {
                  const cmp = await createCampaignApi({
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
                  return 'Hierarquia de anúncios salva.';
                })
              }
              className="px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer"
            >
              Salvar Campanha / Criativo
            </button>
            <input
              placeholder="Conjunto (opcional)"
              value={adSetName}
              onChange={(e) => setAdSetName(e.target.value)}
              className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            />
            <input
              placeholder="Criativo (opcional)"
              value={creativeName}
              onChange={(e) => setCreativeName(e.target.value)}
              className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            />
            <div className="flex gap-1.5">
              <input
                placeholder="Gasto criat."
                type="number"
                value={creativeSpend}
                onChange={(e) => setCreativeSpend(e.target.value)}
                className="w-1/2 px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
              />
              <input
                placeholder="Receita"
                type="number"
                value={creativeRev}
                onChange={(e) => setCreativeRev(e.target.value)}
                className="w-1/2 px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
              />
            </div>
          </div>
          <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
            {ads.campaigns.length === 0 ? (
              <div className="p-4 text-center text-slate-400">
                Nenhuma campanha cadastrada ainda. Cadastre acima para acompanhar ROAS e CPA por criativo.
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

      {sub === 'audit' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Histórico de Auditoria</span>
            </div>
            <div className="border border-slate-200 rounded-xl max-h-64 overflow-y-auto divide-y divide-slate-100 text-xs">
              {auditLogs.length === 0 ? (
                <div className="p-4 text-center text-slate-400">Nenhuma ação registrada ainda.</div>
              ) : (
                auditLogs.map((l) => (
                  <div key={l.id} className="px-3 py-2">
                    <div className="font-medium text-slate-900">{l.summary}</div>
                    <div className="text-[10px] font-mono text-slate-500">
                      {l.actorName} ({l.actorRole}) · {new Date(l.createdAt).toLocaleString('pt-BR')}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5" />
              <span>Canais por Marca (segredos criptografados)</span>
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <input
                placeholder="ID da marca (ex.: brand-1)"
                value={brandId}
                onChange={(e) => setBrandId(e.target.value)}
                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg font-mono"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="WhatsApp Phone ID"
                  value={waPhoneId}
                  onChange={(e) => setWaPhoneId(e.target.value)}
                  className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
                <input
                  placeholder="Token WhatsApp (cript.)"
                  type="password"
                  value={waToken}
                  onChange={(e) => setWaToken(e.target.value)}
                  className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
                <input
                  placeholder="Meta Ad Account ID"
                  value={metaAccount}
                  onChange={(e) => setMetaAccount(e.target.value)}
                  className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
                <input
                  placeholder="URL n8n / Make"
                  value={n8nUrl}
                  onChange={(e) => setN8nUrl(e.target.value)}
                  className="px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <button
                type="button"
                disabled={busy || !brandId.trim()}
                onClick={() =>
                  runAction(async () => {
                    await saveBrandChannelApi({
                      brandId,
                      whatsappPhoneId: waPhoneId || undefined,
                      whatsappToken: waToken || undefined,
                      metaAdAccountId: metaAccount || undefined,
                      n8nWebhookUrl: n8nUrl || undefined,
                    });
                    setWaToken('');
                    return 'Canais da marca salvos com criptografia (valores ocultos na leitura).';
                  })
                }
                className="w-full px-3 py-1.5 text-xs font-semibold bg-slate-900 text-white rounded-lg cursor-pointer"
              >
                Salvar Configuração da Marca
              </button>
              {channels.length > 0 && (
                <div className="pt-1 space-y-1">
                  {channels.map((ch) => (
                    <div key={ch.brandId} className="text-[10.5px] font-mono text-slate-600 flex justify-between">
                      <span>{ch.brandId}</span>
                      <span>
                        WA: {ch.whatsappTokenConfigured ? 'OK' : '—'} · Meta: {ch.metaTokenConfigured ? 'OK' : '—'} · n8n:{' '}
                        {ch.n8nWebhookUrl ? 'OK' : '—'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
