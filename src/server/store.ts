import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { autoLayoutFunnel, autoLayoutWithZones } from '../shared/autoLayout.ts';
import { sanitizeNodeSpec } from '../shared/extendedNodeSpecs.ts';
import {
  computeFunnelKPIs,
  recalculateMetricsFromRecords,
  simulateFunnelFlow,
} from '../shared/funnelMath.ts';
import {
  buildLayeredJsonBundle,
  computeChildFunnelRollup,
  mergeEdgesUnique,
  mergeNodesSafe,
  wouldCreateCycle,
  type IncrementalFeedMode,
  type LayeredJsonBundle,
} from '../shared/fractalFunnel.ts';
import { buildSeedFunnels } from '../shared/templates.ts';
import {
  NODE_CATALOG,
  type AlertEventType,
  type ApiKeyRecord,
  type AuditLogEntry,
  type BrandPlaybookRecord,
  type BrandRecord,
  type CompanyRecord,
  type EdgeKind,
  type EdgePort,
  type Funnel,
  type FunnelCategory,
  type FunnelDocumentRecord,
  type FunnelEdge,
  type FunnelEventRecord,
  type FunnelInterfacePort,
  type FunnelMode,
  type FunnelMetricSyncMode,
  type FunnelNode,
  type FunnelOwnerEntityType,
  type FunnelStatus,
  type FunnelVariation,
  type FunnelVersionRecord,
  type FunnelZone,
  type LeadClassification,
  type LeadMessageEntry,
  type LeadRecord,
  type LeadStageStatus,
  type LegalBasisType,
  type NodeCategory,
  type NodeOpsRules,
  type NodeSubflow,
  type NodeTypeId,
  type OutboundWebhookRule,
  type ProductRecord,
  type SubfunnelRelationMode,
  type SuppressionEntry,
  type ValueLadderRole,
  type WebhookDeliveryLog,
} from '../shared/types.ts';

interface StoredApiKey {
  id: string;
  name: string;
  prefix: string;
  keyHash: string;
  scopes: string[];
  lastUsedAt: string | null;
  createdAt: string;
}

interface StoreData {
  companies: CompanyRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
  funnels: Funnel[];
  apiKeys: StoredApiKey[];
  suppressionList?: SuppressionEntry[];
  outboundRules?: OutboundWebhookRule[];
  webhookLogs?: WebhookDeliveryLog[];
  auditLogs?: AuditLogEntry[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'vektor-store.json');

let prismaClient: PrismaClient | null = null;

function getPrisma(): PrismaClient | null {
  const connStr = process.env.DATABASE_URL?.trim();
  if (!connStr) return null;
  if (!prismaClient) {
    prismaClient = new PrismaClient();
  }
  return prismaClient;
}

function hashKey(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function buildSeedEnterpriseData(): {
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
      positioning: 'Aquisição perpétua com VSL, disparo conversacional WhatsApp e escada de valor multi-oferta.',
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

function applySeedEnterpriseLinks(funnels: Funnel[]): {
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

function createInitialData(): StoreData {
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
        keyHash: hashKey(defaultRawKey),
        scopes: ['funnels:read', 'funnels:write', 'metrics:write', 'mcp:execute'],
        lastUsedAt: null,
        createdAt: now,
      },
    ],
  };
}

let memoryStore: StoreData | null = null;

function readFileStore(): StoreData {
  if (memoryStore) return memoryStore;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DATA_FILE)) {
      const seed = createInitialData();
      fs.writeFileSync(DATA_FILE, JSON.stringify(seed, null, 2), 'utf8');
      memoryStore = seed;
      return memoryStore;
    }
    const raw = fs.readFileSync(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoreData>;
    if (!Array.isArray(parsed.funnels)) throw new Error('Invalid store');
    // Ensure older stores gain leads array & fix cramped initial seed overlap cleanly
    let funnels = parsed.funnels.map((f) => {
      let nodes = f.nodes;
      if (f.id === 'fnl-vsl-perpetuo') {
        const n7 = nodes.find((n) => n.id === 'n7');
        const n8 = nodes.find((n) => n.id === 'n8');
        if (n7 && n8 && n8.y === 55 && n7.y === 230) {
          const coordMap: Record<string, { x: number; y: number }> = {
            n1: { x: 50, y: 65 },
            n2: { x: 35, y: 380 },
            n3: { x: 455, y: 35 },
            n4: { x: 800, y: 175 },
            n5: { x: 1150, y: 215 },
            n6: { x: 1122, y: 530 },
            n7: { x: 1550, y: 240 },
            n8: { x: 1570, y: -15 },
            n9: { x: 1930, y: 218 },
          };
          nodes = nodes.map((n) => (coordMap[n.id] ? { ...n, ...coordMap[n.id] } : n));
        }
      }
      return {
        ...f,
        nodes,
        leads: Array.isArray(f.leads) ? f.leads : [],
      };
    });

    const needsEnterpriseMigration = !Array.isArray(parsed.companies);
    let companies = Array.isArray(parsed.companies) ? parsed.companies : [];
    let brands = Array.isArray(parsed.brands) ? parsed.brands : [];
    let products = Array.isArray(parsed.products) ? parsed.products : [];

    if (needsEnterpriseMigration) {
      const migrated = applySeedEnterpriseLinks(funnels);
      companies = migrated.companies;
      brands = migrated.brands;
      products = migrated.products;
      funnels = migrated.funnels;
    }

    const hydrated: StoreData = {
      companies,
      brands,
      products,
      funnels,
      apiKeys: Array.isArray(parsed.apiKeys) ? parsed.apiKeys : createInitialData().apiKeys,
      suppressionList: Array.isArray(parsed.suppressionList) ? parsed.suppressionList : [],
      outboundRules: Array.isArray(parsed.outboundRules) ? parsed.outboundRules : [],
      webhookLogs: Array.isArray(parsed.webhookLogs) ? parsed.webhookLogs : [],
      auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
    };
    memoryStore = hydrated;
    if (needsEnterpriseMigration) {
      writeFileStore(hydrated);
    }
    return memoryStore;
  } catch {
    const seed = createInitialData();
    memoryStore = seed;
    return memoryStore;
  }
}

function writeFileStore(data: StoreData): void {
  memoryStore = data;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmpFile, DATA_FILE);
  } catch (err) {
    console.error('Failed to persist store file:', err);
  }
}

/**
 * Reset in-memory store cache (used by tests)
 */
export function resetStoreCacheForTests(
  customFunnels?: Funnel[],
  customEnterprise?: {
    companies?: CompanyRecord[];
    brands?: BrandRecord[];
    products?: ProductRecord[];
  },
) {
  if (customFunnels) {
    memoryStore = {
      companies: customEnterprise?.companies ?? [],
      brands: customEnterprise?.brands ?? [],
      products: customEnterprise?.products ?? [],
      funnels: customFunnels,
      apiKeys: createInitialData().apiKeys,
    };
  } else {
    memoryStore = null;
  }
}

function mapPrismaFunnelToDomain(row: {
  id: string;
  name: string;
  description: string;
  category: string;
  status: string;
  mode: string;
  currency: string;
  companyId?: string | null;
  brandId?: string | null;
  parentFunnelId?: string | null;
  ownerEntityType?: string | null;
  ownerEntityId?: string | null;
  ownerEntityLabel?: string | null;
  isSubfunnel?: boolean | null;
  interfacePorts?: unknown;
  metricSyncMode?: string | null;
  subfunnelLinks?: unknown;
  zones?: unknown;
  ownerRoster?: unknown;
  documents?: unknown;
  versions?: unknown;
  activeVersionId?: string | null;
  createdAt: Date;
  updatedAt: Date;
  nodes: Array<{
    id: string;
    type: string;
    category: string;
    label: string;
    subtitle: string | null;
    url: string | null;
    x: number;
    y: number;
    visitors: number;
    conversions: number;
    conversionRate: number;
    cost: number;
    revenue: number;
    avgTicket: number | null;
    openRate: number | null;
    clickRate: number | null;
    deliveryRate: number | null;
    bounceRate: number | null;
    optOutRate: number | null;
    externalSource: string | null;
    exactMessage: string | null;
    customerCondition: string | null;
    owner: string | null;
    window24hActive: boolean | null;
    followUpDeadlineHours: number | null;
    nextStep: string | null;
    utmSource: string | null;
    utmCampaign: string | null;
    cpc: number | null;
    ctr: number | null;
    emailSubject: string | null;
    delayHours: number | null;
    showRate: number | null;
    callDurationMin: number | null;
    webhookEndpoint: string | null;
    splitRatioA: number | null;
    conditionExpr: string | null;
    opsRules?: unknown;
    subflow?: unknown;
    productId?: string | null;
    childFunnelId?: string | null;
    childFunnelRelation?: string | null;
    childFunnelSyncMode?: string | null;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    label: string | null;
    conversionRate: number;
    volume: number;
    splitWeight: number | null;
    sourcePort: string | null;
    targetPort: string | null;
    edgeKind: string | null;
  }>;
  leads: Array<{
    id: string;
    funnelId: string;
    currentNodeId: string;
    name: string;
    phone: string;
    email: string;
    stageStatus: string;
    classification: string;
    owner: string;
    utmSource: string | null;
    utmCampaign: string | null;
    lastMessage: string | null;
    messages?: Array<{
      id: string;
      direction: string;
      text: string;
      sender: string;
      channel: string;
      templateName: string | null;
      createdAt: Date;
    }>;
    whatsappWindowExpiresAt: Date | null;
    nextFollowUpAt: Date | null;
    nextStep: string;
    dealValue: number;
    source: string;
    createdAt: Date;
    updatedAt: Date;
  }>;
  variations: Array<{
    id: string;
    funnelId: string;
    name: string;
    hypothesis: string;
    bottleneckDetected: string;
    isActive: boolean;
    source: string;
    expectedLiftPct: number;
    projectedRevenueDelta: number;
    projectedConversionRate: number;
    changesSummary: unknown;
    nodesSnapshot: unknown;
    edgesSnapshot: unknown;
    createdAt: Date;
  }>;
  events: Array<{
    id: string;
    funnelId: string;
    nodeId: string;
    leadId: string | null;
    sessionId: string | null;
    eventType: string;
    value: number;
    quantity: number;
    source: string;
    utmSource: string | null;
    utmCampaign: string | null;
    createdAt: Date;
  }>;
}): Funnel {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category as FunnelCategory,
    status: row.status as FunnelStatus,
    mode: row.mode as FunnelMode,
    currency: (row.currency === 'USD' ? 'USD' : 'BRL') as 'BRL' | 'USD',
    companyId: row.companyId ?? undefined,
    brandId: row.brandId ?? undefined,
    parentFunnelId: row.parentFunnelId ?? undefined,
    ownerEntityType: (row.ownerEntityType as FunnelOwnerEntityType | null) ?? undefined,
    ownerEntityId: row.ownerEntityId ?? undefined,
    ownerEntityLabel: row.ownerEntityLabel ?? undefined,
    isSubfunnel: Boolean(row.isSubfunnel),
    interfacePorts: Array.isArray(row.interfacePorts)
      ? (row.interfacePorts as FunnelInterfacePort[])
      : undefined,
    metricSyncMode: (row.metricSyncMode as FunnelMetricSyncMode | null) ?? undefined,
    subfunnelLinks:
      row.subfunnelLinks && typeof row.subfunnelLinks === 'object' && !Array.isArray(row.subfunnelLinks)
        ? (row.subfunnelLinks as Record<string, string>)
        : undefined,
    zones: Array.isArray(row.zones) ? (row.zones as FunnelZone[]) : undefined,
    ownerRoster: Array.isArray(row.ownerRoster) ? (row.ownerRoster as string[]) : undefined,
    documents: Array.isArray(row.documents) ? (row.documents as FunnelDocumentRecord[]) : undefined,
    versions: Array.isArray(row.versions) ? (row.versions as FunnelVersionRecord[]) : undefined,
    activeVersionId: row.activeVersionId ?? undefined,
    nodes: row.nodes.map((n) => ({
      id: n.id,
      type: n.type as NodeTypeId,
      category: n.category as NodeCategory,
      label: n.label,
      subtitle: n.subtitle ?? undefined,
      url: n.url ?? undefined,
      x: n.x,
      y: n.y,
      externalSource: n.externalSource ?? undefined,
      metrics: {
        visitors: n.visitors,
        conversions: n.conversions,
        conversionRate: n.conversionRate,
        cost: n.cost,
        revenue: n.revenue,
        avgTicket: n.avgTicket ?? undefined,
        openRate: n.openRate ?? undefined,
        clickRate: n.clickRate ?? undefined,
        deliveryRate: n.deliveryRate ?? undefined,
        bounceRate: n.bounceRate ?? undefined,
        optOutRate: n.optOutRate ?? undefined,
      },
      whatsappConfig:
        n.exactMessage || n.owner || n.customerCondition
          ? {
              exactMessage: n.exactMessage ?? '',
              customerCondition: n.customerCondition ?? '',
              owner: n.owner ?? 'Equipe Comercial',
              window24hActive: n.window24hActive ?? true,
              followUpDeadlineHours: n.followUpDeadlineHours ?? 2,
              nextStep: n.nextStep ?? '',
            }
          : undefined,
      trafficConfig:
        n.utmSource || n.utmCampaign || n.cpc !== null || n.ctr !== null
          ? {
              utmSource: n.utmSource ?? undefined,
              utmCampaign: n.utmCampaign ?? undefined,
              cpc: n.cpc ?? undefined,
              ctr: n.ctr ?? undefined,
            }
          : undefined,
      themeConfig:
        n.emailSubject !== null ||
        n.delayHours !== null ||
        n.showRate !== null ||
        n.callDurationMin !== null ||
        n.webhookEndpoint !== null ||
        n.splitRatioA !== null ||
        n.conditionExpr !== null
          ? {
              emailSubject: n.emailSubject ?? undefined,
              delayHours: n.delayHours ?? undefined,
              showRate: n.showRate ?? undefined,
              callDurationMin: n.callDurationMin ?? undefined,
              webhookEndpoint: n.webhookEndpoint ?? undefined,
              splitRatioA: n.splitRatioA ?? undefined,
              conditionExpr: n.conditionExpr ?? undefined,
            }
          : undefined,
      opsRules: n.opsRules && typeof n.opsRules === 'object' ? (n.opsRules as NodeOpsRules) : undefined,
      subflow: n.subflow && typeof n.subflow === 'object' ? (n.subflow as NodeSubflow) : undefined,
      productId: n.productId ?? undefined,
      childFunnelId: n.childFunnelId ?? undefined,
      childFunnelRelation: (n.childFunnelRelation as SubfunnelRelationMode | null) ?? undefined,
      childFunnelSyncMode: (n.childFunnelSyncMode as FunnelMetricSyncMode | null) ?? undefined,
    })),
    edges: row.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label ?? undefined,
      conversionRate: e.conversionRate,
      volume: e.volume,
      splitWeight: e.splitWeight ?? undefined,
      sourcePort: (e.sourcePort as EdgePort | null) ?? undefined,
      targetPort: (e.targetPort as EdgePort | null) ?? undefined,
      edgeKind: (e.edgeKind as EdgeKind | null) ?? undefined,
    })),
    leads: row.leads.map((l) => ({
      id: l.id,
      funnelId: l.funnelId,
      currentNodeId: l.currentNodeId,
      name: l.name,
      phone: l.phone,
      email: l.email,
      stageStatus: l.stageStatus as LeadStageStatus,
      classification: l.classification as LeadClassification,
      owner: l.owner,
      utmSource: l.utmSource ?? undefined,
      utmCampaign: l.utmCampaign ?? undefined,
      lastMessage: l.lastMessage ?? undefined,
      messages: Array.isArray(l.messages)
        ? l.messages.map((m) => ({
            id: m.id,
            direction: m.direction as LeadMessageEntry['direction'],
            text: m.text,
            sender: m.sender,
            channel: m.channel as LeadMessageEntry['channel'],
            templateName: m.templateName ?? undefined,
            createdAt: m.createdAt.toISOString(),
          }))
        : undefined,
      whatsappWindowExpiresAt: l.whatsappWindowExpiresAt ? l.whatsappWindowExpiresAt.toISOString() : null,
      nextFollowUpAt: l.nextFollowUpAt ? l.nextFollowUpAt.toISOString() : null,
      nextStep: l.nextStep,
      dealValue: l.dealValue,
      source: l.source,
      createdAt: l.createdAt.toISOString(),
      updatedAt: l.updatedAt.toISOString(),
    })),
    variations: row.variations.map((v) => ({
      id: v.id,
      funnelId: v.funnelId,
      name: v.name,
      hypothesis: v.hypothesis,
      bottleneckDetected: v.bottleneckDetected,
      isActive: v.isActive,
      source: v.source as FunnelVariation['source'],
      expectedLiftPct: v.expectedLiftPct,
      projectedRevenueDelta: v.projectedRevenueDelta,
      projectedConversionRate: v.projectedConversionRate,
      changesSummary: Array.isArray(v.changesSummary) ? (v.changesSummary as string[]) : [],
      nodes: Array.isArray(v.nodesSnapshot) ? (v.nodesSnapshot as FunnelNode[]) : [],
      edges: Array.isArray(v.edgesSnapshot) ? (v.edgesSnapshot as FunnelEdge[]) : [],
      createdAt: v.createdAt.toISOString(),
    })),
    recentEvents: row.events.map((ev) => ({
      id: ev.id,
      funnelId: ev.funnelId,
      nodeId: ev.nodeId,
      leadId: ev.leadId ?? undefined,
      sessionId: ev.sessionId ?? undefined,
      eventType: ev.eventType as FunnelEventRecord['eventType'],
      value: ev.value,
      quantity: ev.quantity,
      source: ev.source,
      utmSource: ev.utmSource ?? undefined,
      utmCampaign: ev.utmCampaign ?? undefined,
      createdAt: ev.createdAt.toISOString(),
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function saveFunnelWithPrisma(prisma: PrismaClient, funnel: Funnel): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.funnel.upsert({
      where: { id: funnel.id },
      create: {
        id: funnel.id,
        name: funnel.name,
        description: funnel.description,
        category: funnel.category,
        status: funnel.status,
        mode: funnel.mode,
        currency: funnel.currency,
        companyId: funnel.companyId ?? null,
        brandId: funnel.brandId ?? null,
        parentFunnelId: funnel.parentFunnelId ?? null,
        ownerEntityType: funnel.ownerEntityType ?? null,
        ownerEntityId: funnel.ownerEntityId ?? null,
        ownerEntityLabel: funnel.ownerEntityLabel ?? null,
        isSubfunnel: Boolean(funnel.isSubfunnel),
        interfacePorts: (funnel.interfacePorts ?? null) as unknown as object,
        metricSyncMode: funnel.metricSyncMode ?? null,
        subfunnelLinks: (funnel.subfunnelLinks ?? null) as unknown as object,
        zones: (funnel.zones ?? null) as unknown as object,
        ownerRoster: (funnel.ownerRoster ?? null) as unknown as object,
        documents: (funnel.documents ?? null) as unknown as object,
        versions: (funnel.versions ?? null) as unknown as object,
        activeVersionId: funnel.activeVersionId ?? null,
        createdAt: new Date(funnel.createdAt),
        updatedAt: new Date(funnel.updatedAt),
      },
      update: {
        name: funnel.name,
        description: funnel.description,
        category: funnel.category,
        status: funnel.status,
        mode: funnel.mode,
        currency: funnel.currency,
        companyId: funnel.companyId ?? null,
        brandId: funnel.brandId ?? null,
        parentFunnelId: funnel.parentFunnelId ?? null,
        ownerEntityType: funnel.ownerEntityType ?? null,
        ownerEntityId: funnel.ownerEntityId ?? null,
        ownerEntityLabel: funnel.ownerEntityLabel ?? null,
        isSubfunnel: Boolean(funnel.isSubfunnel),
        interfacePorts: (funnel.interfacePorts ?? null) as unknown as object,
        metricSyncMode: funnel.metricSyncMode ?? null,
        subfunnelLinks: (funnel.subfunnelLinks ?? null) as unknown as object,
        zones: (funnel.zones ?? null) as unknown as object,
        ownerRoster: (funnel.ownerRoster ?? null) as unknown as object,
        documents: (funnel.documents ?? null) as unknown as object,
        versions: (funnel.versions ?? null) as unknown as object,
        activeVersionId: funnel.activeVersionId ?? null,
        updatedAt: new Date(funnel.updatedAt),
      },
    });

    await tx.funnelNode.deleteMany({ where: { funnelId: funnel.id } });
    if (funnel.nodes.length > 0) {
      await tx.funnelNode.createMany({
        data: funnel.nodes.map((n) => ({
          id: `${funnel.id}::${n.id}`,
          funnelId: funnel.id,
          type: n.type,
          category: n.category,
          label: n.label,
          subtitle: n.subtitle ?? null,
          url: n.url ?? null,
          x: n.x,
          y: n.y,
          visitors: n.metrics.visitors,
          conversions: n.metrics.conversions,
          conversionRate: n.metrics.conversionRate,
          cost: n.metrics.cost,
          revenue: n.metrics.revenue,
          avgTicket: n.metrics.avgTicket ?? null,
          openRate: n.metrics.openRate ?? null,
          clickRate: n.metrics.clickRate ?? null,
          deliveryRate: n.metrics.deliveryRate ?? null,
          bounceRate: n.metrics.bounceRate ?? null,
          optOutRate: n.metrics.optOutRate ?? null,
          externalSource: n.externalSource ?? null,
          exactMessage: n.whatsappConfig?.exactMessage ?? null,
          customerCondition: n.whatsappConfig?.customerCondition ?? null,
          owner: n.whatsappConfig?.owner ?? null,
          window24hActive: n.whatsappConfig?.window24hActive ?? null,
          followUpDeadlineHours: n.whatsappConfig?.followUpDeadlineHours ?? null,
          nextStep: n.whatsappConfig?.nextStep ?? null,
          utmSource: n.trafficConfig?.utmSource ?? null,
          utmCampaign: n.trafficConfig?.utmCampaign ?? null,
          cpc: n.trafficConfig?.cpc ?? null,
          ctr: n.trafficConfig?.ctr ?? null,
          emailSubject: n.themeConfig?.emailSubject ?? null,
          delayHours: n.themeConfig?.delayHours ?? null,
          showRate: n.themeConfig?.showRate ?? null,
          callDurationMin: n.themeConfig?.callDurationMin ?? null,
          webhookEndpoint: n.themeConfig?.webhookEndpoint ?? null,
          splitRatioA: n.themeConfig?.splitRatioA ?? null,
          conditionExpr: n.themeConfig?.conditionExpr ?? null,
          opsRules: (n.opsRules ?? null) as unknown as object,
          subflow: (n.subflow ?? null) as unknown as object,
          productId: n.productId ?? null,
          childFunnelId: n.childFunnelId ?? null,
          childFunnelRelation: n.childFunnelRelation ?? null,
          childFunnelSyncMode: n.childFunnelSyncMode ?? null,
        })),
      });
    }

    await tx.funnelEdge.deleteMany({ where: { funnelId: funnel.id } });
    if (funnel.edges.length > 0) {
      await tx.funnelEdge.createMany({
        data: funnel.edges.map((e) => ({
          id: `${funnel.id}::${e.id}`,
          funnelId: funnel.id,
          source: e.source,
          target: e.target,
          label: e.label ?? null,
          conversionRate: e.conversionRate,
          volume: e.volume,
          splitWeight: e.splitWeight ?? null,
          sourcePort: e.sourcePort ?? null,
          targetPort: e.targetPort ?? null,
          edgeKind: e.edgeKind ?? null,
        })),
      });
    }

    await tx.leadRecord.deleteMany({ where: { funnelId: funnel.id } });
    if (funnel.leads.length > 0) {
      await tx.leadRecord.createMany({
        data: funnel.leads.map((l) => ({
          id: l.id,
          funnelId: funnel.id,
          currentNodeId: l.currentNodeId,
          name: l.name,
          phone: l.phone,
          email: l.email,
          stageStatus: l.stageStatus,
          classification: l.classification,
          owner: l.owner,
          utmSource: l.utmSource ?? null,
          utmCampaign: l.utmCampaign ?? null,
          lastMessage: l.lastMessage ?? null,
          whatsappWindowExpiresAt: l.whatsappWindowExpiresAt ? new Date(l.whatsappWindowExpiresAt) : null,
          nextFollowUpAt: l.nextFollowUpAt ? new Date(l.nextFollowUpAt) : null,
          nextStep: l.nextStep,
          dealValue: l.dealValue,
          source: l.source,
          createdAt: new Date(l.createdAt),
          updatedAt: new Date(l.updatedAt),
        })),
      });

      const messageRows = funnel.leads.flatMap((l) =>
        (l.messages ?? []).map((m) => ({
          id: m.id,
          leadId: l.id,
          direction: m.direction,
          text: m.text,
          sender: m.sender,
          channel: m.channel,
          templateName: m.templateName ?? null,
          createdAt: new Date(m.createdAt),
        })),
      );
      if (messageRows.length > 0) {
        await tx.leadMessage.createMany({ data: messageRows });
      }
    }

    await tx.funnelVariation.deleteMany({ where: { funnelId: funnel.id } });
    if (funnel.variations.length > 0) {
      await tx.funnelVariation.createMany({
        data: funnel.variations.map((v) => ({
          id: v.id,
          funnelId: funnel.id,
          name: v.name,
          hypothesis: v.hypothesis,
          bottleneckDetected: v.bottleneckDetected,
          isActive: v.isActive,
          source: v.source,
          expectedLiftPct: v.expectedLiftPct,
          projectedRevenueDelta: v.projectedRevenueDelta,
          projectedConversionRate: v.projectedConversionRate,
          changesSummary: v.changesSummary,
          nodesSnapshot: v.nodes as unknown as object,
          edgesSnapshot: v.edges as unknown as object,
          createdAt: new Date(v.createdAt),
        })),
      });
    }

    if (funnel.recentEvents && funnel.recentEvents.length > 0) {
      await tx.funnelEvent.deleteMany({ where: { funnelId: funnel.id } });
      await tx.funnelEvent.createMany({
        data: funnel.recentEvents.slice(0, 5000).map((ev) => ({
          id: ev.id,
          funnelId: funnel.id,
          nodeId: ev.nodeId,
          leadId: ev.leadId ?? null,
          sessionId: ev.sessionId ?? null,
          eventType: ev.eventType,
          value: ev.value,
          quantity: ev.quantity,
          source: ev.source,
          utmSource: ev.utmSource ?? null,
          utmCampaign: ev.utmCampaign ?? null,
          createdAt: new Date(ev.createdAt),
        })),
      });
    }
  });
}

