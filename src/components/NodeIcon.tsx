import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  Award,
  BadgeAlert,
  BadgeDollarSign,
  Ban,
  Bell,
  BookmarkCheck,
  Briefcase,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CalendarX2,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  CornerDownRight,
  CreditCard,
  Crown,
  EyeOff,
  FileCheck2,
  FileText,
  Filter,
  Flame,
  Gauge,
  GitBranch,
  GitFork,
  Globe,
  GraduationCap,
  Handshake,
  HelpCircle,
  Hourglass,
  Layers,
  Mail,
  MessageCircleMore,
  MessageSquareWarning,
  Mic,
  MousePointerClick,
  PhoneCall,
  QrCode,
  RefreshCw,
  Repeat,
  RotateCcw,
  ShieldAlert,
  ShieldBan,
  ShoppingBag,
  ShoppingCart,
  SmilePlus,
  Sparkles,
  Tag,
  TicketX,
  TrendingDown,
  TrendingUp,
  User,
  UserCheck,
  UserMinus,
  UserX,
  Users,
  Video,
  Webhook,
  Zap,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { NodeCategory, NodeTypeId } from '../shared/types';
import { getExtendedNodeVisualMeta } from './extendedNodeIcons';

export interface NodeVisualMeta {
  icon: ReactNode;
  badgeBg: string;
  badgeText: string;
  borderHover: string;
  accent: string;
}

export type BrandId =
  | 'google_ads'
  | 'google_g'
  | 'meta'
  | 'tiktok'
  | 'youtube'
  | 'instagram'
  | 'whatsapp'
  | 'manychat'
  | 'pix'
  | 'hotmart'
  | 'kiwify';

