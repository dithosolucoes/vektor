import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, Code2, FileArchive, FileText, Flame, GitBranch, LogOut, Network, Plus, Search, Sparkles, Zap } from 'lucide-react';
import { AiFunnelCreatorModal } from './components/AiFunnelCreatorModal';
import { AuthLoginScreen } from './components/AuthLoginScreen';
import { BrainItemDrawer } from './components/BrainItemDrawer';
import { BrainWorkspacePage } from './components/BrainWorkspacePage';
import { CompaniesPage } from './components/CompaniesPage';
import { ControlTowerPage } from './components/ControlTowerPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExecutiveSummaryView } from './components/ExecutiveSummaryView';
import { FunnelCanvas } from './components/FunnelCanvas';
import { FunnelDashboardView } from './components/FunnelDashboardView';
import { FunnelLibraryModal } from './components/FunnelLibraryModal';
import { FunnelPackageModal } from './components/FunnelPackageModal';
import { FunnelsListPage } from './components/FunnelsListPage';
import { FunnelVariationsView } from './components/FunnelVariationsView';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { HotQueueView } from './components/HotQueueView';
import { IntegrationsPage } from './components/IntegrationsPage';
import { JsonModal } from './components/JsonModal';
import { LeftSidebar, type NavSection } from './components/LeftSidebar';
import { OperationPage } from './components/OperationPage';
import { OverviewPage } from './components/OverviewPage';
import { PresentationModal } from './components/PresentationModal';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { ShareLinkManagerModal } from './components/ShareLinkManagerModal';
import { SubfunnelQuickModal } from './components/SubfunnelQuickModal';
import { TemplatesPage } from './components/TemplatesPage';
import {
  createBrainItemApi,
  fetchBrainStateApi,
  updateBrainItemApi,
  updateBrainTaskApi,
  upsertBrainGoalApi,
} from './lib/brainApi';
import { fetchFunnelAssets } from './lib/funnelAssetsApi';
import { subscribeToRealtimeStream } from './lib/realtimeClient';
import {
  fetchAuthStatusApi,
  fetchMaestroStateApi,
  logoutSession,
  type AuthStatusResponse,
} from './lib/productionApi';
import type { BrainGoal, BrainItem, BrainState, BrainTask, UniversalSearchResult } from './shared/brainTypes';
import {
  activateFunnelVersionApi,
  advanceLeadStageApi,
  anonymizeLeadApi,
  applyVariationApi,
  assignFunnelToBrandApi,
  createBrandApi,
  createCompanyApi,
  createFunnelApi,
  createLeadApi,
  createManualVariationApi,
  createProductApi,
  createSubfunnelForEntityApi,
  deleteBrandApi,
  deleteCompanyApi,
  deleteFunnelApi,
  deleteProductApi,
  deleteVariationApi,
  discardFunnelDraftApi,
  duplicateFunnelApi,
  exportLeadLgpdApi,
  fetchEnterpriseCatalogApi,
  fetchFunnels,
  generateAiSubfunnelForNodeApi,
  generateAiVariationsApi,
  importFunnelJsonApi,
  ingestEventApi,
  linkExistingSubfunnelApi,
  optOutLeadApi,
  publishFunnelDraftApi,
  recordFunnelVersionApi,
  sendFunnelPresenceApi,
  sendLeadMessageApi,
  syncFunnelRecordsApi,
  syncNodeRollupApi,
  toggleVariationApi,
  unlinkSubfunnelApi,
  updateBrandApi,
  updateCompanyApi,
  updateFunnelApi,
  updateLeadApi,
  updateProductApi,
  updateVariationGraphApi,
} from './lib/api';
import { computeLeadUrgency } from './shared/funnelMath';
import type { FunnelTemplate } from './shared/templates';
import type {
  AbTestStatsInput,
  BrandRecord,
  CompanyRecord,
  DateRangePeriod,
  Funnel,
  FunnelAssetRecord,
  FunnelCategory,
  FunnelEdge,
  FunnelNode,
  FunnelOwnerEntityType,
  FunnelStatus,
  FunnelVariation,
  LeadRecord,
  ProductRecord,
  ValueLadderRole,
} from './shared/types';

type BuilderSubTab = 'summary' | 'canvas' | 'dashboard' | 'queue' | 'variations';