export async function listFunnels(): Promise<Funnel[]> {
  const prisma = getPrisma();
  if (prisma) {
    const rows = await prisma.funnel.findMany({
      include: {
        nodes: true,
        edges: true,
        leads: {
          include: { messages: { orderBy: { createdAt: 'asc' } } },
          orderBy: { updatedAt: 'desc' },
        },
        variations: { orderBy: { createdAt: 'desc' } },
        events: { orderBy: { createdAt: 'desc' }, take: 500 },
      },
      orderBy: { updatedAt: 'desc' },
    });

    if (rows.length === 0) {
      const seed = createInitialData();
      for (const f of seed.funnels) {
        await saveFunnelWithPrisma(prisma, f);
      }
      return seed.funnels;
    }

    return rows.map((r) => {
      const mapped = mapPrismaFunnelToDomain(r);
      return {
        ...mapped,
        nodes: mapped.nodes.map((n) => ({
          ...n,
          id: n.id.startsWith(`${r.id}::`) ? n.id.slice(`${r.id}::`.length) : n.id,
        })),
        edges: mapped.edges.map((e) => ({
          ...e,
          id: e.id.startsWith(`${r.id}::`) ? e.id.slice(`${r.id}::`.length) : e.id,
        })),
      };
    });
  }

  return [...readFileStore().funnels].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
}

export async function getFunnel(id: string): Promise<Funnel | null> {
  const prisma = getPrisma();
  if (prisma) {
    const r = await prisma.funnel.findUnique({
      where: { id },
      include: {
        nodes: true,
        edges: true,
        leads: {
          include: { messages: { orderBy: { createdAt: 'asc' } } },
          orderBy: { updatedAt: 'desc' },
        },
        variations: { orderBy: { createdAt: 'desc' } },
        events: { orderBy: { createdAt: 'desc' }, take: 500 },
      },
    });
    if (!r) return null;
    const mapped = mapPrismaFunnelToDomain(r);
    return {
      ...mapped,
      nodes: mapped.nodes.map((n) => ({
        ...n,
        id: n.id.startsWith(`${r.id}::`) ? n.id.slice(`${r.id}::`.length) : n.id,
      })),
      edges: mapped.edges.map((e) => ({
        ...e,
        id: e.id.startsWith(`${r.id}::`) ? e.id.slice(`${r.id}::`.length) : e.id,
      })),
    };
  }
  return readFileStore().funnels.find((f) => f.id === id) ?? null;
}

async function applyAutoRollupToAncestors(
  savedChild: Funnel,
  visited: Set<string>,
): Promise<void> {
  if (visited.has(savedChild.id)) return;
  visited.add(savedChild.id);

  const all = await listFunnels();
  const rollup = computeChildFunnelRollup(savedChild);
  const now = new Date().toISOString();
  const prisma = getPrisma();

  for (const parent of all) {
    if (parent.id === savedChild.id || visited.has(parent.id)) continue;
    let changed = false;
    const nextNodes = parent.nodes.map((n) => {
      if (n.childFunnelId !== savedChild.id) return n;
      const autoEnabled =
        n.childFunnelSyncMode === 'rollup' || savedChild.metricSyncMode === 'rollup';
      if (!autoEnabled) return n;
      const nextMetrics = {
        ...n.metrics,
        visitors: rollup.visitors > 0 ? rollup.visitors : n.metrics.visitors,
        conversions: rollup.conversions > 0 ? rollup.conversions : n.metrics.conversions,
        conversionRate: rollup.conversionRate > 0 ? rollup.conversionRate : n.metrics.conversionRate,
        cost: rollup.cost > 0 ? rollup.cost : n.metrics.cost,
        revenue: rollup.revenue > 0 ? rollup.revenue : n.metrics.revenue,
        avgTicket: rollup.avgTicket > 0 ? rollup.avgTicket : n.metrics.avgTicket,
      };
      if (
        nextMetrics.visitors !== n.metrics.visitors ||
        nextMetrics.conversions !== n.metrics.conversions ||
        nextMetrics.conversionRate !== n.metrics.conversionRate ||
        nextMetrics.cost !== n.metrics.cost ||
        nextMetrics.revenue !== n.metrics.revenue
      ) {
        changed = true;
        return { ...n, metrics: nextMetrics };
      }
      return n;
    });

    if (changed) {
      const updatedParent: Funnel = { ...parent, nodes: nextNodes, updatedAt: now };
      if (prisma) {
        await saveFunnelWithPrisma(prisma, updatedParent);
      } else {
        const store = readFileStore();
        const idx = store.funnels.findIndex((f) => f.id === updatedParent.id);
        if (idx >= 0) {
          store.funnels[idx] = updatedParent;
          writeFileStore(store);
        }
      }
      await applyAutoRollupToAncestors(updatedParent, visited);
    }
  }
}

export async function saveFunnel(funnel: Funnel): Promise<Funnel> {
  const updated: Funnel = {
    ...funnel,
    leads: funnel.leads ?? [],
    updatedAt: new Date().toISOString(),
  };
  const prisma = getPrisma();
  if (prisma) {
    await saveFunnelWithPrisma(prisma, updated);
    await applyAutoRollupToAncestors(updated, new Set());
    return updated;
  }
  const store = readFileStore();
  const idx = store.funnels.findIndex((f) => f.id === updated.id);
  if (idx >= 0) {
    store.funnels[idx] = updated;
  } else {
    store.funnels.unshift(updated);
  }
  writeFileStore(store);
  await applyAutoRollupToAncestors(updated, new Set());
  return updated;
}

export async function createFunnel(input: {
  name: string;
  description?: string;
  category?: FunnelCategory;
  status?: FunnelStatus;
  mode?: FunnelMode;
  companyId?: string;
  brandId?: string;
  zones?: Funnel['zones'];
  nodes?: FunnelNode[];
  edges?: FunnelEdge[];
  leads?: LeadRecord[];
}): Promise<Funnel> {
  const now = new Date().toISOString();
  const rawNodes = input.nodes ?? [];
  const rawEdges = input.edges ?? [];
  const layoutedNodes = autoLayoutFunnel(rawNodes, rawEdges);

  let resolvedCompanyId = input.companyId;
  let inheritedRoster: string[] | undefined;
  if (input.brandId) {
    const catalog = await listEnterpriseCatalog();
    const brand = catalog.brands.find((b) => b.id === input.brandId);
    if (brand) {
      resolvedCompanyId = resolvedCompanyId || brand.companyId;
      if (brand.ownerRoster && brand.ownerRoster.length > 0) {
        inheritedRoster = [...brand.ownerRoster];
      } else {
        const comp = catalog.companies.find((c) => c.id === brand.companyId);
        if (comp?.ownerRoster && comp.ownerRoster.length > 0) {
          inheritedRoster = [...comp.ownerRoster];
        }
      }
    }
  } else if (resolvedCompanyId) {
    const catalog = await listEnterpriseCatalog();
    const comp = catalog.companies.find((c) => c.id === resolvedCompanyId);
    if (comp?.ownerRoster && comp.ownerRoster.length > 0) {
      inheritedRoster = [...comp.ownerRoster];
    }
  }

  const funnel: Funnel = {
    id: `fnl-${crypto.randomBytes(4).toString('hex')}`,
    name: input.name.trim() || 'Novo Funil Digital',
    description: input.description ?? '',
    category: input.category ?? 'trafego',
    status: input.status ?? 'ativo',
    mode: input.mode ?? 'simulate',
    currency: 'BRL',
    companyId: resolvedCompanyId,
    brandId: input.brandId,
    ownerRoster: inheritedRoster,
    zones: input.zones,
    nodes: layoutedNodes,
    edges: rawEdges,
    leads: input.leads ?? [],
    variations: [],
    recentEvents: [],
    createdAt: now,
    updatedAt: now,
  };
  return saveFunnel(funnel);
}

export async function deleteFunnel(id: string): Promise<boolean> {
  const prisma = getPrisma();
  if (prisma) {
    const res = await prisma.funnel.deleteMany({ where: { id } });
    return res.count > 0;
  }
  const store = readFileStore();
  const prevLen = store.funnels.length;
  store.funnels = store.funnels.filter((f) => f.id !== id);
  if (store.funnels.length !== prevLen) {
    writeFileStore(store);
    return true;
  }
  return false;
}

export async function duplicateFunnel(id: string): Promise<Funnel | null> {
  const existing = await getFunnel(id);
  if (!existing) return null;
  const now = new Date().toISOString();
  const copy: Funnel = {
    ...JSON.parse(JSON.stringify(existing)),
    id: `fnl-${crypto.randomBytes(4).toString('hex')}`,
    name: `${existing.name} (Cópia)`,
    status: 'rascunho',
    createdAt: now,
    updatedAt: now,
  };
  return saveFunnel(copy);
}

