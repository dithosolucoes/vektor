import crypto from 'node:crypto';
import type {
  BrandPlaybookRecord,
  BrandRecord,
  CompanyRecord,
  Funnel,
  ProductRecord,
  ValueLadderRole,
} from '../shared/types.ts';
import { getFunnel, saveFunnel } from './store.ts';
import { getPrisma, readFileStore, writeFileStore } from './storeRuntime.ts';
import { buildSeedEnterpriseData } from './storeSeed.ts';

export async function listEnterpriseCatalog(): Promise<{
  companies: CompanyRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
}> {
  const prisma = getPrisma();
  if (prisma) {
    const [compRows, brandRows, prodRows] = await Promise.all([
      prisma.company.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.brand.findMany({ orderBy: { createdAt: 'asc' } }),
      prisma.product.findMany({ orderBy: { createdAt: 'asc' } }),
    ]);

    if (compRows.length === 0 && brandRows.length === 0 && prodRows.length === 0) {
      const seed = buildSeedEnterpriseData();
      for (const c of seed.companies) {
        await prisma.company.create({
          data: {
            id: c.id,
            name: c.name,
            segment: c.segment ?? null,
            cnpj: c.cnpj ?? null,
            website: c.website ?? null,
            color: c.color ?? null,
            ownerRoster: (c.ownerRoster ?? null) as unknown as object,
            createdAt: new Date(c.createdAt),
            updatedAt: new Date(c.updatedAt),
          },
        });
      }
      for (const b of seed.brands) {
        await prisma.brand.create({
          data: {
            id: b.id,
            companyId: b.companyId,
            name: b.name,
            positioning: b.positioning ?? null,
            toneOfVoice: b.toneOfVoice ?? null,
            website: b.website ?? null,
            ownerRoster: (b.ownerRoster ?? null) as unknown as object,
            playbooks: (b.playbooks ?? null) as unknown as object,
            createdAt: new Date(b.createdAt),
            updatedAt: new Date(b.updatedAt),
          },
        });
      }
      for (const p of seed.products) {
        await prisma.product.create({
          data: {
            id: p.id,
            companyId: p.companyId,
            brandId: p.brandId,
            name: p.name,
            role: p.role,
            avgTicket: p.avgTicket,
            unitCost: p.unitCost ?? null,
            platform: p.platform ?? null,
            checkoutUrl: p.checkoutUrl ?? null,
            description: p.description ?? null,
            status: p.status,
            createdAt: new Date(p.createdAt),
            updatedAt: new Date(p.updatedAt),
          },
        });
      }
      return {
        companies: seed.companies,
        brands: seed.brands,
        products: seed.products,
      };
    }

    return {
      companies: compRows.map((c) => ({
        id: c.id,
        name: c.name,
        segment: c.segment ?? undefined,
        cnpj: c.cnpj ?? undefined,
        website: c.website ?? undefined,
        color: c.color ?? undefined,
        ownerRoster: Array.isArray(c.ownerRoster) ? (c.ownerRoster as string[]) : undefined,
        childFunnelId: c.childFunnelId ?? undefined,
        createdAt: c.createdAt.toISOString(),
        updatedAt: c.updatedAt.toISOString(),
      })),
      brands: brandRows.map((b) => ({
        id: b.id,
        companyId: b.companyId,
        name: b.name,
        positioning: b.positioning ?? undefined,
        toneOfVoice: b.toneOfVoice ?? undefined,
        website: b.website ?? undefined,
        ownerRoster: Array.isArray(b.ownerRoster) ? (b.ownerRoster as string[]) : undefined,
        playbooks: Array.isArray(b.playbooks) ? (b.playbooks as unknown as BrandPlaybookRecord[]) : undefined,
        childFunnelId: b.childFunnelId ?? undefined,
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
      })),
      products: prodRows.map((p) => ({
        id: p.id,
        companyId: p.companyId,
        brandId: p.brandId,
        name: p.name,
        role: (p.role as ValueLadderRole) || 'core',
        avgTicket: p.avgTicket,
        unitCost: p.unitCost ?? undefined,
        platform: p.platform ?? undefined,
        checkoutUrl: p.checkoutUrl ?? undefined,
        description: p.description ?? undefined,
        status: (p.status as ProductRecord['status']) || 'ativo',
        childFunnelId: p.childFunnelId ?? undefined,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      })),
    };
  }

  const store = readFileStore();
  return {
    companies: [...store.companies],
    brands: [...store.brands],
    products: [...store.products],
  };
}

