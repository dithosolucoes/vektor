import { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Code2,
  Copy,
  Key,
  Play,
  Plug,
  Plus,
  RefreshCw,
  Terminal,
  Trash2,
  Webhook,
} from 'lucide-react';
import {
  callMcpToolApi,
  createApiKeyApi,
  fetchApiKeys,
  fetchConnectorsHealthApi,
  revokeApiKeyApi,
  syncPaidConnectorsApi,
  triggerWebhookApi,
  type ConnectorStatusResponseItem,
} from '../lib/api';
import type { ApiKeyRecord, Funnel } from '../shared/types';

interface IntegrationsPageProps {
  funnels: Funnel[];
  onRefreshFunnels: () => Promise<void>;
}

export function IntegrationsPage({ funnels, onRefreshFunnels }: IntegrationsPageProps) {
  const [apiKeys, setApiKeys] = useState<ApiKeyRecord[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [createdRawKey, setCreatedRawKey] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Interactive MCP / API Tester
  const [selectedTool, setSelectedTool] = useState('list_funnels');
  const [toolArgsText, setToolArgsText] = useState('{}');
  const [toolOutput, setToolOutput] = useState<string>('');
  const [runningTool, setRunningTool] = useState(false);

  // Native Webhooks Tester
  const [webhookProvider, setWebhookProvider] = useState<'hotmart' | 'kiwify' | 'whatsapp' | 'meta_leads'>('whatsapp');
  const [webhookFunnelId, setWebhookFunnelId] = useState<string>(funnels[0]?.id ?? 'fnl-vsl-perpetuo');
  const [webhookPayloadText, setWebhookPayloadText] = useState<string>(
    JSON.stringify(
      {
        pushName: 'Fernanda Dias',
        from: '+5511998442211',
        message: 'Quero pagar via Pix, consegue me mandar o link?',
        dealValue: 297,
      },
      null,
      2,
    ),
  );
  const [webhookOutput, setWebhookOutput] = useState<string>('');
  const [runningWebhook, setRunningWebhook] = useState(false);

  // Pixel & Paid Traffic Connectors state
  const [pixelFunnelId, setPixelFunnelId] = useState<string>(funnels[0]?.id ?? 'fnl-vsl-perpetuo');
  const [pixelTestResult, setPixelTestResult] = useState<string>('');
  const [testingPixel, setTestingPixel] = useState(false);
  const [connectors, setConnectors] = useState<ConnectorStatusResponseItem[]>([]);
  const [syncingConnectors, setSyncingConnectors] = useState(false);
  const [syncResultMsg, setSyncResultMsg] = useState<string>('');

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://seu-dominio.app';
  const mcpUrl = `${origin}/api/mcp`;

  useEffect(() => {
    fetchApiKeys()
      .then((res) => setApiKeys(res.apiKeys))
      .catch(console.error);
    fetchConnectorsHealthApi()
      .then((res) => setConnectors(res.connectors))
      .catch(console.error);
  }, []);

  const copyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createApiKeyApi(newKeyName.trim() || 'Integração Externa');
    setCreatedRawKey(res.rawKey);
    setApiKeys((prev) => [res.record, ...prev]);
    setNewKeyName('');
  };

  const handleRevokeKey = async (id: string) => {
    await revokeApiKeyApi(id);
    setApiKeys((prev) => prev.filter((k) => k.id !== id));
  };

  const handleSelectPresetTool = (tool: string) => {
    setSelectedTool(tool);
    const firstFunnelId = funnels[0]?.id ?? 'fnl-vsl-perpetuo';
    const firstNodeId = funnels[0]?.nodes[0]?.id ?? 'n1';

    if (tool === 'list_funnels') setToolArgsText('{}');
    if (tool === 'get_funnel') setToolArgsText(JSON.stringify({ funnelId: firstFunnelId }, null, 2));
    if (tool === 'ingest_funnel_event') {
      setToolArgsText(
        JSON.stringify(
          { funnelId: firstFunnelId, nodeId: firstNodeId, eventType: 'page_view', quantity: 250, source: 'mcp_test' },
          null,
          2,
        ),
      );
    }
    if (tool === 'list_hot_leads') {
      setToolArgsText(JSON.stringify({ funnelId: firstFunnelId }, null, 2));
    }
    if (tool === 'upsert_lead') {
      setToolArgsText(
        JSON.stringify(
          {
            funnelId: firstFunnelId,
            name: 'Lucas Ribeiro (MCP)',
            phone: '+55 11 98888-1122',
            classification: 'vip',
            owner: 'Ana · Recuperação',
            lastMessage: 'Quero fechar o plano anual hoje',
            nextStep: 'Enviar contrato e link Pix',
            dealValue: 1997,
          },
          null,
          2,
        ),
      );
    }
    if (tool === 'create_funnel_from_json') {
      setToolArgsText(
        JSON.stringify(
          {
            name: 'Funil Criado via MCP (Claude/Muse)',
            category: 'disparo',
            mode: 'simulate',
            nodes: [
              { id: 'w1', type: 'whatsapp_blast', label: 'Disparo WhatsApp Lista', visitors: 8500, cost: 950 },
              { id: 'p1', type: 'vsl', label: 'Página Oferta VIP' },
              { id: 'c1', type: 'checkout', label: 'Checkout Direto' },
              { id: 'v1', type: 'purchase', label: 'Venda Aprovada', avgTicket: 197 },
            ],
            edges: [
              { source: 'w1', target: 'p1', conversionRate: 34 },
              { source: 'p1', target: 'c1', conversionRate: 24 },
              { source: 'c1', target: 'v1', conversionRate: 42 },
            ],
          },
          null,
          2,
        ),
      );
    }
  };

  const handleSelectWebhookPreset = (provider: 'hotmart' | 'kiwify' | 'whatsapp' | 'meta_leads') => {
    setWebhookProvider(provider);
    if (provider === 'whatsapp') {
      setWebhookPayloadText(
        JSON.stringify(
          {
            pushName: 'Fernanda Dias',
            from: '+5511998442211',
            message: 'Quero pagar via Pix, consegue me mandar o link?',
            dealValue: 297,
          },
          null,
          2,
        ),
      );
    } else if (provider === 'hotmart') {
      setWebhookPayloadText(
        JSON.stringify(
          {
            event: 'PURCHASE_OUT_OF_SHOPPING_CART',
            data: {
              buyer: { name: 'Rodrigo Alves', email: 'rodrigo@empresa.com', checkout_phone: '+5521987771234' },
              purchase: { price: { value: 297 } },
            },
          },
          null,
          2,
        ),
      );
    } else if (provider === 'kiwify') {
      setWebhookPayloadText(
        JSON.stringify(
          {
            order_status: 'paid',
            Customer: { full_name: 'Camila Torres', email: 'camila@loja.br', mobile: '+5511977665544' },
            Commissions: { charge_amount: 19700 },
          },
          null,
          2,
        ),
      );
    } else {
      setWebhookPayloadText(
        JSON.stringify(
          {
            full_name: 'Eduardo Nogueira',
            email: 'edu@agencia.com.br',
            phone_number: '+5531991122334',
            utm_source: 'facebook',
            utm_campaign: 'lead_ads_high_ticket',
            dealValue: 3000,
          },
          null,
          2,
        ),
      );
    }
  };

  const handleRunWebhook = async () => {
    setRunningWebhook(true);
    try {
      const targetId = webhookFunnelId || funnels[0]?.id || 'fnl-vsl-perpetuo';
      const parsed = JSON.parse(webhookPayloadText);
      const res = await triggerWebhookApi(webhookProvider, targetId, parsed);
      setWebhookOutput(
        JSON.stringify(
          {
            provider: res.provider,
            processed: res.processed,
            action: res.action,
            leadsCount: res.funnel.leads.length,
          },
          null,
          2,
        ),
      );
      await onRefreshFunnels();
    } catch (err: unknown) {
      setWebhookOutput(
        JSON.stringify({ error: err instanceof Error ? err.message : 'Erro ao processar webhook' }, null, 2),
      );
    } finally {
      setRunningWebhook(false);
    }
  };

  const handleRunMcpTool = async () => {
    setRunningTool(true);
    try {
      const parsed = JSON.parse(toolArgsText);
      const res = await callMcpToolApi(selectedTool, parsed);
      setToolOutput(JSON.stringify(res, null, 2));
      await onRefreshFunnels();
    } catch (err: unknown) {
      setToolOutput(JSON.stringify({ error: err instanceof Error ? err.message : 'Erro ao executar' }, null, 2));
    } finally {
      setRunningTool(false);
    }
  };

  const claudeMcpConfig = JSON.stringify(
    {
      mcpServers: {
        vektorfunnel: {
          type: 'http',
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${createdRawKey ?? 'SUA_API_KEY_AQUI'}`,
          },
        },
      },
    },
    null,
    2,
  );

  const selectedPixelFunnel = funnels.find((f) => f.id === pixelFunnelId) ?? funnels[0];
  const pixelScriptTag = `<script src="${origin}/t/vektor.js?funnelId=${pixelFunnelId || 'fnl-vsl-perpetuo'}" async></script>`;
  const pixelTrackSnippet = `// Disparar conversão ou compra em qualquer botão/página\nwindow.vektor?.track('purchase', {\n  nodeId: '${selectedPixelFunnel?.nodes.find((n) => n.type === 'purchase')?.id ?? 'n7'}',\n  value: 297\n});`;

  const handleTestPixelBeacon = async () => {
    setTestingPixel(true);
    setPixelTestResult('');
    try {
      const targetFunnel = selectedPixelFunnel ?? funnels[0];
      const targetNodeId =
        targetFunnel?.nodes.find((n) => n.category === 'page')?.id ??
        targetFunnel?.nodes[0]?.id ??
        'n3';
      const res = await fetch('/api/v1/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          funnelId: targetFunnel?.id ?? pixelFunnelId,
          nodeId: targetNodeId,
          eventType: 'page_view',
          sessionId: `sess_preview_${Date.now().toString(36)}`,
          quantity: 1,
          source: 'vektor_pixel_test',
        }),
      });
      const data = await res.json();
      setPixelTestResult(JSON.stringify(data, null, 2));
      await onRefreshFunnels();
    } catch (err: unknown) {
      setPixelTestResult(err instanceof Error ? err.message : 'Erro ao disparar beacon');
    } finally {
      setTestingPixel(false);
    }
  };

  const handleSyncPaidConnectors = async () => {
    setSyncingConnectors(true);
    setSyncResultMsg('');
    try {
      const targetId = pixelFunnelId || funnels[0]?.id || 'fnl-vsl-perpetuo';
      const res = await syncPaidConnectorsApi(targetId);
      setSyncResultMsg(
        res.syncedProviders.length > 0
          ? `Sincronizado (${res.syncedProviders.join(', ')}): ${res.updatedNodesCount} nós atualizados.`
          : `Nenhum conector Pull com token configurado (${res.skippedProviders.map((s) => s.provider).join(', ')}). Configure as variáveis no .env.`,
      );
      await onRefreshFunnels();
    } catch (err: unknown) {
      setSyncResultMsg(err instanceof Error ? err.message : 'Erro na sincronização.');
    } finally {
      setSyncingConnectors(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-6 bg-slate-50">
      <div className="max-w-6xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 tracking-tight">API REST, Pixel, Conectores & Servidor MCP</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Instale o script vektor.js nas páginas externas, sincronize Meta/Google Ads, conecte WhatsApp Cloud/Evolution API e integre via MCP.
          </p>
        </div>

        {/* Pixel vektor.js & Paid Traffic Pull Connectors */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Tracking Pixel Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                  <Code2 className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Pixel Vetorial (vektor.js)</h2>
                  <p className="text-[11px] text-slate-500">
                    Captura page_view automático por rota + UTMs + sessão única sem duplicidade
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyText('pixel-tag', pixelScriptTag)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                {copiedId === 'pixel-tag' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                Copiar Tag
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-500 shrink-0">Funil alvo:</span>
              <select
                value={pixelFunnelId}
                onChange={(e) => setPixelFunnelId(e.target.value)}
                className="flex-1 px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-800"
              >
                {funnels.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-medium text-slate-600">1. Cole antes do &lt;/head&gt; das suas páginas:</div>
              <pre className="p-2.5 rounded-lg bg-slate-900 text-emerald-300 font-mono text-[11px] overflow-x-auto">
                {pixelScriptTag}
              </pre>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-medium text-slate-600">2. Rastreio programático de checkout/compra:</div>
              <pre className="p-2.5 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto">
                {pixelTrackSnippet}
              </pre>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={testingPixel}
                onClick={handleTestPixelBeacon}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1.5 cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5" />
                {testingPixel ? 'Enviando Beacon...' : 'Testar Beacon Pixel'}
              </button>
              {pixelTestResult && (
                <code className="text-[11px] font-mono text-emerald-700 truncate max-w-[260px]">
                  {pixelTestResult.replace(/\s+/g, ' ')}
                </code>
              )}
            </div>
          </div>

          {/* Paid Traffic & Outbound Connectors Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center">
                  <Plug className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Conectores Nativos & Pull de Mídia</h2>
                  <p className="text-[11px] text-slate-500">
                    Credenciais ficam protegidas exclusivamente em variáveis de ambiente no servidor
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={syncingConnectors}
                onClick={handleSyncPaidConnectors}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingConnectors ? 'animate-spin' : ''}`} />
                {syncingConnectors ? 'Sincronizando...' : 'Sincronizar Ads'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {connectors.map((c) => (
                <div
                  key={c.id}
                  className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/70 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 truncate">{c.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-medium shrink-0 ${
                        c.configured
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {c.configured ? 'Conectado' : 'Aguardando .env'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 leading-snug">{c.details}</div>
                </div>
              ))}
            </div>

            {syncResultMsg && (
              <div className="p-2.5 rounded-lg bg-slate-900 text-slate-100 text-[11px] font-mono">
                {syncResultMsg}
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* MCP Configuration Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <Webhook className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Model Context Protocol (MCP)</h2>
                  <p className="text-[11px] text-slate-500">Compatível com Claude, Muse e clientes MCP HTTP</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => copyText('mcp-url', mcpUrl)}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
              >
                {copiedId === 'mcp-url' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                Copiar URL
              </button>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-xs text-slate-800 break-all">
              {mcpUrl}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-medium text-slate-700">Configuração JSON (Claude / Muse)</span>
                <button
                  type="button"
                  onClick={() => copyText('mcp-cfg', claudeMcpConfig)}
                  className="text-xs text-blue-600 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  {copiedId === 'mcp-cfg' ? 'Copiado' : 'Copiar Config'}
                </button>
              </div>
              <pre className="p-3 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] overflow-x-auto">
                {claudeMcpConfig}
              </pre>
            </div>

            <div className="text-xs text-slate-600 space-y-1 pt-1">
              <div className="font-semibold text-slate-800">Ferramentas expostas no MCP:</div>
              <div className="font-mono text-[11px] text-slate-500">
                list_funnels · get_funnel · create_funnel_from_json · update_funnel_metrics · ingest_funnel_event · create_variation · toggle_variation · list_hot_leads · upsert_lead
              </div>
            </div>
          </div>

          {/* API Keys Manager */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center">
                <Key className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Chaves de API (Bearer Auth)</h2>
                <p className="text-[11px] text-slate-500">Use em Authorization: Bearer &lt;chave&gt; nos endpoints externos</p>
              </div>
            </div>

            <form onSubmit={handleCreateKey} className="flex items-center gap-2">
              <input
                type="text"
                value={newKeyName}
                onChange={(e) => setNewKeyName(e.target.value)}
                placeholder="Nome da integração (ex: Claude Desktop, n8n, Hotmart)"
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
              <button
                type="submit"
                className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Gerar Chave
              </button>
            </form>

            {createdRawKey && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 space-y-1.5">
                <div className="flex items-center justify-between text-xs text-emerald-800 font-medium">
                  <span>Nova chave gerada (copie agora):</span>
                  <button
                    type="button"
                    onClick={() => copyText('raw-key', createdRawKey)}
                    className="underline cursor-pointer"
                  >
                    {copiedId === 'raw-key' ? 'Copiada!' : 'Copiar'}
                  </button>
                </div>
                <div className="font-mono text-xs text-emerald-950 break-all">{createdRawKey}</div>
              </div>
            )}

            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
              {apiKeys.map((k) => (
                <div key={k.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900">{k.name}</div>
                    <div className="font-mono text-[11px] text-slate-500">{k.maskedKey}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRevokeKey(k.id)}
                    title="Revogar chave"
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Interactive MCP & REST API Playground */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-blue-600" />
              <h2 className="text-sm font-semibold text-slate-900">Playground MCP & API em Tempo Real</h2>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[
                'list_funnels',
                'get_funnel',
                'list_hot_leads',
                'upsert_lead',
                'ingest_funnel_event',
                'create_funnel_from_json',
              ].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleSelectPresetTool(t)}
                  className={`px-2.5 py-1 text-xs font-mono rounded-md cursor-pointer ${
                    selectedTool === t
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Argumentos JSON para <code className="font-mono text-slate-800">{selectedTool}</code></span>
                <button
                  type="button"
                  disabled={runningTool}
                  onClick={handleRunMcpTool}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  {runningTool ? 'Executando...' : 'Executar Chamada MCP'}
                </button>
              </div>
              <textarea
                value={toolArgsText}
                onChange={(e) => setToolArgsText(e.target.value)}
                rows={10}
                spellCheck={false}
                className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="space-y-2">
              <span className="text-xs text-slate-500 block">Resposta JSON-RPC do Servidor</span>
              <pre className="h-[222px] overflow-auto font-mono text-xs bg-slate-900 text-slate-100 rounded-lg p-3">
                {toolOutput || '// Execute uma ferramenta MCP ao lado para ver a resposta real...'}
              </pre>
            </div>
          </div>

          {/* REST API Quick Reference */}
          <div className="pt-4 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {[
              { method: 'GET', path: '/api/v1/funnels', desc: 'Lista funis e KPIs' },
              { method: 'POST', path: '/api/v1/funnels/import-json', desc: 'Cria funil completo via JSON' },
              { method: 'POST', path: '/api/v1/funnels/:id/leads', desc: 'Registra lead na Fila Quente' },
              { method: 'POST', path: '/api/v1/webhooks/:provider/:id', desc: 'Hotmart, Kiwify, WhatsApp & Meta' },
            ].map((ep) => (
              <div key={ep.path} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="font-mono text-[11px]">
                  <span className="font-semibold text-blue-600">{ep.method}</span>{' '}
                  <span className="text-slate-800">{ep.path}</span>
                </div>
                <div className="text-slate-500 mt-0.5">{ep.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Native Webhooks Tester (Hotmart, Kiwify, WhatsApp, Meta Leads) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Webhooks Nativos (Hotmart · Kiwify · WhatsApp · Meta Leads)
              </h2>
              <p className="text-xs text-slate-500">
                Cada webhook atualiza o nó correspondente, renova a janela 24h do WhatsApp e cria/classifica o lead na Fila Quente.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {(['whatsapp', 'hotmart', 'kiwify', 'meta_leads'] as const).map((prov) => (
                <button
                  key={prov}
                  type="button"
                  onClick={() => handleSelectWebhookPreset(prov)}
                  className={`px-2.5 py-1 text-xs font-mono rounded-md cursor-pointer ${
                    webhookProvider === prov
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {prov}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="text-slate-500">Funil destino:</span>
            <select
              value={webhookFunnelId}
              onChange={(e) => setWebhookFunnelId(e.target.value)}
              className="px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-800"
            >
              {funnels.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <code className="font-mono text-[11px] bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg text-slate-700 break-all">
              POST {origin}/api/v1/webhooks/{webhookProvider}/{webhookFunnelId || funnels[0]?.id}
            </code>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Payload simulado de {webhookProvider}</span>
                <button
                  type="button"
                  disabled={runningWebhook}
                  onClick={handleRunWebhook}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  {runningWebhook ? 'Processando...' : 'Disparar Webhook Real'}
                </button>
              </div>
              <textarea
                value={webhookPayloadText}
                onChange={(e) => setWebhookPayloadText(e.target.value)}
                rows={8}
                spellCheck={false}
                className="w-full font-mono text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-800 focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div className="space-y-2">
              <span className="text-xs text-slate-500 block">Resultado Processado & Lead Atualizado</span>
              <pre className="h-[186px] overflow-auto font-mono text-xs bg-slate-900 text-slate-100 rounded-lg p-3">
                {webhookOutput || '// Dispare um webhook ao lado para alimentar a Fila Quente e o Funil...'}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
