import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  ChevronDown,
  ChevronRight,
  Flame,
  FolderKanban,
  Layers,
  Link2,
  Network,
  Package,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Unlink,
  Users,
  X,
} from 'lucide-react';
import {
  computeBrandPerformance,
  computeCompanyPerformance,
  computeFunnelKPIs,
  computeProductPerformance,
  formatCurrencyBRL,
  formatNumberBR,
  sortProductsByValueLadder,
} from '../shared/funnelMath';
import {
  BRAND_PLAYBOOK_CATEGORY_LABELS,
  FUNNEL_CATEGORY_LABELS,
  VALUE_LADDER_ROLE_LABELS,
  VALUE_LADDER_ROLE_ORDER,
  type BrandPlaybookCategory,
  type BrandPlaybookRecord,
  type BrandRecord,
  type CompanyRecord,
  type Funnel,
  type ProductRecord,
  type ValueLadderRole,
} from '../shared/types';
import { ScopedBusinessDataPanel } from './ScopedBusinessDataPanel';

interface CompaniesPageProps {
  companies: CompanyRecord[];
  brands: BrandRecord[];
  products: ProductRecord[];
  funnels: Funnel[];
  onCreateCompany: (payload: {
    name: string;
    segment?: string;
    website?: string;
    color?: string;
    ownerRoster?: string[];
  }) => Promise<CompanyRecord>;
  onUpdateCompany: (
    id: string,
    patch: Partial<Omit<CompanyRecord, 'id' | 'createdAt'>>,
  ) => Promise<CompanyRecord>;
  onDeleteCompany: (id: string) => Promise<void>;
  onCreateBrand: (payload: {
    companyId: string;
    name: string;
    positioning?: string;
    toneOfVoice?: string;
    website?: string;
    ownerRoster?: string[];
  }) => Promise<BrandRecord>;
  onUpdateBrand: (
    id: string,
    patch: Partial<Omit<BrandRecord, 'id' | 'companyId' | 'createdAt'>>,
  ) => Promise<BrandRecord>;
  onDeleteBrand: (id: string) => Promise<void>;
  onCreateProduct: (payload: {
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
  }) => Promise<ProductRecord>;
  onUpdateProduct: (
    id: string,
    patch: Partial<Omit<ProductRecord, 'id' | 'companyId' | 'brandId' | 'createdAt'>>,
  ) => Promise<ProductRecord>;
  onDeleteProduct: (id: string) => Promise<void>;
  onAssignFunnelToBrand: (funnelId: string, brandId: string | null) => Promise<void>;
  onCreateFunnelInBrand: (brandId: string) => void;
  onOpenFunnel: (funnelId: string, subTab?: 'canvas' | 'dashboard' | 'leads') => void;
  onOpenOrCreateEntityFunnel?: (
    entityType: 'company' | 'brand' | 'product',
    entityId: string,
    entityLabel: string,
    existingChildFunnelId?: string,
  ) => void;
}

type SelectionScope =
  | { kind: 'holding' }
  | { kind: 'company'; companyId: string }
  | { kind: 'brand'; brandId: string };

const COMPANY_COLORS = ['#2563EB', '#059669', '#4F46E5', '#D97706', '#0F172A', '#E11D48'];

function getRoleAccentText(role: ValueLadderRole): string {
  switch (role) {
    case 'lead_magnet':
      return 'text-slate-600';
    case 'entry':
      return 'text-blue-600';
    case 'order_bump':
      return 'text-amber-600';
    case 'core':
      return 'text-emerald-700';
    case 'upsell':
      return 'text-indigo-600';
    case 'downsell':
      return 'text-orange-600';
    case 'recurring':
      return 'text-teal-700';
    case 'high_ticket':
      return 'text-slate-900';
  }
}

