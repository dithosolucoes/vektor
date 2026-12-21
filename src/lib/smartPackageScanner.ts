import JSZip from 'jszip';

export interface DiscoveredAssetSource {
  relativePath: string;
  displayName: string;
  sizeBytes: number;
  resolveFile: () => Promise<File | null>;
}

export interface DiscoveredFunnelPackage {
  key: string;
  sourceLabel: string;
  rootPrefix: string;
  funnelJson: Record<string, unknown>;
  name: string;
  nodesCount: number;
  edgesCount: number;
  brainItems?: unknown;
  brainTasks?: unknown;
  assets: DiscoveredAssetSource[];
  declaredParentKey?: string;
  declaredParentNodeId?: string;
  declaredId?: string;
  orderIndex: number;
  isLikelyRoot: boolean;
}

export interface SmartScanResult {
  kind: 'single' | 'multi_layer' | 'assets_only';
  sourceLabel: string;
  totalFiles: number;
  totalBytes: number;
  kindCounts: Record<string, number>;
  manifestSummary?: {
    fileName: string;
    title?: string;
    linksFound: number;
  };
  packages: DiscoveredFunnelPackage[];
  looseAssets: DiscoveredAssetSource[];
  warnings: string[];
  error?: string;
}

interface RawDiscoveredFile {
  virtualPath: string;
  displayName: string;
  sizeBytes: number;
  readText: () => Promise<string>;
  readFile: () => Promise<File | null>;
}

const MAX_NESTED_ZIP_DEPTH = 2;
const MAX_TOTAL_VIRTUAL_FILES = 6000;
const SKIP_JSON_BASENAMES = new Set([
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'assets-manifest.json',
  'items.json',
  'tasks.json',
]);

function isJunkPath(p: string): boolean {
  const norm = p.replace(/\\/g, '/').toLowerCase();
  const base = norm.split('/').pop() || '';
  return (
    !norm ||
    norm.startsWith('__macosx/') ||
    norm.includes('/__macosx/') ||
    base === '.ds_store' ||
    base === 'thumbs.db' ||
    base.startsWith('._')
  );
}

function normalizePath(p: string): string {
  return p
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .split('/')
    .filter((s) => s && s !== '.' && s !== '..')
    .join('/');
}

function getDirName(p: string): string {
  const idx = p.lastIndexOf('/');
  return idx >= 0 ? p.slice(0, idx) : '';
}

function getBaseName(p: string): string {
  const idx = p.lastIndexOf('/');
  return idx >= 0 ? p.slice(idx + 1) : p;
}

