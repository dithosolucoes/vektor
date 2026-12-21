import { getNodeDefaultDimensions } from './funnelMath.ts';
import type { FunnelEdge, FunnelNode, FunnelZone, NodeTypeId } from './types.ts';

const RECOVERY_AND_AUX_TYPES = new Set<NodeTypeId>([
  'voice_drop',
  'wait_delay',
  'sms_push',
  'email_resend_unopened',
  'downsell',
  'wa_read',
  'meta_warmup_ramp',
  'meta_failover_router',
  'meta_health_monitor',
  'meta_hsm_template',
]);

const LOSS_TYPES = new Set<NodeTypeId>([
  'wa_no_reply',
  'delivery_failed',
  'opt_out',
  'pix_expired',
  'checkout_abandon',
  'card_declined',
  'no_show',
  'lead_lost',
  'refund_chargeback',
  'crm_tag',
  'meta_quarantine_appeal',
  'meta_error_triage',
]);

function getLaneWeight(node: FunnelNode, edges: FunnelEdge[]): number {
  if (LOSS_TYPES.has(node.type)) return 2;
  const incomingKinds = edges.filter((e) => e.target === node.id).map((e) => e.edgeKind);
  if (incomingKinds.length > 0 && incomingKinds.every((k) => k === 'negative')) return 2;
  if (RECOVERY_AND_AUX_TYPES.has(node.type)) return 0;
  if (incomingKinds.length > 0 && incomingKinds.every((k) => k === 'recovery')) return 0;
  return 1; // main horizontal spine
}

/**
 * Computes clean left-to-right topological positions for nodes that lack coordinates
 * or when auto-arranging an imported JSON funnel, accounting for each card's distinct size
 * and ordering main spine vs recovery vs loss branches to minimize crossing edges.
 */
export function autoLayoutFunnel(
  nodes: FunnelNode[],
  edges: FunnelEdge[],
  forceRelayout = false,
): FunnelNode[] {
  if (nodes.length === 0) return nodes;

  const hasAllCoords =
    !forceRelayout &&
    nodes.every((n) => typeof n.x === 'number' && typeof n.y === 'number' && !(n.x === 0 && n.y === 0));
  if (hasAllCoords) return nodes;

  const nodeMap = new Map<string, FunnelNode>(nodes.map((n) => [n.id, { ...n }]));
  const inDegree = new Map<string, number>(nodes.map((n) => [n.id, 0]));
  const outMap = new Map<string, string[]>(nodes.map((n) => [n.id, []]));

  for (const edge of edges) {
    if (nodeMap.has(edge.source) && nodeMap.has(edge.target) && edge.source !== edge.target) {
      inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
      outMap.get(edge.source)!.push(edge.target);
    }
  }

  // Assign column ranks using longest-path BFS from roots (ignoring back-edges from negative/recovery loops when cycles occur)
  const rank = new Map<string, number>();
  const queue: string[] = [];

  for (const node of nodes) {
    if ((inDegree.get(node.id) ?? 0) === 0 || node.category === 'traffic') {
      rank.set(node.id, 0);
      queue.push(node.id);
    }
  }

  if (queue.length === 0 && nodes.length > 0) {
    rank.set(nodes[0].id, 0);
    queue.push(nodes[0].id);
  }

  const visitedCount = new Map<string, number>();
  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentRank = rank.get(current) ?? 0;
    const neighbors = outMap.get(current) ?? [];

    for (const next of neighbors) {
      const count = (visitedCount.get(next) ?? 0) + 1;
      visitedCount.set(next, count);
      if (count > nodes.length * 2) continue;

      const candidateRank = currentRank + 1;
      if ((rank.get(next) ?? -1) < candidateRank) {
        rank.set(next, candidateRank);
        queue.push(next);
      }
    }
  }

  for (const node of nodes) {
    if (!rank.has(node.id)) {
      rank.set(node.id, 0);
    }
  }

  // Group nodes by rank
  const columns = new Map<number, FunnelNode[]>();
  for (const node of nodes) {
    const r = rank.get(node.id) ?? 0;
    if (!columns.has(r)) columns.set(r, []);
    columns.get(r)!.push(nodeMap.get(node.id)!);
  }

  const COL_GAP = 105;
  const ROW_GAP = 64;
  const START_X = 70;
  const CENTER_Y = 390;

  const sortedRanks = Array.from(columns.keys()).sort((a, b) => a - b);
  let cursorX = START_X;

  for (const r of sortedRanks) {
    const colNodes = columns.get(r)!;
    // Sort within column: recovery/aux top (0), main spine middle (1), losses bottom (2)
    colNodes.sort((a, b) => {
      const wa = getLaneWeight(a, edges);
      const wb = getLaneWeight(b, edges);
      if (wa !== wb) return wa - wb;
      return a.y - b.y;
    });

    const dims = colNodes.map((n) => getNodeDefaultDimensions(n));
    const maxColWidth = Math.max(...dims.map((d) => d.width));
    const totalColHeight =
      dims.reduce((acc, d) => acc + d.height, 0) + Math.max(0, colNodes.length - 1) * ROW_GAP;
    let cursorY = Math.max(125, CENTER_Y - totalColHeight / 2);

    colNodes.forEach((node, idx) => {
      const d = dims[idx];
      node.x = Math.round(cursorX + (maxColWidth - d.width) / 2);
      node.y = Math.round(cursorY);
      cursorY += d.height + ROW_GAP;
    });

    cursorX += maxColWidth + COL_GAP;
  }

  return Array.from(nodeMap.values());
}

