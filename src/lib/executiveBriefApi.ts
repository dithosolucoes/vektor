import type { FunnelExecutiveBrief } from '../shared/types.ts';
import { getSessionToken } from './productionApi.ts';

export async function generateExecutiveBriefDraftApi(
  funnelId: string,
): Promise<FunnelExecutiveBrief> {
  const token = getSessionToken();
  const res = await fetch(`/api/v1/funnels/${encodeURIComponent(funnelId)}/executive-brief-draft`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Workspace-Client': 'vektor-ui',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Erro HTTP ${res.status}`);
  }
  return (data as { draft: FunnelExecutiveBrief }).draft;
}