function slugKey(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function quickAssetKind(name: string): string {
  const lower = name.toLowerCase();
  if (/\.(png|jpg|jpeg|webp|gif|bmp|avif|svg|psd|fig|sketch)$/.test(lower)) return 'Imagens';
  if (/\.(mp4|webm|mov|m4v|ogv|avi|mkv)$/.test(lower)) return 'Vídeos';
  if (/\.(mp3|wav|m4a|ogg|oga|aac|flac)$/.test(lower)) return 'Áudios';
  if (/\.(html|htm)$/.test(lower)) return 'Páginas HTML';
  if (/\.pdf$/.test(lower)) return 'PDFs';
  if (/\.(md|txt|json|csv|css|js|ts|py|xml)$/.test(lower)) return 'Copy/Texto';
  return 'Outros';
}

function unwrapFunnelCandidate(obj: unknown): Record<string, unknown> | null {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const rec = obj as Record<string, unknown>;
  if (Array.isArray(rec.nodes) && rec.nodes.length > 0 && typeof rec.nodes[0] === 'object' && rec.nodes[0] !== null) {
    return rec;
  }
  for (const key of ['funnel', 'data', 'graph', 'payload', 'map']) {
    const inner = rec[key];
    if (inner && typeof inner === 'object' && !Array.isArray(inner)) {
      const innerRec = inner as Record<string, unknown>;
      if (Array.isArray(innerRec.nodes) && innerRec.nodes.length > 0 && typeof innerRec.nodes[0] === 'object' && innerRec.nodes[0] !== null) {
        return {
          ...innerRec,
          name: innerRec.name ?? rec.name ?? rec.title,
          id: innerRec.id ?? rec.id,
        };
      }
    }
  }
  return null;
}

function looksLikeManifestFilename(base: string): boolean {
  const low = base.toLowerCase();
  return low.endsWith('.json') && (low.includes('manifest') || low.includes('camada') || low.includes('indice') || low.includes('index'));
}

function extractLayerHintsFromManifest(obj: unknown): {
  title?: string;
  parentByKey: Map<string, { parentRef: string; parentNodeId?: string; order?: number }>;
  linksFound: number;
} {
  const parentByKey = new Map<string, { parentRef: string; parentNodeId?: string; order?: number }>();
  let title: string | undefined;
  let linksFound = 0;

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { title, parentByKey, linksFound };
  }
  const root = obj as Record<string, unknown>;
  if (typeof root.name === 'string') title = root.name;
  else if (typeof root.title === 'string') title = root.title;
  else if (typeof root.titulo === 'string') title = root.titulo;

  const visitEntry = (raw: unknown, idx: number, fallbackParent?: string) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return;
    const rec = raw as Record<string, unknown>;
    const rawId =
      (typeof rec.id === 'string' && rec.id) ||
      (typeof rec.funnelId === 'string' && rec.funnelId) ||
      (typeof rec.slug === 'string' && rec.slug) ||
      (typeof rec.package === 'string' && rec.package) ||
      (typeof rec.pacote === 'string' && rec.pacote) ||
      (typeof rec.file === 'string' && rec.file) ||
      (typeof rec.arquivo === 'string' && rec.arquivo) ||
      (typeof rec.name === 'string' && rec.name) ||
      (typeof rec.nome === 'string' && rec.nome) ||
      '';
    const rawParent =
      (typeof rec.parentFunnelId === 'string' && rec.parentFunnelId) ||
      (typeof rec.parentId === 'string' && rec.parentId) ||
      (typeof rec.parentSlug === 'string' && rec.parentSlug) ||
      (typeof rec.parentPackage === 'string' && rec.parentPackage) ||
      (typeof rec.parent === 'string' && rec.parent) ||
      (typeof rec.pai === 'string' && rec.pai) ||
      (typeof rec.parent_id === 'string' && rec.parent_id) ||
      fallbackParent ||
      '';
    const parentNodeId =
      (typeof rec.parentNodeId === 'string' && rec.parentNodeId) ||
      (typeof rec.nodeId === 'string' && rec.nodeId) ||
      (typeof rec.parent_node_id === 'string' && rec.parent_node_id) ||
      (typeof rec.etapaPai === 'string' && rec.etapaPai) ||
      undefined;

    const cleanKey = slugKey(getBaseName(rawId).replace(/\.zip$|\.json$/i, ''));
    const cleanParent = slugKey(getBaseName(rawParent).replace(/\.zip$|\.json$/i, ''));
    if (cleanKey && cleanParent && cleanKey !== cleanParent) {
      parentByKey.set(cleanKey, { parentRef: cleanParent, parentNodeId, order: idx });
      linksFound += 1;
    }

    // Recurse into common nested arrays
    for (const arrKey of ['children', 'subfunnels', 'subfunis', 'filhos', 'camadas', 'layers', 'packages', 'pacotes', 'funnels', 'funis']) {
      const val = rec[arrKey];
      if (Array.isArray(val)) {
        val.forEach((child, ci) => visitEntry(child, ci, cleanKey || fallbackParent));
      }
    }
  };

  for (const arrKey of ['links', 'relations', 'relacoes', 'ligacoes', 'edges', 'connections', 'packages', 'pacotes', 'camadas', 'layers', 'funnels', 'funis', 'subfunnels', 'subfunis']) {
    const val = root[arrKey];
    if (Array.isArray(val)) {
      val.forEach((entry, idx) => {
        if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
          const r = entry as Record<string, unknown>;
          // Support { from/parent/source, to/child/target } link tables
          const from = r.from ?? r.parent ?? r.source ?? r.pai ?? r.parentId ?? r.parentFunnelId;
          const to = r.to ?? r.child ?? r.target ?? r.filho ?? r.childId ?? r.childFunnelId;
          if (typeof from === 'string' && typeof to === 'string') {
            const pRef = slugKey(getBaseName(from).replace(/\.zip$|\.json$/i, ''));
            const cRef = slugKey(getBaseName(to).replace(/\.zip$|\.json$/i, ''));
            if (pRef && cRef && pRef !== cRef) {
              parentByKey.set(cRef, {
                parentRef: pRef,
                parentNodeId:
                  (typeof r.parentNodeId === 'string' && r.parentNodeId) ||
                  (typeof r.nodeId === 'string' && r.nodeId) ||
                  (typeof r.fromNodeId === 'string' && r.fromNodeId) ||
                  undefined,
                order: idx,
              });
              linksFound += 1;
            }
            return;
          }
        }
        visitEntry(entry, idx);
      });
    }
  }

  return { title, parentByKey, linksFound };
}

