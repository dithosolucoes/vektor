import { getFunnel, updateFunnelMetrics } from './store.ts';

export interface ConnectorStatusItem {
  id: 'meta_ads' | 'google_ads' | 'whatsapp_cloud' | 'evolution_api' | 'hotmart' | 'kiwify';
  label: string;
  category: 'traffic_pull' | 'outbound_dispatch' | 'webhook_inbound';
  configured: boolean;
  requiredEnv: string[];
  details: string;
}

export function getConnectorHealth(): ConnectorStatusItem[] {
  const hasMeta = Boolean(process.env.META_ADS_ACCESS_TOKEN?.trim() && process.env.META_AD_ACCOUNT_ID?.trim());
  const hasGoogle = Boolean(
    process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim() &&
      process.env.GOOGLE_ADS_ACCESS_TOKEN?.trim() &&
      process.env.GOOGLE_ADS_CUSTOMER_ID?.trim(),
  );
  const hasWaCloud = Boolean(
    process.env.WHATSAPP_CLOUD_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim(),
  );
  const hasEvo = Boolean(
    process.env.EVOLUTION_API_URL?.trim() &&
      process.env.EVOLUTION_API_KEY?.trim() &&
      process.env.EVOLUTION_INSTANCE?.trim(),
  );

  return [
    {
      id: 'meta_ads',
      label: 'Meta Ads Insights (Pull)',
      category: 'traffic_pull',
      configured: hasMeta,
      requiredEnv: ['META_ADS_ACCESS_TOKEN', 'META_AD_ACCOUNT_ID'],
      details: hasMeta
        ? 'Pronto para sincronizar cliques, custo, CTR e CPC via Graph API v20.'
        : 'Configure as variáveis em Settings > Secrets para sincronizar gasto e cliques reais.',
    },
    {
      id: 'google_ads',
      label: 'Google Ads Reporting (Pull)',
      category: 'traffic_pull',
      configured: hasGoogle,
      requiredEnv: ['GOOGLE_ADS_DEVELOPER_TOKEN', 'GOOGLE_ADS_ACCESS_TOKEN', 'GOOGLE_ADS_CUSTOMER_ID'],
      details: hasGoogle
        ? 'Pronto para consultar cliques e investimento via Google Ads API.'
        : 'Configure as variáveis em Settings > Secrets para puxar campanhas Search/PMax.',
    },
    {
      id: 'whatsapp_cloud',
      label: 'WhatsApp Cloud API (Outbound)',
      category: 'outbound_dispatch',
      configured: hasWaCloud,
      requiredEnv: ['WHATSAPP_CLOUD_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID'],
      details: hasWaCloud
        ? 'Envio direto de mensagens e templates HSM habilitado na Fila Quente.'
        : 'Modo fila local ativo; adicione o token Meta Cloud para disparo real.',
    },
    {
      id: 'evolution_api',
      label: 'Evolution API WhatsApp (Outbound)',
      category: 'outbound_dispatch',
      configured: hasEvo,
      requiredEnv: ['EVOLUTION_API_URL', 'EVOLUTION_API_KEY', 'EVOLUTION_INSTANCE'],
      details: hasEvo
        ? 'Instância Evolution pronta para envio ativo na Fila Quente.'
        : 'Alternativa não-oficial ao Cloud API caso utilize instância Evolution.',
    },
    {
      id: 'hotmart',
      label: 'Hotmart Webhook (Hottok)',
      category: 'webhook_inbound',
      configured: Boolean(process.env.HOTMART_HOTTOK?.trim()),
      requiredEnv: ['HOTMART_HOTTOK'],
      details: process.env.HOTMART_HOTTOK?.trim()
        ? 'Assinatura Hottok ativa na recepção de vendas e abandonos.'
        : 'Recomendado configurar HOTMART_HOTTOK em produção.',
    },
    {
      id: 'kiwify',
      label: 'Kiwify Webhook (Token)',
      category: 'webhook_inbound',
      configured: Boolean(process.env.KIWIFY_TOKEN?.trim()),
      requiredEnv: ['KIWIFY_TOKEN'],
      details: process.env.KIWIFY_TOKEN?.trim()
        ? 'Assinatura Kiwify ativa na recepção de pedidos e Pix.'
        : 'Recomendado configurar KIWIFY_TOKEN em produção.',
    },
  ];
}

