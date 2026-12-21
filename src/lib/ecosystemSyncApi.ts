import type {
  EcosystemApplyResult,
  EcosystemItemResolution,
  EcosystemSnapshotSummary,
  EcosystemSyncPlan,
} from '../shared/ecosystemSyncTypes.ts';

const WORKSPACE_HEADERS: HeadersInit = {
  'Content-Type': 'application/json',
  'X-Workspace-Client': 'vektor-ui',
};

async function handleResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Erro HTTP ${res.status}`);
  }
  return data as T;
}

export function getEcosystemExportUrl(): string {
  return '/api/v1/ecosystem/export';
}

export async function previewEcosystemZipApi(file: File): Promise<{ plan: EcosystemSyncPlan }> {
  const res = await fetch('/api/v1/ecosystem/sync/preview', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/zip',
      'X-Workspace-Client': 'vektor-ui',
      'X-File-Name': encodeURIComponent(file.name || 'ecossistema.zip'),
    },
    body: file,
  });
  return handleResponse(res);
}

export async function applyEcosystemSyncApi(payload: {
  planId: string;
  resolutions: Record<string, EcosystemItemResolution>;
}): Promise<EcosystemApplyResult> {
  const res = await fetch('/api/v1/ecosystem/sync/apply', {
    method: 'POST',
    headers: WORKSPACE_HEADERS,
    body: JSON.stringify(payload),
  });
  return handleResponse(res);
}

export async function fetchEcosystemSnapshotsApi(): Promise<{
  snapshots: EcosystemSnapshotSummary[];
}> {
  const res = await fetch('/api/v1/ecosystem/snapshots', { headers: WORKSPACE_HEADERS });
  return handleResponse(res);
}

export async function restoreEcosystemSnapshotApi(
  snapshotId: string,
): Promise<{ restored: boolean }> {
  const res = await fetch(`/api/v1/ecosystem/snapshots/${encodeURIComponent(snapshotId)}/restore`, {
    method: 'POST',
    headers: WORKSPACE_HEADERS,
  });
  return handleResponse(res);
}