async function expandZipToRawFiles(
  zip: JSZip,
  prefix: string,
  depth: number,
  out: RawDiscoveredFile[],
  warnings: string[],
): Promise<void> {
  const names = Object.keys(zip.files);
  for (const rawName of names) {
    if (out.length >= MAX_TOTAL_VIRTUAL_FILES) {
      if (!warnings.some((w) => w.includes('limite de'))) {
        warnings.push(`O pacote atingiu o limite de leitura de ${MAX_TOTAL_VIRTUAL_FILES} arquivos internos.`);
      }
      break;
    }
    const obj = zip.files[rawName];
    if (obj.dir || isJunkPath(rawName)) continue;
    const cleanRel = normalizePath(rawName);
    if (!cleanRel) continue;
    const fullVirtualPath = prefix ? `${prefix}/${cleanRel}` : cleanRel;
    const base = getBaseName(cleanRel);

    // Recursively inspect nested .zip archives (e.g. pacotes/macro.zip, pacotes/fase-1.zip)
    if (base.toLowerCase().endsWith('.zip') && depth < MAX_NESTED_ZIP_DEPTH) {
      try {
        const innerBlob = await obj.async('blob');
        const innerZip = await JSZip.loadAsync(innerBlob);
        const folderBase = fullVirtualPath.replace(/\.zip$/i, '');
        await expandZipToRawFiles(innerZip, folderBase, depth + 1, out, warnings);
        continue;
      } catch {
        warnings.push(`Não foi possível abrir o .zip interno "${cleanRel}" (mantido como arquivo comum).`);
      }
    }

    let cachedSize: number | null = null;
    const metaData = obj as unknown as { _data?: { uncompressedSize?: number } };
    if (typeof metaData._data?.uncompressedSize === 'number') {
      cachedSize = metaData._data.uncompressedSize;
    }

    out.push({
      virtualPath: fullVirtualPath,
      displayName: base,
      sizeBytes: cachedSize ?? 0,
      readText: () => obj.async('text'),
      readFile: async () => {
        const blob = await obj.async('blob');
        if (blob.size === 0) return null;
        return new File([blob], base, { type: blob.type || 'application/octet-stream' });
      },
    });
  }
}

