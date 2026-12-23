import type { FunnelEdge, FunnelNode, FunnelZone, NodeCategory } from '../shared/types.ts';

interface TemplateMiniMapProps {
  nodes: FunnelNode[];
  edges: FunnelEdge[];
  zones?: FunnelZone[];
  heightClass?: string;
}

const NODE_FILL: Record<NodeCategory, string> = {
  traffic: '#2563EB',
  page: '#475569',
  action: '#4F46E5',
  sales: '#059669',
};

const ZONE_FILL: Record<string, string> = {
  slate: 'rgba(148, 163, 184, 0.16)',
  blue: 'rgba(59, 130, 246, 0.12)',
  emerald: 'rgba(16, 185, 129, 0.12)',
  amber: 'rgba(245, 158, 11, 0.14)',
  indigo: 'rgba(99, 102, 241, 0.12)',
};

const EDGE_STROKE: Record<string, string> = {
  positive: '#10B981',
  negative: '#E11D48',
  recovery: '#D97706',
  default: '#94A3B8',
};

export function TemplateMiniMap({
  nodes,
  edges,
  zones = [],
  heightClass = 'h-32',
}: TemplateMiniMapProps) {
  if (nodes.length === 0) {
    return (
      <div className={`${heightClass} rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center text-[11px] text-slate-400`}>
        Prévia indisponível
      </div>
    );
  }

  const NODE_W = 148;
  const NODE_H = 54;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of nodes) {
    if (n.x < minX) minX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.x + NODE_W > maxX) maxX = n.x + NODE_W;
    if (n.y + NODE_H > maxY) maxY = n.y + NODE_H;
  }

  for (const z of zones) {
    if (z.x < minX) minX = z.x;
    if (z.y < minY) minY = z.y;
    if (z.x + z.width > maxX) maxX = z.x + z.width;
    if (z.y + z.height > maxY) maxY = z.y + z.height;
  }

  const pad = 48;
  const vbX = minX - pad;
  const vbY = minY - pad;
  const vbW = Math.max(260, maxX - minX + pad * 2);
  const vbH = Math.max(140, maxY - minY + pad * 2);

  const byId = new Map(nodes.map((n) => [n.id, n]));

  return (
    <div className={`${heightClass} w-full rounded-lg bg-slate-50/90 border border-slate-200/80 overflow-hidden p-1.5`}>
      <svg
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        className="w-full h-full"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
      >
        {zones.map((z) => (
          <rect
            key={z.id}
            x={z.x}
            y={z.y}
            width={z.width}
            height={z.height}
            rx={16}
            fill={ZONE_FILL[z.color ?? 'slate'] ?? ZONE_FILL.slate}
            stroke="rgba(148,163,184,0.35)"
            strokeWidth={3}
          />
        ))}

        {edges.map((e) => {
          const src = byId.get(e.source);
          const dst = byId.get(e.target);
          if (!src || !dst) return null;
          const x1 = src.x + NODE_W;
          const y1 = src.y + NODE_H / 2;
          const x2 = dst.x;
          const y2 = dst.y + NODE_H / 2;
          const mx = (x1 + x2) / 2;
          const d = `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`;
          return (
            <path
              key={e.id}
              d={d}
              fill="none"
              stroke={EDGE_STROKE[e.edgeKind ?? 'default'] ?? EDGE_STROKE.default}
              strokeWidth={5}
              strokeOpacity={0.78}
              strokeLinecap="round"
            />
          );
        })}

        {nodes.map((n) => {
          const accent = NODE_FILL[n.category] ?? '#475569';
          return (
            <g key={n.id}>
              <rect
                x={n.x}
                y={n.y}
                width={NODE_W}
                height={NODE_H}
                rx={12}
                fill="#FFFFFF"
                stroke="#CBD5E1"
                strokeWidth={3}
              />
              <rect x={n.x} y={n.y} width={14} height={NODE_H} rx={6} fill={accent} />
              <rect
                x={n.x + 26}
                y={n.y + 18}
                width={Math.min(104, Math.max(46, n.label.length * 4.2))}
                height={18}
                rx={6}
                fill="#CBD5E1"
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