export function BrandLogo({
  brand,
  className = 'w-4 h-4',
}: {
  brand: BrandId;
  className?: string;
}) {
  if (brand === 'google_ads') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-label="Google Ads">
        <path
          d="M15.65 3.6a2.35 2.35 0 0 0-3.22.86L4.6 18.02a2.35 2.35 0 1 0 4.07 2.35l7.83-13.56a2.35 2.35 0 0 0-.85-3.21Z"
          fill="#FBBC05"
        />
        <path
          d="M19.4 18.02 15.32 10.95 11.25 18l4.08 2.35a2.35 2.35 0 0 0 4.07-2.33Z"
          fill="#4285F4"
        />
        <path
          d="M11.6 3.92a2.35 2.35 0 0 1 4.05 0l3.75 6.5 4.07 7.05a2.35 2.35 0 0 1-4.07 2.35l-7.8-13.53a2.35 2.35 0 0 1 0-2.37Z"
          fill="#4285F4"
          opacity="0.9"
        />
        <circle cx="6.64" cy="19.2" r="2.35" fill="#34A853" />
      </svg>
    );
  }

  if (brand === 'google_g') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-label="Google">
        <path
          d="M21.8 12.23c0-.72-.06-1.4-.18-2.05H12v3.88h5.5a4.7 4.7 0 0 1-2.04 3.08v2.56h3.3c1.93-1.78 3.04-4.4 3.04-7.47Z"
          fill="#4285F4"
        />
        <path
          d="M12 22c2.76 0 5.07-.91 6.76-2.47l-3.3-2.56c-.91.61-2.08.98-3.46.98-2.66 0-4.92-1.8-5.73-4.22H2.86v2.64A10 10 0 0 0 12 22Z"
          fill="#34A853"
        />
        <path
          d="M6.27 13.73A6.01 6.01 0 0 1 5.95 12c0-.6.11-1.18.32-1.73V7.63H2.86A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.37l3.2-2.64Z"
          fill="#FBBC05"
        />
        <path
          d="M12 6.05c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.06 2.99 14.76 2 12 2A10 10 0 0 0 2.86 7.63l3.41 2.64c.81-2.42 3.07-4.22 5.73-4.22Z"
          fill="#EA4335"
        />
      </svg>
    );
  }

  if (brand === 'meta') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-label="Meta">
        <defs>
          <linearGradient id="metaGrad" x1="0%" y1="50%" x2="100%" y2="50%">
            <stop offset="0%" stopColor="#0081FB" />
            <stop offset="100%" stopColor="#0064E0" />
          </linearGradient>
        </defs>
        <path
          d="M16.9 6.5c-1.8 0-3.2 1.2-4.9 3.6-1.7-2.4-3.1-3.6-4.9-3.6-2.9 0-5.1 2.9-5.1 6.3 0 2.9 1.6 4.7 3.9 4.7 1.8 0 3.2-1.1 5.1-3.9l1-1.5 1 1.5c1.9 2.8 3.3 3.9 5.1 3.9 2.3 0 3.9-1.8 3.9-4.7 0-3.4-2.2-6.3-5.1-6.3Zm-11 8.8c-1 0-1.7-.9-1.7-2.5 0-2.1 1.1-4.1 2.9-4.1 1.2 0 2.2 1.1 3.7 3.3l.3.4-.3.5c-1.5 2.2-2.6 2.4-3.6 2.4h-1.3Zm12.2 0c-1 0-2.1-.2-3.6-2.4l-.3-.5.3-.4c1.5-2.2 2.5-3.3 3.7-3.3 1.8 0 2.9 2 2.9 4.1 0 1.6-.7 2.5-1.7 2.5h-1.3Z"
          fill="url(#metaGrad)"
        />
      </svg>
    );
  }

  if (brand === 'tiktok') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-label="TikTok">
        <path
          d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 1 1-2.59-2.59c.27 0 .53.04.78.12V9.77a5.73 5.73 0 0 0-.78-.05A5.74 5.74 0 1 0 15.6 15.46V9.13a7.35 7.35 0 0 0 4.3 1.38V7.42a4.32 4.32 0 0 1-3.3-1.6Z"
          fill="#25F4EE"
          transform="translate(-0.7, -0.5)"
        />
        <path
          d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 1 1-2.59-2.59c.27 0 .53.04.78.12V9.77a5.73 5.73 0 0 0-.78-.05A5.74 5.74 0 1 0 15.6 15.46V9.13a7.35 7.35 0 0 0 4.3 1.38V7.42a4.32 4.32 0 0 1-3.3-1.6Z"
          fill="#FE2C55"
          transform="translate(0.7, 0.5)"
        />
        <path
          d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 1 1-2.59-2.59c.27 0 .53.04.78.12V9.77a5.73 5.73 0 0 0-.78-.05A5.74 5.74 0 1 0 15.6 15.46V9.13a7.35 7.35 0 0 0 4.3 1.38V7.42a4.32 4.32 0 0 1-3.3-1.6Z"
          fill="#0F172A"
        />
      </svg>
    );
  }

  if (brand === 'youtube') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-label="YouTube">
        <rect x="2" y="5" width="20" height="14" rx="4.2" fill="#FF0000" />
        <polygon points="10,8.7 16.2,12 10,15.3" fill="#FFFFFF" />
      </svg>
    );
  }

  if (brand === 'instagram') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-label="Instagram">
        <defs>
          <linearGradient id="igGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FD5949" />
            <stop offset="50%" stopColor="#D6249F" />
            <stop offset="100%" stopColor="#285AEB" />
          </linearGradient>
        </defs>
        <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill="url(#igGrad)" />
        <circle cx="12" cy="12" r="4.1" fill="none" stroke="#FFFFFF" strokeWidth="1.9" />
        <circle cx="17.2" cy="6.8" r="1.2" fill="#FFFFFF" />
      </svg>
    );
  }

  if (brand === 'whatsapp') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-label="WhatsApp">
        <path
          d="M12.04 2a9.9 9.9 0 0 0-8.56 14.87L2 22l5.28-1.38A9.9 9.9 0 1 0 12.04 2Z"
          fill="#25D366"
        />
        <path
          d="M17.46 14.41c-.28-.14-1.64-.81-1.9-.9-.25-.1-.44-.14-.62.14-.19.28-.72.9-.88 1.09-.16.18-.32.2-.6.07-.28-.14-1.18-.43-2.24-1.38-.83-.74-1.39-1.65-1.55-1.93-.16-.28-.02-.43.12-.57.13-.13.28-.32.42-.49.14-.16.18-.28.28-.46.09-.19.05-.35-.02-.49-.07-.14-.63-1.51-.86-2.06-.22-.54-.45-.46-.62-.47h-.53c-.19 0-.49.07-.75.35-.25.28-.98.95-.98 2.32s1 2.7 1.14 2.88c.14.19 1.97 3.01 4.77 4.22.67.29 1.19.46 1.59.59.67.21 1.28.18 1.76.11.54-.08 1.64-.67 1.87-1.32.23-.65.23-1.21.16-1.32-.07-.12-.25-.19-.53-.33Z"
          fill="#FFFFFF"
        />
      </svg>
    );
  }

  if (brand === 'manychat') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-label="ManyChat">
        <rect x="2.5" y="3" width="19" height="16" rx="5" fill="#0084FF" />
        <polygon points="7,19 10,19 7,22" fill="#0084FF" />
        <path d="M13.3 6.2 8.8 12h3.4l-1.3 4.8L15.4 11h-3.4l1.3-4.8Z" fill="#FFFFFF" />
      </svg>
    );
  }

  if (brand === 'pix') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-label="Pix">
        <path
          d="M12 2.4 16.9 7.3a2.2 2.2 0 0 1 0 3.1l-1.5 1.5 1.5 1.5a2.2 2.2 0 0 1 0 3.1L12 21.4l-4.9-4.9a2.2 2.2 0 0 1 0-3.1l1.5-1.5-1.5-1.5a2.2 2.2 0 0 1 0-3.1L12 2.4Z"
          fill="#32BCAD"
        />
        <path
          d="m8.9 9.1 3.1 3.1 3.1-3.1M8.9 14.9l3.1-3.1 3.1 3.1"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (brand === 'kiwify') {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-label="Kiwify">
        <rect x="2" y="2" width="20" height="20" rx="5.5" fill="#16A34A" />
        <path
          d="M7.5 7v10M7.5 12l5-5M9.8 11.2 14.8 17"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="16.4" cy="7.6" r="1.5" fill="#BEF264" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className={className} aria-label="Hotmart">
      <circle cx="12" cy="12" r="9.5" fill="#F04E23" />
      <path
        d="M13.2 6.5c.3 2.1-1.3 3.1-2.2 4.3-.7.9-.9 2-.3 3 .5.9 1.6 1.3 2.6.9 1.2-.5 1.7-2 1-3.5 1.7.9 2.6 2.8 2.1 4.6-.5 2-2.4 3.4-4.6 3.3-2.5-.1-4.3-2.2-4.1-4.8.2-2.9 2.9-4.8 5.5-7.8Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function resolvePlatformBrand(externalSource?: string): 'hotmart' | 'kiwify' | null {
  const s = (externalSource ?? '').toLowerCase();
  if (s.includes('hotmart')) return 'hotmart';
  if (s.includes('kiwify')) return 'kiwify';
  return null;
}

