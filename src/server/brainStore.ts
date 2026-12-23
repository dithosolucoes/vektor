import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { listAuthAccountsForSync } from './auth.ts';
import {
  computeIdeaScore,
  type BrainAttachment,
  type BrainBlock,
  type BrainComment,
  type BrainConnectorCard,
  type BrainCustomField,
  type BrainEntityType,
  type BrainExecutionProof,
  type BrainGoal,
  type BrainItem,
  type BrainItemKind,
  type BrainItemStatus,
  type BrainLink,
  type BrainLinkRelation,
  type BrainRetentionPolicy,
  type BrainRetryJob,
  type BrainRule,
  type BrainState,
  type BrainTask,
  type BrainTaskPriority,
  type BrainTaskStatus,
  type BrainTemplate,
  type BrainUser,
  type BrainUserRole,
  type UniversalSearchResult,
} from '../shared/brainTypes.ts';
import { listEnterpriseCatalog, listFunnels, validateSafeWebhookUrl } from './store.ts';

interface StoredBrainUser extends BrainUser {
  passwordHash?: string;
}

interface StoredBrainState extends Omit<BrainState, 'users'> {
  users: StoredBrainUser[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BRAIN_FILE = path.join(DATA_DIR, 'vektor-brain.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'brain-uploads');
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  '.pdf',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.mp4',
  '.mp3',
  '.wav',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.zip',
]);

let cache: StoredBrainState | null = null;

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function rid(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPasswordScrypt(password: string, stored?: string): boolean {
  if (!stored || !stored.includes(':')) return false;
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const actual = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

function buildSeedConnectors(): BrainConnectorCard[] {
  return [
    { id: 'conn-meta', name: 'Meta Ads & CAPI', category: 'aquisicao', status: 'available', description: 'Campanhas, criativos, conversões server-side e leads nativos.' },
    { id: 'conn-google', name: 'Google Ads & Analytics', category: 'aquisicao', status: 'available', description: 'Pesquisa, PMax, YouTube e eventos de conversão.' },
    { id: 'conn-hotmart', name: 'Hotmart / Kiwify / Stripe', category: 'pagamentos', status: 'available', description: 'Compras, bumps, upsells, Pix, estornos e chargebacks.' },
    { id: 'conn-whatsapp', name: 'WhatsApp Cloud / Evolution', category: 'mensageria', status: 'available', description: 'Mensagens 1:1, templates HSM, janela 24h e recibos.' },
    { id: 'conn-crm', name: 'CRM & Pipeline', category: 'crm', status: 'available', description: 'Sincronia bidirecional de leads, estágios e oportunidades.' },
    { id: 'conn-drive', name: 'Armazenamento & Docs', category: 'arquivos', status: 'connected', description: 'Anexos seguros salvos diretamente no servidor local.' },
    { id: 'conn-cal', name: 'Agenda & Calendário', category: 'calendario', status: 'available', description: 'Calls, reuniões comerciais, prazos e entregas.' },
    { id: 'conn-bi', name: 'BI & Data Export', category: 'bi', status: 'connected', description: 'Exportação JSON/ZIP/PDF estruturada e métricas consolidadas.' },
    { id: 'conn-n8n', name: 'n8n / Make / Webhooks', category: 'automacao', status: 'available', description: 'Disparo de regras externas com fila de retentativa e prova.' },
  ];
}

function hydrateLiveConnectorStatuses(connectors: BrainConnectorCard[]): BrainConnectorCard[] {
  const hasMeta = Boolean(process.env.META_ADS_ACCESS_TOKEN?.trim() && process.env.META_AD_ACCOUNT_ID?.trim());
  const hasGoogle = Boolean(
    process.env.GOOGLE_ADS_DEVELOPER_TOKEN?.trim() &&
      process.env.GOOGLE_ADS_ACCESS_TOKEN?.trim() &&
      process.env.GOOGLE_ADS_CUSTOMER_ID?.trim(),
  );
  const hasPayments = Boolean(process.env.HOTMART_HOTTOK?.trim() || process.env.KIWIFY_TOKEN?.trim());
  const hasWhatsApp = Boolean(
    (process.env.WHATSAPP_CLOUD_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()) ||
      (process.env.EVOLUTION_API_URL?.trim() &&
        process.env.EVOLUTION_API_KEY?.trim() &&
        process.env.EVOLUTION_INSTANCE?.trim()),
  );

  return connectors.map((c) => {
    if (c.id === 'conn-meta') {
      return {
        ...c,
        status: hasMeta ? 'connected' : 'available',
        description: hasMeta
          ? 'Conectado via Meta Ads Graph API.'
          : 'Aguardando chaves META_ADS_ACCESS_TOKEN e META_AD_ACCOUNT_ID.',
      };
    }
    if (c.id === 'conn-google') {
      return {
        ...c,
        status: hasGoogle ? 'connected' : 'available',
        description: hasGoogle
          ? 'Conectado via Google Ads API.'
          : 'Aguardando chaves GOOGLE_ADS_* no servidor.',
      };
    }
    if (c.id === 'conn-hotmart') {
      return {
        ...c,
        status: hasPayments ? 'configured' : 'available',
        description: hasPayments
          ? 'Token de webhook configurado (Hotmart / Kiwify).'
          : 'Webhook pronto — aguardando HOTMART_HOTTOK ou KIWIFY_TOKEN.',
      };
    }
    if (c.id === 'conn-whatsapp') {
      return {
        ...c,
        status: hasWhatsApp ? 'connected' : 'available',
        description: hasWhatsApp
          ? 'Envio ativo configurado (Cloud API ou Evolution).'
          : 'Modo fila local — aguardando chaves WHATSAPP_CLOUD_* ou EVOLUTION_*.',
      };
    }
    if (c.id === 'conn-n8n') {
      const hasUrl = Boolean(c.configuredEndpoint?.trim());
      return {
        ...c,
        status: hasUrl ? 'configured' : 'available',
        description: hasUrl
          ? `Webhook externo configurado (${c.configuredEndpoint}).`
          : 'Aguardando URL de webhook externo (n8n / Make / Zapier).',
      };
    }
    if (c.id === 'conn-drive') {
      return {
        ...c,
        status: 'connected',
        description: process.env.DATABASE_URL?.trim()
          ? 'Conectado ao PostgreSQL + armazenamento de arquivos.'
          : 'Ativo em armazenamento local do servidor (data/).',
      };
    }
    if (c.id === 'conn-bi') {
      return { ...c, status: 'connected' };
    }
    return c;
  });
}

function buildSeedTemplates(now: string): BrainTemplate[] {
  return [
    {
      id: 'tpl-universal-doc',
      name: 'Briefing / Documento Universal',
      kind: 'document',
      description: 'Estrutura padrão para qualquer briefing, escopo, proposta, roteiro ou especificação.',
      defaultTags: ['operacao'],
      defaultBlocks: [
        { id: rid('blk'), type: 'heading', content: 'Objetivo & Contexto' },
        { id: rid('blk'), type: 'text', content: 'Descreva o que precisa existir, para quem e qual resultado esperado.' },
        { id: rid('blk'), type: 'heading', content: 'Checklist de Execução' },
        {
          id: rid('blk'),
          type: 'checklist',
          items: [
            { id: rid('ck'), text: 'Definir responsável e prazo', done: false },
            { id: rid('ck'), text: 'Validar referências e restrições da marca', done: false },
            { id: rid('ck'), text: 'Revisar antes de publicar / colocar em uso', done: false },
          ],
        },
      ],
      defaultCustomFields: [
        { key: 'Canal / Área', value: '' },
        { key: 'Meta Principal', value: '' },
      ],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl-decision-adr',
      name: 'Registro de Decisão',
      kind: 'decision',
      description: 'Documenta o que foi decidido, motivo, alternativas descartadas e data de revisão.',
      defaultTags: ['decisao', 'governanca'],
      defaultBlocks: [
        { id: rid('blk'), type: 'heading', content: 'Contexto do Problema' },
        { id: rid('blk'), type: 'text', content: '' },
        { id: rid('blk'), type: 'heading', content: 'Critérios & Evidências' },
        { id: rid('blk'), type: 'quote', content: '' },
      ],
      defaultCustomFields: [{ key: 'Reversível?', value: 'Sim' }],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl-playbook-sop',
      name: 'Playbook / SOP Executável',
      kind: 'playbook',
      description: 'Checklist reutilizável que gera tarefas reais automaticamente ao iniciar um ciclo.',
      defaultTags: ['sop', 'processo'],
      defaultBlocks: [
        { id: rid('blk'), type: 'heading', content: 'Quando usar este processo' },
        { id: rid('blk'), type: 'text', content: '' },
        {
          id: rid('blk'),
          type: 'checklist',
          title: 'Passos que viram tarefas',
          items: [
            { id: rid('ck'), text: 'Preparar insumos e acessos', done: false },
            { id: rid('ck'), text: 'Executar entrega principal', done: false },
            { id: rid('ck'), text: 'Rodar conferência de qualidade (QA)', done: false },
            { id: rid('ck'), text: 'Registrar aprendizado e próximo passo', done: false },
          ],
        },
      ],
      defaultCustomFields: [{ key: 'Frequência', value: 'Sob demanda' }],
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl-strategy-core',
      name: 'Núcleo Estratégico de Marca / Produto',
      kind: 'strategy',
      description: 'Tese, posicionamento, público, dores, diferenciais, restrições e metas.',
      defaultTags: ['estrategia'],
      defaultBlocks: [
        { id: rid('blk'), type: 'heading', content: 'Tese & Posicionamento' },
        { id: rid('blk'), type: 'text', content: '' },
        {
          id: rid('blk'),
          type: 'table',
          title: 'Matriz de Públicos & Problemas',
          headers: ['Segmento', 'Dor Principal', 'Promessa / Diferencial'],
          rows: [['', '', '']],
        },
        { id: rid('blk'), type: 'heading', content: 'Regras & O que nunca fazer' },
        { id: rid('blk'), type: 'text', content: '' },
      ],
      defaultCustomFields: [{ key: 'Horizonte', value: 'Trimestre atual' }],
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function buildSeedState(): StoredBrainState {
  const now = new Date().toISOString();
  const inThreeDays = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const inSevenDays = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const users: StoredBrainUser[] = [
    {
      id: 'usr-admin',
      name: 'Operador Principal',
      email: 'admin@vektorfunnel.local',
      role: 'admin',
      active: true,
      allowedCompanyIds: [],
      allowedBrandIds: [],
      allowedFunnelIds: [],
      hasPassword: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const items: BrainItem[] = [
    {
      id: 'itm-strat-core',
      kind: 'strategy',
      title: 'Tese & Diretrizes Operacionais — Método Core',
      summary: 'Fonte única de verdade sobre posicionamento, público, promessa, regras de comunicação e escada de oferta.',
      status: 'em_uso',
      tags: ['estrategia', 'marca', 'oficial'],
      companyId: 'comp-vektor',
      brandId: 'brd-core',
      ownerId: 'usr-admin',
      ownerName: 'Operador Principal',
      approvalStatus: 'approved',
      approvedBy: 'Operador Principal',
      approvedAt: now,
      isPublicForPresentation: true,
      blocks: [
        { id: rid('blk'), type: 'heading', content: 'Tese Central' },
        {
          id: rid('blk'),
          type: 'text',
          content: 'Conectar aquisição, conversa consultiva e escada de ofertas com clareza de margem líquida real em cada etapa.',
        },
        {
          id: rid('blk'),
          type: 'table',
          title: 'Pilares da Operação',
          headers: ['Frente', 'Foco Principal', 'Restrição'],
          rows: [
            ['Aquisição', 'Trazer público qualificado com promessa honesta', 'Sem clickbait desconectado da entrega'],
            ['Conversão', 'Maximizar aproveitamento sem pressionar janela 24h', 'Respeitar opt-out global imediatamente'],
            ['Retenção & LTV', 'Ativar segunda compra e recorrência', 'Acompanhar margem líquida pós-taxas'],
          ],
        },
      ],
      customFields: [{ key: 'Revisão', value: 'Trimestral' }],
      attachments: [],
      versions: [],
      createdBy: 'Operador Principal',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'itm-sop-launch',
      kind: 'playbook',
      title: 'SOP Universal de Go-Live & Conferência (QA)',
      summary: 'Checklist executável antes de ativar qualquer nova campanha, peça, página ou atualização de processo.',
      status: 'aprovado',
      tags: ['sop', 'qa', 'processo'],
      companyId: 'comp-vektor',
      brandId: 'brd-core',
      ownerId: 'usr-admin',
      ownerName: 'Operador Principal',
      approvalStatus: 'approved',
      approvedBy: 'Operador Principal',
      approvedAt: now,
      isPublicForPresentation: true,
      blocks: [
        {
          id: rid('blk'),
          type: 'checklist',
          title: 'Passos Executáveis',
          items: [
            { id: rid('ck'), text: 'Validar links, rastreamento e atribuição de origem', done: false },
            { id: rid('ck'), text: 'Confirmar responsável e SLA no atendimento', done: false },
            { id: rid('ck'), text: 'Testar webhooks de entrada e saída com evento de prova', done: false },
            { id: rid('ck'), text: 'Registrar versão publicada e hipótese esperada', done: false },
          ],
        },
      ],
      customFields: [{ key: 'Aplicável a', value: 'Qualquer frente' }],
      attachments: [],
      versions: [],
      createdBy: 'Operador Principal',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'itm-dec-control-tower',
      kind: 'decision',
      title: 'Priorizar Torre de Controle antes de motor próprio de filas',
      summary: 'Garantir dado confiável, governança, identidade única e histórico vivo antes de manter workers 24/7 complexos.',
      status: 'vencedor',
      tags: ['decisao', 'arquitetura'],
      companyId: 'comp-vektor',
      ownerId: 'usr-admin',
      ownerName: 'Operador Principal',
      approvalStatus: 'approved',
      decisionMeta: {
        rationale: 'Reduz custo operacional e entrega visibilidade imediata de caixa, risco e aprendizado.',
        alternatives: 'Construir executor completo de filas internas com workers 24/7.',
        expectedImpact: 'Menos retrabalho e decisões baseadas em dado reconciliado.',
        reviewDate: inSevenDays,
      },
      blocks: [
        { id: rid('blk'), type: 'quote', content: 'Integrações resilientes + dado confiável geram mais alavanca que reinventar um orquestrador.' },
      ],
      customFields: [{ key: 'Status de Revisão', value: 'Válida' }],
      attachments: [],
      versions: [],
      createdBy: 'Operador Principal',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'itm-idea-backlog',
      kind: 'idea',
      title: 'Testar versão enxuta de entrada antes do diagnóstico completo',
      summary: 'Hipótese: reduzir atrito inicial aumenta avanço sem prejudicar qualificação de fechamento.',
      status: 'captura',
      tags: ['ideia', 'experimento'],
      companyId: 'comp-vektor',
      brandId: 'brd-core',
      ideaScore: computeIdeaScore(8, 3, 7),
      blocks: [
        { id: rid('blk'), type: 'metric', label: 'Impacto Esperado', value: '+8% a +12% avanço' },
      ],
      customFields: [],
      attachments: [],
      versions: [],
      createdBy: 'Operador Principal',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'itm-learn-base',
      kind: 'learning',
      title: 'Abordagem direta com contexto converte melhor que mensagem genérica',
      summary: 'Aprendizado validado em múltiplos fluxos: personalizar motivo do contato reduz bloqueio e melhora resposta.',
      status: 'vencedor',
      tags: ['aprendizado', 'conversao'],
      companyId: 'comp-vektor',
      brandId: 'brd-core',
      isPublicForPresentation: true,
      blocks: [
        { id: rid('blk'), type: 'text', content: 'Sempre registrar a origem e a ação anterior antes de retomar uma conversa parada.' },
      ],
      customFields: [],
      attachments: [],
      versions: [],
      createdBy: 'Ana · Recuperação',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const links: BrainLink[] = [
    {
      id: 'lnk-1',
      sourceType: 'item',
      sourceId: 'itm-sop-launch',
      targetType: 'item',
      targetId: 'itm-strat-core',
      relation: 'supports',
      note: 'Garante execução alinhada às diretrizes',
      createdBy: 'Operador Principal',
      createdAt: now,
    },
    {
      id: 'lnk-2',
      sourceType: 'item',
      sourceId: 'itm-idea-backlog',
      targetType: 'item',
      targetId: 'itm-learn-base',
      relation: 'inspired_by',
      createdBy: 'Operador Principal',
      createdAt: now,
    },
  ];

  const tasks: BrainTask[] = [
    {
      id: 'tsk-1',
      title: 'Revisar diretrizes e metas do ciclo atual',
      description: 'Confirmar prioridades, orçamento e responsáveis da semana em todas as frentes ativas.',
      status: 'in_progress',
      priority: 'alta',
      assigneeId: 'usr-admin',
      assigneeName: 'Operador Principal',
      dueDate: inThreeDays,
      estimatedHours: 2,
      cost: 0,
      recurrence: 'weekly',
      subtasks: [
        { id: rid('sub'), title: 'Checar Top 3 gargalos em R$', done: true },
        { id: rid('sub'), title: 'Distribuir ações por responsável', done: false },
      ],
      dependsOnTaskIds: [],
      tags: ['planejamento'],
      companyId: 'comp-vektor',
      brandId: 'brd-core',
      itemId: 'itm-strat-core',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tsk-2',
      title: 'Executar QA de rastreamento e alertas antes da escala',
      description: 'Rodar evento de teste e validar recebimento no log da Torre de Controle.',
      status: 'todo',
      priority: 'media',
      assigneeId: 'usr-ana',
      assigneeName: 'Ana · Recuperação',
      dueDate: inSevenDays,
      estimatedHours: 1.5,
      cost: 0,
      recurrence: 'none',
      subtasks: [],
      dependsOnTaskIds: ['tsk-1'],
      tags: ['qa'],
      companyId: 'comp-vektor',
      brandId: 'brd-core',
      itemId: 'itm-sop-launch',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const goals: BrainGoal[] = [
    {
      id: 'gol-1',
      title: 'Margem Líquida Consolidada',
      scopeType: 'company',
      scopeId: 'comp-vektor',
      metricName: 'Margem Líquida',
      unit: '%',
      periodLabel: 'Trimestre Atual',
      targetValue: 75,
      currentValue: 68.5,
      ownerName: 'Operador Principal',
      dueDate: inSevenDays,
      updatedAt: now,
      createdAt: now,
    },
    {
      id: 'gol-2',
      title: 'Receita Mensal · Método Core',
      scopeType: 'brand',
      scopeId: 'brd-core',
      metricName: 'Receita Bruta',
      unit: 'BRL',
      periodLabel: 'Mês Atual',
      targetValue: 500000,
      currentValue: 464204,
      ownerName: 'Bruno · Closer',
      dueDate: inSevenDays,
      updatedAt: now,
      createdAt: now,
    },
  ];

  const rules: BrainRule[] = [
    {
      id: 'rul-idea-review',
      name: 'Quando ideia for promovida → criar tarefa de execução',
      trigger: 'idea_promoted',
      actionType: 'create_task',
      actionConfig: {
        titleTemplate: 'Executar hipótese promovida: {{title}}',
        assigneeName: 'Operador Principal',
        priority: 'alta',
      },
      active: true,
      lastRunAt: null,
      runCount: 0,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'rul-winner-learning',
      name: 'Quando item virar Vencedor → registrar aprendizado',
      trigger: 'item_status_changed',
      conditionField: 'status',
      conditionValue: 'vencedor',
      actionType: 'log_learning',
      actionConfig: {
        titleTemplate: 'Aprendizado confirmado: {{title}}',
      },
      active: true,
      lastRunAt: null,
      runCount: 0,
      createdAt: now,
      updatedAt: now,
    },
  ];

  return {
    items,
    links,
    templates: buildSeedTemplates(now),
    tasks,
    comments: [
      {
        id: 'cmt-1',
        targetType: 'item',
        targetId: 'itm-strat-core',
        kind: 'approval',
        authorName: 'Operador Principal',
        content: 'Diretrizes validadas para o ciclo atual.',
        mentions: [],
        createdAt: now,
      },
    ],
    users,
    goals,
    rules,
    proofs: [],
    retryQueue: [],
    retention: {
      archivedItemsDays: 180,
      executionProofsDays: 90,
      resolvedTasksDays: 120,
      lastSweepAt: null,
      lastSweptCount: 0,
    },
    connectors: buildSeedConnectors(),
  };
}

function readBrain(): StoredBrainState {
  if (cache) return cache;
  ensureDirs();
  if (!fs.existsSync(BRAIN_FILE)) {
    const seeded = buildSeedState();
    writeBrain(seeded);
    return seeded;
  }
  try {
    const raw = fs.readFileSync(BRAIN_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<StoredBrainState>;
    const seed = buildSeedState();
    cache = {
      items: Array.isArray(parsed.items) ? parsed.items : seed.items,
      links: Array.isArray(parsed.links) ? parsed.links : seed.links,
      templates: Array.isArray(parsed.templates) && parsed.templates.length > 0 ? parsed.templates : seed.templates,
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : seed.tasks,
      comments: Array.isArray(parsed.comments) ? parsed.comments : [],
      users: Array.isArray(parsed.users) && parsed.users.length > 0 ? parsed.users : seed.users,
      goals: Array.isArray(parsed.goals) ? parsed.goals : seed.goals,
      rules: Array.isArray(parsed.rules) ? parsed.rules : seed.rules,
      proofs: Array.isArray(parsed.proofs) ? parsed.proofs : [],
      retryQueue: Array.isArray(parsed.retryQueue) ? parsed.retryQueue : [],
      retention: parsed.retention ?? seed.retention,
      connectors: Array.isArray(parsed.connectors) && parsed.connectors.length > 0 ? parsed.connectors : seed.connectors,
    };
    const authAccounts = listAuthAccountsForSync();
    const LEGACY_MOCK_EMAILS = new Set(['ana@vektorfunnel.local', 'bruno@vektorfunnel.local']);
    const referencedOwnerIds = new Set<string>();
    for (const it of cache.items) if (it.ownerId) referencedOwnerIds.add(it.ownerId);
    for (const t of cache.tasks) if (t.assigneeId) referencedOwnerIds.add(t.assigneeId);

    cache.users = cache.users.filter((u) => {
      if (LEGACY_MOCK_EMAILS.has(u.email.toLowerCase()) && !referencedOwnerIds.has(u.id)) {
        return false;
      }
      return true;
    });

    if (authAccounts.length > 0) {
      const existingByEmail = new Map(cache.users.map((u) => [u.email.toLowerCase(), u]));
      for (const acc of authAccounts) {
        const key = acc.email.toLowerCase();
        const roleMap: Record<typeof acc.role, BrainUser['role']> = {
          owner: 'admin',
          manager: 'strategist',
          sales: 'operator',
          viewer: 'viewer_external',
        };
        const existing = existingByEmail.get(key);
        if (existing) {
          existing.name = acc.name;
          existing.role = roleMap[acc.role];
          existing.active = acc.active;
          existing.allowedCompanyIds = acc.companyIds ?? [];
          existing.allowedBrandIds = acc.brandIds ?? [];
          existing.allowedFunnelIds = acc.funnelIds ?? [];
        } else {
          cache.users.push({
            id: acc.id,
            name: acc.name,
            email: acc.email,
            role: roleMap[acc.role],
            active: acc.active,
            allowedCompanyIds: acc.companyIds ?? [],
            allowedBrandIds: acc.brandIds ?? [],
            allowedFunnelIds: acc.funnelIds ?? [],
            hasPassword: true,
            createdAt: acc.createdAt,
            updatedAt: new Date().toISOString(),
          });
        }
      }
    }
    return cache;
  } catch {
    const seeded = buildSeedState();
    writeBrain(seeded);
    return seeded;
  }
}

function writeBrain(state: StoredBrainState): void {
  ensureDirs();
  cache = state;
  const tmp = `${BRAIN_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, BRAIN_FILE);
}

export function resetBrainCacheForTests(): void {
  cache = null;
}

function sanitizeUser(u: StoredBrainUser): BrainUser {
  const { passwordHash: _omit, ...safe } = u;
  return { ...safe, hasPassword: Boolean(_omit) };
}

function appendProof(
  state: StoredBrainState,
  input: Omit<BrainExecutionProof, 'id' | 'createdAt'>,
): BrainExecutionProof {
  const proof: BrainExecutionProof = {
    ...input,
    id: rid('prf'),
    createdAt: new Date().toISOString(),
  };
  state.proofs = [proof, ...state.proofs].slice(0, 300);
  return proof;
}

export function getBrainState(): BrainState {
  const state = readBrain();
  return {
    ...state,
    users: state.users.map(sanitizeUser),
    connectors: hydrateLiveConnectorStatuses(state.connectors),
  };
}

// ============================================================================
// Rules Engine & Execution Proofs
// ============================================================================
function runMatchingRules(
  state: StoredBrainState,
  trigger: BrainRule['trigger'],
  context: {
    title: string;
    status?: string;
    itemId?: string;
    companyId?: string;
    brandId?: string;
    funnelId?: string;
    nodeId?: string;
    actor?: string;
  },
): BrainExecutionProof[] {
  const createdProofs: BrainExecutionProof[] = [];
  const now = new Date().toISOString();

  for (const rule of state.rules) {
    if (!rule.active || rule.trigger !== trigger) continue;
    if (rule.conditionField && rule.conditionValue) {
      const actual =
        rule.conditionField === 'status'
          ? context.status ?? ''
          : rule.conditionField === 'title'
            ? context.title
            : '';
      if (actual.toLowerCase() !== rule.conditionValue.toLowerCase()) continue;
    }

    const start = Date.now();
    const renderedTitle = (rule.actionConfig.titleTemplate || `Ação automática: {{title}}`).replace(
      '{{title}}',
      context.title,
    );

    if (rule.actionType === 'create_task') {
      const task: BrainTask = {
        id: rid('tsk'),
        title: renderedTitle,
        description: `Gerada automaticamente pela regra "${rule.name}".`,
        status: 'todo',
        priority: rule.actionConfig.priority ?? 'media',
        assigneeName: rule.actionConfig.assigneeName ?? 'Operador Principal',
        subtasks: [],
        dependsOnTaskIds: [],
        tags: ['regra-auto'],
        companyId: context.companyId,
        brandId: context.brandId,
        funnelId: context.funnelId,
        nodeId: context.nodeId,
        itemId: context.itemId,
        createdAt: now,
        updatedAt: now,
      };
      state.tasks = [task, ...state.tasks];
      rule.lastRunAt = now;
      rule.runCount = (rule.runCount ?? 0) + 1;
      rule.updatedAt = now;
      createdProofs.push(
        appendProof(state, {
          actor: context.actor ?? 'Motor de Regras',
          source: 'rule',
          sourceId: rule.id,
          targetType: 'task',
          targetId: task.id,
          status: 'success',
          summary: `Regra "${rule.name}" criou tarefa "${task.title}".`,
          durationMs: Date.now() - start,
        }),
      );
    } else if (rule.actionType === 'log_learning') {
      const learning: BrainItem = {
        id: rid('itm'),
        kind: 'learning',
        title: renderedTitle,
        summary: `Registrado automaticamente pela regra "${rule.name}" a partir de "${context.title}".`,
        status: 'aprovado',
        tags: ['aprendizado', 'automatico'],
        blocks: [{ id: rid('blk'), type: 'text', content: `Origem: ${context.title}` }],
        customFields: [],
        attachments: [],
        versions: [],
        companyId: context.companyId,
        brandId: context.brandId,
        funnelId: context.funnelId,
        nodeId: context.nodeId,
        createdBy: 'Motor de Regras',
        createdAt: now,
        updatedAt: now,
      };
      state.items = [learning, ...state.items];
      if (context.itemId) {
        state.links = [
          {
            id: rid('lnk'),
            sourceType: 'item',
            sourceId: learning.id,
            targetType: 'item',
            targetId: context.itemId,
            relation: 'inspired_by',
            createdBy: 'Motor de Regras',
            createdAt: now,
          },
          ...state.links,
        ];
      }
      rule.lastRunAt = now;
      rule.runCount = (rule.runCount ?? 0) + 1;
      rule.updatedAt = now;
      createdProofs.push(
        appendProof(state, {
          actor: context.actor ?? 'Motor de Regras',
          source: 'rule',
          sourceId: rule.id,
          targetType: 'item',
          targetId: learning.id,
          status: 'success',
          summary: `Regra "${rule.name}" registrou aprendizado "${learning.title}".`,
          durationMs: Date.now() - start,
        }),
      );
    } else if (rule.actionType === 'enqueue_retry' || rule.actionType === 'notify_webhook') {
      let safeUrl: string | undefined;
      if (rule.actionConfig.webhookUrl?.trim()) {
        try {
          safeUrl = validateSafeWebhookUrl(rule.actionConfig.webhookUrl.trim());
        } catch (err) {
          createdProofs.push(
            appendProof(state, {
              actor: context.actor ?? 'Motor de Regras',
              source: 'rule',
              sourceId: rule.id,
              status: 'failed',
              summary: `Regra "${rule.name}" bloqueada por URL insegura.`,
              durationMs: Date.now() - start,
              details: { error: err instanceof Error ? err.message : 'URL inválida' },
            }),
          );
          continue;
        }
      }
      const job: BrainRetryJob = {
        id: rid('job'),
        kind: safeUrl ? 'outbound_webhook' : 'automation_rule',
        label: renderedTitle,
        targetUrl: safeUrl,
        payload: { ruleId: rule.id, trigger, title: context.title, itemId: context.itemId, timestamp: now },
        status: 'pending',
        attempts: 0,
        maxAttempts: 4,
        nextAttemptAt: now,
        createdAt: now,
        updatedAt: now,
      };
      state.retryQueue = [job, ...state.retryQueue].slice(0, 200);
      rule.lastRunAt = now;
      rule.runCount = (rule.runCount ?? 0) + 1;
      rule.updatedAt = now;
      createdProofs.push(
        appendProof(state, {
          actor: context.actor ?? 'Motor de Regras',
          source: 'rule',
          sourceId: rule.id,
          status: 'queued',
          summary: `Regra "${rule.name}" enfileirou job "${job.label}" com retry automático.`,
          durationMs: Date.now() - start,
        }),
      );
    }
  }

  return createdProofs;
}

// ============================================================================
// Brain Items CRUD, Versioning, Approvals, Idea Promotion & Cloning
// ============================================================================
function snapshotItemVersion(item: BrainItem, savedBy: string): BrainItem {
  const nextNum = (item.versions?.length ?? 0) + 1;
  const version = {
    id: rid('ver'),
    versionNumber: nextNum,
    title: item.title,
    status: item.status,
    summary: item.summary,
    blocks: JSON.parse(JSON.stringify(item.blocks)) as BrainBlock[],
    customFields: JSON.parse(JSON.stringify(item.customFields)) as BrainCustomField[],
    savedBy,
    savedAt: new Date().toISOString(),
  };
  return {
    ...item,
    versions: [version, ...(item.versions ?? [])].slice(0, 25),
  };
}

export function createBrainItem(input: {
  kind: BrainItemKind;
  customTypeLabel?: string;
  title: string;
  summary?: string;
  status?: BrainItemStatus;
  tags?: string[];
  blocks?: BrainBlock[];
  customFields?: BrainCustomField[];
  companyId?: string;
  brandId?: string;
  productId?: string;
  funnelId?: string;
  nodeId?: string;
  ownerId?: string;
  ownerName?: string;
  costDirect?: number;
  costMonthly?: number;
  dueDate?: string;
  ideaScore?: { impact: number; effort: number; confidence: number };
  decisionMeta?: BrainItem['decisionMeta'];
  templateId?: string;
  isPublicForPresentation?: boolean;
  retentionDays?: number;
  sourceLabel?: string;
  createdBy?: string;
}): BrainItem {
  const state = readBrain();
  const now = new Date().toISOString();
  const cleanTitle = input.title.trim();
  if (!cleanTitle) throw new Error('Informe um título para o item.');

  let blocks = input.blocks ?? [];
  let customFields = input.customFields ?? [];
  let tags = input.tags ?? [];
  if (input.templateId) {
    const tpl = state.templates.find((t) => t.id === input.templateId);
    if (tpl) {
      if (blocks.length === 0) blocks = JSON.parse(JSON.stringify(tpl.defaultBlocks)) as BrainBlock[];
      if (customFields.length === 0) customFields = JSON.parse(JSON.stringify(tpl.defaultCustomFields)) as BrainCustomField[];
      if (tags.length === 0) tags = [...tpl.defaultTags];
    }
  }

  const retentionDays = input.retentionDays && input.retentionDays > 0 ? input.retentionDays : undefined;
  const item: BrainItem = {
    id: rid('itm'),
    kind: input.kind,
    customTypeLabel: input.customTypeLabel?.trim() || undefined,
    title: cleanTitle,
    summary: input.summary?.trim() ?? '',
    status: input.status ?? (input.kind === 'idea' ? 'captura' : 'rascunho'),
    tags: tags.map((t) => t.trim()).filter(Boolean),
    blocks,
    customFields,
    attachments: [],
    versions: [],
    companyId: input.companyId || undefined,
    brandId: input.brandId || undefined,
    productId: input.productId || undefined,
    funnelId: input.funnelId || undefined,
    nodeId: input.nodeId || undefined,
    ownerId: input.ownerId || undefined,
    ownerName: input.ownerName?.trim() || 'Operador Principal',
    approvalStatus: 'none',
    costDirect: Number(input.costDirect ?? 0) || 0,
    costMonthly: Number(input.costMonthly ?? 0) || 0,
    dueDate: input.dueDate || undefined,
    ideaScore: input.ideaScore
      ? computeIdeaScore(input.ideaScore.impact, input.ideaScore.effort, input.ideaScore.confidence)
      : input.kind === 'idea'
        ? computeIdeaScore(6, 4, 6)
        : undefined,
    decisionMeta: input.decisionMeta,
    templateId: input.templateId || undefined,
    isPublicForPresentation: input.isPublicForPresentation ?? true,
    retentionDays,
    expiresAt: retentionDays
      ? new Date(Date.now() + retentionDays * 86400000).toISOString()
      : undefined,
    sourceLabel: input.sourceLabel?.trim() || undefined,
    createdBy: input.createdBy?.trim() || 'Operador Principal',
    createdAt: now,
    updatedAt: now,
  };

  state.items = [item, ...state.items];
  runMatchingRules(state, 'item_created', {
    title: item.title,
    status: item.status,
    itemId: item.id,
    companyId: item.companyId,
    brandId: item.brandId,
    funnelId: item.funnelId,
    nodeId: item.nodeId,
    actor: item.createdBy,
  });
  writeBrain(state);
  return item;
}

export function updateBrainItem(
  id: string,
  patch: Partial<Omit<BrainItem, 'id' | 'createdAt' | 'attachments' | 'versions'>> & {
    savedBy?: string;
    recordVersion?: boolean;
  },
): BrainItem | null {
  const state = readBrain();
  const idx = state.items.findIndex((i) => i.id === id);
  if (idx < 0) return null;
  const prev = state.items[idx];
  const now = new Date().toISOString();
  const actor = patch.savedBy?.trim() || 'Operador Principal';

  const withPrevVersion =
    patch.recordVersion !== false &&
    (patch.blocks !== undefined || patch.title !== undefined || patch.status !== undefined)
      ? snapshotItemVersion(prev, actor)
      : prev;

  const nextIdeaScore = patch.ideaScore
    ? computeIdeaScore(patch.ideaScore.impact, patch.ideaScore.effort, patch.ideaScore.confidence)
    : prev.ideaScore;

  const updated: BrainItem = {
    ...withPrevVersion,
    ...patch,
    title: patch.title !== undefined ? patch.title.trim() || prev.title : prev.title,
    ideaScore: nextIdeaScore,
    expiresAt:
      patch.expiresAt !== undefined
        ? patch.expiresAt
        : patch.retentionDays && patch.retentionDays > 0
          ? new Date(Date.now() + patch.retentionDays * 86400000).toISOString()
          : patch.retentionDays === 0
            ? undefined
            : prev.expiresAt,
    updatedAt: now,
  };

  state.items[idx] = updated;
  if (patch.status && patch.status !== prev.status) {
    runMatchingRules(state, 'item_status_changed', {
      title: updated.title,
      status: updated.status,
      itemId: updated.id,
      companyId: updated.companyId,
      brandId: updated.brandId,
      funnelId: updated.funnelId,
      nodeId: updated.nodeId,
      actor,
    });
  }
  writeBrain(state);
  return updated;
}

export function deleteBrainItem(id: string): boolean {
  const state = readBrain();
  const target = state.items.find((i) => i.id === id);
  if (!target) return false;
  // Clean up attachments safely
  for (const att of target.attachments ?? []) {
    const resolved = path.join(UPLOAD_DIR, path.basename(att.storageKey));
    if (fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch {
        // ignore missing file
      }
    }
  }
  state.items = state.items.filter((i) => i.id !== id);
  state.links = state.links.filter(
    (l) => !(l.sourceType === 'item' && l.sourceId === id) && !(l.targetType === 'item' && l.targetId === id),
  );
  state.comments = state.comments.filter((c) => !(c.targetType === 'item' && c.targetId === id));
  writeBrain(state);
  return true;
}

export function restoreBrainItemVersion(itemId: string, versionId: string, actor = 'Operador Principal'): BrainItem | null {
  const state = readBrain();
  const idx = state.items.findIndex((i) => i.id === itemId);
  if (idx < 0) return null;
  const item = state.items[idx];
  const ver = (item.versions ?? []).find((v) => v.id === versionId);
  if (!ver) return null;

  const snapshotted = snapshotItemVersion(item, actor);
  const restored: BrainItem = {
    ...snapshotted,
    title: ver.title,
    summary: ver.summary,
    status: ver.status,
    blocks: JSON.parse(JSON.stringify(ver.blocks)) as BrainBlock[],
    customFields: JSON.parse(JSON.stringify(ver.customFields)) as BrainCustomField[],
    updatedAt: new Date().toISOString(),
  };
  state.items[idx] = restored;
  appendProof(state, {
    actor,
    source: 'approval',
    targetType: 'item',
    targetId: itemId,
    status: 'success',
    summary: `Versão v${ver.versionNumber} restaurada em "${restored.title}".`,
    durationMs: 1,
  });
  writeBrain(state);
  return restored;
}

export function cloneBrainItem(
  itemId: string,
  override?: { companyId?: string; brandId?: string; productId?: string; funnelId?: string; nodeId?: string; title?: string },
): BrainItem | null {
  const state = readBrain();
  const src = state.items.find((i) => i.id === itemId);
  if (!src) return null;
  const now = new Date().toISOString();
  const clone: BrainItem = {
    ...JSON.parse(JSON.stringify(src)),
    id: rid('itm'),
    title: override?.title?.trim() || `${src.title} (Cópia)`,
    status: 'rascunho',
    attachments: [],
    versions: [],
    approvalStatus: 'none',
    approvedAt: undefined,
    approvedBy: undefined,
    companyId: override?.companyId ?? src.companyId,
    brandId: override?.brandId ?? src.brandId,
    productId: override?.productId ?? src.productId,
    funnelId: override?.funnelId ?? src.funnelId,
    nodeId: override?.nodeId ?? src.nodeId,
    createdAt: now,
    updatedAt: now,
  };
  state.items = [clone, ...state.items];
  state.links = [
    {
      id: rid('lnk'),
      sourceType: 'item',
      sourceId: clone.id,
      targetType: 'item',
      targetId: src.id,
      relation: 'inspired_by',
      note: 'Clonado / adaptado',
      createdBy: 'Operador Principal',
      createdAt: now,
    },
    ...state.links,
  ];
  writeBrain(state);
  return clone;
}

export function decideBrainItemApproval(
  itemId: string,
  decision: 'request' | 'approve' | 'reject',
  actor: string,
  note?: string,
): BrainItem | null {
  const state = readBrain();
  const idx = state.items.findIndex((i) => i.id === itemId);
  if (idx < 0) return null;
  const prev = state.items[idx];
  const now = new Date().toISOString();

  const updated: BrainItem = {
    ...prev,
    approvalStatus:
      decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : 'pending',
    status:
      decision === 'approve'
        ? 'aprovado'
        : decision === 'request'
          ? 'revisao'
          : 'rascunho',
    approvalNote: note?.trim() || undefined,
    approvedBy: decision === 'approve' ? actor : prev.approvedBy,
    approvedAt: decision === 'approve' ? now : prev.approvedAt,
    updatedAt: now,
  };
  state.items[idx] = updated;
  state.comments = [
    {
      id: rid('cmt'),
      targetType: 'item',
      targetId: itemId,
      kind: decision === 'approve' ? 'approval' : decision === 'reject' ? 'rejection' : 'comment',
      authorName: actor,
      content:
        note?.trim() ||
        (decision === 'approve'
          ? 'Aprovado formalmente para uso.'
          : decision === 'reject'
            ? 'Revisão solicitada antes de aprovar.'
            : 'Enviado para revisão e aprovação.'),
      mentions: [],
      createdAt: now,
    },
    ...state.comments,
  ];
  appendProof(state, {
    actor,
    source: 'approval',
    targetType: 'item',
    targetId: itemId,
    status: 'success',
    summary:
      decision === 'approve'
        ? `"${updated.title}" aprovado por ${actor}.`
        : decision === 'reject'
          ? `"${updated.title}" devolvido para ajustes por ${actor}.`
          : `"${updated.title}" enviado para aprovação por ${actor}.`,
    durationMs: 1,
  });
  writeBrain(state);
  return updated;
}

export function promoteBrainIdea(
  itemId: string,
  target: 'asset' | 'task' | 'decision',
  actor = 'Operador Principal',
): { item: BrainItem; createdTask?: BrainTask; createdItem?: BrainItem } | null {
  const state = readBrain();
  const idx = state.items.findIndex((i) => i.id === itemId);
  if (idx < 0) return null;
  const idea = state.items[idx];
  const now = new Date().toISOString();

  let createdTask: BrainTask | undefined;
  let createdItem: BrainItem | undefined;

  if (target === 'task') {
    createdTask = {
      id: rid('tsk'),
      title: idea.title,
      description: idea.summary || 'Promovida do Banco de Ideias.',
      status: 'todo',
      priority: (idea.ideaScore?.score ?? 0) >= 12 ? 'alta' : 'media',
      assigneeName: idea.ownerName ?? actor,
      subtasks: [],
      dependsOnTaskIds: [],
      tags: [...idea.tags, 'ideia-promovida'],
      companyId: idea.companyId,
      brandId: idea.brandId,
      productId: idea.productId,
      funnelId: idea.funnelId,
      nodeId: idea.nodeId,
      itemId: idea.id,
      createdAt: now,
      updatedAt: now,
    };
    state.tasks = [createdTask, ...state.tasks];
  } else {
    const nextItem: BrainItem = {
      ...JSON.parse(JSON.stringify(idea)),
      id: rid('itm'),
      kind: target,
      status: target === 'decision' ? 'aprovado' : 'rascunho',
      attachments: [],
      versions: [],
      createdBy: actor,
      createdAt: now,
      updatedAt: now,
    };
    createdItem = nextItem;
    state.items = [nextItem, ...state.items];
    state.links = [
      {
        id: rid('lnk'),
        sourceType: 'item',
        sourceId: nextItem.id,
        targetType: 'item',
        targetId: idea.id,
        relation: 'inspired_by',
        note: 'Promovida de ideia',
        createdBy: actor,
        createdAt: now,
      },
      ...state.links,
    ];
  }

  idea.status = 'em_uso';
  idea.updatedAt = now;
  state.items[idx] = idea;

  runMatchingRules(state, 'idea_promoted', {
    title: idea.title,
    status: idea.status,
    itemId: idea.id,
    companyId: idea.companyId,
    brandId: idea.brandId,
    funnelId: idea.funnelId,
    nodeId: idea.nodeId,
    actor,
  });

  writeBrain(state);
  return { item: idea, createdTask, createdItem };
}

// ============================================================================
// Secure File Attachments (allowlist, sanitized storageKey, no traversal)
// ============================================================================
export function addBrainAttachment(
  itemId: string,
  input: { fileName: string; mimeType: string; contentBase64: string; uploadedBy?: string },
): BrainAttachment {
  const state = readBrain();
  const idx = state.items.findIndex((i) => i.id === itemId);
  if (idx < 0) throw new Error('Item não encontrado.');

  const safeBaseName = path.basename(input.fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
  const ext = path.extname(safeBaseName).toLowerCase();
  if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
    throw new Error(`Tipo de arquivo não permitido (${ext || 'sem extensão'}).`);
  }

  const buffer = Buffer.from(input.contentBase64, 'base64');
  if (buffer.length === 0) throw new Error('Arquivo vazio.');
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new Error('Arquivo excede o limite máximo de 10 MB.');
  }

  ensureDirs();
  const storageKey = `${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(UPLOAD_DIR, storageKey);
  fs.writeFileSync(fullPath, buffer);

  const attachment: BrainAttachment = {
    id: rid('att'),
    fileName: safeBaseName,
    mimeType: input.mimeType || 'application/octet-stream',
    sizeBytes: buffer.length,
    storageKey,
    uploadedBy: input.uploadedBy?.trim() || 'Operador Principal',
    uploadedAt: new Date().toISOString(),
  };

  state.items[idx].attachments = [attachment, ...(state.items[idx].attachments ?? [])];
  state.items[idx].updatedAt = new Date().toISOString();
  writeBrain(state);
  return attachment;
}

export function resolveBrainAttachmentFile(
  itemId: string,
  attachmentId: string,
): { filePath: string; fileName: string; mimeType: string } | null {
  const state = readBrain();
  const item = state.items.find((i) => i.id === itemId);
  const att = item?.attachments.find((a) => a.id === attachmentId);
  if (!att) return null;
  const baseKey = path.basename(att.storageKey);
  const resolved = path.resolve(UPLOAD_DIR, baseKey);
  if (!resolved.startsWith(UPLOAD_DIR) || !fs.existsSync(resolved)) return null;
  return { filePath: resolved, fileName: att.fileName, mimeType: att.mimeType };
}

export function removeBrainAttachment(itemId: string, attachmentId: string): boolean {
  const state = readBrain();
  const idx = state.items.findIndex((i) => i.id === itemId);
  if (idx < 0) return false;
  const att = state.items[idx].attachments.find((a) => a.id === attachmentId);
  if (!att) return false;
  const resolved = path.resolve(UPLOAD_DIR, path.basename(att.storageKey));
  if (resolved.startsWith(UPLOAD_DIR) && fs.existsSync(resolved)) {
    try {
      fs.unlinkSync(resolved);
    } catch {
      // ignore
    }
  }
  state.items[idx].attachments = state.items[idx].attachments.filter((a) => a.id !== attachmentId);
  state.items[idx].updatedAt = new Date().toISOString();
  writeBrain(state);
  return true;
}

// ============================================================================
// Bidirectional Links (Graph)
// ============================================================================
export function createBrainLink(input: {
  sourceType: BrainEntityType;
  sourceId: string;
  targetType: BrainEntityType;
  targetId: string;
  relation: BrainLinkRelation;
  note?: string;
  createdBy?: string;
}): BrainLink {
  const state = readBrain();
  const existing = state.links.find(
    (l) =>
      l.sourceType === input.sourceType &&
      l.sourceId === input.sourceId &&
      l.targetType === input.targetType &&
      l.targetId === input.targetId &&
      l.relation === input.relation,
  );
  if (existing) return existing;

  const link: BrainLink = {
    id: rid('lnk'),
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    targetType: input.targetType,
    targetId: input.targetId,
    relation: input.relation,
    note: input.note?.trim() || undefined,
    createdBy: input.createdBy?.trim() || 'Operador Principal',
    createdAt: new Date().toISOString(),
  };
  state.links = [link, ...state.links];
  writeBrain(state);
  return link;
}

export function deleteBrainLink(id: string): boolean {
  const state = readBrain();
  const before = state.links.length;
  state.links = state.links.filter((l) => l.id !== id);
  if (state.links.length === before) return false;
  writeBrain(state);
  return true;
}

export function getBacklinksForEntity(entityType: BrainEntityType, entityId: string): {
  outgoing: BrainLink[];
  incoming: BrainLink[];
} {
  const state = readBrain();
  return {
    outgoing: state.links.filter((l) => l.sourceType === entityType && l.sourceId === entityId),
    incoming: state.links.filter((l) => l.targetType === entityType && l.targetId === entityId),
  };
}

// ============================================================================
// Configurable Templates
// ============================================================================
export function createBrainTemplate(input: Omit<BrainTemplate, 'id' | 'createdAt' | 'updatedAt'>): BrainTemplate {
  const state = readBrain();
  const now = new Date().toISOString();
  const tpl: BrainTemplate = {
    ...input,
    id: rid('tpl'),
    name: input.name.trim() || 'Novo Template',
    createdAt: now,
    updatedAt: now,
  };
  state.templates = [tpl, ...state.templates];
  writeBrain(state);
  return tpl;
}

export function deleteBrainTemplate(id: string): boolean {
  const state = readBrain();
  const before = state.templates.length;
  state.templates = state.templates.filter((t) => t.id !== id);
  if (state.templates.length === before) return false;
  writeBrain(state);
  return true;
}

// ============================================================================
// Tasks & Executable Playbooks (SOP -> Real Tasks)
// ============================================================================
export function createBrainTask(input: {
  title: string;
  description?: string;
  status?: BrainTaskStatus;
  priority?: BrainTaskPriority;
  assigneeId?: string;
  assigneeName?: string;
  dueDate?: string;
  startDate?: string;
  estimatedHours?: number;
  cost?: number;
  recurrence?: BrainTask['recurrence'];
  subtasks?: BrainTask['subtasks'];
  dependsOnTaskIds?: string[];
  tags?: string[];
  companyId?: string;
  brandId?: string;
  productId?: string;
  funnelId?: string;
  nodeId?: string;
  itemId?: string;
  sourcePlaybookId?: string;
}): BrainTask {
  const state = readBrain();
  const now = new Date().toISOString();
  const task: BrainTask = {
    id: rid('tsk'),
    title: input.title.trim() || 'Nova tarefa',
    description: input.description?.trim() ?? '',
    status: input.status ?? 'todo',
    priority: input.priority ?? 'media',
    assigneeId: input.assigneeId || undefined,
    assigneeName: input.assigneeName?.trim() || 'Operador Principal',
    dueDate: input.dueDate || undefined,
    startDate: input.startDate || undefined,
    estimatedHours: Number(input.estimatedHours ?? 0) || undefined,
    cost: Number(input.cost ?? 0) || 0,
    recurrence: input.recurrence ?? 'none',
    subtasks: input.subtasks ?? [],
    dependsOnTaskIds: input.dependsOnTaskIds ?? [],
    tags: input.tags ?? [],
    companyId: input.companyId || undefined,
    brandId: input.brandId || undefined,
    productId: input.productId || undefined,
    funnelId: input.funnelId || undefined,
    nodeId: input.nodeId || undefined,
    itemId: input.itemId || undefined,
    sourcePlaybookId: input.sourcePlaybookId || undefined,
    createdAt: now,
    updatedAt: now,
  };
  state.tasks = [task, ...state.tasks];
  writeBrain(state);
  return task;
}

export function updateBrainTask(
  id: string,
  patch: Partial<Omit<BrainTask, 'id' | 'createdAt'>>,
): BrainTask | null {
  const state = readBrain();
  const idx = state.tasks.findIndex((t) => t.id === id);
  if (idx < 0) return null;
  const prev = state.tasks[idx];
  const updated: BrainTask = {
    ...prev,
    ...patch,
    title: patch.title !== undefined ? patch.title.trim() || prev.title : prev.title,
    updatedAt: new Date().toISOString(),
  };
  state.tasks[idx] = updated;
  if (patch.status === 'done' && prev.status !== 'done') {
    runMatchingRules(state, 'task_completed', {
      title: updated.title,
      status: updated.status,
      itemId: updated.itemId,
      companyId: updated.companyId,
      brandId: updated.brandId,
      funnelId: updated.funnelId,
      nodeId: updated.nodeId,
    });
  }
  writeBrain(state);
  return updated;
}

export function deleteBrainTask(id: string): boolean {
  const state = readBrain();
  const before = state.tasks.length;
  state.tasks = state.tasks.filter((t) => t.id !== id);
  state.comments = state.comments.filter((c) => !(c.targetType === 'task' && c.targetId === id));
  if (state.tasks.length === before) return false;
  writeBrain(state);
  return true;
}

export function runPlaybookIntoTasks(
  playbookItemId: string,
  options?: { assigneeName?: string; dueDate?: string; funnelId?: string; nodeId?: string },
): BrainTask[] {
  const state = readBrain();
  const item = state.items.find((i) => i.id === playbookItemId);
  if (!item) throw new Error('Playbook / SOP não encontrado.');

  const checklistSteps: string[] = [];
  for (const blk of item.blocks) {
    if (blk.type === 'checklist') {
      for (const ck of blk.items) {
        if (ck.text.trim()) checklistSteps.push(ck.text.trim());
      }
    }
  }
  if (checklistSteps.length === 0) {
    throw new Error('Adicione ao menos um item de checklist neste playbook para gerar tarefas.');
  }

  const now = new Date().toISOString();
  const created: BrainTask[] = checklistSteps.map((step, i) => ({
    id: rid('tsk'),
    title: step,
    description: `Gerada do Playbook "${item.title}" (passo ${i + 1}/${checklistSteps.length}).`,
    status: 'todo',
    priority: i === 0 ? 'alta' : 'media',
    assigneeName: options?.assigneeName?.trim() || item.ownerName || 'Operador Principal',
    dueDate: options?.dueDate || undefined,
    subtasks: [],
    dependsOnTaskIds: [],
    tags: ['playbook'],
    companyId: item.companyId,
    brandId: item.brandId,
    productId: item.productId,
    funnelId: options?.funnelId ?? item.funnelId,
    nodeId: options?.nodeId ?? item.nodeId,
    itemId: item.id,
    sourcePlaybookId: item.id,
    createdAt: now,
    updatedAt: now,
  }));

  state.tasks = [...created, ...state.tasks];
  appendProof(state, {
    actor: options?.assigneeName?.trim() || 'Operador Principal',
    source: 'playbook',
    sourceId: item.id,
    targetType: 'item',
    targetId: item.id,
    status: 'success',
    summary: `Playbook "${item.title}" gerou ${created.length} tarefa(s) real(is).`,
    durationMs: 2,
  });
  writeBrain(state);
  return created;
}

// ============================================================================
// Contextual Comments
// ============================================================================
export function addBrainComment(input: {
  targetType: BrainEntityType;
  targetId: string;
  authorName: string;
  content: string;
  kind?: BrainComment['kind'];
}): BrainComment {
  const state = readBrain();
  const text = input.content.trim();
  if (!text) throw new Error('Escreva um comentário.');
  const mentions = Array.from(text.matchAll(/@([a-zA-Z0-9_À-ÿ]+)/g)).map((m) => m[1]);
  const comment: BrainComment = {
    id: rid('cmt'),
    targetType: input.targetType,
    targetId: input.targetId,
    kind: input.kind ?? (mentions.length > 0 ? 'mention' : 'comment'),
    authorName: input.authorName.trim() || 'Operador Principal',
    content: text,
    mentions,
    createdAt: new Date().toISOString(),
  };
  state.comments = [comment, ...state.comments];
  writeBrain(state);
  return comment;
}

// ============================================================================
// Users, Roles & Permissions (real scrypt password hashing)
// ============================================================================
export function createBrainUser(input: {
  name: string;
  email: string;
  role: BrainUserRole;
  password?: string;
  allowedCompanyIds?: string[];
  allowedBrandIds?: string[];
  allowedFunnelIds?: string[];
}): BrainUser {
  const state = readBrain();
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanEmail.includes('@')) throw new Error('Informe um e-mail válido.');
  if (state.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    throw new Error('Já existe um usuário com este e-mail.');
  }
  const now = new Date().toISOString();
  const user: StoredBrainUser = {
    id: rid('usr'),
    name: input.name.trim() || cleanEmail.split('@')[0],
    email: cleanEmail,
    role: input.role,
    active: true,
    allowedCompanyIds: input.allowedCompanyIds ?? [],
    allowedBrandIds: input.allowedBrandIds ?? [],
    allowedFunnelIds: input.allowedFunnelIds ?? [],
    hasPassword: Boolean(input.password && input.password.length >= 6),
    passwordHash: input.password && input.password.length >= 6 ? hashPasswordScrypt(input.password) : undefined,
    createdAt: now,
    updatedAt: now,
  };
  state.users = [...state.users, user];
  writeBrain(state);
  return sanitizeUser(user);
}

export function updateBrainUser(
  id: string,
  patch: Partial<Pick<BrainUser, 'name' | 'role' | 'active' | 'allowedCompanyIds' | 'allowedBrandIds' | 'allowedFunnelIds'>> & {
    password?: string;
  },
): BrainUser | null {
  const state = readBrain();
  const idx = state.users.findIndex((u) => u.id === id);
  if (idx < 0) return null;
  const prev = state.users[idx];
  const updated: StoredBrainUser = {
    ...prev,
    name: patch.name !== undefined ? patch.name.trim() || prev.name : prev.name,
    role: patch.role ?? prev.role,
    active: patch.active ?? prev.active,
    allowedCompanyIds: patch.allowedCompanyIds ?? prev.allowedCompanyIds,
    allowedBrandIds: patch.allowedBrandIds ?? prev.allowedBrandIds,
    allowedFunnelIds: patch.allowedFunnelIds ?? prev.allowedFunnelIds,
    passwordHash:
      patch.password && patch.password.length >= 6
        ? hashPasswordScrypt(patch.password)
        : prev.passwordHash,
    hasPassword: Boolean(
      (patch.password && patch.password.length >= 6) || prev.passwordHash,
    ),
    updatedAt: new Date().toISOString(),
  };
  state.users[idx] = updated;
  writeBrain(state);
  return sanitizeUser(updated);
}

export function verifyBrainUserLogin(email: string, password: string): BrainUser | null {
  const state = readBrain();
  const user = state.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.active);
  if (!user || !user.passwordHash) return null;
  if (!verifyPasswordScrypt(password, user.passwordHash)) return null;
  return sanitizeUser(user);
}

// ============================================================================
// Goals / OKRs
// ============================================================================
export function upsertBrainGoal(input: Partial<BrainGoal> & { title: string; targetValue: number }): BrainGoal {
  const state = readBrain();
  const now = new Date().toISOString();
  if (input.id) {
    const idx = state.goals.findIndex((g) => g.id === input.id);
    if (idx >= 0) {
      const updated: BrainGoal = {
        ...state.goals[idx],
        ...input,
        updatedAt: now,
      };
      state.goals[idx] = updated;
      writeBrain(state);
      return updated;
    }
  }
  const goal: BrainGoal = {
    id: rid('gol'),
    title: input.title.trim(),
    scopeType: input.scopeType ?? 'company',
    scopeId: input.scopeId ?? 'comp-vektor',
    metricName: input.metricName?.trim() || 'Indicador',
    unit: input.unit ?? 'BRL',
    periodLabel: input.periodLabel?.trim() || 'Mês Atual',
    targetValue: Number(input.targetValue) || 0,
    currentValue: Number(input.currentValue ?? 0) || 0,
    ownerName: input.ownerName?.trim() || 'Operador Principal',
    dueDate: input.dueDate || undefined,
    notes: input.notes?.trim() || undefined,
    createdAt: now,
    updatedAt: now,
  };
  state.goals = [goal, ...state.goals];
  writeBrain(state);
  return goal;
}

export function deleteBrainGoal(id: string): boolean {
  const state = readBrain();
  const before = state.goals.length;
  state.goals = state.goals.filter((g) => g.id !== id);
  if (state.goals.length === before) return false;
  writeBrain(state);
  return true;
}

// ============================================================================
// Automation Rules, Retry Queue & Retention Sweep
// ============================================================================
export function createBrainRule(input: Omit<BrainRule, 'id' | 'lastRunAt' | 'runCount' | 'createdAt' | 'updatedAt'>): BrainRule {
  const state = readBrain();
  if (input.actionConfig.webhookUrl?.trim()) {
    validateSafeWebhookUrl(input.actionConfig.webhookUrl.trim());
  }
  const now = new Date().toISOString();
  const rule: BrainRule = {
    ...input,
    id: rid('rul'),
    lastRunAt: null,
    runCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  state.rules = [rule, ...state.rules];
  writeBrain(state);
  return rule;
}

export function toggleBrainRule(id: string, active: boolean): BrainRule | null {
  const state = readBrain();
  const idx = state.rules.findIndex((r) => r.id === id);
  if (idx < 0) return null;
  state.rules[idx] = { ...state.rules[idx], active, updatedAt: new Date().toISOString() };
  writeBrain(state);
  return state.rules[idx];
}

export function triggerBrainRuleManually(id: string, sampleTitle = 'Teste manual'): BrainExecutionProof[] {
  const state = readBrain();
  const rule = state.rules.find((r) => r.id === id);
  if (!rule) throw new Error('Regra não encontrada.');
  const prevActive = rule.active;
  const prevTrigger = rule.trigger;
  rule.active = true;
  rule.trigger = 'manual';
  const proofs = runMatchingRules(state, 'manual', { title: sampleTitle, actor: 'Execução Manual' });
  rule.active = prevActive;
  rule.trigger = prevTrigger;
  writeBrain(state);
  return proofs;
}

export function enqueueRetryJob(input: {
  kind: BrainRetryJob['kind'];
  label: string;
  targetUrl?: string;
  payload: Record<string, unknown>;
  maxAttempts?: number;
}): BrainRetryJob {
  const state = readBrain();
  if (input.targetUrl) validateSafeWebhookUrl(input.targetUrl);
  const now = new Date().toISOString();
  const job: BrainRetryJob = {
    id: rid('job'),
    kind: input.kind,
    label: input.label,
    targetUrl: input.targetUrl,
    payload: input.payload,
    status: 'pending',
    attempts: 0,
    maxAttempts: Math.max(1, Math.min(8, input.maxAttempts ?? 4)),
    nextAttemptAt: now,
    createdAt: now,
    updatedAt: now,
  };
  state.retryQueue = [job, ...state.retryQueue].slice(0, 200);
  writeBrain(state);
  return job;
}

export async function processRetryQueue(options?: { forceJobId?: string }): Promise<{
  processed: number;
  succeeded: number;
  deadLettered: number;
}> {
  const state = readBrain();
  const nowMs = Date.now();
  let processed = 0;
  let succeeded = 0;
  let deadLettered = 0;

  for (const job of state.retryQueue) {
    if (options?.forceJobId && job.id !== options.forceJobId) continue;
    if (!options?.forceJobId && (job.status === 'succeeded' || job.status === 'dead_letter')) continue;
    if (!options?.forceJobId && new Date(job.nextAttemptAt).getTime() > nowMs) continue;

    processed += 1;
    job.attempts += 1;
    const start = Date.now();
    try {
      if (job.kind === 'outbound_webhook' && job.targetUrl) {
        const safeUrl = validateSafeWebhookUrl(job.targetUrl);
        const resp = await fetch(safeUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(job.payload),
          signal: AbortSignal.timeout(5000),
        });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      }
      job.status = 'succeeded';
      job.lastError = undefined;
      job.updatedAt = new Date().toISOString();
      succeeded += 1;
      appendProof(state, {
        actor: 'Fila de Retry',
        source: 'retry_worker',
        sourceId: job.id,
        status: 'success',
        summary: `Job "${job.label}" concluído na tentativa ${job.attempts}/${job.maxAttempts}.`,
        durationMs: Date.now() - start,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro desconhecido';
      job.lastError = msg;
      job.updatedAt = new Date().toISOString();
      if (job.attempts >= job.maxAttempts) {
        job.status = 'dead_letter';
        deadLettered += 1;
      } else {
        job.status = 'retrying';
        const backoffMs = Math.min(30 * 60 * 1000, Math.pow(2, job.attempts) * 15000);
        job.nextAttemptAt = new Date(Date.now() + backoffMs).toISOString();
      }
      appendProof(state, {
        actor: 'Fila de Retry',
        source: 'retry_worker',
        sourceId: job.id,
        status: 'failed',
        summary:
          job.status === 'dead_letter'
            ? `Job "${job.label}" movido para dead-letter após ${job.attempts} tentativas (${msg}).`
            : `Job "${job.label}" falhou (${msg}). Nova tentativa agendada.`,
        durationMs: Date.now() - start,
      });
    }
  }

  writeBrain(state);
  return { processed, succeeded, deadLettered };
}

export function updateRetentionPolicy(policy: Partial<BrainRetentionPolicy>): BrainRetentionPolicy {
  const state = readBrain();
  state.retention = {
    ...state.retention,
    archivedItemsDays: Math.max(7, Number(policy.archivedItemsDays ?? state.retention.archivedItemsDays)),
    executionProofsDays: Math.max(7, Number(policy.executionProofsDays ?? state.retention.executionProofsDays)),
    resolvedTasksDays: Math.max(7, Number(policy.resolvedTasksDays ?? state.retention.resolvedTasksDays)),
  };
  writeBrain(state);
  return state.retention;
}

export function runRetentionSweep(): { removedItems: number; removedProofs: number; removedTasks: number } {
  const state = readBrain();
  const nowMs = Date.now();
  const itemCutoff = nowMs - state.retention.archivedItemsDays * 86400000;
  const proofCutoff = nowMs - state.retention.executionProofsDays * 86400000;
  const taskCutoff = nowMs - state.retention.resolvedTasksDays * 86400000;

  const beforeItems = state.items.length;
  state.items = state.items.filter((i) => {
    if (i.expiresAt && new Date(i.expiresAt).getTime() < nowMs) return false;
    if (i.status === 'arquivado' && new Date(i.updatedAt).getTime() < itemCutoff) return false;
    return true;
  });
  const removedItems = beforeItems - state.items.length;

  const beforeProofs = state.proofs.length;
  state.proofs = state.proofs.filter((p) => new Date(p.createdAt).getTime() >= proofCutoff);
  const removedProofs = beforeProofs - state.proofs.length;

  const beforeTasks = state.tasks.length;
  state.tasks = state.tasks.filter(
    (t) => !(t.status === 'done' && new Date(t.updatedAt).getTime() < taskCutoff),
  );
  const removedTasks = beforeTasks - state.tasks.length;

  const total = removedItems + removedProofs + removedTasks;
  state.retention.lastSweepAt = new Date().toISOString();
  state.retention.lastSweptCount = total;
  appendProof(state, {
    actor: 'Política de Retenção',
    source: 'retention',
    status: 'success',
    summary: `Varredura concluída: ${removedItems} item(ns), ${removedTasks} tarefa(s) e ${removedProofs} log(s) limpos.`,
    durationMs: 1,
  });
  writeBrain(state);
  return { removedItems, removedProofs, removedTasks };
}

// ============================================================================
// Universal Search & Full Portability
// ============================================================================
export async function searchUniverse(rawQuery: string): Promise<UniversalSearchResult[]> {
  const q = rawQuery.trim().toLowerCase();
  const state = readBrain();
  const [ent, funnels] = await Promise.all([listEnterpriseCatalog(), listFunnels()]);
  const results: UniversalSearchResult[] = [];
  const matches = (text?: string) => !q || (text ?? '').toLowerCase().includes(q);

  for (const c of ent.companies) {
    if (matches(c.name) || matches(c.segment)) {
      results.push({ id: c.id, entityType: 'company', title: c.name, subtitle: c.segment || 'Empresa', companyId: c.id });
    }
  }
  for (const b of ent.brands) {
    if (matches(b.name) || matches(b.positioning)) {
      results.push({ id: b.id, entityType: 'brand', title: b.name, subtitle: b.positioning || 'Marca', brandId: b.id, companyId: b.companyId });
    }
  }
  for (const p of ent.products) {
    if (matches(p.name) || matches(p.description)) {
      results.push({ id: p.id, entityType: 'product', title: p.name, subtitle: p.role, meta: `R$ ${p.avgTicket}`, brandId: p.brandId, companyId: p.companyId });
    }
  }
  for (const f of funnels) {
    if (matches(f.name) || matches(f.description)) {
      results.push({ id: f.id, entityType: 'funnel', title: f.name, subtitle: `${f.nodes.length} etapas · ${f.category}`, funnelId: f.id, brandId: f.brandId });
    }
    for (const n of f.nodes) {
      if (q && (matches(n.label) || matches(n.subtitle))) {
        results.push({ id: `${f.id}:${n.id}`, entityType: 'node', title: n.label, subtitle: `Etapa em ${f.name}`, funnelId: f.id });
      }
    }
    for (const l of f.leads ?? []) {
      if (q && (matches(l.name) || matches(l.email) || matches(l.phone))) {
        results.push({ id: l.id, entityType: 'lead', title: l.name, subtitle: `Lead em ${f.name}`, meta: l.stageStatus, funnelId: f.id });
      }
    }
  }
  for (const item of state.items) {
    if (matches(item.title) || matches(item.summary) || item.tags.some((t) => matches(t))) {
      results.push({
        id: item.id,
        entityType: 'item',
        title: item.title,
        subtitle: item.customTypeLabel || item.kind,
        meta: item.status,
        itemId: item.id,
        funnelId: item.funnelId,
        brandId: item.brandId,
      });
    }
  }
  for (const task of state.tasks) {
    if (matches(task.title) || matches(task.description) || matches(task.assigneeName)) {
      results.push({
        id: task.id,
        entityType: 'task',
        title: task.title,
        subtitle: `Tarefa · ${task.assigneeName || 'Sem dono'}`,
        meta: task.status,
        taskId: task.id,
        funnelId: task.funnelId,
      });
    }
  }
  for (const g of state.goals) {
    if (matches(g.title) || matches(g.metricName)) {
      results.push({ id: g.id, entityType: 'goal', title: g.title, subtitle: `Meta ${g.periodLabel}` });
    }
  }
  return results.slice(0, 40);
}

export function exportBrainBundle(): { exportedAt: string; version: string; brain: BrainState } {
  return {
    exportedAt: new Date().toISOString(),
    version: '2.0.0',
    brain: getBrainState(),
  };
}

export function importBrainBundle(raw: unknown): { itemsCount: number; tasksCount: number } {
  if (!raw || typeof raw !== 'object') throw new Error('Arquivo JSON inválido.');
  const rec = raw as Record<string, unknown>;
  const brainPayload = (rec.brain && typeof rec.brain === 'object' ? rec.brain : rec) as Partial<BrainState>;
  const state = readBrain();

  if (Array.isArray(brainPayload.items)) {
    const existingIds = new Set(state.items.map((i) => i.id));
    for (const i of brainPayload.items) {
      if (i && typeof i === 'object' && i.id && i.title && !existingIds.has(i.id)) {
        state.items.push(i as BrainItem);
        existingIds.add(i.id);
      }
    }
  }
  if (Array.isArray(brainPayload.tasks)) {
    const existingIds = new Set(state.tasks.map((t) => t.id));
    for (const t of brainPayload.tasks) {
      if (t && typeof t === 'object' && t.id && t.title && !existingIds.has(t.id)) {
        state.tasks.push(t as BrainTask);
        existingIds.add(t.id);
      }
    }
  }
  if (Array.isArray(brainPayload.links)) {
    const existingIds = new Set(state.links.map((l) => l.id));
    for (const l of brainPayload.links) {
      if (l && typeof l === 'object' && l.id && !existingIds.has(l.id)) {
        state.links.push(l as BrainLink);
        existingIds.add(l.id);
      }
    }
  }
  writeBrain(state);
  return { itemsCount: state.items.length, tasksCount: state.tasks.length };
}

export function logAiBrainProof(summary: string, status: 'success' | 'failed', durationMs: number): void {
  const state = readBrain();
  appendProof(state, {
    actor: 'IA do Cérebro',
    source: 'ai_assistant',
    status,
    summary,
    durationMs,
  });
  writeBrain(state);
}

export function updateConnectorStatus(
  id: string,
  patch: { status?: BrainConnectorCard['status']; configuredEndpoint?: string },
): BrainConnectorCard | null {
  const state = readBrain();
  const idx = state.connectors.findIndex((c) => c.id === id);
  if (idx < 0) return null;
  if (patch.configuredEndpoint?.trim()) {
    validateSafeWebhookUrl(patch.configuredEndpoint.trim());
  }
  state.connectors[idx] = {
    ...state.connectors[idx],
    ...patch,
    lastSyncAt: new Date().toISOString(),
  };
  writeBrain(state);
  return state.connectors[idx];
}

export function exportBrainItemsAndTasksSnapshot(): {
  items: BrainItem[];
  tasks: BrainTask[];
} {
  const state = readBrain();
  return {
    items: structuredClone(state.items),
    tasks: structuredClone(state.tasks),
  };
}

export function restoreBrainItemsAndTasksSnapshot(snapshot: {
  items: BrainItem[];
  tasks: BrainTask[];
}): void {
  const state = readBrain();
  const snapItemIds = new Set(snapshot.items.map((i) => i.id));
  const snapTaskIds = new Set(snapshot.tasks.map((t) => t.id));
  // Preserve items/tasks added after snapshot, restore snapshot versions
  state.items = [
    ...structuredClone(snapshot.items),
    ...state.items.filter((i) => !snapItemIds.has(i.id)),
  ];
  state.tasks = [
    ...structuredClone(snapshot.tasks),
    ...state.tasks.filter((t) => !snapTaskIds.has(t.id)),
  ];
  appendProof(state, {
    actor: 'Sincronização ZIP',
    source: 'rule',
    status: 'success',
    summary: `Snapshot do ecossistema restaurado (${snapshot.items.length} itens, ${snapshot.tasks.length} tarefas).`,
    durationMs: 0,
  });
  writeBrain(state);
}