async function expandFolderToRawFiles(
  fileList: FileList,
  out: RawDiscoveredFile[],
  warnings: string[],
): Promise<{ rootName: string; totalBytes: number }> {
  const arr = Array.from(fileList);
  const rootName = ((arr[0] as File & { webkitRelativePath?: string })?.webkitRelativePath || 'pasta').split('/')[0];
  let totalBytes = 0;

  for (const f of arr) {
    if (out.length >= MAX_TOTAL_VIRTUAL_FILES) {
      if (!warnings.some((w) => w.includes('limite de'))) {
        warnings.push(`A pasta atingiu o limite de leitura de ${MAX_TOTAL_VIRTUAL_FILES} arquivos.`);
      }
      break;
    }
    const relRaw = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
    if (isJunkPath(relRaw)) continue;
    const cleanRel = normalizePath(relRaw);
    if (!cleanRel) continue;
    totalBytes += f.size;

    // Also unpack nested .zip files inside a selected folder (e.g. auhappy-vektor-v6-camadas/pacotes/*.zip)!
    if (f.name.toLowerCase().endsWith('.zip')) {
      try {
        const innerZip = await JSZip.loadAsync(f);
        const folderBase = cleanRel.replace(/\.zip$/i, '');
        await expandZipToRawFiles(innerZip, folderBase, 1, out, warnings);
        continue;
      } catch {
        warnings.push(`Não foi possível abrir o .zip interno "${cleanRel}" (mantido como arquivo comum).`);
      }
    }

    out.push({
      virtualPath: cleanRel,
      displayName: f.name,
      sizeBytes: f.size,
      readText: () => f.text(),
      readFile: async () => (f.size > 0 ? f : null),
    });
  }

  return { rootName, totalBytes };
}