/**
 * Arranges nodes cleanly and updates/generates phase zones so bounding containers
 * tightly wrap their belonging cards without overlapping adjacent phases.
 */
export function autoLayoutWithZones(
  nodes: FunnelNode[],
  edges: FunnelEdge[],
  existingZones: FunnelZone[] = [],
  forceRelayout = true,
): { nodes: FunnelNode[]; zones: FunnelZone[] } {
  if (nodes.length === 0) return { nodes, zones: existingZones };

  // Record which zone each node belonged to before relayouting
  const nodeZoneMembership = new Map<string, string>();
  for (const node of nodes) {
    if (node.opsRules?.phase) {
      const byLabel = existingZones.find(
        (z) => z.label.toLowerCase() === node.opsRules!.phase!.toLowerCase(),
      );
      if (byLabel) {
        nodeZoneMembership.set(node.id, byLabel.id);
        continue;
      }
    }
    const dim = getNodeDefaultDimensions(node);
    const cx = node.x + dim.width / 2;
    const cy = node.y + dim.height / 2;
    const containing = existingZones.find(
      (z) => cx >= z.x && cx <= z.x + z.width && cy >= z.y && cy <= z.y + z.height,
    );
    if (containing) {
      nodeZoneMembership.set(node.id, containing.id);
    }
  }

  const arrangedNodes = autoLayoutFunnel(nodes, edges, forceRelayout);

  // If no existing zones, try deriving zones from opsRules.phase if present
  let nextZones = existingZones.map((z) => ({ ...z }));
  if (nextZones.length === 0) {
    const phaseMap = new Map<string, FunnelNode[]>();
    for (const n of arrangedNodes) {
      const ph = n.opsRules?.phase?.trim();
      if (!ph) continue;
      if (!phaseMap.has(ph)) phaseMap.set(ph, []);
      phaseMap.get(ph)!.push(n);
    }
    if (phaseMap.size >= 2) {
      const colors: FunnelZone['color'][] = ['emerald', 'blue', 'indigo', 'amber', 'slate'];
      let idx = 0;
      for (const [label, grp] of phaseMap.entries()) {
        const minX = Math.min(...grp.map((n) => n.x)) - 28;
        const maxX = Math.max(...grp.map((n) => n.x + getNodeDefaultDimensions(n).width)) + 28;
        const minY = Math.min(...grp.map((n) => n.y)) - 48;
        const maxY = Math.max(...grp.map((n) => n.y + getNodeDefaultDimensions(n).height)) + 28;
        nextZones.push({
          id: `zn-${idx + 1}`,
          label,
          color: colors[idx % colors.length],
          x: Math.round(minX),
          y: Math.round(minY),
          width: Math.round(Math.max(260, maxX - minX)),
          height: Math.round(Math.max(220, maxY - minY)),
        });
        idx++;
      }
      return { nodes: arrangedNodes, zones: nextZones };
    }
  }

  if (nextZones.length === 0) {
    return { nodes: arrangedNodes, zones: [] };
  }

  // Refit existing zones tightly around their member nodes
  const globalMinY = Math.min(...arrangedNodes.map((n) => n.y)) - 52;
  const globalMaxY =
    Math.max(...arrangedNodes.map((n) => n.y + getNodeDefaultDimensions(n).height)) + 32;

  const updatedZones = nextZones.map((zone) => {
    const members = arrangedNodes.filter((n) => nodeZoneMembership.get(n.id) === zone.id);
    if (members.length === 0) return zone;
    const minX = Math.min(...members.map((n) => n.x)) - 26;
    const maxX = Math.max(...members.map((n) => n.x + getNodeDefaultDimensions(n).width)) + 26;
    return {
      ...zone,
      x: Math.round(minX),
      y: Math.round(globalMinY),
      width: Math.round(Math.max(240, maxX - minX)),
      height: Math.round(Math.max(220, globalMaxY - globalMinY)),
    };
  });

  // Sort zones left-to-right and resolve horizontal overlap gently
  updatedZones.sort((a, b) => a.x - b.x);
  for (let i = 1; i < updatedZones.length; i++) {
    const prev = updatedZones[i - 1];
    const curr = updatedZones[i];
    const minAllowedX = prev.x + prev.width + 24;
    if (curr.x < minAllowedX) {
      curr.x = minAllowedX;
    }
  }

  return { nodes: arrangedNodes, zones: updatedZones };
}

