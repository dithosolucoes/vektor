import { describe, expect, it } from 'vitest';
import {
  ALL_FUNNEL_TEMPLATES,
  blockTemplateToFunnelTemplate,
  createZeroedTemplateCopy,
} from '../src/shared/templateLibrary.ts';
import { FUNNEL_BLOCKS } from '../src/shared/funnelBlocks.ts';
import { NODE_CATALOG } from '../src/shared/types.ts';

const VALID_NODE_TYPES = new Set(NODE_CATALOG.map((item) => item.type));

describe('Template Library (41 complete funnels + 47 blocks)', () => {
  it('contains unique IDs and valid node/edge graphs across all templates', () => {
    expect(ALL_FUNNEL_TEMPLATES.length).toBe(41);
    const seenIds = new Set<string>();

    for (const tpl of ALL_FUNNEL_TEMPLATES) {
      expect(seenIds.has(tpl.id)).toBe(false);
      seenIds.add(tpl.id);
      expect(tpl.nodes.length).toBeGreaterThanOrEqual(4);
      expect(tpl.nodeCount).toBe(tpl.nodes.length);

      const nodeIds = new Set(tpl.nodes.map((n) => n.id));
      for (const n of tpl.nodes) {
        expect(VALID_NODE_TYPES.has(n.type)).toBe(true);
        expect(Number.isFinite(n.x)).toBe(true);
        expect(Number.isFinite(n.y)).toBe(true);
        expect(n.label.trim().length).toBeGreaterThan(0);
      }

      for (const e of tpl.edges) {
        expect(nodeIds.has(e.source)).toBe(true);
        expect(nodeIds.has(e.target)).toBe(true);
        expect(Number.isFinite(e.conversionRate)).toBe(true);
      }
    }
  });

  it('zeroes volumes and revenue without breaking structure when starting empty', () => {
    const sample = ALL_FUNNEL_TEMPLATES[0];
    const zeroed = createZeroedTemplateCopy(sample);
    expect(zeroed.nodes.length).toBe(sample.nodes.length);
    expect(zeroed.edges.length).toBe(sample.edges.length);
    expect(zeroed.nodes.every((n) => n.metrics.visitors === 0 && n.metrics.revenue === 0)).toBe(true);
    expect(zeroed.edges.every((e) => e.volume === 0)).toBe(true);
  });

  it('converts every plug-and-play block into a valid standalone funnel template', () => {
    expect(FUNNEL_BLOCKS.length).toBeGreaterThanOrEqual(40);
    for (const blk of FUNNEL_BLOCKS) {
      const tpl = blockTemplateToFunnelTemplate(blk);
      expect(tpl.nodes.length).toBe(blk.nodes.length);
      const ids = new Set(tpl.nodes.map((n) => n.id));
      for (const e of tpl.edges) {
        expect(ids.has(e.source)).toBe(true);
        expect(ids.has(e.target)).toBe(true);
      }
    }
  });
});