async function analyzeRawFiles(
  rawFiles: RawDiscoveredFile[],
  sourceLabel: string,
  totalBytes: number,
  warnings: string[],
): Promise<SmartScanResult> {
  if (rawFiles.length === 0) {
    return {
      kind: 'assets_only',
      sourceLabel,
      totalFiles: 0,
      totalBytes: 0,
      kindCounts: {},
      packages: [],
      looseAssets: [],
      warnings,
      error: 'O pacote está vazio.',
    };
  }

  // Strip a single common outer folder prefix if every file lives inside it
  const firstSegs = new Set(rawFiles.map((f) => f.virtualPath.split('/')[0]));
  const files =
    firstSegs.size === 1 && rawFiles.every((f) => f.virtualPath.includes('/'))
      ? rawFiles.map((f) => ({
          ...f,
          virtualPath: f.virtualPath.slice(f.virtualPath.indexOf('/') + 1),
        }))
      : rawFiles;

  const kindCounts: Record<string, number> = {};
  for (const f of files) {
    const k = quickAssetKind(f.virtualPath);
    kindCounts[k] = (kindCounts[k] ?? 0) + 1;
  }

  // 1. Discover ALL funnel JSONs and ALL manifest hint JSONs anywhere in the archive
  interface FunnelCandidate {
    file: RawDiscoveredFile;
    dir: string;
    parsed: Record<string, unknown>;
    priority: number;
  }

  const funnelCandidates: FunnelCandidate[] = [];
  let manifestSummary: SmartScanResult['manifestSummary'];
  const combinedManifestParents = new Map<string, { parentRef: string; parentNodeId?: string; order?: number }>();

  for (const f of files) {
    const base = getBaseName(f.virtualPath);
    const lowBase = base.toLowerCase();
    const lowPath = f.virtualPath.toLowerCase();
    if (!lowBase.endsWith('.json')) continue;
    if (SKIP_JSON_BASENAMES.has(lowBase)) continue;
    if (lowPath.includes('/brain/') || lowPath.startsWith('brain/')) continue;
    if (f.sizeBytes > 8 * 1024 * 1024) continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(await f.readText());
    } catch {
      continue;
    }

    const unwrappedFunnel = unwrapFunnelCandidate(parsed);
    if (unwrappedFunnel) {
      const priority = lowBase === 'funnel.json' ? 3 : lowBase === 'manifest.json' ? 2 : 1;
      funnelCandidates.push({
        file: f,
        dir: getDirName(f.virtualPath),
        parsed: unwrappedFunnel,
        priority,
      });
    } else if (looksLikeManifestFilename(base)) {
      const hints = extractLayerHintsFromManifest(parsed);
      if (hints.linksFound > 0 || !manifestSummary) {
        manifestSummary = {
          fileName: base,
          title: hints.title,
          linksFound: (manifestSummary?.linksFound ?? 0) + hints.linksFound,
        };
      }
      for (const [k, v] of hints.parentByKey) {
        combinedManifestParents.set(k, v);
      }
    }
  }

  // Deduplicate if the same directory has both funnel.json and another JSON with nodes (keep highest priority)
  const chosenByDir = new Map<string, FunnelCandidate>();
  for (const c of funnelCandidates) {
    const prev = chosenByDir.get(c.dir);
    if (!prev || c.priority > prev.priority) {
      chosenByDir.set(c.dir, c);
    }
  }
  const chosenCandidates = Array.from(chosenByDir.values()).sort((a, b) =>
    a.file.virtualPath.localeCompare(b.file.virtualPath, 'pt-BR'),
  );

  // If NO funnel JSON was found anywhere, return graceful assets_only mode!
  if (chosenCandidates.length === 0) {
    const looseAssets: DiscoveredAssetSource[] = files.map((f) => ({
      relativePath: f.virtualPath,
      displayName: f.displayName,
      sizeBytes: f.sizeBytes,
      resolveFile: f.readFile,
    }));
    return {
      kind: 'assets_only',
      sourceLabel,
      totalFiles: files.length,
      totalBytes,
      kindCounts,
      manifestSummary,
      packages: [],
      looseAssets,
      warnings,
    };
  }

  // 2. Build DiscoveredFunnelPackage entries
  const packages: DiscoveredFunnelPackage[] = chosenCandidates.map((cand, idx) => {
    const dirSlug = slugKey(getBaseName(cand.dir) || '');
    const declaredId = typeof cand.parsed.id === 'string' && cand.parsed.id.trim()
      ? cand.parsed.id.trim()
      : undefined;
    const name = typeof cand.parsed.name === 'string' && cand.parsed.name.trim()
      ? cand.parsed.name.trim()
      : getBaseName(cand.dir) || `Funil ${idx + 1}`;
    const nameSlug = slugKey(name);
    const key = declaredId ? slugKey(declaredId) : dirSlug || nameSlug || `funil-${idx + 1}`;
    const isLikelyRoot =
      cand.dir === '' ||
      /\b(macro|raiz|root|master|geral|principal|overview|00)\b/i.test(`${cand.dir} ${name}`);

    const declaredParentKey =
      typeof cand.parsed.parentFunnelId === 'string' && cand.parsed.parentFunnelId.trim()
        ? slugKey(cand.parsed.parentFunnelId.trim())
        : undefined;
    const declaredParentNodeId =
      typeof cand.parsed.parentNodeId === 'string' && cand.parsed.parentNodeId.trim()
        ? cand.parsed.parentNodeId.trim()
        : undefined;

    return {
      key,
      sourceLabel: cand.dir || cand.file.displayName,
      rootPrefix: cand.dir,
      funnelJson: cand.parsed,
      name,
      nodesCount: Array.isArray(cand.parsed.nodes) ? cand.parsed.nodes.length : 0,
      edgesCount: Array.isArray(cand.parsed.edges) ? cand.parsed.edges.length : 0,
      assets: [],
      declaredId,
      declaredParentKey,
      declaredParentNodeId,
      orderIndex: idx,
      isLikelyRoot,
    };
  });

  // Match manifest parent/child hints against discovered packages
  const pkgLookup = new Map<string, DiscoveredFunnelPackage>();
  for (const p of packages) {
    pkgLookup.set(p.key, p);
    if (p.declaredId) pkgLookup.set(slugKey(p.declaredId), p);
    pkgLookup.set(slugKey(p.name), p);
    if (p.rootPrefix) pkgLookup.set(slugKey(getBaseName(p.rootPrefix)), p);
  }
  for (const p of packages) {
    if (p.declaredParentKey) continue;
    const candidates = [p.key, p.declaredId ? slugKey(p.declaredId) : '', slugKey(p.name), slugKey(getBaseName(p.rootPrefix))].filter(Boolean);
    for (const cKey of candidates) {
      const hint = combinedManifestParents.get(cKey);
      if (hint) {
        const parentPkg = pkgLookup.get(hint.parentRef);
        if (parentPkg && parentPkg !== p) {
          p.declaredParentKey = parentPkg.key;
          p.declaredParentNodeId = hint.parentNodeId;
          if (typeof hint.order === 'number') p.orderIndex = hint.order;
          break;
        }
      }
    }
  }

  // Sort roots first so parent funnels are created before children
  packages.sort((a, b) => {
    if (a.isLikelyRoot !== b.isLikelyRoot) return a.isLikelyRoot ? -1 : 1;
    return a.orderIndex - b.orderIndex;
  });

  // 3. Assign every remaining file to the deepest matching package directory (or looseAssets)
  const funnelJsonPaths = new Set(chosenCandidates.map((c) => c.file.virtualPath));
  const sortedByDepth = [...packages].sort((a, b) => b.rootPrefix.length - a.rootPrefix.length);
  const looseAssets: DiscoveredAssetSource[] = [];

  for (const f of files) {
    if (funnelJsonPaths.has(f.virtualPath)) continue;
    const lowBase = getBaseName(f.virtualPath).toLowerCase();
    if (lowBase === 'readme.md' || lowBase.endsWith('.ds_store')) continue;

    // Find owning package by longest matching rootPrefix
    const owner = sortedByDepth.find(
      (pkg) => pkg.rootPrefix === '' || f.virtualPath.startsWith(`${pkg.rootPrefix}/`),
    );

    if (owner) {
      const relInsidePkg = owner.rootPrefix
        ? f.virtualPath.slice(owner.rootPrefix.length + 1)
        : f.virtualPath;
      const lowInside = relInsidePkg.toLowerCase();

      if (lowInside === 'brain/items.json') {
        try {
          owner.brainItems = JSON.parse(await f.readText());
        } catch {
          warnings.push(`${relInsidePkg} (JSON inválido)`);
        }
        continue;
      }
      if (lowInside === 'brain/tasks.json') {
        try {
          owner.brainTasks = JSON.parse(await f.readText());
        } catch {
          warnings.push(`${relInsidePkg} (JSON inválido)`);
        }
        continue;
      }

      // Skip huge script/python helper files only? No — keep everything in Acervo so nothing is silently lost!
      owner.assets.push({
        relativePath: relInsidePkg,
        displayName: f.displayName,
        sizeBytes: f.sizeBytes,
        resolveFile: f.readFile,
      });
    } else {
      looseAssets.push({
        relativePath: f.virtualPath,
        displayName: f.displayName,
        sizeBytes: f.sizeBytes,
        resolveFile: f.readFile,
      });
    }
  }

  return {
    kind: packages.length === 1 ? 'single' : 'multi_layer',
    sourceLabel,
    totalFiles: files.length,
    totalBytes,
    kindCounts,
    manifestSummary,
    packages,
    looseAssets,
    warnings,
  };
}

export async function scanSmartZipFile(file: File): Promise<SmartScanResult> {
  const warnings: string[] = [];
  const rawFiles: RawDiscoveredFile[] = [];
  const zip = await JSZip.loadAsync(file);
  await expandZipToRawFiles(zip, '', 0, rawFiles, warnings);
  return analyzeRawFiles(rawFiles, file.name, file.size, warnings);
}

export async function scanSmartFolderList(fileList: FileList): Promise<SmartScanResult> {
  const warnings: string[] = [];
  const rawFiles: RawDiscoveredFile[] = [];
  const { rootName, totalBytes } = await expandFolderToRawFiles(fileList, rawFiles, warnings);
  return analyzeRawFiles(rawFiles, `Pasta "${rootName}"`, totalBytes, warnings);
}
