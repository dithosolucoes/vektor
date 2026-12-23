import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { computeFunnelSnapshotDiff } from '../src/shared/funnelDiff.ts';
import {
  auditFunnelAssetsIntegrity,
  purgeMissingFunnelAssetRecords,
  replaceFunnelAssetFile,
} from '../src/server/funnelPackage.ts';
import { getBrainState } from '../src/server/brainStore.ts';
import { computeVisibleNodeIds } from '../src/components/canvas/canvasViewport.ts';
import { getFunnelPresence, setFunnelPresence } from '../src/server/realtimeHub.ts';
import { formatAlertWebhookBody } from '../src/server/alertDispatcher.ts';
import {
  appendShareAuditEvent,
  listShareAuditEvents,
} from '../src/server/shareLinksStore.ts';
import type { FunnelNode } from '../src/shared/types.ts';

function makeNode(overrides: Partial<FunnelNode> & { id: string; label: string }): FunnelNode {
  return {
    type: 'landing',
    category: 'page',
    x: 0,
    y: 0,
    metrics: {
      visitors: 100,
      conversions: 10,
      conversionRate: 10,
      cost: 50,
      revenue: 1000,
      avgTicket: 100,
    },
    ...overrides,
  } as FunnelNode;
}

describe('Visual draft vs published snapshot diff', () => {
  it('returns hasPublished=false when no publishedSnapshot exists', () => {
    const diff = computeFunnelSnapshotDiff({
      nodes: [makeNode({ id: 'n1', label: 'A' })],
      edges: [],
      publishedSnapshot: undefined,
    });
    expect(diff.hasPublished).toBe(false);
    expect(diff.totalChanges).toBe(0);
  });

  it('detects added, modified, and removed nodes and edges accurately', () => {
    const pubNode1 = makeNode({ id: 'n1', label: 'Entrada Original' });
    const pubNode2 = makeNode({ id: 'n2', label: 'Removido' });
    const diff = computeFunnelSnapshotDiff({
      nodes: [
        makeNode({
          id: 'n1',
          label: 'Entrada Atualizada',
          metrics: { visitors: 250, conversions: 25, conversionRate: 10, cost: 50, revenue: 1000, avgTicket: 100 },
        }),
        makeNode({ id: 'n3', label: 'Novo Card' }),
      ],
      edges: [{ id: 'e2', source: 'n1', target: 'n3', conversionRate: 20 } as never],
      publishedSnapshot: {
        versionNumber: 1,
        label: 'v1.0',
        mode: 'live',
        publishedAt: '2026-01-01T00:00:00.000Z',
        publishedBy: 'Owner',
        nodes: [pubNode1, pubNode2],
        edges: [{ id: 'e1', source: 'n1', target: 'n2', conversionRate: 10 } as never],
      },
    });

    expect(diff.hasPublished).toBe(true);
    expect(diff.addedNodes.map((n) => n.id)).toEqual(['n3']);
    expect(diff.removedNodes.map((n) => n.id)).toEqual(['n2']);
    expect(diff.modifiedNodes).toHaveLength(1);
    expect(diff.modifiedNodes[0].nodeId).toBe('n1');
    expect(diff.modifiedNodes[0].changes.map((c) => c.field)).toContain('Título');
    expect(diff.modifiedNodes[0].changes.map((c) => c.field)).toContain('Volume');
    expect(diff.addedEdges.map((e) => e.id)).toEqual(['e2']);
    expect(diff.removedEdges.map((e) => e.id)).toEqual(['e1']);
    expect(diff.totalChanges).toBe(5);
  });
});

