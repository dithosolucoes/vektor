import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface ObjectStorageStatus {
  mode: 's3_compatible' | 'local';
  configured: boolean;
  label: string;
  bucket?: string;
  endpointHost?: string;
  missingEnv: string[];
}

function getS3Config() {
  const endpoint = process.env.S3_ENDPOINT?.trim() || '';
  const region = process.env.S3_REGION?.trim() || 'auto';
  const bucket = process.env.S3_BUCKET?.trim() || '';
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim() || '';
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim() || '';
  const publicBaseUrl = process.env.S3_PUBLIC_BASE_URL?.trim() || '';
  const missingEnv: string[] = [];
  if (!endpoint) missingEnv.push('S3_ENDPOINT');
  if (!bucket) missingEnv.push('S3_BUCKET');
  if (!accessKeyId) missingEnv.push('S3_ACCESS_KEY_ID');
  if (!secretAccessKey) missingEnv.push('S3_SECRET_ACCESS_KEY');
  return {
    endpoint,
    region,
    bucket,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl,
    missingEnv,
    configured: missingEnv.length === 0,
  };
}

export function getObjectStorageStatus(): ObjectStorageStatus {
  const cfg = getS3Config();
  if (!cfg.configured) {
    return {
      mode: 'local',
      configured: false,
      label: 'Disco local do servidor (aguardando R2 / S3 / Supabase Storage)',
      missingEnv: cfg.missingEnv,
    };
  }
  let host = cfg.endpoint;
  try {
    host = new URL(cfg.endpoint).host;
  } catch {
    // keep raw
  }
  return {
    mode: 's3_compatible',
    configured: true,
    label: `Storage em nuvem ativo (${cfg.bucket})`,
    bucket: cfg.bucket,
    endpointHost: host,
    missingEnv: [],
  };
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmac(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function signAwsV4Put(params: {
  endpoint: string;
  region: string;
  bucket: string;
  objectKey: string;
  accessKeyId: string;
  secretAccessKey: string;
  contentType: string;
  body: Buffer;
}) {
  const base = params.endpoint.replace(/\/+$/, '');
  const cleanKey = params.objectKey.replace(/^\/+/, '');
  const url = new URL(`${base}/${params.bucket}/${cleanKey}`);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(params.body);

  const canonicalHeaders =
    `content-type:${params.contentType}\n` +
    `host:${url.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = [
    'PUT',
    url.pathname,
    url.searchParams.toString(),
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${params.region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmac(`AWS4${params.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, params.region);
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  return {
    url: url.toString(),
    headers: {
      'Content-Type': params.contentType,
      'x-amz-date': amzDate,
      'x-amz-content-sha256': payloadHash,
      Authorization: `AWS4-HMAC-SHA256 Credential=${params.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  };
}

/**
 * Uploads an object to S3/R2/Supabase Storage when configured,
 * or safely saves it to a confined local directory as fallback.
 */
export async function storeObjectBuffer(input: {
  objectKey: string;
  body: Buffer;
  contentType: string;
  localFallbackDir?: string;
}): Promise<{ provider: 's3_compatible' | 'local'; location: string; publicUrl?: string }> {
  const cfg = getS3Config();
  if (cfg.configured) {
    const signed = signAwsV4Put({
      endpoint: cfg.endpoint,
      region: cfg.region,
      bucket: cfg.bucket,
      objectKey: input.objectKey,
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
      contentType: input.contentType,
      body: input.body,
    });
    const res = await fetch(signed.url, {
      method: 'PUT',
      headers: signed.headers,
      body: new Uint8Array(input.body),
      signal: AbortSignal.timeout(30000),
    });
    if (!res.ok) {
      throw new Error(`Falha ao enviar para Storage em nuvem (HTTP ${res.status}).`);
    }
    const cleanKey = input.objectKey.replace(/^\/+/, '');
    const publicUrl = cfg.publicBaseUrl
      ? `${cfg.publicBaseUrl.replace(/\/+$/, '')}/${cleanKey}`
      : undefined;
    return { provider: 's3_compatible', location: `s3://${cfg.bucket}/${cleanKey}`, publicUrl };
  }

  const baseDir = path.resolve(input.localFallbackDir || path.join(process.cwd(), 'data', 'funnel-assets'));
  const resolved = path.resolve(baseDir, input.objectKey.replace(/^\/+/, ''));
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Caminho de arquivo inválido.');
  }
  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  fs.writeFileSync(resolved, input.body);
  return { provider: 'local', location: resolved };
}