export async function importFunnelFromJson(raw: unknown): Promise<Funnel> {
  if (!raw || typeof raw !== 'object') {
    throw new Error('JSON inválido: esperado um objeto com name, nodes e edges.');
  }

  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Funil Importado via JSON';
  const description = typeof obj.description === 'string' ? obj.description : '';
  const validCategories: FunnelCategory[] = ['trafego', 'disparo', 'lancamento', 'perpetuo', 'high_ticket', 'ecommerce'];
  const category: FunnelCategory = validCategories.includes(obj.category as FunnelCategory)
    ? (obj.category as FunnelCategory)
    : 'trafego';
  const mode: FunnelMode = obj.mode === 'simulate' ? 'simulate' : 'live';
  const status: FunnelStatus = obj.status === 'pausado' || obj.status === 'rascunho' ? obj.status : 'ativo';

  const rawNodes = Array.isArray(obj.nodes) ? obj.nodes : [];
  const rawEdges = Array.isArray(obj.edges) ? obj.edges : [];

  if (rawNodes.length === 0) {
    throw new Error('O JSON precisa conter ao menos 1 nó em "nodes".');
  }

  const catalogMap = new Map(NODE_CATALOG.map((c) => [c.type, c]));

  const normalizedNodes: FunnelNode[] = rawNodes.map((item, idx) => {
    const n = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
    const rawType = typeof n.type === 'string' ? (n.type as NodeTypeId) : 'landing';
    const catalogItem = catalogMap.get(rawType);
    const resolvedType: NodeTypeId = catalogItem ? rawType : 'landing';

    const validCats: NodeCategory[] = ['traffic', 'page', 'action', 'sales'];
    const resolvedCategory: NodeCategory = validCats.includes(n.category as NodeCategory)
      ? (n.category as NodeCategory)
      : catalogItem?.category ?? 'page';

    const m = (n.metrics && typeof n.metrics === 'object' ? n.metrics : {}) as Record<string, unknown>;
    const visitors = Number(n.visitors ?? m.visitors ?? 0) || 0;
    const conversionRate = Number(n.conversionRate ?? m.conversionRate ?? catalogItem?.defaultConversionRate ?? 20) || 0;
    const conversions = Number(n.conversions ?? m.conversions ?? Math.round((visitors * conversionRate) / 100)) || 0;
    const cost = Number(n.cost ?? m.cost ?? 0) || 0;
    const avgTicket = n.avgTicket !== undefined || m.avgTicket !== undefined ? Number(n.avgTicket ?? m.avgTicket) : undefined;
    const revenue =
      Number(n.revenue ?? m.revenue ?? (avgTicket && visitors ? visitors * avgTicket : 0)) || 0;

    const rawWa = (n.whatsappConfig && typeof n.whatsappConfig === 'object' ? n.whatsappConfig : null) as
      | (FunnelNode['whatsappConfig'] & Record<string, unknown>)
      | null;

    const wa: FunnelNode['whatsappConfig'] | undefined = rawWa
      ? {
          exactMessage: String(rawWa.exactMessage ?? ''),
          customerCondition: String(rawWa.customerCondition ?? ''),
          owner: String(rawWa.owner ?? 'Equipe Comercial'),
          window24hActive: rawWa.window24hActive !== false,
          followUpDeadlineHours: Number(rawWa.followUpDeadlineHours ?? 2) || 0,
          nextStep: String(rawWa.nextStep ?? ''),
        }
      : undefined;

    const rawOps =
      n.opsRules && typeof n.opsRules === 'object'
        ? (n.opsRules as NodeOpsRules)
        : undefined;
    const extractedOps: NodeOpsRules | undefined =
      rawOps ||
      (rawWa && (rawWa.criteria || rawWa.qaGate || rawWa.thinker || rawWa.example || rawWa.phase))
        ? {
            phase:
              rawOps?.phase ??
              (typeof rawWa?.phase === 'string' ? rawWa.phase : undefined),
            criteria:
              rawOps?.criteria ??
              (typeof rawWa?.criteria === 'string' ? rawWa.criteria : undefined),
            qaGate:
              rawOps?.qaGate ??
              (typeof rawWa?.qaGate === 'string' ? rawWa.qaGate : undefined),
            thinker:
              rawOps?.thinker ??
              (typeof rawWa?.thinker === 'string' ? rawWa.thinker : undefined),
            example:
              rawOps?.example ??
              (typeof rawWa?.example === 'string' ? rawWa.example : undefined),
            checklist: Array.isArray(rawOps?.checklist) ? rawOps.checklist : undefined,
          }
        : undefined;

    return {
      id: typeof n.id === 'string' && n.id.trim() ? n.id.trim() : `node-${idx + 1}`,
      type: resolvedType,
      category: resolvedCategory,
      label: typeof n.label === 'string' && n.label.trim() ? n.label.trim() : catalogItem?.label ?? `Etapa ${idx + 1}`,
      subtitle: typeof n.subtitle === 'string' ? n.subtitle : undefined,
      url: typeof n.url === 'string' ? n.url : undefined,
      x: typeof n.x === 'number' ? n.x : 0,
      y: typeof n.y === 'number' ? n.y : 0,
      externalSource: typeof n.externalSource === 'string' ? n.externalSource : 'json_import',
      whatsappConfig: wa,
      trafficConfig:
        n.trafficConfig && typeof n.trafficConfig === 'object'
          ? (n.trafficConfig as FunnelNode['trafficConfig'])
          : undefined,
      themeConfig:
        n.themeConfig && typeof n.themeConfig === 'object'
          ? (n.themeConfig as FunnelNode['themeConfig'])
          : undefined,
      automationConfig:
        n.automationConfig && typeof n.automationConfig === 'object'
          ? (n.automationConfig as FunnelNode['automationConfig'])
          : undefined,
      nodeSpec: sanitizeNodeSpec(n.nodeSpec),
      opsRules: extractedOps,
      subflow:
        n.subflow && typeof n.subflow === 'object'
          ? (n.subflow as NodeSubflow)
          : undefined,
      childFunnelId:
        typeof n.childFunnelId === 'string' && n.childFunnelId.trim()
          ? n.childFunnelId.trim()
          : undefined,
      childFunnelRelation:
        n.childFunnelRelation === 'owned' || n.childFunnelRelation === 'linked'
          ? n.childFunnelRelation
          : undefined,
      childFunnelSyncMode:
        n.childFunnelSyncMode === 'manual' || n.childFunnelSyncMode === 'rollup'
          ? n.childFunnelSyncMode
          : undefined,
      productId: typeof n.productId === 'string' && n.productId.trim() ? n.productId.trim() : undefined,
      coverAssetId: typeof n.coverAssetId === 'string' && n.coverAssetId.trim() ? n.coverAssetId.trim() : undefined,
      media: typeof n.media === 'string' && n.media.trim() ? n.media.trim() : undefined,
      dossier:
        n.dossier && typeof n.dossier === 'object'
          ? {
              pageUrl: typeof (n.dossier as Record<string, unknown>).pageUrl === 'string'
                ? String((n.dossier as Record<string, unknown>).pageUrl)
                : undefined,
              creatives: Array.isArray((n.dossier as Record<string, unknown>).creatives)
                ? ((n.dossier as Record<string, unknown>).creatives as FunnelNode['dossier'] extends undefined ? never : NonNullable<FunnelNode['dossier']>['creatives'])
                : [],
              scripts: Array.isArray((n.dossier as Record<string, unknown>).scripts)
                ? ((n.dossier as Record<string, unknown>).scripts as FunnelNode['dossier'] extends undefined ? never : NonNullable<FunnelNode['dossier']>['scripts'])
                : [],
              testHistory: Array.isArray((n.dossier as Record<string, unknown>).testHistory)
                ? ((n.dossier as Record<string, unknown>).testHistory as FunnelNode['dossier'] extends undefined ? never : NonNullable<FunnelNode['dossier']>['testHistory'])
                : [],
              notes: typeof (n.dossier as Record<string, unknown>).notes === 'string'
                ? String((n.dossier as Record<string, unknown>).notes)
                : undefined,
              updatedAt: typeof (n.dossier as Record<string, unknown>).updatedAt === 'string'
                ? String((n.dossier as Record<string, unknown>).updatedAt)
                : new Date().toISOString(),
            }
          : undefined,
      metrics: {
        visitors,
        conversions,
        conversionRate,
        cost,
        revenue,
        avgTicket,
        openRate: m.openRate !== undefined ? Number(m.openRate) : undefined,
        clickRate: m.clickRate !== undefined ? Number(m.clickRate) : undefined,
        deliveryRate: m.deliveryRate !== undefined ? Number(m.deliveryRate) : undefined,
        bounceRate: m.bounceRate !== undefined ? Number(m.bounceRate) : undefined,
        optOutRate: m.optOutRate !== undefined ? Number(m.optOutRate) : undefined,
      },
    };
  });

  const nodeIdSet = new Set(normalizedNodes.map((n) => n.id));
  const nodeById = new Map(normalizedNodes.map((n) => [n.id, n]));

  const validEdgeKinds: EdgeKind[] = ['default', 'positive', 'negative', 'recovery'];
  const validPorts: EdgePort[] = ['top', 'right', 'bottom', 'left'];
  const normalizedEdges: FunnelEdge[] = rawEdges
    .map<FunnelEdge | null>((item, idx) => {
      const e = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const source = String(e.source ?? e.from ?? '').trim();
      const target = String(e.target ?? e.to ?? '').trim();
      if (!nodeIdSet.has(source) || !nodeIdSet.has(target)) return null;

      const srcNode = nodeById.get(source)!;
      const dstNode = nodeById.get(target)!;
      const computedRate =
        e.conversionRate !== undefined
          ? Number(e.conversionRate)
          : srcNode.metrics.visitors > 0 && dstNode.metrics.visitors > 0
            ? Number(Math.min(100, (dstNode.metrics.visitors / srcNode.metrics.visitors) * 100).toFixed(1))
            : srcNode.metrics.conversionRate || 25;

      const volume =
        e.volume !== undefined
          ? Number(e.volume)
          : dstNode.metrics.visitors > 0
            ? dstNode.metrics.visitors
            : Math.round((srcNode.metrics.visitors * computedRate) / 100);

      const edgeObj: FunnelEdge = {
        id: typeof e.id === 'string' && e.id.trim() ? e.id.trim() : `edge-${idx + 1}`,
        source,
        target,
        conversionRate: Number.isFinite(computedRate) ? computedRate : 0,
        volume: Number.isFinite(volume) ? volume : 0,
      };
      if (typeof e.label === 'string') {
        edgeObj.label = e.label;
      }
      if (typeof e.edgeKind === 'string' && validEdgeKinds.includes(e.edgeKind as EdgeKind)) {
        edgeObj.edgeKind = e.edgeKind as EdgeKind;
      }
      if (typeof e.sourcePort === 'string' && validPorts.includes(e.sourcePort as EdgePort)) {
        edgeObj.sourcePort = e.sourcePort as EdgePort;
      }
      if (typeof e.targetPort === 'string' && validPorts.includes(e.targetPort as EdgePort)) {
        edgeObj.targetPort = e.targetPort as EdgePort;
      }
      return edgeObj;
    })
    .filter((e): e is FunnelEdge => e !== null);

  const explicitZones = Array.isArray(obj.zones) ? (obj.zones as Funnel['zones']) : undefined;
  const hasAllCoords = normalizedNodes.every(
    (n) => typeof n.x === 'number' && typeof n.y === 'number' && !(n.x === 0 && n.y === 0),
  );
  const autoLayoutResult = hasAllCoords
    ? {
        nodes: normalizedNodes,
        zones: explicitZones ?? autoLayoutWithZones(normalizedNodes, normalizedEdges, [], false).zones,
      }
    : autoLayoutWithZones(normalizedNodes, normalizedEdges, explicitZones ?? [], true);

  const simulated =
    mode === 'simulate'
      ? simulateFunnelFlow(autoLayoutResult.nodes, normalizedEdges)
      : { nodes: autoLayoutResult.nodes, edges: normalizedEdges };

  const now = new Date().toISOString();
  const targetId = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `fnl-${crypto.randomBytes(4).toString('hex')}`;
  const existing = await getFunnel(targetId);

  const initialZones =
    autoLayoutResult.zones && autoLayoutResult.zones.length > 0
      ? autoLayoutResult.zones
      : existing?.zones;

  const prevVersions = existing?.versions ?? [];
  const nextVersionNumber =
    prevVersions.length > 0 ? Math.max(...prevVersions.map((v) => v.versionNumber)) + 1 : 1;
  const importVersion: FunnelVersionRecord = {
    id: `ver-${crypto.randomBytes(4).toString('hex')}`,
    versionNumber: nextVersionNumber,
    label: nextVersionNumber === 1 ? 'v1 · Original Importado' : `v${nextVersionNumber} · Reimportado JSON`,
    source: 'import_json',
    summary: `${simulated.nodes.length} cards · ${simulated.edges.length} setas · ${(initialZones ?? []).length} fases`,
    nodes: JSON.parse(JSON.stringify(simulated.nodes)),
    edges: JSON.parse(JSON.stringify(simulated.edges)),
    zones: initialZones ? JSON.parse(JSON.stringify(initialZones)) : undefined,
    mode,
    createdAt: now,
  };

  const importedBrandId =
    typeof obj.brandId === 'string' && obj.brandId.trim() ? obj.brandId.trim() : existing?.brandId;
  let importedCompanyId =
    typeof obj.companyId === 'string' && obj.companyId.trim() ? obj.companyId.trim() : existing?.companyId;
  let importedOwnerRoster = existing?.ownerRoster;

  if (importedBrandId) {
    const catalog = await listEnterpriseCatalog();
    const brand = catalog.brands.find((b) => b.id === importedBrandId);
    if (brand) {
      importedCompanyId = importedCompanyId || brand.companyId;
      if (!importedOwnerRoster && brand.ownerRoster && brand.ownerRoster.length > 0) {
        importedOwnerRoster = [...brand.ownerRoster];
      }
    }
  }

  const existingNodeById = new Map((existing?.nodes ?? []).map((n) => [n.id, n]));
  const mergedNodes = simulated.nodes.map((node) => {
    const prev = existingNodeById.get(node.id);
    if (!prev) return node;
    return {
      ...node,
      childFunnelId: node.childFunnelId ?? prev.childFunnelId,
      childFunnelRelation: node.childFunnelRelation ?? prev.childFunnelRelation,
      childFunnelSyncMode: node.childFunnelSyncMode ?? prev.childFunnelSyncMode,
    };
  });

  const validCurrency: Funnel['currency'] =
    obj.currency === 'USD' || obj.currency === 'BRL'
      ? obj.currency
      : existing?.currency ?? 'BRL';

  const funnel: Funnel = {
    id: targetId,
    name,
    description,
    category,
    status,
    mode,
    currency: validCurrency,
    companyId: importedCompanyId,
    brandId: importedBrandId,
    ownerRoster: importedOwnerRoster,
    parentFunnelId: typeof obj.parentFunnelId === 'string' ? obj.parentFunnelId : existing?.parentFunnelId,
    ownerEntityType: (obj.ownerEntityType as Funnel['ownerEntityType']) ?? existing?.ownerEntityType,
    ownerEntityId: typeof obj.ownerEntityId === 'string' ? obj.ownerEntityId : existing?.ownerEntityId,
    ownerEntityLabel: typeof obj.ownerEntityLabel === 'string' ? obj.ownerEntityLabel : existing?.ownerEntityLabel,
    isSubfunnel:
      typeof obj.isSubfunnel === 'boolean'
        ? obj.isSubfunnel
        : Boolean(
            (typeof obj.parentFunnelId === 'string' && obj.parentFunnelId.trim()) ||
              existing?.parentFunnelId ||
              existing?.isSubfunnel,
          ),
    subfunnelLinks:
      obj.subfunnelLinks && typeof obj.subfunnelLinks === 'object'
        ? { ...(existing?.subfunnelLinks ?? {}), ...(obj.subfunnelLinks as Record<string, string>) }
        : existing?.subfunnelLinks,
    interfacePorts: Array.isArray(obj.interfacePorts)
      ? (obj.interfacePorts as Funnel['interfacePorts'])
      : existing?.interfacePorts,
    zones: initialZones,
    nodes: mergedNodes,
    edges: simulated.edges,
    leads: existing?.leads ?? [],
    variations: existing?.variations ?? [],
    documents: Array.isArray(obj.documents)
      ? (obj.documents as FunnelDocumentRecord[])
      : existing?.documents,
    versions: [...prevVersions, importVersion].slice(-25),
    activeVersionId: importVersion.id,
    recentEvents: existing?.recentEvents ?? [],
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };

  return saveFunnel(funnel);
}

export function appendVersionSnapshotToFunnel(
  funnel: Funnel,
  meta: {
    label?: string;
    source: FunnelVersionRecord['source'];
    summary: string;
    reasons?: string[];
  },
): Funnel {
  const existingVersions = [...(funnel.versions ?? [])];
  if (existingVersions.length === 0) {
    existingVersions.push({
      id: `ver-${crypto.randomBytes(4).toString('hex')}`,
      versionNumber: 1,
      label: 'v1 · Versão Base',
      source: 'import_json',
      summary: `${funnel.nodes.length} cards · ${funnel.edges.length} setas`,
      nodes: JSON.parse(JSON.stringify(funnel.nodes)),
      edges: JSON.parse(JSON.stringify(funnel.edges)),
      zones: funnel.zones ? JSON.parse(JSON.stringify(funnel.zones)) : undefined,
      mode: funnel.mode,
      createdAt: funnel.createdAt,
    });
  }

  const nextNumber = Math.max(...existingVersions.map((v) => v.versionNumber)) + 1;
  const newVersion: FunnelVersionRecord = {
    id: `ver-${crypto.randomBytes(4).toString('hex')}`,
    versionNumber: nextNumber,
    label: meta.label?.trim() || `v${nextNumber}`,
    source: meta.source,
    summary: meta.summary,
    reasons: meta.reasons,
    nodes: JSON.parse(JSON.stringify(funnel.nodes)),
    edges: JSON.parse(JSON.stringify(funnel.edges)),
    zones: funnel.zones ? JSON.parse(JSON.stringify(funnel.zones)) : undefined,
    mode: funnel.mode,
    createdAt: new Date().toISOString(),
  };

  return {
    ...funnel,
    versions: [...existingVersions, newVersion].slice(-25),
    activeVersionId: newVersion.id,
    updatedAt: new Date().toISOString(),
  };
}

export async function recordFunnelVersionSnapshot(
  funnelId: string,
  meta: {
    label?: string;
    source: FunnelVersionRecord['source'];
    summary: string;
    reasons?: string[];
    overrideFunnel?: Funnel;
  },
): Promise<Funnel | null> {
  const base = meta.overrideFunnel ?? (await getFunnel(funnelId));
  if (!base) return null;
  const withVersion = appendVersionSnapshotToFunnel(base, meta);
  return saveFunnel(withVersion);
}

export async function activateFunnelVersion(
  funnelId: string,
  versionId: string,
): Promise<{ funnel: Funnel; activatedVersion: FunnelVersionRecord } | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const versions = funnel.versions ?? [];
  const target = versions.find((v) => v.id === versionId);
  if (!target) return null;

  const updated = await saveFunnel({
    ...funnel,
    nodes: JSON.parse(JSON.stringify(target.nodes)),
    edges: JSON.parse(JSON.stringify(target.edges)),
    zones: target.zones ? JSON.parse(JSON.stringify(target.zones)) : funnel.zones,
    mode: target.mode ?? funnel.mode,
    activeVersionId: target.id,
    updatedAt: new Date().toISOString(),
  });

  return { funnel: updated, activatedVersion: target };
}

/**
 * Syncs live node volumes/rates from an external pipeline snapshot JSON (e.g. registro-pipeline.json)
 * matching nodes by exact id, partial label/id tokens, or stage aliases, and records a sync document.
 */
export async function syncPipelineSnapshot(
  funnelId: string,
  rawSnapshot: unknown,
  title = 'Sync Pipeline JSON',
): Promise<{ funnel: Funnel; updatedCount: number; appliedChanges: string[] }> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) {
    throw new Error('Funil não encontrado.');
  }

  const countsByKey = new Map<string, number>();
  const registerKey = (k: string, val: unknown) => {
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0) return;
    countsByKey.set(k.trim().toLowerCase(), num);
  };

  const extractCounts = (obj: unknown) => {
    if (!obj || typeof obj !== 'object') return;
    if (Array.isArray(obj)) {
      for (const item of obj) extractCounts(item);
      return;
    }
    const rec = obj as Record<string, unknown>;
    if (typeof rec.nodeId === 'string' && rec.visitors !== undefined) {
      registerKey(rec.nodeId, rec.visitors);
    }
    if (typeof rec.id === 'string' && (rec.count !== undefined || rec.visitors !== undefined || rec.total !== undefined)) {
      registerKey(rec.id, rec.count ?? rec.visitors ?? rec.total);
    }
    if (typeof rec.stage === 'string' && (rec.count !== undefined || rec.total !== undefined)) {
      registerKey(rec.stage, rec.count ?? rec.total);
    }
    for (const [key, val] of Object.entries(rec)) {
      if (typeof val === 'number') {
        registerKey(key, val);
      } else if (val && typeof val === 'object') {
        if ('counts' in rec || 'etapas' in rec || 'stages' in rec || 'nodeCounts' in rec || 'summary' in rec) {
          extractCounts(val);
        }
      }
    }
  };

  extractCounts(rawSnapshot);

  const normalizeText = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();

  const appliedChanges: string[] = [];
  let updatedCount = 0;

  const updatedNodes = funnel.nodes.map((node) => {
    const exactMatch = countsByKey.get(node.id.toLowerCase());
    let matchedCount = exactMatch;

    if (matchedCount === undefined) {
      const nodeTokens = normalizeText(`${node.id} ${node.label}`).split(' ').filter((w) => w.length >= 3);
      for (const [k, v] of countsByKey.entries()) {
        const keyNorm = normalizeText(k);
        if (!keyNorm) continue;
        if (normalizeText(node.label).includes(keyNorm) || normalizeText(node.id).includes(keyNorm)) {
          matchedCount = v;
          break;
        }
        const keyTokens = keyNorm.split(' ').filter((w) => w.length >= 3);
        if (keyTokens.length > 0 && keyTokens.every((t) => nodeTokens.includes(t))) {
          matchedCount = v;
          break;
        }
      }
    }

    if (matchedCount === undefined) return node;
    updatedCount++;
    appliedChanges.push(`${node.label}: ${node.metrics.visitors} -> ${matchedCount}`);
    const nextRevenue = node.metrics.avgTicket ? matchedCount * node.metrics.avgTicket : node.metrics.revenue;
    return {
      ...node,
      metrics: {
        ...node.metrics,
        visitors: Math.round(matchedCount),
        revenue: nextRevenue,
      },
    };
  });

  const nodeMap = new Map(updatedNodes.map((n) => [n.id, n]));
  const updatedEdges = funnel.edges.map((e) => {
    const src = nodeMap.get(e.source);
    const dst = nodeMap.get(e.target);
    if (!src || !dst) return e;
    const rate =
      src.metrics.visitors > 0 && dst.metrics.visitors >= 0
        ? Number(Math.min(100, (dst.metrics.visitors / src.metrics.visitors) * 100).toFixed(1))
        : e.conversionRate;
    return {
      ...e,
      volume: dst.metrics.visitors,
      conversionRate: rate,
    };
  });

  const now = new Date().toISOString();
  const docEntry: FunnelDocumentRecord = {
    id: `doc-${crypto.randomBytes(4).toString('hex')}`,
    title,
    kind: 'pipeline_sync',
    content: typeof rawSnapshot === 'string' ? rawSnapshot : JSON.stringify(rawSnapshot, null, 2),
    summary: `Sincronização de métricas reais (${updatedCount} etapas atualizadas).`,
    appliedChanges,
    createdAt: now,
  };

  const saved = await saveFunnel({
    ...funnel,
    nodes: updatedNodes,
    edges: updatedEdges,
    documents: [docEntry, ...(funnel.documents ?? [])].slice(0, 50),
  });

  return { funnel: saved, updatedCount, appliedChanges };
}

export async function updateFunnelMetrics(
  funnelId: string,
  payload: {
    nodes?: Array<{
      nodeId: string;
      visitors?: number;
      conversions?: number;
      conversionRate?: number;
      cost?: number;
      revenue?: number;
      openRate?: number;
      clickRate?: number;
      externalSource?: string;
    }>;
    edges?: Array<{
      edgeId?: string;
      source?: string;
      target?: string;
      conversionRate?: number;
      volume?: number;
    }>;
  },
): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  const updatedNodes = funnel.nodes.map((node) => {
    const patch = payload.nodes?.find((p) => p.nodeId === node.id);
    if (!patch) return node;
    const visitors = patch.visitors ?? node.metrics.visitors;
    const conversions = patch.conversions ?? node.metrics.conversions;
    const conversionRate =
      patch.conversionRate ??
      (visitors > 0 ? Number(((conversions / visitors) * 100).toFixed(1)) : node.metrics.conversionRate);
    return {
      ...node,
      externalSource: patch.externalSource ?? node.externalSource ?? 'api',
      metrics: {
        ...node.metrics,
        visitors,
        conversions,
        conversionRate,
        cost: patch.cost ?? node.metrics.cost,
        revenue: patch.revenue ?? node.metrics.revenue,
        openRate: patch.openRate ?? node.metrics.openRate,
        clickRate: patch.clickRate ?? node.metrics.clickRate,
      },
    };
  });

  const nodeMap = new Map(updatedNodes.map((n) => [n.id, n]));
  const updatedEdges = funnel.edges.map((edge) => {
    const patch = payload.edges?.find(
      (p) => p.edgeId === edge.id || (p.source === edge.source && p.target === edge.target),
    );
    if (patch) {
      return {
        ...edge,
        conversionRate: patch.conversionRate ?? edge.conversionRate,
        volume: patch.volume ?? edge.volume,
      };
    }
    const src = nodeMap.get(edge.source);
    const dst = nodeMap.get(edge.target);
    if (src && dst && src.metrics.visitors > 0) {
      return {
        ...edge,
        volume: dst.metrics.visitors,
        conversionRate: Number(Math.min(100, (dst.metrics.visitors / src.metrics.visitors) * 100).toFixed(1)),
      };
    }
    return edge;
  });

  return saveFunnel({
    ...funnel,
    nodes: updatedNodes,
    edges: updatedEdges,
  });
}