describe('Funnel media integrity audit, replace & recovery', () => {
  const testFunnelId = 'test-integrity-funnel-vitest';
  const assetsDir = path.resolve(process.cwd(), 'data', 'funnel-assets', testFunnelId);
  const indexFile = path.resolve(process.cwd(), 'data', 'funnel-assets-index.json');
  let originalIndexContent: string | null = null;

  afterEach(() => {
    if (fs.existsSync(assetsDir)) {
      fs.rmSync(assetsDir, { recursive: true, force: true });
    }
    if (originalIndexContent !== null) {
      fs.writeFileSync(indexFile, originalIndexContent, 'utf8');
      originalIndexContent = null;
    }
  });

  it('detects missing files, recovers via replace keeping node link, and purges orphans', () => {
    originalIndexContent = fs.existsSync(indexFile) ? fs.readFileSync(indexFile, 'utf8') : null;
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.writeFileSync(path.join(assetsDir, 'present.txt'), 'ok', 'utf8');

    const currentIndex = originalIndexContent
      ? (JSON.parse(originalIndexContent) as { version: number; items: unknown[] })
      : { version: 1, items: [] };
    currentIndex.items.push(
      {
        id: 'asset-ok',
        funnelId: testFunnelId,
        storageKey: 'present.txt',
        relativePath: 'present.txt',
        originalName: 'present.txt',
        label: 'present.txt',
        mimeType: 'text/plain',
        sizeBytes: 2,
        kind: 'other',
        ext: 'txt',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'asset-missing',
        funnelId: testFunnelId,
        nodeId: 'n-keep',
        storageKey: 'gone.jpg',
        relativePath: 'gone.jpg',
        originalName: 'gone.jpg',
        label: 'gone.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 1234,
        kind: 'image',
        ext: 'jpg',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'asset-orphan',
        funnelId: testFunnelId,
        storageKey: 'orphan.png',
        relativePath: 'orphan.png',
        originalName: 'orphan.png',
        label: 'orphan.png',
        mimeType: 'image/png',
        sizeBytes: 500,
        kind: 'image',
        ext: 'png',
        createdAt: new Date().toISOString(),
      },
    );
    fs.mkdirSync(path.dirname(indexFile), { recursive: true });
    fs.writeFileSync(indexFile, JSON.stringify(currentIndex, null, 2), 'utf8');

    const report = auditFunnelAssetsIntegrity(testFunnelId);
    expect(report.total).toBe(3);
    expect(report.okCount).toBe(1);
    expect(report.missingCount).toBe(2);

    // Recover asset-missing in-place while preserving id & nodeId
    const replaced = replaceFunnelAssetFile({
      funnelId: testFunnelId,
      assetId: 'asset-missing',
      originalName: 'restored.jpg',
      mimeType: 'image/jpeg',
      buffer: Buffer.from('fake-jpeg-bytes'),
    });
    expect(replaced?.id).toBe('asset-missing');
    expect(replaced?.nodeId).toBe('n-keep');
    expect(replaced?.sizeBytes).toBe(15);

    const mid = auditFunnelAssetsIntegrity(testFunnelId);
    expect(mid.okCount).toBe(2);
    expect(mid.missingCount).toBe(1);
    expect(mid.missing[0].id).toBe('asset-orphan');

    const purged = purgeMissingFunnelAssetRecords(testFunnelId);
    expect(purged.removedCount).toBe(1);
    expect(purged.remainingCount).toBe(2);

    const after = auditFunnelAssetsIntegrity(testFunnelId);
    expect(after.total).toBe(2);
    expect(after.missingCount).toBe(0);
  });
});

describe('Canvas viewport virtualization', () => {
  it('returns all nodes below threshold and culls offscreen nodes above threshold while preserving pinned nodes', () => {
    const small = Array.from({ length: 5 }, (_, i) =>
      makeNode({ id: `s-${i}`, label: `S${i}`, x: i * 5000, y: 0 }),
    );
    const smallVisible = computeVisibleNodeIds({
      nodes: small,
      viewport: { width: 800, height: 600, panX: 0, panY: 0, zoom: 1 },
      getNodeWidth: () => 260,
    });
    expect(smallVisible.size).toBe(5);

    const large = Array.from({ length: 30 }, (_, i) =>
      makeNode({ id: `n-${i}`, label: `N${i}`, x: i * 1000, y: 0 }),
    );
    const visible = computeVisibleNodeIds({
      nodes: large,
      viewport: { width: 1000, height: 700, panX: 0, panY: 0, zoom: 1 },
      getNodeWidth: () => 260,
      overscanPx: 200,
      virtualizeThreshold: 24,
      pinnedIds: new Set(['n-29']),
    });
    expect(visible.has('n-0')).toBe(true);
    expect(visible.has('n-1')).toBe(true);
    expect(visible.has('n-20')).toBe(false);
    expect(visible.has('n-29')).toBe(true); // pinned always mounted
  });
});

