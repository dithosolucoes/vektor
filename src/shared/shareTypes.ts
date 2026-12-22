import type { Funnel, FunnelAssetRecord, ProductRecord } from './types.ts';

export interface ShareLinkMeta {
  id: string;
  title: string;
  funnelIds: string[];
  includeSubfunnels: boolean;
  showMetrics: boolean;
  showFinancials: boolean;
  showDossier: boolean;
  allowExport: boolean;
  active: boolean;
  tokenPreview: string;
  createdAt: string;
  expiresAt?: string | null;
  lastViewedAt?: string | null;
  viewCount: number;
  createdBy?: string;
}

export interface ShareLinkCreateInput {
  title: string;
  funnelIds: string[];
  includeSubfunnels?: boolean;
  showMetrics?: boolean;
  showFinancials?: boolean;
  showDossier?: boolean;
  allowExport?: boolean;
  expiresInDays?: number | null;
}

export interface ShareLinkUpdateInput {
  title?: string;
  funnelIds?: string[];
  includeSubfunnels?: boolean;
  showMetrics?: boolean;
  showFinancials?: boolean;
  showDossier?: boolean;
  allowExport?: boolean;
  active?: boolean;
  expiresInDays?: number | null;
}

export interface ShareLinkCreateResponse {
  link: ShareLinkMeta;
  token: string;
  sharePath: string;
}

export interface PublicShareAssetMeta {
  id: string;
  funnelId: string;
  nodeId?: string;
  kind: FunnelAssetRecord['kind'];
  ext: string;
  label: string;
  originalName: string;
  isCover?: boolean;
  inlineSafe: boolean;
  sizeBytes: number;
}

export interface PublicShareSnapshot {
  share: {
    title: string;
    showMetrics: boolean;
    showFinancials: boolean;
    showDossier: boolean;
    allowExport: boolean;
    includeSubfunnels: boolean;
    expiresAt?: string | null;
    createdAt: string;
    rootFunnelId: string;
  };
  funnels: Funnel[];
  brandNamesByFunnelId: Record<string, string>;
  products: Array<Pick<ProductRecord, 'id' | 'name' | 'role' | 'avgTicket' | 'description'>>;
  assetsByFunnelId: Record<string, PublicShareAssetMeta[]>;
}