export async function createCompany(input: {
  name: string;
  segment?: string;
  cnpj?: string;
  website?: string;
  color?: string;
  ownerRoster?: string[];
}): Promise<CompanyRecord> {
  const now = new Date().toISOString();
  const company: CompanyRecord = {
    id: `comp-${crypto.randomBytes(4).toString('hex')}`,
    name: input.name.trim() || 'Nova Empresa',
    segment: input.segment?.trim() || undefined,
    cnpj: input.cnpj?.trim() || undefined,
    website: input.website?.trim() || undefined,
    color: input.color?.trim() || '#2563EB',
    ownerRoster: input.ownerRoster?.filter((s) => s.trim()) ?? undefined,
    createdAt: now,
    updatedAt: now,
  };

  const prisma = getPrisma();
  if (prisma) {
    await prisma.company.create({
      data: {
        id: company.id,
        name: company.name,
        segment: company.segment ?? null,
        cnpj: company.cnpj ?? null,
        website: company.website ?? null,
        color: company.color ?? null,
        ownerRoster: (company.ownerRoster ?? null) as unknown as object,
        createdAt: new Date(now),
        updatedAt: new Date(now),
      },
    });
    return company;
  }

  const store = readFileStore();
  store.companies.push(company);
  writeFileStore(store);
  return company;
}