export async function ingestFunnelEvent(
  funnelId: string,
  event: {
    nodeId: string;
    leadId?: string;
    sessionId?: string;
    cookieId?: string;
    idempotencyKey?: string;
    occurredAt?: string;
    eventType: FunnelEventRecord['eventType'];
    quantity?: number;
    value?: number;
    source?: string;
    utmSource?: string;
    utmCampaign?: string;
  },
): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  const store = readFileStore();
  const idempKey = event.idempotencyKey?.trim() || undefined;
  const nowIso = new Date().toISOString();

  // Real idempotency guard: if this event key already landed on this funnel, ignore duplicate cleanly
  if (idempKey && (funnel.recentEvents ?? []).some((e) => e.idempotencyKey === idempKey)) {
    appendWebhookLogEntry(store, {
      direction: 'inbound',
      provider: event.source ?? 'event_api',
      funnelId,
      eventKey: idempKey,
      status: 'duplicate',
      attempts: 1,
      payloadSummary: `Evento duplicado bloqueado (${event.eventType} · ${idempKey})`,
      rawPayload: event as unknown as Record<string, unknown>,
    });
    return funnel;
  }

  const qty = Math.max(1, Number(event.quantity ?? 1));
  const val = Number(event.value ?? 0);
  const occurredMs = event.occurredAt ? new Date(event.occurredAt).getTime() : Date.now();
  const receivedLate =
    Number.isFinite(occurredMs) && Date.now() - occurredMs > 2 * 60 * 60 * 1000;
  const isPurchaseLike = event.eventType === 'purchase';
  const unattributed =
    isPurchaseLike && !event.utmSource?.trim() && !event.sessionId?.trim() && !event.cookieId?.trim() && !event.leadId?.trim();

  const updatedNodes = funnel.nodes.map((node) => {
    if (node.id !== event.nodeId) return node;
    const isConversion =
      event.eventType === 'purchase' ||
      event.eventType === 'lead' ||
      event.eventType === 'dispatch_click' ||
      event.eventType === 'whatsapp_reply' ||
      event.eventType === 'call_booked';

    const nextVisitors =
      event.eventType === 'page_view' || event.eventType === 'dispatch_sent'
        ? node.metrics.visitors + qty
        : node.metrics.visitors + (isConversion ? 0 : qty);
    const nextConversions = isConversion ? node.metrics.conversions + qty : node.metrics.conversions;
    const finalVisitors = Math.max(nextVisitors, nextConversions);
    const nextRate =
      finalVisitors > 0 ? Number(Math.min(100, (nextConversions / finalVisitors) * 100).toFixed(1)) : 0;

    return {
      ...node,
      externalSource: event.source ?? node.externalSource ?? 'event_api',
      metrics: {
        ...node.metrics,
        visitors: finalVisitors,
        conversions: nextConversions,
        conversionRate: nextRate,
        revenue: node.metrics.revenue + val,
      },
    };
  });

  const nodeMap = new Map(updatedNodes.map((n) => [n.id, n]));
  const updatedEdges = funnel.edges.map((edge) => {
    const src = nodeMap.get(edge.source);
    const dst = nodeMap.get(edge.target);
    if (src && dst && src.metrics.visitors > 0) {
      return {
        ...edge,
        volume: dst.metrics.visitors,
        conversionRate: Number(Math.min(100, (dst.metrics.visitors / src.metrics.visitors) * 100).toFixed(1)),
      };
    }
    return edge;
  });

  const evRecord: FunnelEventRecord = {
    id: `ev-${crypto.randomBytes(4).toString('hex')}`,
    funnelId,
    nodeId: event.nodeId,
    leadId: event.leadId,
    sessionId: event.sessionId,
    cookieId: event.cookieId,
    idempotencyKey: idempKey,
    identityKey: event.leadId || event.cookieId || event.sessionId,
    unattributed: unattributed || undefined,
    receivedLate: receivedLate || undefined,
    eventType: event.eventType,
    value: val,
    quantity: qty,
    source: event.source ?? 'api',
    utmSource: event.utmSource,
    utmCampaign: event.utmCampaign,
    createdAt: Number.isFinite(occurredMs) && event.occurredAt ? new Date(occurredMs).toISOString() : nowIso,
  };

  if (unattributed || receivedLate) {
    appendWebhookLogEntry(store, {
      direction: 'inbound',
      provider: event.source ?? 'event_api',
      funnelId,
      eventKey: idempKey ?? evRecord.id,
      status: 'success',
      attempts: 1,
      payloadSummary: unattributed
        ? `Compra sem origem aguardando conciliação (${evRecord.id})`
        : `Evento atrasado reconciliado (${event.eventType})`,
    });
  }

  return saveFunnel({
    ...funnel,
    nodes: updatedNodes,
    edges: updatedEdges,
    recentEvents: [evRecord, ...(funnel.recentEvents ?? [])].slice(0, 5000),
  });
}

// ============================================================================
// Lead Records, Message Thread, Round-Robin Routing & Operational Hot Queue
// ============================================================================
export async function createOrUpsertLead(
  funnelId: string,
  input: {
    name: string;
    phone?: string;
    email?: string;
    cookieId?: string;
    legalBasis?: LegalBasisType;
    idempotencyKey?: string;
    currentNodeId?: string;
    stageStatus?: LeadStageStatus;
    classification?: LeadClassification;
    owner?: string;
    utmSource?: string;
    utmCampaign?: string;
    lastMessage?: string;
    whatsappWindowExpiresAt?: string | null;
    nextFollowUpAt?: string | null;
    nextStep?: string;
    dealValue?: number;
    source?: string;
  },
): Promise<{ funnel: Funnel; lead: LeadRecord } | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  const now = new Date().toISOString();
  const targetNodeId =
    input.currentNodeId && funnel.nodes.some((n) => n.id === input.currentNodeId)
      ? input.currentNodeId
      : funnel.nodes[0]?.id ?? 'root';

  const normalizedEmail = (input.email ?? '').trim().toLowerCase();
  const normalizedPhone = (input.phone ?? '').trim();
  const phoneDigits = normalizedPhone.replace(/\D/g, '');
  const normalizedCookie = input.cookieId?.trim() || undefined;

  // Identity stitching: match same person across ad click (cookie), WhatsApp (phone), and checkout (email)
  const existing = funnel.leads.find((l) => {
    const lDigits = (l.phone ?? '').replace(/\D/g, '');
    return (
      (normalizedEmail && l.email.toLowerCase() === normalizedEmail) ||
      (phoneDigits.length >= 8 && lDigits.length >= 8 && lDigits.slice(-9) === phoneDigits.slice(-9)) ||
      (normalizedCookie && (l.cookieId === normalizedCookie || (l.identityAliases ?? []).includes(normalizedCookie)))
    );
  });

  // Check LGPD suppression status on brand or global level
  const isSuppressed = isContactSuppressed({
    email: normalizedEmail || existing?.email,
    phone: normalizedPhone || existing?.phone,
    brandId: funnel.brandId,
  });

  // Round-robin owner assignment when roster is configured and no owner explicitly passed
  const roster = funnel.ownerRoster && funnel.ownerRoster.length > 0
    ? funnel.ownerRoster
    : ['Ana · Recuperação', 'Bruno · Closer'];
  const roundRobinOwner = roster[funnel.leads.length % roster.length];

  let lead: LeadRecord;
  let nextLeads: LeadRecord[];

  const newMsgEntry: LeadMessageEntry | null = input.lastMessage?.trim()
    ? {
        id: `msg-${crypto.randomBytes(4).toString('hex')}`,
        direction: input.source?.includes('outbound') ? 'outbound' : 'inbound',
        text: input.lastMessage.trim(),
        sender: input.name || existing?.name || 'Lead',
        channel: input.source?.includes('email') ? 'email' : 'whatsapp',
        createdAt: now,
      }
    : null;

  const newTouchpoint = {
    id: `tp-${crypto.randomBytes(4).toString('hex')}`,
    type:
      input.stageStatus === 'ganho'
        ? ('purchase' as const)
        : input.source?.includes('whatsapp')
          ? ('whatsapp_reply' as const)
          : input.source?.includes('hotmart') || input.source?.includes('kiwify')
            ? ('checkout' as const)
            : input.utmSource
              ? ('ad_click' as const)
              : ('manual' as const),
    label: input.lastMessage?.trim() || `${input.source ?? 'manual'} (${targetNodeId})`,
    source: input.utmSource ?? input.source,
    utmCampaign: input.utmCampaign,
    cookieId: normalizedCookie,
    nodeId: targetNodeId,
    value: input.stageStatus === 'ganho' ? input.dealValue ?? 0 : undefined,
    createdAt: now,
  };

  if (existing) {
    const prevMessages = existing.messages ?? (existing.lastMessage
      ? [
          {
            id: `msg-init-${existing.id}`,
            direction: 'inbound' as const,
            text: existing.lastMessage,
            sender: existing.name,
            channel: 'whatsapp' as const,
            createdAt: existing.updatedAt,
          },
        ]
      : []);
    const nextMessages = newMsgEntry ? [...prevMessages, newMsgEntry].slice(-40) : prevMessages;
    const aliases = Array.from(
      new Set([
        ...(existing.identityAliases ?? []),
        ...(normalizedEmail ? [normalizedEmail] : []),
        ...(phoneDigits.length >= 8 ? [phoneDigits] : []),
        ...(normalizedCookie ? [normalizedCookie] : []),
      ]),
    );

    lead = {
      ...existing,
      name: input.name || existing.name,
      email: existing.email || normalizedEmail,
      phone: existing.phone || normalizedPhone,
      cookieId: existing.cookieId || normalizedCookie,
      identityAliases: aliases,
      touchpoints: [newTouchpoint, ...(existing.touchpoints ?? [])].slice(0, 30),
      legalBasis: input.legalBasis ?? existing.legalBasis ?? 'consentimento',
      consentedAt: existing.consentedAt ?? now,
      optedOut: isSuppressed ? true : existing.optedOut,
      currentNodeId: input.currentNodeId ?? existing.currentNodeId,
      stageStatus: input.stageStatus ?? existing.stageStatus,
      classification: input.classification ?? existing.classification,
      owner: input.owner ?? existing.owner,
      utmSource: existing.utmSource ?? input.utmSource,
      utmCampaign: existing.utmCampaign ?? input.utmCampaign,
      lastMessage: input.lastMessage ?? existing.lastMessage,
      messages: nextMessages,
      whatsappWindowExpiresAt:
        input.whatsappWindowExpiresAt !== undefined
          ? input.whatsappWindowExpiresAt
          : existing.whatsappWindowExpiresAt,
      nextFollowUpAt:
        input.nextFollowUpAt !== undefined ? input.nextFollowUpAt : existing.nextFollowUpAt,
      nextStep: input.nextStep ?? existing.nextStep,
      dealValue: input.dealValue !== undefined ? input.dealValue : existing.dealValue,
      source: input.source ?? existing.source,
      updatedAt: now,
    };
    nextLeads = funnel.leads.map((l) => (l.id === existing.id ? lead : l));
  } else {
    const aliases = Array.from(
      new Set([
        ...(normalizedEmail ? [normalizedEmail] : []),
        ...(phoneDigits.length >= 8 ? [phoneDigits] : []),
        ...(normalizedCookie ? [normalizedCookie] : []),
      ]),
    );
    lead = {
      id: `ld-${crypto.randomBytes(4).toString('hex')}`,
      funnelId,
      currentNodeId: targetNodeId,
      name: input.name.trim() || 'Lead Sem Nome',
      phone: normalizedPhone,
      email: normalizedEmail,
      cookieId: normalizedCookie,
      identityAliases: aliases,
      touchpoints: [newTouchpoint],
      legalBasis: input.legalBasis ?? 'consentimento',
      consentedAt: now,
      optedOut: isSuppressed || undefined,
      optedOutAt: isSuppressed ? now : undefined,
      stageStatus: input.stageStatus ?? 'novo',
      classification: input.classification ?? 'quente',
      owner: input.owner?.trim() || roundRobinOwner,
      utmSource: input.utmSource,
      utmCampaign: input.utmCampaign,
      lastMessage: input.lastMessage,
      messages: newMsgEntry ? [newMsgEntry] : [],
      whatsappWindowExpiresAt:
        input.whatsappWindowExpiresAt !== undefined
          ? input.whatsappWindowExpiresAt
          : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      nextFollowUpAt:
        input.nextFollowUpAt !== undefined
          ? input.nextFollowUpAt
          : new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      nextStep: input.nextStep ?? 'Qualificar e enviar próxima etapa',
      dealValue: input.dealValue ?? 0,
      source: input.source ?? 'manual',
      createdAt: now,
      updatedAt: now,
    };
    nextLeads = [lead, ...funnel.leads];
  }

  const saved = await saveFunnel({
    ...funnel,
    leads: nextLeads,
  });

  // Also log event on target node (respects idempotencyKey when provided)
  const withEvent = await ingestFunnelEvent(saved.id, {
    nodeId: lead.currentNodeId,
    leadId: lead.id,
    sessionId: normalizedCookie || lead.id,
    cookieId: normalizedCookie,
    idempotencyKey: input.idempotencyKey,
    eventType: lead.stageStatus === 'ganho' ? 'purchase' : 'lead',
    quantity: 1,
    value: lead.stageStatus === 'ganho' ? lead.dealValue : 0,
    source: lead.source,
    utmSource: lead.utmSource,
    utmCampaign: lead.utmCampaign,
  });

  return { funnel: withEvent ?? saved, lead };
}

export async function updateLeadRecord(
  funnelId: string,
  leadId: string,
  patch: Partial<LeadRecord>,
): Promise<{ funnel: Funnel; lead: LeadRecord } | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  let updatedLead: LeadRecord | null = null;
  const nextLeads = funnel.leads.map((l) => {
    if (l.id !== leadId) return l;
    updatedLead = {
      ...l,
      ...patch,
      id: l.id,
      funnelId: l.funnelId,
      updatedAt: new Date().toISOString(),
    };
    return updatedLead;
  });

  if (!updatedLead) return null;
  const saved = await saveFunnel({ ...funnel, leads: nextLeads });
  return { funnel: saved, lead: updatedLead };
}

export async function sendLeadMessage(
  funnelId: string,
  leadId: string,
  input: {
    text: string;
    channel?: 'whatsapp' | 'email' | 'sms';
    templateName?: string;
    sender?: string;
  },
): Promise<{
  funnel: Funnel;
  lead: LeadRecord;
  message: LeadMessageEntry;
  deliveryProvider: 'whatsapp_cloud_api' | 'evolution_api' | 'local_queue';
}> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) throw new Error('Funil não encontrado.');
  const lead = funnel.leads.find((l) => l.id === leadId);
  if (!lead) throw new Error('Lead não encontrado.');

  // LGPD global opt-out suppression check
  if (
    lead.optedOut ||
    lead.anonymized ||
    isContactSuppressed({ email: lead.email, phone: lead.phone, brandId: funnel.brandId })
  ) {
    const store = readFileStore();
    appendWebhookLogEntry(store, {
      direction: 'outbound',
      provider: input.channel ?? 'whatsapp',
      funnelId,
      status: 'blocked_lgpd',
      attempts: 1,
      payloadSummary: `Envio bloqueado pela lista de opt-out LGPD (${lead.name})`,
    });
    throw new Error('Envio bloqueado: este contato pediu descadastro (opt-out LGPD) nesta marca.');
  }

  const channel = input.channel ?? 'whatsapp';
  const cleanText = input.text.trim();
  if (!cleanText && !input.templateName) {
    throw new Error('Texto da mensagem ou template HSM é obrigatório.');
  }

  // Enforce Meta 24h Window rule for WhatsApp free-form messages
  if (channel === 'whatsapp' && lead.whatsappWindowExpiresAt) {
    const expired = new Date(lead.whatsappWindowExpiresAt).getTime() <= Date.now();
    if (expired && !input.templateName) {
      throw new Error(
        'Janela de 24h do WhatsApp expirada. Selecione um template HSM aprovado pela Meta para reabrir o atendimento.',
      );
    }
  }

  let deliveryProvider: 'whatsapp_cloud_api' | 'evolution_api' | 'local_queue' = 'local_queue';
  const cleanPhone = lead.phone.replace(/\D/g, '');

  // Real outbound dispatch via WhatsApp Cloud API if configured on server
  const waToken = process.env.WHATSAPP_CLOUD_TOKEN?.trim();
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  const evoUrl = process.env.EVOLUTION_API_URL?.trim();
  const evoKey = process.env.EVOLUTION_API_KEY?.trim();
  const evoInstance = process.env.EVOLUTION_INSTANCE?.trim();

  if (channel === 'whatsapp' && cleanPhone) {
    if (waToken && waPhoneId) {
      const payload = input.templateName
        ? {
            messaging_product: 'whatsapp',
            to: cleanPhone,
            type: 'template',
            template: { name: input.templateName, language: { code: 'pt_BR' } },
          }
        : {
            messaging_product: 'whatsapp',
            to: cleanPhone,
            type: 'text',
            text: { body: cleanText },
          };
      const resp = await fetch(`https://graph.facebook.com/v20.0/${encodeURIComponent(waPhoneId)}/messages`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${waToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        throw new Error(`WhatsApp Cloud API retornou HTTP ${resp.status}: ${errBody.slice(0, 180)}`);
      }
      deliveryProvider = 'whatsapp_cloud_api';
    } else if (evoUrl && evoKey && evoInstance) {
      const base = evoUrl.replace(/\/$/, '');
      const resp = await fetch(`${base}/message/sendText/${encodeURIComponent(evoInstance)}`, {
        method: 'POST',
        headers: {
          apikey: evoKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          number: cleanPhone,
          text: input.templateName ? `[HSM: ${input.templateName}] ${cleanText}` : cleanText,
        }),
      });
      if (!resp.ok) {
        const errBody = await resp.text().catch(() => '');
        throw new Error(`Evolution API retornou HTTP ${resp.status}: ${errBody.slice(0, 180)}`);
      }
      deliveryProvider = 'evolution_api';
    }
  }

  const now = new Date().toISOString();
  const messageEntry: LeadMessageEntry = {
    id: `msg-${crypto.randomBytes(4).toString('hex')}`,
    direction: 'outbound',
    text: input.templateName ? `[Template ${input.templateName}] ${cleanText}` : cleanText,
    sender: input.sender?.trim() || lead.owner || 'Atendimento',
    channel,
    templateName: input.templateName,
    createdAt: now,
  };

  const prevMessages =
    lead.messages ??
    (lead.lastMessage
      ? [
          {
            id: `msg-prev-${lead.id}`,
            direction: 'inbound' as const,
            text: lead.lastMessage,
            sender: lead.name,
            channel: 'whatsapp' as const,
            createdAt: lead.updatedAt,
          },
        ]
      : []);

  const updatedLead: LeadRecord = {
    ...lead,
    stageStatus: lead.stageStatus === 'novo' ? 'em_conversa' : lead.stageStatus,
    lastMessage: messageEntry.text,
    messages: [...prevMessages, messageEntry].slice(-40),
    updatedAt: now,
  };

  const saved = await saveFunnel({
    ...funnel,
    leads: funnel.leads.map((l) => (l.id === leadId ? updatedLead : l)),
  });

  const withEvent = await ingestFunnelEvent(saved.id, {
    nodeId: lead.currentNodeId,
    leadId: lead.id,
    sessionId: lead.id,
    eventType: 'dispatch_sent',
    quantity: 1,
    value: 0,
    source: deliveryProvider,
  });

  return {
    funnel: withEvent ?? saved,
    lead: updatedLead,
    message: messageEntry,
    deliveryProvider,
  };
}

export async function advanceLeadStage(
  funnelId: string,
  leadId: string,
  explicitTargetNodeId?: string,
): Promise<{ funnel: Funnel; lead: LeadRecord } | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const lead = funnel.leads.find((l) => l.id === leadId);
  if (!lead) return null;

  let targetNodeId = explicitTargetNodeId;
  if (!targetNodeId) {
    const outEdge = funnel.edges.find((e) => e.source === lead.currentNodeId);
    targetNodeId = outEdge?.target ?? lead.currentNodeId;
  }

  const targetNode = funnel.nodes.find((n) => n.id === targetNodeId);
  const isPurchaseNode =
    targetNode?.type === 'purchase' || targetNode?.type === 'contract_won' || targetNode?.type === 'upsell';

  const nextStageStatus: LeadStageStatus = isPurchaseNode
    ? 'ganho'
    : targetNode?.type === 'checkout'
      ? 'aguardando_pagamento'
      : 'em_conversa';

  const now = new Date().toISOString();
  const sysMsg: LeadMessageEntry = {
    id: `msg-${crypto.randomBytes(4).toString('hex')}`,
    direction: 'system',
    text: `Etapa alterada para "${targetNode?.label ?? targetNodeId}"`,
    sender: 'VektorFunnel',
    channel: 'system',
    createdAt: now,
  };

  const updatedLead: LeadRecord = {
    ...lead,
    currentNodeId: targetNodeId,
    stageStatus: nextStageStatus,
    messages: [...(lead.messages ?? []), sysMsg].slice(-40),
    nextFollowUpAt: isPurchaseNode ? null : new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
    nextStep: targetNode?.whatsappConfig?.nextStep || `Avançou para ${targetNode?.label ?? 'próxima etapa'}`,
    dealValue:
      lead.dealValue > 0
        ? lead.dealValue
        : targetNode?.metrics.avgTicket ?? 0,
    updatedAt: now,
  };

  const saved = await saveFunnel({
    ...funnel,
    leads: funnel.leads.map((l) => (l.id === leadId ? updatedLead : l)),
  });

  const withEvent = await ingestFunnelEvent(saved.id, {
    nodeId: targetNodeId,
    leadId,
    sessionId: leadId,
    eventType: isPurchaseNode ? 'purchase' : 'lead',
    quantity: 1,
    value: isPurchaseNode ? updatedLead.dealValue : 0,
    source: 'lead_queue_advance',
  });

  return { funnel: withEvent ?? saved, lead: updatedLead };
}