describe('Collaborative funnel presence & alert webhook formatting', () => {
  it('tracks active editors per funnel and removes them on leave', () => {
    const fid = 'fun-presence-test';
    setFunnelPresence({ funnelId: fid, clientId: 'tab-1', userName: 'Ana', active: true });
    setFunnelPresence({ funnelId: fid, clientId: 'tab-2', userName: 'Diego', active: true });
    expect(getFunnelPresence(fid)).toHaveLength(2);

    setFunnelPresence({ funnelId: fid, clientId: 'tab-1', userName: 'Ana', active: false });
    expect(getFunnelPresence(fid).map((e) => e.clientId)).toEqual(['tab-2']);

    setFunnelPresence({ funnelId: fid, clientId: 'tab-2', userName: 'Diego', active: false });
    expect(getFunnelPresence(fid)).toHaveLength(0);
  });

  it('auto-formats Slack, Discord, and generic operational alert payloads', () => {
    const slack = formatAlertWebhookBody({
      webhookUrl: 'https://hooks.slack.com/services/T0/B0/X',
      severity: 'warning',
      event: 'share_review',
      title: 'Retorno',
      message: 'Cliente pediu ajuste',
    });
    expect(Object.keys(slack)).toEqual(['text']);

    const discord = formatAlertWebhookBody({
      webhookUrl: 'https://discord.com/api/webhooks/123/abc',
      severity: 'info',
      event: 'share_opened',
      title: 'Aberto',
      message: 'Link visualizado',
    });
    expect(Object.keys(discord)).toEqual(['content']);

    const generic = formatAlertWebhookBody({
      webhookUrl: 'https://example.com/hook',
      severity: 'critical',
      event: 'critical_alert',
      title: 'Erro',
      message: 'Queda de taxa',
    });
    expect(generic.source).toBe('vektorfunnel');
    expect(generic.severity).toBe('critical');
  });
});

describe('Share access audit log', () => {
  const shareFile = path.resolve(process.cwd(), 'data', 'vektor-share-links.json');
  let original: string | null = null;

  afterEach(() => {
    if (original !== null) {
      fs.writeFileSync(shareFile, original, 'utf8');
      original = null;
    }
  });

  it('appends audit events and filters strictly by allowed share IDs', () => {
    original = fs.existsSync(shareFile) ? fs.readFileSync(shareFile, 'utf8') : null;
    appendShareAuditEvent({
      shareId: 'sh-audit-a',
      shareTitle: 'Link A',
      tokenPreview: 'vfs_aaa...',
      kind: 'share_unlock_fail',
      detail: 'Tentativa com senha incorreta',
      sourceLabel: 'Celular',
    });
    appendShareAuditEvent({
      shareId: 'sh-audit-b',
      shareTitle: 'Link B',
      tokenPreview: 'vfs_bbb...',
      kind: 'share_open',
      detail: 'Visualização aberta',
      sourceLabel: 'Desktop',
    });

    const filtered = listShareAuditEvents(new Set(['sh-audit-a']));
    expect(filtered.some((e) => e.shareId === 'sh-audit-a' && e.kind === 'share_unlock_fail')).toBe(true);
    expect(filtered.some((e) => e.shareId === 'sh-audit-b')).toBe(false);
  });
});

describe('Brain team user unification', () => {
  it('prunes unreferenced legacy fake seed users while preserving referenced task/item owners', () => {
    const state = getBrainState();
    const referenced = new Set<string>();
    for (const it of state.items) if (it.ownerId) referenced.add(it.ownerId);
    for (const t of state.tasks) if (t.assigneeId) referenced.add(t.assigneeId);

    for (const legacyEmail of ['ana@vektorfunnel.local', 'bruno@vektorfunnel.local']) {
      const user = state.users.find((u) => u.email.toLowerCase() === legacyEmail);
      if (user) {
        expect(referenced.has(user.id)).toBe(true);
      }
    }
  });
});
