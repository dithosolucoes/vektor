import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  MAX_PACKAGE_FILES,
  MAX_PACKAGE_TOTAL_BYTES,
  MAX_SINGLE_ASSET_BYTES,
  MAX_ZIP_UPLOAD_BYTES,
  buildBoilerplateZip,
  classifyAssetKind,
  deleteFunnelAsset,
  exportFunnelPackageZip,
  finalizeFunnelAssetFile,
  importFunnelPackageZip,
  inferNodeIdForAssetPath,
  isInlineSafeExtension,
  listFunnelAssets,
  prepareFunnelAssetTarget,
  readFunnelAssetTextPreview,
  saveFunnelAsset,
  sanitizeRelativePackagePath,
} from '../src/server/funnelPackage.ts';
import { deleteFunnel } from '../src/server/store.ts';
import { deleteBrainItem, deleteBrainTask, getBrainState } from '../src/server/brainStore.ts';

describe('Funnel Package boilerplate, assets & security', () => {
  it('blocks Zip-Slip, absolute paths, drive letters, null bytes, and junk metadata', () => {
    expect(sanitizeRelativePackagePath('../evil.sh')).toBeNull();
    expect(sanitizeRelativePackagePath('assets/../../etc/passwd')).toBeNull();
    expect(sanitizeRelativePackagePath('C:\\Windows\\System32\\cmd.exe')).toBeNull();
    expect(sanitizeRelativePackagePath('assets/file\0.png')).toBeNull();
    expect(sanitizeRelativePackagePath('__MACOSX/._funnel.json')).toBeNull();
    expect(sanitizeRelativePackagePath('assets/.DS_Store')).toBeNull();
    expect(sanitizeRelativePackagePath('assets/Thumbs.db')).toBeNull();
    expect(sanitizeRelativePackagePath('./assets/criativos/banner.png')).toBe('assets/criativos/banner.png');
    expect(sanitizeRelativePackagePath('/assets\\videos\\vsl.mp4')).toBe('assets/videos/vsl.mp4');
  });

  it('accepts arbitrary extensions and enforces safe inline policy', () => {
    expect(classifyAssetKind('video.mp4')).toBe('video');
    expect(classifyAssetKind('landing.html')).toBe('html');
    expect(classifyAssetKind('mockup.psd')).toBe('image');
    expect(classifyAssetKind('contrato.pdf')).toBe('pdf');
    expect(classifyAssetKind('planilha.xlsx')).toBe('document');
    expect(classifyAssetKind('pacote.7z')).toBe('archive');
    expect(classifyAssetKind('dados.xyz')).toBe('other');

    // Only raster images, video, audio, and PDF may be rendered inline
    expect(isInlineSafeExtension('.png')).toBe(true);
    expect(isInlineSafeExtension('.jpg')).toBe(true);
    expect(isInlineSafeExtension('.webp')).toBe(true);
    expect(isInlineSafeExtension('.mp4')).toBe(true);
    expect(isInlineSafeExtension('.mp3')).toBe(true);
    expect(isInlineSafeExtension('.pdf')).toBe(true);

    // Executable/active/arbitrary web formats MUST be forced to attachment download
    expect(isInlineSafeExtension('.html')).toBe(false);
    expect(isInlineSafeExtension('.htm')).toBe(false);
    expect(isInlineSafeExtension('.svg')).toBe(false);
    expect(isInlineSafeExtension('.js')).toBe(false);
    expect(isInlineSafeExtension('.xml')).toBe(false);
    expect(isInlineSafeExtension('.xyz')).toBe(false);
  });

  it('round-trips boilerplate ZIP -> import -> arbitrary file upload -> export ZIP without PII', async () => {
    const preBrain = getBrainState();
    const preItemIds = new Set(preBrain.items.map((i) => i.id));
    const preTaskIds = new Set(preBrain.tasks.map((t) => t.id));
    let importedFunnelId: string | null = null;

    try {
      const bpBuffer = await buildBoilerplateZip();
      expect(bpBuffer.byteLength).toBeGreaterThan(500);

      const bpZip = await JSZip.loadAsync(bpBuffer);
      expect(bpZip.file('funnel.json')).toBeTruthy();
      expect(bpZip.file('README.md')).toBeTruthy();
      expect(bpZip.file('assets/criativos/n-meta_exemplo.svg')).toBeTruthy();
      expect(bpZip.file('assets/paginas/n-vsl_landing-exemplo.html')).toBeTruthy();

      const imported = await importFunnelPackageZip(bpBuffer);
      importedFunnelId = imported.funnel.id;
      expect(imported.assetsImported.length).toBeGreaterThanOrEqual(3);
      expect(imported.matchedToNodes).toBeGreaterThanOrEqual(2);
      expect(imported.brainItemsImported).toBeGreaterThanOrEqual(1);
      expect(imported.brainTasksImported).toBeGreaterThanOrEqual(1);

      // Save an arbitrary custom extension file (e.g. .xyz) and verify safe preview/download flags
      const custom = saveFunnelAsset({
        funnelId: importedFunnelId,
        nodeId: 'n-meta',
        originalName: 'projeto-teste.xyz',
        relativePath: 'assets/extras/projeto-teste.xyz',
        buffer: Buffer.from('CUSTOM_BINARY_DATA'),
      });
      expect(custom.kind).toBe('other');
      expect(custom.inlineSafe).toBe(false);

      // Verify streaming prepare/finalize + auto-match helpers
      const matched = inferNodeIdForAssetPath('assets/criativos/n-meta_extra.png', imported.funnel);
      expect(matched.nodeId).toBe('n-meta');
      const target = prepareFunnelAssetTarget(importedFunnelId, 'n-meta_streamed.txt');
      const streamData = Buffer.from('STREAMED_CONTENT');
      fs.writeFileSync(target.targetPath, streamData);
      const finalized = finalizeFunnelAssetFile({
        funnelId: importedFunnelId,
        target,
        sizeBytes: streamData.length,
        nodeId: matched.nodeId,
        relativePath: 'assets/criativos/n-meta_streamed.txt',
      });
      expect(finalized.sizeBytes).toBe(streamData.length);
      expect(finalized.nodeId).toBe('n-meta');

      // HTML asset must be stored as non-inlineSafe with text preview available
      const allAssets = listFunnelAssets(importedFunnelId);
      const htmlAsset = allAssets.find((a) => a.ext === '.html');
      expect(htmlAsset).toBeDefined();
      expect(htmlAsset!.inlineSafe).toBe(false);
      const preview = readFunnelAssetTextPreview(importedFunnelId, htmlAsset!.id);
      expect(preview).toBeTruthy();
      expect(preview!.content).toContain('<!doctype html>');

      // Export package ZIP and confirm it contains funnel.json without leads/events PII
      const exported = await exportFunnelPackageZip(importedFunnelId);
      expect(exported).not.toBeNull();
      const exZip = await JSZip.loadAsync(exported!.buffer);
      const funnelJsonText = await exZip.file('funnel.json')!.async('string');
      const funnelJson = JSON.parse(funnelJsonText) as Record<string, unknown>;
      expect(funnelJson.leads).toBeUndefined();
      expect(funnelJson.recentEvents).toBeUndefined();
      expect(exZip.file('assets-manifest.json')).toBeTruthy();
    } finally {
      if (importedFunnelId) {
        const assets = listFunnelAssets(importedFunnelId);
        for (const a of assets) {
          deleteFunnelAsset(importedFunnelId, a.id);
        }
        await deleteFunnel(importedFunnelId);
        const assetDir = path.resolve(process.cwd(), 'data', 'funnel-assets', importedFunnelId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80));
        if (fs.existsSync(assetDir)) {
          fs.rmSync(assetDir, { recursive: true, force: true });
        }
      }
      const postBrain = getBrainState();
      for (const item of postBrain.items) {
        if (!preItemIds.has(item.id)) deleteBrainItem(item.id);
      }
      for (const task of postBrain.tasks) {
        if (!preTaskIds.has(task.id)) deleteBrainTask(task.id);
      }
    }
  });

  it('exposes expanded safe limits and imports >250 files without silent truncation', async () => {
    expect(MAX_PACKAGE_FILES).toBe(5000);
    expect(MAX_SINGLE_ASSET_BYTES).toBe(250 * 1024 * 1024);
    expect(MAX_PACKAGE_TOTAL_BYTES).toBe(1024 * 1024 * 1024);
    expect(MAX_ZIP_UPLOAD_BYTES).toBe(1024 * 1024 * 1024);

    let importedFunnelId: string | null = null;
    try {
      const zip = new JSZip();
      zip.file(
        'funnel.json',
        JSON.stringify({
          name: 'Teste 300 Arquivos',
          nodes: [
            { id: 'n-meta', type: 'meta_ads', category: 'traffic', label: 'Meta', x: 0, y: 0 },
          ],
          edges: [],
        }),
      );
      for (let i = 1; i <= 299; i += 1) {
        zip.file(`assets/lote/item-${i}.txt`, `conteudo-${i}`);
      }
      const zipBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'STORE' });
      const result = await importFunnelPackageZip(zipBuf);
      importedFunnelId = result.funnel.id;
      expect(result.assetsImported.length).toBe(299);
      expect(result.skippedFiles.length).toBe(0);
    } finally {
      if (importedFunnelId) {
        for (const a of listFunnelAssets(importedFunnelId)) {
          deleteFunnelAsset(importedFunnelId, a.id);
        }
        await deleteFunnel(importedFunnelId);
        const assetDir = path.resolve(
          process.cwd(),
          'data',
          'funnel-assets',
          importedFunnelId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80),
        );
        if (fs.existsSync(assetDir)) {
          fs.rmSync(assetDir, { recursive: true, force: true });
        }
      }
    }
  });
});