export async function syncFunnelMetricsFromRecords(funnelId: string): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const synced = recalculateMetricsFromRecords(funnel);
  return saveFunnel(synced);
}

// ============================================================================
// Variations
// ============================================================================
export async function addVariation(
  funnelId: string,
  variationInput: Omit<FunnelVariation, 'id' | 'funnelId' | 'createdAt'>,
): Promise<FunnelVariation | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  const newVar: FunnelVariation = {
    ...variationInput,
    id: `var-${crypto.randomBytes(4).toString('hex')}`,
    funnelId,
    createdAt: new Date().toISOString(),
  };

  await saveFunnel({
    ...funnel,
    variations: [newVar, ...funnel.variations],
  });
  return newVar;
}

export async function toggleVariation(
  funnelId: string,
  variationId: string,
  isActive: boolean,
): Promise<FunnelVariation | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  let target: FunnelVariation | null = null;
  const nextVariations = funnel.variations.map((v) => {
    if (v.id === variationId) {
      target = { ...v, isActive };
      return target;
    }
    return v;
  });

  if (!target) return null;
  await saveFunnel({ ...funnel, variations: nextVariations });
  return target;
}

export async function updateVariation(
  funnelId: string,
  variationId: string,
  patch: Partial<Pick<FunnelVariation, 'isActive' | 'nodes' | 'edges' | 'name' | 'hypothesis' | 'abStats'>>,
): Promise<FunnelVariation | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  let target: FunnelVariation | null = null;
  const nextVariations = funnel.variations.map((v) => {
    if (v.id === variationId) {
      const nextNodes = Array.isArray(patch.nodes) ? patch.nodes : v.nodes;
      const nextEdges = Array.isArray(patch.edges) ? patch.edges : v.edges;
      const sim = simulateFunnelFlow(nextNodes, nextEdges);
      const baseKpis = computeFunnelKPIs(funnel);
      const varKpis = computeFunnelKPIs({ nodes: sim.nodes, edges: sim.edges });

      target = {
        ...v,
        isActive: patch.isActive !== undefined ? patch.isActive : v.isActive,
        name: typeof patch.name === 'string' ? patch.name : v.name,
        hypothesis: typeof patch.hypothesis === 'string' ? patch.hypothesis : v.hypothesis,
        abStats: patch.abStats !== undefined ? patch.abStats : v.abStats,
        nodes: sim.nodes,
        edges: sim.edges,
        projectedRevenueDelta: Math.round(varKpis.totalRevenue - baseKpis.totalRevenue),
        projectedConversionRate: varKpis.globalConversionRate,
      };
      return target;
    }
    return v;
  });

  if (!target) return null;
  await saveFunnel({ ...funnel, variations: nextVariations });
  return target;
}

export async function applyVariationToFunnel(funnelId: string, variationId: string): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const variation = funnel.variations.find((v) => v.id === variationId);
  if (!variation) return null;

  const layouted = autoLayoutFunnel(variation.nodes, variation.edges);
  return saveFunnel({
    ...funnel,
    nodes: layouted,
    edges: variation.edges,
    variations: funnel.variations.map((v) => (v.id === variationId ? { ...v, isActive: true } : v)),
  });
}

export async function deleteVariation(funnelId: string, variationId: string): Promise<boolean> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return false;
  const next = funnel.variations.filter((v) => v.id !== variationId);
  if (next.length === funnel.variations.length) return false;
  await saveFunnel({ ...funnel, variations: next });
  return true;
}

// ============================================================================
// API Keys
// ============================================================================
function toPublicApiKey(k: StoredApiKey): ApiKeyRecord {
  return {
    id: k.id,
    name: k.name,
    prefix: k.prefix,
    maskedKey: `${k.prefix}••••••••••••`,
    scopes: k.scopes,
    lastUsedAt: k.lastUsedAt,
    createdAt: k.createdAt,
  };
}

