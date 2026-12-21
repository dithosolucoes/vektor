import { useMemo, useState } from 'react';
import { Check, RotateCcw, SlidersHorizontal, TrendingUp, X } from 'lucide-react';
import {
  computeFunnelKPIs,
  formatCurrencyBRL,
  simulateFunnelFlow,
} from '../shared/funnelMath';
import type { FunnelEdge, FunnelNode } from '../shared/types';

interface WhatIfSimulatorDockProps {
  nodes: FunnelNode[];
  edges: FunnelEdge[];
  onClose: () => void;
  onApplyRates: (overrides: Record<string, number>) => void;
}

export function WhatIfSimulatorDock({
  nodes,
  edges,
  onClose,
  onApplyRates,
}: WhatIfSimulatorDockProps) {
  const [overrides, setOverrides] = useState<Record<string, number>>({});

  const baseKpis = useMemo(
    () => computeFunnelKPIs({ nodes, edges }),
    [nodes, edges],
  );

  // Rank top 4 highest-leverage edges by simulated revenue gain for +10pp lift
  const leverEdges = useMemo(() => {
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const excluded = new Set([
      'opt_out',
      'delivery_failed',
      'msg_blocked',
      'msg_spam',
      'lead_lost',
      'refund_chargeback',
    ]);

    const ranked = edges
      .map((edge) => {
        const src = nodeMap.get(edge.source);
        const dst = nodeMap.get(edge.target);
        if (!src || !dst) return null;
        if (edge.edgeKind === 'negative' || excluded.has(dst.type)) return null;
        if (edge.conversionRate >= 98) return null;

        const testRate = Math.min(99, edge.conversionRate + 10);
        const sim = simulateFunnelFlow(
          nodes,
          edges.map((e) => (e.id === edge.id ? { ...e, conversionRate: testRate } : e)),
        );
        const simKpis = computeFunnelKPIs(sim);
        const potentialLift = Math.max(0, simKpis.totalRevenue - baseKpis.totalRevenue);
        const volumeScore = Math.max(src.metrics.visitors || 0, edge.volume || 0);

        return {
          edge,
          fromLabel: src.label,
          toLabel: dst.label,
          potentialLift,
          score: potentialLift * 10 + volumeScore,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    return ranked;
  }, [nodes, edges, baseKpis.totalRevenue]);

  const projected = useMemo(() => {
    const nextEdges = edges.map((e) =>
      overrides[e.id] !== undefined ? { ...e, conversionRate: overrides[e.id] } : e,
    );
    const sim = simulateFunnelFlow(nodes, nextEdges);
    const kpis = computeFunnelKPIs(sim);
    const delta = Math.round(kpis.totalRevenue - baseKpis.totalRevenue);
    return {
      revenue: kpis.totalRevenue,
      purchases: kpis.totalPurchases,
      delta,
    };
  }, [nodes, edges, overrides, baseKpis.totalRevenue]);

  const hasChanges = Object.keys(overrides).length > 0;

  return (
    <div
      className="fixed bottom-16 right-4 z-40 w-[360px] max-w-[92vw] rounded-2xl bg-[#18181B] border border-[#D4D4D8]/22 text-[#F4F4F5] shadow-2xl overflow-hidden"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Header */}
      <div className="px-4 py-3 bg-[#09090B] border-b border-[#D4D4D8]/14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#F4F4F5] text-[#09090B] flex items-center justify-center shrink-0">
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-[#F4F4F5] truncate">
              Simulador &ldquo;E se...?&rdquo; em Reais
            </div>
            <div className="text-[10.5px] text-[#A1A1AA] truncate">
              Veja quanto entra no caixa ajustando as principais taxas
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 text-[#A1A1AA] hover:text-white rounded-md hover:bg-white/[0.08] cursor-pointer"
          title="Fechar simulador"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Revenue Impact Summary */}
      <div className="px-4 py-3 bg-[#09090B]/60 border-b border-[#D4D4D8]/10 grid grid-cols-3 gap-2">
        <div>
          <div className="text-[10px] text-[#A1A1AA]">Atual</div>
          <div className="text-xs font-mono font-semibold text-[#D4D4D8] tabular-nums">
            {formatCurrencyBRL(baseKpis.totalRevenue)}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-[#A1A1AA]">Projetado</div>
          <div className="text-xs font-mono font-semibold text-white tabular-nums">
            {formatCurrencyBRL(projected.revenue)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] text-[#A1A1AA]">No caixa</div>
          <div
            className={`text-xs font-mono font-bold tabular-nums ${
              projected.delta > 0
                ? 'text-emerald-400'
                : projected.delta < 0
                  ? 'text-rose-400'
                  : 'text-[#A1A1AA]'
            }`}
          >
            {projected.delta > 0 ? `+${formatCurrencyBRL(projected.delta)}` : formatCurrencyBRL(projected.delta)}
          </div>
        </div>
      </div>

      {/* Sliders */}
      <div className="p-3.5 space-y-3 max-h-[260px] overflow-y-auto">
        {leverEdges.length === 0 ? (
          <div className="text-xs text-[#A1A1AA] text-center py-4">
            Adicione conexões com volume no funil para simular o impacto em reais.
          </div>
        ) : (
          leverEdges.map((item, idx) => {
            const val = overrides[item.edge.id] ?? item.edge.conversionRate;
            const diff = Number((val - item.edge.conversionRate).toFixed(1));
            return (
              <div
                key={item.edge.id}
                className="p-2.5 rounded-xl bg-[#09090B]/70 border border-[#D4D4D8]/12 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {idx === 0 && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[9.5px] font-semibold shrink-0">
                          <TrendingUp className="w-2.5 h-2.5" />
                          #1 Alavanca
                        </span>
                      )}
                      <span className="text-[11px] font-medium text-[#F4F4F5] truncate">
                        {item.fromLabel} → {item.toLabel}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0 font-mono tabular-nums">
                    <span className="text-xs font-semibold text-white">{val}%</span>
                    {diff !== 0 && (
                      <span
                        className={`ml-1 text-[10px] ${
                          diff > 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {diff > 0 ? `+${diff}` : diff}pp
                      </span>
                    )}
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(val)}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    setOverrides((prev) => ({ ...prev, [item.edge.id]: nextVal }));
                  }}
                  className="w-full accent-[#F4F4F5] h-1.5 cursor-pointer"
                />
                {item.potentialLift > 0 && (
                  <div className="text-[10px] text-[#A1A1AA]">
                    +10pp aqui ≈{' '}
                    <span className="text-emerald-400 font-mono font-semibold">
                      +{formatCurrencyBRL(item.potentialLift)}
                    </span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer Actions */}
      <div className="px-3.5 py-2.5 bg-[#09090B] border-t border-[#D4D4D8]/14 flex items-center gap-2">
        <button
          type="button"
          disabled={!hasChanges}
          onClick={() => setOverrides({})}
          className="px-2.5 py-1.5 text-xs font-medium text-[#D4D4D8] bg-[#18181B] border border-[#D4D4D8]/18 hover:bg-[#27272A] disabled:opacity-40 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Resetar</span>
        </button>
        <button
          type="button"
          disabled={!hasChanges}
          onClick={() => {
            onApplyRates(overrides);
            setOverrides({});
          }}
          className="flex-1 px-3 py-1.5 text-xs font-semibold text-[#09090B] bg-[#F4F4F5] hover:bg-white disabled:opacity-40 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
        >
          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>Aplicar cenário</span>
        </button>
      </div>
    </div>
  );
}
