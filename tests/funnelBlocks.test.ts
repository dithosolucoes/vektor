import { describe, expect, it } from 'vitest';
import {
  FUNNEL_BLOCKS,
  NODE_FLOW_RECOMMENDATIONS,
  buildCustomBlockFromSelection,
  getRecommendedBlocksForNode,
  instantiateBlockConnectedToNode,
} from '../src/shared/funnelBlocks.ts';
import { NODE_CATALOG, type FunnelEdge, type FunnelNode } from '../src/shared/types.ts';

describe('FUNNEL_BLOCKS & 94-node contextual coverage', () => {
  it('maps every single NODE_CATALOG type to >= 2 valid flow block templates', () => {
    const validBlockIds = new Set(FUNNEL_BLOCKS.map((b) => b.id));
    expect(FUNNEL_BLOCKS.length).toBeGreaterThanOrEqual(35);

    for (const item of NODE_CATALOG) {
      const recIds = NODE_FLOW_RECOMMENDATIONS[item.type];
      expect(recIds, `Missing recommendations for ${item.type}`).toBeDefined();
      expect(recIds.length, `Expected >=2 recommendations for ${item.type}`).toBeGreaterThanOrEqual(2);
      for (const id of recIds) {
        expect(validBlockIds.has(id), `Invalid blockId "${id}" referenced by "${item.type}"`).toBe(true);
      }
      expect(getRecommendedBlocksForNode(item.type).length).toBeGreaterThanOrEqual(2);
    }
  });

  it('has valid node types and edge keys across all templates', () => {
    const catalogTypes = new Set(NODE_CATALOG.map((c) => c.type));
    const seenIds = new Set<string>();

    for (const blk of FUNNEL_BLOCKS) {
      expect(seenIds.has(blk.id), `Duplicate block id ${blk.id}`).toBe(false);
      seenIds.add(blk.id);
      const keys = new Set<string>();
      for (const n of blk.nodes) {
        expect(catalogTypes.has(n.type), `Invalid node type ${n.type} in block ${blk.id}`).toBe(true);
        expect(keys.has(n.key), `Duplicate key ${n.key} in block ${blk.id}`).toBe(false);
        keys.add(n.key);
      }
      for (const e of blk.edges) {
        expect(keys.has(e.from), `Invalid edge.from ${e.from} in block ${blk.id}`).toBe(true);
        expect(keys.has(e.to), `Invalid edge.to ${e.to} in block ${blk.id}`).toBe(true);
      }
    }
  });

  it('reuses source node when block root type matches and avoids duplicating it', () => {
    const srcNode: FunnelNode = {
      id: 'src-pix',
      type: 'pix_generated',
      category: 'action',
      label: 'Pix Gerado',
      x: 100,
      y: 200,
      metrics: { visitors: 100, conversions: 40, conversionRate: 40, cost: 0, revenue: 0 },
    };

    const built = instantiateBlockConnectedToNode('pix_recovery_3', srcNode, [srcNode]);
    expect(built).not.toBeNull();
    // pix_recovery_3 has 6 nodes; reusing root means 5 new nodes
    expect(built!.nodes).toHaveLength(5);
    expect(built!.edges.some((e) => e.source === 'src-pix')).toBe(true);
  });

  it('connects an entry edge when block root type differs from source node', () => {
    const srcNode: FunnelNode = {
      id: 'src-chk',
      type: 'checkout',
      category: 'page',
      label: 'Checkout Principal',
      x: 100,
      y: 200,
      metrics: { visitors: 500, conversions: 200, conversionRate: 40, cost: 0, revenue: 0 },
    };

    const built = instantiateBlockConnectedToNode('pix_recovery_3', srcNode, [srcNode]);
    expect(built).not.toBeNull();
    expect(built!.nodes).toHaveLength(6);
    expect(built!.edges.some((e) => e.source === 'src-chk' && e.target === built!.nodes[0].id)).toBe(true);
  });

  it('normalizes coordinates and keeps internal edges when saving custom blocks', () => {
    const nodes: FunnelNode[] = [
      {
        id: 'n1',
        type: 'whatsapp_flow',
        category: 'action',
        label: 'Etapa 1',
        x: 500,
        y: 300,
        metrics: { visitors: 0, conversions: 0, conversionRate: 50, cost: 0, revenue: 0 },
      },
      {
        id: 'n2',
        type: 'pix_generated',
        category: 'action',
        label: 'Etapa 2',
        x: 820,
        y: 340,
        metrics: { visitors: 0, conversions: 0, conversionRate: 60, cost: 0, revenue: 0 },
      },
    ];
    const edges: FunnelEdge[] = [
      { id: 'e1', source: 'n1', target: 'n2', conversionRate: 55, volume: 0, label: 'Link' },
      { id: 'e-ext', source: 'n2', target: 'outside', conversionRate: 30, volume: 0 },
    ];

    const custom = buildCustomBlockFromSelection('Meu Fluxo', 'Teste', 'WhatsApp', nodes, edges);
    expect(custom).not.toBeNull();
    expect(custom!.nodes[0].dx).toBe(0);
    expect(custom!.nodes[0].dy).toBe(0);
    expect(custom!.nodes[1].dx).toBe(320);
    expect(custom!.nodes[1].dy).toBe(40);
    expect(custom!.edges).toHaveLength(1);
    expect(custom!.isCustom).toBe(true);
  });
});
