import crypto from 'node:crypto';
import { buildSeedFunnels } from '../shared/templates.ts';
import type { BrandRecord, CompanyRecord, Funnel, ProductRecord } from '../shared/types.ts';
import type { StoreData } from './storeTypes.ts';

export function hashStoreKey(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function buildSeedEnterpriseData(): {
  companies: CompanyRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
  funnelBrandMap: Record<string, { companyId: string; brandId: string }>;
  nodeProductMap: Record<string, Record<string, string>>;
} {
  const now = new Date().toISOString();
  const companies: CompanyRecord[] = [
    {
      id: 'comp-vektor',
      name: 'Vektor Digital Holding',
      segment: 'Educação & Infoprodutos',
      website: 'https://vektordigital.com.br',
      color: '#2563EB',
      ownerRoster: ['Ana · Recuperação', 'Bruno · Closer', 'Camila · SDR'],
      createdAt: now,
      updatedAt: now,
    },
  ];

  const brands: BrandRecord[] = [
    {
      id: 'brd-core',
      companyId: 'comp-vektor',
      name: 'Método Core',
      positioning:
        'Aquisição perpétua com VSL, disparo conversacional WhatsApp e escada de valor multi-oferta.',
      toneOfVoice: 'Direto, orientado a ROI, prova social real e urgência ética.',
      website: 'https://metodocore.com.br',
      ownerRoster: ['Ana · Recuperação', 'Bruno · Closer'],
      playbooks: [
        {
          id: 'pb-core-1',
          title: 'Regra de Disparo & Janela 24h Meta',
          category: 'disparo',
          content:
            'Nunca enviar link de checkout frio no primeiro disparo. Abrir conversa qualificando interesse e liberar link apenas após resposta ou clique.',
          updatedAt: now,
        },
        {
          id: 'pb-core-2',
          title: 'Escada Padrão (Core -> Bump -> OTO -> Downsell)',
          category: 'oferta',
          content:
            'Checkout Core R$ 297 acompanha Order Bump Kit Pro R$ 67 e Upsell Mentoria R$ 497. Para Pix expirado ou recusa de cartão, ofertar Downsell Entrada R$ 97.',
          updatedAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'brd-b2b',
      companyId: 'comp-vektor',
      name: 'Vektor B2B Advisory',
      positioning: 'Consultoria e implementação high-ticket com triagem SDR e fechamento consultivo.',
      toneOfVoice: 'Consultivo, executivo, diagnóstico antes de proposta formal.',
      website: 'https://advisory.vektordigital.com.br',
      ownerRoster: ['Camila · SDR', 'Bruno · Closer'],
      playbooks: [
        {
          id: 'pb-b2b-1',
          title: 'Filtro de Aplicação & Meta de Show Rate',
          category: 'comercial',
          content:
            'Confirmar reunião via WhatsApp 2h antes da call para manter show rate acima de 72% e reescalonar no-shows em menos de 30 minutos.',
          updatedAt: now,
        },
      ],
      createdAt: now,
      updatedAt: now,
    },
  ];

  const products: ProductRecord[] = [
    {
      id: 'prod-core-tripwire',
      companyId: 'comp-vektor',
      brandId: 'brd-core',
      name: 'Entrada Essencial',
      role: 'downsell',
      avgTicket: 97,
      unitCost: 8,
      platform: 'Kiwify',
      description: 'Oferta de entrada acessível e recuperação para Pix expirado.',
      status: 'ativo',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-core-flash',
      companyId: 'comp-vektor',
      brandId: 'brd-core',
      name: 'Oferta VIP Flash',
      role: 'entry',
      avgTicket: 197,
      unitCost: 16,
      platform: 'Kiwify',
      description: 'Condição especial usada em disparos WhatsApp para base quente e ex-leads.',
      status: 'ativo',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-core-bump',
      companyId: 'comp-vektor',
      brandId: 'brd-core',
      name: 'Kit Pro — Templates & Scripts',
      role: 'order_bump',
      avgTicket: 67,
      unitCost: 5,
      platform: 'Hotmart',
      description: 'Adicional de 1 clique no checkout do Método Core.',
      status: 'ativo',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-core-main',
      companyId: 'comp-vektor',
      brandId: 'brd-core',
      name: 'Programa Método Core',
      role: 'core',
      avgTicket: 297,
      unitCost: 24,
      platform: 'Hotmart',
      description: 'Produto principal de aquisição perpétua via VSL.',
      status: 'ativo',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-core-upsell',
      companyId: 'comp-vektor',
      brandId: 'brd-core',
      name: 'Mentoria Aceleradora (OTO)',
      role: 'upsell',
      avgTicket: 497,
      unitCost: 42,
      platform: 'Hotmart',
      description: 'Upsell pós-compra em 1 clique após aquisição do Método Core.',
      status: 'ativo',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'prod-b2b-mentoria',
      companyId: 'comp-vektor',
      brandId: 'brd-b2b',
      name: 'Mentoria High-Ticket Advisory',
      role: 'high_ticket',
      avgTicket: 6500,
      unitCost: 650,
      platform: 'Pix / Contrato',
      description: 'Programa semestral de acompanhamento comercial e escala.',
      status: 'ativo',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const funnelBrandMap: Record<string, { companyId: string; brandId: string }> = {
    'fnl-vsl-perpetuo': { companyId: 'comp-vektor', brandId: 'brd-core' },
    'fnl-disparo-vip': { companyId: 'comp-vektor', brandId: 'brd-core' },
    'fnl-disparo-ciclo-completo': { companyId: 'comp-vektor', brandId: 'brd-core' },
    'fnl-high-ticket': { companyId: 'comp-vektor', brandId: 'brd-b2b' },
  };

  const nodeProductMap: Record<string, Record<string, string>> = {
    'fnl-vsl-perpetuo': {
      n7: 'prod-core-main',
      n8: 'prod-core-bump',
      n9: 'prod-core-upsell',
    },
    'fnl-disparo-vip': {
      d6: 'prod-core-flash',
    },
    'fnl-disparo-ciclo-completo': {
      dc9: 'prod-core-flash',
      dc11: 'prod-core-tripwire',
    },
    'fnl-high-ticket': {
      h6: 'prod-b2b-mentoria',
    },
  };

  return { companies, brands, products, funnelBrandMap, nodeProductMap };
}

export function applySeedEnterpriseLinks(funnels: Funnel[]): {
  companies: CompanyRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
  funnels: Funnel[];
} {
  const seedEnt = buildSeedEnterpriseData();
  const linkedFunnels = funnels.map((f) => {
    const link = seedEnt.funnelBrandMap[f.id];
    const prodMap = seedEnt.nodeProductMap[f.id];
    if (!link && !prodMap) return f;
    return {
      ...f,
      companyId: f.companyId ?? link?.companyId,
      brandId: f.brandId ?? link?.brandId,
      nodes: prodMap
        ? f.nodes.map((n) => (prodMap[n.id] && !n.productId ? { ...n, productId: prodMap[n.id] } : n))
        : f.nodes,
    };
  });
  return {
    companies: seedEnt.companies,
    brands: seedEnt.brands,
    products: seedEnt.products,
    funnels: linkedFunnels,
  };
}

export function createInitialStoreData(): StoreData {
  const defaultRawKey = 'fnl_live_vektor_demo_9f8a2c4e1b7d3a60';
  const linked = applySeedEnterpriseLinks(buildSeedFunnels());
  const now = new Date().toISOString();
  return {
    companies: linked.companies,
    brands: linked.brands,
    products: linked.products,
    funnels: linked.funnels,
    suppressionList: [],
    outboundRules: [],
    webhookLogs: [],
    auditLogs: [
      {
        id: 'aud-seed-1',
        funnelId: linked.funnels[0]?.id,
        actor: 'Sistema VektorFunnel',
        action: 'bootstrap',
        summary: 'Ambiente inicializado com organização Empresa -> Marca -> Produto e Torre de Controle.',
        createdAt: now,
      },
    ],
    apiKeys: [
      {
        id: 'key-default-1',
        name: 'Chave Principal Workspace & MCP',
        prefix: 'fnl_live_vek',
        keyHash: hashStoreKey(defaultRawKey),
        scopes: ['funnels:read', 'funnels:write', 'metrics:write', 'mcp:execute'],
        lastUsedAt: null,
        createdAt: now,
      },
    ],
  };
}
