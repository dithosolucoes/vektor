import type {
  BrainAiAnswer,
  BrainAttachment,
  BrainComment,
  BrainConnectorCard,
  BrainEntityType,
  BrainExecutionProof,
  BrainGoal,
  BrainItem,
  BrainLink,
  BrainLinkRelation,
  BrainRetentionPolicy,
  BrainRetryJob,
  BrainRule,
  BrainState,
  BrainTask,
  BrainTemplate,
  BrainUser,
  UniversalSearchResult,
} from '../shared/brainTypes.ts';

import { getSessionToken } from './productionApi.ts';

async function brainRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getSessionToken();
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Workspace-Client': 'vektor-ui',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Erro HTTP ${res.status}`);
  }
  return data as T;
}

export function fetchBrainStateApi(): Promise<BrainState> {
  return brainRequest<BrainState>('/api/v1/brain');
}

export function searchUniverseApi(q: string): Promise<{ results: UniversalSearchResult[] }> {
  return brainRequest<{ results: UniversalSearchResult[] }>(
    `/api/v1/brain/search?q=${encodeURIComponent(q)}`,
  );
}

export function createBrainItemApi(payload: Partial<BrainItem> & { title: string; kind: BrainItem['kind'] }): Promise<{ item: BrainItem }> {
  return brainRequest<{ item: BrainItem }>('/api/v1/brain/items', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateBrainItemApi(id: string, patch: Record<string, unknown>): Promise<{ item: BrainItem }> {
  return brainRequest<{ item: BrainItem }>(`/api/v1/brain/items/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function deleteBrainItemApi(id: string): Promise<{ deleted: boolean }> {
  return brainRequest<{ deleted: boolean }>(`/api/v1/brain/items/${id}`, { method: 'DELETE' });
}

export function restoreBrainItemVersionApi(itemId: string, versionId: string): Promise<{ item: BrainItem }> {
  return brainRequest<{ item: BrainItem }>(`/api/v1/brain/items/${itemId}/restore-version`, {
    method: 'POST',
    body: JSON.stringify({ versionId }),
  });
}

export function cloneBrainItemApi(itemId: string, override?: Record<string, unknown>): Promise<{ item: BrainItem }> {
  return brainRequest<{ item: BrainItem }>(`/api/v1/brain/items/${itemId}/clone`, {
    method: 'POST',
    body: JSON.stringify(override ?? {}),
  });
}

export function decideBrainItemApprovalApi(
  itemId: string,
  decision: 'request' | 'approve' | 'reject',
  actor: string,
  note?: string,
): Promise<{ item: BrainItem }> {
  return brainRequest<{ item: BrainItem }>(`/api/v1/brain/items/${itemId}/approval`, {
    method: 'POST',
    body: JSON.stringify({ decision, actor, note }),
  });
}

export function promoteBrainIdeaApi(
  itemId: string,
  target: 'asset' | 'task' | 'decision',
): Promise<{ item: BrainItem; createdTask?: BrainTask; createdItem?: BrainItem }> {
  return brainRequest(`/api/v1/brain/items/${itemId}/promote`, {
    method: 'POST',
    body: JSON.stringify({ target }),
  });
}

export function runPlaybookIntoTasksApi(
  itemId: string,
  options?: { assigneeName?: string; dueDate?: string; funnelId?: string; nodeId?: string },
): Promise<{ tasks: BrainTask[] }> {
  return brainRequest<{ tasks: BrainTask[] }>(`/api/v1/brain/items/${itemId}/run-playbook`, {
    method: 'POST',
    body: JSON.stringify(options ?? {}),
  });
}

export function uploadBrainAttachmentApi(
  itemId: string,
  payload: { fileName: string; mimeType: string; contentBase64: string; uploadedBy?: string },
): Promise<{ attachment: BrainAttachment }> {
  return brainRequest<{ attachment: BrainAttachment }>(`/api/v1/brain/items/${itemId}/attachments`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteBrainAttachmentApi(itemId: string, attId: string): Promise<{ deleted: boolean }> {
  return brainRequest<{ deleted: boolean }>(`/api/v1/brain/items/${itemId}/attachments/${attId}`, {
    method: 'DELETE',
  });
}

export function createBrainLinkApi(payload: {
  sourceType: BrainEntityType;
  sourceId: string;
  targetType: BrainEntityType;
  targetId: string;
  relation: BrainLinkRelation;
  note?: string;
}): Promise<{ link: BrainLink }> {
  return brainRequest<{ link: BrainLink }>('/api/v1/brain/links', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteBrainLinkApi(id: string): Promise<{ deleted: boolean }> {
  return brainRequest<{ deleted: boolean }>(`/api/v1/brain/links/${id}`, { method: 'DELETE' });
}

export function createBrainTemplateApi(payload: Omit<BrainTemplate, 'id' | 'createdAt' | 'updatedAt'>): Promise<{ template: BrainTemplate }> {
  return brainRequest<{ template: BrainTemplate }>('/api/v1/brain/templates', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteBrainTemplateApi(id: string): Promise<{ deleted: boolean }> {
  return brainRequest<{ deleted: boolean }>(`/api/v1/brain/templates/${id}`, { method: 'DELETE' });
}

export function createBrainTaskApi(payload: Partial<BrainTask> & { title: string }): Promise<{ task: BrainTask }> {
  return brainRequest<{ task: BrainTask }>('/api/v1/brain/tasks', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateBrainTaskApi(id: string, patch: Partial<BrainTask>): Promise<{ task: BrainTask }> {
  return brainRequest<{ task: BrainTask }>(`/api/v1/brain/tasks/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function deleteBrainTaskApi(id: string): Promise<{ deleted: boolean }> {
  return brainRequest<{ deleted: boolean }>(`/api/v1/brain/tasks/${id}`, { method: 'DELETE' });
}

export function addBrainCommentApi(payload: {
  targetType: BrainEntityType;
  targetId: string;
  authorName: string;
  content: string;
  kind?: BrainComment['kind'];
}): Promise<{ comment: BrainComment }> {
  return brainRequest<{ comment: BrainComment }>('/api/v1/brain/comments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function createBrainUserApi(payload: {
  name: string;
  email: string;
  role: BrainUser['role'];
  password?: string;
}): Promise<{ user: BrainUser }> {
  return brainRequest<{ user: BrainUser }>('/api/v1/brain/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateBrainUserApi(id: string, patch: Record<string, unknown>): Promise<{ user: BrainUser }> {
  return brainRequest<{ user: BrainUser }>(`/api/v1/brain/users/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function upsertBrainGoalApi(payload: Partial<BrainGoal> & { title: string; targetValue: number }): Promise<{ goal: BrainGoal }> {
  return brainRequest<{ goal: BrainGoal }>('/api/v1/brain/goals', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteBrainGoalApi(id: string): Promise<{ deleted: boolean }> {
  return brainRequest<{ deleted: boolean }>(`/api/v1/brain/goals/${id}`, { method: 'DELETE' });
}

export function createBrainRuleApi(payload: Omit<BrainRule, 'id' | 'lastRunAt' | 'runCount' | 'createdAt' | 'updatedAt'>): Promise<{ rule: BrainRule }> {
  return brainRequest<{ rule: BrainRule }>('/api/v1/brain/rules', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function toggleBrainRuleApi(id: string, active: boolean): Promise<{ rule: BrainRule }> {
  return brainRequest<{ rule: BrainRule }>(`/api/v1/brain/rules/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ active }),
  });
}

export function runBrainRuleManuallyApi(id: string, sampleTitle?: string): Promise<{ proofs: BrainExecutionProof[] }> {
  return brainRequest<{ proofs: BrainExecutionProof[] }>(`/api/v1/brain/rules/${id}/run`, {
    method: 'POST',
    body: JSON.stringify({ sampleTitle }),
  });
}

export function processRetryQueueApi(jobId?: string): Promise<{ processed: number; succeeded: number; deadLettered: number }> {
  return brainRequest('/api/v1/brain/retry-queue/process', {
    method: 'POST',
    body: JSON.stringify(jobId ? { jobId } : {}),
  });
}

export function enqueueRetryJobApi(payload: {
  kind: BrainRetryJob['kind'];
  label: string;
  targetUrl?: string;
  payload: Record<string, unknown>;
}): Promise<{ job: BrainRetryJob }> {
  return brainRequest('/api/v1/brain/retry-queue', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateRetentionPolicyApi(patch: Partial<BrainRetentionPolicy>): Promise<{ retention: BrainRetentionPolicy }> {
  return brainRequest('/api/v1/brain/retention', {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function runRetentionSweepApi(): Promise<{ removedItems: number; removedProofs: number; removedTasks: number }> {
  return brainRequest('/api/v1/brain/retention/sweep', { method: 'POST' });
}

export function updateConnectorStatusApi(
  id: string,
  patch: { status?: BrainConnectorCard['status']; configuredEndpoint?: string },
): Promise<{ connector: BrainConnectorCard }> {
  return brainRequest(`/api/v1/brain/connectors/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  });
}

export function askBusinessBrainApi(payload: { question: string; brandId?: string; funnelId?: string }): Promise<BrainAiAnswer> {
  return brainRequest<BrainAiAnswer>('/api/v1/brain/ai/ask', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function generateExecutiveDigestApi(brandId?: string): Promise<BrainAiAnswer> {
  return brainRequest<BrainAiAnswer>('/api/v1/brain/ai/digest', {
    method: 'POST',
    body: JSON.stringify({ brandId }),
  });
}

export function exportBrainBundleApi(): Promise<Record<string, unknown>> {
  return brainRequest('/api/v1/brain/export');
}

export function importBrainBundleApi(raw: unknown): Promise<{ imported: boolean; itemsCount: number; tasksCount: number; state: BrainState }> {
  return brainRequest('/api/v1/brain/import', {
    method: 'POST',
    body: JSON.stringify(raw),
  });
}
