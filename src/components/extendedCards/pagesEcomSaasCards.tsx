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
import { boolVal, numVal, strVal, type ExtendedCardRenderer } from './shared';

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
      <BrowserTopBar url={strVal(spec, 'destUrl', '/')} />
      <div className="p-2 space-y-1.5">
        <div className="flex items-center justify-between">
          <Globe className="w-3 h-3 text-slate-400" />
          <div className="flex gap-1"><span className="w-5 h-1 rounded bg-slate-200" /><span className="w-5 h-1 rounded bg-slate-200" /></div>
        </div>
        <div className="h-9 rounded bg-gradient-to-r from-slate-900 to-slate-700 p-1.5 flex items-center justify-between text-white">
          <span className="text-[8.5px] font-semibold truncate pr-1">{strVal(spec, 'goal', 'Hero Institucional')}</span>
          <span className="px-1.5 py-0.5 rounded bg-white text-slate-900 text-[7px] font-bold shrink-0">{strVal(spec, 'cta', 'Ver')}</span>
        </div>
      </div>
    </div>
  ),

  category_page: ({ spec }) => (
    <div className="rounded-lg border border-slate-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '/categorias')} />
      <div className="p-2 space-y-1.5">
        <div className="grid grid-cols-2 gap-1">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-5 rounded bg-slate-100 border border-slate-200/70" />
          ))}
        </div>
        <div className="text-[8px] font-mono text-slate-500 flex justify-between">
          <span>Vitrine / Filtros</span>
          <span className="font-bold text-slate-700">{numVal(spec, 'itemsCount', 12)} itens</span>
        </div>
      </div>
    </div>
  ),

  product_pdp: ({ spec }) => (
    <div className="rounded-lg border border-blue-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '/produto')} />
      <div className="p-2 grid grid-cols-5 gap-1.5 items-center">
        <div className="col-span-2 h-11 rounded bg-blue-50 border border-blue-100 flex items-center justify-center">
          <Package className="w-4 h-4 text-blue-500" />
        </div>
        <div className="col-span-3 space-y-1">
          <div className="text-[10px] font-mono font-bold text-slate-900">
            {numVal(spec, 'price', 0) > 0 ? formatCurrencyBRL(numVal(spec, 'price')) : 'R$ —'}
          </div>
          <div className="h-4 rounded bg-blue-600 text-white text-[8px] font-bold flex items-center justify-center">
            {strVal(spec, 'cta', 'Comprar')}
          </div>
        </div>
      </div>
    </div>
  ),

  interactive_simulator: ({ spec }) => {
    const steps = Math.min(5, Math.max(2, numVal(spec, 'steps', 3)));
    return (
      <div className="rounded-lg border border-indigo-200 overflow-hidden bg-white">
        <BrowserTopBar url={strVal(spec, 'destUrl', '/simulador')} />
        <div className="p-2 space-y-1.5">
          <div className="flex items-center justify-between text-[8.5px] font-bold text-indigo-900">
            <span className="inline-flex items-center gap-1"><Calculator className="w-3 h-3 text-indigo-600" /> {steps} etapas</span>
            <span>{boolVal(spec, 'asksContact', true) ? 'Pede contato' : 'Livre'}</span>
          </div>
          <div className="flex gap-1">
            {Array.from({ length: steps }).map((_, i) => (
              <span key={i} className={`h-1.5 flex-1 rounded-full ${i === 0 ? 'bg-indigo-600' : 'bg-indigo-100'}`} />
            ))}
          </div>
          <div className="h-4 rounded bg-indigo-50 border border-indigo-200 text-[8px] text-indigo-800 font-mono flex items-center justify-center">
            Resultado personalizado
          </div>
        </div>
      </div>
    );
  },

  pricing_table: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '/planos')} />
      <div className="p-2 space-y-1">
        <div className="grid grid-cols-3 gap-1">
          {['Bás.', strVal(spec, 'highlightPlan', 'Pro').slice(0, 6), 'Vip'].map((name, i) => (
            <div
              key={i}
              className={`h-10 rounded border p-1 flex flex-col justify-between text-center ${
                i === 1 ? 'border-emerald-500 bg-emerald-50 text-emerald-900 font-bold' : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
            >
              <span className="text-[7px] truncate">{name}</span>
              <span className={`h-2 rounded ${i === 1 ? 'bg-emerald-600' : 'bg-slate-300'}`} />
            </div>
          ))}
        </div>
        <div className="text-[7.5px] font-mono text-center text-slate-500">{numVal(spec, 'plansCount', 3)} planos comparados</div>
      </div>
    </div>
  ),

  faq_proof_page: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '/faq')} />
      <div className="p-2 space-y-1">
        <div className="text-[8.5px] font-bold text-teal-900 flex items-center gap-1 truncate">
          <HelpCircle className="w-3 h-3 text-teal-600 shrink-0" /> {strVal(spec, 'objection', 'Quebra de objeções')}
        </div>
        {[1, 2].map((i) => (
          <div key={i} className="px-1.5 py-0.5 rounded bg-teal-50/70 border border-teal-100 text-[7.5px] text-slate-600 flex justify-between">
            <span>Pergunta frequente #{i}</span><span>+</span>
          </div>
        ))}
      </div>
    </div>
  ),

  case_study_page: ({ spec }) => (
    <div className="rounded-lg border border-indigo-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '/case')} />
      <div className="p-2 bg-indigo-50/50 space-y-1">
        <div className="text-[12px] font-mono font-extrabold text-indigo-700 truncate">
          {strVal(spec, 'result', '+184% em 90d')}
        </div>
        <div className="text-[8px] text-slate-600 flex items-center gap-1">
          <TrendingUp className="w-2.5 h-2.5 text-emerald-600" /> Prova real / Estudo de caso
        </div>
      </div>
    </div>
  ),

  waitlist_page: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '/lista-espera')} />
      <div className="p-2 space-y-1.5 text-center">
        <div className="text-[9px] font-bold text-amber-900 truncate">⏳ {strVal(spec, 'launchDate', 'Próxima turma')}</div>
        <div className="h-4 rounded bg-amber-500 text-white text-[8px] font-bold flex items-center justify-center">
          Entrar na lista VIP
        </div>
      </div>
    </div>
  ),

  preorder_reserve: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '/pre-venda')} />
      <div className="p-2 space-y-1.5">
        <div className="flex justify-between text-[8.5px] font-bold text-emerald-900">
          <span>Sinal reserva</span>
          <span className="font-mono">{numVal(spec, 'deposit', 0) > 0 ? formatCurrencyBRL(numVal(spec, 'deposit')) : 'Definir'}</span>
        </div>
        <div className="h-2 rounded-full bg-emerald-100 overflow-hidden">
          <div className="h-full w-3/4 bg-emerald-600 rounded-full" />
        </div>
      </div>
    </div>
  ),

  lead_magnet_download: ({ spec }) => (
    <div className="rounded-lg border border-sky-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '/material')} />
      <div className="p-2 flex items-center gap-2">
        <div className="w-8 h-10 rounded bg-sky-600 text-white flex flex-col items-center justify-center shrink-0">
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span className="text-[6.5px] font-mono">PDF</span>
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-[9px] font-bold text-slate-800 truncate">{strVal(spec, 'format', 'PDF / E-book')}</div>
          <div className="text-[8px] text-sky-700 inline-flex items-center gap-0.5 font-semibold"><Download className="w-2.5 h-2.5" /> Download grátis</div>
        </div>
      </div>
    </div>
  ),

  promo_wheel_page: ({ spec }) => (
    <div className="rounded-lg border border-rose-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '/cupom')} />
      <div className="p-2 flex items-center gap-2">
        <div className="w-9 h-9 rounded-full border-4 border-rose-500 border-t-amber-400 border-r-emerald-400 flex items-center justify-center shrink-0 text-[8px] font-bold text-rose-700">
          %
        </div>
        <div className="min-w-0">
          <div className="text-[9.5px] font-bold text-rose-800 truncate">{strVal(spec, 'discount', 'Até 20% OFF')}</div>
          <div className="text-[8px] text-slate-500">Roleta / Relâmpago</div>
        </div>
      </div>
    </div>
  ),

  popup_exit_intent: ({ spec }) => (
    <div className="rounded-lg border border-amber-300 bg-slate-900/85 p-2 flex items-center justify-center">
      <div className="w-full rounded-md bg-white p-1.5 text-center space-y-1 shadow">
        <div className="text-[7.5px] font-mono text-amber-600 font-bold">✕ EXIT INTENT</div>
        <div className="text-[9px] font-bold text-slate-900 truncate">{strVal(spec, 'offer', 'Espere! 10% OFF')}</div>
      </div>
    </div>
  ),

  multistep_form: ({ spec }) => {
    const steps = Math.max(2, numVal(spec, 'steps', 6));
    return (
      <div className="rounded-lg border border-violet-200 overflow-hidden bg-white">
        <BrowserTopBar url={strVal(spec, 'destUrl', '/form')} />
        <div className="p-2 space-y-1.5">
          <div className="h-1.5 rounded-full bg-violet-100 overflow-hidden">
            <div className="h-full w-1/2 bg-violet-600 rounded-full" />
          </div>
          <div className="text-[8.5px] font-bold text-violet-950">1 / {steps} · Qualificação</div>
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
      <BrowserTopBar url={strVal(spec, 'destUrl', '/cancelar')} />
      <div className="p-2 space-y-1 bg-rose-50/40">
        <div className="text-[8.5px] font-bold text-rose-800">Antes de sair...</div>
        <div className="px-1.5 py-1 rounded bg-white border border-rose-200 text-[8.5px] font-medium text-slate-700 truncate">
          {strVal(spec, 'saveOffer', 'Pausar 30d ou 40% OFF')}
        </div>
      </div>
    </div>
  ),

  affiliate_portal: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '/afiliados')} />
      <div className="p-2 space-y-1">
        <div className="flex items-center justify-between text-[9px] font-bold text-teal-900">
          <span className="inline-flex items-center gap-1"><Link2 className="w-3 h-3" /> Link único</span>
          <span className="font-mono text-emerald-700">{numVal(spec, 'commissionPct', 30)}%</span>
        </div>
        <div className="h-3.5 rounded bg-teal-50 border border-teal-200 text-[7.5px] font-mono text-teal-700 flex items-center justify-center">
          Painel de comissões
        </div>
      </div>
    </div>
  ),

  blog_article: ({ spec }) => (
    <div className="rounded-lg border border-slate-200 overflow-hidden bg-white">
      <BrowserTopBar url={strVal(spec, 'destUrl', '/blog/artigo')} />
      <div className="p-2 space-y-1">
        <div className="flex items-center gap-1 text-[8.5px] font-bold text-slate-800 truncate">
          <BookOpen className="w-3 h-3 text-slate-500 shrink-0" /> {strVal(spec, 'keyword', 'Artigo SEO')}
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
        <div className="text-[9.5px] font-bold text-blue-950 truncate">{strVal(spec, 'sku', 'SKU-001')}</div>
        <div className="text-[8px] text-blue-700">Visualizou produto</div>
      </div>
      <span className="font-mono text-[9.5px] font-bold text-slate-800 shrink-0">
        {numVal(spec, 'price', 0) > 0 ? formatCurrencyBRL(numVal(spec, 'price')) : 'ViewItem'}
      </span>
    </div>
  ),

  ecom_wishlist: ({ spec }) => (
    <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-2 flex items-center gap-2">
      <Heart className="w-4 h-4 text-rose-500 fill-rose-400 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="text-[9.5px] font-bold text-rose-950 truncate">{strVal(spec, 'sku', 'Produto salvo')}</div>
        <div className="text-[8px] text-rose-700">{boolVal(spec, 'active', true) ? 'Avise-me ativo' : 'Favorito'}</div>
      </div>
    </div>
  ),

  ecom_coupon_shipping: ({ spec }) => (
    <div className="rounded-lg border-2 border-dashed border-amber-300 bg-amber-50/50 p-2 flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 min-w-0">
        <Tag className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        <span className="font-mono text-[9.5px] font-bold text-amber-900 truncate">{strVal(spec, 'coupon', 'FRETEGRATIS')}</span>
      </div>
      <span className="text-[8px] font-mono text-amber-800 shrink-0">≥ {formatCurrencyBRL(numVal(spec, 'freeMin', 199))}</span>
    </div>
  ),

  ecom_cart_recovery: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[9px] font-bold text-amber-950">
        <span className="inline-flex items-center gap-1"><ShoppingCart className="w-3 h-3 text-amber-600" /> {numVal(spec, 'touches', 3)} toques</span>
        <span className="font-mono text-amber-700">{numVal(spec, 'slaMinutes', 30)}m</span>
      </div>
      <div className="text-[8.5px] text-slate-600 truncate">Incentivo: {strVal(spec, 'discount', '5% OFF no Pix')}</div>
    </div>
  ),

  ecom_order_picking: ({ spec }) => (
    <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[9px] font-bold text-indigo-950">
        <span className="inline-flex items-center gap-1"><Box className="w-3 h-3 text-indigo-600" /> {strVal(spec, 'warehouse', 'CD Principal')}</span>
        <span className="font-mono text-indigo-700">{numVal(spec, 'slaMinutes', 120)}m</span>
      </div>
      <div className="grid grid-cols-4 gap-1">
        <span className="h-1 rounded-full bg-indigo-600" />
        <span className="h-1 rounded-full bg-slate-200" />
        <span className="h-1 rounded-full bg-slate-200" />
        <span className="h-1 rounded-full bg-slate-200" />
      </div>
    </div>
  ),

  ecom_nfe_issued: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-teal-50/40 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-teal-900">
        <span className="inline-flex items-center gap-1"><FileCheck2 className="w-3.5 h-3.5 text-teal-600" /> NF-e · {strVal(spec, 'erp', 'Bling')}</span>
        <span className="text-[7.5px] font-mono text-emerald-700">{boolVal(spec, 'active', true) ? 'XML+PDF' : 'Emitida'}</span>
      </div>
      <div className="flex items-center gap-0.5 h-3 opacity-70">
        {[2, 1, 3, 1, 2, 2, 1, 3, 1, 2, 1, 3, 2, 1].map((w, i) => (
          <span key={i} className="h-full bg-slate-800" style={{ width: `${w}px` }} />
        ))}
      </div>
    </div>
  ),

  ecom_shipped_tracking: ({ spec }) => (
    <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[9px] font-bold text-sky-900">
        <span className="inline-flex items-center gap-1"><Truck className="w-3.5 h-3.5 text-sky-600" /> {strVal(spec, 'carrier', 'Correios')}</span>
        <span className="font-mono text-[8px] text-sky-700">Em trânsito</span>
      </div>
      <div className="px-1.5 py-0.5 rounded bg-white border border-sky-200 font-mono text-[8.5px] text-slate-800 truncate">
        {strVal(spec, 'trackingCode', 'BR123456789')}
      </div>
      <div className="grid grid-cols-4 gap-1">
        <span className="h-1 rounded-full bg-sky-600" />
        <span className="h-1 rounded-full bg-sky-600" />
        <span className="h-1 rounded-full bg-sky-600" />
        <span className="h-1 rounded-full bg-slate-200" />
      </div>
    </div>
  ),

  ecom_delivery_issue: ({ spec }) => (
    <div className="rounded-lg border border-red-200 bg-red-50/70 p-2 space-y-1">
      <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-red-800">
        <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
        <span className="truncate">{strVal(spec, 'issueType', 'Atraso transportadora')}</span>
      </div>
      <div className="text-[8px] text-red-700 truncate">Resp: {strVal(spec, 'owner', 'Time Logística')}</div>
    </div>
  ),

  ecom_delivered: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2 space-y-1.5">
      <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-emerald-900">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Pedido entregue
      </div>
      <div className="text-[8px] text-emerald-800 truncate">Próx.: {strVal(spec, 'nextAction', 'Pedir avaliação')}</div>
    </div>
  ),

  ecom_return_exchange: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-amber-900">
        <span className="inline-flex items-center gap-1"><RotateCcw className="w-3 h-3 text-amber-600" /> Reversa</span>
        <span className="font-mono text-[8px]">{numVal(spec, 'reverseCode', 7)} dias</span>
      </div>
      <div className="text-[8.5px] text-slate-700 truncate">{strVal(spec, 'reason', 'Troca / devolução')}</div>
    </div>
  ),

  ecom_reorder: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-2 flex items-center justify-between">
      <div className="flex items-center gap-1.5">
        <RefreshCcw className="w-3.5 h-3.5 text-emerald-600" />
        <div>
          <div className="text-[9.5px] font-bold text-emerald-950">D+{numVal(spec, 'cycleDays', 30)}</div>
          <div className="text-[8px] text-emerald-700">Reposição auto</div>
        </div>
      </div>
      <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white font-mono text-[8px] font-bold">-{numVal(spec, 'discount', 10)}%</span>
    </div>
  ),

  // 7. Pagamento, Financeiro & SaaS / Assinatura (18)
  saas_trial_started: ({ spec }) => (
    <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-2 space-y-1.5">
      <div className="flex items-center justify-between text-[9.5px] font-bold text-sky-900">
        <span className="inline-flex items-center gap-1"><Zap className="w-3 h-3 text-sky-600" /> {numVal(spec, 'trialDays', 7)} dias grátis</span>
        <span className="text-[7.5px] font-mono text-sky-700">{boolVal(spec, 'requiresCard', false) ? 'c/ cartão' : 'sem cartão'}</span>
      </div>
      <div className="h-1.5 rounded-full bg-sky-200 overflow-hidden"><div className="h-full w-1/4 bg-sky-600 rounded-full" /></div>
    </div>
  ),

  saas_trial_expiring: ({ spec }) => (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9.5px] font-bold text-amber-900">
        <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-amber-600" /> Expira em {numVal(spec, 'hoursLeft', 48)}h</span>
        <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
      </div>
      <div className="text-[8px] text-amber-800 truncate">{strVal(spec, 'message', 'Oferta de conversão')}</div>
    </div>
  ),

  saas_activation: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9.5px] font-bold text-emerald-900">
        <span className="inline-flex items-center gap-1"><Sparkles className="w-3.5 h-3.5 text-emerald-600" /> Aha! Moment</span>
        <span className="font-mono text-[8px] text-emerald-700">≤ {numVal(spec, 'targetHours', 24)}h</span>
      </div>
      <div className="text-[8.5px] text-slate-700 truncate">{strVal(spec, 'milestone', 'Primeiro valor entregue')}</div>
    </div>
  ),

  saas_paywall_limit: ({ spec }) => (
    <div className="rounded-lg border border-violet-200 bg-violet-50/60 p-2 space-y-1">
      <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-violet-950 truncate">
        <Lock className="w-3.5 h-3.5 text-violet-600 shrink-0" /> {strVal(spec, 'limitName', 'Limite atingido')}
      </div>
      <div className="h-4 rounded bg-violet-600 text-white text-[8px] font-bold flex items-center justify-center">
        Upgrade → {strVal(spec, 'targetPlan', 'Pro')}
      </div>
    </div>
  ),

  saas_plan_upgrade: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2 flex items-center justify-between">
      <div className="min-w-0">
        <div className="text-[9.5px] font-bold text-emerald-950 truncate inline-flex items-center gap-1">
          <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600" /> {strVal(spec, 'targetPlan', 'Plano Pro')}
        </div>
        <div className="text-[8px] text-emerald-700">Expansion MRR</div>
      </div>
      <span className="font-mono text-[10px] font-bold text-emerald-800 shrink-0">
        +{formatCurrencyBRL(numVal(spec, 'deltaMrr', 0))}
      </span>
    </div>
  ),

  payment_installments: ({ spec }) => (
    <div className="rounded-lg border border-teal-200 bg-white p-2 flex items-center justify-between">
      <div className="flex items-center gap-1.5 text-[9.5px] font-bold text-teal-950">
        <CreditCard className="w-3.5 h-3.5 text-teal-600" /> Até {numVal(spec, 'maxInstallments', 12)}x
      </div>
      <span className="px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200 text-[8px] font-mono text-teal-800">
        {boolVal(spec, 'interestFree', false) ? 'Sem juros' : 'Com juros'}
      </span>
    </div>
  ),

  boleto_status: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-amber-950">
        <span className="inline-flex items-center gap-1"><Barcode className="w-3.5 h-3.5 text-amber-700" /> D+{numVal(spec, 'dueDays', 3)}</span>
        <span className="text-[7.5px] font-mono text-amber-800">{strVal(spec, 'reminder', 'D-1 e No dia')}</span>
      </div>
      <div className="flex items-center gap-0.5 h-3">
        {[1, 2, 1, 1, 3, 1, 2, 1, 2, 1, 3, 1, 1, 2].map((w, i) => (
          <span key={i} className="h-full bg-slate-800/80" style={{ width: `${w}px` }} />
        ))}
      </div>
    </div>
  ),

  payment_link_sent: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-white p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-900">
        <Link2 className="w-3.5 h-3.5 text-emerald-600" /> {strVal(spec, 'platform', 'Stripe')}
      </span>
      <span className="font-mono text-[8px] text-amber-700">SLA {numVal(spec, 'slaMinutes', 60)}m</span>
    </div>
  ),

  dunning_retry: ({ spec }) => {
    const retries = Math.min(6, Math.max(1, numVal(spec, 'retries', 4)));
    return (
      <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-2 space-y-1.5">
        <div className="text-[9px] font-bold text-amber-950 flex justify-between">
          <span>Retentativa auto</span>
          <span className="font-mono">{retries}x / {numVal(spec, 'intervalDays', 2)}d</span>
        </div>
        <div className="flex gap-1">
          {Array.from({ length: retries }).map((_, i) => (
            <span key={i} className={`h-2 flex-1 rounded ${i === 0 ? 'bg-amber-500' : 'bg-amber-200'}`} />
          ))}
        </div>
      </div>
    );
  },

  churn_request: ({ spec }) => (
    <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2 space-y-1">
      <div className="flex items-center gap-1 text-[9px] font-bold text-rose-800">
        <ShieldAlert className="w-3.5 h-3.5 text-rose-600" /> Oferta: {strVal(spec, 'saveAction', 'Call CS')}
      </div>
      <div className="text-[8px] text-rose-700 truncate">Resp: {strVal(spec, 'owner', 'Time Retenção')}</div>
    </div>
  ),

  churn_confirmed: ({ spec }) => (
    <div className="rounded-lg border border-red-300 bg-red-50 p-2 space-y-1">
      <div className="text-[9.5px] font-bold text-red-900 truncate">✕ {strVal(spec, 'reason', 'Motivo não informado')}</div>
      <div className="text-[8px] font-mono text-red-700">Win-back em D+{numVal(spec, 'winbackDays', 60)}</div>
    </div>
  ),

  customer_winback: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2 space-y-1">
      <div className="text-[9.5px] font-bold text-emerald-900 truncate">↺ {strVal(spec, 'incentive', '50% OFF 1º mês')}</div>
      <div className="text-[8px] font-mono text-emerald-700">Inativo há {numVal(spec, 'inactiveDays', 90)}d</div>
    </div>
  ),

  chargeback_dispute: ({ spec }) => (
    <div className="rounded-lg border border-red-300 bg-red-50 p-2 space-y-1">
      <div className="flex items-center justify-between text-[9px] font-bold text-red-900">
        <span className="inline-flex items-center gap-1"><ShieldAlert className="w-3.5 h-3.5 text-red-600" /> Disputa aberta</span>
        <span className="px-1 rounded bg-red-600 text-white font-mono text-[7.5px]">{numVal(spec, 'deadlineDays', 7)}d</span>
      </div>
      <div className="text-[8px] text-red-700 truncate">Resp: {strVal(spec, 'owner', 'Financeiro')}</div>
    </div>
  ),

  antifraud_review: ({ spec }) => (
    <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9px] font-bold text-amber-900 truncate">
        <ShieldCheck className="w-3.5 h-3.5 text-amber-600 shrink-0" /> {strVal(spec, 'provider', 'Gateway nativo')}
      </span>
      <span className="font-mono text-[8px] text-amber-800 shrink-0">{numVal(spec, 'slaMinutes', 180)}m</span>
    </div>
  ),

  partial_payment: ({ spec }) => {
    const entry = Math.min(90, Math.max(5, numVal(spec, 'entryPct', 30)));
    return (
      <div className="rounded-lg border border-teal-200 bg-teal-50/40 p-2 space-y-1">
        <div className="flex justify-between text-[8.5px] font-mono font-bold text-teal-900">
          <span>Entrada {entry}%</span>
          <span>+{numVal(spec, 'balanceParts', 3)}x</span>
        </div>
        <div className="h-2 rounded-full bg-teal-100 overflow-hidden flex">
          <div className="h-full bg-teal-600" style={{ width: `${entry}%` }} />
        </div>
      </div>
    );
  },

  commission_released: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-900">
        <Wallet className="w-3.5 h-3.5 text-emerald-600" /> {numVal(spec, 'percent', 10)}%
      </span>
      <span className="font-mono text-[8px] text-emerald-700">Libera D+{numVal(spec, 'releaseDays', 30)}</span>
    </div>
  ),

  contract_signed_kyc: ({ spec }) => (
    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-emerald-900">
        <FileText className="w-3.5 h-3.5 text-emerald-600" /> {strVal(spec, 'platform', 'Clicksign')}
      </span>
      <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[7.5px] font-bold">
        {boolVal(spec, 'active', true) ? 'KYC ✓' : 'PEND.'}
      </span>
    </div>
  ),

  b2b_invoice: ({ spec }) => (
    <div className="rounded-lg border border-indigo-200 bg-white p-2 flex items-center justify-between">
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold text-indigo-900">
        <Receipt className="w-3.5 h-3.5 text-indigo-600" /> {strVal(spec, 'netDays', 'Net 15')}
      </span>
      <span className="text-[8px] font-mono text-indigo-700 flex items-center gap-1">
        <Users className="w-2.5 h-2.5" /> {boolVal(spec, 'active', true) ? 'NF emitida' : 'B2B'}
      </span>
    </div>
  ),
};
