export type SyncEntityType =
  | 'company'
  | 'brand'
  | 'product'
  | 'funnel'
  | 'node'
  | 'brain_item'
  | 'brain_task';

export type SyncAction = 'create' | 'update' | 'keep' | 'conflict';

export type SyncResolutionAction = 'create' | 'update' | 'skip';

export interface SyncFieldDiff {
  field: string;
  label: string;
  before: unknown;
  after: unknown;
}

export interface SyncCandidateMatch {
  id: string;
  label: string;
  hint?: string;
}

export interface SyncPlanItem {
  key: string;
  entityType: SyncEntityType;
  label: string;
  hierarchyPath: string;
  incomingId?: string;
  matchedId?: string;
  matchedBy?: 'id' | 'slug' | 'none';
  candidateMatches?: SyncCandidateMatch[];
  action: SyncAction;
  defaultResolution: SyncResolutionAction;
  reason: string;
  diffs: SyncFieldDiff[];
  /** Reference keys linking child entities to parent plan items created in the same ZIP */
  parentCompanyKey?: string;
  parentBrandKey?: string;
  parentFunnelKey?: string;
  parentNodeKey?: string;
  /** Clean sanitized payload (never contains PII leads) */
  incoming: Record<string, unknown>;
}

export interface EcosystemSyncSummary {
  create: number;
  update: number;
  keep: number;
  conflict: number;
  assetsCount: number;
  skippedFiles: string[];
}

export interface EcosystemSyncPlan {
  planId: string;
  createdAt: string;
  expiresAt: string;
  sourceLabel: string;
  detectedFormat: 'ecosystem_zip' | 'partial_zip' | 'funnel_zip' | 'folder_hints';
  summary: EcosystemSyncSummary;
  items: SyncPlanItem[];
}

export interface EcosystemItemResolution {
  action: SyncResolutionAction;
  targetId?: string;
}

export interface EcosystemApplyResult {
  snapshotId: string;
  created: number;
  updated: number;
  skipped: number;
  kept: number;
  assetsImported: number;
  errors: string[];
}

export interface EcosystemSnapshotSummary {
  id: string;
  createdAt: string;
  label: string;
  stats: {
    companies: number;
    brands: number;
    products: number;
    funnels: number;
    brainItems: number;
    brainTasks: number;
  };
}

export const SYNC_ENTITY_LABELS: Record<SyncEntityType, string> = {
  company: 'Empresa',
  brand: 'Marca',
  product: 'Produto',
  funnel: 'Funil',
  node: 'Etapa / Nó',
  brain_item: 'Nota / Decisão',
  brain_task: 'Tarefa',
};

export const SYNC_ENTITY_ORDER: SyncEntityType[] = [
  'company',
  'brand',
  'product',
  'funnel',
  'node',
  'brain_item',
  'brain_task',
];