export async function syncPaidTrafficConnectors(funnelId: string): Promise<{
  syncedProviders: string[];
  skippedProviders: Array<{ provider: string; reason: string }>;
  updatedNodesCount: number;
}> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) {
    throw new Error(`Funil "${funnelId}" não encontrado.`);
  }

  const syncedProviders: string[] = [];
  const skippedProviders: Array<{ provider: string; reason: string }> = [];
  const nodePatches: Array<{
    nodeId: string;
    visitors?: number;
    cost?: number;
    externalSource?: string;
  }> = [];

  // 1. Meta Ads Graph API Insights Pull
  const metaToken = process.env.META_ADS_ACCESS_TOKEN?.trim();
  const metaAccount = process.env.META_AD_ACCOUNT_ID?.trim();
  const metaNodes = funnel.nodes.filter((n) => n.type === 'meta_ads');

  if (metaNodes.length > 0) {
    if (metaToken && metaAccount) {
      const accountPath = metaAccount.startsWith('act_') ? metaAccount : `act_${metaAccount}`;
      const url = `https://graph.facebook.com/v20.0/${encodeURIComponent(accountPath)}/insights?fields=clicks,spend,impressions,cpc,ctr&date_preset=last_30d`;
      const resp = await fetch(url, {
        headers: { Authorization: `Bearer ${metaToken}` },
      });
      if (!resp.ok) {
        const body = await resp.text().catch(() => '');
        throw new Error(`Meta Ads API retornou HTTP ${resp.status}: ${body.slice(0, 160)}`);
      }
      const json = (await resp.json()) as {
        data?: Array<{ clicks?: string; spend?: string; cpc?: string; ctr?: string }>;
      };
      const row = json.data?.[0];
      if (row) {
        const clicks = Math.round(Number(row.clicks ?? 0));
        const spend = Math.round(Number(row.spend ?? 0));
        for (const mn of metaNodes) {
          nodePatches.push({
            nodeId: mn.id,
            visitors: clicks,
            cost: spend,
            externalSource: 'meta_ads_graph_api',
          });
        }
        syncedProviders.push('meta_ads');
      }
    } else {
      skippedProviders.push({
        provider: 'meta_ads',
        reason: 'META_ADS_ACCESS_TOKEN e META_AD_ACCOUNT_ID não configurados.',
      });
    }
  }

  // 2. Google Ads Reporting Pull
  const gDev = process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim();
  const gToken = process.env.GOOGLE_ADS_ACCESS_TOKEN?.trim();
  const gCustomer = process.env.GOOGLE_ADS_CUSTOMER_ID?.trim()?.replace(/-/g, '');
  const googleNodes = funnel.nodes.filter((n) => n.type === 'google_ads');

  if (googleNodes.length > 0) {
    if (gDev && gToken && gCustomer) {
      const resp = await fetch(
        `https://googleads.googleapis.com/v17/customers/${encodeURIComponent(gCustomer)}/googleAds:search`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${gToken}`,
            'developer-token': gDev,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            query:
              'SELECT metrics.clicks, metrics.cost_micros FROM customer WHERE segments.date DURING LAST_30_DAYS',
          }),
        },
      );
      if (!resp.ok) {
        const body = await resp.text().catch(() => '');
        throw new Error(`Google Ads API retornou HTTP ${resp.status}: ${body.slice(0, 160)}`);
      }
      const json = (await resp.json()) as {
        results?: Array<{ metrics?: { clicks?: string; costMicros?: string } }>;
      };
      const totalClicks = (json.results ?? []).reduce(
        (acc, r) => acc + Number(r.metrics?.clicks ?? 0),
        0,
      );
      const totalSpend = Math.round(
        (json.results ?? []).reduce((acc, r) => acc + Number(r.metrics?.costMicros ?? 0), 0) /
          1_000_000,
      );
      for (const gn of googleNodes) {
        nodePatches.push({
          nodeId: gn.id,
          visitors: totalClicks,
          cost: totalSpend,
          externalSource: 'google_ads_api',
        });
      }
      syncedProviders.push('google_ads');
    } else {
      skippedProviders.push({
        provider: 'google_ads',
        reason: 'GOOGLE_ADS_DEVELOPER_TOKEN, GOOGLE_ADS_ACCESS_TOKEN e GOOGLE_ADS_CUSTOMER_ID não configurados.',
      });
    }
  }

  if (nodePatches.length > 0) {
    await updateFunnelMetrics(funnelId, { nodes: nodePatches });
  }

  return {
    syncedProviders,
    skippedProviders,
    updatedNodesCount: nodePatches.length,
  };
}

/**
 * Generates a lightweight browser tracking snippet (vektor.js) for a funnel
 * that auto-captures page_view events by matching URL pathnames and exposes window.vektor.track().
 */
export function buildVektorPixelScript(
  funnelId: string,
  originUrl: string,
  nodeRoutes: Array<{ nodeId: string; path: string }>,
): string {
  const safeFunnelId = funnelId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeOrigin = originUrl.replace(/["'\\<>]/g, '');
  const safeRoutesJson = JSON.stringify(
    nodeRoutes.map((r) => ({ nodeId: r.nodeId, path: r.path.toLowerCase() })),
  );

  return `(function(w,d){
  var FUNNEL_ID=${JSON.stringify(safeFunnelId)};
  var ENDPOINT=${JSON.stringify(`${safeOrigin}/api/v1/track`)};
  var ROUTES=${safeRoutesJson};
  var KEY='vk_sid_'+FUNNEL_ID;
  var sid;
  try{sid=w.localStorage.getItem(KEY);}catch(e){}
  if(!sid){sid='s_'+Math.random().toString(36).slice(2,10)+Date.now().toString(36);try{w.localStorage.setItem(KEY,sid);}catch(e){}}
  var qs=new URLSearchParams(w.location.search||'');
  var utmSource=qs.get('utm_source')||undefined;
  var utmCampaign=qs.get('utm_campaign')||undefined;
  function resolveNode(){
    var p=(w.location.pathname||'/').toLowerCase();
    for(var i=0;i<ROUTES.length;i++){if(ROUTES[i].path && p.indexOf(ROUTES[i].path)!==-1){return ROUTES[i].nodeId;}}
    return ROUTES[0]?ROUTES[0].nodeId:'';
  }
  function send(eventType,opts){
    opts=opts||{};
    var nodeId=opts.nodeId||resolveNode();
    if(!nodeId)return;
    var payload=JSON.stringify({
      funnelId:FUNNEL_ID,
      nodeId:nodeId,
      sessionId:sid,
      eventType:eventType||'page_view',
      value:Number(opts.value||0),
      quantity:Number(opts.quantity||1),
      source:'vektor_pixel',
      utmSource:utmSource,
      utmCampaign:utmCampaign
    });
    if(navigator.sendBeacon){
      try{var blob=new Blob([payload],{type:'application/json'});navigator.sendBeacon(ENDPOINT,blob);return;}catch(e){}
    }
    fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:payload,keepalive:true}).catch(function(){});
  }
  w.vektor={track:send,sessionId:sid};
  if(d.readyState==='complete'){send('page_view');}else{w.addEventListener('load',function(){send('page_view');});}
})(window,document);`;
}
