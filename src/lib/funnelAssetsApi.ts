import type { Funnel, FunnelAssetRecord } from '../shared/types.ts';
import { getSessionToken } from './productionApi.ts';

function clientHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getSessionToken();
  return {
    'X-Workspace-Client': 'vektor-ui',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(extra ?? {}),
  };
}

export interface PackageImportResponse {
  funnel: Funnel;
  assetsImported: FunnelAssetRecord[];
  brainItemsImported: number;
  brainTasksImported: number;
  matchedToNodes: number;
  skippedFiles: string[];
}

export function getFunnelAssetUrl(funnelId: string, assetId: string, download = false): string {
  const qs = download ? '?download=1' : '';
  return `/api/funnels/${encodeURIComponent(funnelId)}/assets/${encodeURIComponent(assetId)}/file${qs}`;
}

export function getBoilerplateZipUrl(): string {
  return '/api/funnels/package/boilerplate';
}

export function getExportFunnelPackageUrl(funnelId: string): string {
  return `/api/funnels/${encodeURIComponent(funnelId)}/package/export`;
}

export async function fetchFunnelAssets(
  funnelId: string,
  nodeId?: string,
): Promise<FunnelAssetRecord[]> {
  const qs = nodeId ? `?nodeId=${encodeURIComponent(nodeId)}` : '';
  const res = await fetch(`/api/funnels/${encodeURIComponent(funnelId)}/assets${qs}`, {
    headers: clientHeaders(),
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { assets?: FunnelAssetRecord[] };
  return Array.isArray(data.assets) ? data.assets : [];
}

export interface FunnelAssetIntegrityReport {
  funnelId: string;
  total: number;
  okCount: number;
  missingCount: number;
  missing: Array<{
    id: string;
    label: string;
    originalName: string;
    nodeId?: string;
    kind: FunnelAssetRecord['kind'];
    ext: string;
  }>;
}

export async function auditFunnelAssetsIntegrityApi(
  funnelId: string,
): Promise<FunnelAssetIntegrityReport> {
  const res = await fetch(`/api/funnels/${encodeURIComponent(funnelId)}/assets/integrity`, {
    headers: clientHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Erro ao verificar integridade das mídias'));
  }
  return (await res.json()) as FunnelAssetIntegrityReport;
}

export async function purgeMissingFunnelAssetsApi(
  funnelId: string,
): Promise<{ removedCount: number; remainingCount: number }> {
  const res = await fetch(`/api/funnels/${encodeURIComponent(funnelId)}/assets/purge-missing`, {
    method: 'POST',
    headers: clientHeaders(),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Erro ao limpar registros ausentes'));
  }
  return (await res.json()) as { removedCount: number; remainingCount: number };
}

export async function replaceFunnelAssetApi(params: {
  funnelId: string;
  assetId: string;
  file: File;
}): Promise<FunnelAssetRecord> {
  const filename = params.file.name || 'arquivo';
  const mimeType = params.file.type || 'application/octet-stream';
  const res = await fetch(
    `/api/funnels/${encodeURIComponent(params.funnelId)}/assets/${encodeURIComponent(params.assetId)}/replace?filename=${encodeURIComponent(filename)}`,
    {
      method: 'POST',
      headers: clientHeaders({
        'Content-Type': 'application/octet-stream',
        'X-Asset-Filename': encodeURIComponent(filename),
        'X-Asset-Mime': mimeType,
      }),
      body: params.file,
    },
  );
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Erro ao reenviar arquivo'));
  }
  const data = (await res.json()) as { asset: FunnelAssetRecord };
  return data.asset;
}

const CHUNK_THRESHOLD_BYTES = 12 * 1024 * 1024; // 12 MB
const CHUNK_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB per chunk (well below Cloud Run 32 MiB HTTP/1.1 limit)

async function parseApiError(res: Response, fallback: string): Promise<string> {
  const text = await res.text().catch(() => '');
  if (text) {
    try {
      const data = JSON.parse(text) as { error?: unknown };
      if (typeof data?.error === 'string' && data.error.trim()) {
        return data.error.trim();
      }
    } catch {
      // non-JSON proxy error (e.g. Cloud Run 413 HTML page)
    }
  }
  if (res.status === 413) {
    return 'O servidor recusou o tamanho deste envio (HTTP 413). Use "Selecionar Pasta Normal" ou um arquivo menor.';
  }
  return `${fallback} (HTTP ${res.status})`;
}

export async function uploadFunnelAsset(params: {
  funnelId: string;
  file: File;
  nodeId?: string;
  folder?: string;
  relativePath?: string;
  autoMatch?: boolean;
  setAsCover?: boolean;
}): Promise<FunnelAssetRecord> {
  const res = await uploadFunnelAssetDetailed(params);
  return res.asset;
}

export async function uploadFunnelAssetDetailed(params: {
  funnelId: string;
  file: File;
  nodeId?: string;
  folder?: string;
  relativePath?: string;
  autoMatch?: boolean;
  setAsCover?: boolean;
}): Promise<{ asset: FunnelAssetRecord; matchedNodeId: string | null }> {
  const filename = params.file.name || 'arquivo';
  const mimeType = params.file.type || 'application/octet-stream';

  // Auto-switch to chunked upload for files > 12 MB so large videos/PDFs pass Cloud Run 32 MiB proxy limit
  if (params.file.size > CHUNK_THRESHOLD_BYTES) {
    const initRes = await fetch(
      `/api/funnels/${encodeURIComponent(params.funnelId)}/assets/chunk-init`,
      {
        method: 'POST',
        headers: clientHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          filename,
          relativePath: params.relativePath,
          folder: params.folder,
          mimeType,
          nodeId: params.nodeId,
          autoMatch: Boolean(params.autoMatch),
          setAsCover: Boolean(params.setAsCover),
          totalSize: params.file.size,
        }),
      },
    );
    if (!initRes.ok) {
      throw new Error(await parseApiError(initRes, 'Erro ao iniciar envio em partes'));
    }
    const initData = (await initRes.json()) as { uploadId: string; maxChunkBytes?: number };
    const chunkSize = Math.min(CHUNK_SIZE_BYTES, initData.maxChunkBytes || CHUNK_SIZE_BYTES);

    let offset = 0;
    while (offset < params.file.size) {
      const end = Math.min(params.file.size, offset + chunkSize);
      const slice = params.file.slice(offset, end);
      const chunkRes = await fetch(
        `/api/funnels/${encodeURIComponent(params.funnelId)}/assets/chunk/${encodeURIComponent(initData.uploadId)}?offset=${offset}`,
        {
          method: 'POST',
          headers: clientHeaders({ 'Content-Type': 'application/octet-stream' }),
          body: slice,
        },
      );
      if (!chunkRes.ok) {
        throw new Error(await parseApiError(chunkRes, 'Erro ao enviar parte do arquivo'));
      }
      const chunkData = (await chunkRes.json()) as { bytesWritten: number };
      offset = chunkData.bytesWritten;
    }

    const doneRes = await fetch(
      `/api/funnels/${encodeURIComponent(params.funnelId)}/assets/chunk/${encodeURIComponent(initData.uploadId)}/complete`,
      {
        method: 'POST',
        headers: clientHeaders(),
      },
    );
    if (!doneRes.ok) {
      throw new Error(await parseApiError(doneRes, 'Erro ao finalizar arquivo'));
    }
    const doneData = (await doneRes.json()) as { asset: FunnelAssetRecord; matchedNodeId?: string | null };
    return {
      asset: doneData.asset,
      matchedNodeId: typeof doneData.matchedNodeId === 'string' ? doneData.matchedNodeId : null,
    };
  }

  const qs = new URLSearchParams();
  qs.set('filename', filename);
  if (params.nodeId) qs.set('nodeId', params.nodeId);
  if (params.folder) qs.set('folder', params.folder);
  if (params.relativePath) qs.set('relativePath', params.relativePath);
  if (params.autoMatch) qs.set('autoMatch', '1');
  if (params.setAsCover) qs.set('setAsCover', '1');

  const headers: Record<string, string> = clientHeaders({
    'Content-Type': 'application/octet-stream',
    'X-Asset-Filename': encodeURIComponent(filename),
    'X-Asset-Mime': mimeType,
  });
  if (params.relativePath) {
    headers['X-Asset-Relative-Path'] = encodeURIComponent(params.relativePath);
  }

  const res = await fetch(
    `/api/funnels/${encodeURIComponent(params.funnelId)}/assets?${qs.toString()}`,
    {
      method: 'POST',
      headers,
      body: params.file,
    },
  );
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Erro ao enviar arquivo'));
  }
  const data = (await res.json()) as { asset: FunnelAssetRecord; matchedNodeId?: string | null };
  return {
    asset: data.asset,
    matchedNodeId: typeof data.matchedNodeId === 'string' ? data.matchedNodeId : null,
  };
}

