import type {
  PublicShareSnapshot,
  ShareAuditEvent,
  ShareLinkCreateInput,
  ShareLinkCreateResponse,
  ShareLinkMeta,
  ShareLinkUpdateInput,
  ShareReviewEntry,
  ShareReviewKind,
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

export async function listShareAuditEventsApi(): Promise<ShareAuditEvent[]> {
  const res = await fetch('/api/share-links/audit', { headers: workspaceHeaders() });
  const data = await parseJson<{ events: ShareAuditEvent[] }>(res);
  return data.events ?? [];
}

export async function listShareReviewsApi(shareId: string): Promise<ShareReviewEntry[]> {
  const res = await fetch(`/api/share-links/${encodeURIComponent(shareId)}/reviews`, {
    headers: workspaceHeaders(),
  });
  const data = await parseJson<{ reviews: ShareReviewEntry[] }>(res);
  return data.reviews ?? [];
}

export async function resolveShareReviewApi(
  shareId: string,
  reviewId: string,
  resolved: boolean,
): Promise<ShareReviewEntry> {
  const res = await fetch(
    `/api/share-links/${encodeURIComponent(shareId)}/reviews/${encodeURIComponent(reviewId)}`,
    {
      method: 'PATCH',
      headers: workspaceHeaders(),
      body: JSON.stringify({ resolved }),
    },
  );
  const data = await parseJson<{ review: ShareReviewEntry }>(res);
  return data.review;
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

export async function unlockPublicShareApi(token: string, password: string): Promise<string> {
  const res = await fetch(`/api/public/share/${encodeURIComponent(token)}/unlock`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = await parseJson<{ unlockToken: string }>(res);
  return data.unlockToken;
}

/**
 * Isolated public fetch: never sends workspace Authorization tokens.
 */
export async function fetchPublicShareSnapshot(
  token: string,
  unlockToken?: string | null,
): Promise<PublicShareSnapshot> {
  const res = await fetch(`/api/public/share/${encodeURIComponent(token)}`, {
    cache: 'no-store',
    headers: unlockToken ? { 'X-Share-Unlock': unlockToken } : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(
      (data as { error?: string }).error || 'Não foi possível carregar este link compartilhado.',
    ) as Error & { status?: number; passwordRequired?: boolean; title?: string };
    err.status = res.status;
    err.passwordRequired = Boolean((data as { passwordRequired?: boolean }).passwordRequired);
    err.title = (data as { title?: string }).title;
    throw err;
  }
  return data as PublicShareSnapshot;
}

export async function submitPublicShareReviewApi(
  token: string,
  payload: {
    funnelId: string;
    nodeId: string;
    kind: ShareReviewKind;
    authorName: string;
    message: string;
  },
  unlockToken?: string | null,
): Promise<Omit<ShareReviewEntry, 'shareId'>> {
  const res = await fetch(`/api/public/share/${encodeURIComponent(token)}/reviews`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(unlockToken ? { 'X-Share-Unlock': unlockToken } : {}),
    },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ review: Omit<ShareReviewEntry, 'shareId'> }>(res);
  return data.review;
}

export function getPublicShareAssetUrl(
  token: string,
  funnelId: string,
  assetId: string,
  unlockToken?: string | null,
): string {
  const base = `/api/public/share/${encodeURIComponent(token)}/assets/${encodeURIComponent(funnelId)}/${encodeURIComponent(assetId)}/file`;
  return unlockToken ? `${base}?u=${encodeURIComponent(unlockToken)}` : base;
}

export function buildAbsoluteShareUrl(sharePath: string): string {
  return `${window.location.origin}${sharePath}`;
}
