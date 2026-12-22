import {
  AlertTriangle,
  ArrowUpRight,
  Barcode,
  BookOpen,
  Box,
  Calculator,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Globe,
  Heart,
  HelpCircle,
  Link2,
  Lock,
  Package,
  Receipt,
  RefreshCcw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Tag,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import { formatCurrencyBRL } from '../../shared/funnelMath';
import { hasBool, hasNum, numVal, strVal, type ExtendedCardRenderer } from './shared';

const BrowserTopBar = ({ url }: { url: string }) => (
  <div className="px-2 py-1 bg-slate-100 border-b border-slate-200/80 flex items-center gap-1.5">
    <div className="flex gap-1 shrink-0">
      <span className="w-1.5 h-1.5 rounded-full bg-rose-300" />
      <span className="w-1.5 h-1.5 rounded-full bg-amber-300" />
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
    </div>
    <span className="text-[8px] font-mono text-slate-500 truncate">{url}</span>
  </div>
);

export const PAGES_ECOM_SAAS_CARDS: Record<
  | 'home_page'
  | 'category_page'
  | 'product_pdp'
  | 'interactive_simulator'
  | 'pricing_table'
  | 'faq_proof_page'
  | 'case_study_page'
  | 'waitlist_page'
  | 'preorder_reserve'
  | 'lead_magnet_download'
  | 'promo_wheel_page'
  | 'popup_exit_intent'
  | 'multistep_form'
  | 'offboarding_page'
  | 'affiliate_portal'
  | 'blog_article'
  | 'ecom_view_item'
  | 'ecom_wishlist'
  | 'ecom_coupon_shipping'
  | 'ecom_cart_recovery'
  | 'ecom_order_picking'
  | 'ecom_nfe_issued'
  | 'ecom_shipped_tracking'
  | 'ecom_delivery_issue'
  | 'ecom_delivered'
  | 'ecom_return_exchange'
  | 'ecom_reorder'
  | 'saas_trial_started'
  | 'saas_trial_expiring'
  | 'saas_activation'
  | 'saas_paywall_limit'
  | 'saas_plan_upgrade'
  | 'payment_installments'
  | 'boleto_status'
  | 'payment_link_sent'
  | 'dunning_retry'
  | 'churn_request'
  | 'churn_confirmed'
  | 'customer_winback'
  | 'chargeback_dispute'
  | 'antifraud_review'
  | 'partial_payment'
  | 'commission_released'
  | 'contract_signed_kyc'
  | 'b2b_invoice',
  ExtendedCardRenderer
> = {
  // 5. Páginas, Experiência & Conversão (16)
  home_page: ({ spec }) => (
    <div className="rounded-lg border border-slate-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '—')} />
      <div className="p-2 space-y-1.5">
        <div className="flex items-center justify-between">
          <Globe className="w-3 h-3 text-slate-400" />
          <div className="flex gap-1"><span className="w-5 h-1 rounded bg-slate-200" /><span className="w-5 h-1 rounded bg-slate-200" /></div>
        </div>
        <div className="h-9 rounded bg-gradient-to-r from-slate-900 to-slate-700 p-1.5 flex items-center justify-between text-white">
          <span className="text-[8.5px] font-semibold truncate pr-1">{strVal(spec, 'goal', '—')}</span>
          <span className="px-1.5 py-0.5 rounded bg-white text-slate-900 text-[7px] font-bold shrink-0">{strVal(spec, 'cta', 'CTA')}</span>
        </div>
      </div>
    </div>
  ),

  category_page: ({ spec }) => (
    <div className="rounded-lg border border-slate-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '—')} />
      <div className="p-2 space-y-1.5">
        <div className="grid grid-cols-2 gap-1">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-5 rounded bg-slate-100 border border-slate-200/70" />
          ))}
        </div>
        <div className="text-[8px] font-mono text-slate-500 flex justify-between">
          <span>Vitrine</span>
          <span className="font-bold text-slate-700">
            {hasNum(spec, 'itemsCount') ? `${numVal(spec, 'itemsCount')} itens` : '—'}
          </span>
        </div>
      </div>
    </div>
  ),

  product_pdp: ({ spec }) => (
    <div className="rounded-lg border border-blue-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '—')} />
      <div className="p-2 grid grid-cols-5 gap-1.5 items-center">
        <div className="col-span-2 h-11 rounded bg-blue-50 border border-blue-100 flex items-center justify-center">
          <Package className="w-4 h-4 text-blue-500" />
        </div>
        <div className="col-span-3 space-y-1">
          <div className="text-[10px] font-mono font-bold text-slate-900">
            {numVal(spec, 'price', 0) > 0 ? formatCurrencyBRL(numVal(spec, 'price')) : '—'}
          </div>
          <div className="h-4 rounded bg-blue-600 text-white text-[8px] font-bold flex items-center justify-center">
            {strVal(spec, 'cta', 'CTA')}
          </div>
        </div>
      </div>
    </div>
  ),

  interactive_simulator: ({ spec }) => {
    const hasSteps = hasNum(spec, 'steps');
    const steps = hasSteps ? Math.min(5, Math.max(1, numVal(spec, 'steps'))) : 0;
    const asks = hasBool(spec, 'asksContact') ? spec?.asksContact === true : null;
    return (
      <div className="rounded-lg border border-indigo-200 overflow-hidden bg-white">
        <BrowserTopBar url={strVal(spec, 'destUrl', '—')} />
        <div className="p-2 space-y-1.5">
          <div className="flex items-center justify-between text-[8.5px] font-bold text-indigo-900">
            <span className="inline-flex items-center gap-1">
              <Calculator className="w-3 h-3 text-indigo-600" /> {hasSteps ? `${steps} etapas` : 'Etapas: —'}
            </span>
            <span>{asks === null ? '—' : asks ? 'Pede contato' : 'Livre'}</span>
          </div>
          {steps > 0 && (
            <div className="flex gap-1">
              {Array.from({ length: steps }).map((_, i) => (
                <span key={i} className="h-1.5 flex-1 rounded-full bg-indigo-100" />
              ))}
            </div>
          )}
          <div className="h-4 rounded bg-indigo-50 border border-indigo-200 text-[8px] text-indigo-800 font-mono flex items-center justify-center">
            Resultado
          </div>
        </div>
      </div>
    );
  },

  pricing_table: ({ spec }) => {
    const highlight = strVal(spec, 'highlightPlan', '');
    return (
      <div className="rounded-lg border border-emerald-200 overflow-hidden bg-white">
        <BrowserTopBar url={strVal(spec, 'destUrl', '—')} />
        <div className="p-2 space-y-1">
          <div className="grid grid-cols-3 gap-1">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={`h-10 rounded border p-1 flex flex-col justify-between text-center ${
                  i === 1 ? 'border-emerald-500 bg-emerald-50 text-emerald-900 font-bold' : 'border-slate-200 bg-slate-50 text-slate-500'
                }`}
              >
                <span className="text-[7px] truncate">{i === 1 && highlight ? highlight.slice(0, 8) : '—'}</span>
                <span className={`h-2 rounded ${i === 1 ? 'bg-emerald-600' : 'bg-slate-300'}`} />
              </div>
            ))}
          </div>
          <div className="text-[7.5px] font-mono text-center text-slate-500">
            {hasNum(spec, 'plansCount') ? `${numVal(spec, 'plansCount')} planos` : 'Planos: —'}
          </div>
        </div>
      </div>
    );
  },

  faq_proof_page: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '—')} />
      <div className="p-2 space-y-1">
        <div className="text-[8.5px] font-bold text-teal-900 flex items-center gap-1 truncate">
          <HelpCircle className="w-3 h-3 text-teal-600 shrink-0" /> {strVal(spec, 'objection', '—')}
        </div>
        {[1, 2].map((i) => (
          <div key={i} className="h-3.5 px-1.5 rounded bg-teal-50/70 border border-teal-100" />
        ))}
      </div>
    </div>
  ),

  case_study_page: ({ spec }) => (
    <div className="rounded-lg border border-indigo-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '—')} />
      <div className="p-2 bg-indigo-50/50 space-y-1">
        <div className="text-[12px] font-mono font-extrabold text-indigo-700 truncate">
          {strVal(spec, 'result', '—')}
        </div>
        <div className="text-[8px] text-slate-600 flex items-center gap-1">
          <TrendingUp className="w-2.5 h-2.5 text-emerald-600" /> Estudo de caso
        </div>
      </div>
    </div>
  ),

  waitlist_page: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '—')} />
      <div className="p-2 space-y-1.5 text-center">
        <div className="text-[9px] font-bold text-amber-900 truncate">{strVal(spec, 'launchDate', '—')}</div>
        <div className="h-4 rounded bg-amber-500 text-white text-[8px] font-bold flex items-center justify-center">
          Lista de espera
        </div>
      </div>
    </div>
  ),

  preorder_reserve: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '—')} />
      <div className="p-2 space-y-1.5">
        <div className="flex justify-between text-[8.5px] font-bold text-emerald-900">
          <span>Sinal</span>
          <span className="font-mono">{numVal(spec, 'deposit', 0) > 0 ? formatCurrencyBRL(numVal(spec, 'deposit')) : '—'}</span>
        </div>
        <div className="h-2 rounded-full bg-emerald-100 overflow-hidden" />
      </div>
    </div>
  ),

  lead_magnet_download: ({ spec }) => (
    <div className="rounded-lg border border-sky-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '—')} />
      <div className="p-2 flex items-center gap-2">
        <div className="w-8 h-10 rounded bg-sky-600 text-white flex flex-col items-center justify-center shrink-0">
          <FileSpreadsheet className="w-3.5 h-3.5" />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-[9px] font-bold text-slate-800 truncate">{strVal(spec, 'format', '—')}</div>
          <div className="text-[8px] text-sky-700 inline-flex items-center gap-0.5 font-semibold"><Download className="w-2.5 h-2.5" /> Download</div>
        </div>
      </div>
    </div>
  ),

  promo_wheel_page: ({ spec }) => (
    <div className="rounded-lg border border-rose-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '—')} />
      <div className="p-2 flex items-center gap-2">
        <div className="w-9 h-9 rounded-full border-4 border-rose-500 border-t-amber-400 border-r-emerald-400 flex items-center justify-center shrink-0 text-[8px] font-bold text-rose-700">
          %
        </div>
        <div className="min-w-0">
          <div className="text-[9.5px] font-bold text-rose-800 truncate">{strVal(spec, 'discount', '—')}</div>
          <div className="text-[8px] text-slate-500">Promoção</div>
        </div>
      </div>
    </div>
  ),

  popup_exit_intent: ({ spec }) => (
    <div className="rounded-lg border border-amber-300 bg-slate-900/85 p-2 flex items-center justify-center">
      <div className="w-full rounded-md bg-white p-1.5 text-center space-y-1 shadow">
        <div className="text-[7.5px] font-mono text-amber-600 font-bold">EXIT INTENT</div>
        <div className="text-[9px] font-bold text-slate-900 truncate">{strVal(spec, 'offer', '—')}</div>
      </div>
    </div>
  ),

  multistep_form: ({ spec }) => {
    const hasSteps = hasNum(spec, 'steps');
    return (
      <div className="rounded-lg border border-violet-200 overflow-hidden bg-white">
        <BrowserTopBar url={strVal(spec, 'destUrl', '—')} />
        <div className="p-2 space-y-1.5">
          <div className="h-1.5 rounded-full bg-violet-100 overflow-hidden" />
          <div className="text-[8.5px] font-bold text-violet-950">
            {hasSteps ? `${numVal(spec, 'steps')} etapas` : 'Etapas: —'}
          </div>
          <div className="grid grid-cols-2 gap-1 text-[7.5px] font-mono text-violet-700">
            <span className="py-0.5 rounded border border-violet-200 bg-violet-50 text-center">A</span>
            <span className="py-0.5 rounded border border-violet-200 bg-violet-50 text-center">B</span>
          </div>
        </div>
      </div>
    );
  },

  offboarding_page: ({ spec }) => (
    <div className="rounded-lg border border-rose-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '—')} />
      <div className="p-2 space-y-1 bg-rose-50/40">
        <div className="text-[8.5px] font-bold text-rose-800">Cancelamento</div>
        <div className="px-1.5 py-1 rounded bg-white border border-rose-200 text-[8.5px] font-medium text-slate-700 truncate">
          {strVal(spec, 'saveOffer', '—')}
        </div>
      </div>
    </div>
  ),

  affiliate_portal: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '—')} />
      <div className="p-2 space-y-1">
        <div className="flex items-center justify-between text-[9px] font-bold text-teal-900">
          <span className="inline-flex items-center gap-1"><Link2 className="w-3 h-3" /> Afiliado</span>
          <span className="font-mono text-emerald-700">
            {hasNum(spec, 'commissionPct') ? `${numVal(spec, 'commissionPct')}%` : '—'}
          </span>
        </div>
        <div className="h-3.5 rounded bg-teal-50 border border-teal-200 text-[7.5px] font-mono text-teal-700 flex items-center justify-center">
          Comissões
        </div>
      </div>
    </div>
  ),

  blog_article: ({ spec }) => (
    <div className="rounded-lg border border-slate-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '—')} />
      <div className="p-2 space-y-1">
        <div className="flex items-center gap-1 text-[8.5px] font-bold text-slate-800 truncate">
          <BookOpen className="w-3 h-3 text-slate-500 shrink-0" /> {strVal(spec, 'keyword', '—')}
        </div>
        <div className="h-1 w-full rounded bg-slate-200" />
        <div className="h-1 w-4/5 rounded bg-slate-200" />
        <div className="h-1 w-2/3 rounded bg-slate-100" />
      </div>
    </div>
  ),

  // 6. E-commerce, Logística & Produto Físico (11)
  ecom_view_item: ({ spec }) => (
    <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-2 flex items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="text-[9.5px] font-bold text-blue-950 truncate">{strVal(spec, 'sku', '—')}</div>
        <div className="text-[8px] text-blue-700">ViewItem</div>
      </div>
      <span className="font-mono text-[9.5px] font-bold text-slate-800 shrink-0">
        {numVal(spec, 'price', 0) > 0 ? formatCurrencyBRL(numVal(spec, 'price')) : '—'}
      </span>
    </div>
  ),

  ecom_wishlist: ({ spec }) => {
    const active = hasBool(spec, 'active') ? spec?.active === true : null;
    return (
      <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-2 flex items-center gap-2">
        <Heart className="w-4 h-4 text-rose-500 fill-rose-400 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="text-[9.5px] font-bold text-rose-950 truncate">{strVal(spec, 'sku', '—')}</div>
          <div className="text-[8px] text-rose-700">{active === null ? '—' : active ? 'Avise-me ativo' : 'Favorito'}</div>
        </div>
      </div>
    );
  },

  ecom_coupon_shipping: ({ spec }) => (
    <div className="rounded-lg border-2 border-dashed border-amber-300 bg-amber-50/50 p-2 flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 min-w-0">
        <Tag className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        <span className="font-mono text-[9.5px] font-bold text-amber-900 truncate">{strVal(spec, 'coupon', '—')}</span>
      </div>
      <span className="text-[8px] font-mono text-amber-800 shrink-0">
        {numVal(spec, 'freeMin', 0) > 0 ? `≥ ${formatCurrencyBRL(numVal(spec, 'freeMin'))}` : '—'}
      </span>
    </div>
  ),

  ecom_cart_recovery: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[9px] font-bold text-amber-950">
        <span className="inline-flex items-center gap-1">
          <ShoppingCart className="w-3 h-3 text-amber-600" />
          {hasNum(spec, 'touches') ? `${numVal(spec, 'touches')} toques` : '—'}
        </span>
        <span className="font-mono text-amber-700">
          {hasNum(spec, 'slaMinutes') ? `${numVal(spec, 'slaMinutes')}m` : '—'}
        </span>
      </div>
      <div className="text-[8.5px] text-slate-600 truncate">Incentivo: {strVal(spec, 'discount', '—')}</div>
    </div>
  ),

  ecom_order_picking: ({ spec }) => (
    <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[9px] font-bold text-indigo-950">
        <span className="inline-flex items-center gap-1"><Box className="w-3 h-3 text-indigo-600" /> {strVal(spec, 'warehouse', '—')}</span>
        <span className="font-mono text-indigo-700">
          {hasNum(spec, 'slaMinutes') ? `${numVal(spec, 'slaMinutes')}m` : '—'}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className="h-1 rounded-full bg-slate-200" />
        ))}
      </div>
    </div>
  ),

  ecom_nfe_issued: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-teal-50/40 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-teal-900">
        <span className="inline-flex items-center gap-1"><FileCheck2 className="w-3.5 h-3.5 text-teal-600" /> NF-e · {strVal(spec, 'erp', '—')}</span>
      </div>
      <div className="flex items-center gap-0.5 h-3 opacity-35">
        {[2, 1, 3, 1, 2, 2, 1, 3, 1, 2, 1, 3, 2, 1].map((w, i) => (
          <span key={i} className="h-full bg-slate-800" style={{ width: `${w}px` }} />
        ))}
      </div>
    </div>
  ),

  ecom_shipped_tracking: ({ spec }) => (
    <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[9px] font-bold text-sky-900">
        <span className="inline-flex items-center gap-1"><Truck className="w-3.5 h-3.5 text-sky-600" /> {strVal(spec, 'carrier', '—')}</span>
      </div>
      <div className="px-1.5 py-0.5 rounded bg-white border border-sky-200 font-mono text-[8.5px] text-slate-800 truncate">
        {strVal(spec, 'trackingCode', '—')}
      </div>
    </div>
  ),

  ecom_delivery_issue: ({ spec }) => (
    <div className="rounded-lg border border-red-200 bg-red-50/70 p-2 space-y-1">
      <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-red-800">
        <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
        <span className="truncate">{strVal(spec, 'issueType', '—')}</span>
      </div>
      <div className="text-[8px] text-red-700 truncate">Resp: {strVal(spec, 'owner', '—')}</div>
    </div>
  ),

  ecom_delivered: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2 space-y-1.5">
      <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-emerald-900">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Pedido entregue
      </div>
      <div className="text-[8px] text-emerald-800 truncate">Próx.: {strVal(spec, 'nextAction', '—')}</div>
    </div>
  ),

  ecom_return_exchange: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-amber-900">
        <span className="inline-flex items-center gap-1"><RotateCcw className="w-3 h-3 text-amber-600" /> Reversa</span>
        <span className="font-mono text-[8px]">
          {hasNum(spec, 'reverseCode') ? `${numVal(spec, 'reverseCode')} dias` : '—'}
        </span>
      </div>
      <div className="text-[8.5px] text-slate-700 truncate">{strVal(spec, 'reason', '—')}</div>
    </div>
  ),

  ecom_reorder: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-2 flex items-center justify-between">
      <div className="flex items-center gap-1.5">
        <RefreshCcw className="w-3.5 h-3.5 text-emerald-600" />
        <div>
          <div className="text-[9.5px] font-bold text-emerald-950">
            {hasNum(spec, 'cycleDays') ? `D+${numVal(spec, 'cycleDays')}` : '—'}
          </div>
          <div className="text-[8px] text-emerald-700">Recompra</div>
        </div>
      </div>
      <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-mono text-[8px] font-bold">
        {hasNum(spec, 'discount') ? `-${numVal(spec, 'discount')}%` : '—'}
      </span>
    </div>
  ),

  // 7. Pagamento, Financeiro & SaaS / Assinatura (18)
  saas_trial_started: ({ spec }) => {
    const reqCard = hasBool(spec, 'requiresCard') ? spec?.requiresCard === true : null;
    return (
      <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-2 space-y-1.5">
        <div className="flex items-center justify-between text-[9.5px] font-bold text-sky-900">
          <span className="inline-flex items-center gap-1">
            <Zap className="w-3 h-3 text-sky-600" />
            {hasNum(spec, 'trialDays') ? `${numVal(spec, 'trialDays')} dias` : '—'}
          </span>
          <span className="text-[7.5px] font-mono text-sky-700">
            {reqCard === null ? '—' : reqCard ? 'c/ cartão' : 'sem cartão'}
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-sky-200 overflow-hidden" />
      </div>
    );
  },

  saas_trial_expiring: ({ spec }) => (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9.5px] font-bold text-amber-900">
        <span className="inline-flex items-center gap-1">
          <Clock className="w-3.5 h-3.5 text-amber-600" />
          {hasNum(spec, 'hoursLeft') ? `Expira em ${numVal(spec, 'hoursLeft')}h` : 'Expiração: —'}
        </span>
      </div>
      <div className="text-[8px] text-amber-800 truncate">{strVal(spec, 'message', '—')}</div>
    </div>
  ),

  saas_activation: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9.5px] font-bold text-emerald-900">
        <span className="inline-flex items-center gap-1"><Sparkles className="w-3.5 h-3.5 text-emerald-600" /> Ativação</span>
        <span className="font-mono text-[8px] text-emerald-700">
          {hasNum(spec, 'targetHours') ? `≤ ${numVal(spec, 'targetHours')}h` : '—'}
        </span>
      </div>
      <div className="text-[8.5px] text-slate-700 truncate">{strVal(spec, 'milestone', '—')}</div>
    </div>
  ),

  saas_paywall_limit: ({ spec }) => (
    <div className="rounded-lg border border-violet-200 bg-violet-50/60 p-2 space-y-1">
      <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-violet-950 truncate">
        <Lock className="w-3.5 h-3.5 text-violet-600 shrink-0" /> {strVal(spec, 'limitName', '—')}
      </div>
      <div className="h-4 rounded bg-violet-600 text-white text-[8px] font-bold flex items-center justify-center">
        Upgrade → {strVal(spec, 'targetPlan', '—')}
      </div>
    </div>
  ),

  saas_plan_upgrade: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2 flex items-center justify-between">
      <div className="min-w-0">
        <div className="text-[9.5px] font-bold text-emerald-950 truncate inline-flex items-center gap-1">
          <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" /> {strVal(spec, 'targetPlan', '—')}
        </div>
        <div className="text-[8px] text-emerald-700">Upgrade MRR</div>
      </div>
      <span className="font-mono text-[10px] font-bold text-emerald-800 shrink-0">
        {numVal(spec, 'deltaMrr', 0) > 0 ? `+${formatCurrencyBRL(numVal(spec, 'deltaMrr'))}` : '—'}
      </span>
    </div>
  ),

  payment_installments: ({ spec }) => {
    const free = hasBool(spec, 'interestFree') ? spec?.interestFree === true : null;
    return (
      <div className="rounded-lg border border-teal-200 bg-white p-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-teal-950">
          <CreditCard className="w-3.5 h-3.5 text-teal-600" />
          {hasNum(spec, 'maxInstallments') ? `Até ${numVal(spec, 'maxInstallments')}x` : '—'}
        </div>
        <span className="px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200 text-[8px] font-mono text-teal-800">
          {free === null ? '—' : free ? 'Sem juros' : 'Com juros'}
        </span>
      </div>
    );
  },

  boleto_status: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-amber-950">
        <span className="inline-flex items-center gap-1">
          <Barcode className="w-3.5 h-3.5 text-amber-700" />
          {hasNum(spec, 'dueDays') ? `D+${numVal(spec, 'dueDays')}` : '—'}
        </span>
        <span className="text-[7.5px] font-mono text-amber-800">{strVal(spec, 'reminder', '—')}</span>
      </div>
      <div className="flex items-center gap-0.5 h-3 opacity-35">
        {[1, 2, 1, 1, 3, 1, 2, 1, 2, 1, 3, 1, 1, 2].map((w, i) => (
          <span key={i} className="h-full bg-slate-800/80" style={{ width: `${w}px` }} />
        ))}
      </div>
    </div>
  ),

  payment_link_sent: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-white p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-900">
        <Link2 className="w-3.5 h-3.5 text-emerald-600" /> {strVal(spec, 'platform', '—')}
      </span>
      <span className="font-mono text-[8px] text-amber-700">
        {hasNum(spec, 'slaMinutes') ? `SLA ${numVal(spec, 'slaMinutes')}m` : 'SLA —'}
      </span>
    </div>
  ),

  dunning_retry: ({ spec }) => {
    const hasRetries = hasNum(spec, 'retries');
    const retries = hasRetries ? Math.min(6, Math.max(1, numVal(spec, 'retries'))) : 0;
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-2 space-y-1.5">
        <div className="text-[9px] font-bold text-amber-950 flex justify-between">
          <span>Retentativa</span>
          <span className="font-mono">
            {hasRetries ? `${retries}x` : '—'} / {hasNum(spec, 'intervalDays') ? `${numVal(spec, 'intervalDays')}d` : '—'}
          </span>
        </div>
        {retries > 0 && (
          <div className="flex gap-1">
            {Array.from({ length: retries }).map((_, i) => (
              <span key={i} className="h-2 flex-1 rounded bg-amber-200" />
            ))}
          </div>
        )}
      </div>
    );
  },

  churn_request: ({ spec }) => (
    <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2 space-y-1">
      <div className="flex items-center gap-1 text-[9px] font-bold text-rose-800">
        <ShieldAlert className="w-3.5 h-3.5 text-rose-600" /> Ação: {strVal(spec, 'saveAction', '—')}
      </div>
      <div className="text-[8px] text-rose-700 truncate">Resp: {strVal(spec, 'owner', '—')}</div>
    </div>
  ),

  churn_confirmed: ({ spec }) => (
    <div className="rounded-lg border border-red-300 bg-red-50 p-2 space-y-1">
      <div className="text-[9.5px] font-bold text-red-900 truncate">✕ {strVal(spec, 'reason', '—')}</div>
      <div className="text-[8px] font-mono text-red-700">
        {hasNum(spec, 'winbackDays') ? `Win-back em D+${numVal(spec, 'winbackDays')}` : 'Win-back: —'}
      </div>
    </div>
  ),

  customer_winback: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2 space-y-1">
      <div className="text-[9.5px] font-bold text-emerald-900 truncate">↺ {strVal(spec, 'incentive', '—')}</div>
      <div className="text-[8px] font-mono text-emerald-700">
        {hasNum(spec, 'inactiveDays') ? `Inativo há ${numVal(spec, 'inactiveDays')}d` : 'Inatividade: —'}
      </div>
    </div>
  ),

  chargeback_dispute: ({ spec }) => (
    <div className="rounded-lg border border-red-300 bg-red-50 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-red-900">
        <span className="inline-flex items-center gap-1"><ShieldAlert className="w-3.5 h-3.5 text-red-600" /> Disputa</span>
        <span className="px-1 rounded bg-red-600 text-white font-mono text-[7.5px]">
          {hasNum(spec, 'deadlineDays') ? `${numVal(spec, 'deadlineDays')}d` : '—'}
        </span>
      </div>
      <div className="text-[8px] text-red-700 truncate">Resp: {strVal(spec, 'owner', '—')}</div>
    </div>
  ),

  antifraud_review: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9px] font-bold text-amber-900 truncate">
        <ShieldCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" /> {strVal(spec, 'provider', '—')}
      </span>
      <span className="font-mono text-[8px] text-amber-800 shrink-0">
        {hasNum(spec, 'slaMinutes') ? `${numVal(spec, 'slaMinutes')}m` : '—'}
      </span>
    </div>
  ),

  partial_payment: ({ spec }) => {
    const hasEntry = hasNum(spec, 'entryPct');
    const entry = hasEntry ? Math.min(100, Math.max(0, numVal(spec, 'entryPct'))) : 0;
    return (
      <div className="rounded-lg border border-teal-200 bg-teal-50/40 p-2 space-y-1">
        <div className="flex justify-between text-[8.5px] font-mono font-bold text-teal-900">
          <span>{hasEntry ? `Entrada ${entry}%` : 'Entrada —'}</span>
          <span>{hasNum(spec, 'balanceParts') ? `+${numVal(spec, 'balanceParts')}x` : '—'}</span>
        </div>
        <div className="h-2 rounded-full bg-teal-100 overflow-hidden flex">
          {entry > 0 && <div className="h-full bg-teal-600" style={{ width: `${entry}%` }} />}
        </div>
      </div>
    );
  },

  commission_released: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-900">
        <Wallet className="w-3.5 h-3.5 text-emerald-600" />
        {hasNum(spec, 'percent') ? `${numVal(spec, 'percent')}%` : '—'}
      </span>
      <span className="font-mono text-[8px] text-emerald-700">
        {hasNum(spec, 'releaseDays') ? `D+${numVal(spec, 'releaseDays')}` : '—'}
      </span>
    </div>
  ),

  contract_signed_kyc: ({ spec }) => {
    const active = hasBool(spec, 'active') ? spec?.active === true : null;
    return (
      <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2 flex items-center justify-between">
        <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-900">
          <FileText className="w-3.5 h-3.5 text-emerald-600" /> {strVal(spec, 'platform', '—')}
        </span>
        <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[7.5px] font-bold">
          {active === null ? '—' : active ? 'KYC ✓' : 'PEND.'}
        </span>
      </div>
    );
  },

  b2b_invoice: ({ spec }) => {
    const active = hasBool(spec, 'active') ? spec?.active === true : null;
    return (
      <div className="rounded-lg border border-indigo-200 bg-white p-2 flex items-center justify-between">
        <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-indigo-900">
          <Receipt className="w-3.5 h-3.5 text-indigo-600" /> {strVal(spec, 'netDays', '—')}
        </span>
        <span className="text-[8px] font-mono text-indigo-700 flex items-center gap-1">
          <Users className="w-2.5 h-2.5" /> {active === null ? '—' : active ? 'NF emitida' : 'B2B'}
        </span>
      </div>
    );
  },
};