export default function App() {
  const [section, setSection] = useState<NavSection>('builder');
  const [builderSubTab, setBuilderSubTab] = useState<BuilderSubTab>('canvas');
  const [period, setPeriod] = useState<DateRangePeriod>('all');
  const [previewVariationId, setPreviewVariationId] = useState<string>('control');

  const [funnels, setFunnels] = useState<Funnel[]>([]);
  const [companies, setCompanies] = useState<CompanyRecord[]>([]);
  const [brands, setBrands] = useState<BrandRecord[]>([]);
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [activeFunnelId, setActiveFunnelId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [jsonModalOpen, setJsonModalOpen] = useState(false);
  const [aiCreatorOpen, setAiCreatorOpen] = useState(false);
  const [jsonModalInitialTab, setJsonModalInitialTab] = useState<
    'import' | 'layers' | 'feed' | 'export' | 'optimize_ai' | 'doc_ai' | undefined
  >(undefined);
  const [jsonModalFeedTarget, setJsonModalFeedTarget] = useState<
    { funnelId: string; label: string; ownerType?: FunnelOwnerEntityType; ownerId?: string } | undefined
  >(undefined);
  const [subfunnelPopup, setSubfunnelPopup] = useState<{
    funnelId: string;
    parentCtx?: {
      parentFunnelId: string;
      nodeId?: string;
      ownerEntityType: FunnelOwnerEntityType;
      ownerEntityId: string;
      ownerEntityLabel: string;
    };
  } | null>(null);
  const [packageModalOpen, setPackageModalOpen] = useState(false);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [libraryModalOpen, setLibraryModalOpen] = useState(false);
  const [presentationFunnelId, setPresentationFunnelId] = useState<string | null>(null);
  const [shareModalFunnelId, setShareModalFunnelId] = useState<string | null>(null);
  const [assetsRefreshToken, setAssetsRefreshToken] = useState(0);
  const [openAssetsSignal, setOpenAssetsSignal] = useState(0);

  const [brain, setBrain] = useState<BrainState | null>(null);
  const [activeBrainItemId, setActiveBrainItemId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [captureOpen, setCaptureOpen] = useState(false);

  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [forceLoginView, setForceLoginView] = useState(false);
  const [conflictState, setConflictState] = useState<{
    pendingFunnel: Funnel;
    serverFunnel: Funnel;
  } | null>(null);
  const [presenceClientId] = useState(
    () => `tab-${Math.random().toString(36).slice(2, 10)}`,
  );
  const [editorsByFunnel, setEditorsByFunnel] = useState<
    Record<string, Array<{ clientId: string; userName: string; updatedAt: number }>>
  >({});

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    let active = true;
    const pollApprovals = async () => {
      try {
        const st = await fetchMaestroStateApi();
        if (active) setPendingApprovalsCount(st.pendingApprovals?.length ?? st.stats?.awaitingApproval ?? 0);
      } catch {
        // Ignore transient offline/unauthenticated errors on background badge poll
      }
    };
    void pollApprovals();
    const timer = setInterval(() => {
      void pollApprovals();
    }, 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const refreshBrain = useCallback(
    async (msg?: string) => {
      try {
        const next = await fetchBrainStateApi();
        setBrain(next);
        if (msg) showToast(msg);
      } catch {
        // non-blocking
      }
    },
    [showToast],
  );

  const loadFunnels = useCallback(async () => {
    try {
      const [res, ent, br] = await Promise.all([
        fetchFunnels(),
        fetchEnterpriseCatalogApi().catch(() => ({ companies: [], brands: [], products: [] })),
        fetchBrainStateApi().catch(() => null),
      ]);
      setFunnels(res.funnels);
      setCompanies(ent.companies);
      setBrands(ent.brands);
      setProducts(ent.products);
      if (br) setBrain(br);
      setActiveFunnelId((prev) => {
        if (prev && res.funnels.some((f) => f.id === prev)) return prev;
        return res.funnels[0]?.id ?? null;
      });
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar funis.');
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const status = await fetchAuthStatusApi();
      setAuthStatus(status);
      return status;
    } catch {
      return null;
    } finally {
      setAuthLoaded(true);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const status = await refreshAuth();
      const blocked =
        status && (status.requireLogin || status.failClosedInProd) && !status.currentUser;
      if (!blocked) {
        await loadFunnels();
      } else {
        setLoading(false);
      }
    })();
  }, [refreshAuth, loadFunnels]);

  const handleAuthChanged = useCallback(async () => {
    const status = await refreshAuth();
    const blocked =
      status && (status.requireLogin || status.failClosedInProd) && !status.currentUser;
    if (blocked) {
      setFunnels([]);
      setCompanies([]);
      setBrands([]);
      setProducts([]);
      setActiveFunnelId(null);
      return;
    }
    await loadFunnels();
  }, [refreshAuth, loadFunnels]);

  const handleAccountClick = useCallback(() => {
    logoutSession();
    setForceLoginView(true);
    void handleAuthChanged();
  }, [handleAuthChanged]);

  const isLoginGateActive = Boolean(
    authLoaded &&
      authStatus &&
      (authStatus.requireLogin || authStatus.failClosedInProd) &&
      !authStatus.currentUser,
  );
  const currentUser = authStatus?.currentUser ?? null;
  const isRestrictedRole = Boolean(
    currentUser && (currentUser.role === 'viewer' || currentUser.role === 'sales'),
  );
  const hiddenNavSections = useMemo<NavSection[]>(
    () =>
      isRestrictedRole
        ? ['companies', 'integrations', 'control_tower', 'templates', 'operation']
        : [],
    [isRestrictedRole],
  );

  useEffect(() => {
    if (isRestrictedRole && hiddenNavSections.includes(section)) {
      setSection(activeFunnelId || funnels.length > 0 ? 'builder' : 'funnels');
    }
  }, [isRestrictedRole, hiddenNavSections, section, activeFunnelId, funnels.length]);

  // Live SSE updates (share opens/reviews, publishes, webhooks, critical alerts)
  useEffect(() => {
    if (!authLoaded || isLoginGateActive) return;
    return subscribeToRealtimeStream((event) => {
      if (event.type === 'share:opened') {
        showToast(event.title || 'Link isolado aberto agora');
      } else if (event.type === 'share:review') {
        showToast(event.title || 'Novo feedback recebido no link isolado');
      } else if (event.type === 'alert:critical') {
        showToast(event.title || event.message || 'Alerta operacional crítico');
      } else if (event.type === 'funnel:published' || event.type === 'webhook:event') {
        void loadFunnels();
      } else if (event.type === 'presence:update' && event.funnelId && Array.isArray(event.editors)) {
        setEditorsByFunnel((prev) => ({
          ...prev,
          [event.funnelId!]: event.editors!,
        }));
      }
    });
  }, [authLoaded, isLoginGateActive, showToast, loadFunnels]);

  // Broadcast live presence when editing a funnel in the canvas
  useEffect(() => {
    if (!authLoaded || isLoginGateActive || section !== 'builder' || !activeFunnelId) return;
    const userName = currentUser?.name || currentUser?.email || 'Operador';
    const ping = () => {
      void sendFunnelPresenceApi(activeFunnelId, {
        clientId: presenceClientId,
        userName,
        active: true,
      })
        .then((res) => {
          setEditorsByFunnel((prev) => ({ ...prev, [activeFunnelId]: res.editors }));
        })
        .catch(() => {
          // non-blocking
        });
    };
    ping();
    const timer = window.setInterval(ping, 20_000);
    return () => {
      window.clearInterval(timer);
      void sendFunnelPresenceApi(activeFunnelId, {
        clientId: presenceClientId,
        userName,
        active: false,
      }).catch(() => {
        // non-blocking
      });
    };
  }, [authLoaded, isLoginGateActive, section, activeFunnelId, presenceClientId, currentUser]);

  // Honor ?present=<funnelId> read-only share link on initial load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const presentId = params.get('present');
    if (presentId) {
      setPresentationFunnelId(presentId);
    }
  }, []);

  // Global Ctrl+K / Cmd+K search shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const activeFunnel = useMemo(
    () => funnels.find((f) => f.id === activeFunnelId) ?? funnels[0] ?? null,
    [funnels, activeFunnelId],
  );

  const presentationFunnel = useMemo(() => {
    if (!presentationFunnelId) return null;
    return funnels.find((f) => f.id === presentationFunnelId) ?? null;
  }, [funnels, presentationFunnelId]);

  const urgentQueueCount = useMemo(() => {
    if (!activeFunnel) return 0;
    return (activeFunnel.leads ?? []).filter((l) => {
      const u = computeLeadUrgency(l);
      return (
        u.followUpStatus === 'overdue' ||
        u.followUpStatus === 'due_soon' ||
        u.whatsappWindowStatus === 'expiring_soon'
      );
    }).length;
  }, [activeFunnel]);

  const openFunnel = (id: string, subTab: BuilderSubTab = 'canvas') => {
    setActiveFunnelId(id);
    setPreviewVariationId('control');
    setBuilderSubTab(subTab);
    setSection('builder');
  };

  const handleSaveFunnel = async (updated: Funnel, silent = false) => {
    const known = funnels.find((f) => f.id === updated.id);
    try {
      const res = await updateFunnelApi(updated.id, {
        ...updated,
        expectedUpdatedAt: known?.updatedAt,
      });
      setConflictState(null);
      setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
      if (!silent) showToast('Funil salvo no servidor.');
    } catch (err: unknown) {
      const e = err as { status?: number; code?: string; currentFunnel?: Funnel };
      if (e?.status === 409 && e.code === 'FUNNEL_CONFLICT' && e.currentFunnel) {
        setConflictState({ pendingFunnel: updated, serverFunnel: e.currentFunnel });
        showToast('Conflito detectado: este funil foi alterado por outra aba/usuário.');
        return;
      }
      throw err;
    }
  };

  const handleForceOverwriteConflict = async () => {
    if (!conflictState) return;
    const res = await updateFunnelApi(conflictState.pendingFunnel.id, conflictState.pendingFunnel);
    setConflictState(null);
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast('Sua versão foi salva por cima da anterior.');
  };

  const handleCreateFunnel = async (payload: {
    name: string;
    category: FunnelCategory;
    description: string;
    companyId?: string;
    brandId?: string;
  }) => {
    const res = await createFunnelApi({
      name: payload.name,
      category: payload.category,
      description: payload.description,
      companyId: payload.companyId,
      brandId: payload.brandId,
      mode: 'simulate',
      status: 'ativo',
    });
    setFunnels((prev) => [res.funnel, ...prev]);
    openFunnel(res.funnel.id, 'canvas');
    showToast('Novo funil criado.');
  };

  const handleUseTemplate = async (tpl: FunnelTemplate) => {
    const res = await createFunnelApi({
      name: tpl.name,
      description: tpl.description,
      category: tpl.category,
      mode: tpl.mode ?? 'simulate',
      status: 'ativo',
      zones: tpl.zones ? JSON.parse(JSON.stringify(tpl.zones)) : undefined,
      nodes: JSON.parse(JSON.stringify(tpl.nodes)),
      edges: JSON.parse(JSON.stringify(tpl.edges)),
    });
    setFunnels((prev) => [res.funnel, ...prev]);
    openFunnel(res.funnel.id, 'canvas');
    showToast(`Modelo "${tpl.name}" carregado no Canvas.`);
  };

  const handleImportJson = async (parsedJson: unknown) => {
    const res = await importFunnelJsonApi(parsedJson);
    setFunnels((prev) => {
      const exists = prev.some((f) => f.id === res.funnel.id);
      if (exists) return prev.map((f) => (f.id === res.funnel.id ? res.funnel : f));
      return [res.funnel, ...prev];
    });
    openFunnel(res.funnel.id, 'canvas');
    showToast(`Funil "${res.funnel.name}" construído via JSON.`);
  };

  // Universal Fractal Sub-Funnel Handlers
  const handleCreateSubfunnelForNode = async (
    parentFunnelId: string,
    node: FunnelNode,
    migrateLegacy = false,
    mode: 'suggested' | 'empty' | 'ai' = 'suggested',
  ): Promise<Funnel | null> => {
    try {
      let childFunnel: Funnel;
      let rationaleMsg = '';
      if (mode === 'ai') {
        const res = await generateAiSubfunnelForNodeApi({
          parentFunnelId,
          nodeId: node.id,
        });
        childFunnel = res.childFunnel;
        rationaleMsg = res.rationale ? ` — ${res.rationale.slice(0, 90)}` : '';
      } else {
        const res = await createSubfunnelForEntityApi({
          name: `Subfunil · ${node.label}`,
          ownerEntityType: 'node',
          ownerEntityId: node.id,
          ownerEntityLabel: node.label,
          parentFunnelId,
          migrateLegacySubflow: migrateLegacy,
          emptyMode: mode === 'empty',
        });
        childFunnel = res.childFunnel;
      }
      await loadFunnels();
      showToast(
        mode === 'ai'
          ? `Subfunil criado com IA para "${node.label}"${rationaleMsg}`
          : mode === 'empty'
            ? `Subfunil livre criado dentro de "${node.label}".`
            : `Subfunil criado dentro de "${node.label}".`,
      );
      setSubfunnelPopup({
        funnelId: childFunnel.id,
        parentCtx: {
          parentFunnelId,
          nodeId: node.id,
          ownerEntityType: 'node',
          ownerEntityId: node.id,
          ownerEntityLabel: node.label,
        },
      });
      return childFunnel;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao criar subfunil.';
      showToast(msg);
      throw err;
    }
  };

  const handleLinkSubfunnelForNode = async (
    parentFunnelId: string,
    node: FunnelNode,
    childFunnelId: string,
    relation: 'linked' | 'owned',
  ) => {
    try {
      await linkExistingSubfunnelApi({
        childFunnelId,
        ownerEntityType: 'node',
        ownerEntityId: node.id,
        ownerEntityLabel: node.label,
        parentFunnelId,
        relation,
      });
      await loadFunnels();
      showToast(`Subfunil vinculado a "${node.label}".`);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Erro ao vincular subfunil.');
    }
  };

  const handleUnlinkSubfunnelForNode = async (parentFunnelId: string, node: FunnelNode) => {
    await unlinkSubfunnelApi({
      ownerEntityType: 'node',
      ownerEntityId: node.id,
      parentFunnelId,
    });
    await loadFunnels();
    showToast('Vínculo de subfunil removido.');
  };

  const handleSyncNodeRollup = async (parentFunnelId: string, nodeId: string) => {
    const res = await syncNodeRollupApi(parentFunnelId, nodeId);
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast('Métricas do card sincronizadas pelo subfunil (roll-up).');
  };

  const handleOpenOrCreateBrainSubfunnel = async (item: BrainItem) => {
    if (item.childFunnelId && funnels.some((f) => f.id === item.childFunnelId)) {
      setSubfunnelPopup({ funnelId: item.childFunnelId });
      return;
    }
    const res = await createSubfunnelForEntityApi({
      name: `Subfunil · ${item.title}`,
      ownerEntityType: 'brain_item',
      ownerEntityId: item.id,
      ownerEntityLabel: item.title,
      parentFunnelId: item.funnelId,
      companyId: item.companyId,
      brandId: item.brandId,
    });
    await updateBrainItemApi(item.id, { childFunnelId: res.childFunnel.id }).catch(() => {});
    await Promise.all([loadFunnels(), refreshBrain()]);
    setSubfunnelPopup({ funnelId: res.childFunnel.id });
    showToast(`Subfunil criado para "${item.title}".`);
  };

  const handleOpenOrCreateBrainTaskSubfunnel = async (task: BrainTask) => {
    if (task.childFunnelId && funnels.some((f) => f.id === task.childFunnelId)) {
      setSubfunnelPopup({ funnelId: task.childFunnelId });
      return;
    }
    const res = await createSubfunnelForEntityApi({
      name: `Subfunil · ${task.title}`,
      ownerEntityType: 'task',
      ownerEntityId: task.id,
      ownerEntityLabel: task.title,
      parentFunnelId: task.funnelId,
    });
    await updateBrainTaskApi(task.id, { childFunnelId: res.childFunnel.id }).catch(() => {});
    await Promise.all([loadFunnels(), refreshBrain()]);
    setSubfunnelPopup({ funnelId: res.childFunnel.id });
    showToast(`Subfunil criado para a tarefa "${task.title}".`);
  };

  const handleOpenOrCreateBrainGoalSubfunnel = async (goal: BrainGoal) => {
    if (goal.childFunnelId && funnels.some((f) => f.id === goal.childFunnelId)) {
      setSubfunnelPopup({ funnelId: goal.childFunnelId });
      return;
    }
    const res = await createSubfunnelForEntityApi({
      name: `Subfunil · ${goal.title}`,
      ownerEntityType: 'goal',
      ownerEntityId: goal.id,
      ownerEntityLabel: goal.title,
    });
    await upsertBrainGoalApi({
      id: goal.id,
      title: goal.title,
      metricName: goal.metricName,
      currentValue: goal.currentValue,
      targetValue: goal.targetValue,
      unit: goal.unit,
      periodLabel: goal.periodLabel,
      ownerName: goal.ownerName,
      childFunnelId: res.childFunnel.id,
    }).catch(() => {});
    await Promise.all([loadFunnels(), refreshBrain()]);
    setSubfunnelPopup({ funnelId: res.childFunnel.id });
    showToast(`Subfunil criado para a meta "${goal.title}".`);
  };

  const handleOpenOrCreateLinkedSubfunnel = async (
    ownerType: FunnelOwnerEntityType,
    ownerId: string,
    ownerLabel: string,
    parentFunnelId: string,
    existingChildFunnelId?: string,
  ) => {
    if (existingChildFunnelId && funnels.some((f) => f.id === existingChildFunnelId)) {
      setSubfunnelPopup({ funnelId: existingChildFunnelId });
      return;
    }
    const res = await createSubfunnelForEntityApi({
      name: `Subfunil · ${ownerLabel}`,
      ownerEntityType: ownerType,
      ownerEntityId: ownerId,
      ownerEntityLabel: ownerLabel,
      parentFunnelId,
    });
    await loadFunnels();
    setSubfunnelPopup({ funnelId: res.childFunnel.id });
    showToast(`Subfunil criado para "${ownerLabel}".`);
  };

  const [jsonModalAssets, setJsonModalAssets] = useState<FunnelAssetRecord[]>([]);

  useEffect(() => {
    if (jsonModalOpen && activeFunnelId) {
      void fetchFunnelAssets(activeFunnelId).then(setJsonModalAssets);
    }
  }, [jsonModalOpen, activeFunnelId]);

  const openJsonModalFor = (
    tab?: 'import' | 'layers' | 'feed' | 'export' | 'optimize_ai' | 'doc_ai',
    feedTarget?: { funnelId: string; label: string; ownerType?: FunnelOwnerEntityType; ownerId?: string },
  ) => {
    setJsonModalInitialTab(tab);
    setJsonModalFeedTarget(feedTarget);
    setJsonModalOpen(true);
  };

  const handleDuplicateFunnel = async (id: string) => {
    const res = await duplicateFunnelApi(id);
    setFunnels((prev) => [res.funnel, ...prev]);
    showToast('Funil duplicado.');
  };

  const handleDeleteFunnel = async (id: string) => {
    await deleteFunnelApi(id);
    setFunnels((prev) => {
      const next = prev.filter((f) => f.id !== id);
      if (activeFunnelId === id) {
        setActiveFunnelId(next[0]?.id ?? null);
        if (next.length === 0 && section === 'builder') setSection('funnels');
      }
      return next;
    });
    showToast('Funil removido.');
  };

  const handleToggleFunnelStatus = async (funnel: Funnel, nextStatus: FunnelStatus) => {
    const res = await updateFunnelApi(funnel.id, { status: nextStatus });
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
  };

  // Enterprise Organization Handlers
  const handleCreateCompany = async (payload: {
    name: string;
    segment?: string;
    website?: string;
    color?: string;
    ownerRoster?: string[];
  }) => {
    const res = await createCompanyApi(payload);
    setCompanies((prev) => [...prev, res.company]);
    showToast(`Empresa "${res.company.name}" criada.`);
    return res.company;
  };

  const handleUpdateCompany = async (
    id: string,
    patch: Partial<Omit<CompanyRecord, 'id' | 'createdAt'>>,
  ) => {
    const res = await updateCompanyApi(id, patch);
    setCompanies((prev) => prev.map((c) => (c.id === id ? res.company : c)));
    showToast('Empresa atualizada.');
    return res.company;
  };

  const handleDeleteCompany = async (id: string) => {
    await deleteCompanyApi(id);
    setCompanies((prev) => prev.filter((c) => c.id !== id));
    setBrands((prev) => prev.filter((b) => b.companyId !== id));
    setProducts((prev) => prev.filter((p) => p.companyId !== id));
    await loadFunnels();
    showToast('Empresa removida (funis mantidos como avulsos).');
  };

  const handleCreateBrand = async (payload: {
    companyId: string;
    name: string;
    positioning?: string;
    toneOfVoice?: string;
    website?: string;
    ownerRoster?: string[];
  }) => {
    const res = await createBrandApi(payload);
    setBrands((prev) => [...prev, res.brand]);
    showToast(`Marca "${res.brand.name}" criada.`);
    return res.brand;
  };

  const handleUpdateBrand = async (
    id: string,
    patch: Partial<Omit<BrandRecord, 'id' | 'companyId' | 'createdAt'>>,
  ) => {
    const res = await updateBrandApi(id, patch);
    setBrands((prev) => prev.map((b) => (b.id === id ? res.brand : b)));
    showToast('Marca atualizada.');
    return res.brand;
  };

  const handleDeleteBrand = async (id: string) => {
    await deleteBrandApi(id);
    setBrands((prev) => prev.filter((b) => b.id !== id));
    setProducts((prev) => prev.filter((p) => p.brandId !== id));
    await loadFunnels();
    showToast('Marca removida (funis desvinculados).');
  };

  const handleCreateProduct = async (payload: {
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
  }) => {
    const res = await createProductApi(payload);
    setProducts((prev) => [...prev, res.product]);
    showToast(`Produto "${res.product.name}" adicionado ao catálogo.`);
    return res.product;
  };

  const handleUpdateProduct = async (
    id: string,
    patch: Partial<Omit<ProductRecord, 'id' | 'companyId' | 'brandId' | 'createdAt'>>,
  ) => {
    const res = await updateProductApi(id, patch);
    setProducts((prev) => prev.map((p) => (p.id === id ? res.product : p)));
    showToast('Produto atualizado.');
    return res.product;
  };

  const handleDeleteProduct = async (id: string) => {
    await deleteProductApi(id);
    setProducts((prev) => prev.filter((p) => p.id !== id));
    showToast('Produto removido.');
  };

  const handleAssignFunnelToBrand = async (funnelId: string, brandId: string | null) => {
    const res = await assignFunnelToBrandApi(funnelId, brandId);
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast(brandId ? 'Funil vinculado à marca.' : 'Funil desvinculado (avulso).');
  };

  const handleCreateFunnelInBrand = async (brandId: string) => {
    const brand = brands.find((b) => b.id === brandId);
    const res = await createFunnelApi({
      name: brand ? `Funil · ${brand.name}` : 'Novo Funil',
      category: 'trafego',
      description: brand ? `Funil vinculado à marca ${brand.name}.` : '',
      companyId: brand?.companyId,
      brandId,
      mode: 'simulate',
      status: 'rascunho',
    });
    setFunnels((prev) => [res.funnel, ...prev]);
    openFunnel(res.funnel.id, 'canvas');
    showToast('Funil criado dentro da marca.');
  };

  // Control Tower & Governance Handlers
  const handlePublishFunnel = async (note?: string) => {
    if (!activeFunnel) return;
    const res = await publishFunnelDraftApi(activeFunnel.id, { note });
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast('Versão publicada ao vivo.');
  };

  const handleDiscardDraft = async () => {
    if (!activeFunnel) return;
    const res = await discardFunnelDraftApi(activeFunnel.id);
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast('Rascunho descartado. Versão publicada restaurada.');
  };

  const handleOptOutLead = async (leadId: string, reason?: string) => {
    if (!activeFunnel) return;
    const res = await optOutLeadApi(activeFunnel.id, leadId, reason);
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast('Contato adicionado à lista de bloqueio LGPD.');
  };

  const handleAnonymizeLead = async (leadId: string) => {
    if (!activeFunnel) return;
    const res = await anonymizeLeadApi(activeFunnel.id, leadId);
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast('Dados pessoais do lead anonimizados (receita preservada).');
  };

  const handleExportLeadLgpd = async (leadId: string) => {
    if (!activeFunnel) return;
    const payload = await exportLeadLgpdApi(activeFunnel.id, leadId);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lgpd-lead-${leadId}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Portabilidade de dados exportada em JSON.');
  };

  const handleSimulateEvent = async (
    nodeId: string,
    eventType: 'page_view' | 'lead' | 'purchase',
    value?: number,
  ) => {
    if (!activeFunnel) return;
    const res = await ingestEventApi(activeFunnel.id, {
      nodeId,
      eventType,
      quantity: eventType === 'page_view' ? 100 : 1,
      value: value ?? 0,
      source: 'workspace_simulator',
    });
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast('Evento registrado via API.');
  };

  const handleCreateLead = async (payload: Partial<LeadRecord>) => {
    if (!activeFunnel) return;
    const res = await createLeadApi(activeFunnel.id, payload);
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast(`Lead "${res.lead.name}" adicionado à Fila Quente.`);
  };

  const handleUpdateLead = async (leadId: string, patch: Partial<LeadRecord>) => {
    if (!activeFunnel) return;
    const res = await updateLeadApi(activeFunnel.id, leadId, patch);
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast('Lead atualizado.');
  };

  const handleAdvanceLead = async (leadId: string, targetNodeId?: string) => {
    if (!activeFunnel) return;
    const res = await advanceLeadStageApi(activeFunnel.id, leadId, targetNodeId);
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast(`Lead avançado para próxima etapa.`);
  };

  const handleSyncRecords = async () => {
    if (!activeFunnel) return;
    const res = await syncFunnelRecordsApi(activeFunnel.id);
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast('Métricas recalculadas pelos registros reais (Censo Real).');
  };

  const handleSendLeadMessage = async (
    leadId: string,
    payload: { text: string; templateName?: string; channel?: 'whatsapp' | 'email' | 'sms' },
  ) => {
    if (!activeFunnel) return;
    const res = await sendLeadMessageApi(activeFunnel.id, leadId, payload);
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast(
      res.deliveryProvider === 'local_queue'
        ? 'Mensagem registrada no histórico (modo local).'
        : `Disparo enviado via ${res.deliveryProvider}.`,
    );
  };

  const handleUpdateRoster = async (ownerRoster: string[]) => {
    if (!activeFunnel) return;
    const res = await updateFunnelApi(activeFunnel.id, { ownerRoster });
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast('Fila Round-Robin de responsáveis atualizada.');
  };

  const handleActivateVersion = async (versionId: string) => {
    if (!activeFunnel) return;
    const res = await activateFunnelVersionApi(activeFunnel.id, versionId);
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast(`Versão "${res.activatedVersion.label}" carregada.`);
  };

  const handleSaveVersionSnapshot = async () => {
    if (!activeFunnel) return;
    const nextNum = (activeFunnel.versions?.length ?? 0) + 1;
    const res = await recordFunnelVersionApi(activeFunnel.id, {
      label: `v${nextNum} · Manual`,
    });
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast(`Versão v${nextNum} salva no histórico.`);
  };

  const handleGenerateAiVariations = async (focusGoal?: string) => {
    if (!activeFunnel) return;
    const res = await generateAiVariationsApi(activeFunnel.id, focusGoal);
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    showToast(`${res.variations.length} variações inteligentes geradas.`);
  };

  const handleCreateManualVariation = async (payload: Partial<FunnelVariation>) => {
    if (!activeFunnel) return;
    const res = await createManualVariationApi(activeFunnel.id, payload);
    setFunnels((prev) =>
      prev.map((f) =>
        f.id === activeFunnel.id ? { ...f, variations: [res.variation, ...f.variations] } : f,
      ),
    );
    showToast('Variação criada.');
  };

  const handleToggleVariation = async (variationId: string, isActive: boolean) => {
    if (!activeFunnel) return;
    const res = await toggleVariationApi(activeFunnel.id, variationId, isActive);
    setFunnels((prev) =>
      prev.map((f) =>
        f.id === activeFunnel.id
          ? {
              ...f,
              variations: f.variations.map((v) => (v.id === variationId ? res.variation : v)),
            }
          : f,
      ),
    );
    showToast(isActive ? 'Variação ativada.' : 'Variação pausada.');
  };

  const handleSaveVariationGraph = async (
    variationId: string,
    nodes: FunnelNode[],
    edges: FunnelEdge[],
  ) => {
    if (!activeFunnel) return;
    const res = await updateVariationGraphApi(activeFunnel.id, variationId, { nodes, edges });
    setFunnels((prev) =>
      prev.map((f) =>
        f.id === activeFunnel.id
          ? {
              ...f,
              variations: f.variations.map((v) => (v.id === variationId ? res.variation : v)),
            }
          : f,
      ),
    );
    showToast('Variação atualizada no servidor.');
  };

  const handleSaveVariationAbStats = async (variationId: string, abStats: AbTestStatsInput) => {
    if (!activeFunnel) return;
    const res = await updateVariationGraphApi(activeFunnel.id, variationId, { abStats });
    setFunnels((prev) =>
      prev.map((f) =>
        f.id === activeFunnel.id
          ? {
              ...f,
              variations: f.variations.map((v) => (v.id === variationId ? res.variation : v)),
            }
          : f,
      ),
    );
    showToast('Dados estatísticos A/B salvos.');
  };

  const handleApplyVariation = async (variationId: string) => {
    if (!activeFunnel) return;
    const res = await applyVariationApi(activeFunnel.id, variationId);
    setFunnels((prev) => prev.map((f) => (f.id === res.funnel.id ? res.funnel : f)));
    setPreviewVariationId('control');
    setBuilderSubTab('canvas');
    showToast('Variação aplicada ao funil principal.');
  };

  const handleDeleteVariation = async (variationId: string) => {
    if (!activeFunnel) return;
    await deleteVariationApi(activeFunnel.id, variationId);
    setFunnels((prev) =>
      prev.map((f) =>
        f.id === activeFunnel.id
          ? { ...f, variations: f.variations.filter((v) => v.id !== variationId) }
          : f,
      ),
    );
    if (previewVariationId === variationId) setPreviewVariationId('control');
    showToast('Variação removida.');
  };

  const activeBrainItem: BrainItem | null = useMemo(() => {
    if (!brain || !activeBrainItemId) return null;
    return brain.items.find((i) => i.id === activeBrainItemId) ?? null;
  }, [brain, activeBrainItemId]);

  const handleSelectSearchResult = (res: UniversalSearchResult) => {
    if (res.entityType === 'company' || res.entityType === 'brand' || res.entityType === 'product') {
      setSection('companies');
      return;
    }
    if (res.entityType === 'funnel' && res.funnelId) {
      openFunnel(res.funnelId, 'canvas');
      return;
    }
    if (res.entityType === 'node' && res.funnelId) {
      openFunnel(res.funnelId, 'canvas');
      return;
    }
    if (res.entityType === 'lead' && res.funnelId) {
      openFunnel(res.funnelId, 'queue');
      return;
    }
    if (res.entityType === 'item' && res.itemId) {
      setSection('brain');
      setActiveBrainItemId(res.itemId);
      return;
    }
    if (res.entityType === 'task' || res.entityType === 'goal') {
      setSection('brain');
    }
  };

  const breadcrumbTitle =
    section === 'overview'
      ? 'Visão Geral'
      : section === 'brain'
        ? 'Cérebro Universal'
        : section === 'companies'
          ? 'Empresas & Marcas'
          : section === 'funnels'
            ? 'Todos os Funis'
            : section === 'templates'
              ? 'Modelos'
              : section === 'integrations'
                ? 'API & MCP'
                : section === 'control_tower'
                  ? 'Torre de Controle'
                  : section === 'operation'
                    ? 'Operação & Sistema'
                    : activeFunnel?.name ?? 'Editor de Funil';

  if (!authLoaded) {
    return (
      <div className="h-screen w-screen bg-[#000000] text-[#A1A1AA] flex items-center justify-center text-sm">
        Verificando sessão...
      </div>
    );
  }

  if ((isLoginGateActive || forceLoginView) && authStatus) {
    return (
      <AuthLoginScreen
        authStatus={authStatus}
        onCancel={!isLoginGateActive ? () => setForceLoginView(false) : undefined}
        onAuthenticated={async () => {
          setForceLoginView(false);
          await handleAuthChanged();
        }}
      />
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#000000] text-slate-900">
      {/* Narrow Left Rail Sidebar */}
      <LeftSidebar
        activeSection={section}
        onSelectSection={(next) => {
          if (next === 'builder' && !activeFunnel) {
            setSection('funnels');
            return;
          }
          setSection(next);
        }}
        hasActiveFunnel={Boolean(activeFunnel)}
        hiddenSections={hiddenNavSections}
        pendingApprovalsCount={pendingApprovalsCount}
        currentUserName={currentUser?.name}
        onAccountClick={handleAccountClick}
      />

      {/* Right Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        {/* Pitch Black (#000000) Top Header Bar */}
        <header className="h-14 shrink-0 bg-[#000000] border-b border-white/10 px-5 flex items-center justify-between gap-4">
          {/* Left: Contextual Breadcrumb */}
          <div className="flex items-center gap-2 min-w-0 text-sm">
            <span className="font-display font-bold text-[#F4F4F5] whitespace-nowrap shrink-0">
              VektorFunnel
            </span>
            <span className="text-[#71717A]">/</span>
            <span className="font-medium text-[#D4D4D8] truncate">{breadcrumbTitle}</span>
          </div>

          {/* Center: Funnel Builder Sub-tabs (Canvas / Dashboard / Fila Quente / Variações) */}
          {section === 'builder' && activeFunnel && (
            <div className="flex items-center p-1 bg-[#18181B] rounded-lg border border-[#D4D4D8]/14 shrink-0">
              <button
                type="button"
                onClick={() => setBuilderSubTab('summary')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  builderSubTab === 'summary'
                    ? 'bg-[#F4F4F5] text-[#09090B] font-semibold shadow-xs'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Resumo</span>
              </button>
              <button
                type="button"
                onClick={() => setBuilderSubTab('canvas')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  builderSubTab === 'canvas'
                    ? 'bg-[#F4F4F5] text-[#09090B] font-semibold shadow-xs'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                <Network className="w-3.5 h-3.5" />
                <span>Canvas Visual</span>
              </button>
              <button
                type="button"
                onClick={() => setBuilderSubTab('dashboard')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  builderSubTab === 'dashboard'
                    ? 'bg-[#F4F4F5] text-[#09090B] font-semibold shadow-xs'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Dashboard Funil</span>
              </button>
              <button
                type="button"
                onClick={() => setBuilderSubTab('queue')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  builderSubTab === 'queue'
                    ? 'bg-[#F4F4F5] text-[#09090B] font-semibold shadow-xs'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                <Flame className={`w-3.5 h-3.5 ${urgentQueueCount > 0 ? 'text-rose-400' : ''}`} />
                <span>Fila Quente ({activeFunnel.leads?.length ?? 0})</span>
              </button>
              <button
                type="button"
                onClick={() => setBuilderSubTab('variations')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  builderSubTab === 'variations'
                    ? 'bg-[#F4F4F5] text-[#09090B] font-semibold shadow-xs'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span>Variações ({activeFunnel.variations.length})</span>
              </button>
            </div>
          )}

          {/* Right: Primary Workspace Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              title="Busca Universal (Ctrl+K)"
              className="px-2.5 py-1.5 text-xs font-medium text-[#F4F4F5] bg-[#18181B] border border-[#D4D4D8]/16 hover:border-[#D4D4D8]/35 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Search className="w-3.5 h-3.5 text-[#D4D4D8]" />
              <span className="hidden lg:inline">Buscar</span>
              <span className="hidden lg:inline text-[10px] font-mono text-[#71717A]">Ctrl+K</span>
            </button>
            <button
              type="button"
              onClick={() => setCaptureOpen(true)}
              title="Captura Rápida"
              className="px-2.5 py-1.5 text-xs font-medium text-[#F4F4F5] bg-[#18181B] border border-[#D4D4D8]/16 hover:border-[#D4D4D8]/35 rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <Zap className="w-3.5 h-3.5 text-[#D4D4D8]" />
              <span className="hidden sm:inline">Capturar</span>
            </button>
            {!isRestrictedRole && (
              <button
                type="button"
                onClick={() => setPackageModalOpen(true)}
                title="Importar pasta ou .ZIP, baixar boilerplate ou exportar funil completo"
                className="hidden sm:flex px-2.5 py-1.5 text-xs font-medium text-[#F4F4F5] bg-[#141416] border border-white/14 hover:border-white/30 rounded-lg items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <FileArchive className="w-3.5 h-3.5 text-[#D4D4D8]" />
                <span className="hidden xl:inline">Pacote ZIP</span>
              </button>
            )}
            {!isRestrictedRole && (
              <button
                type="button"
                onClick={() => setAiCreatorOpen(true)}
                title="Descrever e gerar um funil completo com IA"
                className="hidden sm:flex px-2.5 py-1.5 text-xs font-semibold text-[#000000] bg-[#E4E4E7] hover:bg-white rounded-lg items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Criar com IA</span>
              </button>
            )}
            {!isRestrictedRole && (
              <button
                type="button"
                onClick={() => setJsonModalOpen(true)}
                className="hidden sm:flex px-2.5 py-1.5 text-xs font-medium text-[#F4F4F5] bg-[#141416] border border-white/14 hover:border-white/30 rounded-lg items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Code2 className="w-3.5 h-3.5 text-[#D4D4D8]" />
                <span className="hidden xl:inline">Importar JSON</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setSection('funnels')}
              className="hidden sm:flex px-3 py-1.5 text-xs font-semibold text-[#000000] bg-[#F4F4F5] hover:bg-white rounded-lg items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs transition-all"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Todos os Funis</span>
            </button>
            {currentUser && (
              <div className="flex items-center gap-1.5 pl-1.5 border-l border-white/12">
                <span
                  title={currentUser.email}
                  className="hidden lg:inline max-w-[120px] truncate text-[11px] font-medium text-[#D4D4D8]"
                >
                  {currentUser.name}
                </span>
                <button
                  type="button"
                  onClick={handleAccountClick}
                  title="Sair da conta / trocar usuário"
                  className="px-2 py-1.5 text-xs font-medium text-[#A1A1AA] hover:text-white bg-[#141416] border border-white/14 hover:border-white/30 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Sair</span>
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Main Content Viewport (Ice Blue #EFF6FF) */}
        <main className="flex-1 flex flex-col min-h-0 relative overflow-hidden pb-14 md:pb-0 bg-[#EFF6FF]">
          {loading ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-500">
              Carregando arquitetura de funis...
            </div>
          ) : error ? (
            <div className="h-full flex items-center justify-center p-6">
              <div className="bg-white border border-rose-200 rounded-xl p-6 max-w-md text-center space-y-3">
                <p className="text-sm font-semibold text-rose-700">{error}</p>
                <button
                  type="button"
                  onClick={loadFunnels}
                  className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg cursor-pointer"
                >
                  Tentar novamente
                </button>
              </div>
            </div>
          ) : (
            <>
              {section === 'overview' && (
                <OverviewPage
                  funnels={funnels}
                  companies={companies}
                  brands={brands}
                  products={products}
                  onOpenFunnel={openFunnel}
                  onCreateNew={() => setSection('funnels')}
                  onOpenJsonModal={() => setJsonModalOpen(true)}
                  onOpenAiCreator={!isRestrictedRole ? () => setAiCreatorOpen(true) : undefined}
                  onGoToIntegrations={() => setSection('integrations')}
                  onGoToCompanies={() => setSection('companies')}
                />
              )}

              {section === 'brain' && brain && (
                <BrainWorkspacePage
                  brain={brain}
                  companies={companies}
                  brands={brands}
                  products={products}
                  funnels={funnels}
                  onRefresh={refreshBrain}
                  onOpenItem={(it) => setActiveBrainItemId(it.id)}
                  onOpenOrCreateTaskSubfunnel={handleOpenOrCreateBrainTaskSubfunnel}
                  onOpenOrCreateGoalSubfunnel={handleOpenOrCreateBrainGoalSubfunnel}
                  onGoToOperation={!isRestrictedRole ? () => setSection('operation') : undefined}
                />
              )}

              {section === 'companies' && (
                <CompaniesPage
                  companies={companies}
                  brands={brands}
                  products={products}
                  funnels={funnels}
                  onCreateCompany={handleCreateCompany}
                  onUpdateCompany={handleUpdateCompany}
                  onDeleteCompany={handleDeleteCompany}
                  onCreateBrand={handleCreateBrand}
                  onUpdateBrand={handleUpdateBrand}
                  onDeleteBrand={handleDeleteBrand}
                  onCreateProduct={handleCreateProduct}
                  onUpdateProduct={handleUpdateProduct}
                  onDeleteProduct={handleDeleteProduct}
                  onAssignFunnelToBrand={handleAssignFunnelToBrand}
                  onCreateFunnelInBrand={handleCreateFunnelInBrand}
                  onOpenFunnel={(id, subTab) =>
                    openFunnel(id, subTab === 'leads' ? 'queue' : subTab ?? 'canvas')
                  }
                  onOpenOrCreateEntityFunnel={async (entityType, entityId, entityLabel, existingId) => {
                    if (existingId && funnels.some((f) => f.id === existingId)) {
                      setSubfunnelPopup({ funnelId: existingId });
                      return;
                    }
                    try {
                      const res = await createSubfunnelForEntityApi({
                        name: `Funil · ${entityLabel}`,
                        ownerEntityType: entityType,
                        ownerEntityId: entityId,
                        ownerEntityLabel: entityLabel,
                      });
                      await loadFunnels();
                      setSubfunnelPopup({ funnelId: res.childFunnel.id });
                      showToast(`Funil fractal criado para "${entityLabel}".`);
                    } catch (err: unknown) {
                      showToast(err instanceof Error ? err.message : 'Erro ao criar funil.');
                    }
                  }}
                />
              )}

              {section === 'funnels' && (
                <FunnelsListPage
                  funnels={funnels}
                  companies={companies}
                  brands={brands}
                  onOpenFunnel={openFunnel}
                  onCreateFunnel={handleCreateFunnel}
                  onDuplicateFunnel={handleDuplicateFunnel}
                  onDeleteFunnel={handleDeleteFunnel}
                  onToggleStatus={handleToggleFunnelStatus}
                  onOpenJsonModal={() => openJsonModalFor('layers')}
                  onOpenAiCreator={!isRestrictedRole ? () => setAiCreatorOpen(true) : undefined}
                  onOpenSubfunnelPopup={(id) => setSubfunnelPopup({ funnelId: id })}
                />
              )}

              {section === 'templates' && <TemplatesPage onUseTemplate={handleUseTemplate} />}

              {section === 'integrations' && (
                <IntegrationsPage funnels={funnels} onRefreshFunnels={loadFunnels} />
              )}

              {section === 'control_tower' && (
                <ControlTowerPage
                  funnels={funnels}
                  brands={brands}
                  onRefreshFunnels={loadFunnels}
                />
              )}

              {section === 'operation' && !isRestrictedRole && (
                <OperationPage
                  activeFunnel={activeFunnel}
                  companies={companies}
                  brands={brands}
                  funnels={funnels}
                  initialTab={pendingApprovalsCount > 0 ? 'maestro' : 'auth'}
                  onPendingApprovalsChange={setPendingApprovalsCount}
                  onAuthChanged={handleAuthChanged}
                  onRequestSwitchAccount={handleAccountClick}
                  onRestored={async () => {
                    await Promise.all([loadFunnels(), refreshBrain()]);
                  }}
                />
              )}

              {section === 'builder' && activeFunnel && (
                <>
                  {conflictState && conflictState.pendingFunnel.id === activeFunnel.id && (
                    <div className="px-4 py-2 bg-amber-50 border-b border-amber-200 text-amber-950 text-xs flex flex-wrap items-center justify-between gap-2 shrink-0">
                      <span>
                        <strong>Conflito de edição:</strong> este funil foi salvo em outra aba ou por outro usuário. Nada foi sobrescrito ainda.
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const latest = conflictState.serverFunnel;
                            setConflictState(null);
                            setFunnels((prev) =>
                              prev.map((f) => (f.id === latest.id ? latest : f)),
                            );
                            showToast('Versão mais recente recarregada.');
                          }}
                          className="px-2.5 py-1 rounded bg-white border border-amber-300 text-amber-900 font-medium hover:bg-amber-100 cursor-pointer"
                        >
                          Recarregar versão atual
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleForceOverwriteConflict()}
                          className="px-2.5 py-1 rounded bg-amber-900 text-white font-medium hover:bg-amber-950 cursor-pointer"
                        >
                          Salvar minha versão mesmo assim
                        </button>
                      </div>
                    </div>
                  )}
                  {builderSubTab === 'canvas' && (
                    <div className="flex-1 min-h-0 w-full">
                    <ErrorBoundary scopeLabel="o canvas do funil" compact>
                    <FunnelCanvas
                      funnel={activeFunnel}
                      activeEditors={(editorsByFunnel[activeFunnel.id] ?? []).filter(
                        (e) => e.clientId !== presenceClientId,
                      )}
                      companies={companies}
                      brands={brands}
                      products={products}
                      period={period}
                      onChangePeriod={setPeriod}
                      previewVariationId={previewVariationId}
                      onChangePreviewVariationId={setPreviewVariationId}
                      onSaveFunnel={handleSaveFunnel}
                      onFunnelUpdated={(updated, msg) => {
                        setFunnels((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
                        if (msg) showToast(msg);
                      }}
                      onActivateVersion={handleActivateVersion}
                      onSaveVersionSnapshot={handleSaveVersionSnapshot}
                      onSaveVariation={handleSaveVariationGraph}
                      onOpenJsonModal={() => setJsonModalOpen(true)}
                      onOpenAiCreator={!isRestrictedRole ? () => setAiCreatorOpen(true) : undefined}
                      onOpenLibraryModal={() => setLibraryModalOpen(true)}
                      onSimulateEvent={handleSimulateEvent}
                      onSyncRecords={handleSyncRecords}
                      onPublishFunnel={handlePublishFunnel}
                      onDiscardDraft={handleDiscardDraft}
                      onOpenPresentation={() => setPresentationFunnelId(activeFunnel.id)}
                      onOpenShareModal={!isRestrictedRole ? () => setShareModalFunnelId(activeFunnel.id) : undefined}
                      assetsRefreshToken={assetsRefreshToken}
                      openAssetsSignal={openAssetsSignal}
                      onOpenImportModal={() => setPackageModalOpen(true)}
                      brainItems={brain?.items ?? []}
                      brainTasks={brain?.tasks ?? []}
                      onOpenBrainItem={(itemId) => setActiveBrainItemId(itemId)}
                      onCreateBrainItemForNode={async (nodeId, nodeLabel) => {
                        const res = await createBrainItemApi({
                          kind: 'document',
                          title: `Ativo · ${nodeLabel}`,
                          companyId: activeFunnel.companyId,
                          brandId: activeFunnel.brandId,
                          funnelId: activeFunnel.id,
                          nodeId,
                        });
                        await refreshBrain(`Item conectado à etapa "${nodeLabel}".`);
                        setActiveBrainItemId(res.item.id);
                      }}
                      allFunnels={funnels}
                      onOpenSubfunnelPopup={(funnelId, parentCtx) =>
                        setSubfunnelPopup({ funnelId, parentCtx })
                      }
                      onOpenSubfunnelFullscreen={(funnelId) => openFunnel(funnelId, 'canvas')}
                      onCreateSubfunnelForNode={async (parentFunnelId, node, migrateLegacy, mode) => {
                        await handleCreateSubfunnelForNode(parentFunnelId, node, migrateLegacy, mode);
                      }}
                      onLinkSubfunnelForNode={handleLinkSubfunnelForNode}
                      onUnlinkSubfunnelForNode={handleUnlinkSubfunnelForNode}
                      onSyncNodeRollup={handleSyncNodeRollup}
                      onOpenJsonFeederForTarget={(funnelId, label, ownerType, ownerId) =>
                        openJsonModalFor('feed', { funnelId, label, ownerType, ownerId })
                      }
                      onOpenOrCreateLinkedSubfunnel={handleOpenOrCreateLinkedSubfunnel}
                    />
                    </ErrorBoundary>
                    </div>
                  )}
                  {builderSubTab === 'summary' && (
                    <div className="flex-1 min-h-0 w-full overflow-y-auto bg-[#F8FAFC]">
                      <ExecutiveSummaryView
                        key={activeFunnel.id}
                        mode="workspace"
                        rootFunnel={activeFunnel}
                        scopeFunnels={[
                          activeFunnel,
                          ...funnels.filter(
                            (f) =>
                              f.parentFunnelId === activeFunnel.id ||
                              activeFunnel.nodes.some((n) => n.childFunnelId === f.id),
                          ),
                        ]}
                        brandName={brands.find((b) => b.id === activeFunnel.brandId)?.name}
                        onSaveBrief={async (brief) => {
                          await handleSaveFunnel(
                            { ...activeFunnel, executiveBrief: brief },
                            false,
                          );
                        }}
                        onOpenMap={() => setBuilderSubTab('canvas')}
                        onOpenList={() => setBuilderSubTab('canvas')}
                        onJumpToNode={(funnelId) => {
                          if (funnelId !== activeFunnel.id) {
                            openFunnel(funnelId, 'canvas');
                          } else {
                            setBuilderSubTab('canvas');
                          }
                        }}
                        onOpenSubfunnel={(fid) => openFunnel(fid, 'summary')}
                      />
                    </div>
                  )}
                  {builderSubTab === 'dashboard' && (
                    <FunnelDashboardView
                      funnel={activeFunnel}
                      companies={companies}
                      brands={brands}
                      products={products}
                      period={period}
                      onChangePeriod={setPeriod}
                      onGoToVariations={() => setBuilderSubTab('variations')}
                      onSyncRecords={handleSyncRecords}
                    />
                  )}
                  {builderSubTab === 'queue' && (
                    <HotQueueView
                      funnel={activeFunnel}
                      onCreateLead={handleCreateLead}
                      onUpdateLead={handleUpdateLead}
                      onAdvanceLead={handleAdvanceLead}
                      onSendMessage={handleSendLeadMessage}
                      onUpdateRoster={handleUpdateRoster}
                      onSyncRecords={handleSyncRecords}
                      onOptOutLead={handleOptOutLead}
                      onAnonymizeLead={handleAnonymizeLead}
                      onExportLeadLgpd={handleExportLeadLgpd}
                    />
                  )}
                  {builderSubTab === 'variations' && (
                    <FunnelVariationsView
                      funnel={activeFunnel}
                      onGenerateAiVariations={handleGenerateAiVariations}
                      onCreateManualVariation={handleCreateManualVariation}
                      onToggleVariation={handleToggleVariation}
                      onApplyVariation={handleApplyVariation}
                      onDeleteVariation={handleDeleteVariation}
                      onSaveAbStats={handleSaveVariationAbStats}
                      onOpenOrCreateVariationSubfunnel={(variation, existingChildId) =>
                        handleOpenOrCreateLinkedSubfunnel(
                          'variation',
                          variation.id,
                          variation.name,
                          activeFunnel.id,
                          existingChildId,
                        )
                      }
                      onPreviewInCanvas={(varId) => {
                        setPreviewVariationId(varId);
                        setBuilderSubTab('canvas');
                      }}
                    />
                  )}
                </>
              )}
            </>
          )}

          {/* Subtle Bottom-Right Toast Notification */}
          {toast && (
            <div className="fixed bottom-4 right-4 z-50 bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-lg shadow-lg">
              {toast}
            </div>
          )}
        </main>
      </div>

      {/* Global Layered JSON / Incremental Feeder / Export Modal */}
      <JsonModal
        isOpen={jsonModalOpen}
        onClose={() => setJsonModalOpen(false)}
        currentFunnel={activeFunnel}
        allFunnels={funnels}
        companies={companies}
        brands={brands}
        products={products}
        brainItems={brain?.items ?? []}
        brainTasks={brain?.tasks ?? []}
        brainGoals={brain?.goals ?? []}
        activeFunnelAssets={jsonModalAssets}
        initialTab={jsonModalInitialTab}
        initialFeedTarget={jsonModalFeedTarget}
        onImportJson={handleImportJson}
        onFractalChanged={async (updatedFunnel, msg) => {
          await loadFunnels();
          setSubfunnelPopup({ funnelId: updatedFunnel.id });
          showToast(msg);
        }}
      />

      {/* Dedicated Create Funnel with AI Modal */}
      <AiFunnelCreatorModal
        isOpen={aiCreatorOpen}
        onClose={() => setAiCreatorOpen(false)}
        companies={companies}
        brands={brands}
        defaultBrandId={activeFunnel?.brandId}
        onImportJson={handleImportJson}
      />

      {/* Quick-View Fractal Sub-Funnel Popup Modal (Unlimited Depth) */}
      {subfunnelPopup && (
        <SubfunnelQuickModal
          initialFunnelId={subfunnelPopup.funnelId}
          allFunnels={funnels}
          companies={companies}
          brands={brands}
          products={products}
          parentContext={subfunnelPopup.parentCtx}
          onClose={() => setSubfunnelPopup(null)}
          onOpenFullscreen={(funnelId) => openFunnel(funnelId, 'canvas')}
          onOpenJsonFeeder={(funnelId, label) =>
            openJsonModalFor('feed', { funnelId, label, ownerType: 'funnel', ownerId: funnelId })
          }
          onCreateChildForNode={async (parentFunnelId, node) =>
            handleCreateSubfunnelForNode(parentFunnelId, node, false)
          }
          onSyncRollup={handleSyncNodeRollup}
          onUnlinkParent={
            subfunnelPopup.parentCtx
              ? async () => {
                  const ctx = subfunnelPopup.parentCtx!;
                  await unlinkSubfunnelApi({
                    ownerEntityType: ctx.ownerEntityType,
                    ownerEntityId: ctx.ownerEntityId,
                    parentFunnelId: ctx.parentFunnelId,
                  });
                  await loadFunnels();
                  showToast('Vínculo removido.');
                }
              : undefined
          }
          onRefreshFunnels={loadFunnels}
        />
      )}

      {packageModalOpen && (
        <FunnelPackageModal
          activeFunnel={activeFunnel}
          onClose={() => setPackageModalOpen(false)}
          onOpenAssets={() => {
            setAssetsRefreshToken((n) => n + 1);
            setOpenAssetsSignal((n) => n + 1);
          }}
          onImported={async (res) => {
            await loadFunnels();
            await refreshBrain();
            setActiveFunnelId(res.funnel.id);
            setAssetsRefreshToken((n) => n + 1);
            setSection('builder');
            setBuilderSubTab('canvas');
            showToast(
              `Pacote "${res.funnel.name}" importado (${res.assetsImported.length} arquivos).`,
            );
          }}
          onEcosystemSynced={async (msg) => {
            await Promise.all([loadFunnels(), refreshBrain()]);
            setAssetsRefreshToken((n) => n + 1);
            showToast(msg);
          }}
        />
      )}



      {/* Biblioteca Viva de Documentos & Pipeline Snapshot Sync */}
      <FunnelLibraryModal
        isOpen={libraryModalOpen}
        onClose={() => setLibraryModalOpen(false)}
        funnel={activeFunnel}
        onFunnelUpdated={(nextFunnel, msg) => {
          setFunnels((prev) => prev.map((f) => (f.id === nextFunnel.id ? nextFunnel : f)));
          if (msg) showToast(msg);
        }}
      />

      {/* Global Universal Search (Ctrl+K) */}
      <GlobalSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelect={handleSelectSearchResult}
      />

      {/* Global 3-Second Quick Capture */}
      <QuickCaptureModal
        isOpen={captureOpen}
        onClose={() => setCaptureOpen(false)}
        brands={brands}
        funnels={funnels}
        defaultBrandId={activeFunnel?.brandId}
        defaultFunnelId={section === 'builder' ? activeFunnel?.id : undefined}
        onCaptured={async (res, msg) => {
          await refreshBrain(msg);
          if (res.item) {
            setActiveBrainItemId(res.item.id);
          }
        }}
      />

      {/* Universal Brain Item Modular Drawer */}
      {brain && activeBrainItem && (
        <BrainItemDrawer
          item={activeBrainItem}
          allItems={brain.items}
          links={brain.links}
          comments={brain.comments}
          companies={companies}
          brands={brands}
          products={products}
          funnels={funnels}
          onClose={() => setActiveBrainItemId(null)}
          onRefresh={refreshBrain}
          onSelectItem={(it) => setActiveBrainItemId(it.id)}
          onOpenOrCreateSubfunnel={handleOpenOrCreateBrainSubfunnel}
        />
      )}

      {/* Executive Read-Only Presentation Mode (Real Rich Canvas, Zero PII) */}
      {presentationFunnel && (
        <PresentationModal
          funnel={presentationFunnel}
          brand={brands.find((b) => b.id === presentationFunnel.brandId)}
          products={products}
          brainItems={brain?.items ?? []}
          brainTasks={brain?.tasks ?? []}
          allFunnels={funnels}
          onOpenShareModal={
            !isRestrictedRole ? () => setShareModalFunnelId(presentationFunnel.id) : undefined
          }
          onClose={() => {
            setPresentationFunnelId(null);
            const url = new URL(window.location.href);
            if (url.searchParams.has('present')) {
              url.searchParams.delete('present');
              window.history.replaceState({}, '', url.toString());
            }
          }}
        />
      )}

      {/* Isolated Token-Based Public Share Links Manager */}
      {shareModalFunnelId && (
        <ShareLinkManagerModal
          funnels={funnels}
          initialFunnelId={shareModalFunnelId}
          onClose={() => setShareModalFunnelId(null)}
        />
      )}
    </div>
  );
}