export async function updateFunnelAsset(
  funnelId: string,
  assetId: string,
  patch: { nodeId?: string | null; label?: string; notes?: string; isCover?: boolean },
): Promise<FunnelAssetRecord> {
  const res = await fetch(
    `/api/funnels/${encodeURIComponent(funnelId)}/assets/${encodeURIComponent(assetId)}`,
    {
      method: 'PATCH',
      headers: clientHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(patch),
    },
  );
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Erro ao atualizar arquivo'));
  }
  const data = (await res.json()) as { asset: FunnelAssetRecord };
  return data.asset;
}

export async function deleteFunnelAssetApi(funnelId: string, assetId: string): Promise<boolean> {
  const res = await fetch(
    `/api/funnels/${encodeURIComponent(funnelId)}/assets/${encodeURIComponent(assetId)}`,
    {
      method: 'DELETE',
      headers: clientHeaders(),
    },
  );
  return res.ok;
}

export async function fetchFunnelAssetTextPreview(
  funnelId: string,
  assetId: string,
): Promise<{ content: string; truncated: boolean } | null> {
  const res = await fetch(
    `/api/funnels/${encodeURIComponent(funnelId)}/assets/${encodeURIComponent(assetId)}/text`,
    { headers: clientHeaders() },
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { content: string; truncated: boolean };
  return data;
}

export async function initFunnelPackageApi(params: {
  funnelJson: Record<string, unknown>;
  brainItems?: unknown;
  brainTasks?: unknown;
}): Promise<{ funnel: Funnel; brainItemsImported: number; brainTasksImported: number }> {
  const res = await fetch('/api/funnels/package/init', {
    method: 'POST',
    headers: clientHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(params),
  });
  if (!res.ok) {
    throw new Error(await parseApiError(res, 'Erro ao criar funil a partir do pacote'));
  }
  return (await res.json()) as { funnel: Funnel; brainItemsImported: number; brainTasksImported: number };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
