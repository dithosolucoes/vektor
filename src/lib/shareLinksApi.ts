import type {
  PublicShareSnapshot,
  ShareLinkCreateInput,
  ShareLinkCreateResponse,
  ShareLinkMeta,
  ShareLinkUpdateInput,
} from '../shared/shareTypes.ts';
import { getSessionToken } from './productionApi.ts';

function workspaceHeaders(): HeadersInit {
  const token = getSessionToken();
  return {
    'Content-Type': 'application/json',
    'X-Workspace-Client': 'vektor-ui',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Erro HTTP ${res.status}`);
  }
  return data as T;
}

export async function listShareLinksApi(): Promise<ShareLinkMeta[]> {
  const res = await fetch('/api/share-links', { headers: workspaceHeaders() });
  const data = await parseJson<{ links: ShareLinkMeta[] }>(res);
  return data.links ?? [];
}

export async function createShareLinkApi(
  input: ShareLinkCreateInput,
): Promise<ShareLinkCreateResponse> {
  const res = await fetch('/api/share-links', {
    method: 'POST',
    headers: workspaceHeaders(),
    body: JSON.stringify(input),
  });
  return parseJson<ShareLinkCreateResponse>(res);
}

export async function updateShareLinkApi(
  id: string,
  patch: ShareLinkUpdateInput,
): Promise<ShareLinkMeta> {
  const res = await fetch(`/api/share-links/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: workspaceHeaders(),
    body: JSON.stringify(patch),
  });
  const data = await parseJson<{ link: ShareLinkMeta }>(res);
  return data.link;
}

export async function rotateShareLinkApi(id: string): Promise<ShareLinkCreateResponse> {
  const res = await fetch(`/api/share-links/${encodeURIComponent(id)}/rotate`, {
    method: 'POST',
    headers: workspaceHeaders(),
  });
  return parseJson<ShareLinkCreateResponse>(res);
}

export async function deleteShareLinkApi(id: string): Promise<void> {
  const res = await fetch(`/api/share-links/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: workspaceHeaders(),
  });
  await parseJson<{ deleted: boolean }>(res);
}

/**
 * Isolated public fetch: never sends workspace Authorization tokens.
 */
export async function fetchPublicShareSnapshot(token: string): Promise<PublicShareSnapshot> {
  const res = await fetch(`/api/public/share/${encodeURIComponent(token)}`, {
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(
      (data as { error?: string }).error || 'Não foi possível carregar este link compartilhado.',
    ) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return data as PublicShareSnapshot;
}

export function getPublicShareAssetUrl(token: string, funnelId: string, assetId: string): string {
  return `/api/public/share/${encodeURIComponent(token)}/assets/${encodeURIComponent(funnelId)}/${encodeURIComponent(assetId)}/file`;
}

export function buildAbsoluteShareUrl(sharePath: string): string {
  return `${window.location.origin}${sharePath}`;
}