export async function listApiKeys(): Promise<ApiKeyRecord[]> {
  const prisma = getPrisma();
  if (prisma) {
    const rows = await prisma.apiKey.findMany({ orderBy: { createdAt: 'desc' } });
    if (rows.length === 0) {
      const seed = createInitialData();
      for (const k of seed.apiKeys) {
        await prisma.apiKey.create({
          data: {
            id: k.id,
            name: k.name,
            prefix: k.prefix,
            keyHash: k.keyHash,
            scopes: k.scopes,
            createdAt: new Date(k.createdAt),
          },
        });
      }
      return seed.apiKeys.map(toPublicApiKey);
    }
    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      prefix: r.prefix,
      maskedKey: `${r.prefix}••••••••••••`,
      scopes: r.scopes,
      lastUsedAt: r.lastUsedAt ? r.lastUsedAt.toISOString() : null,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  return readFileStore().apiKeys.map(toPublicApiKey);
}

export async function createApiKey(
  name: string,
  scopes: string[] = ['funnels:read', 'funnels:write', 'metrics:write', 'mcp:execute'],
): Promise<{ record: ApiKeyRecord; rawKey: string }> {
  const rawKey = `fnl_live_${crypto.randomBytes(16).toString('hex')}`;
  const prefix = rawKey.slice(0, 12);
  const now = new Date().toISOString();
  const stored: StoredApiKey = {
    id: `key-${crypto.randomBytes(4).toString('hex')}`,
    name: name.trim() || 'Nova Chave API',
    prefix,
    keyHash: hashKey(rawKey),
    scopes,
    lastUsedAt: null,
    createdAt: now,
  };

  const prisma = getPrisma();
  if (prisma) {
    await prisma.apiKey.create({
      data: {
        id: stored.id,
        name: stored.name,
        prefix: stored.prefix,
        keyHash: stored.keyHash,
        scopes: stored.scopes,
        createdAt: new Date(stored.createdAt),
      },
    });
  } else {
    const store = readFileStore();
    store.apiKeys.unshift(stored);
    writeFileStore(store);
  }

  return { record: toPublicApiKey(stored), rawKey };
}

export async function revokeApiKey(id: string): Promise<boolean> {
  const prisma = getPrisma();
  if (prisma) {
    const res = await prisma.apiKey.deleteMany({ where: { id } });
    return res.count > 0;
  }
  const store = readFileStore();
  const prev = store.apiKeys.length;
  store.apiKeys = store.apiKeys.filter((k) => k.id !== id);
  if (store.apiKeys.length !== prev) {
    writeFileStore(store);
    return true;
  }
  return false;
}

export async function verifyApiKeyWithScopes(
  rawToken: string,
): Promise<{ valid: boolean; scopes: string[] }> {
  const hashed = hashKey(rawToken);
  const prisma = getPrisma();
  if (prisma) {
    const found = await prisma.apiKey.findUnique({ where: { keyHash: hashed } });
    if (!found) return { valid: false, scopes: [] };
    await prisma.apiKey.update({ where: { id: found.id }, data: { lastUsedAt: new Date() } });
    return { valid: true, scopes: found.scopes };
  }
  const store = readFileStore();
  const match = store.apiKeys.find((k) => k.keyHash === hashed);
  if (!match) return { valid: false, scopes: [] };
  match.lastUsedAt = new Date().toISOString();
  writeFileStore(store);
  return { valid: true, scopes: match.scopes };
}

export async function verifyApiKey(rawToken: string): Promise<boolean> {
  const res = await verifyApiKeyWithScopes(rawToken);
  return res.valid;
}

export function getStorageMode(): 'postgresql-prisma' | 'local-file' {
  return process.env.DATABASE_URL?.trim() ? 'postgresql-prisma' : 'local-file';
}

export function summarizeFunnelForApi(funnel: Funnel) {
  return {
    id: funnel.id,
    name: funnel.name,
    description: funnel.description,
    category: funnel.category,
    status: funnel.status,
    mode: funnel.mode,
    companyId: funnel.companyId,
    brandId: funnel.brandId,
    nodeCount: funnel.nodes.length,
    edgeCount: funnel.edges.length,
    leadsCount: funnel.leads?.length ?? 0,
    activeVariationsCount: funnel.variations.filter((v) => v.isActive).length,
    totalVariationsCount: funnel.variations.length,
    kpis: computeFunnelKPIs(funnel),
    updatedAt: funnel.updatedAt,
  };
}

// ============================================================================
// Enterprise Organization: Companies -> Brands -> Products (Value Ladder)
// ============================================================================
export async function listEnterpriseCatalog(): Promise<{
  companies: CompanyRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
}> {
  const prisma = getPrisma();
  if (prisma) {
    const [compRows, brandRows, prodRows] = await Promise.all([
      prisma.company.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.brand.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.product.findMany({ orderBy: { createdAt: 'asc' } }),
    ]);

    if (compRows.length === 0 && brandRows.length === 0 && prodRows.length === 0) {
      const seed = buildSeedEnterpriseData();
      for (const c of seed.companies) {
        await prisma.company.create({
          data: {
            id: c.id,
            name: c.name,
            segment: c.segment ?? null,
            cnpj: c.cnpj ?? null,
            website: c.website ?? null,
            color: c.color ?? null,
            ownerRoster: (c.ownerRoster ?? null) as unknown as object,
            createdAt: new Date(c.createdAt),
            updatedAt: new Date(c.updatedAt),
          },
        });
      }
      for (const b of seed.brands) {
        await prisma.brand.create({
          data: {
            id: b.id,
            companyId: b.companyId,
            name: b.name,
            positioning: b.positioning ?? null,
            toneOfVoice: b.toneOfVoice ?? null,
            website: b.website ?? null,
            ownerRoster: (b.ownerRoster ?? null) as unknown as object,
            playbooks: (b.playbooks ?? null) as unknown as object,
            createdAt: new Date(b.createdAt),
            updatedAt: new Date(b.updatedAt),
          },
        });
      }
      for (const p of seed.products) {
        await prisma.product.create({
          data: {
            id: p.id,
            companyId: p.companyId,
            brandId: p.brandId,
            name: p.name,
            role: p.role,
            avgTicket: p.avgTicket,
            unitCost: p.unitCost ?? null,
            platform: p.platform ?? null,
            checkoutUrl: p.checkoutUrl ?? null,
            description: p.description ?? null,
            status: p.status,
            createdAt: new Date(p.createdAt),
            updatedAt: new Date(p.updatedAt),
          },
        });
      }
      return {
        companies: seed.companies,
        brands: seed.brands,
        products: seed.products,
      };
    }

    return {
      companies: compRows.map((c) => ({
        id: c.id,
        name: c.name,
        segment: c.segment ?? undefined,
        cnpj: c.cnpj ?? undefined,
        website: c.website ?? undefined,
        color: c.color ?? undefined,
        ownerRoster: Array.isArray(c.ownerRoster) ? (c.ownerRoster as string[]) : undefined,
        childFunnelId: c.childFunnelId ?? undefined,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
      brands: brandRows.map((b) => ({
        id: b.id,
        companyId: b.companyId,
        name: b.name,
        positioning: b.positioning ?? undefined,
        toneOfVoice: b.toneOfVoice ?? undefined,
        website: b.website ?? undefined,
        ownerRoster: Array.isArray(b.ownerRoster) ? (b.ownerRoster as string[]) : undefined,
        playbooks: Array.isArray(b.playbooks) ? (b.playbooks as unknown as BrandPlaybookRecord[]) : undefined,
        childFunnelId: b.childFunnelId ?? undefined,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
      })),
      products: prodRows.map((p) => ({
        id: p.id,
        companyId: p.companyId,
        brandId: p.brandId,
        name: p.name,
        role: (p.role as ValueLadderRole) || 'core',
        avgTicket: p.avgTicket,
        unitCost: p.unitCost ?? undefined,
        platform: p.platform ?? undefined,
        checkoutUrl: p.checkoutUrl ?? undefined,
        description: p.description ?? undefined,
        status: (p.status as ProductRecord['status']) || 'ativo',
        childFunnelId: p.childFunnelId ?? undefined,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      })),
    };
  }

  const store = readFileStore();
  return {
    companies: [...store.companies],
    brands: [...store.brands],
    products: [...store.products],
  };
}

export async function createCompany(input: {
  name: string;
  segment?: string;
  cnpj?: string;
  website?: string;
  color?: string;
  ownerRoster?: string[];
}): Promise<CompanyRecord> {
  const now = new Date().toISOString();
  const company: CompanyRecord = {
    id: `comp-${crypto.randomBytes(4).toString('hex')}`,
    name: input.name.trim() || 'Nova Empresa',
    segment: input.segment?.trim() || undefined,
    cnpj: input.cnpj?.trim() || undefined,
    website: input.website?.trim() || undefined,
    color: input.color?.trim() || '#2563EB',
    ownerRoster: input.ownerRoster?.filter((s) => s.trim()) ?? undefined,
    createdAt: now,
    updatedAt: now,
  };

  const prisma = getPrisma();
  if (prisma) {
    await prisma.company.create({
      data: {
        id: company.id,
        name: company.name,
        segment: company.segment ?? null,
        cnpj: company.cnpj ?? null,
        website: company.website ?? null,
        color: company.color ?? null,
        ownerRoster: (company.ownerRoster ?? null) as unknown as object,
        createdAt: new Date(now),
        updatedAt: new Date(now),
      },
    });
    return company;
  }

  const store = readFileStore();
  store.companies.push(company);
  writeFileStore(store);
  return company;
}

export async function updateCompany(
  id: string,
  patch: Partial<Omit<CompanyRecord, 'id' | 'createdAt'>>,
): Promise<CompanyRecord | null> {
  const now = new Date().toISOString();
  const prisma = getPrisma();
  if (prisma) {
    const existing = await prisma.company.findUnique({ where: { id } });
    if (!existing) return null;
    const row = await prisma.company.update({
      where: { id },
      data: {
        name: patch.name !== undefined ? patch.name.trim() : existing.name,
        segment: patch.segment !== undefined ? patch.segment || null : existing.segment,
        cnpj: patch.cnpj !== undefined ? patch.cnpj || null : existing.cnpj,
        website: patch.website !== undefined ? patch.website || null : existing.website,
        color: patch.color !== undefined ? patch.color || null : existing.color,
        ownerRoster:
          patch.ownerRoster !== undefined
            ? (patch.ownerRoster as unknown as object)
            : (existing.ownerRoster ?? undefined),
        childFunnelId:
          'childFunnelId' in patch ? patch.childFunnelId || null : existing.childFunnelId,
        updatedAt: new Date(now),
      },
    });
    return {
      id: row.id,
      name: row.name,
      segment: row.segment ?? undefined,
      cnpj: row.cnpj ?? undefined,
      website: row.website ?? undefined,
      color: row.color ?? undefined,
      ownerRoster: Array.isArray(row.ownerRoster) ? (row.ownerRoster as string[]) : undefined,
      childFunnelId: row.childFunnelId ?? undefined,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  const store = readFileStore();
  const idx = store.companies.findIndex((c) => c.id === id);
  if (idx < 0) return null;
  const updated: CompanyRecord = {
    ...store.companies[idx],
    ...patch,
    name: patch.name !== undefined ? patch.name.trim() || store.companies[idx].name : store.companies[idx].name,
    updatedAt: now,
  };
  store.companies[idx] = updated;
  writeFileStore(store);
  return updated;
}

export async function deleteCompany(id: string): Promise<boolean> {
  const prisma = getPrisma();
  if (prisma) {
    const removedProducts = await prisma.product.findMany({ where: { companyId: id }, select: { id: true } });
    const prodIds = new Set(removedProducts.map((p) => p.id));
    await prisma.funnel.updateMany({
      where: { companyId: id },
      data: { companyId: null, brandId: null },
    });
    if (prodIds.size > 0) {
      await prisma.funnelNode.updateMany({
        where: { productId: { in: Array.from(prodIds) } },
        data: { productId: null },
      });
    }
    const res = await prisma.company.deleteMany({ where: { id } });
    return res.count > 0;
  }

  const store = readFileStore();
  const prevLen = store.companies.length;
  if (!store.companies.some((c) => c.id === id)) return false;
  const removedProdIds = new Set(store.products.filter((p) => p.companyId === id).map((p) => p.id));
  store.companies = store.companies.filter((c) => c.id !== id);
  store.brands = store.brands.filter((b) => b.companyId !== id);
  store.products = store.products.filter((p) => p.companyId !== id);
  store.funnels = store.funnels.map((f) => ({
    ...f,
    companyId: f.companyId === id ? undefined : f.companyId,
    brandId: f.companyId === id ? undefined : f.brandId,
    nodes: f.nodes.map((n) => (n.productId && removedProdIds.has(n.productId) ? { ...n, productId: undefined } : n)),
  }));
  writeFileStore(store);
  return store.companies.length !== prevLen;
}

export async function createBrand(input: {
  companyId: string;
  name: string;
  positioning?: string;
  toneOfVoice?: string;
  website?: string;
  ownerRoster?: string[];
  playbooks?: BrandPlaybookRecord[];
}): Promise<BrandRecord> {
  const now = new Date().toISOString();
  const brand: BrandRecord = {
    id: `brd-${crypto.randomBytes(4).toString('hex')}`,
    companyId: input.companyId,
    name: input.name.trim() || 'Nova Marca',
    positioning: input.positioning?.trim() || undefined,
    toneOfVoice: input.toneOfVoice?.trim() || undefined,
    website: input.website?.trim() || undefined,
    ownerRoster: input.ownerRoster?.filter((s) => s.trim()) ?? undefined,
    playbooks: input.playbooks ?? [],
    createdAt: now,
    updatedAt: now,
  };

  const prisma = getPrisma();
  if (prisma) {
    await prisma.brand.create({
      data: {
        id: brand.id,
        companyId: brand.companyId,
        name: brand.name,
        positioning: brand.positioning ?? null,
        toneOfVoice: brand.toneOfVoice ?? null,
        website: brand.website ?? null,
        ownerRoster: (brand.ownerRoster ?? null) as unknown as object,
        playbooks: (brand.playbooks ?? null) as unknown as object,
        createdAt: new Date(now),
        updatedAt: new Date(now),
      },
    });
    return brand;
  }

  const store = readFileStore();
  if (!store.companies.some((c) => c.id === input.companyId)) {
    throw new Error('Empresa não encontrada.');
  }
  store.brands.push(brand);
  writeFileStore(store);
  return brand;
}

export async function updateBrand(
  id: string,
  patch: Partial<Omit<BrandRecord, 'id' | 'companyId' | 'createdAt'>>,
): Promise<BrandRecord | null> {
  const now = new Date().toISOString();
  const prisma = getPrisma();
  if (prisma) {
    const existing = await prisma.brand.findUnique({ where: { id } });
    if (!existing) return null;
    const row = await prisma.brand.update({
      where: { id },
      data: {
        name: patch.name !== undefined ? patch.name.trim() : existing.name,
        positioning: patch.positioning !== undefined ? patch.positioning || null : existing.positioning,
        toneOfVoice: patch.toneOfVoice !== undefined ? patch.toneOfVoice || null : existing.toneOfVoice,
        website: patch.website !== undefined ? patch.website || null : existing.website,
        ownerRoster:
          patch.ownerRoster !== undefined
            ? (patch.ownerRoster as unknown as object)
            : (existing.ownerRoster ?? undefined),
        playbooks:
          patch.playbooks !== undefined
            ? (patch.playbooks as unknown as object)
            : (existing.playbooks ?? undefined),
        childFunnelId:
          'childFunnelId' in patch ? patch.childFunnelId || null : existing.childFunnelId,
        updatedAt: new Date(now),
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      positioning: row.positioning ?? undefined,
      toneOfVoice: row.toneOfVoice ?? undefined,
      website: row.website ?? undefined,
      ownerRoster: Array.isArray(row.ownerRoster) ? (row.ownerRoster as string[]) : undefined,
      playbooks: Array.isArray(row.playbooks) ? (row.playbooks as unknown as BrandPlaybookRecord[]) : undefined,
      childFunnelId: row.childFunnelId ?? undefined,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  const store = readFileStore();
  const idx = store.brands.findIndex((b) => b.id === id);
  if (idx < 0) return null;
  const updated: BrandRecord = {
    ...store.brands[idx],
    ...patch,
    name: patch.name !== undefined ? patch.name.trim() || store.brands[idx].name : store.brands[idx].name,
    updatedAt: now,
  };
  store.brands[idx] = updated;
  writeFileStore(store);
  return updated;
}

export async function deleteBrand(id: string): Promise<boolean> {
  const prisma = getPrisma();
  if (prisma) {
    const removedProducts = await prisma.product.findMany({ where: { brandId: id }, select: { id: true } });
    const prodIds = new Set(removedProducts.map((p) => p.id));
    await prisma.funnel.updateMany({
      where: { brandId: id },
      data: { brandId: null },
    });
    if (prodIds.size > 0) {
      await prisma.funnelNode.updateMany({
        where: { productId: { in: Array.from(prodIds) } },
        data: { productId: null },
      });
    }
    const res = await prisma.brand.deleteMany({ where: { id } });
    return res.count > 0;
  }

  const store = readFileStore();
  if (!store.brands.some((b) => b.id === id)) return false;
  const removedProdIds = new Set(store.products.filter((p) => p.brandId === id).map((p) => p.id));
  store.brands = store.brands.filter((b) => b.id !== id);
  store.products = store.products.filter((p) => p.brandId !== id);
  store.funnels = store.funnels.map((f) => ({
    ...f,
    brandId: f.brandId === id ? undefined : f.brandId,
    nodes: f.nodes.map((n) => (n.productId && removedProdIds.has(n.productId) ? { ...n, productId: undefined } : n)),
  }));
  writeFileStore(store);
  return true;
}

export async function createProduct(input: {
  companyId?: string;
  brandId: string;
  name: string;
  role: ValueLadderRole;
  avgTicket: number;
  unitCost?: number;
  platform?: string;
  checkoutUrl?: string;
  description?: string;
  status?: ProductRecord['status'];
}): Promise<ProductRecord> {
  const now = new Date().toISOString();
  const catalog = await listEnterpriseCatalog();
  const brand = catalog.brands.find((b) => b.id === input.brandId);
  if (!brand) {
    throw new Error('Marca não encontrada para vincular este produto.');
  }

  const product: ProductRecord = {
    id: `prod-${crypto.randomBytes(4).toString('hex')}`,
    companyId: input.companyId || brand.companyId,
    brandId: brand.id,
    name: input.name.trim() || 'Novo Produto',
    role: input.role || 'core',
    avgTicket: Math.max(0, Number(input.avgTicket) || 0),
    unitCost: input.unitCost !== undefined ? Math.max(0, Number(input.unitCost) || 0) : undefined,
    platform: input.platform?.trim() || undefined,
    checkoutUrl: input.checkoutUrl?.trim() || undefined,
    description: input.description?.trim() || undefined,
    status: input.status ?? 'ativo',
    createdAt: now,
    updatedAt: now,
  };

  const prisma = getPrisma();
  if (prisma) {
    await prisma.product.create({
      data: {
        id: product.id,
        companyId: product.companyId,
        brandId: product.brandId,
        name: product.name,
        role: product.role,
        avgTicket: product.avgTicket,
        unitCost: product.unitCost ?? null,
        platform: product.platform ?? null,
        checkoutUrl: product.checkoutUrl ?? null,
        description: product.description ?? null,
        status: product.status,
        createdAt: new Date(now),
        updatedAt: new Date(now),
      },
    });
    return product;
  }

  const store = readFileStore();
  store.products.push(product);
  writeFileStore(store);
  return product;
}

export async function updateProduct(
  id: string,
  patch: Partial<Omit<ProductRecord, 'id' | 'companyId' | 'brandId' | 'createdAt'>>,
): Promise<ProductRecord | null> {
  const now = new Date().toISOString();
  const prisma = getPrisma();
  if (prisma) {
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) return null;
    const row = await prisma.product.update({
      where: { id },
      data: {
        name: patch.name !== undefined ? patch.name.trim() : existing.name,
        role: patch.role ?? existing.role,
        avgTicket: patch.avgTicket !== undefined ? Math.max(0, Number(patch.avgTicket) || 0) : existing.avgTicket,
        unitCost: patch.unitCost !== undefined ? patch.unitCost : existing.unitCost,
        platform: patch.platform !== undefined ? patch.platform || null : existing.platform,
        checkoutUrl: patch.checkoutUrl !== undefined ? patch.checkoutUrl || null : existing.checkoutUrl,
        description: patch.description !== undefined ? patch.description || null : existing.description,
        status: patch.status ?? existing.status,
        childFunnelId:
          'childFunnelId' in patch ? patch.childFunnelId || null : existing.childFunnelId,
        updatedAt: new Date(now),
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      brandId: row.brandId,
      name: row.name,
      role: row.role as ValueLadderRole,
      avgTicket: row.avgTicket,
      unitCost: row.unitCost ?? undefined,
      platform: row.platform ?? undefined,
      checkoutUrl: row.checkoutUrl ?? undefined,
      description: row.description ?? undefined,
      status: row.status as ProductRecord['status'],
      childFunnelId: row.childFunnelId ?? undefined,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  const store = readFileStore();
  const idx = store.products.findIndex((p) => p.id === id);
  if (idx < 0) return null;
  const updated: ProductRecord = {
    ...store.products[idx],
    ...patch,
    name: patch.name !== undefined ? patch.name.trim() || store.products[idx].name : store.products[idx].name,
    avgTicket:
      patch.avgTicket !== undefined
        ? Math.max(0, Number(patch.avgTicket) || 0)
        : store.products[idx].avgTicket,
    updatedAt: now,
  };
  store.products[idx] = updated;
  writeFileStore(store);
  return updated;
}

export async function deleteProduct(id: string): Promise<boolean> {
  const prisma = getPrisma();
  if (prisma) {
    await prisma.funnelNode.updateMany({
      where: { productId: id },
      data: { productId: null },
    });
    const res = await prisma.product.deleteMany({ where: { id } });
    return res.count > 0;
  }

  const store = readFileStore();
  if (!store.products.some((p) => p.id === id)) return false;
  store.products = store.products.filter((p) => p.id !== id);
  store.funnels = store.funnels.map((f) => ({
    ...f,
    nodes: f.nodes.map((n) => (n.productId === id ? { ...n, productId: undefined } : n)),
  }));
  writeFileStore(store);
  return true;
}

export async function assignFunnelToBrand(
  funnelId: string,
  brandId: string | null,
): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  if (!brandId) {
    return saveFunnel({
      ...funnel,
      brandId: undefined,
      companyId: undefined,
    });
  }

  const catalog = await listEnterpriseCatalog();
  const brand = catalog.brands.find((b) => b.id === brandId);
  if (!brand) {
    throw new Error('Marca não encontrada.');
  }

  const shouldInheritRoster =
    (!funnel.ownerRoster || funnel.ownerRoster.length === 0) &&
    brand.ownerRoster &&
    brand.ownerRoster.length > 0;

  return saveFunnel({
    ...funnel,
    brandId: brand.id,
    companyId: brand.companyId,
    ownerRoster: shouldInheritRoster ? [...(brand.ownerRoster ?? [])] : funnel.ownerRoster,
  });
}

export interface BrandAiContext {
  companyName?: string;
  brandName: string;
  positioning?: string;
  toneOfVoice?: string;
  products: Array<{
    id: string;
    name: string;
    role: string;
    avgTicket: number;
    platform?: string;
  }>;
  playbooks: Array<{
    title: string;
    category: string;
    content: string;
  }>;
}

export async function getBrandContextForAi(
  brandId?: string | null,
): Promise<BrandAiContext | undefined> {
  if (!brandId) return undefined;
  const catalog = await listEnterpriseCatalog();
  const brand = catalog.brands.find((b) => b.id === brandId);
  if (!brand) return undefined;
  const company = catalog.companies.find((c) => c.id === brand.companyId);
  const products = catalog.products
    .filter((p) => p.brandId === brand.id && p.status !== 'arquivado')
    .map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      avgTicket: p.avgTicket,
      platform: p.platform,
    }));
  const playbooks = (brand.playbooks ?? []).map((pb) => ({
    title: pb.title,
    category: pb.category,
    content: pb.content,
  }));

  return {
    companyName: company?.name,
    brandName: brand.name,
    positioning: brand.positioning,
    toneOfVoice: brand.toneOfVoice,
    products,
    playbooks,
  };
}

// ============================================================================
// Torre de Controle: URL Guard, Audit Log, Draft/Publish, LGPD, Alerts & Logs
// ============================================================================
export function validateSafeWebhookUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL do webhook inválida.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Apenas URLs HTTP ou HTTPS são permitidas.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.startsWith('169.254.') ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
  ) {
    throw new Error('Por segurança, endereços locais ou redes privadas não são permitidos em webhooks de saída.');
  }
  return parsed.toString();
}

function appendWebhookLogEntry(
  store: StoreData,
  entry: Omit<WebhookDeliveryLog, 'id' | 'createdAt' | 'lastAttemptAt'>,
): WebhookDeliveryLog {
  const now = new Date().toISOString();
  const log: WebhookDeliveryLog = {
    ...entry,
    id: `whl-${crypto.randomBytes(4).toString('hex')}`,
    createdAt: now,
    lastAttemptAt: now,
  };
  store.webhookLogs = [log, ...(store.webhookLogs ?? [])].slice(0, 200);
  writeFileStore(store);
  return log;
}

export function appendAuditLog(input: {
  funnelId?: string;
  actor: string;
  action: string;
  summary: string;
}): AuditLogEntry {
  const store = readFileStore();
  const entry: AuditLogEntry = {
    id: `aud-${crypto.randomBytes(4).toString('hex')}`,
    funnelId: input.funnelId,
    actor: input.actor.trim() || 'Operador Workspace',
    action: input.action,
    summary: input.summary,
    createdAt: new Date().toISOString(),
  };
  store.auditLogs = [entry, ...(store.auditLogs ?? [])].slice(0, 250);
  writeFileStore(store);
  return entry;
}

export function isContactSuppressed(params: {
  email?: string;
  phone?: string;
  brandId?: string;
}): boolean {
  const store = readFileStore();
  const list = store.suppressionList ?? [];
  if (list.length === 0) return false;
  const email = (params.email ?? '').trim().toLowerCase();
  const phoneDigits = (params.phone ?? '').replace(/\D/g, '');
  return list.some((entry) => {
    const scopeMatches = !entry.brandId || !params.brandId || entry.brandId === params.brandId;
    if (!scopeMatches) return false;
    const eMatch = email && entry.email && entry.email.toLowerCase() === email;
    const pMatch =
      phoneDigits.length >= 8 &&
      entry.phone &&
      entry.phone.replace(/\D/g, '').slice(-9) === phoneDigits.slice(-9);
    return Boolean(eMatch || pMatch);
  });
}

export async function listSuppressionEntries(): Promise<SuppressionEntry[]> {
  const store = readFileStore();
  return [...(store.suppressionList ?? [])];
}

export async function addSuppressionEntry(input: {
  brandId?: string;
  email?: string;
  phone?: string;
  reason?: string;
  legalBasis?: LegalBasisType;
  sourceFunnelId?: string;
}): Promise<SuppressionEntry> {
  const email = input.email?.trim().toLowerCase() || undefined;
  const phone = input.phone?.trim() || undefined;
  if (!email && !phone) {
    throw new Error('Informe ao menos e-mail ou telefone para registrar opt-out LGPD.');
  }
  const store = readFileStore();
  const list = store.suppressionList ?? [];
  const existing = list.find(
    (s) =>
      (s.brandId ?? '') === (input.brandId ?? '') &&
      ((email && s.email === email) || (phone && s.phone === phone)),
  );
  if (existing) return existing;

  const entry: SuppressionEntry = {
    id: `sup-${crypto.randomBytes(4).toString('hex')}`,
    brandId: input.brandId || undefined,
    email,
    phone,
    reason: input.reason?.trim() || 'Solicitação de descadastro (opt-out)',
    legalBasis: input.legalBasis ?? 'consentimento',
    sourceFunnelId: input.sourceFunnelId,
    createdAt: new Date().toISOString(),
  };
  store.suppressionList = [entry, ...list];

  // Propagate optedOut flag across matching leads in the same brand (or globally)
  const phoneDigits = phone?.replace(/\D/g, '') ?? '';
  store.funnels = store.funnels.map((f) => {
    if (entry.brandId && f.brandId && f.brandId !== entry.brandId) return f;
    let touched = false;
    const nextLeads = f.leads.map((l) => {
      const eMatch = email && l.email.toLowerCase() === email;
      const pMatch =
        phoneDigits.length >= 8 &&
        l.phone.replace(/\D/g, '').slice(-9) === phoneDigits.slice(-9);
      if (eMatch || pMatch) {
        touched = true;
        return { ...l, optedOut: true, optedOutAt: entry.createdAt };
      }
      return l;
    });
    return touched ? { ...f, leads: nextLeads } : f;
  });

  writeFileStore(store);
  appendAuditLog({
    funnelId: input.sourceFunnelId,
    actor: 'Governança LGPD',
    action: 'lgpd_opt_out',
    summary: `Bloqueio global adicionado (${email || phone})${entry.brandId ? ' na marca' : ' global'}.`,
  });
  return entry;
}

export async function removeSuppressionEntry(id: string): Promise<boolean> {
  const store = readFileStore();
  const prev = store.suppressionList ?? [];
  const next = prev.filter((s) => s.id !== id);
  if (next.length === prev.length) return false;
  store.suppressionList = next;
  writeFileStore(store);
  return true;
}

export async function optOutLeadInFunnel(
  funnelId: string,
  leadId: string,
  reason = 'Pediu SAIR na conversa',
): Promise<{ funnel: Funnel; suppression: SuppressionEntry } | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const lead = funnel.leads.find((l) => l.id === leadId);
  if (!lead) return null;

  const suppression = await addSuppressionEntry({
    brandId: funnel.brandId,
    email: lead.email || undefined,
    phone: lead.phone || undefined,
    reason,
    sourceFunnelId: funnelId,
  });

  const now = new Date().toISOString();
  const nextLeads = funnel.leads.map((l) =>
    l.id === leadId
      ? {
          ...l,
          optedOut: true,
          optedOutAt: now,
          touchpoints: [
            {
              id: `tp-${crypto.randomBytes(4).toString('hex')}`,
              type: 'opt_out' as const,
              label: reason,
              createdAt: now,
            },
            ...(l.touchpoints ?? []),
          ].slice(0, 30),
        }
      : l,
  );
  const saved = await saveFunnel({ ...funnel, leads: nextLeads });
  return { funnel: saved, suppression };
}

export async function anonymizeLeadRecord(
  funnelId: string,
  leadId: string,
  actor = 'Operador LGPD',
): Promise<{ funnel: Funnel; lead: LeadRecord } | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const lead = funnel.leads.find((l) => l.id === leadId);
  if (!lead) return null;

  const now = new Date().toISOString();
  const anonToken = leadId.slice(-4).toUpperCase();
  const anonymized: LeadRecord = {
    ...lead,
    name: `Titular Anonimizado #${anonToken}`,
    email: `anon-${anonToken.toLowerCase()}@redigido.lgpd`,
    phone: '',
    cookieId: undefined,
    identityAliases: [],
    lastMessage: '[Conteúdo removido conforme solicitação LGPD]',
    messages: [],
    optedOut: true,
    optedOutAt: lead.optedOutAt ?? now,
    anonymized: true,
    anonymizedAt: now,
    nextStep: 'Dados pessoais anonimizados (receita agregada preservada)',
    updatedAt: now,
  };

  const saved = await saveFunnel({
    ...funnel,
    leads: funnel.leads.map((l) => (l.id === leadId ? anonymized : l)),
  });
  appendAuditLog({
    funnelId,
    actor,
    action: 'lgpd_anonymize',
    summary: `Lead #${anonToken} anonimizado mantendo apenas métricas agregadas de receita.`,
  });
  return { funnel: saved, lead: anonymized };
}

export async function publishFunnelDraft(
  funnelId: string,
  actor = 'Operador Workspace',
  note?: string,
): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const now = new Date().toISOString();
  const nextNum = (funnel.publishedSnapshot?.versionNumber ?? 0) + 1;
  const label = `Publicado v${nextNum}`;
  const snapshot = {
    versionNumber: nextNum,
    label,
    nodes: JSON.parse(JSON.stringify(funnel.nodes)) as FunnelNode[],
    edges: JSON.parse(JSON.stringify(funnel.edges)) as FunnelEdge[],
    zones: funnel.zones ? (JSON.parse(JSON.stringify(funnel.zones)) as FunnelZone[]) : undefined,
    mode: funnel.mode,
    publishedAt: now,
    publishedBy: actor,
    note: note?.trim() || undefined,
  };

  const withVersion = appendVersionSnapshotToFunnel(funnel, {
    label,
    source: 'manual_save',
    summary: note?.trim() || `Publicação oficial em produção (${funnel.nodes.length} nós)`,
  });

  const saved = await saveFunnel({
    ...withVersion,
    status: 'ativo',
    publishedSnapshot: snapshot,
    hasUnpublishedChanges: false,
    publishedAt: now,
    publishedBy: actor,
  });

  appendAuditLog({
    funnelId,
    actor,
    action: 'funnel_publish',
    summary: `${label} colocado no ar${note?.trim() ? `: ${note.trim()}` : '.'}`,
  });

  void dispatchOutboundAlert('funnel_published', {
    funnelId,
    funnelName: saved.name,
    brandId: saved.brandId,
    summary: `Funil "${saved.name}" publicado como ${label} por ${actor}.`,
  });

  return saved;
}

export async function discardFunnelDraft(
  funnelId: string,
  actor = 'Operador Workspace',
): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel || !funnel.publishedSnapshot) return null;
  const snap = funnel.publishedSnapshot;
  const saved = await saveFunnel({
    ...funnel,
    nodes: JSON.parse(JSON.stringify(snap.nodes)),
    edges: JSON.parse(JSON.stringify(snap.edges)),
    zones: snap.zones ? JSON.parse(JSON.stringify(snap.zones)) : undefined,
    mode: snap.mode,
    hasUnpublishedChanges: false,
    updatedAt: new Date().toISOString(),
  });
  appendAuditLog({
    funnelId,
    actor,
    action: 'draft_discard',
    summary: `Rascunho descartado. Canvas restaurado para ${snap.label}.`,
  });
  return saved;
}

export async function reconcileUnattributedEvent(
  funnelId: string,
  eventId: string,
  utmSource: string,
  utmCampaign?: string,
): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;
  const now = new Date().toISOString();
  const nextEvents = (funnel.recentEvents ?? []).map((ev) =>
    ev.id === eventId
      ? {
          ...ev,
          utmSource: utmSource.trim() || 'direto',
          utmCampaign: utmCampaign?.trim() || ev.utmCampaign,
          unattributed: false,
          reconciledAt: now,
        }
      : ev,
  );
  const saved = await saveFunnel({ ...funnel, recentEvents: nextEvents });
  appendAuditLog({
    funnelId,
    actor: 'Torre de Controle',
    action: 'event_reconcile',
    summary: `Evento ${eventId} atribuído manualmente para "${utmSource.trim()}".`,
  });
  return saved;
}

export async function listOutboundWebhookRules(): Promise<OutboundWebhookRule[]> {
  const store = readFileStore();
  return [...(store.outboundRules ?? [])];
}

export async function createOutboundWebhookRule(input: {
  name: string;
  url: string;
  brandId?: string;
  events: AlertEventType[];
  active?: boolean;
  secretHeader?: string;
}): Promise<OutboundWebhookRule> {
  const safeUrl = validateSafeWebhookUrl(input.url);
  const store = readFileStore();
  const rule: OutboundWebhookRule = {
    id: `owh-${crypto.randomBytes(4).toString('hex')}`,
    name: input.name.trim() || 'Webhook de Alerta',
    url: safeUrl,
    brandId: input.brandId || undefined,
    events: input.events.length > 0 ? input.events : ['roas_below_breakeven'],
    active: input.active ?? true,
    secretHeader: input.secretHeader?.trim() || undefined,
    lastTriggeredAt: null,
    createdAt: new Date().toISOString(),
  };
  store.outboundRules = [rule, ...(store.outboundRules ?? [])];
  writeFileStore(store);
  return rule;
}

export async function updateOutboundWebhookRule(
  id: string,
  patch: Partial<Omit<OutboundWebhookRule, 'id' | 'createdAt'>>,
): Promise<OutboundWebhookRule | null> {
  const store = readFileStore();
  const list = store.outboundRules ?? [];
  const idx = list.findIndex((r) => r.id === id);
  if (idx < 0) return null;
  const safeUrl = patch.url !== undefined ? validateSafeWebhookUrl(patch.url) : list[idx].url;
  const updated: OutboundWebhookRule = {
    ...list[idx],
    ...patch,
    url: safeUrl,
  };
  list[idx] = updated;
  store.outboundRules = list;
  writeFileStore(store);
  return updated;
}

export async function deleteOutboundWebhookRule(id: string): Promise<boolean> {
  const store = readFileStore();
  const prev = store.outboundRules ?? [];
  const next = prev.filter((r) => r.id !== id);
  if (next.length === prev.length) return false;
  store.outboundRules = next;
  writeFileStore(store);
  return true;
}

export async function dispatchOutboundAlert(
  eventType: AlertEventType,
  context: {
    funnelId?: string;
    funnelName?: string;
    brandId?: string;
    summary: string;
    metrics?: Record<string, number | string>;
    onlyRuleId?: string;
  },
): Promise<{ dispatched: number; logs: WebhookDeliveryLog[] }> {
  const store = readFileStore();
  const rules = (store.outboundRules ?? []).filter((r) => {
    if (context.onlyRuleId) return r.id === context.onlyRuleId;
    if (!r.active) return false;
    if (!r.events.includes(eventType)) return false;
    if (r.brandId && context.brandId && r.brandId !== context.brandId) return false;
    return true;
  });

  const logs: WebhookDeliveryLog[] = [];
  for (const rule of rules) {
    const payload = {
      source: 'vektorfunnel',
      eventType,
      funnelId: context.funnelId,
      funnelName: context.funnelName,
      summary: context.summary,
      metrics: context.metrics ?? {},
      timestamp: new Date().toISOString(),
    };

    try {
      const safeUrl = validateSafeWebhookUrl(rule.url);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (rule.secretHeader) headers['X-Vektor-Secret'] = rule.secretHeader;
      const resp = await fetch(safeUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(6000),
      });
      const log = appendWebhookLogEntry(store, {
        direction: 'outbound',
        provider: rule.name,
        funnelId: context.funnelId,
        ruleId: rule.id,
        targetUrl: safeUrl,
        eventKey: `${eventType}:${Date.now()}`,
        status: resp.ok ? 'success' : 'failed',
        httpStatus: resp.status,
        attempts: 1,
        payloadSummary: context.summary,
        errorMessage: resp.ok ? undefined : `Endpoint retornou HTTP ${resp.status}`,
        rawPayload: payload,
      });
      rule.lastTriggeredAt = log.lastAttemptAt;
      logs.push(log);
    } catch (err: unknown) {
      const log = appendWebhookLogEntry(store, {
        direction: 'outbound',
        provider: rule.name,
        funnelId: context.funnelId,
        ruleId: rule.id,
        targetUrl: rule.url,
        eventKey: `${eventType}:${Date.now()}`,
        status: 'failed',
        attempts: 1,
        payloadSummary: context.summary,
        errorMessage: err instanceof Error ? err.message : 'Falha de conexão com endpoint externo.',
        rawPayload: payload,
      });
      logs.push(log);
    }
  }

  writeFileStore(store);
  return { dispatched: logs.length, logs };
}