export async function updateCompany(
  id: string,
  patch: Partial<Omit<CompanyRecord, 'id' | 'createdAt'>>,
): Promise<CompanyRecord | null> {
  const now = new Date().toISOString();
  const prisma = getPrisma();
  if (prisma) {
    const existing = await prisma.company.findUnique({ where: { id } });
    if (!existing) return null;
    const row = await prisma.company.update({
      where: { id },
      data: {
        name: patch.name !== undefined ? patch.name.trim() : existing.name,
        segment: patch.segment !== undefined ? patch.segment || null : existing.segment,
        cnpj: patch.cnpj !== undefined ? patch.cnpj || null : existing.cnpj,
        website: patch.website !== undefined ? patch.website || null : existing.website,
        color: patch.color !== undefined ? patch.color || null : existing.color,
        ownerRoster:
          patch.ownerRoster !== undefined
            ? (patch.ownerRoster as unknown as object)
            : (existing.ownerRoster ?? undefined),
        childFunnelId:
          'childFunnelId' in patch ? patch.childFunnelId || null : existing.childFunnelId,
        updatedAt: new Date(now),
      },
    });
    return {
      id: row.id,
      name: row.name,
      segment: row.segment ?? undefined,
      cnpj: row.cnpj ?? undefined,
      website: row.website ?? undefined,
      color: row.color ?? undefined,
      ownerRoster: Array.isArray(row.ownerRoster) ? (row.ownerRoster as string[]) : undefined,
      childFunnelId: row.childFunnelId ?? undefined,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  const store = readFileStore();
  const idx = store.companies.findIndex((c) => c.id === id);
  if (idx < 0) return null;
  const updated: CompanyRecord = {
    ...store.companies[idx],
    ...patch,
    name: patch.name !== undefined ? patch.name.trim() || store.companies[idx].name : store.companies[idx].name,
    updatedAt: now,
  };
  store.companies[idx] = updated;
  writeFileStore(store);
  return updated;
}

export async function deleteCompany(id: string): Promise<boolean> {
  const prisma = getPrisma();
  if (prisma) {
    const removedProducts = await prisma.product.findMany({ where: { companyId: id }, select: { id: true } });
    const prodIds = new Set(removedProducts.map((p) => p.id));
    await prisma.funnel.updateMany({
      where: { companyId: id },
      data: { companyId: null, brandId: null },
    });
    if (prodIds.size > 0) {
      await prisma.funnelNode.updateMany({
        where: { productId: { in: Array.from(prodIds) } },
        data: { productId: null },
      });
    }
    const res = await prisma.company.deleteMany({ where: { id } });
    return res.count > 0;
  }

  const store = readFileStore();
  const prevLen = store.companies.length;
  if (!store.companies.some((c) => c.id === id)) return false;
  const removedProdIds = new Set(store.products.filter((p) => p.companyId === id).map((p) => p.id));
  store.companies = store.companies.filter((c) => c.id !== id);
  store.brands = store.brands.filter((b) => b.companyId !== id);
  store.products = store.products.filter((p) => p.companyId !== id);
  store.funnels = store.funnels.map((f) => ({
    ...f,
    companyId: f.companyId === id ? undefined : f.companyId,
    brandId: f.companyId === id ? undefined : f.brandId,
    nodes: f.nodes.map((n) => (n.productId && removedProdIds.has(n.productId) ? { ...n, productId: undefined } : n)),
  }));
  writeFileStore(store);
  return store.companies.length !== prevLen;
}

export async function createBrand(input: {
  companyId: string;
  name: string;
  positioning?: string;
  toneOfVoice?: string;
  website?: string;
  ownerRoster?: string[];
  playbooks?: BrandPlaybookRecord[];
}): Promise<BrandRecord> {
  const now = new Date().toISOString();
  const brand: BrandRecord = {
    id: `brd-${crypto.randomBytes(4).toString('hex')}`,
    companyId: input.companyId,
    name: input.name.trim() || 'Nova Marca',
    positioning: input.positioning?.trim() || undefined,
    toneOfVoice: input.toneOfVoice?.trim() || undefined,
    website: input.website?.trim() || undefined,
    ownerRoster: input.ownerRoster?.filter((s) => s.trim()) ?? undefined,
    playbooks: input.playbooks ?? [],
    createdAt: now,
    updatedAt: now,
  };

  const prisma = getPrisma();
  if (prisma) {
    await prisma.brand.create({
      data: {
        id: brand.id,
        companyId: brand.companyId,
        name: brand.name,
        positioning: brand.positioning ?? null,
        toneOfVoice: brand.toneOfVoice ?? null,
        website: brand.website ?? null,
        ownerRoster: (brand.ownerRoster ?? null) as unknown as object,
        playbooks: (brand.playbooks ?? null) as unknown as object,
        createdAt: new Date(now),
        updatedAt: new Date(now),
      },
    });
    return brand;
  }

  const store = readFileStore();
  if (!store.companies.some((c) => c.id === input.companyId)) {
    throw new Error('Empresa não encontrada.');
  }
  store.brands.push(brand);
  writeFileStore(store);
  return brand;
}

export async function updateBrand(
  id: string,
  patch: Partial<Omit<BrandRecord, 'id' | 'companyId' | 'createdAt'>>,
): Promise<BrandRecord | null> {
  const now = new Date().toISOString();
  const prisma = getPrisma();
  if (prisma) {
    const existing = await prisma.brand.findUnique({ where: { id } });
    if (!existing) return null;
    const row = await prisma.brand.update({
      where: { id },
      data: {
        name: patch.name !== undefined ? patch.name.trim() : existing.name,
        positioning: patch.positioning !== undefined ? patch.positioning || null : existing.positioning,
        toneOfVoice: patch.toneOfVoice !== undefined ? patch.toneOfVoice || null : existing.toneOfVoice,
        website: patch.website !== undefined ? patch.website || null : existing.website,
        ownerRoster:
          patch.ownerRoster !== undefined
            ? (patch.ownerRoster as unknown as object)
            : (existing.ownerRoster ?? undefined),
        playbooks:
          patch.playbooks !== undefined
            ? (patch.playbooks as unknown as object)
            : (existing.playbooks ?? undefined),
        childFunnelId:
          'childFunnelId' in patch ? patch.childFunnelId || null : existing.childFunnelId,
        updatedAt: new Date(now),
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      name: row.name,
      positioning: row.positioning ?? undefined,
      toneOfVoice: row.toneOfVoice ?? undefined,
      website: row.website ?? undefined,
      ownerRoster: Array.isArray(row.ownerRoster) ? (row.ownerRoster as string[]) : undefined,
      playbooks: Array.isArray(row.playbooks) ? (row.playbooks as unknown as BrandPlaybookRecord[]) : undefined,
      childFunnelId: row.childFunnelId ?? undefined,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  const store = readFileStore();
  const idx = store.brands.findIndex((b) => b.id === id);
  if (idx < 0) return null;
  const updated: BrandRecord = {
    ...store.brands[idx],
    ...patch,
    name: patch.name !== undefined ? patch.name.trim() || store.brands[idx].name : store.brands[idx].name,
    updatedAt: now,
  };
  store.brands[idx] = updated;
  writeFileStore(store);
  return updated;
}

export async function deleteBrand(id: string): Promise<boolean> {
  const prisma = getPrisma();
  if (prisma) {
    const removedProducts = await prisma.product.findMany({ where: { brandId: id }, select: { id: true } });
    const prodIds = new Set(removedProducts.map((p) => p.id));
    await prisma.funnel.updateMany({
      where: { brandId: id },
      data: { brandId: null },
    });
    if (prodIds.size > 0) {
      await prisma.funnelNode.updateMany({
        where: { productId: { in: Array.from(prodIds) } },
        data: { productId: null },
      });
    }
    const res = await prisma.brand.deleteMany({ where: { id } });
    return res.count > 0;
  }

  const store = readFileStore();
  if (!store.brands.some((b) => b.id === id)) return false;
  const removedProdIds = new Set(store.products.filter((p) => p.brandId === id).map((p) => p.id));
  store.brands = store.brands.filter((b) => b.id !== id);
  store.products = store.products.filter((p) => p.brandId !== id);
  store.funnels = store.funnels.map((f) => ({
    ...f,
    brandId: f.brandId === id ? undefined : f.brandId,
    nodes: f.nodes.map((n) => (n.productId && removedProdIds.has(n.productId) ? { ...n, productId: undefined } : n)),
  }));
  writeFileStore(store);
  return true;
}

export async function createProduct(input: {
  companyId?: string;
  brandId: string;
  name: string;
  role: ValueLadderRole;
  avgTicket: number;
  unitCost?: number;
  platform?: string;
  checkoutUrl?: string;
  description?: string;
  status?: ProductRecord['status'];
}): Promise<ProductRecord> {
  const now = new Date().toISOString();
  const catalog = await listEnterpriseCatalog();
  const brand = catalog.brands.find((b) => b.id === input.brandId);
  if (!brand) {
    throw new Error('Marca não encontrada para vincular este produto.');
  }

  const product: ProductRecord = {
    id: `prod-${crypto.randomBytes(4).toString('hex')}`,
    companyId: input.companyId || brand.companyId,
    brandId: brand.id,
    name: input.name.trim() || 'Novo Produto',
    role: input.role || 'core',
    avgTicket: Math.max(0, Number(input.avgTicket) || 0),
    unitCost: input.unitCost !== undefined ? Math.max(0, Number(input.unitCost) || 0) : undefined,
    platform: input.platform?.trim() || undefined,
    checkoutUrl: input.checkoutUrl?.trim() || undefined,
    description: input.description?.trim() || undefined,
    status: input.status ?? 'ativo',
    createdAt: now,
    updatedAt: now,
  };

  const prisma = getPrisma();
  if (prisma) {
    await prisma.product.create({
      data: {
        id: product.id,
        companyId: product.companyId,
        brandId: product.brandId,
        name: product.name,
        role: product.role,
        avgTicket: product.avgTicket,
        unitCost: product.unitCost ?? null,
        platform: product.platform ?? null,
        checkoutUrl: product.checkoutUrl ?? null,
        description: product.description ?? null,
        status: product.status,
        createdAt: new Date(now),
        updatedAt: new Date(now),
      },
    });
    return product;
  }

  const store = readFileStore();
  store.products.push(product);
  writeFileStore(store);
  return product;
}

export async function updateProduct(
  id: string,
  patch: Partial<Omit<ProductRecord, 'id' | 'companyId' | 'brandId' | 'createdAt'>>,
): Promise<ProductRecord | null> {
  const now = new Date().toISOString();
  const prisma = getPrisma();
  if (prisma) {
    const existing = await prisma.product.findUnique({ where: { id } });
    if (!existing) return null;
    const row = await prisma.product.update({
      where: { id },
      data: {
        name: patch.name !== undefined ? patch.name.trim() : existing.name,
        role: patch.role ?? existing.role,
        avgTicket: patch.avgTicket !== undefined ? Math.max(0, Number(patch.avgTicket) || 0) : existing.avgTicket,
        unitCost: patch.unitCost !== undefined ? patch.unitCost : existing.unitCost,
        platform: patch.platform !== undefined ? patch.platform || null : existing.platform,
        checkoutUrl: patch.checkoutUrl !== undefined ? patch.checkoutUrl || null : existing.checkoutUrl,
        description: patch.description !== undefined ? patch.description || null : existing.description,
        status: patch.status ?? existing.status,
        childFunnelId:
          'childFunnelId' in patch ? patch.childFunnelId || null : existing.childFunnelId,
        updatedAt: new Date(now),
      },
    });
    return {
      id: row.id,
      companyId: row.companyId,
      brandId: row.brandId,
      name: row.name,
      role: row.role as ValueLadderRole,
      avgTicket: row.avgTicket,
      unitCost: row.unitCost ?? undefined,
      platform: row.platform ?? undefined,
      checkoutUrl: row.checkoutUrl ?? undefined,
      description: row.description ?? undefined,
      status: row.status as ProductRecord['status'],
      childFunnelId: row.childFunnelId ?? undefined,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  const store = readFileStore();
  const idx = store.products.findIndex((p) => p.id === id);
  if (idx < 0) return null;
  const updated: ProductRecord = {
    ...store.products[idx],
    ...patch,
    name: patch.name !== undefined ? patch.name.trim() || store.products[idx].name : store.products[idx].name,
    avgTicket:
      patch.avgTicket !== undefined
        ? Math.max(0, Number(patch.avgTicket) || 0)
        : store.products[idx].avgTicket,
    updatedAt: now,
  };
  store.products[idx] = updated;
  writeFileStore(store);
  return updated;
}

export async function deleteProduct(id: string): Promise<boolean> {
  const prisma = getPrisma();
  if (prisma) {
    await prisma.funnelNode.updateMany({
      where: { productId: id },
      data: { productId: null },
    });
    const res = await prisma.product.deleteMany({ where: { id } });
    return res.count > 0;
  }

  const store = readFileStore();
  if (!store.products.some((p) => p.id === id)) return false;
  store.products = store.products.filter((p) => p.id !== id);
  store.funnels = store.funnels.map((f) => ({
    ...f,
    nodes: f.nodes.map((n) => (n.productId === id ? { ...n, productId: undefined } : n)),
  }));
  writeFileStore(store);
  return true;
}

export async function assignFunnelToBrand(
  funnelId: string,
  brandId: string | null,
): Promise<Funnel | null> {
  const funnel = await getFunnel(funnelId);
  if (!funnel) return null;

  if (!brandId) {
    return saveFunnel({
      ...funnel,
      brandId: undefined,
      companyId: undefined,
    });
  }

  const catalog = await listEnterpriseCatalog();
  const brand = catalog.brands.find((b) => b.id === brandId);
  if (!brand) {
    throw new Error('Marca não encontrada.');
  }

  const shouldInheritRoster =
    (!funnel.ownerRoster || funnel.ownerRoster.length === 0) &&
    brand.ownerRoster &&
    brand.ownerRoster.length > 0;

  return saveFunnel({
    ...funnel,
    brandId: brand.id,
    companyId: brand.companyId,
    ownerRoster: shouldInheritRoster ? [...(brand.ownerRoster ?? [])] : funnel.ownerRoster,
  });
}

export interface BrandAiContext {
  companyName?: string;
  brandName: string;
  positioning?: string;
  toneOfVoice?: string;
  products: Array<{
    id: string;
    name: string;
    role: string;
    avgTicket: number;
    platform?: string;
  }>;
  playbooks: Array<{
    title: string;
    category: string;
    content: string;
  }>;
}

export async function getBrandContextForAi(
  brandId?: string | null,
): Promise<BrandAiContext | undefined> {
  if (!brandId) return undefined;
  const catalog = await listEnterpriseCatalog();
  const brand = catalog.brands.find((b) => b.id === brandId);
  if (!brand) return undefined;
  const company = catalog.companies.find((c) => c.id === brand.companyId);
  const products = catalog.products
    .filter((p) => p.brandId === brand.id && p.status !== 'arquivado')
    .map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      avgTicket: p.avgTicket,
      platform: p.platform,
    }));
  const playbooks = (brand.playbooks ?? []).map((pb) => ({
    title: pb.title,
    category: pb.category,
    content: pb.content,
  }));

  return {
    companyName: company?.name,
    brandName: brand.name,
    positioning: brand.positioning,
    toneOfVoice: brand.toneOfVoice,
    products,
    playbooks,
  };
}

