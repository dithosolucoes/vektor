export type BrainItemKind =
  | 'idea'
  | 'asset'
  | 'document'
  | 'strategy'
  | 'decision'
  | 'reference'
  | 'learning'
  | 'playbook'
  | 'note';

export const BRAIN_ITEM_KIND_LABELS: Record<BrainItemKind, string> = {
  idea: 'Ideia / Hipótese',
  asset: 'Ativo / Peça',
  document: 'Documento',
  strategy: 'Estratégia',
  decision: 'Decisão',
  reference: 'Referência / Pesquisa',
  learning: 'Aprendizado',
  playbook: 'Playbook / SOP',
  note: 'Nota Rápida',
};

export type BrainItemStatus =
  | 'captura'
  | 'rascunho'
  | 'revisao'
  | 'aprovado'
  | 'em_uso'
  | 'vencedor'
  | 'arquivado';

export const BRAIN_ITEM_STATUS_LABELS: Record<BrainItemStatus, string> = {
  captura: 'Captura',
  rascunho: 'Rascunho',
  revisao: 'Em Revisão',
  aprovado: 'Aprovado',
  em_uso: 'Em Uso',
  vencedor: 'Vencedor',
  arquivado: 'Arquivado',
};

export type BrainEntityType =
  | 'company'
  | 'brand'
  | 'product'
  | 'funnel'
  | 'node'
  | 'item'
  | 'task'
  | 'goal'
  | 'lead'
  | 'user';

export const BRAIN_ENTITY_TYPE_LABELS: Record<BrainEntityType, string> = {
  company: 'Empresa',
  brand: 'Marca',
  product: 'Produto',
  funnel: 'Funil',
  node: 'Etapa do Funil',
  item: 'Item do Cérebro',
  task: 'Tarefa',
  goal: 'Meta / OKR',
  lead: 'Lead',
  user: 'Pessoa',
};

export type BrainLinkRelation =
  | 'uses'
  | 'depends_on'
  | 'supports'
  | 'inspired_by'
  | 'blocks'
  | 'measures'
  | 'replaces';

export const BRAIN_LINK_RELATION_LABELS: Record<BrainLinkRelation, string> = {
  uses: 'Usa / Aplica',
  depends_on: 'Depende de',
  supports: 'Apoia / Fundamenta',
  inspired_by: 'Inspirado em',
  blocks: 'Bloqueia',
  measures: 'Mede',
  replaces: 'Substitui',
};

export interface BrainChecklistEntry {
  id: string;
  text: string;
  done: boolean;
}

export type BrainBlock =
  | { id: string; type: 'heading'; content: string }
  | { id: string; type: 'text'; content: string }
  | { id: string; type: 'quote'; content: string }
  | { id: string; type: 'link'; label: string; url: string }
  | { id: string; type: 'metric'; label: string; value: string; note?: string }
  | { id: string; type: 'checklist'; title?: string; items: BrainChecklistEntry[] }
  | { id: string; type: 'table'; title?: string; headers: string[]; rows: string[][] };

export interface BrainCustomField {
  key: string;
  value: string;
}

export interface BrainAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface BrainItemVersion {
  id: string;
  versionNumber: number;
  title: string;
  status: BrainItemStatus;
  summary: string;
  blocks: BrainBlock[];
  customFields: BrainCustomField[];
  savedBy: string;
  savedAt: string;
}

export interface BrainDecisionMeta {
  rationale: string;
  alternatives: string;
  expectedImpact: string;
  reviewDate?: string;
}

export interface BrainIdeaScore {
  impact: number; // 1..10
  effort: number; // 1..10
  confidence: number; // 1..10
  score: number; // (impact * confidence) / effort
}

