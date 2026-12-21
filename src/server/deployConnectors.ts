import fs from 'node:fs';
import path from 'node:path';

export interface NodeDeployBinding {
  funnelId: string;
  nodeId: string;
  repo?: string; // owner/name
  branch?: string;
  liveUrl?: string;
  previewUrl?: string;
  vercelProjectId?: string;
  lastDeployStatus?: 'ready' | 'building' | 'error' | 'unknown';
  lastDeployAt?: string;
  lastCommitSha?: string;
  lastQaStatus?: 'ok' | 'warning' | 'error';
  lastQaAt?: string;
  lastQaSummary?: string;
  screenshotUrl?: string;
  updatedAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DEPLOYS_FILE = path.join(DATA_DIR, 'vektor-deploys.json');

function readBindings(): NodeDeployBinding[] {
  try {
    if (fs.existsSync(DEPLOYS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DEPLOYS_FILE, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    // ignore corrupt file
  }
  return [];
}

function writeBindings(items: NodeDeployBinding[]): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${DEPLOYS_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(items, null, 2), 'utf8');
  fs.renameSync(tmp, DEPLOYS_FILE);
}

export function listNodeDeployBindings(funnelId?: string): NodeDeployBinding[] {
  const all = readBindings();
  return funnelId ? all.filter((b) => b.funnelId === funnelId) : all;
}

export function upsertNodeDeployBinding(
  input: Omit<NodeDeployBinding, 'updatedAt'>,
): NodeDeployBinding {
  const all = readBindings();
  const idx = all.findIndex((b) => b.funnelId === input.funnelId && b.nodeId === input.nodeId);
  const next: NodeDeployBinding = {
    ...(idx >= 0 ? all[idx] : {}),
    ...input,
    updatedAt: new Date().toISOString(),
  };
  if (idx >= 0) all[idx] = next;
  else all.unshift(next);
  writeBindings(all);
  return next;
}

export function removeNodeDeployBinding(funnelId: string, nodeId: string): boolean {
  const all = readBindings();
  const next = all.filter((b) => !(b.funnelId === funnelId && b.nodeId === nodeId));
  if (next.length === all.length) return false;
  writeBindings(next);
  return true;
}

export function getDeployConnectorsHealth() {
  const hasGithub = Boolean(process.env.GITHUB_TOKEN?.trim());
  const hasVercel = Boolean(process.env.VERCEL_TOKEN?.trim());
  const hasScreenshotApi = Boolean(process.env.PLAYWRIGHT_SCREENSHOT_API_URL?.trim());
  return {
    github: {
      configured: hasGithub,
      status: hasGithub ? 'connected' : 'awaiting_api',
      label: hasGithub
        ? 'GitHub API conectada'
        : 'Aguardando GITHUB_TOKEN em Settings > Secrets',
    },
    vercel: {
      configured: hasVercel,
      status: hasVercel ? 'connected' : 'awaiting_api',
      label: hasVercel
        ? 'Vercel API conectada'
        : 'Aguardando VERCEL_TOKEN em Settings > Secrets',
    },
    playwrightScreenshot: {
      configured: hasScreenshotApi,
      status: hasScreenshotApi ? 'connected' : 'awaiting_api',
      label: hasScreenshotApi
        ? 'Serviço de screenshot ativo'
        : 'QA HTTP ao vivo pronto — screenshot aguardando PLAYWRIGHT_SCREENSHOT_API_URL',
    },
  };
}

function isValidRepoSlug(repo: string): boolean {
  return /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(repo.trim());
}

export async function fetchGitHubLatestCommit(repo: string, branch = 'main'): Promise<{
  configured: boolean;
  sha?: string;
  message?: string;
  date?: string;
  url?: string;
  error?: string;
}> {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    return { configured: false, error: 'Aguardando GITHUB_TOKEN no servidor.' };
  }
  if (!isValidRepoSlug(repo)) {
    return { configured: true, error: 'Formato inválido de repositório (use usuario/repo).' };
  }
  const safeBranch = encodeURIComponent(branch.trim() || 'main');
  const res = await fetch(`https://api.github.com/repos/${repo.trim()}/commits/${safeBranch}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'VektorFunnel-DeploySync',
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    return { configured: true, error: `GitHub API retornou HTTP ${res.status}.` };
  }
  const data = (await res.json()) as {
    sha?: string;
    html_url?: string;
    commit?: { message?: string; committer?: { date?: string } };
  };
  return {
    configured: true,
    sha: data.sha?.slice(0, 7),
    message: data.commit?.message?.split('\n')[0],
    date: data.commit?.committer?.date,
    url: data.html_url,
  };
}

export async function fetchVercelLatestDeployment(projectId: string): Promise<{
  configured: boolean;
  status?: 'ready' | 'building' | 'error' | 'unknown';
  url?: string;
  createdAt?: string;
  error?: string;
}> {
  const token = process.env.VERCEL_TOKEN?.trim();
  if (!token) {
    return { configured: false, error: 'Aguardando VERCEL_TOKEN no servidor.' };
  }
  const teamId = process.env.VERCEL_TEAM_ID?.trim();
  const qs = new URLSearchParams({ projectId: projectId.trim(), limit: '1' });
  if (teamId) qs.set('teamId', teamId);
  const res = await fetch(`https://api.vercel.com/v6/deployments?${qs.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) {
    return { configured: true, error: `Vercel API retornou HTTP ${res.status}.` };
  }
  const data = (await res.json()) as {
    deployments?: Array<{ state?: string; url?: string; created?: number }>;
  };
  const latest = data.deployments?.[0];
  if (!latest) return { configured: true, status: 'unknown' };
  const st = (latest.state || '').toUpperCase();
  const mapped: 'ready' | 'building' | 'error' | 'unknown' =
    st === 'READY'
      ? 'ready'
      : st === 'BUILDING' || st === 'QUEUED' || st === 'INITIALIZING'
        ? 'building'
        : st === 'ERROR' || st === 'CANCELED'
          ? 'error'
          : 'unknown';
  return {
    configured: true,
    status: mapped,
    url: latest.url ? `https://${latest.url}` : undefined,
    createdAt: latest.created ? new Date(latest.created).toISOString() : undefined,
  };
}