export async function retryWebhookLogEntry(logId: string): Promise<WebhookDeliveryLog | null> {
  const store = readFileStore();
  const list = store.webhookLogs ?? [];
  const idx = list.findIndex((l) => l.id === logId);
  if (idx < 0) return null;
  const target = list[idx];
  const now = new Date().toISOString();

  if (target.direction === 'outbound' && target.targetUrl) {
    try {
      const safeUrl = validateSafeWebhookUrl(target.targetUrl);
      const resp = await fetch(safeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(target.rawPayload ?? { retry: true, summary: target.payloadSummary }),
        signal: AbortSignal.timeout(6000),
      });
      const updated: WebhookDeliveryLog = {
        ...target,
        status: resp.ok ? 'success' : 'failed',
        httpStatus: resp.status,
        attempts: target.attempts + 1,
        errorMessage: resp.ok ? undefined : `HTTP ${resp.status} na tentativa #${target.attempts + 1}`,
        lastAttemptAt: now,
      };
      list[idx] = updated;
      store.webhookLogs = list;
      writeFileStore(store);
      return updated;
    } catch (err: unknown) {
      const updated: WebhookDeliveryLog = {
        ...target,
        status: 'failed',
        attempts: target.attempts + 1,
        errorMessage: err instanceof Error ? err.message : 'Erro de rede ao reenviar.',
        lastAttemptAt: now,
      };
      list[idx] = updated;
      store.webhookLogs = list;
      writeFileStore(store);
      return updated;
    }
  }

  const updated: WebhookDeliveryLog = {
    ...target,
    status: 'reconciled',
    attempts: target.attempts + 1,
    errorMessage: undefined,
    lastAttemptAt: now,
  };
  list[idx] = updated;
  store.webhookLogs = list;
  writeFileStore(store);
  return updated;
}

export async function recordInboundWebhookLog(input: {
  provider: string;
  funnelId: string;
  eventKey?: string;
  status: WebhookDeliveryLog['status'];
  payloadSummary: string;
  errorMessage?: string;
  rawPayload?: Record<string, unknown>;
}): Promise<WebhookDeliveryLog> {
  const store = readFileStore();
  return appendWebhookLogEntry(store, {
    direction: 'inbound',
    provider: input.provider,
    funnelId: input.funnelId,
    eventKey: input.eventKey,
    status: input.status,
    attempts: 1,
    payloadSummary: input.payloadSummary,
    errorMessage: input.errorMessage,
    rawPayload: input.rawPayload,
  });
}

export async function evaluateFunnelAlerts(funnelId: string): Promise<{
  triggeredAlerts: Array<{ eventType: AlertEventType; summary: string }>;
  dispatchedCount: number;
}> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return { triggeredAlerts: [], dispatchedCount: 0 };

  const kpis = computeFunnelKPIs(funnel);
  const triggered: Array<{ eventType: AlertEventType; summary: string }> = [];

  if (kpis.totalCost > 0 && kpis.roas < 1.0) {
    triggered.push({
      eventType: 'roas_below_breakeven',
      summary: `ROAS do funil "${funnel.name}" está em ${kpis.roas}x (abaixo do break-even 1.0x).`,
    });
  }
  if (kpis.expiringWindowsCount > 0) {
    triggered.push({
      eventType: 'window_24h_expiring',
      summary: `${kpis.expiringWindowsCount} lead(s) com janela de 24h do WhatsApp vencendo em "${funnel.name}".`,
    });
  }
  if (kpis.overdueFollowUpsCount > 0) {
    triggered.push({
      eventType: 'hot_lead_sla',
      summary: `${kpis.overdueFollowUpsCount} lead(s) quente(s) com SLA de follow-up atrasado em "${funnel.name}".`,
    });
  }
  const failNode = funnel.nodes.find((n) => n.type === 'delivery_failed');
  if (failNode && kpis.totalTraffic > 0) {
    const failRate = (failNode.metrics.visitors / kpis.totalTraffic) * 100;
    if (failRate > 8) {
      triggered.push({
        eventType: 'delivery_fail_high',
        summary: `Taxa de não-entrega em "${funnel.name}" atingiu ${failRate.toFixed(1)}% (acima do limite de 8%).`,
      });
    }
  }
  const unattr = (funnel.recentEvents ?? []).filter((e) => e.unattributed).length;
  if (unattr > 0) {
    triggered.push({
      eventType: 'unattributed_purchase',
      summary: `${unattr} compra(s) sem origem aguardando conciliação em "${funnel.name}".`,
    });
  }

  let dispatchedCount = 0;
  for (const al of triggered) {
    const res = await dispatchOutboundAlert(al.eventType, {
      funnelId: funnel.id,
      funnelName: funnel.name,
      brandId: funnel.brandId,
      summary: al.summary,
    });
    dispatchedCount += res.dispatched;
  }

  return { triggeredAlerts: triggered, dispatchedCount };
}

export async function getControlTowerSummary(): Promise<{
  suppressionList: SuppressionEntry[];
  outboundRules: OutboundWebhookRule[];
  webhookLogs: WebhookDeliveryLog[];
  auditLogs: AuditLogEntry[];
  unattributedEvents: Array<FunnelEventRecord & { funnelName: string }>;
  stats: {
    duplicatesBlocked: number;
    failedDeliveries: number;
    suppressedContacts: number;
    unattributedCount: number;
    stitchedLeadsCount: number;
  };
}> {
  const store = readFileStore();
  const webhookLogs = [...(store.webhookLogs ?? [])];
  const suppressionList = [...(store.suppressionList ?? [])];
  const outboundRules = [...(store.outboundRules ?? [])];
  const auditLogs = [...(store.auditLogs ?? [])];
  const unattributedEvents: Array<FunnelEventRecord & { funnelName: string }> = [];
  let stitchedLeadsCount = 0;

  for (const f of store.funnels) {
    for (const ev of f.recentEvents ?? []) {
      if (ev.unattributed) {
        unattributedEvents.push({ ...ev, funnelName: f.name });
      }
    }
    for (const l of f.leads ?? []) {
      if ((l.touchpoints?.length ?? 0) >= 2 || (l.identityAliases?.length ?? 0) >= 2) {
        stitchedLeadsCount += 1;
      }
    }
  }

  return {
    suppressionList,
    outboundRules,
    webhookLogs,
    auditLogs,
    unattributedEvents: unattributedEvents.slice(0, 50),
    stats: {
      duplicatesBlocked: webhookLogs.filter((l) => l.status === 'duplicate').length,
      failedDeliveries: webhookLogs.filter((l) => l.status === 'failed').length,
      suppressedContacts: suppressionList.length,
      unattributedCount: unattributedEvents.length,
      stitchedLeadsCount,
    },
  };
}

// ============================================================================
// Universal Fractal Sub-Funnel Operations (Unlimited Depth + Anti-Loop)
// ============================================================================

function buildStarterSubfunnelGraph(ownerLabel: string): {
  nodes: FunnelNode[];
  edges: FunnelEdge[];
  ports: NonNullable<Funnel['interfacePorts']>;
} {
  const inId = `sub-in-${crypto.randomBytes(2).toString('hex')}`;
  const midId = `sub-mid-${crypto.randomBytes(2).toString('hex')}`;
  const outOkId = `sub-ok-${crypto.randomBytes(2).toString('hex')}`;
  const outAltId = `sub-alt-${crypto.randomBytes(2).toString('hex')}`;

  return {
    nodes: [
      {
        id: inId,
        type: 'landing',
        category: 'page',
        label: `Entrada · ${ownerLabel}`,
        subtitle: 'Porta de entrada da camada',
        x: 60,
        y: 120,
        metrics: { visitors: 1000, conversions: 650, conversionRate: 65, cost: 0, revenue: 0 },
      },
      {
        id: midId,
        type: 'condition_if',
        category: 'action',
        label: 'Ação Principal / Retenção',
        subtitle: 'Etapa central interna',
        x: 420,
        y: 120,
        metrics: { visitors: 650, conversions: 260, conversionRate: 40, cost: 0, revenue: 0 },
      },
      {
        id: outOkId,
        type: 'purchase',
        category: 'action',
        label: 'Saída Positiva (Avança)',
        subtitle: 'Retorna para o fluxo mãe',
        x: 780,
        y: 40,
        metrics: { visitors: 260, conversions: 260, conversionRate: 100, cost: 0, revenue: 0 },
      },
      {
        id: outAltId,
        type: 'wa_no_reply',
        category: 'action',
        label: 'Saída Alternativa / Recuperação',
        subtitle: 'Retorna para follow-up',
        x: 780,
        y: 250,
        metrics: { visitors: 390, conversions: 0, conversionRate: 0, cost: 0, revenue: 0 },
      },
    ],
    edges: [
      {
        id: `e-${crypto.randomBytes(2).toString('hex')}`,
        source: inId,
        target: midId,
        label: 'Engajou',
        conversionRate: 65,
        volume: 650,
        edgeKind: 'default',
      },
      {
        id: `e-${crypto.randomBytes(2).toString('hex')}`,
        source: midId,
        target: outOkId,
        label: 'Avançou',
        conversionRate: 40,
        volume: 260,
        edgeKind: 'positive',
      },
      {
        id: `e-${crypto.randomBytes(2).toString('hex')}`,
        source: midId,
        target: outAltId,
        label: 'Não avançou',
        conversionRate: 60,
        volume: 390,
        edgeKind: 'recovery',
      },
    ],
    ports: [
      { id: `p-in-${inId}`, direction: 'in', label: `Entrada · ${ownerLabel}`, nodeId: inId },
      { id: `p-out-${outOkId}`, direction: 'out', label: 'Avançou (CTA / Sim)', nodeId: outOkId },
      { id: `p-out-${outAltId}`, direction: 'out', label: 'Recuperação / Saída', nodeId: outAltId },
    ],
  };
}

export async function createSubfunnelForEntity(input: {
  name?: string;
  description?: string;
  ownerEntityType: FunnelOwnerEntityType;
  ownerEntityId: string;
  ownerEntityLabel: string;
  parentFunnelId?: string;
  companyId?: string;
  brandId?: string;
  category?: FunnelCategory;
  migrateLegacySubflow?: boolean;
  syncMode?: FunnelMetricSyncMode;
  emptyMode?: boolean;
  nodes?: FunnelNode[];
  edges?: FunnelEdge[];
  zones?: FunnelZone[];
}): Promise<{ childFunnel: Funnel; parentFunnel: Funnel | null }> {
  const [allFunnels, catalog] = await Promise.all([listFunnels(), listEnterpriseCatalog()]);
  const now = new Date().toISOString();

  const parentFunnel: Funnel | null = input.parentFunnelId
    ? allFunnels.find((f) => f.id === input.parentFunnelId) ?? null
    : null;

  let resolvedCompanyId = input.companyId ?? parentFunnel?.companyId;
  let resolvedBrandId = input.brandId ?? parentFunnel?.brandId;
  let inheritedRoster = parentFunnel?.ownerRoster ? [...parentFunnel.ownerRoster] : undefined;

  if (input.ownerEntityType === 'company') {
    const comp = catalog.companies.find((c) => c.id === input.ownerEntityId);
    if (comp) {
      resolvedCompanyId = comp.id;
      inheritedRoster = comp.ownerRoster ? [...comp.ownerRoster] : inheritedRoster;
    }
  } else if (input.ownerEntityType === 'brand') {
    const br = catalog.brands.find((b) => b.id === input.ownerEntityId);
    if (br) {
      resolvedCompanyId = br.companyId;
      resolvedBrandId = br.id;
      inheritedRoster = br.ownerRoster ? [...br.ownerRoster] : inheritedRoster;
    }
  } else if (input.ownerEntityType === 'product') {
    const prod = catalog.products.find((p) => p.id === input.ownerEntityId);
    if (prod) {
      resolvedCompanyId = prod.companyId;
      resolvedBrandId = prod.brandId;
    }
  }

  let initialNodes: FunnelNode[] = input.nodes ?? [];
  let initialEdges: FunnelEdge[] = input.edges ?? [];
  let initialZones: FunnelZone[] | undefined = input.zones;
  let initialPorts: Funnel['interfacePorts'] = [];

  if (
    input.migrateLegacySubflow &&
    parentFunnel &&
    input.ownerEntityType === 'node'
  ) {
    const parentNode = parentFunnel.nodes.find((n) => n.id === input.ownerEntityId);
    if (parentNode?.subflow?.nodes?.length) {
      initialNodes = JSON.parse(JSON.stringify(parentNode.subflow.nodes));
      initialEdges = JSON.parse(JSON.stringify(parentNode.subflow.edges ?? []));
      initialZones = parentNode.subflow.zones ? JSON.parse(JSON.stringify(parentNode.subflow.zones)) : undefined;
    }
  }

  if (initialNodes.length === 0) {
    if (!input.emptyMode) {
      const starter = buildStarterSubfunnelGraph(input.ownerEntityLabel || 'Subfunil');
      initialNodes = starter.nodes;
      initialEdges = starter.edges;
      initialPorts = starter.ports;
    }
  } else if (!input.nodes?.length || input.nodes.every((n) => n.x === 0 && n.y === 0)) {
    initialNodes = autoLayoutFunnel(initialNodes, initialEdges);
  }

  const childFunnel: Funnel = {
    id: `fnl-${crypto.randomBytes(4).toString('hex')}`,
    name: input.name?.trim() || `Subfunil · ${input.ownerEntityLabel}`,
    description:
      input.description?.trim() ||
      `Camada interna vinculada a ${input.ownerEntityLabel}.`,
    category: input.category ?? parentFunnel?.category ?? 'perpetuo',
    status: 'ativo',
    mode: parentFunnel?.mode ?? 'simulate',
    currency: parentFunnel?.currency ?? 'BRL',
    companyId: resolvedCompanyId,
    brandId: resolvedBrandId,
    parentFunnelId: parentFunnel?.id,
    ownerEntityType: input.ownerEntityType,
    ownerEntityId: input.ownerEntityId,
    ownerEntityLabel: input.ownerEntityLabel,
    isSubfunnel: true,
    interfacePorts: initialPorts,
    metricSyncMode: input.syncMode ?? 'manual',
    subfunnelLinks: {},
    zones: initialZones,
    ownerRoster: inheritedRoster,
    nodes: initialNodes,
    edges: initialEdges,
    leads: [],
    variations: [],
    recentEvents: [],
    createdAt: now,
    updatedAt: now,
  };

  await saveFunnel(childFunnel);

  let updatedParent: Funnel | null = parentFunnel;
  // Wire back-reference on owner entity (works on both PostgreSQL/Prisma and local file store)
  if (input.ownerEntityType === 'company') {
    await updateCompany(input.ownerEntityId, { childFunnelId: childFunnel.id });
  } else if (input.ownerEntityType === 'brand') {
    await updateBrand(input.ownerEntityId, { childFunnelId: childFunnel.id });
  } else if (input.ownerEntityType === 'product') {
    await updateProduct(input.ownerEntityId, { childFunnelId: childFunnel.id });
  } else if (parentFunnel && input.ownerEntityType === 'node') {
    updatedParent = await saveFunnel({
      ...parentFunnel,
      nodes: parentFunnel.nodes.map((n) =>
        n.id === input.ownerEntityId
          ? {
              ...n,
              childFunnelId: childFunnel.id,
              childFunnelRelation: 'owned',
              childFunnelSyncMode: input.syncMode ?? 'manual',
            }
          : n,
      ),
      updatedAt: now,
    });
  } else if (parentFunnel) {
    const linkKey =
      input.ownerEntityType === 'funnel'
        ? `funnel:${childFunnel.id}`
        : `${input.ownerEntityType}:${input.ownerEntityId}`;
    updatedParent = await saveFunnel({
      ...parentFunnel,
      subfunnelLinks: {
        ...(parentFunnel.subfunnelLinks ?? {}),
        [linkKey]: childFunnel.id,
      },
      updatedAt: now,
    });
  }

  return { childFunnel, parentFunnel: updatedParent };
}

export async function linkExistingSubfunnel(input: {
  childFunnelId: string;
  ownerEntityType: FunnelOwnerEntityType;
  ownerEntityId: string;
  ownerEntityLabel?: string;
  parentFunnelId?: string;
  relation?: SubfunnelRelationMode;
  syncMode?: FunnelMetricSyncMode;
}): Promise<{ childFunnel: Funnel; parentFunnel: Funnel | null }> {
  const allFunnels = await listFunnels();
  const now = new Date().toISOString();
  const childFunnel = allFunnels.find((f) => f.id === input.childFunnelId);
  if (!childFunnel) {
    throw new Error('Funil filho não encontrado.');
  }

  const parentFunnel = input.parentFunnelId
    ? allFunnels.find((f) => f.id === input.parentFunnelId) ?? null
    : null;

  if (parentFunnel && wouldCreateCycle(allFunnels, parentFunnel.id, childFunnel.id)) {
    throw new Error('Vínculo bloqueado: criaria um loop infinito entre funil pai e filho.');
  }

  const relation: SubfunnelRelationMode = input.relation ?? 'linked';
  const syncMode: FunnelMetricSyncMode = input.syncMode ?? 'manual';

  let savedParent: Funnel | null = parentFunnel;
  let savedChild: Funnel = childFunnel;

  if (input.ownerEntityType === 'company') {
    const res = await updateCompany(input.ownerEntityId, { childFunnelId: childFunnel.id });
    if (!res) throw new Error('Empresa não encontrada.');
  } else if (input.ownerEntityType === 'brand') {
    const res = await updateBrand(input.ownerEntityId, { childFunnelId: childFunnel.id });
    if (!res) throw new Error('Marca não encontrada.');
  } else if (input.ownerEntityType === 'product') {
    const res = await updateProduct(input.ownerEntityId, { childFunnelId: childFunnel.id });
    if (!res) throw new Error('Produto não encontrado.');
  } else if (parentFunnel && input.ownerEntityType === 'node') {
    const existsNode = parentFunnel.nodes.some((n) => n.id === input.ownerEntityId);
    if (!existsNode) throw new Error('Etapa não encontrada no funil pai.');
    savedParent = await saveFunnel({
      ...parentFunnel,
      nodes: parentFunnel.nodes.map((n) =>
        n.id === input.ownerEntityId
          ? {
              ...n,
              childFunnelId: childFunnel.id,
              childFunnelRelation: relation,
              childFunnelSyncMode: syncMode,
            }
          : n,
      ),
      updatedAt: now,
    });
  } else if (parentFunnel) {
    const linkKey =
      input.ownerEntityType === 'funnel'
        ? `funnel:${childFunnel.id}`
        : `${input.ownerEntityType}:${input.ownerEntityId}`;
    savedParent = await saveFunnel({
      ...parentFunnel,
      subfunnelLinks: {
        ...(parentFunnel.subfunnelLinks ?? {}),
        [linkKey]: childFunnel.id,
      },
      updatedAt: now,
    });
  }

  if (relation === 'owned' && parentFunnel) {
    savedChild = await saveFunnel({
      ...childFunnel,
      parentFunnelId: parentFunnel.id,
      ownerEntityType: input.ownerEntityType,
      ownerEntityId: input.ownerEntityId,
      ownerEntityLabel: input.ownerEntityLabel ?? childFunnel.ownerEntityLabel,
      isSubfunnel: true,
      updatedAt: now,
    });
  }

  return { childFunnel: savedChild, parentFunnel: savedParent };
}

