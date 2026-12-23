import type { FunnelNode } from '../../shared/types.ts';

export interface ViewportRect {
  width: number;
  height: number;
  panX: number;
  panY: number;
  zoom: number;
}

export interface ComputeVisibleOptions {
  nodes: FunnelNode[];
  viewport: ViewportRect;
  getNodeWidth: (node: FunnelNode) => number;
  estimatedNodeHeight?: number;
  overscanPx?: number;
  virtualizeThreshold?: number;
  pinnedIds?: Set<string>;
}

/**
 * Pure viewport-culling calculation for large funnel canvases.
 * Below `virtualizeThreshold`, returns all node IDs to keep small maps trivial.
 * Nodes in `pinnedIds` (selected, dragging, connecting, diffed) always stay mounted.
 */
export function computeVisibleNodeIds(opts: ComputeVisibleOptions): Set<string> {
  const {
    nodes,
    viewport,
    getNodeWidth,
    estimatedNodeHeight = 290,
    overscanPx = 420,
    virtualizeThreshold = 24,
    pinnedIds,
  } = opts;

  if (nodes.length <= virtualizeThreshold || viewport.width <= 0 || viewport.height <= 0) {
    return new Set(nodes.map((n) => n.id));
  }

  const safeZoom = Math.max(0.08, viewport.zoom);
  const worldLeft = (-viewport.panX - overscanPx) / safeZoom;
  const worldTop = (-viewport.panY - overscanPx) / safeZoom;
  const worldRight = (viewport.width - viewport.panX + overscanPx) / safeZoom;
  const worldBottom = (viewport.height - viewport.panY + overscanPx) / safeZoom;

  const visible = new Set<string>();
  for (const node of nodes) {
    if (pinnedIds?.has(node.id)) {
      visible.add(node.id);
      continue;
    }
    const w = getNodeWidth(node);
    const h = estimatedNodeHeight;
    const nodeRight = node.x + w;
    const nodeBottom = node.y + h;
    if (nodeRight >= worldLeft && node.x <= worldRight && nodeBottom >= worldTop && node.y <= worldBottom) {
      visible.add(node.id);
    }
  }
  return visible;
}
