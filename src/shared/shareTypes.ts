import type { Funnel, FunnelAssetRecord, ProductRecord } from './types.ts';

export type ShareReviewKind = 'comment' | 'approved' | 'changes_requested';

export interface ShareReviewEntry {
  id: string;
  shareId: string;
  funnelId: string;
  nodeId: string;
  nodeLabel?: string;
  kind: ShareReviewKind;
  authorName: string;
  message: string;
  resolved: boolean;
  createdAt: string;
}

export interface ShareLinkMeta {
  id: string;
  title: string;
  funnelIds: string[];
  includeSubfunnels: boolean;
  showMetrics: boolean;
  showFinancials: boolean;
  showDossier: boolean;
  allowExport: boolean;
  allowComments: boolean;
  hasPassword: boolean;
  active: boolean;
  tokenPreview: string;
  createdAt: string;
  expiresAt?: string | null;
  lastViewedAt?: string | null;
  viewCount: number;
  reviewCount: number;
  unresolvedReviewCount: number;
  createdBy?: string;
  brandName?: string;
  brandColor?: string;
  brandLogoUrl?: string;
  openInExecutiveSummary?: boolean;
}

export interface ShareLinkCreateInput {
  title: string;
  funnelIds: string[];
  includeSubfunnels?: boolean;
  showMetrics?: boolean;
  showFinancials?: boolean;
  showDossier?: boolean;
  allowExport?: boolean;
  allowComments?: boolean;
  password?: string;
  expiresInDays?: number | null;
  brandName?: string;
  brandColor?: string;
  brandLogoUrl?: string;
  openInExecutiveSummary?: boolean;
}

export interface ShareLinkUpdateInput {
  title?: string;
  funnelIds?: string[];
  includeSubfunnels?: boolean;
  showMetrics?: boolean;
  showFinancials?: boolean;
  showDossier?: boolean;
  allowExport?: boolean;
  allowComments?: boolean;
  password?: string | null;
  active?: boolean;
  expiresInDays?: number | null;
  brandName?: string | null;
  brandColor?: string | null;
  brandLogoUrl?: string | null;
  openInExecutiveSummary?: boolean;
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
    allowComments: boolean;
    includeSubfunnels: boolean;
    expiresAt?: string | null;
    createdAt: string;
    rootFunnelId: string;
    brandName?: string;
    brandColor?: string;
    brandLogoUrl?: string;
    openInExecutiveSummary?: boolean;
  };
  funnels: Funnel[];
  brandNamesByFunnelId: Record<string, string>;
  products: Array<Pick<ProductRecord, 'id' | 'name' | 'role' | 'avgTicket' | 'description'>>;
  assetsByFunnelId: Record<string, PublicShareAssetMeta[]>;
  reviews: Array<Omit<ShareReviewEntry, 'shareId'>>;
}

export type ShareAuditEventKind =
  | 'share_open'
  | 'share_unlock_ok'
  | 'share_unlock_fail'
  | 'share_review';

export interface ShareAuditEvent {
  id: string;
  shareId: string;
  shareTitle: string;
  tokenPreview: string;
  kind: ShareAuditEventKind;
  detail?: string;
  sourceLabel?: string;
  ts: string;
}