export async function unlinkSubfunnelFromEntity(input: {
  ownerEntityType: FunnelOwnerEntityType;
  ownerEntityId: string;
  parentFunnelId?: string;
}): Promise<{ parentFunnel: Funnel | null; unlinked: boolean }> {
  const now = new Date().toISOString();
  let unlinked = false;
  let parentFunnel: Funnel | null = null;

  if (input.ownerEntityType === 'company') {
    const res = await updateCompany(input.ownerEntityId, { childFunnelId: undefined });
    unlinked = Boolean(res);
  } else if (input.ownerEntityType === 'brand') {
    const res = await updateBrand(input.ownerEntityId, { childFunnelId: undefined });
    unlinked = Boolean(res);
  } else if (input.ownerEntityType === 'product') {
    const res = await updateProduct(input.ownerEntityId, { childFunnelId: undefined });
    unlinked = Boolean(res);
  } else if (input.parentFunnelId) {
    parentFunnel = await getFunnel(input.parentFunnelId);
    if (parentFunnel && input.ownerEntityType === 'node') {
      const targetNode = parentFunnel.nodes.find((n) => n.id === input.ownerEntityId);
      if (targetNode?.childFunnelId) {
        const oldChildId = targetNode.childFunnelId;
        parentFunnel = await saveFunnel({
          ...parentFunnel,
          nodes: parentFunnel.nodes.map((n) =>
            n.id === input.ownerEntityId
              ? {
                  ...n,
                  childFunnelId: undefined,
                  childFunnelRelation: undefined,
                  childFunnelSyncMode: undefined,
                }
              : n,
          ),
          updatedAt: now,
        });
        const oldChild = await getFunnel(oldChildId);
        if (oldChild && oldChild.parentFunnelId === parentFunnel.id) {
          await saveFunnel({
            ...oldChild,
            parentFunnelId: undefined,
            isSubfunnel: false,
          });
        }
        unlinked = true;
      }
    } else if (parentFunnel) {
      const directKey = `${input.ownerEntityType}:${input.ownerEntityId}`;
      const existingLinks = parentFunnel.subfunnelLinks ?? {};
      const matchingKey =
        directKey in existingLinks
          ? directKey
          : input.ownerEntityType === 'funnel'
            ? Object.keys(existingLinks).find((k) => existingLinks[k] === input.ownerEntityId)
            : undefined;
      if (matchingKey) {
        const oldChildId = existingLinks[matchingKey];
        const nextLinks = { ...existingLinks };
        delete nextLinks[matchingKey];
        parentFunnel = await saveFunnel({
          ...parentFunnel,
          subfunnelLinks: nextLinks,
          updatedAt: now,
        });
        if (oldChildId) {
          const oldChild = await getFunnel(oldChildId);
          if (oldChild && oldChild.parentFunnelId === parentFunnel.id) {
            await saveFunnel({
              ...oldChild,
              parentFunnelId: undefined,
              isSubfunnel: false,
            });
          }
        }
        unlinked = true;
      }
    }
  }

  return { parentFunnel, unlinked };
}

export async function syncNodeRollupFromChild(
  parentFunnelId: string,
  nodeId: string,
): Promise<{ funnel: Funnel; rollup: ReturnType<typeof computeChildFunnelRollup> }> {
  const parent = await getFunnel(parentFunnelId);
  if (!parent) throw new Error('Funil pai não encontrado.');
  const node = parent.nodes.find((n) => n.id === nodeId);
  if (!node || !node.childFunnelId) throw new Error('Esta etapa não possui subfunil vinculado.');
  const child = await getFunnel(node.childFunnelId);
  if (!child) throw new Error('Subfunil vinculado não encontrado.');

  const rollup = computeChildFunnelRollup(child);
  const updatedParent = await saveFunnel({
    ...parent,
    nodes: parent.nodes.map((n) =>
      n.id === nodeId
        ? {
            ...n,
            metrics: {
              ...n.metrics,
              visitors: rollup.visitors > 0 ? rollup.visitors : n.metrics.visitors,
              conversions: rollup.conversions > 0 ? rollup.conversions : n.metrics.conversions,
              conversionRate: rollup.conversionRate > 0 ? rollup.conversionRate : n.metrics.conversionRate,
              cost: rollup.cost > 0 ? rollup.cost : n.metrics.cost,
              revenue: rollup.revenue > 0 ? rollup.revenue : n.metrics.revenue,
              avgTicket: rollup.avgTicket > 0 ? rollup.avgTicket : n.metrics.avgTicket,
            },
            childFunnelSyncMode: 'rollup',
          }
        : n,
    ),
    updatedAt: new Date().toISOString(),
  });

  return { funnel: updatedParent, rollup };
}

export async function getLayeredJsonForWorkspace(
  activeFunnelId?: string | null,
): Promise<LayeredJsonBundle> {
  const [funnels, catalog] = await Promise.all([listFunnels(), listEnterpriseCatalog()]);
  return buildLayeredJsonBundle(
    funnels,
    catalog.companies,
    catalog.brands,
    catalog.products,
    activeFunnelId ?? funnels[0]?.id ?? null,
  );
}

/**
 * Incrementally feeds a raw JSON payload into the fractal hierarchy:
 * - attach_child: creates a new subfunnel linked to any entity (company/brand/product/funnel/node/zone/etc.)
 * - merge_current: merges nodes/edges/zones into targetFunnelId preserving untouched items + saving snapshot
 * - replace_current: replaces nodes/edges/zones of targetFunnelId preserving parent link + saving snapshot
 */
export async function feedIncrementalJson(input: {
  mode: IncrementalFeedMode;
  targetOwnerType?: FunnelOwnerEntityType;
  targetOwnerId?: string;
  targetOwnerLabel?: string;
  targetFunnelId?: string;
  payload: unknown;
}): Promise<{ funnel: Funnel; parentFunnel: Funnel | null; nestedCreatedCount: number }> {
  if (!input.payload || typeof input.payload !== 'object' || Array.isArray(input.payload)) {
    throw new Error('JSON inválido: esperado um objeto com nodes (e edges/zones opcionais).');
  }

  const obj = input.payload as Record<string, unknown>;
  const rawNodes = Array.isArray(obj.nodes) ? obj.nodes : [];
  const rawEdges = Array.isArray(obj.edges) ? obj.edges : [];
  if (rawNodes.length === 0) {
    throw new Error('O JSON precisa conter ao menos 1 nó em "nodes".');
  }

  const catalogMap = new Map(NODE_CATALOG.map((c) => [c.type, c]));
  const normalizeRawNodesAndEdges = (nodesArr: unknown[], edgesArr: unknown[]) => {
    const normalizedNodes: FunnelNode[] = nodesArr.map((item, idx) => {
      const n = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const rawType = typeof n.type === 'string' ? (n.type as NodeTypeId) : 'landing';
      const catalogItem = catalogMap.get(rawType);
      const resolvedType: NodeTypeId = catalogItem ? rawType : 'landing';
      const validCats: NodeCategory[] = ['traffic', 'page', 'action', 'sales'];
      const resolvedCategory: NodeCategory = validCats.includes(n.category as NodeCategory)
        ? (n.category as NodeCategory)
        : catalogItem?.category ?? 'page';
      const m = (n.metrics && typeof n.metrics === 'object' ? n.metrics : {}) as Record<string, unknown>;
      const visitors = Number(n.visitors ?? m.visitors ?? 0) || 0;
      const conversionRate = Number(n.conversionRate ?? m.conversionRate ?? catalogItem?.defaultConversionRate ?? 20) || 0;
      const conversions = Number(n.conversions ?? m.conversions ?? Math.round((visitors * conversionRate) / 100)) || 0;
      const cost = Number(n.cost ?? m.cost ?? 0) || 0;
      const avgTicket =
        n.avgTicket !== undefined || m.avgTicket !== undefined ? Number(n.avgTicket ?? m.avgTicket) : undefined;
      const revenue =
        Number(n.revenue ?? m.revenue ?? (avgTicket && visitors ? visitors * avgTicket : 0)) || 0;
      return {
        id: typeof n.id === 'string' && n.id.trim() ? n.id.trim() : `n-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
        type: resolvedType,
        category: resolvedCategory,
        label: typeof n.label === 'string' && n.label.trim() ? n.label.trim() : catalogItem?.label ?? `Etapa ${idx + 1}`,
        subtitle: typeof n.subtitle === 'string' ? n.subtitle : undefined,
        url: typeof n.url === 'string' ? n.url : undefined,
        x: typeof n.x === 'number' ? n.x : 0,
        y: typeof n.y === 'number' ? n.y : 0,
        metrics: {
          visitors,
          conversions,
          conversionRate,
          cost,
          revenue,
          avgTicket,
          openRate: m.openRate !== undefined || n.openRate !== undefined ? Number(n.openRate ?? m.openRate) : undefined,
          clickRate: m.clickRate !== undefined || n.clickRate !== undefined ? Number(n.clickRate ?? m.clickRate) : undefined,
        },
        opsRules: n.opsRules && typeof n.opsRules === 'object' ? (n.opsRules as NodeOpsRules) : undefined,
        productId: typeof n.productId === 'string' ? n.productId : undefined,
        subflow: n.subflow && typeof n.subflow === 'object' ? (n.subflow as NodeSubflow) : undefined,
      };
    });

    const nodeIds = new Set(normalizedNodes.map((n) => n.id));
    const normalizedEdges: FunnelEdge[] = edgesArr
      .map((item, idx) => {
        const e = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const source = typeof e.source === 'string' ? e.source : '';
        const target = typeof e.target === 'string' ? e.target : '';
        if (!source || !target || !nodeIds.has(source) || !nodeIds.has(target)) return null;
        return {
          id: typeof e.id === 'string' && e.id.trim() ? e.id.trim() : `e-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`,
          source,
          target,
          label: typeof e.label === 'string' ? e.label : undefined,
          conversionRate: Number(e.conversionRate ?? 100) || 0,
          volume: Number(e.volume ?? 0) || 0,
          edgeKind: (e.edgeKind as EdgeKind | undefined) ?? undefined,
        };
      })
      .filter(Boolean) as FunnelEdge[];

    const normalizedZones: FunnelZone[] | undefined = Array.isArray(obj.zones)
      ? (obj.zones as FunnelZone[])
      : undefined;

    return { normalizedNodes, normalizedEdges, normalizedZones };
  };

  let nestedCreatedCount = 0;
  const attachNestedRecursive = async (
    ownerFunnelId: string,
    sourceRawNodes: unknown[],
    createdNodes: FunnelNode[],
  ) => {
    for (let i = 0; i < sourceRawNodes.length; i += 1) {
      const rawItem = sourceRawNodes[i];
      const createdNode = createdNodes[i];
      if (!rawItem || typeof rawItem !== 'object' || !createdNode) continue;
      const r = rawItem as Record<string, unknown>;
      const nested =
        (r.expandedChildFunnel && typeof r.expandedChildFunnel === 'object'
          ? (r.expandedChildFunnel as Record<string, unknown>)
          : null) ||
        (r.childFunnel && typeof r.childFunnel === 'object'
          ? (r.childFunnel as Record<string, unknown>)
          : null);
      if (nested && Array.isArray(nested.nodes) && nested.nodes.length > 0) {
        const inner = normalizeRawNodesAndEdges(
          nested.nodes,
          Array.isArray(nested.edges) ? nested.edges : [],
        );
        const res = await createSubfunnelForEntity({
          name: typeof nested.name === 'string' ? nested.name : `Subfunil · ${createdNode.label}`,
          description: typeof nested.description === 'string' ? nested.description : undefined,
          ownerEntityType: 'node',
          ownerEntityId: createdNode.id,
          ownerEntityLabel: createdNode.label,
          parentFunnelId: ownerFunnelId,
          nodes: inner.normalizedNodes,
          edges: inner.normalizedEdges,
          zones: inner.normalizedZones,
        });
        nestedCreatedCount += 1;
        await attachNestedRecursive(res.childFunnel.id, nested.nodes, res.childFunnel.nodes);
      }
    }
  };

  const { normalizedNodes, normalizedEdges, normalizedZones } = normalizeRawNodesAndEdges(rawNodes, rawEdges);

  if (input.mode === 'attach_child') {
    const ownerType: FunnelOwnerEntityType = input.targetOwnerType ?? 'funnel';
    const ownerId = input.targetOwnerId ?? input.targetFunnelId ?? '';
    const ownerLabel = input.targetOwnerLabel || (typeof obj.name === 'string' ? obj.name : 'Camada');
    const created = await createSubfunnelForEntity({
      name: typeof obj.name === 'string' ? obj.name : `Subfunil · ${ownerLabel}`,
      description: typeof obj.description === 'string' ? obj.description : undefined,
      category: typeof obj.category === 'string' ? (obj.category as FunnelCategory) : undefined,
      ownerEntityType: ownerType,
      ownerEntityId: ownerId,
      ownerEntityLabel: ownerLabel,
      parentFunnelId: input.targetFunnelId,
      nodes: normalizedNodes,
      edges: normalizedEdges,
      zones: normalizedZones,
    });
    await attachNestedRecursive(created.childFunnel.id, rawNodes, created.childFunnel.nodes);
    const refreshed = (await getFunnel(created.childFunnel.id)) ?? created.childFunnel;
    const refreshedParent = created.parentFunnel ? await getFunnel(created.parentFunnel.id) : null;
    return { funnel: refreshed, parentFunnel: refreshedParent, nestedCreatedCount };
  }

  // merge_current or replace_current
  if (!input.targetFunnelId) {
    throw new Error('Selecione o funil de destino para mesclar ou substituir a camada.');
  }
  const existing = await getFunnel(input.targetFunnelId);
  if (!existing) throw new Error('Funil de destino não encontrado.');

  const withSnapshot = appendVersionSnapshotToFunnel(existing, {
    label: input.mode === 'merge_current' ? 'Antes de mesclar JSON' : 'Antes de substituir camada JSON',
    source: 'import_json',
    summary: `Snapshot automático antes de alimentar JSON (${input.mode}).`,
  });

  if (input.mode === 'merge_current') {
    const mergedNodes = mergeNodesSafe(withSnapshot.nodes, normalizedNodes);
    const mergedEdges = mergeEdgesUnique(withSnapshot.edges, normalizedEdges);
    const mergedZones = normalizedZones
      ? [...(withSnapshot.zones ?? []), ...normalizedZones.filter((z) => !(withSnapshot.zones ?? []).some((ez) => ez.id === z.id))]
      : withSnapshot.zones;
    withSnapshot.nodes = mergedNodes;
    withSnapshot.edges = mergedEdges;
    withSnapshot.zones = mergedZones;
  } else {
    withSnapshot.nodes = autoLayoutFunnel(normalizedNodes, normalizedEdges);
    withSnapshot.edges = normalizedEdges;
    withSnapshot.zones = normalizedZones ?? withSnapshot.zones;
  }

  const saved = await saveFunnel(withSnapshot);
  await attachNestedRecursive(saved.id, rawNodes, normalizedNodes);
  const refreshed = (await getFunnel(saved.id)) ?? saved;
  return { funnel: refreshed, parentFunnel: null, nestedCreatedCount };
}

export interface EcosystemStoreSnapshot {
  companies: CompanyRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
  funnels: Funnel[];
}

export async function exportEcosystemSnapshotData(): Promise<EcosystemStoreSnapshot> {
  const [catalog, funnels] = await Promise.all([listEnterpriseCatalog(), listFunnels()]);
  return {
    companies: catalog.companies,
    brands: catalog.brands,
    products: catalog.products,
    funnels: funnels.map((f) => ({
      ...f,
      // Never embed PII leads/events inside portable ZIP/snapshot files
      leads: [],
      recentEvents: [],
    })),
  };
}

export async function restoreEcosystemSnapshotData(snapshot: EcosystemStoreSnapshot): Promise<void> {
  const prisma = getPrisma();
  if (prisma) {
    // Upsert restored structure without deleting live leads/events
    for (const c of snapshot.companies) {
      await prisma.company.upsert({
        where: { id: c.id },
        update: {
          name: c.name,
          segment: c.segment ?? null,
          cnpj: c.cnpj ?? null,
          website: c.website ?? null,
          color: c.color ?? null,
          ownerRoster: (c.ownerRoster ?? null) as unknown as object,
        },
        create: {
          id: c.id,
          name: c.name,
          segment: c.segment ?? null,
          cnpj: c.cnpj ?? null,
          website: c.website ?? null,
          color: c.color ?? null,
          ownerRoster: (c.ownerRoster ?? null) as unknown as object,
          createdAt: new Date(c.createdAt || Date.now()),
          updatedAt: new Date(),
        },
      });
    }
    for (const b of snapshot.brands) {
      await prisma.brand.upsert({
        where: { id: b.id },
        update: {
          companyId: b.companyId,
          name: b.name,
          positioning: b.positioning ?? null,
          toneOfVoice: b.toneOfVoice ?? null,
          website: b.website ?? null,
          ownerRoster: (b.ownerRoster ?? null) as unknown as object,
          playbooks: (b.playbooks ?? null) as unknown as object,
        },
        create: {
          id: b.id,
          companyId: b.companyId,
          name: b.name,
          positioning: b.positioning ?? null,
          toneOfVoice: b.toneOfVoice ?? null,
          website: b.website ?? null,
          ownerRoster: (b.ownerRoster ?? null) as unknown as object,
          playbooks: (b.playbooks ?? null) as unknown as object,
          createdAt: new Date(b.createdAt || Date.now()),
          updatedAt: new Date(),
        },
      });
    }
    for (const p of snapshot.products) {
      await prisma.product.upsert({
        where: { id: p.id },
        update: {
          companyId: p.companyId,
          brandId: p.brandId,
          name: p.name,
          role: p.role,
          avgTicket: p.avgTicket,
          unitCost: p.unitCost ?? null,
          platform: p.platform ?? null,
          checkoutUrl: p.checkoutUrl ?? null,
          description: p.description ?? null,
          status: p.status,
        },
        create: {
          id: p.id,
          companyId: p.companyId,
          brandId: p.brandId,
          name: p.name,
          role: p.role,
          avgTicket: p.avgTicket,
          unitCost: p.unitCost ?? null,
          platform: p.platform ?? null,
          checkoutUrl: p.checkoutUrl ?? null,
          description: p.description ?? null,
          status: p.status,
          createdAt: new Date(p.createdAt || Date.now()),
          updatedAt: new Date(),
        },
      });
    }
    for (const f of snapshot.funnels) {
      const existing = await getFunnel(f.id);
      await saveFunnel({
        ...f,
        leads: existing?.leads ?? [],
        recentEvents: existing?.recentEvents ?? [],
      });
    }
    return;
  }

  const store = readFileStore();
  const liveByFunnelId = new Map(
    store.funnels.map((f) => [f.id, { leads: f.leads ?? [], recentEvents: f.recentEvents ?? [] }]),
  );
  const restoredIds = new Set(snapshot.funnels.map((f) => f.id));
  const preservedFunnels = store.funnels.filter((f) => !restoredIds.has(f.id));
  store.companies = snapshot.companies;
  store.brands = snapshot.brands;
  store.products = snapshot.products;
  // Rule of gold: restore structure while preserving live leads/events and never wiping extra funnels created later
  store.funnels = [
    ...snapshot.funnels.map((f) => {
      const live = liveByFunnelId.get(f.id);
      return {
        ...f,
        leads: live?.leads ?? [],
        recentEvents: live?.recentEvents ?? [],
      };
    }),
    ...preservedFunnels,
  ];
  writeFileStore(store);
}