function normalizeTextForMatch(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

/**
 * Resolves a node reference emitted by AI operations across:
 * 1) IDs created earlier in the same batch (`createdIdMap`),
 * 2) exact / case-insensitive `node.id`,
 * 3) exact normalized `node.label`,
 * 4) unambiguous substring match on `node.label` (>= 4 chars).
 */
export function resolveNodeRef(
  nodes: FunnelNode[],
  ref: string | undefined | null,
  createdIdMap?: Map<string, string>,
): FunnelNode | undefined {
  const raw = ref?.trim();
  if (!raw) return undefined;

  if (createdIdMap?.has(raw)) {
    const mappedId = createdIdMap.get(raw)!;
    const mapped = nodes.find((n) => n.id === mappedId);
    if (mapped) return mapped;
  }

  const exact = nodes.find((n) => n.id === raw);
  if (exact) return exact;

  const rawLower = raw.toLowerCase();
  const ciId = nodes.find((n) => n.id.toLowerCase() === rawLower);
  if (ciId) return ciId;

  const normalizedRef = normalizeTextForMatch(raw);
  if (createdIdMap) {
    for (const [k, mappedId] of createdIdMap.entries()) {
      if (normalizeTextForMatch(k) === normalizedRef) {
        const mapped = nodes.find((n) => n.id === mappedId);
        if (mapped) return mapped;
      }
    }
  }

  const exactLabel = nodes.find((n) => normalizeTextForMatch(n.label) === normalizedRef);
  if (exactLabel) return exactLabel;

  if (normalizedRef.length >= 4) {
    const partialMatches = nodes.filter((n) => {
      const nl = normalizeTextForMatch(n.label);
      return nl.includes(normalizedRef) || (nl.length >= 4 && normalizedRef.includes(nl));
    });
    if (partialMatches.length === 1) return partialMatches[0];
  }

  return undefined;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

function rectsOverlap(a: Rect, b: Rect, padX: number, padY: number): boolean {
  return (
    a.x < b.x + b.width + padX &&
    a.x + a.width + padX > b.x &&
    a.y < b.y + b.height + padY &&
    a.y + a.height + padY > b.y
  );
}

/**
 * Finds a clean, collision-free coordinate for a newly inserted node without moving
 * existing user-arranged cards. Accounts for distinct card widths/heights plus extra
 * vertical breathing room so rendered cards with copy/rules never overlap.
 */
export function findNonOverlappingNodePosition(
  existingNodes: FunnelNode[],
  newNodeSpec: Pick<FunnelNode, 'type' | 'category'>,
  options?: {
    anchorNode?: FunnelNode;
    targetNode?: FunnelNode;
    edgeKind?: 'default' | 'positive' | 'negative' | 'recovery';
    phase?: string;
    zones?: FunnelZone[];
    padX?: number;
    padY?: number;
  },
): { x: number; y: number } {
  const dim = getNodeDefaultDimensions(newNodeSpec);
  const padX = options?.padX ?? 44;
  const padY = options?.padY ?? 56;
  const colGap = 104;
  const rowStep = dim.height + Math.max(68, padY);

  const occupied: Rect[] = existingNodes.map((n) => {
    const d = getNodeDefaultDimensions(n);
    // Add modest height cushion because cards with messages/rules can grow taller in DOM
    return { x: n.x, y: n.y, width: d.width, height: Math.max(d.height, 165) + 18 };
  });

  const candidateRect = (x: number, y: number): Rect => ({
    x,
    y,
    width: dim.width,
    height: Math.max(dim.height, 165) + 18,
  });

  const isFree = (x: number, y: number): boolean => {
    if (y < 72) return false;
    const rect = candidateRect(x, y);
    return !occupied.some((o) => rectsOverlap(rect, o, padX, padY));
  };

  if (existingNodes.length === 0) {
    return { x: 100, y: 220 };
  }

  const anchor = options?.anchorNode;
  const target = options?.targetNode;
  const edgeKind = options?.edgeKind;

  // Compute preferred vertical offsets order based on semantic branch type
  const offsets: number[] =
    edgeKind === 'negative'
      ? [1, 2, 3, 0, -1, 4, -2, 5, 6]
      : edgeKind === 'recovery'
        ? [-1, 1, 2, -2, 0, 3, -3, 4, 5]
        : [0, 1, -1, 2, -2, 3, -3, 4, 5, 6];

  if (anchor) {
    const anchorDim = getNodeDefaultDimensions(anchor);
    const baseX =
      target && target.x > anchor.x + anchorDim.width + dim.width + 60
        ? Math.round((anchor.x + anchorDim.width + target.x - dim.width) / 2)
        : Math.round(anchor.x + anchorDim.width + colGap);

    // Search rightwards column by column starting from baseX
    const stepX = dim.width + colGap;
    for (let col = 0; col < 10; col++) {
      const cx = baseX + col * stepX;
      for (const mult of offsets) {
        const cy = Math.round(anchor.y + mult * rowStep);
        if (isFree(cx, cy)) {
          return { x: cx, y: cy };
        }
      }
      // Also try stacking slightly below the bottommost node in this column band
      const colNeighbors = occupied.filter(
        (o) => o.x < cx + dim.width + padX && o.x + o.width + padX > cx,
      );
      if (colNeighbors.length > 0) {
        const belowY = Math.round(Math.max(...colNeighbors.map((o) => o.y + o.height)) + padY);
        if (isFree(cx, belowY)) {
          return { x: cx, y: belowY };
        }
      }
    }
  } else if (target) {
    const baseX = Math.max(60, Math.round(target.x - dim.width - colGap));
    for (let col = 0; col < 8; col++) {
      const cx = Math.max(60, baseX - col * (dim.width + colGap));
      for (const mult of offsets) {
        const cy = Math.round(target.y + mult * rowStep);
        if (isFree(cx, cy)) {
          return { x: cx, y: cy };
        }
      }
    }
  }

  // Try matching zone if phase is provided
  const matchedZone =
    options?.phase && options.zones?.length
      ? options.zones.find(
          (z) => normalizeTextForMatch(z.label) === normalizeTextForMatch(options.phase!),
        )
      : undefined;

  if (matchedZone) {
    const zx = Math.round(matchedZone.x + 28);
    const zoneMembers = occupied.filter(
      (o) =>
        o.x + o.width / 2 >= matchedZone.x &&
        o.x + o.width / 2 <= matchedZone.x + matchedZone.width,
    );
    const startY =
      zoneMembers.length > 0
        ? Math.round(Math.max(...zoneMembers.map((o) => o.y + o.height)) + padY)
        : Math.round(matchedZone.y + 56);
    for (let row = 0; row < 12; row++) {
      const cy = startY + row * rowStep;
      if (isFree(zx, cy)) {
        return { x: zx, y: cy };
      }
    }
  }

  // Final deterministic fallback: cleanly to the right of the rightmost card, vertically stacked if busy
  const maxRight = Math.max(...occupied.map((o) => o.x + o.width));
  const avgY = Math.round(occupied.reduce((acc, o) => acc + o.y, 0) / occupied.length);
  const startX = Math.round(maxRight + colGap);
  for (let row = 0; row < 16; row++) {
    const cy = Math.max(96, avgY + (row === 0 ? 0 : row * rowStep));
    if (isFree(startX, cy)) {
      return { x: startX, y: cy };
    }
  }

  return {
    x: startX,
    y: Math.round(Math.max(...occupied.map((o) => o.y + o.height)) + padY),
  };
}

/**
 * Expands existing zone containers gently so newly added nodes (matched by `opsRules.phase`
 * or containment) sit cleanly inside their phase frame without moving any existing node.
 */
export function expandZonesToFitNodes(nodes: FunnelNode[], zones: FunnelZone[]): FunnelZone[] {
  if (!zones || zones.length === 0 || nodes.length === 0) return zones ?? [];
  const nextZones = zones.map((z) => ({ ...z }));

  for (const node of nodes) {
    const phase = node.opsRules?.phase?.trim();
    const dim = getNodeDefaultDimensions(node);
    const nodeRight = node.x + dim.width;
    const nodeBottom = node.y + Math.max(dim.height, 165) + 12;

    let targetZone: FunnelZone | undefined;
    if (phase) {
      const norm = normalizeTextForMatch(phase);
      targetZone = nextZones.find((z) => normalizeTextForMatch(z.label) === norm);
    }
    if (!targetZone) {
      const cx = node.x + dim.width / 2;
      const cy = node.y + dim.height / 2;
      targetZone = nextZones.find(
        (z) => cx >= z.x && cx <= z.x + z.width && cy >= z.y && cy <= z.y + z.height,
      );
    }
    if (!targetZone) continue;

    const minX = Math.min(targetZone.x, node.x - 24);
    const minY = Math.min(targetZone.y, node.y - 48);
    const maxX = Math.max(targetZone.x + targetZone.width, nodeRight + 24);
    const maxY = Math.max(targetZone.y + targetZone.height, nodeBottom + 24);

    targetZone.x = Math.round(minX);
    targetZone.y = Math.round(minY);
    targetZone.width = Math.round(maxX - minX);
    targetZone.height = Math.round(maxY - minY);
  }

  return nextZones;
}

