import type {
  AuditLogEntry,
  BrandRecord,
  CompanyRecord,
  Funnel,
  OutboundWebhookRule,
  ProductRecord,
  SuppressionEntry,
  WebhookDeliveryLog,
} from '../shared/types.ts';

export interface StoredApiKey {
  id: string;
  name: string;
  prefix: string;
  keyHash: string;
  scopes: string[];
  lastUsedAt: string | null;
  createdAt: string;
}

export interface StoreData {
  companies: CompanyRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
  funnels: Funnel[];
  apiKeys: StoredApiKey[];
  suppressionList?: SuppressionEntry[];
  outboundRules?: OutboundWebhookRule[];
  webhookLogs?: WebhookDeliveryLog[];
  auditLogs?: AuditLogEntry[];
}