export interface BrainItem {
  id: string;
  kind: BrainItemKind;
  customTypeLabel?: string;
  title: string;
  summary: string;
  status: BrainItemStatus;
  tags: string[];
  blocks: BrainBlock[];
  customFields: BrainCustomField[];
  attachments: BrainAttachment[];
  versions: BrainItemVersion[];
  companyId?: string;
  brandId?: string;
  productId?: string;
  funnelId?: string;
  nodeId?: string;
  ownerId?: string;
  ownerName?: string;
  reviewerId?: string;
  approvalStatus?: 'none' | 'pending' | 'approved' | 'rejected';
  approvalNote?: string;
  approvedBy?: string;
  approvedAt?: string;
  costDirect?: number;
  costMonthly?: number;
  dueDate?: string;
  ideaScore?: BrainIdeaScore;
  decisionMeta?: BrainDecisionMeta;
  templateId?: string;
  isPublicForPresentation?: boolean;
  retentionDays?: number;
  expiresAt?: string;
  sourceLabel?: string;
  childFunnelId?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface BrainLink {
  id: string;
  sourceType: BrainEntityType;
  sourceId: string;
  targetType: BrainEntityType;
  targetId: string;
  relation: BrainLinkRelation;
  note?: string;
  createdBy: string;
  createdAt: string;
}

export interface BrainTemplate {
  id: string;
  name: string;
  kind: BrainItemKind;
  customTypeLabel?: string;
  description: string;
  defaultTags: string[];
  defaultBlocks: BrainBlock[];
  defaultCustomFields: BrainCustomField[];
  createdAt: string;
  updatedAt: string;
}

export type BrainTaskStatus = 'backlog' | 'todo' | 'in_progress' | 'review' | 'done';

export const BRAIN_TASK_STATUS_LABELS: Record<BrainTaskStatus, string> = {
  backlog: 'Backlog',
  todo: 'A Fazer',
  in_progress: 'Em Execução',
  review: 'Em Revisão',
  done: 'Concluída',
};

export type BrainTaskPriority = 'baixa' | 'media' | 'alta' | 'urgente';

export const BRAIN_TASK_PRIORITY_LABELS: Record<BrainTaskPriority, string> = {
  baixa: 'Baixa',
  media: 'Média',
  alta: 'Alta',
  urgente: 'Urgente',
};

export interface BrainSubtask {
  id: string;
  title: string;
  done: boolean;
}

export interface BrainTask {
  id: string;
  title: string;
  description: string;
  status: BrainTaskStatus;
  priority: BrainTaskPriority;
  assigneeId?: string;
  assigneeName?: string;
  dueDate?: string;
  startDate?: string;
  estimatedHours?: number;
  cost?: number;
  recurrence?: 'none' | 'daily' | 'weekly' | 'monthly';
  subtasks: BrainSubtask[];
  dependsOnTaskIds: string[];
  tags: string[];
  companyId?: string;
  brandId?: string;
  productId?: string;
  funnelId?: string;
  nodeId?: string;
  itemId?: string;
  sourcePlaybookId?: string;
  childFunnelId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BrainComment {
  id: string;
  targetType: BrainEntityType;
  targetId: string;
  kind: 'comment' | 'approval' | 'rejection' | 'mention';
  authorId?: string;
  authorName: string;
  content: string;
  mentions: string[];
  createdAt: string;
}

export type BrainUserRole = 'admin' | 'strategist' | 'operator' | 'editor' | 'viewer_external';

export const BRAIN_USER_ROLE_LABELS: Record<BrainUserRole, string> = {
  admin: 'Administrador',
  strategist: 'Estrategista',
  operator: 'Operação / Comercial',
  editor: 'Editor / Criativo',
  viewer_external: 'Externo (Somente-Leitura)',
};

export interface BrainUser {
  id: string;
  name: string;
  email: string;
  role: BrainUserRole;
  active: boolean;
  allowedCompanyIds: string[]; // empty = all
  allowedBrandIds: string[]; // empty = all
  allowedFunnelIds: string[]; // empty = all
  hasPassword: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BrainGoal {
  id: string;
  title: string;
  scopeType: 'company' | 'brand' | 'product' | 'funnel' | 'node';
  scopeId: string;
  metricName: string;
  unit: 'BRL' | '%' | 'count' | 'x';
  periodLabel: string;
  targetValue: number;
  currentValue: number;
  ownerName?: string;
  dueDate?: string;
  notes?: string;
  childFunnelId?: string;
  updatedAt: string;
  createdAt: string;
}

export type BrainRuleTrigger =
  | 'item_created'
  | 'item_status_changed'
  | 'task_completed'
  | 'idea_promoted'
  | 'goal_below_target'
  | 'manual';

export const BRAIN_RULE_TRIGGER_LABELS: Record<BrainRuleTrigger, string> = {
  item_created: 'Item criado no Cérebro',
  item_status_changed: 'Status de item alterado',
  task_completed: 'Tarefa concluída',
  idea_promoted: 'Ideia promovida',
  goal_below_target: 'Meta abaixo do esperado',
  manual: 'Execução manual',
};

export type BrainRuleActionType =
  | 'create_task'
  | 'log_learning'
  | 'notify_webhook'
  | 'enqueue_retry';

export const BRAIN_RULE_ACTION_LABELS: Record<BrainRuleActionType, string> = {
  create_task: 'Criar tarefa automática',
  log_learning: 'Registrar no diário de aprendizados',
  notify_webhook: 'Disparar webhook externo',
  enqueue_retry: 'Enfileirar job com retentativa',
};

export interface BrainRule {
  id: string;
  name: string;
  trigger: BrainRuleTrigger;
  conditionField?: string;
  conditionValue?: string;
  actionType: BrainRuleActionType;
  actionConfig: {
    titleTemplate?: string;
    assigneeName?: string;
    priority?: BrainTaskPriority;
    webhookUrl?: string;
  };
  active: boolean;
  lastRunAt?: string | null;
  runCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface BrainExecutionProof {
  id: string;
  actor: string;
  source: 'rule' | 'playbook' | 'retry_worker' | 'ai_assistant' | 'approval' | 'retention';
  sourceId?: string;
  targetType?: BrainEntityType;
  targetId?: string;
  status: 'success' | 'failed' | 'queued';
  summary: string;
  durationMs: number;
  details?: Record<string, string | number | boolean>;
  createdAt: string;
}

export interface BrainRetryJob {
  id: string;
  kind: 'outbound_webhook' | 'automation_rule' | 'sync_task';
  label: string;
  targetUrl?: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'retrying' | 'succeeded' | 'dead_letter';
  attempts: number;
  maxAttempts: number;
  nextAttemptAt: string;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BrainRetentionPolicy {
  archivedItemsDays: number;
  executionProofsDays: number;
  resolvedTasksDays: number;
  lastSweepAt?: string | null;
  lastSweptCount?: number;
}

export interface BrainConnectorCard {
  id: string;
  name: string;
  category: 'aquisicao' | 'pagamentos' | 'mensageria' | 'crm' | 'arquivos' | 'calendario' | 'bi' | 'automacao';
  status: 'connected' | 'available' | 'configured';
  description: string;
  configuredEndpoint?: string;
  lastSyncAt?: string;
}

export interface BrainState {
  items: BrainItem[];
  links: BrainLink[];
  templates: BrainTemplate[];
  tasks: BrainTask[];
  comments: BrainComment[];
  users: BrainUser[];
  goals: BrainGoal[];
  rules: BrainRule[];
  proofs: BrainExecutionProof[];
  retryQueue: BrainRetryJob[];
  retention: BrainRetentionPolicy;
  connectors: BrainConnectorCard[];
}

export interface UniversalSearchResult {
  id: string;
  entityType: BrainEntityType;
  title: string;
  subtitle: string;
  meta?: string;
  funnelId?: string;
  itemId?: string;
  taskId?: string;
  brandId?: string;
  companyId?: string;
}

export interface BrainAiAnswer {
  question: string;
  answer: string;
  usedFallback: boolean;
  highlights: string[];
  suggestedActions: Array<{
    type: 'create_task' | 'create_item';
    title: string;
    reason: string;
    kind?: BrainItemKind;
    priority?: BrainTaskPriority;
  }>;
  sourcesCount: {
    items: number;
    tasks: number;
    goals: number;
    funnels: number;
  };
  generatedAt: string;
}

export function pluralizePt(count: number, singular: string, plural: string): string {
  return `${count} ${Math.abs(count) === 1 ? singular : plural}`;
}

export function computeIdeaScore(impact: number, effort: number, confidence: number): BrainIdeaScore {
  const safeImpact = Math.max(1, Math.min(10, Number(impact) || 5));
  const safeEffort = Math.max(1, Math.min(10, Number(effort) || 5));
  const safeConf = Math.max(1, Math.min(10, Number(confidence) || 5));
  return {
    impact: safeImpact,
    effort: safeEffort,
    confidence: safeConf,
    score: Number(((safeImpact * safeConf) / safeEffort).toFixed(1)),
  };
}
