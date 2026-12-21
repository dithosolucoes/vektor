import dns from 'node:dns/promises';
import net from 'node:net';

export interface PageQaReport {
  url: string;
  checkedAt: string;
  ok: boolean;
  status: 'ok' | 'warning' | 'error';
  httpStatus?: number;
  latencyMs: number;
  isHttps: boolean;
  title?: string;
  hasMobileViewport: boolean;
  hasForm: boolean;
  hasCheckoutLink: boolean;
  pixelsDetected: string[];
  issues: string[];
  screenshotStatus: 'captured' | 'awaiting_service' | 'failed';
  screenshotUrl?: string;
}

function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
    if (lower.startsWith('fe80:')) return true;
    if (lower.startsWith('::ffff:')) {
      return isPrivateOrBlockedIp(lower.slice(7));
    }
    return false;
  }
  return true;
}

export async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('URL inválida. Use o formato https://seu-site.com');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Apenas URLs http:// ou https:// são permitidas.');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host === 'metadata.google.internal'
  ) {
    throw new Error('Endereços locais ou internos não são permitidos.');
  }
  if (net.isIP(host)) {
    if (isPrivateOrBlockedIp(host)) {
      throw new Error('Endereços IP privados ou locais não são permitidos.');
    }
    return parsed;
  }
  try {
    const records = await dns.lookup(host, { all: true });
    if (records.length === 0 || records.some((r) => isPrivateOrBlockedIp(r.address))) {
      throw new Error('O domínio aponta para um endereço privado/não permitido.');
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('privado')) throw err;
    // Allow DNS failures to surface as clean network error during fetch
  }
  return parsed;
}

/**
 * Runs a live SSRF-protected QA probe on any public landing/checkout page:
 * status code, latency, HTTPS, title, mobile viewport, forms, checkout links & pixels.
 * Requests a real screenshot only if PLAYWRIGHT_SCREENSHOT_API_URL is configured.
 */
export async function runPageQaCheck(rawUrl: string): Promise<PageQaReport> {
  const safeUrl = await assertSafePublicUrl(rawUrl);
  const started = Date.now();
  const issues: string[] = [];
  const isHttps = safeUrl.protocol === 'https:';
  if (!isHttps) {
    issues.push('Página sem HTTPS — recomendado ativar SSL.');
  }

  let httpStatus: number | undefined;
  let html = '';
  try {
    const res = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'follow',
      headers: { 'User-Agent': 'VektorFunnel-PageQA/1.0' },
      signal: AbortSignal.timeout(12000),
    });
    httpStatus = res.status;
    if (!res.ok) {
      issues.push(`Página retornou erro HTTP ${res.status}.`);
    }
    const text = await res.text();
    html = text.slice(0, 250_000);
  } catch (err) {
    const latencyMs = Date.now() - started;
    return {
      url: safeUrl.toString(),
      checkedAt: new Date().toISOString(),
      ok: false,
      status: 'error',
      latencyMs,
      isHttps,
      hasMobileViewport: false,
      hasForm: false,
      hasCheckoutLink: false,
      pixelsDetected: [],
      issues: [
        err instanceof Error
          ? `Não foi possível acessar a página: ${err.message}`
          : 'Erro de rede ao acessar a página.',
      ],
      screenshotStatus: 'awaiting_service',
    };
  }

  const latencyMs = Date.now() - started;
  if (latencyMs > 3000) {
    issues.push(`Carregamento lento (${latencyMs} ms).`);
  }

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 120) : undefined;

  const hasMobileViewport = /<meta[^>]+name=["']viewport["']/i.test(html);
  if (!hasMobileViewport) {
    issues.push('Meta tag de viewport mobile ausente.');
  }

  const hasForm = /<form[\s>]/i.test(html);
  const hasCheckoutLink = /(hotmart|kiwify|stripe|eduzz|monetizze|braip|pagar|checkout|buy\.stripe)/i.test(html);

  const pixelsDetected: string[] = [];
  if (/(fbq\(|connect\.facebook\.net\/.*fbevents\.js)/i.test(html)) pixelsDetected.push('Meta Pixel');
  if (/(googletagmanager\.com\/gtm\.js|GTM-)/i.test(html)) pixelsDetected.push('Google Tag Manager');
  if (/(googletagmanager\.com\/gtag\/js|G-[A-Z0-9]{6,}|gtag\()/i.test(html)) pixelsDetected.push('Google Analytics / Ads');
  if (/(analytics\.tiktok\.com|ttq\.load)/i.test(html)) pixelsDetected.push('TikTok Pixel');
  if (/(clarity\.ms\/tag)/i.test(html)) pixelsDetected.push('Microsoft Clarity');

  if (pixelsDetected.length === 0) {
    issues.push('Nenhum pixel/tag de rastreamento detectado no HTML inicial.');
  }

  let screenshotStatus: PageQaReport['screenshotStatus'] = 'awaiting_service';
  let screenshotUrl: string | undefined;
  const screenshotEndpoint = process.env.PLAYWRIGHT_SCREENSHOT_API_URL?.trim();
  if (screenshotEndpoint) {
    try {
      const safeService = await assertSafePublicUrl(screenshotEndpoint);
      const sRes = await fetch(safeService.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: safeUrl.toString(), viewport: { width: 1280, height: 720 } }),
        signal: AbortSignal.timeout(15000),
      });
      if (sRes.ok) {
        const sData = (await sRes.json().catch(() => ({}))) as { screenshotUrl?: string };
        if (sData.screenshotUrl && /^https?:\/\//i.test(sData.screenshotUrl)) {
          screenshotStatus = 'captured';
          screenshotUrl = sData.screenshotUrl;
        } else {
          screenshotStatus = 'failed';
        }
      } else {
        screenshotStatus = 'failed';
      }
    } catch {
      screenshotStatus = 'failed';
    }
  }

  const ok = Boolean(httpStatus && httpStatus < 400);
  const status: PageQaReport['status'] = !ok ? 'error' : issues.length > 0 ? 'warning' : 'ok';

  return {
    url: safeUrl.toString(),
    checkedAt: new Date().toISOString(),
    ok,
    status,
    httpStatus,
    latencyMs,
    isHttps,
    title,
    hasMobileViewport,
    hasForm,
    hasCheckoutLink,
    pixelsDetected,
    issues,
    screenshotStatus,
    screenshotUrl,
  };
}