export function CompaniesPage({
  companies,
  brands,
  products,
  funnels,
  onCreateCompany,
  onUpdateCompany,
  onDeleteCompany,
  onCreateBrand,
  onUpdateBrand,
  onDeleteBrand,
  onCreateProduct,
  onUpdateProduct,
  onDeleteProduct,
  onAssignFunnelToBrand,
  onCreateFunnelInBrand,
  onOpenFunnel,
  onOpenOrCreateEntityFunnel,
}: CompaniesPageProps) {
  const [search, setSearch] = useState('');
  const [selection, setSelection] = useState<SelectionScope>({ kind: 'holding' });
  const [expandedCompanies, setExpandedCompanies] = useState<Record<string, boolean>>({});
  const [companyTab, setCompanyTab] = useState<'brands' | 'funnels' | 'roster' | 'finance'>('brands');
  const [brandTab, setBrandTab] = useState<'products' | 'funnels' | 'brain' | 'finance' | 'channels'>('products');
  const [confirmDelete, setConfirmDelete] = useState<
    | { kind: 'company'; id: string }
    | { kind: 'brand'; id: string }
    | { kind: 'product'; id: string }
    | null
  >(null);
  const [busyAction, setBusyAction] = useState(false);

  // Modals State
  const [companyModal, setCompanyModal] = useState<{
    open: boolean;
    editingId?: string;
    name: string;
    segment: string;
    website: string;
    color: string;
  } | null>(null);

  const [brandModal, setBrandModal] = useState<{
    open: boolean;
    editingId?: string;
    companyId: string;
    name: string;
    positioning: string;
    toneOfVoice: string;
    website: string;
  } | null>(null);

  const [productModal, setProductModal] = useState<{
    open: boolean;
    editingId?: string;
    brandId: string;
    name: string;
    role: ValueLadderRole;
    avgTicket: string;
    unitCost: string;
    platform: string;
    checkoutUrl: string;
    description: string;
    status: ProductRecord['status'];
  } | null>(null);

  const [playbookModal, setPlaybookModal] = useState<{
    brandId: string;
    editingId?: string;
    title: string;
    category: BrandPlaybookCategory;
    content: string;
  } | null>(null);

  const [newOwnerName, setNewOwnerName] = useState('');
  const [linkFunnelPickerId, setLinkFunnelPickerId] = useState('');

  const companyPerfs = useMemo(
    () => computeCompanyPerformance(companies, brands, products, funnels),
    [companies, brands, products, funnels],
  );
  const brandPerfs = useMemo(
    () => computeBrandPerformance(brands, products, funnels, companies),
    [brands, products, funnels, companies],
  );
  const productPerfs = useMemo(
    () => computeProductPerformance(products, funnels),
    [products, funnels],
  );

  const holdingTotals = useMemo(() => {
    let totalRevenue = 0;
    let totalCost = 0;
    let totalPurchases = 0;
    let activeFunnels = 0;
    for (const f of funnels) {
      const k = computeFunnelKPIs(f);
      totalRevenue += k.totalRevenue;
      totalCost += k.totalCost;
      totalPurchases += k.totalPurchases;
      if (f.status === 'ativo') activeFunnels += 1;
    }
    const roas = totalCost > 0 ? Number((totalRevenue / totalCost).toFixed(2)) : 0;
    const standaloneCount = funnels.filter((f) => !f.brandId).length;
    return { totalRevenue, totalCost, totalPurchases, activeFunnels, roas, standaloneCount };
  }, [funnels]);

  const query = search.trim().toLowerCase();
  const filteredCompanies = useMemo(() => {
    if (!query) return companyPerfs;
    return companyPerfs.filter((cp) => {
      if (cp.company.name.toLowerCase().includes(query)) return true;
      if ((cp.company.segment ?? '').toLowerCase().includes(query)) return true;
      const matchesBrand = cp.brandPerformances.some(
        (bp) =>
          bp.brand.name.toLowerCase().includes(query) ||
          bp.productPerformances.some((pp) => pp.product.name.toLowerCase().includes(query)),
      );
      return matchesBrand;
    });
  }, [companyPerfs, query]);

  const activeCompanyPerf =
    selection.kind === 'company'
      ? companyPerfs.find((c) => c.company.id === selection.companyId) ?? null
      : null;

  const activeBrandPerf =
    selection.kind === 'brand'
      ? brandPerfs.find((b) => b.brand.id === selection.brandId) ?? null
      : null;

  const activeBrandCompany = activeBrandPerf
    ? companies.find((c) => c.id === activeBrandPerf.brand.companyId) ?? null
    : null;

  const isCompanyExpanded = (companyId: string) =>
    expandedCompanies[companyId] ?? (query.length > 0 || companies.length <= 4);

  const toggleExpandCompany = (companyId: string) => {
    setExpandedCompanies((prev) => ({
      ...prev,
      [companyId]: !isCompanyExpanded(companyId),
    }));
  };

  const openNewCompanyModal = () => {
    setCompanyModal({
      open: true,
      name: '',
      segment: '',
      website: '',
      color: COMPANY_COLORS[companies.length % COMPANY_COLORS.length],
    });
  };

  const openEditCompanyModal = (c: CompanyRecord) => {
    setCompanyModal({
      open: true,
      editingId: c.id,
      name: c.name,
      segment: c.segment ?? '',
      website: c.website ?? '',
      color: c.color ?? '#2563EB',
    });
  };

  const openNewBrandModal = (companyId: string) => {
    setBrandModal({
      open: true,
      companyId,
      name: '',
      positioning: '',
      toneOfVoice: '',
      website: '',
    });
  };

  const openEditBrandModal = (b: BrandRecord) => {
    setBrandModal({
      open: true,
      editingId: b.id,
      companyId: b.companyId,
      name: b.name,
      positioning: b.positioning ?? '',
      toneOfVoice: b.toneOfVoice ?? '',
      website: b.website ?? '',
    });
  };

  const openNewProductModal = (brandId: string, defaultRole: ValueLadderRole = 'core') => {
    setProductModal({
      open: true,
      brandId,
      name: '',
      role: defaultRole,
      avgTicket: '197',
      unitCost: '0',
      platform: 'Hotmart',
      checkoutUrl: '',
      description: '',
      status: 'ativo',
    });
  };

  const openEditProductModal = (p: ProductRecord) => {
    setProductModal({
      open: true,
      editingId: p.id,
      brandId: p.brandId,
      name: p.name,
      role: p.role,
      avgTicket: String(p.avgTicket),
      unitCost: String(p.unitCost ?? 0),
      platform: p.platform ?? '',
      checkoutUrl: p.checkoutUrl ?? '',
      description: p.description ?? '',
      status: p.status,
    });
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyModal || !companyModal.name.trim()) return;
    setBusyAction(true);
    try {
      if (companyModal.editingId) {
        await onUpdateCompany(companyModal.editingId, {
          name: companyModal.name.trim(),
          segment: companyModal.segment.trim() || undefined,
          website: companyModal.website.trim() || undefined,
          color: companyModal.color,
        });
      } else {
        const created = await onCreateCompany({
          name: companyModal.name.trim(),
          segment: companyModal.segment.trim() || undefined,
          website: companyModal.website.trim() || undefined,
          color: companyModal.color,
        });
        setSelection({ kind: 'company', companyId: created.id });
        setExpandedCompanies((prev) => ({ ...prev, [created.id]: true }));
      }
      setCompanyModal(null);
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandModal || !brandModal.name.trim()) return;
    setBusyAction(true);
    try {
      if (brandModal.editingId) {
        await onUpdateBrand(brandModal.editingId, {
          name: brandModal.name.trim(),
          positioning: brandModal.positioning.trim() || undefined,
          toneOfVoice: brandModal.toneOfVoice.trim() || undefined,
          website: brandModal.website.trim() || undefined,
        });
      } else {
        const created = await onCreateBrand({
          companyId: brandModal.companyId,
          name: brandModal.name.trim(),
          positioning: brandModal.positioning.trim() || undefined,
          toneOfVoice: brandModal.toneOfVoice.trim() || undefined,
          website: brandModal.website.trim() || undefined,
        });
        setExpandedCompanies((prev) => ({ ...prev, [brandModal.companyId]: true }));
        setSelection({ kind: 'brand', brandId: created.id });
      }
      setBrandModal(null);
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productModal || !productModal.name.trim()) return;
    setBusyAction(true);
    try {
      const ticket = Math.max(0, Number(productModal.avgTicket) || 0);
      const unitCost = Math.max(0, Number(productModal.unitCost) || 0);
      if (productModal.editingId) {
        await onUpdateProduct(productModal.editingId, {
          name: productModal.name.trim(),
          role: productModal.role,
          avgTicket: ticket,
          unitCost,
          platform: productModal.platform.trim() || undefined,
          checkoutUrl: productModal.checkoutUrl.trim() || undefined,
          description: productModal.description.trim() || undefined,
          status: productModal.status,
        });
      } else {
        await onCreateProduct({
          brandId: productModal.brandId,
          name: productModal.name.trim(),
          role: productModal.role,
          avgTicket: ticket,
          unitCost,
          platform: productModal.platform.trim() || undefined,
          checkoutUrl: productModal.checkoutUrl.trim() || undefined,
          description: productModal.description.trim() || undefined,
          status: productModal.status,
        });
      }
      setProductModal(null);
    } finally {
      setBusyAction(false);
    }
  };

  const handleSavePlaybook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playbookModal || !playbookModal.title.trim() || !playbookModal.content.trim()) return;
    const brand = brands.find((b) => b.id === playbookModal.brandId);
    if (!brand) return;
    setBusyAction(true);
    try {
      const now = new Date().toISOString();
      const prev = brand.playbooks ?? [];
      let nextPlaybooks: BrandPlaybookRecord[];
      if (playbookModal.editingId) {
        nextPlaybooks = prev.map((pb) =>
          pb.id === playbookModal.editingId
            ? {
                ...pb,
                title: playbookModal.title.trim(),
                category: playbookModal.category,
                content: playbookModal.content.trim(),
                updatedAt: now,
              }
            : pb,
        );
      } else {
        nextPlaybooks = [
          ...prev,
          {
            id: `pb-${Date.now().toString(36)}`,
            title: playbookModal.title.trim(),
            category: playbookModal.category,
            content: playbookModal.content.trim(),
            updatedAt: now,
          },
        ];
      }
      await onUpdateBrand(brand.id, { playbooks: nextPlaybooks });
      setPlaybookModal(null);
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeletePlaybook = async (brand: BrandRecord, playbookId: string) => {
    setBusyAction(true);
    try {
      const next = (brand.playbooks ?? []).filter((p) => p.id !== playbookId);
      await onUpdateBrand(brand.id, { playbooks: next });
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddOwner = async (target: { kind: 'company'; item: CompanyRecord } | { kind: 'brand'; item: BrandRecord }) => {
    const clean = newOwnerName.trim();
    if (!clean) return;
    setBusyAction(true);
    try {
      const current = target.item.ownerRoster ?? [];
      if (!current.includes(clean)) {
        if (target.kind === 'company') {
          await onUpdateCompany(target.item.id, { ownerRoster: [...current, clean] });
        } else {
          await onUpdateBrand(target.item.id, { ownerRoster: [...current, clean] });
        }
      }
      setNewOwnerName('');
    } finally {
      setBusyAction(false);
    }
  };

  const handleRemoveOwner = async (
    target: { kind: 'company'; item: CompanyRecord } | { kind: 'brand'; item: BrandRecord },
    owner: string,
  ) => {
    setBusyAction(true);
    try {
      const next = (target.item.ownerRoster ?? []).filter((o) => o !== owner);
      if (target.kind === 'company') {
        await onUpdateCompany(target.item.id, { ownerRoster: next });
      } else {
        await onUpdateBrand(target.item.id, { ownerRoster: next });
      }
    } finally {
      setBusyAction(false);
    }
  };

  const handleExecuteDelete = async () => {
    if (!confirmDelete) return;
    setBusyAction(true);
    try {
      if (confirmDelete.kind === 'company') {
        await onDeleteCompany(confirmDelete.id);
        setSelection({ kind: 'holding' });
      } else if (confirmDelete.kind === 'brand') {
        const b = brands.find((item) => item.id === confirmDelete.id);
        await onDeleteBrand(confirmDelete.id);
        setSelection(b ? { kind: 'company', companyId: b.companyId } : { kind: 'holding' });
      } else if (confirmDelete.kind === 'product') {
        await onDeleteProduct(confirmDelete.id);
      }
      setConfirmDelete(null);
    } finally {
      setBusyAction(false);
    }
  };

  const sortedBrandLadderProducts = useMemo(() => {
    if (!activeBrandPerf) return [];
    const ordered = sortProductsByValueLadder(activeBrandPerf.productPerformances.map((p) => p.product));
    const perfMap = new Map(activeBrandPerf.productPerformances.map((p) => [p.product.id, p]));
    return ordered.map((prod) => perfMap.get(prod.id)!).filter(Boolean);
  }, [activeBrandPerf]);

  const linkableFunnels = useMemo(() => {
    if (!activeBrandPerf) return [];
    return funnels.filter((f) => f.brandId !== activeBrandPerf.brand.id);
  }, [funnels, activeBrandPerf]);

  const brandFunnels = useMemo(() => {
    if (!activeBrandPerf) return [];
    return funnels.filter((f) => f.brandId === activeBrandPerf.brand.id);
  }, [funnels, activeBrandPerf]);

  const companyFunnels = useMemo(() => {
    if (!activeCompanyPerf) return [];
    return funnels.filter((f) => f.companyId === activeCompanyPerf.company.id);
  }, [funnels, activeCompanyPerf]);

  return (
    <div className="h-full flex bg-slate-50 overflow-hidden">
      {/* Left Organizational Explorer Tree */}
      <aside className="w-[292px] shrink-0 bg-white border-r border-slate-200 flex flex-col">
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 leading-tight">Empresas & Marcas</h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {companies.length} emp · {brands.length} marcas · {products.length} ofertas
            </p>
          </div>
          <button
            type="button"
            onClick={openNewCompanyModal}
            className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Empresa
          </button>
        </div>

        <div className="p-3 border-b border-slate-100">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar empresa, marca ou produto..."
              className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {/* Holding Overview Entry */}
          <button
            type="button"
            onClick={() => {
              setSelection({ kind: 'holding' });
              setConfirmDelete(null);
            }}
            className={`w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
              selection.kind === 'holding'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-700 hover:bg-slate-100/80'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Layers className="w-4 h-4 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold truncate">Visão do Dono (Holding)</div>
                <div className="text-[11px] text-slate-500 tabular-nums font-mono">
                  {companies.length} emp · {funnels.length} funis · {holdingTotals.standaloneCount} avulsos
                </div>
              </div>
            </div>
            <span className="text-[11px] font-mono font-semibold tabular-nums shrink-0">
              {formatCurrencyBRL(holdingTotals.totalRevenue)}
            </span>
          </button>

          <div className="pt-2 pb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Estrutura Comercial
          </div>

          {filteredCompanies.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-slate-500">
              Nenhuma empresa encontrada.
            </div>
          ) : (
            filteredCompanies.map((cp) => {
              const expanded = isCompanyExpanded(cp.company.id);
              const isCompanySelected =
                selection.kind === 'company' && selection.companyId === cp.company.id;

              return (
                <div key={cp.company.id} className="space-y-0.5">
                  <div
                    className={`group flex items-center gap-1 px-1.5 py-1.5 rounded-lg transition-colors ${
                      isCompanySelected
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-slate-800 hover:bg-slate-100/80'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleExpandCompany(cp.company.id)}
                      className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                      aria-label="Expandir empresa"
                    >
                      {expanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSelection({ kind: 'company', companyId: cp.company.id });
                        setConfirmDelete(null);
                      }}
                      className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-5 h-5 rounded-md text-white text-[10px] font-bold flex items-center justify-center shrink-0"
                          style={{ backgroundColor: cp.company.color || '#2563EB' }}
                        >
                          {cp.company.name.slice(0, 2).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{cp.company.name}</div>
                          <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                            {formatCurrencyBRL(cp.totalRevenue)}
                          </div>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => openNewBrandModal(cp.company.id)}
                      title={`Adicionar marca em ${cp.company.name}`}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-white text-slate-500 hover:text-blue-600 cursor-pointer transition-opacity shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {expanded && (
                    <div className="pl-6 space-y-0.5">
                      {cp.brandPerformances.length === 0 ? (
                        <button
                          type="button"
                          onClick={() => openNewBrandModal(cp.company.id)}
                          className="w-full px-2.5 py-1.5 text-left text-[11px] text-slate-400 hover:text-blue-600 cursor-pointer flex items-center gap-1"
                        >
                          <Plus className="w-3 h-3" />
                          Criar primeira marca
                        </button>
                      ) : (
                        cp.brandPerformances.map((bp) => {
                          const isBrandSelected =
                            selection.kind === 'brand' && selection.brandId === bp.brand.id;
                          return (
                            <button
                              key={bp.brand.id}
                              type="button"
                              onClick={() => {
                                setSelection({ kind: 'brand', brandId: bp.brand.id });
                                setConfirmDelete(null);
                              }}
                              className={`w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                isBrandSelected
                                  ? 'bg-blue-50 text-blue-700'
                                  : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-medium truncate">{bp.brand.name}</div>
                                <div className="text-[10px] text-slate-400 font-mono tabular-nums">
                                  {bp.productsCount} prod · {bp.funnelsCount} funis
                                </div>
                              </div>
                              <span className="text-[10px] font-mono text-slate-500 tabular-nums shrink-0">
                                {formatCurrencyBRL(bp.totalRevenue)}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Workspace Panel */}
      <main className="flex-1 min-w-0 overflow-y-auto p-6">
        <div className="max-w-6xl mx-auto space-y-6">
          {/* ============================================================== */}
          {/* VIEW 1: HOLDING OVERVIEW                                       */}
          {/* ============================================================== */}
          {selection.kind === 'holding' && (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-blue-600">
                      Nível Central · Dono / Holding
                    </div>
                    <h1 className="text-xl font-bold text-slate-900 tracking-tight mt-0.5">
                      Painel do Dono — Empresas, Marcas & Escada de Valor
                    </h1>
                    <p className="text-sm text-slate-500 mt-1 max-w-2xl">
                      Visão consolidada de toda a operação sob o mesmo comando central, conectando empresas, marcas, produtos, funis, nós e peças.
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={openNewCompanyModal}
                      className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Nova Empresa
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100 text-[11px] text-slate-600">
                  {[
                    'Dono',
                    'Empresa',
                    'Marca',
                    'Produto',
                    'Funil',
                    'Zona',
                    'Nó',
                    'Subfunil',
                    'Peça',
                  ].map((lvl, idx, arr) => (
                    <span key={lvl} className="inline-flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded font-medium ${
                          idx === 0
                            ? 'bg-slate-900 text-white'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {lvl}
                      </span>
                      {idx < arr.length - 1 && <ChevronRight className="w-3 h-3 text-slate-400" />}
                    </span>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Empresas & Marcas', value: `${companies.length} emp · ${brands.length} marcas` },
                  { label: 'Ofertas no Catálogo', value: `${products.length} produtos` },
                  {
                    label: 'Funis Ativos / Avulsos',
                    value: `${holdingTotals.activeFunnels} ativos · ${holdingTotals.standaloneCount} avulsos`,
                  },
                  {
                    label: 'Receita & ROAS Global',
                    value: `${formatCurrencyBRL(holdingTotals.totalRevenue)} · ${holdingTotals.roas}x`,
                    color: 'text-emerald-600',
                  },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4">
                    <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
                    <div className={`text-lg font-mono font-bold tabular-nums mt-1.5 ${kpi.color ?? 'text-slate-900'}`}>
                      {kpi.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Company Cards Grid */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-slate-900">Empresas Cadastradas</h2>
                  <span className="text-xs text-slate-500">Selecione uma empresa para gerenciar marcas e funis</span>
                </div>

                {companyPerfs.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                    <Building2 className="w-8 h-8 text-slate-300 mx-auto" />
                    <div className="text-sm font-semibold text-slate-800">Nenhuma empresa cadastrada</div>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      Crie sua primeira empresa ou holding para organizar suas marcas, escada de produtos e playbooks.
                    </p>
                    <button
                      type="button"
                      onClick={openNewCompanyModal}
                      className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Criar Primeira Empresa
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {companyPerfs.map((cp) => (
                      <div
                        key={cp.company.id}
                        className="bg-white border border-slate-200 rounded-xl p-5 hover:border-blue-300 transition-colors flex flex-col justify-between gap-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <span
                              className="w-9 h-9 rounded-lg text-white text-xs font-bold flex items-center justify-center shrink-0"
                              style={{ backgroundColor: cp.company.color || '#2563EB' }}
                            >
                              {cp.company.name.slice(0, 2).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <h3 className="text-sm font-bold text-slate-900 truncate">{cp.company.name}</h3>
                              <div className="text-xs text-slate-500 truncate mt-0.5">
                                {cp.company.segment || 'Sem segmento definido'}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm font-mono font-bold tabular-nums text-emerald-700">
                              {formatCurrencyBRL(cp.totalRevenue)}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                              {cp.roas}x ROAS
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3 bg-slate-50/90 rounded-lg px-3 py-2.5 text-xs">
                          <div>
                            <div className="text-slate-500">Marcas</div>
                            <div className="font-mono font-semibold text-slate-900 tabular-nums">{cp.brandsCount}</div>
                          </div>
                          <div>
                            <div className="text-slate-500">Ofertas</div>
                            <div className="font-mono font-semibold text-slate-900 tabular-nums">{cp.productsCount}</div>
                          </div>
                          <div>
                            <div className="text-slate-500">Funis</div>
                            <div className="font-mono font-semibold text-slate-900 tabular-nums">
                              {cp.activeFunnelsCount}/{cp.funnelsCount}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <div className="text-[11px] text-slate-500 truncate">
                            {cp.brandPerformances.map((bp) => bp.brand.name).join(' · ') || 'Nenhuma marca ainda'}
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelection({ kind: 'company', companyId: cp.company.id })}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            Gerenciar
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Top Products Table across Holding */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Ranking de Produtos & Ofertas (Todas as Marcas)</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Receita atribuída automaticamente pelos cards de venda vinculados a cada produto
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">{productPerfs.length} ofertas</span>
                </div>

                {productPerfs.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Cadastre produtos dentro de uma marca para acompanhar a receita por oferta.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50/80 text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-4 font-semibold">Produto</th>
                          <th className="py-2.5 px-4 font-semibold">Papel na Escada</th>
                          <th className="py-2.5 px-4 font-semibold">Marca</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Ticket</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Vendas</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Receita Real</th>
                          <th className="py-2.5 px-4 font-semibold text-right">Funis</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {[...productPerfs]
                          .sort((a, b) => b.revenue - a.revenue)
                          .map((pp) => {
                            const brand = brands.find((b) => b.id === pp.product.brandId);
                            return (
                              <tr
                                key={pp.product.id}
                                onClick={() => brand && setSelection({ kind: 'brand', brandId: brand.id })}
                                className="hover:bg-slate-50/70 cursor-pointer transition-colors"
                              >
                                <td className="py-3 px-4 font-semibold text-slate-900">
                                  <div>{pp.product.name}</div>
                                  {pp.product.platform && (
                                    <div className="text-[11px] font-normal text-slate-500">{pp.product.platform}</div>
                                  )}
                                </td>
                                <td className={`py-3 px-4 font-medium ${getRoleAccentText(pp.product.role)}`}>
                                  {VALUE_LADDER_ROLE_LABELS[pp.product.role]}
                                </td>
                                <td className="py-3 px-4 text-slate-600">{brand?.name ?? '—'}</td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                                  {formatCurrencyBRL(pp.product.avgTicket)}
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                                  {formatNumberBR(pp.salesCount)}
                                </td>
                                <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700">
                                  {formatCurrencyBRL(pp.revenue)}
                                </td>
                                <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                                  {pp.linkedFunnelsCount}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {/* ============================================================== */}
          {/* VIEW 2: COMPANY DETAIL                                         */}
          {/* ============================================================== */}
          {selection.kind === 'company' && activeCompanyPerf && (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0">
                  <span
                    className="w-11 h-11 rounded-xl text-white text-sm font-bold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: activeCompanyPerf.company.color || '#2563EB' }}
                  >
                    {activeCompanyPerf.company.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                      <button
                        type="button"
                        onClick={() => setSelection({ kind: 'holding' })}
                        className="hover:text-blue-600 cursor-pointer"
                      >
                        Dono / Holding
                      </button>
                      <span>/</span>
                      <span className="font-semibold text-slate-700">Empresa</span>
                    </div>
                    <h1 className="text-xl font-bold text-slate-900 tracking-tight truncate">
                      {activeCompanyPerf.company.name}
                    </h1>
                    <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{activeCompanyPerf.company.segment || 'Sem segmento'}</span>
                      {activeCompanyPerf.company.website && (
                        <>
                          <span>·</span>
                          <span className="font-mono">{activeCompanyPerf.company.website}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onOpenOrCreateEntityFunnel && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenOrCreateEntityFunnel(
                          'company',
                          activeCompanyPerf.company.id,
                          activeCompanyPerf.company.name,
                          activeCompanyPerf.company.childFunnelId,
                        )
                      }
                      className="px-3 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      {activeCompanyPerf.company.childFunnelId ? 'Funil da Empresa' : '+ Funil Macro'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditCompanyModal(activeCompanyPerf.company)}
                    className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Editar
                  </button>
                  {confirmDelete?.kind === 'company' && confirmDelete.id === activeCompanyPerf.company.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={handleExecuteDelete}
                        className="px-3 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Confirmar Exclusão
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(null)}
                        className="px-2.5 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete({ kind: 'company', id: activeCompanyPerf.company.id })}
                      className="px-3 py-2 text-xs font-medium text-rose-600 bg-white border border-slate-200 hover:bg-rose-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Excluir
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openNewBrandModal(activeCompanyPerf.company.id)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Nova Marca
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Marcas', value: `${activeCompanyPerf.brandsCount}` },
                  { label: 'Ofertas no Catálogo', value: `${activeCompanyPerf.productsCount}` },
                  {
                    label: 'Funis Vinculados',
                    value: `${activeCompanyPerf.activeFunnelsCount} ativos / ${activeCompanyPerf.funnelsCount}`,
                  },
                  {
                    label: 'Receita & ROAS',
                    value: `${formatCurrencyBRL(activeCompanyPerf.totalRevenue)} · ${activeCompanyPerf.roas}x`,
                    color: 'text-emerald-600',
                  },
                ].map((stat) => (
                  <div key={stat.label} className="bg-white border border-slate-200 rounded-xl p-4">
                    <div className="text-xs font-medium text-slate-500">{stat.label}</div>
                    <div className={`text-lg font-mono font-bold tabular-nums mt-1.5 ${stat.color ?? 'text-slate-900'}`}>
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Company Internal Tabs */}
              <div className="border-b border-slate-200 flex items-center gap-5">
                {[
                  { id: 'brands' as const, label: `Marcas (${activeCompanyPerf.brandsCount})` },
                  { id: 'funnels' as const, label: `Funis da Empresa (${companyFunnels.length})` },
                  { id: 'finance' as const, label: 'Financeiro & Clientes' },
                  {
                    id: 'roster' as const,
                    label: `Equipe Padrão (${(activeCompanyPerf.company.ownerRoster ?? []).length})`,
                  },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setCompanyTab(t.id)}
                    className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                      companyTab === t.id
                        ? 'border-blue-600 text-blue-600'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {companyTab === 'brands' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeCompanyPerf.brandPerformances.length === 0 ? (
                    <div className="md:col-span-2 bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
                      <Package className="w-8 h-8 text-slate-300 mx-auto" />
                      <div className="text-sm font-semibold text-slate-800">Nenhuma marca nesta empresa</div>
                      <p className="text-xs text-slate-500">
                        Crie a primeira marca para cadastrar sua escada de produtos, playbooks e funis.
                      </p>
                      <button
                        type="button"
                        onClick={() => openNewBrandModal(activeCompanyPerf.company.id)}
                        className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Criar Marca
                      </button>
                    </div>
                  ) : (
                    activeCompanyPerf.brandPerformances.map((bp) => {
                      const orderedProducts = sortProductsByValueLadder(
                        bp.productPerformances.map((pp) => pp.product),
                      );
                      return (
                        <div
                          key={bp.brand.id}
                          className="bg-white border border-slate-200 rounded-xl p-5 hover:border-blue-300 transition-colors flex flex-col justify-between gap-4"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <h3 className="text-sm font-bold text-slate-900 truncate">{bp.brand.name}</h3>
                              <p className="text-xs text-slate-500 line-clamp-2 mt-1">
                                {bp.brand.positioning || 'Sem posicionamento cadastrado'}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <div className="text-sm font-mono font-bold text-emerald-700 tabular-nums">
                                {formatCurrencyBRL(bp.totalRevenue)}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                                {bp.funnelsCount} funis · {bp.roas}x
                              </div>
                            </div>
                          </div>

                          <div className="bg-slate-50/90 rounded-lg px-3 py-2.5 text-[11px]">
                            <div className="text-slate-400 font-semibold uppercase tracking-wider text-[10px] mb-1">
                              Escada de Valor ({orderedProducts.length} ofertas)
                            </div>
                            {orderedProducts.length === 0 ? (
                              <span className="text-slate-500">Sem produtos cadastrados</span>
                            ) : (
                              <div className="font-mono text-slate-700 truncate">
                                {orderedProducts
                                  .slice(0, 4)
                                  .map((p) => `${p.name} (${formatCurrencyBRL(p.avgTicket)})`)
                                  .join(' → ')}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500">
                              {(bp.brand.playbooks ?? []).length} playbooks IA · {(bp.brand.ownerRoster ?? []).length} membros
                            </span>
                            <button
                              type="button"
                              onClick={() => setSelection({ kind: 'brand', brandId: bp.brand.id })}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              Abrir Marca
                              <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {companyTab === 'funnels' && (
                <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {companyFunnels.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Nenhum funil vinculado às marcas desta empresa ainda.
                    </div>
                  ) : (
                    companyFunnels.map((f) => {
                      const k = computeFunnelKPIs(f);
                      const br = brands.find((b) => b.id === f.brandId);
                      return (
                        <div
                          key={f.id}
                          className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] text-slate-500">
                              {br?.name ?? 'Marca'} · {FUNNEL_CATEGORY_LABELS[f.category]} · {f.nodes.length} nós
                            </div>
                            <div className="text-sm font-semibold text-slate-900 truncate mt-0.5">{f.name}</div>
                          </div>
                          <div className="flex items-center gap-4 shrink-0">
                            <div className="text-right font-mono tabular-nums text-xs">
                              <div className="font-semibold text-emerald-700">{formatCurrencyBRL(k.totalRevenue)}</div>
                              <div className="text-slate-500">{k.roas}x ROAS</div>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenFunnel(f.id, 'canvas')}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              Abrir Canvas
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {companyTab === 'roster' && (
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">Equipe Comercial Padrão da Empresa</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Herdada automaticamente em novos funis quando a marca não define um time próprio de Round-Robin.
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newOwnerName}
                      onChange={(e) => setNewOwnerName(e.target.value)}
                      placeholder="Ex: Juliana · Closer B2B"
                      className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      disabled={busyAction || !newOwnerName.trim()}
                      onClick={() => handleAddOwner({ kind: 'company', item: activeCompanyPerf.company })}
                      className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      Adicionar Membro
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100">
                    {(activeCompanyPerf.company.ownerRoster ?? []).map((owner) => (
                      <div key={owner} className="py-2.5 flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-800">{owner}</span>
                        <button
                          type="button"
                          onClick={() =>
                            handleRemoveOwner({ kind: 'company', item: activeCompanyPerf.company }, owner)
                          }
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          Remover
                        </button>
                      </div>
                    ))}
                    {(activeCompanyPerf.company.ownerRoster ?? []).length === 0 && (
                      <div className="py-4 text-xs text-slate-400">Nenhum membro cadastrado na empresa.</div>
                    )}
                  </div>
                </div>
              )}

              {companyTab === 'finance' && (
                <ScopedBusinessDataPanel
                  scope={{ companyId: activeCompanyPerf.company.id }}
                  scopeLabel={activeCompanyPerf.company.name}
                  companies={companies}
                  brands={brands.filter((b) => b.companyId === activeCompanyPerf.company.id)}
                  products={products.filter((p) => p.companyId === activeCompanyPerf.company.id)}
                  funnels={companyFunnels}
                  allowedTabs={['profit', 'orders', 'customers', 'ads', 'snapshots']}
                  initialTab="profit"
                />
              )}
            </>
          )}

          {/* ============================================================== */}
          {/* VIEW 3: BRAND DETAIL (VALUE LADDER + FUNNELS + BRAIN)          */}
          {/* ============================================================== */}
          {selection.kind === 'brand' && activeBrandPerf && (
            <>
              <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <button
                      type="button"
                      onClick={() => setSelection({ kind: 'holding' })}
                      className="hover:text-blue-600 cursor-pointer"
                    >
                      Dono / Holding
                    </button>
                    <span>/</span>
                    {activeBrandCompany && (
                      <>
                        <button
                          type="button"
                          onClick={() => setSelection({ kind: 'company', companyId: activeBrandCompany.id })}
                          className="hover:text-blue-600 cursor-pointer"
                        >
                          {activeBrandCompany.name}
                        </button>
                        <span>/</span>
                      </>
                    )}
                    <span className="font-semibold text-slate-700">Marca</span>
                  </div>
                  <h1 className="text-xl font-bold text-slate-900 tracking-tight mt-0.5 truncate">
                    {activeBrandPerf.brand.name}
                  </h1>
                  {activeBrandPerf.brand.positioning && (
                    <p className="text-xs text-slate-600 mt-1 max-w-2xl">{activeBrandPerf.brand.positioning}</p>
                  )}
                  {(activeBrandPerf.brand.toneOfVoice || activeBrandPerf.brand.website) && (
                    <div className="text-[11px] text-slate-500 mt-1.5 flex flex-wrap items-center gap-2">
                      {activeBrandPerf.brand.toneOfVoice && (
                        <span>Tom: {activeBrandPerf.brand.toneOfVoice}</span>
                      )}
                      {activeBrandPerf.brand.toneOfVoice && activeBrandPerf.brand.website && <span>·</span>}
                      {activeBrandPerf.brand.website && (
                        <span className="font-mono">{activeBrandPerf.brand.website}</span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onOpenOrCreateEntityFunnel && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenOrCreateEntityFunnel(
                          'brand',
                          activeBrandPerf.brand.id,
                          activeBrandPerf.brand.name,
                          activeBrandPerf.brand.childFunnelId,
                        )
                      }
                      className="px-3 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      {activeBrandPerf.brand.childFunnelId ? 'Funil da Marca' : '+ Funil da Marca'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditBrandModal(activeBrandPerf.brand)}
                    className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Editar
                  </button>
                  {confirmDelete?.kind === 'brand' && confirmDelete.id === activeBrandPerf.brand.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={handleExecuteDelete}
                        className="px-3 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Confirmar Exclusão
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(null)}
                        className="px-2.5 py-2 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete({ kind: 'brand', id: activeBrandPerf.brand.id })}
                      className="px-3 py-2 text-xs font-medium text-rose-600 bg-white border border-slate-200 hover:bg-rose-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Excluir
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openNewProductModal(activeBrandPerf.brand.id)}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Novo Produto
                  </button>
                  <button
                    type="button"
                    onClick={() => onCreateFunnelInBrand(activeBrandPerf.brand.id)}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Novo Funil na Marca
                  </button>
                </div>
              </div>

              {/* Brand KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Produtos na Escada', value: `${activeBrandPerf.productsCount}` },
                  {
                    label: 'Funis da Marca',
                    value: `${activeBrandPerf.activeFunnelsCount} ativos / ${activeBrandPerf.funnelsCount}`,
                  },
                  { label: 'Vendas Totais', value: formatNumberBR(activeBrandPerf.totalPurchases) },
                  {
                    label: 'Receita & ROAS',
                    value: `${formatCurrencyBRL(activeBrandPerf.totalRevenue)} · ${activeBrandPerf.roas}x`,
                    color: 'text-emerald-600',
                  },
                ].map((stat) => (
                  <div key={stat.label} className="bg-white border border-slate-200 rounded-xl p-4">
                    <div className="text-xs font-medium text-slate-500">{stat.label}</div>
                    <div className={`text-lg font-mono font-bold tabular-nums mt-1.5 ${stat.color ?? 'text-slate-900'}`}>
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Visual Value Ladder Rail (Escada de Valor) */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Escada de Valor da Marca</h2>
                    <p className="text-xs text-slate-500">
                      Da entrada ao high-ticket: clique em qualquer degrau para editar preço, margem ou plataforma
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openNewProductModal(activeBrandPerf.brand.id, 'upsell')}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Adicionar Degrau
                  </button>
                </div>

                {sortedBrandLadderProducts.length === 0 ? (
                  <div className="bg-slate-50 rounded-lg p-6 text-center text-xs text-slate-500">
                    Nenhum produto cadastrado nesta marca ainda. Clique em "+ Novo Produto" para montar sua escada.
                  </div>
                ) : (
                  <div className="flex items-stretch gap-2.5 overflow-x-auto pb-1">
                    {sortedBrandLadderProducts.map((pp, idx) => (
                      <div key={pp.product.id} className="flex items-center gap-2.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditProductModal(pp.product)}
                          className="w-[205px] text-left rounded-lg bg-slate-50/90 hover:bg-blue-50/60 p-3.5 transition-colors cursor-pointer space-y-1.5"
                        >
                          <div className={`text-[10px] font-bold uppercase tracking-wider ${getRoleAccentText(pp.product.role)}`}>
                            {VALUE_LADDER_ROLE_LABELS[pp.product.role]}
                          </div>
                          <div className="text-xs font-bold text-slate-900 truncate">{pp.product.name}</div>
                          <div className="flex items-baseline justify-between gap-2 pt-0.5">
                            <span className="text-sm font-mono font-bold text-slate-900 tabular-nums">
                              {formatCurrencyBRL(pp.product.avgTicket)}
                            </span>
                            <span className="text-[10px] font-mono text-emerald-700 tabular-nums">
                              {pp.netMarginPct}% líq
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span className="text-[10px] text-slate-500 font-mono tabular-nums truncate">
                              {pp.product.platform || 'Direto'} · {pp.salesCount} vendas
                            </span>
                            {onOpenOrCreateEntityFunnel && (
                              <span
                                role="button"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenOrCreateEntityFunnel(
                                    'product',
                                    pp.product.id,
                                    pp.product.name,
                                    pp.product.childFunnelId,
                                  );
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    onOpenOrCreateEntityFunnel(
                                      'product',
                                      pp.product.id,
                                      pp.product.name,
                                      pp.product.childFunnelId,
                                    );
                                  }
                                }}
                                title={pp.product.childFunnelId ? 'Abrir funil do produto' : 'Criar funil do produto'}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 transition-colors cursor-pointer ${
                                  pp.product.childFunnelId
                                    ? 'bg-indigo-100 text-indigo-700 hover:bg-indigo-200'
                                    : 'bg-white border border-slate-200 text-slate-600 hover:text-indigo-700 hover:border-indigo-300'
                                }`}
                              >
                                <Layers className="w-2.5 h-2.5" />
                                {pp.product.childFunnelId ? 'Funil' : '+ Funil'}
                              </span>
                            )}
                          </div>
                        </button>
                        {idx < sortedBrandLadderProducts.length - 1 && (
                          <ArrowRight className="w-4 h-4 text-slate-300 shrink-0" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Brand Internal Tabs */}
              <div className="border-b border-slate-200 flex items-center gap-5">
                {[
                  { id: 'products' as const, label: `Produtos & Ofertas (${sortedBrandLadderProducts.length})` },
                  { id: 'funnels' as const, label: `Funis da Marca (${brandFunnels.length})` },
                  { id: 'finance' as const, label: 'Financeiro & Clientes' },
                  { id: 'channels' as const, label: 'Canais' },
                  {
                    id: 'brain' as const,
                    label: `Cérebro IA & Equipe (${(activeBrandPerf.brand.playbooks ?? []).length} regras)`,
                  },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setBrandTab(t.id)}
                    className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                      brandTab === t.id
                        ? 'border-blue-600 text-blue-600'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* BRAND TAB 1: PRODUCTS CRUD */}
              {brandTab === 'products' && (
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  {sortedBrandLadderProducts.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      Adicione ofertas da marca para vinculá-las aos cards de checkout, order bump, upsell e venda no Canvas.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50/80 text-slate-500 border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-4 font-semibold">Oferta</th>
                            <th className="py-2.5 px-4 font-semibold">Papel na Escada</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Ticket</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Margem Líq.</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Vendas Reais</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Receita Atribuída</th>
                            <th className="py-2.5 px-4 font-semibold text-right">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {sortedBrandLadderProducts.map((pp) => (
                            <tr key={pp.product.id} className="hover:bg-slate-50/60">
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-900">{pp.product.name}</div>
                                <div className="text-[11px] text-slate-500">
                                  {pp.product.platform || 'Plataforma não informada'} · {pp.linkedFunnelsCount} funil(is)
                                </div>
                              </td>
                              <td className={`py-3 px-4 font-medium ${getRoleAccentText(pp.product.role)}`}>
                                {VALUE_LADDER_ROLE_LABELS[pp.product.role]}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                                {formatCurrencyBRL(pp.product.avgTicket)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                                {pp.netMarginPct}%
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                                {formatNumberBR(pp.salesCount)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-emerald-700">
                                {formatCurrencyBRL(pp.revenue)}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  {onOpenOrCreateEntityFunnel && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenOrCreateEntityFunnel(
                                          'product',
                                          pp.product.id,
                                          pp.product.name,
                                          pp.product.childFunnelId,
                                        )
                                      }
                                      className={`px-2 py-1 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                                        pp.product.childFunnelId
                                          ? 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                                          : 'border-slate-200 bg-white text-slate-600 hover:text-indigo-700 hover:border-indigo-300'
                                      }`}
                                      title={pp.product.childFunnelId ? 'Abrir funil do produto' : 'Criar funil para este produto'}
                                    >
                                      <Layers className="w-3 h-3" />
                                      {pp.product.childFunnelId ? 'Funil' : '+ Funil'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openEditProductModal(pp.product)}
                                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-300 cursor-pointer"
                                    title="Editar produto"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  {confirmDelete?.kind === 'product' && confirmDelete.id === pp.product.id ? (
                                    <button
                                      type="button"
                                      disabled={busyAction}
                                      onClick={handleExecuteDelete}
                                      className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-semibold cursor-pointer"
                                    >
                                      Confirmar
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDelete({ kind: 'product', id: pp.product.id })}
                                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-300 cursor-pointer"
                                      title="Excluir produto"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* BRAND TAB 2: FUNNELS LINKED TO BRAND */}
              {brandTab === 'funnels' && (
                <div className="space-y-4">
                  {/* Link Existing Funnel Bar */}
                  <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <Link2 className="w-4 h-4 text-blue-600 shrink-0" />
                      <span>Vincular um funil avulso ou de outra marca para {activeBrandPerf.brand.name}:</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={linkFunnelPickerId}
                        onChange={(e) => setLinkFunnelPickerId(e.target.value)}
                        className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white text-slate-800 max-w-[240px]"
                      >
                        <option value="">Selecionar funil existente...</option>
                        {linkableFunnels.map((lf) => (
                          <option key={lf.id} value={lf.id}>
                            {lf.name} {lf.brandId ? '(outra marca)' : '(avulso)'}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!linkFunnelPickerId || busyAction}
                        onClick={async () => {
                          if (!linkFunnelPickerId) return;
                          setBusyAction(true);
                          try {
                            await onAssignFunnelToBrand(linkFunnelPickerId, activeBrandPerf.brand.id);
                            setLinkFunnelPickerId('');
                          } finally {
                            setBusyAction(false);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Vincular Funil
                      </button>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                    {brandFunnels.length === 0 ? (
                      <div className="p-8 text-center space-y-2">
                        <FolderKanban className="w-7 h-7 text-slate-300 mx-auto" />
                        <div className="text-xs font-medium text-slate-600">
                          Nenhum funil vinculado a {activeBrandPerf.brand.name} ainda.
                        </div>
                      </div>
                    ) : (
                      brandFunnels.map((f) => {
                        const k = computeFunnelKPIs(f);
                        const linkedProdCount = new Set(f.nodes.map((n) => n.productId).filter(Boolean)).size;
                        return (
                          <div
                            key={f.id}
                            className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 text-[11px] text-slate-500">
                                <span>{FUNNEL_CATEGORY_LABELS[f.category]}</span>
                                <span>·</span>
                                <span>{f.nodes.length} nós</span>
                                <span>·</span>
                                <span>{linkedProdCount} produto(s) vinculados</span>
                              </div>
                              <div className="text-sm font-semibold text-slate-900 truncate">{f.name}</div>
                            </div>

                            <div className="flex items-center gap-4 shrink-0">
                              <div className="text-right font-mono tabular-nums text-xs">
                                <div className="font-semibold text-emerald-700">{formatCurrencyBRL(k.totalRevenue)}</div>
                                <div className="text-slate-500">
                                  {k.globalConversionRate}% conv · {k.roas}x
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onOpenFunnel(f.id, 'canvas')}
                                  title="Abrir Canvas"
                                  className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-300 bg-white cursor-pointer"
                                >
                                  <Network className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenFunnel(f.id, 'dashboard')}
                                  title="Abrir Dashboard"
                                  className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 hover:border-blue-300 bg-white cursor-pointer"
                                >
                                  <BarChart3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenFunnel(f.id, 'leads')}
                                  title="Abrir Fila Quente"
                                  className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-amber-600 hover:border-amber-300 bg-white cursor-pointer"
                                >
                                  <Flame className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() => onAssignFunnelToBrand(f.id, null)}
                                  title="Desvincular funil desta marca (torna avulso)"
                                  className="p-2 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-300 bg-white cursor-pointer"
                                >
                                  <Unlink className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {/* BRAND TAB 3: AI PLAYBOOKS & OWNER ROSTER */}
              {brandTab === 'brain' && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                          <Sparkles className="w-4 h-4 text-blue-600" />
                          Playbooks & Regras Globais da Marca
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Lidos automaticamente pelo Arquiteto IA e Auditor ao gerar ou otimizar qualquer funil desta marca.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPlaybookModal({
                            brandId: activeBrandPerf.brand.id,
                            title: '',
                            category: 'oferta',
                            content: '',
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Nova Regra
                      </button>
                    </div>

                    <div className="divide-y divide-slate-100">
                      {(activeBrandPerf.brand.playbooks ?? []).length === 0 ? (
                        <div className="p-8 text-center space-y-2">
                          <BookOpen className="w-7 h-7 text-slate-300 mx-auto" />
                          <div className="text-xs text-slate-500">
                            Nenhuma regra global cadastrada nesta marca ainda.
                          </div>
                        </div>
                      ) : (
                        (activeBrandPerf.brand.playbooks ?? []).map((pb) => (
                          <div key={pb.id} className="p-4 space-y-1.5 hover:bg-slate-50/60">
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600">
                                  {BRAND_PLAYBOOK_CATEGORY_LABELS[pb.category]}
                                </span>
                                <span className="text-slate-300">·</span>
                                <h3 className="text-xs font-bold text-slate-900 truncate">{pb.title}</h3>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPlaybookModal({
                                      brandId: activeBrandPerf.brand.id,
                                      editingId: pb.id,
                                      title: pb.title,
                                      category: pb.category,
                                      content: pb.content,
                                    })
                                  }
                                  className="text-slate-400 hover:text-blue-600 cursor-pointer"
                                  title="Editar regra"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePlaybook(activeBrandPerf.brand, pb.id)}
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                  title="Remover regra"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <p className="text-xs text-slate-600 leading-relaxed">{pb.content}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Brand Owner Roster */}
                  <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                    <div>
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                        <Users className="w-4 h-4 text-slate-600" />
                        Equipe Round-Robin da Marca
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Distribuição automática herdada por novos funis e na Fila Quente desta marca.
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newOwnerName}
                        onChange={(e) => setNewOwnerName(e.target.value)}
                        placeholder="Ex: Ana · Recuperação"
                        className="flex-1 min-w-0 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                      />
                      <button
                        type="button"
                        disabled={busyAction || !newOwnerName.trim()}
                        onClick={() => handleAddOwner({ kind: 'brand', item: activeBrandPerf.brand })}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-semibold cursor-pointer shrink-0"
                      >
                        Add
                      </button>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {(activeBrandPerf.brand.ownerRoster ?? []).map((owner) => (
                        <div key={owner} className="py-2 flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-800">{owner}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveOwner({ kind: 'brand', item: activeBrandPerf.brand }, owner)}
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          >
                            Remover
                          </button>
                        </div>
                      ))}
                      {(activeBrandPerf.brand.ownerRoster ?? []).length === 0 && (
                        <div className="py-3 text-xs text-slate-400">
                          Sem equipe dedicada. Novos funis herdam a equipe da empresa.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {brandTab === 'finance' && (
                <ScopedBusinessDataPanel
                  scope={{
                    companyId: activeBrandPerf.brand.companyId,
                    brandId: activeBrandPerf.brand.id,
                  }}
                  scopeLabel={activeBrandPerf.brand.name}
                  companies={companies}
                  brands={[activeBrandPerf.brand]}
                  products={sortedBrandLadderProducts.map((p) => p.product)}
                  funnels={brandFunnels}
                  allowedTabs={['profit', 'orders', 'customers', 'ads', 'snapshots']}
                  initialTab="profit"
                />
              )}

              {brandTab === 'channels' && (
                <ScopedBusinessDataPanel
                  scope={{
                    companyId: activeBrandPerf.brand.companyId,
                    brandId: activeBrandPerf.brand.id,
                  }}
                  scopeLabel={activeBrandPerf.brand.name}
                  companies={companies}
                  brands={[activeBrandPerf.brand]}
                  products={sortedBrandLadderProducts.map((p) => p.product)}
                  funnels={brandFunnels}
                  allowedTabs={['channels']}
                  initialTab="channels"
                />
              )}
            </>
          )}
        </div>
      </main>

      {/* MODAL: COMPANY CREATE/EDIT */}
      {companyModal?.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCompany}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {companyModal.editingId ? 'Editar Empresa' : 'Nova Empresa'}
              </h3>
              <button
                type="button"
                onClick={() => setCompanyModal(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nome da Empresa *</label>
                <input
                  type="text"
                  required
                  value={companyModal.name}
                  onChange={(e) => setCompanyModal({ ...companyModal, name: e.target.value })}
                  placeholder="Ex: Vektor Digital Holding"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Segmento / Mercado</label>
                <input
                  type="text"
                  value={companyModal.segment}
                  onChange={(e) => setCompanyModal({ ...companyModal, segment: e.target.value })}
                  placeholder="Ex: Educação, SaaS, E-commerce"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Site / Domínio Principal</label>
                <input
                  type="text"
                  value={companyModal.website}
                  onChange={(e) => setCompanyModal({ ...companyModal, website: e.target.value })}
                  placeholder="https://suaempresa.com.br"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Cor do Monograma</label>
                <div className="flex items-center gap-2">
                  {COMPANY_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setCompanyModal({ ...companyModal, color: c })}
                      className={`w-7 h-7 rounded-lg cursor-pointer transition-transform ${
                        companyModal.color === c ? 'ring-2 ring-offset-2 ring-blue-600 scale-105' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCompanyModal(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Salvar Empresa
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: BRAND CREATE/EDIT */}
      {brandModal?.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveBrand}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {brandModal.editingId ? 'Editar Marca' : 'Nova Marca'}
              </h3>
              <button
                type="button"
                onClick={() => setBrandModal(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nome da Marca *</label>
                <input
                  type="text"
                  required
                  value={brandModal.name}
                  onChange={(e) => setBrandModal({ ...brandModal, name: e.target.value })}
                  placeholder="Ex: Método Core"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Posicionamento & Promessa</label>
                <textarea
                  rows={2}
                  value={brandModal.positioning}
                  onChange={(e) => setBrandModal({ ...brandModal, positioning: e.target.value })}
                  placeholder="O que esta marca resolve e para qual público?"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tom de Voz (usado pela IA)</label>
                <input
                  type="text"
                  value={brandModal.toneOfVoice}
                  onChange={(e) => setBrandModal({ ...brandModal, toneOfVoice: e.target.value })}
                  placeholder="Ex: Direto, técnico, zero promessa milagrosa"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Site da Marca</label>
                <input
                  type="text"
                  value={brandModal.website}
                  onChange={(e) => setBrandModal({ ...brandModal, website: e.target.value })}
                  placeholder="https://suamarca.com.br"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBrandModal(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Salvar Marca
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: PRODUCT CREATE/EDIT */}
      {productModal?.open && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveProduct}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {productModal.editingId ? 'Editar Oferta / Produto' : 'Novo Produto na Escada de Valor'}
              </h3>
              <button
                type="button"
                onClick={() => setProductModal(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nome do Produto *</label>
                  <input
                    type="text"
                    required
                    value={productModal.name}
                    onChange={(e) => setProductModal({ ...productModal, name: e.target.value })}
                    placeholder="Ex: Programa Método Core"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Papel na Escada</label>
                  <select
                    value={productModal.role}
                    onChange={(e) =>
                      setProductModal({ ...productModal, role: e.target.value as ValueLadderRole })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500"
                  >
                    {VALUE_LADDER_ROLE_ORDER.map((r) => (
                      <option key={r} value={r}>
                        {VALUE_LADDER_ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ticket Médio (R$)</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={productModal.avgTicket}
                    onChange={(e) => setProductModal({ ...productModal, avgTicket: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Custo / Taxas (R$)</label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={productModal.unitCost}
                    onChange={(e) => setProductModal({ ...productModal, unitCost: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono tabular-nums focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Plataforma</label>
                  <input
                    type="text"
                    value={productModal.platform}
                    onChange={(e) => setProductModal({ ...productModal, platform: e.target.value })}
                    placeholder="Hotmart, Kiwify..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">URL do Checkout / Oferta</label>
                <input
                  type="text"
                  value={productModal.checkoutUrl}
                  onChange={(e) => setProductModal({ ...productModal, checkoutUrl: e.target.value })}
                  placeholder="https://pay.hotmart.com/..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Descrição Curta</label>
                <textarea
                  rows={2}
                  value={productModal.description}
                  onChange={(e) => setProductModal({ ...productModal, description: e.target.value })}
                  placeholder="Entregáveis ou regra de exibição no funil"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setProductModal(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Salvar Produto
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: PLAYBOOK CREATE/EDIT */}
      {playbookModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePlaybook}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                {playbookModal.editingId ? 'Editar Regra Global' : 'Nova Regra / Playbook da Marca'}
              </h3>
              <button
                type="button"
                onClick={() => setPlaybookModal(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Título *</label>
                <input
                  type="text"
                  required
                  value={playbookModal.title}
                  onChange={(e) => setPlaybookModal({ ...playbookModal, title: e.target.value })}
                  placeholder="Ex: Política de Janela 24h Meta"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Categoria</label>
                <select
                  value={playbookModal.category}
                  onChange={(e) =>
                    setPlaybookModal({
                      ...playbookModal,
                      category: e.target.value as BrandPlaybookCategory,
                    })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-blue-500"
                >
                  {(Object.keys(BRAND_PLAYBOOK_CATEGORY_LABELS) as BrandPlaybookCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {BRAND_PLAYBOOK_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Regra / Diretriz *</label>
                <textarea
                  rows={4}
                  required
                  value={playbookModal.content}
                  onChange={(e) => setPlaybookModal({ ...playbookModal, content: e.target.value })}
                  placeholder="Descreva a diretriz que a IA e a equipe devem seguir nos funis desta marca."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPlaybookModal(null)}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Salvar Regra
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
