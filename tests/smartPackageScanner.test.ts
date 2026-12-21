import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { scanSmartZipFile } from '../src/lib/smartPackageScanner.ts';

async function zipToFile(zip: JSZip, name: string): Promise<File> {
  const buf = await zip.generateAsync({ type: 'arraybuffer' });
  return new File([buf], name, { type: 'application/zip' });
}

describe('smartPackageScanner', () => {
  it('detects a single funnel wrapped inside nested folders and ignores junk', async () => {
    const zip = new JSZip();
    zip.file('__MACOSX/._funnel.json', 'junk');
    zip.file('meu-funil/.DS_Store', 'junk');
    zip.file(
      'meu-funil/funnel.json',
      JSON.stringify({
        name: 'Funil Principal',
        nodes: [{ id: 'n1', label: 'Anúncio Meta', type: 'meta_ads', x: 0, y: 0 }],
        edges: [],
      }),
    );
    zip.file('meu-funil/assets/criativo.png', new Uint8Array([137, 80, 78, 71]));

    const file = await zipToFile(zip, 'meu-funil.zip');
    const result = await scanSmartZipFile(file);

    expect(result.kind).toBe('single');
    expect(result.packages).toHaveLength(1);
    expect(result.packages[0].name).toBe('Funil Principal');
    expect(result.packages[0].assets.length).toBeGreaterThanOrEqual(1);
    expect(result.error).toBeUndefined();
  });

  it('expands multi-layer master zip with nested pacotes/*.zip and MANIFESTO-V6.json', async () => {
    const rootZip = new JSZip();
    rootZip.file(
      'funnel.json',
      JSON.stringify({
        id: 'macro-id',
        name: 'Mapa Macro',
        nodes: [{ id: 'n-topo', label: 'Topo de Funil', type: 'meta_ads', x: 0, y: 0 }],
        edges: [],
      }),
    );
    rootZip.file('assets/capa-macro.png', new Uint8Array([1, 2, 3, 4]));
    const rootZipBytes = await rootZip.generateAsync({ type: 'uint8array' });

    const childZip = new JSZip();
    childZip.file(
      'funnel.json',
      JSON.stringify({
        id: 'sub-aquisicao',
        name: 'Subfunil Aquisição',
        nodes: [{ id: 's1', label: 'LP Captura', type: 'landing_page', x: 0, y: 0 }],
        edges: [],
      }),
    );
    childZip.file('assets/lp.html', '<html><body>LP</body></html>');
    const childZipBytes = await childZip.generateAsync({ type: 'uint8array' });

    const master = new JSZip();
    master.file('vektor-v6-camadas/pacotes/01-macro.zip', rootZipBytes);
    master.file('vektor-v6-camadas/pacotes/02-aquisicao.zip', childZipBytes);
    master.file('vektor-v6-camadas/prints/visao-geral.png', new Uint8Array([9, 8, 7]));
    master.file('vektor-v6-camadas/README-IMPORTACAO-V6.md', '# README');
    master.file('vektor-v6-camadas/gerar-pacote-v6.py', 'print("ok")');
    master.file(
      'vektor-v6-camadas/MANIFESTO-V6.json',
      JSON.stringify({
        title: 'AuHappy V6 Camadas',
        links: [
          {
            parentFunnelId: 'macro-id',
            parentNodeId: 'n-topo',
            childFunnelId: 'sub-aquisicao',
          },
        ],
      }),
    );

    const file = await zipToFile(master, 'auhappy-vektor-v6-camadas.zip');
    const result = await scanSmartZipFile(file);

    expect(result.kind).toBe('multi_layer');
    expect(result.packages).toHaveLength(2);
    expect(result.packages.some((p) => p.name === 'Mapa Macro')).toBe(true);
    expect(result.packages.some((p) => p.name === 'Subfunil Aquisição')).toBe(true);
    expect(result.manifestSummary?.linksFound).toBeGreaterThanOrEqual(1);
    expect(result.looseAssets.length).toBeGreaterThanOrEqual(1);
    expect(result.error).toBeUndefined();
  });

  it('falls back cleanly to assets_only when archive has no funnel.json', async () => {
    const zip = new JSZip();
    zip.file('criativos/banner-1.png', new Uint8Array([1, 2, 3]));
    zip.file('copy/roteiro.pdf', new Uint8Array([37, 80, 68, 70]));
    zip.file('paginas/index.html', '<html></html>');

    const file = await zipToFile(zip, 'so-assets.zip');
    const result = await scanSmartZipFile(file);

    expect(result.kind).toBe('assets_only');
    expect(result.packages).toHaveLength(0);
    expect(result.looseAssets).toHaveLength(3);
    expect(result.error).toBeUndefined();
  });

  it('unwraps funnel objects nested under { funnel: { nodes: [...] } }', async () => {
    const zip = new JSZip();
    zip.file(
      'exportacao.json',
      JSON.stringify({
        title: 'Funil Embrulhado',
        funnel: {
          nodes: [{ id: 'n1', label: 'Página Inicial', type: 'landing_page', x: 0, y: 0 }],
          edges: [],
        },
      }),
    );

    const file = await zipToFile(zip, 'embrulhado.zip');
    const result = await scanSmartZipFile(file);

    expect(result.kind).toBe('single');
    expect(result.packages).toHaveLength(1);
    expect(result.packages[0].name).toBe('Funil Embrulhado');
    expect(result.packages[0].nodesCount).toBe(1);
  });
});
