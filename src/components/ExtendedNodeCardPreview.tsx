import type { ReactNode } from 'react';
import { getExtendedNodeSpec } from '../shared/extendedNodeSpecs';
import type { ExtendedNodeTypeId } from '../shared/extendedNodeTypes';
import { formatCurrencyBRL, formatNumberBR } from '../shared/funnelMath';
import type { FunnelNode } from '../shared/types';
import { getNodeVisualMeta } from './NodeIcon';
import { CHANNELS_AND_TRACKING_CARDS } from './extendedCards/channelsAndTrackingCards';
import { EMAIL_SALES_CS_AI_LAUNCH_CARDS } from './extendedCards/emailSalesCsAiLaunchCards';
import { META_AND_SOCIAL_CARDS } from './extendedCards/metaAndSocialCards';
import { META_INFRA_CARDS } from './extendedCards/metaInfraCards';
import { PAGES_ECOM_SAAS_CARDS } from './extendedCards/pagesEcomSaasCards';
import { ACCENT_BAR, ACCENT_PILL, type ExtendedCardRenderer } from './extendedCards/shared';

/**
 * Exhaustive map enforcing a dedicated bespoke miniature UI preview for
 * every single one of the 158 extended node types (zero generic fallbacks).
 */
export const EXTENDED_NODE_CARD_RENDERERS: Record<ExtendedNodeTypeId, ExtendedCardRenderer> = {
  ...META_AND_SOCIAL_CARDS,
  ...META_INFRA_CARDS,
  ...CHANNELS_AND_TRACKING_CARDS,
  ...PAGES_ECOM_SAAS_CARDS,
  ...EMAIL_SALES_CS_AI_LAUNCH_CARDS,
};

interface ExtendedNodeCardPreviewProps {
  node: FunnelNode;
  titleNode: ReactNode;
  offerAndSlaBar: ReactNode;
}

export function ExtendedNodeCardPreview({
  node,
  titleNode,
  offerAndSlaBar,
}: ExtendedNodeCardPreviewProps) {
  const specDef = getExtendedNodeSpec(node.type);
  if (!specDef) return null;

  const meta = getNodeVisualMeta(node.type, node.category);
  const pillClass = ACCENT_PILL[specDef.accentTone];
  const barClass = ACCENT_BAR[specDef.accentTone];
  const renderer = EXTENDED_NODE_CARD_RENDERERS[node.type as ExtendedNodeTypeId];

  return (
    <div className="flex flex-col">
      <div className="p-3 space-y-2">
        <div className="flex items-start gap-2">
          <div
            className={`w-7 h-7 rounded-lg ${meta.badgeBg} ${meta.badgeText} flex items-center justify-center shrink-0`}
          >
            {meta.icon}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1 mb-0.5">
              <span
                className={`inline-block px-1.5 py-0.5 rounded border text-[8.5px] font-mono font-bold tracking-wide leading-none ${pillClass}`}
              >
                {specDef.badgeTag}
              </span>
            </div>
            {titleNode}
            <div className="text-[10.5px] text-slate-500 truncate">
              {node.subtitle || 'Etapa personalizada'}
            </div>
          </div>
        </div>

        {renderer({
          node,
          specDef,
          spec: node.nodeSpec,
          pillClass,
          barClass,
        })}
        {offerAndSlaBar}
      </div>

      <div className="px-3.5 py-2 border-t border-slate-100 bg-[#FAFBFD] rounded-b-xl flex items-center justify-between text-[11px] font-mono tabular-nums">
        <div>
          <span className="text-slate-400 block text-[9.5px] font-sans">Qtd</span>
          <span className="font-semibold text-slate-900">
            {formatNumberBR(node.metrics.visitors)}
          </span>
        </div>
        <div className="text-center">
          <span className="text-slate-400 block text-[9.5px] font-sans">Conv.</span>
          <span className="font-semibold text-slate-700">{node.metrics.conversionRate}%</span>
        </div>
        <div className="text-right">
          <span className="text-slate-400 block text-[9.5px] font-sans">
            {node.metrics.revenue > 0 ? 'Receita' : node.metrics.cost > 0 ? 'Custo' : 'Saída'}
          </span>
          <span
            className={`font-semibold ${
              node.metrics.revenue > 0
                ? 'text-emerald-700'
                : node.metrics.cost > 0
                  ? 'text-slate-800'
                  : 'text-slate-600'
            }`}
          >
            {node.metrics.revenue > 0
              ? formatCurrencyBRL(node.metrics.revenue)
              : node.metrics.cost > 0
                ? formatCurrencyBRL(node.metrics.cost)
                : formatNumberBR(node.metrics.conversions)}
          </span>
        </div>
      </div>
    </div>
  );
}