export function getNodeVisualMeta(type: NodeTypeId, category: NodeCategory) {
  const iconProps = 'w-4 h-4';

  const colorByCategory: Record<
    NodeCategory,
    { badgeBg: string; badgeText: string; borderHover: string; accent: string }
  > = {
    traffic: {
      badgeBg: 'bg-indigo-50/75 ring-1 ring-inset ring-indigo-500/15',
      badgeText: 'text-indigo-700',
      borderHover: 'hover:border-slate-300',
      accent: '#4338CA',
    },
    page: {
      badgeBg: 'bg-slate-100/90 ring-1 ring-inset ring-slate-900/8',
      badgeText: 'text-slate-700',
      borderHover: 'hover:border-slate-300',
      accent: '#334155',
    },
    action: {
      badgeBg: 'bg-emerald-50/75 ring-1 ring-inset ring-emerald-600/15',
      badgeText: 'text-emerald-700',
      borderHover: 'hover:border-slate-300',
      accent: '#047857',
    },
    sales: {
      badgeBg: 'bg-amber-50/80 ring-1 ring-inset ring-amber-600/18',
      badgeText: 'text-amber-800',
      borderHover: 'hover:border-slate-300',
      accent: '#B45309',
    },
  };

  let icon = <Globe className={iconProps} />;
  let customBg = '';
  let customText = '';

  switch (type) {
    // Branded Sources
    case 'meta_ads':
      icon = <BrandLogo brand="meta" className="w-4 h-4" />;
      customBg = 'bg-[#F0F4FF] ring-1 ring-inset ring-blue-600/15';
      customText = 'text-blue-700';
      break;
    case 'google_ads':
      icon = <BrandLogo brand="google_ads" className="w-4 h-4" />;
      customBg = 'bg-white ring-1 ring-inset ring-slate-900/10';
      customText = 'text-slate-700';
      break;
    case 'tiktok_ads':
      icon = <BrandLogo brand="tiktok" className="w-4 h-4" />;
      customBg = 'bg-slate-100/90 ring-1 ring-inset ring-slate-900/10';
      customText = 'text-slate-900';
      break;
    case 'youtube_ads':
      icon = <BrandLogo brand="youtube" className="w-4 h-4" />;
      customBg = 'bg-rose-50/60 ring-1 ring-inset ring-rose-600/12';
      customText = 'text-rose-700';
      break;
    case 'seo_organic':
      icon = <BrandLogo brand="google_g" className="w-4 h-4" />;
      customBg = 'bg-teal-50/65 ring-1 ring-inset ring-teal-600/12';
      customText = 'text-teal-700';
      break;
    case 'direct_social':
      icon = <BrandLogo brand="instagram" className="w-4 h-4" />;
      customBg = 'bg-pink-50/60 ring-1 ring-inset ring-pink-600/12';
      customText = 'text-pink-700';
      break;
    case 'manychat_dm':
      icon = <BrandLogo brand="manychat" className="w-4 h-4" />;
      customBg = 'bg-sky-50/70 ring-1 ring-inset ring-sky-600/14';
      customText = 'text-sky-700';
      break;
    case 'influencer_collab':
      icon = <Award className={iconProps} />;
      customBg = 'bg-fuchsia-50/65 ring-1 ring-inset ring-fuchsia-600/14';
      customText = 'text-fuchsia-800';
      break;
    case 'native_ads':
      icon = <Briefcase className={iconProps} />;
      customBg = 'bg-sky-50/65 ring-1 ring-inset ring-sky-600/14';
      customText = 'text-sky-800';
      break;
    case 'qr_offline':
      icon = <QrCode className={iconProps} />;
      customBg = 'bg-slate-100/90 ring-1 ring-inset ring-slate-900/10';
      customText = 'text-slate-700';
      break;

    // Disparo WhatsApp Complete Lifecycle
    case 'audience_segment':
      icon = <Filter className={iconProps} />;
      customBg = 'bg-[#F0F7F4] ring-1 ring-inset ring-emerald-700/14';
      customText = 'text-emerald-800';
      break;
    case 'whatsapp_blast':
    case 'whatsapp_flow':
    case 'whatsapp_group':
      icon = <BrandLogo brand="whatsapp" className="w-4 h-4" />;
      customBg = 'bg-[#EEF8F2] ring-1 ring-inset ring-emerald-700/14';
      customText = 'text-emerald-800';
      break;
    case 'wa_read':
      icon = <CheckCheck className={iconProps} />;
      customBg = 'bg-sky-50/75 ring-1 ring-inset ring-sky-600/14';
      customText = 'text-sky-700';
      break;
    case 'wa_link_click':
      icon = <MousePointerClick className={iconProps} />;
      customBg = 'bg-[#F0F7F4] ring-1 ring-inset ring-emerald-700/14';
      customText = 'text-emerald-800';
      break;
    case 'wa_reply':
      icon = <CornerDownRight className={iconProps} />;
      customBg = 'bg-[#F0F7F4] ring-1 ring-inset ring-emerald-700/14';
      customText = 'text-emerald-800';
      break;
    case 'wa_no_reply':
      icon = <Clock className={iconProps} />;
      customBg = 'bg-amber-50/80 ring-1 ring-inset ring-amber-600/16';
      customText = 'text-amber-800';
      break;
    case 'delivery_failed':
      icon = <AlertTriangle className={iconProps} />;
      customBg = 'bg-rose-50/75 ring-1 ring-inset ring-rose-600/14';
      customText = 'text-rose-700';
      break;
    case 'opt_out':
      icon = <Ban className={iconProps} />;
      customBg = 'bg-rose-50/75 ring-1 ring-inset ring-rose-600/14';
      customText = 'text-rose-800';
      break;
    case 'pix_generated':
      icon = <BrandLogo brand="pix" className="w-4 h-4" />;
      customBg = 'bg-[#EFF9F8] ring-1 ring-inset ring-teal-700/14';
      customText = 'text-teal-800';
      break;
    case 'assisted_sale':
      icon = <BadgeDollarSign className={iconProps} />;
      customBg = 'bg-[#F0F7F4] ring-1 ring-inset ring-emerald-700/14';
      customText = 'text-emerald-800';
      break;
    case 'pix_expired':
      icon = <Clock className={iconProps} />;
      customBg = 'bg-rose-50/75 ring-1 ring-inset ring-rose-600/14';
      customText = 'text-rose-800';
      break;

    // Email, SMS & Voice
    case 'email_blast':
    case 'email_sequence':
    case 'email_resend_unopened':
      icon = <Mail className={iconProps} />;
      customBg = 'bg-[#FFF9ED] ring-1 ring-inset ring-amber-600/15';
      customText = 'text-amber-800';
      break;
    case 'sms_push':
      icon = <Bell className={iconProps} />;
      customBg = 'bg-[#FFF6F0] ring-1 ring-inset ring-orange-600/15';
      customText = 'text-orange-700';
      break;
    case 'voice_drop':
      icon = <Mic className={iconProps} />;
      customBg = 'bg-[#F5F3FF] ring-1 ring-inset ring-violet-600/15';
      customText = 'text-violet-700';
      break;
    case 'affiliate':
      icon = <Users className={iconProps} />;
      break;
    case 'webhook_source':
    case 'webhook_out':
      icon = <Webhook className={iconProps} />;
      customBg = 'bg-slate-100/90 ring-1 ring-inset ring-slate-900/10';
      customText = 'text-slate-700';
      break;

    // Pages
    case 'optin':
      icon = <MousePointerClick className={iconProps} />;
      break;
    case 'presell':
      icon = <FileText className={iconProps} />;
      break;
    case 'quiz_interactive':
      icon = <HelpCircle className={iconProps} />;
      customBg = 'bg-[#F2F4FE] ring-1 ring-inset ring-indigo-600/14';
      customText = 'text-indigo-700';
      break;
    case 'vsl':
      icon = <Video className={iconProps} />;
      break;
    case 'landing':
      icon = <Layers className={iconProps} />;
      break;
    case 'vip_group_page':
      icon = <BrandLogo brand="whatsapp" className="w-4 h-4" />;
      customBg = 'bg-[#EEF8F2] ring-1 ring-inset ring-emerald-700/14';
      customText = 'text-emerald-800';
      break;
    case 'calendar_booking':
      icon = <Calendar className={iconProps} />;
      customBg = 'bg-[#F0F4FF] ring-1 ring-inset ring-blue-600/14';
      customText = 'text-blue-700';
      break;
    case 'ecommerce_cart':
      icon = <ShoppingBag className={iconProps} />;
      customBg = 'bg-[#FFF6F0] ring-1 ring-inset ring-orange-600/14';
      customText = 'text-orange-700';
      break;
    case 'webinar_reg':
    case 'webinar_live':
      icon = <Video className={iconProps} />;
      customBg = 'bg-[#F2F4FE] ring-1 ring-inset ring-indigo-600/14';
      customText = 'text-indigo-700';
      break;
    case 'checkout':
      icon = <CreditCard className={iconProps} />;
      customBg = 'bg-[#F0F5FA] ring-1 ring-inset ring-slate-700/12';
      customText = 'text-slate-700';
      break;
    case 'order_bump':
      icon = <Sparkles className={iconProps} />;
      customBg = 'bg-[#FFF9ED] ring-1 ring-inset ring-amber-600/16';
      customText = 'text-amber-800';
      break;
    case 'upsell':
      icon = <TrendingUp className={iconProps} />;
      customBg = 'bg-[#F0F7F4] ring-1 ring-inset ring-emerald-700/14';
      customText = 'text-emerald-800';
      break;
    case 'downsell':
      icon = <ArrowDownRight className={iconProps} />;
      customBg = 'bg-[#FFF9ED] ring-1 ring-inset ring-amber-600/15';
      customText = 'text-amber-800';
      break;
    case 'thank_you':
      icon = <CheckCircle2 className={iconProps} />;
      customBg = 'bg-[#EFF9F8] ring-1 ring-inset ring-teal-700/14';
      customText = 'text-teal-800';
      break;
    case 'members_area':
      icon = <GraduationCap className={iconProps} />;
      customBg = 'bg-[#F2F4FE] ring-1 ring-inset ring-indigo-600/14';
      customText = 'text-indigo-700';
      break;
    case 'application':
      icon = <FileCheck2 className={iconProps} />;
      break;

    // Logic, Events & Outcomes
    case 'condition_if':
      icon = <GitFork className={iconProps} />;
      customBg = 'bg-[#F5F3FF] ring-1 ring-inset ring-violet-600/15';
      customText = 'text-violet-700';
      break;
    case 'split_ab':
      icon = <GitBranch className={iconProps} />;
      customBg = 'bg-[#F2F4FE] ring-1 ring-inset ring-indigo-600/14';
      customText = 'text-indigo-700';
      break;
    case 'wait_delay':
      icon = <Clock className={iconProps} />;
      customBg = 'bg-slate-100/90 ring-1 ring-inset ring-slate-900/10';
      customText = 'text-slate-600';
      break;
    case 'form_submit':
      icon = <UserCheck className={iconProps} />;
      break;
    case 'add_to_cart':
      icon = <ShoppingCart className={iconProps} />;
      break;
    case 'checkout_abandon':
      icon = <ShoppingBag className={iconProps} />;
      customBg = 'bg-[#FFF5F6] ring-1 ring-inset ring-rose-600/14';
      customText = 'text-rose-700';
      break;
    case 'card_declined':
      icon = <CreditCard className={iconProps} />;
      customBg = 'bg-[#FFF5F6] ring-1 ring-inset ring-rose-600/14';
      customText = 'text-rose-700';
      break;
    case 'video_retention':
      icon = <Video className={iconProps} />;
      customBg = 'bg-[#F0F4FF] ring-1 ring-inset ring-blue-600/14';
      customText = 'text-blue-700';
      break;
    case 'purchase':
      icon = <BadgeDollarSign className={iconProps} />;
      customBg = 'bg-[#EEF8F2] ring-1 ring-inset ring-emerald-700/16';
      customText = 'text-emerald-800';
      break;
    case 'subscription_mrr':
      icon = <Repeat className={iconProps} />;
      customBg = 'bg-[#EEF8F2] ring-1 ring-inset ring-emerald-700/16';
      customText = 'text-emerald-800';
      break;
    case 'refund_chargeback':
      icon = <RotateCcw className={iconProps} />;
      customBg = 'bg-[#FFF5F6] ring-1 ring-inset ring-rose-600/15';
      customText = 'text-rose-800';
      break;
    case 'lead_lost':
      icon = <UserX className={iconProps} />;
      customBg = 'bg-slate-100/90 ring-1 ring-inset ring-slate-900/10';
      customText = 'text-slate-600';
      break;
    case 'crm_tag':
      icon = <Tag className={iconProps} />;
      break;
    case 'sdr_call':
      icon = <PhoneCall className={iconProps} />;
      break;
    case 'closer_meeting':
      icon = <Briefcase className={iconProps} />;
      break;
    case 'no_show':
      icon = <CalendarX2 className={iconProps} />;
      customBg = 'bg-[#FFF5F6] ring-1 ring-inset ring-rose-600/14';
      customText = 'text-rose-700';
      break;
    case 'proposal':
      icon = <FileText className={iconProps} />;
      break;
    case 'contract_won':
      icon = <BadgeDollarSign className={iconProps} />;
      customBg = 'bg-[#EEF8F2] ring-1 ring-inset ring-emerald-700/16';
      customText = 'text-emerald-800';
      break;

    // 7. Ciclo de Vida do Lead (Lifecycle / CRM)
    case 'lead_anonymous':
      icon = <EyeOff className={iconProps} />;
      customBg = 'bg-zinc-100 ring-1 ring-inset ring-zinc-900/10';
      customText = 'text-zinc-600';
      break;
    case 'lead_cold':
      icon = <User className={iconProps} />;
      customBg = 'bg-[#F0F6FC] ring-1 ring-inset ring-sky-700/14';
      customText = 'text-sky-800';
      break;
    case 'lead_engaged':
      icon = <Flame className={iconProps} />;
      customBg = 'bg-[#FFF8EE] ring-1 ring-inset ring-amber-600/16';
      customText = 'text-amber-800';
      break;
    case 'lead_mql':
      icon = <Gauge className={iconProps} />;
      customBg = 'bg-[#F2F4FE] ring-1 ring-inset ring-indigo-600/14';
      customText = 'text-indigo-700';
      break;
    case 'lead_sql':
      icon = <UserCheck className={iconProps} />;
      customBg = 'bg-[#F5F3FF] ring-1 ring-inset ring-violet-600/14';
      customText = 'text-violet-700';
      break;
    case 'lead_opportunity':
      icon = <Handshake className={iconProps} />;
      customBg = 'bg-[#EFF9F8] ring-1 ring-inset ring-teal-700/14';
      customText = 'text-teal-800';
      break;
    case 'customer_active':
      icon = <CheckCircle2 className={iconProps} />;
      customBg = 'bg-[#EEF8F2] ring-1 ring-inset ring-emerald-700/16';
      customText = 'text-emerald-800';
      break;
    case 'customer_vip':
      icon = <Crown className={iconProps} />;
      customBg = 'bg-[#FFF9EB] ring-1 ring-inset ring-amber-700/20';
      customText = 'text-amber-800';
      break;
    case 'lead_dormant':
      icon = <UserMinus className={iconProps} />;
      customBg = 'bg-zinc-100 ring-1 ring-inset ring-zinc-900/10';
      customText = 'text-zinc-600';
      break;

    // 8. Reações & Micro-Interações
    case 'msg_sent':
      icon = <Check className={iconProps} />;
      customBg = 'bg-zinc-100 ring-1 ring-inset ring-zinc-900/10';
      customText = 'text-zinc-600';
      break;
    case 'msg_delivered':
      icon = <CheckCheck className={iconProps} />;
      customBg = 'bg-[#F0F6FC] ring-1 ring-inset ring-slate-700/12';
      customText = 'text-slate-700';
      break;
    case 'msg_audio_media':
      icon = <Mic className={iconProps} />;
      customBg = 'bg-[#F5F3FF] ring-1 ring-inset ring-violet-600/14';
      customText = 'text-violet-700';
      break;
    case 'msg_emoji_positive':
      icon = <SmilePlus className={iconProps} />;
      customBg = 'bg-[#EEF8F2] ring-1 ring-inset ring-emerald-700/16';
      customText = 'text-emerald-800';
      break;
    case 'msg_saved_contact':
      icon = <BookmarkCheck className={iconProps} />;
      customBg = 'bg-[#EFF9F8] ring-1 ring-inset ring-teal-700/14';
      customText = 'text-teal-800';
      break;
    case 'msg_typing':
      icon = <MessageCircleMore className={iconProps} />;
      customBg = 'bg-[#F0F6FC] ring-1 ring-inset ring-sky-700/14';
      customText = 'text-sky-700';
      break;
    case 'msg_ask_later':
      icon = <CalendarClock className={iconProps} />;
      customBg = 'bg-[#FFF8EE] ring-1 ring-inset ring-amber-600/16';
      customText = 'text-amber-800';
      break;
    case 'msg_objection':
      icon = <MessageSquareWarning className={iconProps} />;
      customBg = 'bg-[#FFF8EE] ring-1 ring-inset ring-amber-700/18';
      customText = 'text-amber-800';
      break;
    case 'msg_blocked':
      icon = <ShieldBan className={iconProps} />;
      customBg = 'bg-[#FFF5F6] ring-1 ring-inset ring-rose-600/15';
      customText = 'text-rose-700';
      break;
    case 'msg_spam':
      icon = <ShieldAlert className={iconProps} />;
      customBg = 'bg-[#FFF5F6] ring-1 ring-inset ring-rose-600/18';
      customText = 'text-rose-800';
      break;

    // 9. Financeiro & Carrinho Extras
    case 'subscription_overdue':
      icon = <BadgeAlert className={iconProps} />;
      customBg = 'bg-[#FFF5F6] ring-1 ring-inset ring-rose-600/15';
      customText = 'text-rose-700';
      break;

    // 10. Comercial & Atendimento Extras
    case 'support_queue':
      icon = <Hourglass className={iconProps} />;
      customBg = 'bg-[#FFF8EE] ring-1 ring-inset ring-amber-600/16';
      customText = 'text-amber-800';
      break;
    case 'meeting_showup':
      icon = <CalendarCheck2 className={iconProps} />;
      customBg = 'bg-[#EEF8F2] ring-1 ring-inset ring-emerald-700/16';
      customText = 'text-emerald-800';
      break;
    case 'followup_active':
      icon = <Repeat className={iconProps} />;
      customBg = 'bg-[#F2F4FE] ring-1 ring-inset ring-indigo-600/14';
      customText = 'text-indigo-700';
      break;

    // 11. Lógica, Score & Gatilhos de Produto/Oferta
    case 'score_trigger':
      icon = <Zap className={iconProps} />;
      customBg = 'bg-[#F5F3FF] ring-1 ring-inset ring-violet-600/15';
      customText = 'text-violet-700';
      break;
    case 'offer_lot_change':
      icon = <TrendingUp className={iconProps} />;
      customBg = 'bg-[#FFF8EE] ring-1 ring-inset ring-amber-700/18';
      customText = 'text-amber-800';
      break;
    case 'offer_sold_out':
      icon = <Ban className={iconProps} />;
      customBg = 'bg-[#FFF5F6] ring-1 ring-inset ring-rose-600/16';
      customText = 'text-rose-700';
      break;
    case 'coupon_expired':
      icon = <TicketX className={iconProps} />;
      customBg = 'bg-[#FFF5F6] ring-1 ring-inset ring-rose-600/14';
      customText = 'text-rose-700';
      break;
    case 'plan_downgrade':
      icon = <TrendingDown className={iconProps} />;
      customBg = 'bg-[#FFF8EE] ring-1 ring-inset ring-amber-600/16';
      customText = 'text-amber-800';
      break;

    // 12. Automação Ativa (Maestro) — Blocos Lego
    case 'auto_trigger':
      icon = <Zap className={iconProps} />;
      customBg = 'bg-amber-50 ring-1 ring-inset ring-amber-500/30';
      customText = 'text-amber-700';
      break;
    case 'auto_wait':
      icon = <Clock className={iconProps} />;
      customBg = 'bg-sky-50 ring-1 ring-inset ring-sky-500/30';
      customText = 'text-sky-700';
      break;
    case 'auto_condition':
      icon = <GitFork className={iconProps} />;
      customBg = 'bg-violet-50 ring-1 ring-inset ring-violet-500/30';
      customText = 'text-violet-700';
      break;
    case 'auto_action':
      icon = <Bell className={iconProps} />;
      customBg = 'bg-emerald-50 ring-1 ring-inset ring-emerald-500/30';
      customText = 'text-emerald-700';
      break;

    default: {
      const ext = getExtendedNodeVisualMeta(type, category, colorByCategory);
      if (ext) return ext;
      icon = <Activity className={iconProps} />;
    }
  }

  const base = colorByCategory[category];
  return {
    icon,
    badgeBg: customBg || base.badgeBg,
    badgeText: customText || base.badgeText,
    borderHover: base.borderHover,
    accent: base.accent,
  };
}
