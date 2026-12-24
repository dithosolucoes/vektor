import type {
  BrandPlaybookCategory,
  ProductRecord,
  ValueLadderRole,
} from '../../shared/types.ts';

export type SelectionScope =
  | { kind: 'holding' }
  | { kind: 'company'; companyId: string }
  | { kind: 'brand'; brandId: string };

export const COMPANY_COLORS = ['#2563EB', '#059669', '#4F46E5', '#D97706', '#0F172A', '#E11D48'];

export function getRoleAccentText(role: ValueLadderRole): string {
  switch (role) {
    case 'lead_magnet':
      return 'text-slate-600';
    case 'entry':
      return 'text-blue-600';
    case 'order_bump':
      return 'text-amber-600';
    case 'core':
      return 'text-emerald-700';
    case 'upsell':
      return 'text-indigo-600';
    case 'downsell':
      return 'text-orange-600';
    case 'recurring':
      return 'text-teal-700';
    case 'high_ticket':
      return 'text-slate-900';
  }
}

export type CompanyModalState = {
  open: boolean;
  editingId?: string;
  name: string;
  segment: string;
  website: string;
  color: string;
};

export type BrandModalState = {
  open: boolean;
  editingId?: string;
  companyId: string;
  name: string;
  positioning: string;
  toneOfVoice: string;
  website: string;
};

export type ProductModalState = {
  open: boolean;
  editingId?: string;
  brandId: string;
  name: string;
  role: ValueLadderRole;
  avgTicket: string;
  unitCost: string;
  platform: string;
  checkoutUrl: string;
  description: string;
  status: ProductRecord['status'];
};

export type PlaybookModalState = {
  brandId: string;
  editingId?: string;
  title: string;
  category: BrandPlaybookCategory;
  content: string;
};

export type ConfirmDeleteTarget =
  | { kind: 'company'; id: string }
  | { kind: 'brand'; id: string }
  | { kind: 'product'; id: string }
  | null;
