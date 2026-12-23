import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookmarkPlus,
  BookOpen,
  BoxSelect,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Code2,
  Copy,
  Download,
  Droplets,
  Eye,
  Filter,
  FlaskConical,
  FolderOpen,
  GitBranch,
  GitMerge,
  Hand,
  History,
  Layers,
  LayoutGrid,
  Loader2,
  Maximize2,
  MessageCircle,
  Minus,
  MonitorPlay,
  MoreHorizontal,
  MousePointer2,
  Network,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Redo2,
  RefreshCw,
  Rocket,
  Route,
  Save,
  Search,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Undo2,
  X,
  Zap,
} from 'lucide-react';
import { autoLayoutFunnel, autoLayoutWithZones } from '../shared/autoLayout';
import {
  FUNNEL_BLOCKS,
  buildCustomBlockFromSelection,
  deleteCustomFunnelBlock,
  getBlockStats,
  instantiateBlockConnectedToNode,
  instantiateFunnelBlock,
  loadCustomFunnelBlocks,
  replaceCustomFunnelBlocksCache,
  saveCustomFunnelBlock,
  type FunnelBlockTemplate,
} from '../shared/funnelBlocks';
import { QuickAddFlowMenu } from './QuickAddFlowMenu';
import { SaveBlockModal } from './SaveBlockModal';
import {
  computeInheritedContext,
  detectNodeRollupDivergence,
  getDirectChildFunnelIds,
  getFunnelAncestors,
  wouldCreateCycle,
} from '../shared/fractalFunnel';
import { computeFunnelSnapshotDiff } from '../shared/funnelDiff';
import { CanvasDiffBanner } from './canvas/CanvasDiffBanner';
import { CanvasPresenceChip, type ActiveEditor } from './canvas/CanvasPresenceChip';
import { computeVisibleNodeIds } from './canvas/canvasViewport';
import { NodeExecutionPanel } from './NodeExecutionPanel';
import { ExecutionCenterDrawer } from './ExecutionCenterDrawer';
import {
  applyPeriodFilterToFunnel,
  computeFunnelKPIs,
  computeGraphDiff,
  computeLeadPath,
  computeLeakMapMetrics,
  computeSmartEdgeGeometry,
  computeStalledLeadsByNode,
  formatCurrencyBRL,
  formatNumberBR,
  inferEdgeKind,
  PRODUCT_LINKABLE_NODE_TYPES,
  simulateFunnelFlow,
} from '../shared/funnelMath';
import {
  AUTOMATION_ACTION_LABELS,
  AUTOMATION_CONDITION_LABELS,
  AUTOMATION_TRIGGER_LABELS,
  CATEGORY_LABELS,
  NODE_CATALOG,
  OFFER_FALLBACK_LABELS,
  OFFER_STATUS_LABELS,
  PALETTE_SOURCE_GROUPS,
  SLA_PRESETS,
  isAutomationNodeType,
  type AutomationActionKind,
  type AutomationConditionKind,
  type AutomationTriggerEvent,
  type BrandRecord,
  type CompanyRecord,
  type DateRangePeriod,
  type EdgeKind,
  type EdgePort,
  type Funnel,
  type FunnelEdge,
  type FunnelNode,
  type FunnelZone,
  type FunnelAssetRecord,
  type FunnelOwnerEntityType,
  type NodeAutomationConfig,
  type NodeCategory,
  type NodeCatalogItem,
  type NodeExecutionDossier,
  type NodeOpsRules,
  type NodeSlaConfig,
  type NodeThemeConfig,
  type NodeTypeId,
  type OfferFallbackAction,
  type OfferStateConfig,
  type OfferStatus,
  type ProductRecord,
  type TrafficNodeConfig,
  type WhatsAppNodeConfig,
} from '../shared/types';
import {
  getExtendedNodeDefaultSpec,
  type NodeSpecValues,
} from '../shared/extendedNodeSpecs';
import { NodeSpecInspectorSection } from './NodeSpecInspectorSection';
import { fetchFunnelAssets } from '../lib/funnelAssetsApi';
import { evaluateFunnelAutomationApi } from '../lib/productionApi';
import {
  deleteCustomBlockApi,
  fetchCustomBlocksApi,
  generateSmartFiltersApi,
  saveCustomBlockApi,
  type SmartFunnelFilterClient,
} from '../lib/api';
import {
  getNodeCardHeight,
  getNodeCardWidth,
  isWhatsAppNodeType,
  NodeCardBody,
} from './NodeCardBody';
import { NodeAssetsPanel, NodeCoverMediaStrip } from './NodeAssetsPanel';
import { WhatIfSimulatorDock } from './WhatIfSimulatorDock';
import { LeadPathBanner } from './LeadPathBanner';
import { AssetPreviewModal } from './AssetPreviewModal';
import { FunnelAssetsDrawer } from './FunnelAssetsDrawer';
import { getNodeVisualMeta } from './NodeIcon';
import { AiLiveOptimizeDrawer } from './AiLiveOptimizeDrawer';

interface FunnelCanvasProps {
  funnel: Funnel;
  period: DateRangePeriod;
  onChangePeriod: (p: DateRangePeriod) => void;
  previewVariationId: string;
  onChangePreviewVariationId: (id: string) => void;
  onSaveFunnel: (updated: Funnel, silent?: boolean) => Promise<void>;
  onFunnelUpdated?: (updated: Funnel, toastMsg?: string) => void;
  onActivateVersion?: (versionId: string) => Promise<void>;
  onSaveVersionSnapshot?: () => Promise<void>;
  onSaveVariation?: (
    variationId: string,
    nodes: FunnelNode[],
    edges: FunnelEdge[],
  ) => Promise<void>;
  onOpenJsonModal: () => void;
  onOpenAiCreator?: () => void;
  onOpenLibraryModal?: () => void;
  onSimulateEvent: (
    nodeId: string,
    eventType: 'page_view' | 'lead' | 'purchase',
    value?: number,
  ) => Promise<void>;
  onSyncRecords: () => Promise<void>;
  companies?: CompanyRecord[];
  brands?: BrandRecord[];
  products?: ProductRecord[];
  onPublishFunnel?: (note?: string) => Promise<void>;
  onDiscardDraft?: () => Promise<void>;
  onOpenPresentation?: () => void;
  onOpenShareModal?: () => void;
  activeEditors?: ActiveEditor[];
  assetsRefreshToken?: number;
  openAssetsSignal?: number;
  onOpenImportModal?: () => void;
  brainItems?: Array<{ id: string; title: string; kind: string; status: string; funnelId?: string; nodeId?: string }>;
  brainTasks?: Array<{ id: string; title: string; status: string; funnelId?: string; nodeId?: string }>;
  onOpenBrainItem?: (itemId: string) => void;
  onCreateBrainItemForNode?: (nodeId: string, nodeLabel: string) => void;
  allFunnels?: Funnel[];
  onOpenSubfunnelPopup?: (
    funnelId: string,
    parentCtx?: {
      parentFunnelId: string;
      nodeId?: string;
      ownerEntityType: FunnelOwnerEntityType;
      ownerEntityId: string;
      ownerEntityLabel: string;
    },
  ) => void;
  onOpenSubfunnelFullscreen?: (funnelId: string) => void;
  onCreateSubfunnelForNode?: (
    parentFunnelId: string,
    node: FunnelNode,
    migrateLegacy?: boolean,
    mode?: 'suggested' | 'empty' | 'ai',
  ) => Promise<void>;
  onLinkSubfunnelForNode?: (
    parentFunnelId: string,
    node: FunnelNode,
    childFunnelId: string,
    relation: 'linked' | 'owned',
  ) => Promise<void>;
  onUnlinkSubfunnelForNode?: (parentFunnelId: string, node: FunnelNode) => Promise<void>;
  onSyncNodeRollup?: (parentFunnelId: string, nodeId: string) => Promise<void>;
  onOpenJsonFeederForTarget?: (
    funnelId: string,
    label: string,
    ownerType?: FunnelOwnerEntityType,
    ownerId?: string,
  ) => void;
  onOpenOrCreateLinkedSubfunnel?: (
    ownerType: FunnelOwnerEntityType,
    ownerId: string,
    ownerLabel: string,
    parentFunnelId: string,
    existingChildFunnelId?: string,
  ) => void;
}

const RICH_OPERATION_TYPES = new Set<NodeTypeId>([
  'whatsapp_blast',
  'whatsapp_flow',
  'whatsapp_group',
  'wa_read',
  'wa_link_click',
  'wa_reply',
  'wa_no_reply',
  'delivery_failed',
  'opt_out',
  'voice_drop',
  'proposal',
  'sdr_call',
  'closer_meeting',
  'assisted_sale',
  'audience_segment',
  'crm_tag',
  'lead_lost',
]);

const RECOVERY_LAYER_TYPES = new Set<NodeTypeId>([
  'wa_no_reply',
  'voice_drop',
  'email_resend_unopened',
  'pix_generated',
  'pix_expired',
  'card_declined',
  'checkout_abandon',
  'wait_delay',
  'sms_push',
  'crm_tag',
]);

const LOSS_LAYER_TYPES = new Set<NodeTypeId>([
  'opt_out',
  'delivery_failed',
  'lead_lost',
  'refund_chargeback',
  'checkout_abandon',
  'card_declined',
  'pix_expired',
  'no_show',
]);

function countNodeOpsRules(ops?: NodeOpsRules): number {
  if (!ops) return 0;
  let count = 0;
  if (ops.criteria?.trim()) count++;
  if (ops.qaGate?.trim()) count++;
  if (ops.thinker?.trim()) count++;
  if (ops.example?.trim()) count++;
  if (ops.checklist?.length) count += ops.checklist.length;
  return count;
}

interface GraphSnapshot {
  nodes: FunnelNode[];
  edges: FunnelEdge[];
}

const QUICK_ADD_TYPES: NodeTypeId[] = [
  'wa_read',
  'wa_reply',
  'wa_no_reply',
  'condition_if',
  'whatsapp_flow',
  'pix_generated',
  'assisted_sale',
  'vsl',
  'checkout',
  'order_bump',
  'purchase',
  'downsell',
];

export function FunnelCanvas({
  funnel,
  period,
  onChangePeriod,
  previewVariationId,
  onChangePreviewVariationId,
  onSaveFunnel,
  onFunnelUpdated,
  onActivateVersion,
  onSaveVersionSnapshot,
  onSaveVariation,
  onOpenJsonModal,
  onOpenAiCreator,
  onOpenLibraryModal,
  onSimulateEvent,
  onSyncRecords,
  companies = [],
  brands = [],
  products = [],
  onPublishFunnel,
  onDiscardDraft,
  onOpenPresentation,
  onOpenShareModal,
  activeEditors = [],
  assetsRefreshToken = 0,
  openAssetsSignal = 0,
  onOpenImportModal,
  brainItems = [],
  brainTasks = [],
  onOpenBrainItem,
  onCreateBrainItemForNode,
  allFunnels = [],
  onOpenSubfunnelPopup,
  onOpenSubfunnelFullscreen,
  onCreateSubfunnelForNode,
  onLinkSubfunnelForNode,
  onUnlinkSubfunnelForNode,
  onSyncNodeRollup,
  onOpenJsonFeederForTarget,
  onOpenOrCreateLinkedSubfunnel,
}: FunnelCanvasProps) {
  const [localNodes, setLocalNodes] = useState<FunnelNode[]>(funnel.nodes);
  const [localEdges, setLocalEdges] = useState<FunnelEdge[]>(funnel.edges);
  const [localZones, setLocalZones] = useState<FunnelZone[]>(funnel.zones ?? []);
  const [mode, setMode] = useState<Funnel['mode']>(funnel.mode);
  const [editingVariationMode, setEditingVariationMode] = useState(false);
  const [xrayMode, setXrayMode] = useState(false);
  const [funnelAssets, setFunnelAssets] = useState<FunnelAssetRecord[]>([]);
  const [assetsDrawerOpen, setAssetsDrawerOpen] = useState(false);
  const [previewCardAsset, setPreviewCardAsset] = useState<FunnelAssetRecord | null>(null);

  const reloadFunnelAssets = useCallback(() => {
    void fetchFunnelAssets(funnel.id).then(setFunnelAssets);
  }, [funnel.id]);

  useEffect(() => {
    setPreviewCardAsset(null);
  }, [funnel.id]);

  useEffect(() => {
    reloadFunnelAssets();
  }, [reloadFunnelAssets, assetsRefreshToken]);

  const lastOpenAssetsSignalRef = useRef(openAssetsSignal);
  useEffect(() => {
    if (openAssetsSignal > lastOpenAssetsSignalRef.current) {
      lastOpenAssetsSignalRef.current = openAssetsSignal;
      reloadFunnelAssets();
      setAssetsDrawerOpen(true);
    }
  }, [openAssetsSignal, reloadFunnelAssets]);

  // Fase 1 & 2: Visual Clarity, Layer Filtering, Subflow Drill-Down & Inspector state
  const [edgeDisplayMode, setEdgeDisplayMode] = useState<'label_and_rate' | 'rate_only' | 'compact'>(
    'label_and_rate',
  );
  const [canvasLayerFilter, setCanvasLayerFilter] = useState<'all' | 'main' | 'recovery' | 'losses'>(
    'all',
  );
  const [activeSubflowNodeId, setActiveSubflowNodeId] = useState<string | null>(null);
  const [opsChecklistDraft, setOpsChecklistDraft] = useState('');
  const [opsRulesExpanded, setOpsRulesExpanded] = useState(false);
  const [executionCenterOpen, setExecutionCenterOpen] = useState(false);
  const [showSnapshotDiff, setShowSnapshotDiff] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiAutoStartSignal, setAiAutoStartSignal] = useState(0);
  const [aiHighlightedNodeIds, setAiHighlightedNodeIds] = useState<string[]>([]);
  const [switchingVersion, setSwitchingVersion] = useState(false);

  // Unified "Ver Tudo" multi-layer view + AI Smart Filters
  const [showAllLayers, setShowAllLayers] = useState(false);
  const [smartFiltersByFunnel, setSmartFiltersByFunnel] = useState<
    Record<string, { summary: string; filters: SmartFunnelFilterClient[] }>
  >({});
  const [activeSmartFilterId, setActiveSmartFilterId] = useState<string | null>(null);
  const [loadingSmartFilters, setLoadingSmartFilters] = useState(false);
  const [smartFiltersError, setSmartFiltersError] = useState<string | null>(null);

  // Wave 2 & 3: Leak Map, What-If R$ Simulator, Lead Path Spotlight, Blocks tab
  const [paletteTab, setPaletteTab] = useState<'nodes' | 'blocks'>('nodes');
  const [customBlocks, setCustomBlocks] = useState<FunnelBlockTemplate[]>(() =>
    loadCustomFunnelBlocks(),
  );
  useEffect(() => {
    let active = true;
    fetchCustomBlocksApi()
      .then(async ({ blocks }) => {
        if (!active) return;
        if (blocks.length > 0) {
          setCustomBlocks(replaceCustomFunnelBlocksCache(blocks));
          return;
        }
        const legacy = loadCustomFunnelBlocks();
        if (legacy.length > 0) {
          let latest: FunnelBlockTemplate[] = [];
          for (const blk of [...legacy].reverse()) {
            try {
              const saved = await saveCustomBlockApi(blk);
              latest = saved.blocks;
            } catch {
              // keep local cache if migration fails
            }
          }
          if (active && latest.length > 0) {
            setCustomBlocks(replaceCustomFunnelBlocksCache(latest));
          }
        }
      })
      .catch(() => {
        // Keep localStorage cache if offline
      });
    return () => {
      active = false;
    };
  }, []);
  const [blockSearch, setBlockSearch] = useState('');
  const [saveBlockModalOpen, setSaveBlockModalOpen] = useState(false);
  const [subfunnelMenuOpen, setSubfunnelMenuOpen] = useState(false);
  const [subfunnelAiBusy, setSubfunnelAiBusy] = useState(false);
  const [subfunnelError, setSubfunnelError] = useState<string | null>(null);
  const [leakMapMode, setLeakMapMode] = useState(false);
  const [whatIfOpen, setWhatIfOpen] = useState(false);
  const [spotlightLeadId, setSpotlightLeadId] = useState<string | null>(null);
  const [leadPickerOpen, setLeadPickerOpen] = useState(false);
  const [scriptCopiedNodeId, setScriptCopiedNodeId] = useState<string | null>(null);
  const [automationFeedback, setAutomationFeedback] = useState<string | null>(null);

  // Publish / Draft Diff & Execution Dossier state
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [publishNote, setPublishNote] = useState('');
  const [publishBusy, setPublishBusy] = useState(false);
  const [dossierOpen, setDossierOpen] = useState(false);
  const [newCreativeTitle, setNewCreativeTitle] = useState('');
  const [newCreativeHook, setNewCreativeHook] = useState('');
  const [newScriptTitle, setNewScriptTitle] = useState('');
  const [newScriptBody, setNewScriptBody] = useState('');
  const [newTestHyp, setNewTestHyp] = useState('');
  const [newTestResult, setNewTestResult] = useState<'vencedor_b' | 'vencedor_a' | 'empate' | 'em_teste'>('vencedor_b');
  const [layerPanelOpen, setLayerPanelOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const [newPortDir, setNewPortDir] = useState<'in' | 'out'>('out');
  const [newPortLabel, setNewPortLabel] = useState('');
  const [newPortTargetEdge, setNewPortTargetEdge] = useState('');

  const inheritedContext = useMemo(
    () => computeInheritedContext(funnel, allFunnels.length > 0 ? allFunnels : [funnel], companies, brands, products),
    [funnel, allFunnels, companies, brands, products],
  );
  const parentFunnelForPorts = useMemo(
    () => (funnel.parentFunnelId ? allFunnels.find((f) => f.id === funnel.parentFunnelId) ?? null : null),
    [funnel.parentFunnelId, allFunnels],
  );
  const parentOutgoingEdgeLabels = useMemo(() => {
    if (!parentFunnelForPorts) return [] as string[];
    const parentNodeId = funnel.ownerEntityType === 'node' ? funnel.ownerEntityId : undefined;
    const edges = parentNodeId
      ? parentFunnelForPorts.edges.filter((e) => e.source === parentNodeId)
      : parentFunnelForPorts.edges;
    return Array.from(
      new Set(
        edges.map((e) => {
          const tgt = parentFunnelForPorts.nodes.find((n) => n.id === e.target);
          return e.label?.trim() || (tgt ? `→ ${tgt.label}` : e.target);
        }),
      ),
    );
  }, [parentFunnelForPorts, funnel.ownerEntityType, funnel.ownerEntityId]);

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const brandProducts = useMemo(() => {
    if (!funnel.brandId) return products;
    return products.filter((p) => p.brandId === funnel.brandId);
  }, [products, funnel.brandId]);
  const companyMap = useMemo(() => new Map(companies.map((c) => [c.id, c.name])), [companies]);
  const brandMap = useMemo(() => new Map(brands.map((b) => [b.id, b.name])), [brands]);
  const [linkChildPickId, setLinkChildPickId] = useState('');
  const [linkRelationMode, setLinkRelationMode] = useState<'linked' | 'owned'>('linked');
  const [fractalBusy, setFractalBusy] = useState(false);

  const funnelByIdMap = useMemo(() => new Map(allFunnels.map((f) => [f.id, f])), [allFunnels]);
  const fractalAncestors = useMemo(
    () =>
      funnel.isSubfunnel || funnel.parentFunnelId
        ? getFunnelAncestors(allFunnels, funnel.id, companies, brands, products)
        : [],
    [allFunnels, funnel, companies, brands, products],
  );
  const unattachedChildFunnels = useMemo(() => {
    const nodeChildIds = new Set(
      localNodes.map((n) => n.childFunnelId).filter((id): id is string => Boolean(id)),
    );
    return getDirectChildFunnelIds(funnel, allFunnels)
      .filter((cid) => !nodeChildIds.has(cid))
      .map((cid) => funnelByIdMap.get(cid))
      .filter((f): f is Funnel => Boolean(f));
  }, [funnel, allFunnels, localNodes, funnelByIdMap]);
  const draftDiff = useMemo(() => {
    if (!funnel.publishedSnapshot) return null;
    return computeGraphDiff(
      funnel.publishedSnapshot.nodes,
      funnel.publishedSnapshot.edges,
      localNodes,
      localEdges,
    );
  }, [funnel.publishedSnapshot, localNodes, localEdges]);
  const hasDraftDelta = Boolean(
    funnel.hasUnpublishedChanges || (draftDiff && draftDiff.totalChanges > 0),
  );

  // Undo / Redo stacks
  const [past, setPast] = useState<GraphSnapshot[]>([]);
  const [future, setFuture] = useState<GraphSnapshot[]>([]);

  const [paletteOpen, setPaletteOpen] = useState(() => funnel.nodes.length < 15);
  const [paletteSearch, setPaletteSearch] = useState('');
  const [activeCatFilter, setActiveCatFilter] = useState<NodeCategory | 'all'>('all');
  const [openGroupIds, setOpenGroupIds] = useState<string[]>(() =>
    PALETTE_SOURCE_GROUPS.filter((g) => g.defaultOpen).map((g) => g.id),
  );
  const [collapsedFilterGroupIds, setCollapsedFilterGroupIds] = useState<string[]>([]);

  useEffect(() => {
    setCollapsedFilterGroupIds([]);
  }, [paletteSearch, activeCatFilter]);

  // Multi-select + Edge selection + Inline editing
  const [selectedNodeIds, setSelectedNodeIds] = useState<string[]>([]);
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [editingEdgeId, setEditingEdgeId] = useState<string | null>(null);
  const [editingEdgeValue, setEditingEdgeValue] = useState<string>('');
  const [editingTitleNodeId, setEditingTitleNodeId] = useState<string | null>(null);
  const [editingTitleValue, setEditingTitleValue] = useState<string>('');
  const [quickAddFromNodeId, setQuickAddFromNodeId] = useState<string | null>(null);

  // Interaction mode: Pan vs Marquee Select
  const [canvasTool, setCanvasTool] = useState<'pan' | 'select'>('pan');
  const [marqueeRect, setMarqueeRect] = useState<{
    startX: number;
    startY: number;
    currX: number;
    currY: number;
  } | null>(null);

  const [zoom, setZoom] = useState(0.86);
  const [pan, setPan] = useState({ x: 32, y: 28 });
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  // Multi-node drag state
  const [isDraggingNodes, setIsDraggingNodes] = useState(false);
  const dragOriginsRef = useRef<{
    mouseX: number;
    mouseY: number;
    origins: Map<string, { x: number; y: number }>;
  } | null>(null);

  // Phase Zone drag/resize state
  const zoneInteractionRef = useRef<{
    zoneId: string;
    kind: 'move' | 'resize';
    mouseX: number;
    mouseY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);
  const [editingZoneId, setEditingZoneId] = useState<string | null>(null);
  const [editingZoneValue, setEditingZoneValue] = useState('');

  // Panning canvas state
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ mouseX: number; mouseY: number; panX: number; panY: number } | null>(null);

  // Spatial Zoom Portal state (scroll-in over a card with subfunnel to enter; scroll-out past min to exit)
  const [portalHint, setPortalHint] = useState<{
    nodeId?: string;
    direction: 'enter' | 'exit';
    progress: number;
    label: string;
  } | null>(null);
  const [portalTransition, setPortalTransition] = useState<'none' | 'entering' | 'exiting'>('none');
  const portalAccumRef = useRef<{
    targetId: string | null;
    direction: 'enter' | 'exit' | null;
    ticks: number;
    timer: ReturnType<typeof setTimeout> | null;
  }>({ targetId: null, direction: null, ticks: 0, timer: null });
  const clearPortalHint = useCallback(() => {
    if (portalAccumRef.current.timer) {
      clearTimeout(portalAccumRef.current.timer);
      portalAccumRef.current.timer = null;
    }
    portalAccumRef.current.targetId = null;
    portalAccumRef.current.direction = null;
    portalAccumRef.current.ticks = 0;
    setPortalHint(null);
  }, []);

  // Connection drawing state (with optional explicit port)
  const [connectingFrom, setConnectingFrom] = useState<{
    nodeId: string;
    port: EdgePort;
    moved: boolean;
  } | null>(null);
  const [connectPointer, setConnectPointer] = useState<{ x: number; y: number } | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLDivElement | null>(null);
  const isDraggingMinimapRef = useRef(false);
  const lastServerStampRef = useRef<string>(`${funnel.id}:${funnel.updatedAt}`);
  const lastFunnelIdRef = useRef<string>(funnel.id);

  // Live DOM measurements per node so flexible card heights keep 4-port edges pixel-accurate
  const [measuredSizes, setMeasuredSizes] = useState<
    Record<string, { width: number; height: number }>
  >({});
  const nodeDomMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const observerRef = useRef<ResizeObserver | null>(null);

  useEffect(() => {
    const ro = new ResizeObserver((entries) => {
      setMeasuredSizes((prev) => {
        let changed = false;
        const next = { ...prev };
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          const id = el.dataset.nodeId;
          if (!id) continue;
          const w = el.offsetWidth;
          const h = el.offsetHeight;
          if (w > 0 && h > 0) {
            const cur = prev[id];
            if (!cur || Math.abs(cur.width - w) > 0.5 || Math.abs(cur.height - h) > 0.5) {
              next[id] = { width: w, height: h };
              changed = true;
            }
          }
        }
        return changed ? next : prev;
      });
    });
    observerRef.current = ro;
    for (const el of nodeDomMapRef.current.values()) {
      ro.observe(el);
    }
    return () => {
      ro.disconnect();
      observerRef.current = null;
    };
  }, []);

  const registerNodeRef = useCallback((nodeId: string, el: HTMLDivElement | null) => {
    const prevEl = nodeDomMapRef.current.get(nodeId);
    if (prevEl && prevEl !== el) {
      observerRef.current?.unobserve(prevEl);
      nodeDomMapRef.current.delete(nodeId);
    }
    if (el) {
      el.dataset.nodeId = nodeId;
      nodeDomMapRef.current.set(nodeId, el);
      observerRef.current?.observe(el);
    }
  }, []);

  const getNodeSize = useCallback(
    (node: Pick<FunnelNode, 'id' | 'type' | 'category'>) =>
      measuredSizes[node.id] ?? {
        width: getNodeCardWidth(node),
        height: getNodeCardHeight(node),
      },
    [measuredSizes],
  );

  // Sync from server when switching funnel or server updates externally
  useEffect(() => {
    const stamp = `${funnel.id}:${funnel.updatedAt}`;
    if (stamp !== lastServerStampRef.current) {
      const switchedFunnel = funnel.id !== lastFunnelIdRef.current;
      lastServerStampRef.current = stamp;
      lastFunnelIdRef.current = funnel.id;
      setLocalNodes(funnel.nodes);
      setLocalEdges(funnel.edges);
      setLocalZones(funnel.zones ?? []);
      setMode(funnel.mode);
      setEditingVariationMode(false);
      if (switchedFunnel) {
        setActiveSubflowNodeId(null);
        setShowAllLayers(false);
        setActiveSmartFilterId(null);
        setSmartFiltersError(null);
        setPaletteOpen(funnel.nodes.length < 15);
        setHoveredNodeId(null);
      }
      setPast([]);
      setFuture([]);
      setSelectedNodeIds([]);
      setSelectedEdgeId(null);
      setEditingEdgeId(null);
      setQuickAddFromNodeId(null);
      setIsDirty(false);
      setPortalTransition('none');
      clearPortalHint();
    }
  }, [funnel.id, funnel.updatedAt, funnel.nodes, funnel.edges, funnel.zones, funnel.mode, clearPortalHint]);

  // Load variation nodes into local state when entering variation edit mode
  useEffect(() => {
    if (previewVariationId === 'control') {
      setEditingVariationMode(false);
      setLocalNodes(funnel.nodes);
      setLocalEdges(funnel.edges);
      setIsDirty(false);
    } else if (editingVariationMode) {
      setActiveSubflowNodeId(null);
      const found = funnel.variations.find((v) => v.id === previewVariationId);
      if (found) {
        setLocalNodes(JSON.parse(JSON.stringify(found.nodes)));
        setLocalEdges(JSON.parse(JSON.stringify(found.edges)));
        setIsDirty(false);
      }
    }
  }, [previewVariationId, editingVariationMode, funnel.nodes, funnel.edges, funnel.variations]);

  const activeParentSubflowNode = useMemo(
    () =>
      previewVariationId === 'control' && activeSubflowNodeId
        ? localNodes.find((n) => n.id === activeSubflowNodeId) ?? null
        : null,
    [previewVariationId, activeSubflowNodeId, localNodes],
  );

  const workingNodes = useMemo(
    () => (activeParentSubflowNode ? activeParentSubflowNode.subflow?.nodes ?? [] : localNodes),
    [activeParentSubflowNode, localNodes],
  );

  const workingEdges = useMemo(
    () => (activeParentSubflowNode ? activeParentSubflowNode.subflow?.edges ?? [] : localEdges),
    [activeParentSubflowNode, localEdges],
  );

  const setWorkingNodes = useCallback(
    (updater: FunnelNode[] | ((prev: FunnelNode[]) => FunnelNode[])) => {
      if (activeSubflowNodeId && previewVariationId === 'control') {
        setLocalNodes((prevNodes) =>
          prevNodes.map((n) => {
            if (n.id !== activeSubflowNodeId) return n;
            const prevSubNodes = n.subflow?.nodes ?? [];
            const nextSubNodes = typeof updater === 'function' ? updater(prevSubNodes) : updater;
            return {
              ...n,
              subflow: {
                nodes: nextSubNodes,
                edges: n.subflow?.edges ?? [],
                zones: n.subflow?.zones,
              },
            };
          }),
        );
      } else {
        setLocalNodes(updater);
      }
    },
    [activeSubflowNodeId, previewVariationId],
  );

  const setWorkingEdges = useCallback(
    (updater: FunnelEdge[] | ((prev: FunnelEdge[]) => FunnelEdge[])) => {
      if (activeSubflowNodeId && previewVariationId === 'control') {
        setLocalNodes((prevNodes) =>
          prevNodes.map((n) => {
            if (n.id !== activeSubflowNodeId) return n;
            const prevSubEdges = n.subflow?.edges ?? [];
            const nextSubEdges = typeof updater === 'function' ? updater(prevSubEdges) : updater;
            return {
              ...n,
              subflow: {
                nodes: n.subflow?.nodes ?? [],
                edges: nextSubEdges,
                zones: n.subflow?.zones,
              },
            };
          }),
        );
      } else {
        setLocalEdges(updater);
      }
    },
    [activeSubflowNodeId, previewVariationId],
  );

  const pushHistorySnapshot = useCallback(
    (nodesSnap: FunnelNode[], edgesSnap: FunnelEdge[]) => {
      setPast((prev) => [
        ...prev.slice(-29),
        {
          nodes: JSON.parse(JSON.stringify(nodesSnap)),
          edges: JSON.parse(JSON.stringify(edgesSnap)),
        },
      ]);
      setFuture([]);
    },
    [],
  );

  const activeVariations = useMemo(
    () => funnel.variations.filter((v) => v.isActive),
    [funnel.variations],
  );

  const isReadOnlyVariation = previewVariationId !== 'control' && !editingVariationMode;

  const displayedGraph = useMemo(() => {
    if (previewVariationId !== 'control') {
      const foundVar = funnel.variations.find((v) => v.id === previewVariationId);
      if (foundVar) {
        if (editingVariationMode) {
          const sim = simulateFunnelFlow(localNodes, localEdges);
          return {
            nodes: sim.nodes,
            edges: sim.edges,
            isVariationPreview: true,
            variation: foundVar,
          };
        }
        return {
          nodes: foundVar.nodes,
          edges: foundVar.edges,
          isVariationPreview: true,
          variation: foundVar,
        };
      }
    }

    if (activeParentSubflowNode) {
      if (mode === 'simulate') {
        const sim = simulateFunnelFlow(workingNodes, workingEdges);
        return { nodes: sim.nodes, edges: sim.edges, isVariationPreview: false, variation: null };
      }
      return { nodes: workingNodes, edges: workingEdges, isVariationPreview: false, variation: null };
    }

    if (mode === 'simulate') {
      const sim = simulateFunnelFlow(localNodes, localEdges);
      return { nodes: sim.nodes, edges: sim.edges, isVariationPreview: false, variation: null };
    }

    if (period !== 'all') {
      const filtered = applyPeriodFilterToFunnel(
        { ...funnel, nodes: localNodes, edges: localEdges },
        period,
      );
      return { nodes: filtered.nodes, edges: filtered.edges, isVariationPreview: false, variation: null };
    }

    return { nodes: localNodes, edges: localEdges, isVariationPreview: false, variation: null };
  }, [
    previewVariationId,
    editingVariationMode,
    funnel,
    period,
    mode,
    localNodes,
    localEdges,
    activeParentSubflowNode,
    workingNodes,
    workingEdges,
  ]);

  const variationDiffMap = useMemo(() => {
    const diff = new Map<string, 'added' | 'modified'>();
    if (!displayedGraph.isVariationPreview) return diff;
    const origMap = new Map(funnel.nodes.map((n) => [n.id, n]));
    for (const vNode of displayedGraph.nodes) {
      const orig = origMap.get(vNode.id);
      if (!orig) {
        diff.set(vNode.id, 'added');
      } else if (
        orig.label !== vNode.label ||
        orig.metrics.conversionRate !== vNode.metrics.conversionRate ||
        orig.type !== vNode.type
      ) {
        diff.set(vNode.id, 'modified');
      }
    }
    return diff;
  }, [displayedGraph, funnel.nodes]);

  const snapshotDiff = useMemo(
    () =>
      computeFunnelSnapshotDiff({
        nodes: localNodes,
        edges: localEdges,
        publishedSnapshot: funnel.publishedSnapshot,
      }),
    [localNodes, localEdges, funnel.publishedSnapshot],
  );

  const snapshotDiffNodeMap = useMemo(() => {
    const map = new Map<string, 'added' | 'modified'>();
    if (!showSnapshotDiff || !snapshotDiff.hasPublished || displayedGraph.isVariationPreview) {
      return map;
    }
    for (const n of snapshotDiff.addedNodes) map.set(n.id, 'added');
    for (const m of snapshotDiff.modifiedNodes) map.set(m.nodeId, 'modified');
    return map;
  }, [showSnapshotDiff, snapshotDiff, displayedGraph.isVariationPreview]);

  const leadsCountByNode = useMemo(() => {
    const map = new Map<string, number>();
    for (const l of funnel.leads ?? []) {
      map.set(l.currentNodeId, (map.get(l.currentNodeId) ?? 0) + 1);
    }
    return map;
  }, [funnel.leads]);

  const leakMapMetrics = useMemo(
    () => computeLeakMapMetrics(displayedGraph.nodes, displayedGraph.edges, products),
    [displayedGraph.nodes, displayedGraph.edges, products],
  );

  const stalledLeadsByNode = useMemo(
    () => computeStalledLeadsByNode(displayedGraph.nodes, funnel.leads ?? []),
    [displayedGraph.nodes, funnel.leads],
  );

  const spotlightLead = useMemo(
    () =>
      spotlightLeadId
        ? (funnel.leads ?? []).find((l) => l.id === spotlightLeadId) ?? null
        : null,
    [spotlightLeadId, funnel.leads],
  );

  const leadPathResult = useMemo(
    () =>
      spotlightLead
        ? computeLeadPath(spotlightLead, displayedGraph.nodes, displayedGraph.edges)
        : null,
    [spotlightLead, displayedGraph.nodes, displayedGraph.edges],
  );

  const kpis = useMemo(
    () =>
      computeFunnelKPIs({
        nodes: displayedGraph.nodes,
        edges: displayedGraph.edges,
        leads: funnel.leads,
      }),
    [displayedGraph, funnel.leads],
  );

  const primarySelectedNodeId =
    selectedNodeIds.length > 0 ? selectedNodeIds[selectedNodeIds.length - 1] : null;

  const selectedNode = useMemo(
    () => displayedGraph.nodes.find((n) => n.id === primarySelectedNodeId) ?? null,
    [displayedGraph.nodes, primarySelectedNodeId],
  );

  const selectedEdge = useMemo(
    () => displayedGraph.edges.find((e) => e.id === selectedEdgeId) ?? null,
    [displayedGraph.edges, selectedEdgeId],
  );

  const persistChanges = useCallback(
    async (
      nodesToSave: FunnelNode[],
      edgesToSave: FunnelEdge[],
      nextMode: Funnel['mode'],
      silent = false,
    ) => {
      setSaving(true);
      try {
        if (previewVariationId !== 'control' && editingVariationMode && onSaveVariation) {
          const sim = simulateFunnelFlow(nodesToSave, edgesToSave);
          await onSaveVariation(previewVariationId, sim.nodes, sim.edges);
          setIsDirty(false);
          return;
        }
        const finalGraph =
          nextMode === 'simulate'
            ? simulateFunnelFlow(nodesToSave, edgesToSave)
            : { nodes: nodesToSave, edges: edgesToSave };
        await onSaveFunnel(
          {
            ...funnel,
            mode: nextMode,
            nodes: finalGraph.nodes,
            edges: finalGraph.edges,
            zones: localZones,
          },
          silent,
        );
        setIsDirty(false);
      } finally {
        setSaving(false);
      }
    },
    [funnel, localZones, onSaveFunnel, previewVariationId, editingVariationMode, onSaveVariation],
  );

  // Debounced Auto-Save
  useEffect(() => {
    if (!isDirty || isDraggingNodes || isPanning || marqueeRect || isReadOnlyVariation) {
      return;
    }
    const timer = setTimeout(() => {
      persistChanges(localNodes, localEdges, mode, true).catch(console.error);
    }, 1300);
    return () => clearTimeout(timer);
  }, [
    isDirty,
    isDraggingNodes,
    isPanning,
    marqueeRect,
    isReadOnlyVariation,
    localNodes,
    localEdges,
    localZones,
    mode,
    persistChanges,
  ]);

  const handleUndo = useCallback(() => {
    if (past.length === 0 || isReadOnlyVariation) return;
    const prevSnap = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [
      {
        nodes: JSON.parse(JSON.stringify(workingNodes)),
        edges: JSON.parse(JSON.stringify(workingEdges)),
      },
      ...f.slice(0, 29),
    ]);
    setWorkingNodes(prevSnap.nodes);
    setWorkingEdges(prevSnap.edges);
    setSelectedNodeIds([]);
    setSelectedEdgeId(null);
    setIsDirty(true);
  }, [past, workingNodes, workingEdges, setWorkingNodes, setWorkingEdges, isReadOnlyVariation]);

  const handleRedo = useCallback(() => {
    if (future.length === 0 || isReadOnlyVariation) return;
    const nextSnap = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [
      ...p.slice(-29),
      {
        nodes: JSON.parse(JSON.stringify(workingNodes)),
        edges: JSON.parse(JSON.stringify(workingEdges)),
      },
    ]);
    setWorkingNodes(nextSnap.nodes);
    setWorkingEdges(nextSnap.edges);
    setSelectedNodeIds([]);
    setSelectedEdgeId(null);
    setIsDirty(true);
  }, [future, workingNodes, workingEdges, setWorkingNodes, setWorkingEdges, isReadOnlyVariation]);

  const deleteSelected = useCallback(() => {
    if (isReadOnlyVariation) return;
    if (selectedNodeIds.length > 0) {
      pushHistorySnapshot(workingNodes, workingEdges);
      const idSet = new Set(selectedNodeIds);
      setWorkingNodes((prev) => prev.filter((n) => !idSet.has(n.id)));
      setWorkingEdges((prev) => prev.filter((e) => !idSet.has(e.source) && !idSet.has(e.target)));
      setSelectedNodeIds([]);
      setIsDirty(true);
    } else if (selectedEdgeId) {
      pushHistorySnapshot(workingNodes, workingEdges);
      setWorkingEdges((prev) => prev.filter((e) => e.id !== selectedEdgeId));
      setSelectedEdgeId(null);
      setIsDirty(true);
    }
  }, [
    isReadOnlyVariation,
    selectedNodeIds,
    selectedEdgeId,
    workingNodes,
    workingEdges,
    setWorkingNodes,
    setWorkingEdges,
    pushHistorySnapshot,
  ]);

  const duplicateSelectedNodes = useCallback(() => {
    if (isReadOnlyVariation || selectedNodeIds.length === 0) return;
    pushHistorySnapshot(workingNodes, workingEdges);
    const idSet = new Set(selectedNodeIds);
    const clones: FunnelNode[] = [];
    const newIds: string[] = [];
    for (const n of workingNodes) {
      if (!idSet.has(n.id)) continue;
      const newId = `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
      clones.push({
        ...JSON.parse(JSON.stringify(n)),
        id: newId,
        label: `${n.label} (cópia)`,
        x: n.x + 40,
        y: n.y + 40,
      });
      newIds.push(newId);
    }
    setWorkingNodes((prev) => [...prev, ...clones]);
    setSelectedNodeIds(newIds);
    setIsDirty(true);
  }, [
    isReadOnlyVariation,
    selectedNodeIds,
    workingNodes,
    workingEdges,
    setWorkingNodes,
    pushHistorySnapshot,
  ]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isEditingInput) return;

      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) {
        e.preventDefault();
        handleRedo();
      } else if (mod && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicateSelectedNodes();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelected();
      } else if (e.key === 'Escape') {
        setSelectedNodeIds([]);
        setSelectedEdgeId(null);
        setEditingEdgeId(null);
        setEditingTitleNodeId(null);
        setQuickAddFromNodeId(null);
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, duplicateSelectedNodes, deleteSelected]);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [moreMenuOpen]);

  // Pointer move / up for multi-node drag, pan, marquee, and 4-port connection drawing
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (isDraggingNodes && dragOriginsRef.current) {
        const dx = (e.clientX - dragOriginsRef.current.mouseX) / zoom;
        const dy = (e.clientY - dragOriginsRef.current.mouseY) / zoom;
        const origins = dragOriginsRef.current.origins;
        setWorkingNodes((prev) =>
          prev.map((n) => {
            const orig = origins.get(n.id);
            if (!orig) return n;
            return {
              ...n,
              x: Math.round((orig.x + dx) / 10) * 10,
              y: Math.round((orig.y + dy) / 10) * 10,
            };
          }),
        );
        setIsDirty(true);
      } else if (zoneInteractionRef.current) {
        const zi = zoneInteractionRef.current;
        const dx = (e.clientX - zi.mouseX) / zoom;
        const dy = (e.clientY - zi.mouseY) / zoom;
        setLocalZones((prev) =>
          prev.map((z) => {
            if (z.id !== zi.zoneId) return z;
            if (zi.kind === 'move') {
              return {
                ...z,
                x: Math.round((zi.origX + dx) / 10) * 10,
                y: Math.round((zi.origY + dy) / 10) * 10,
              };
            }
            return {
              ...z,
              width: Math.max(240, Math.round((zi.origW + dx) / 10) * 10),
              height: Math.max(180, Math.round((zi.origH + dy) / 10) * 10),
            };
          }),
        );
        setIsDirty(true);
      } else if (isPanning && panStartRef.current) {
        setPan({
          x: panStartRef.current.panX + (e.clientX - panStartRef.current.mouseX),
          y: panStartRef.current.panY + (e.clientY - panStartRef.current.mouseY),
        });
      } else if (marqueeRect && canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect();
        setMarqueeRect((prev) =>
          prev
            ? {
                ...prev,
                currX: (e.clientX - rect.left - pan.x) / zoom,
                currY: (e.clientY - rect.top - pan.y) / zoom,
              }
            : null,
        );
      } else if (connectingFrom && canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect();
        setConnectingFrom((prev) => (prev ? { ...prev, moved: true } : null));
        setConnectPointer({
          x: (e.clientX - rect.left - pan.x) / zoom,
          y: (e.clientY - rect.top - pan.y) / zoom,
        });
      }
    };

    const handlePointerUp = () => {
      if (isDraggingNodes) {
        setIsDraggingNodes(false);
        dragOriginsRef.current = null;
      }
      if (zoneInteractionRef.current) {
        zoneInteractionRef.current = null;
      }
      if (isPanning) {
        setIsPanning(false);
        panStartRef.current = null;
      }
      if (marqueeRect) {
        const minX = Math.min(marqueeRect.startX, marqueeRect.currX);
        const maxX = Math.max(marqueeRect.startX, marqueeRect.currX);
        const minY = Math.min(marqueeRect.startY, marqueeRect.currY);
        const maxY = Math.max(marqueeRect.startY, marqueeRect.currY);
        if (maxX - minX > 12 && maxY - minY > 12) {
          const hits = displayedGraph.nodes
            .filter((n) => {
              const sz = getNodeSize(n);
              return n.x < maxX && n.x + sz.width > minX && n.y < maxY && n.y + sz.height > minY;
            })
            .map((n) => n.id);
          setSelectedNodeIds(hits);
        }
        setMarqueeRect(null);
      }
      if (connectingFrom) {
        // Click (no drag) on the right '+' port opens Quick-Add Next Node popover!
        if (!connectingFrom.moved) {
          setQuickAddFromNodeId(connectingFrom.nodeId);
        }
        setConnectingFrom(null);
        setConnectPointer(null);
      }
      isDraggingMinimapRef.current = false;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('blur', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('blur', handlePointerUp);
    };
  }, [
    isDraggingNodes,
    isPanning,
    marqueeRect,
    connectingFrom,
    zoom,
    pan,
    displayedGraph.nodes,
    getNodeSize,
    setWorkingNodes,
  ]);

  const buildNewNode = (item: NodeCatalogItem, x: number, y: number): FunnelNode => {
    const id = `n-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    return {
      id,
      type: item.type,
      category: item.category,
      label: item.label,
      subtitle: item.shortDesc,
      x: Math.round(x / 10) * 10,
      y: Math.round(y / 10) * 10,
      metrics: {
        visitors: item.category === 'traffic' ? 5000 : 0,
        conversions: item.category === 'traffic' ? 5000 : 0,
        conversionRate: item.defaultConversionRate,
        cost: item.category === 'traffic' ? 1500 : 0,
        revenue: 0,
        avgTicket: item.isRevenue ? 197 : undefined,
        openRate: item.isDispatch ? 78 : undefined,
        clickRate: item.isDispatch ? 26 : undefined,
      },
      externalSource: 'manual',
      whatsappConfig: item.isWhatsApp
        ? {
            exactMessage: 'Oi {{nome}}, tudo bem? Vi seu interesse agora pouco — posso te ajudar a finalizar?',
            customerCondition: 'Respondeu ou abandonou etapa anterior',
            owner: 'Ana · Atendimento',
            window24hActive: true,
            followUpDeadlineHours: 2,
            nextStep: 'Enviar link direto + tirar dúvida',
          }
        : undefined,
      trafficConfig:
        item.category === 'traffic'
          ? {
              utmSource: item.type.replace('_ads', ''),
              utmCampaign: 'campanha_principal',
              cpc: 0.65,
              ctr: 2.1,
            }
          : undefined,
      themeConfig:
        item.type === 'email_blast' ||
        item.type === 'email_sequence' ||
        item.type === 'email_resend_unopened'
          ? { emailSubject: 'Condição especial liberada por 24h' }
          : item.type === 'wait_delay'
            ? { delayHours: 24 }
            : item.type === 'split_ab'
              ? { splitRatioA: 50 }
              : item.type === 'condition_if'
                ? { splitRatioA: 50, conditionExpr: 'Respondeu em até 2h?' }
                : item.category === 'sales' &&
                    item.type !== 'contract_won' &&
                    item.type !== 'assisted_sale' &&
                    item.type !== 'subscription_mrr'
                  ? { callDurationMin: 30, showRate: 76 }
                  : undefined,
      automationConfig: isAutomationNodeType(item.type)
        ? {
            enabled: false,
            ...(item.type === 'auto_trigger' ? { triggerEvent: 'pix_pending' as AutomationTriggerEvent, thresholdPercent: 10 } : {}),
            ...(item.type === 'auto_wait' ? { waitMinutes: 15 } : {}),
            ...(item.type === 'auto_condition' ? { conditionKind: 'not_paid' as AutomationConditionKind } : {}),
            ...(item.type === 'auto_action' ? { actionKind: 'whatsapp_message' as AutomationActionKind, message: '' } : {}),
          }
        : undefined,
      nodeSpec: getExtendedNodeDefaultSpec(item.type),
    };
  };

  const addNodeAt = (item: NodeCatalogItem, x: number, y: number) => {
    if (isReadOnlyVariation) onChangePreviewVariationId('control');
    pushHistorySnapshot(workingNodes, workingEdges);
    const newNode = buildNewNode(item, x, y);
    setWorkingNodes((prev) => [...prev, newNode]);
    setSelectedNodeIds([newNode.id]);
    setSelectedEdgeId(null);
    setIsDirty(true);
  };

  const handleQuickAddConnectedNode = (sourceNodeId: string, item: NodeCatalogItem) => {
    const src = workingNodes.find((n) => n.id === sourceNodeId);
    if (!src) return;
    pushHistorySnapshot(workingNodes, workingEdges);
    const srcSize = getNodeSize(src);
    const newNode = buildNewNode(item, src.x + srcSize.width + 110, src.y);
    const rate = src.metrics.conversionRate || 30;
    const edgeKind = inferEdgeKind(src.type, newNode.type);
    const newEdge: FunnelEdge = {
      id: `e-${Date.now().toString(36)}`,
      source: sourceNodeId,
      target: newNode.id,
      label: `${rate}%`,
      conversionRate: rate,
      volume: Math.round((src.metrics.visitors * rate) / 100),
      edgeKind,
    };
    setWorkingNodes((prev) => [...prev, newNode]);
    setWorkingEdges((prev) => [...prev, newEdge]);
    setQuickAddFromNodeId(null);
    setSelectedNodeIds([newNode.id]);
    setIsDirty(true);
  };

  const handleQuickAddFlowBlock = (sourceNodeId: string, blockId: string) => {
    const src = workingNodes.find((n) => n.id === sourceNodeId);
    if (!src) return;
    const built = instantiateBlockConnectedToNode(blockId, src, workingNodes, customBlocks);
    if (!built) return;
    pushHistorySnapshot(workingNodes, workingEdges);
    setWorkingNodes((prev) => [...prev, ...built.nodes]);
    setWorkingEdges((prev) => [...prev, ...built.edges]);
    setQuickAddFromNodeId(null);
    setSelectedNodeIds(built.nodes.map((n) => n.id));
    setSelectedEdgeId(null);
    setIsDirty(true);
  };

  const handleDeleteCustomBlock = (blockId: string) => {
    setCustomBlocks(deleteCustomFunnelBlock(blockId));
    deleteCustomBlockApi(blockId)
      .then(({ blocks }) => {
        setCustomBlocks(replaceCustomFunnelBlocksCache(blocks));
      })
      .catch((err) => {
        console.error('Erro ao excluir fluxo salvo no servidor:', err);
      });
  };

  const handleDropOnCanvas = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rawType = e.dataTransfer.getData('application/vektor-node-type');
    if (!rawType || !canvasRef.current) return;
    const item = NODE_CATALOG.find((c) => c.type === rawType);
    if (!item) return;

    const rect = canvasRef.current.getBoundingClientRect();
    const defaultW = getNodeCardWidth({ type: item.type, category: item.category });
    const defaultH = getNodeCardHeight({ type: item.type, category: item.category });
    const x = (e.clientX - rect.left - pan.x) / zoom - defaultW / 2;
    const y = (e.clientY - rect.top - pan.y) / zoom - defaultH / 2;
    addNodeAt(item, x, y);
  };

  const completeConnection = (targetId: string, targetPort?: EdgePort) => {
    if (!connectingFrom || connectingFrom.nodeId === targetId) return;
    const exists = workingEdges.some((e) => e.source === connectingFrom.nodeId && e.target === targetId);
    if (exists) {
      setConnectingFrom(null);
      setConnectPointer(null);
      return;
    }

    pushHistorySnapshot(workingNodes, workingEdges);
    const srcNode = workingNodes.find((n) => n.id === connectingFrom.nodeId);
    const dstNode = workingNodes.find((n) => n.id === targetId);
    const defaultRate =
      srcNode?.metrics.conversionRate && srcNode.metrics.conversionRate > 0
        ? srcNode.metrics.conversionRate
        : 30;
    const edgeKind =
      srcNode && dstNode ? inferEdgeKind(srcNode.type, dstNode.type) : 'default';

    const newEdge: FunnelEdge = {
      id: `e-${Date.now().toString(36)}`,
      source: connectingFrom.nodeId,
      target: targetId,
      label: `${defaultRate}%`,
      conversionRate: defaultRate,
      volume: Math.round(((srcNode?.metrics.visitors ?? 0) * defaultRate) / 100),
      sourcePort: connectingFrom.port,
      targetPort,
      edgeKind,
    };

    setWorkingEdges((prev) => [...prev, newEdge]);
    setConnectingFrom(null);
    setConnectPointer(null);
    setSelectedEdgeId(newEdge.id);
    setSelectedNodeIds([]);
    setIsDirty(true);
  };

  const handleAutoOrganize = () => {
    pushHistorySnapshot(workingNodes, workingEdges);
    if (activeParentSubflowNode) {
      const arranged = autoLayoutFunnel(workingNodes, workingEdges, true);
      setWorkingNodes(arranged);
    } else {
      const arranged = autoLayoutWithZones(localNodes, localEdges, localZones, true);
      setLocalNodes(arranged.nodes);
      setLocalZones(arranged.zones);
    }
    setPan({ x: 32, y: 28 });
    setZoom(0.85);
    setIsDirty(true);
  };

  const handleFitView = () => {
    if (!canvasRef.current) return;
    const targetRects = showAllLayers
      ? unifiedMapData.frames.map((f) => ({ x: f.x, y: f.y, width: f.width, height: f.height }))
      : displayedGraph.nodes.map((n) => {
          const sz = getNodeSize(n);
          return { x: n.x, y: n.y, width: sz.width, height: sz.height };
        });
    if (targetRects.length === 0) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const minX = Math.min(...targetRects.map((r) => r.x));
    const maxX = Math.max(...targetRects.map((r) => r.x + r.width));
    const minY = Math.min(...targetRects.map((r) => r.y));
    const maxY = Math.max(...targetRects.map((r) => r.y + r.height));

    const contentW = Math.max(300, maxX - minX + 140);
    const contentH = Math.max(250, maxY - minY + 140);
    const minZoom = showAllLayers ? 0.14 : 0.2;
    const nextZoom = Math.min(1.15, Math.max(minZoom, Math.min(rect.width / contentW, rect.height / contentH)));
    setZoom(Number(nextZoom.toFixed(2)));
    setPan({
      x: Math.round((rect.width - contentW * nextZoom) / 2 - minX * nextZoom + 48),
      y: Math.round((rect.height - contentH * nextZoom) / 2 - minY * nextZoom + 56),
    });
  };

  const handleJumpToZone = (zone: FunnelZone) => {
    if (!canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const targetZoom = Number(
      Math.min(0.95, Math.max(0.45, Math.min((rect.width - 80) / Math.max(320, zone.width), (rect.height - 90) / Math.max(280, zone.height)))).toFixed(2),
    );
    const centerX = zone.x + zone.width / 2;
    const centerY = zone.y + zone.height / 2;
    setZoom(targetZoom);
    setPan({
      x: Math.round(rect.width / 2 - centerX * targetZoom),
      y: Math.round(rect.height / 2 - centerY * targetZoom + 14),
    });
  };

  const handleExportSvg = () => {
    const nodes = displayedGraph.nodes;
    if (nodes.length === 0) return;
    const pad = 60;
    const minX = Math.min(...nodes.map((n) => n.x)) - pad;
    const minY = Math.min(...nodes.map((n) => n.y)) - pad;
    const maxX = Math.max(...nodes.map((n) => n.x + getNodeSize(n).width)) + pad;
    const maxY = Math.max(...nodes.map((n) => n.y + getNodeSize(n).height)) + pad;
    const w = maxX - minX;
    const h = maxY - minY;
    const map = new Map(nodes.map((n) => [n.id, n]));

    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    const edgeSvg = displayedGraph.edges
      .map((e) => {
        const s = map.get(e.source);
        const d = map.get(e.target);
        if (!s || !d) return '';
        const g = computeSmartEdgeGeometry(
          s,
          d,
          getNodeSize(s),
          getNodeSize(d),
          e.sourcePort,
          e.targetPort,
        );
        const stroke =
          e.edgeKind === 'positive'
            ? '#059669'
            : e.edgeKind === 'negative'
              ? '#E11D48'
              : e.edgeKind === 'recovery'
                ? '#D97706'
                : '#94A3B8';
        const dash = e.edgeKind === 'negative' ? ' stroke-dasharray="6 4"' : '';
        return `<path d="${g.pathD}" fill="none" stroke="${stroke}" stroke-width="2"${dash} />
          <rect x="${g.midX - 38}" y="${g.midY - 12}" width="76" height="24" rx="6" fill="#FFFFFF" stroke="#CBD5E1" />
          <text x="${g.midX}" y="${g.midY + 4}" text-anchor="middle" font-family="monospace" font-size="11" fill="#0F172A">${e.conversionRate}% · ${formatNumberBR(e.volume)}</text>`;
      })
      .join('\n');

    const nodeSvg = nodes
      .map((n) => {
        const sz = getNodeSize(n);
        return `<rect x="${n.x}" y="${n.y}" width="${sz.width}" height="${sz.height}" rx="12" fill="#FFFFFF" stroke="#CBD5E1" />
          <text x="${n.x + 14}" y="${n.y + 26}" font-family="sans-serif" font-weight="600" font-size="13" fill="#0F172A">${esc(n.label)}</text>
          <text x="${n.x + 14}" y="${n.y + 44}" font-family="sans-serif" font-size="11" fill="#64748B">${esc(n.subtitle || n.type)}</text>
          <text x="${n.x + 14}" y="${n.y + sz.height - 16}" font-family="monospace" font-size="11" fill="#0F172A">Qtd: ${formatNumberBR(n.metrics.visitors)} | ${n.metrics.conversionRate}%</text>`;
      })
      .join('\n');

    const svgDoc = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${w} ${h}" width="${w}" height="${h}" style="background:#F8FAFC">
${edgeSvg}
${nodeSvg}
</svg>`;
    const blob = new Blob([svgDoc], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${funnel.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const updateNodeById = (
    nodeId: string,
    patch: Partial<FunnelNode> & {
      metricsPatch?: Partial<FunnelNode['metrics']>;
      whatsappPatch?: Partial<WhatsAppNodeConfig>;
      trafficPatch?: Partial<TrafficNodeConfig>;
      themePatch?: Partial<NodeThemeConfig>;
      opsPatch?: Partial<NodeOpsRules>;
      dossierPatch?: Partial<NodeExecutionDossier>;
      offerPatch?: Partial<OfferStateConfig>;
      slaPatch?: Partial<NodeSlaConfig>;
      automationPatch?: Partial<NodeAutomationConfig>;
      nodeSpecPatch?: NodeSpecValues;
    },
  ) => {
    if (isReadOnlyVariation) return;

    setWorkingNodes((prev) =>
      prev.map((n) => {
        if (n.id !== nodeId) return n;
        const baseWa: WhatsAppNodeConfig = n.whatsappConfig ?? {
          exactMessage: '',
          customerCondition: '',
          owner: 'Atendimento',
          window24hActive: true,
          followUpDeadlineHours: 2,
          nextStep: '',
        };
        const baseTraffic: TrafficNodeConfig = n.trafficConfig ?? {};
        const baseTheme: NodeThemeConfig = n.themeConfig ?? {};
        const baseOps: NodeOpsRules = n.opsRules ?? {};
        const baseOffer: OfferStateConfig = n.offerState ?? { status: 'active' };
        const baseSla: NodeSlaConfig = n.slaConfig ?? { maxMinutes: 120, alertEnabled: false };
        const baseAutomation: NodeAutomationConfig = n.automationConfig ?? { enabled: false };
        const baseDossier: NodeExecutionDossier = n.dossier ?? {
          creatives: [],
          scripts: [],
          testHistory: [],
          updatedAt: new Date().toISOString(),
        };
        const nextType = patch.type ?? n.type;
        const nextCategory =
          patch.category ??
          (patch.type ? NODE_CATALOG.find((c) => c.type === patch.type)?.category ?? n.category : n.category);
        return {
          ...n,
          ...patch,
          type: nextType,
          category: nextCategory,
          metrics: patch.metricsPatch ? { ...n.metrics, ...patch.metricsPatch } : n.metrics,
          whatsappConfig: patch.whatsappPatch ? { ...baseWa, ...patch.whatsappPatch } : n.whatsappConfig,
          trafficConfig: patch.trafficPatch ? { ...baseTraffic, ...patch.trafficPatch } : n.trafficConfig,
          themeConfig: patch.themePatch ? { ...baseTheme, ...patch.themePatch } : n.themeConfig,
          opsRules: patch.opsPatch ? { ...baseOps, ...patch.opsPatch } : n.opsRules,
          offerState: patch.offerPatch ? { ...baseOffer, ...patch.offerPatch } : n.offerState,
          slaConfig: patch.slaPatch ? { ...baseSla, ...patch.slaPatch } : n.slaConfig,
          automationConfig: patch.automationPatch
            ? { ...baseAutomation, ...patch.automationPatch }
            : n.automationConfig,
          nodeSpec: patch.nodeSpecPatch
            ? { ...(n.nodeSpec ?? {}), ...patch.nodeSpecPatch }
            : n.nodeSpec,
          dossier: patch.dossierPatch ? { ...baseDossier, ...patch.dossierPatch } : n.dossier,
        };
      }),
    );

    if ((mode === 'simulate' || editingVariationMode) && patch.metricsPatch?.conversionRate !== undefined) {
      const nextRate = Math.min(100, Math.max(0, patch.metricsPatch.conversionRate));
      const outgoing = workingEdges.filter((e) => e.source === nodeId);
      if (outgoing.length === 1) {
        const edgeId = outgoing[0].id;
        setWorkingEdges((prev) =>
          prev.map((e) => (e.id === edgeId ? { ...e, conversionRate: nextRate } : e)),
        );
      }
    }

    setIsDirty(true);
  };

  const updateEdgeById = (edgeId: string, patch: Partial<FunnelEdge>) => {
    if (isReadOnlyVariation) return;
    setWorkingEdges((prev) => prev.map((e) => (e.id === edgeId ? { ...e, ...patch } : e)));
    setIsDirty(true);
  };

  const commitInlineEdgeEdit = () => {
    if (!editingEdgeId) return;
    const parsed = Number(editingEdgeValue.replace(',', '.'));
    if (!Number.isNaN(parsed)) {
      pushHistorySnapshot(workingNodes, workingEdges);
      updateEdgeById(editingEdgeId, { conversionRate: Math.min(100, Math.max(0, parsed)) });
    }
    setEditingEdgeId(null);
  };

  const commitInlineTitleEdit = () => {
    if (!editingTitleNodeId) return;
    const trimmed = editingTitleValue.trim();
    if (trimmed) {
      pushHistorySnapshot(workingNodes, workingEdges);
      updateNodeById(editingTitleNodeId, { label: trimmed });
    }
    setEditingTitleNodeId(null);
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSyncRecords();
    } finally {
      setSyncing(false);
    }
  };

  const handleAddZone = () => {
    if (isReadOnlyVariation) return;
    const colors: FunnelZone['color'][] = ['blue', 'emerald', 'amber', 'indigo', 'slate'];
    const color = colors[localZones.length % colors.length];
    const newZone: FunnelZone = {
      id: `zn-${Date.now().toString(36)}`,
      label: `Fase ${localZones.length + 1} — Nova Etapa`,
      color,
      x: Math.round(((120 - pan.x) / zoom + localZones.length * 40) / 10) * 10,
      y: Math.round(((80 - pan.y) / zoom) / 10) * 10,
      width: 420,
      height: 360,
    };
    setLocalZones((prev) => [...prev, newZone]);
    setIsDirty(true);
  };

  const cycleZoneColor = (zoneId: string) => {
    const order: FunnelZone['color'][] = ['slate', 'blue', 'emerald', 'amber', 'indigo'];
    setLocalZones((prev) =>
      prev.map((z) => {
        if (z.id !== zoneId) return z;
        const nextIdx = (order.indexOf(z.color) + 1) % order.length;
        return { ...z, color: order[nextIdx] };
      }),
    );
    setIsDirty(true);
  };

  const commitZoneLabel = () => {
    if (!editingZoneId) return;
    const trimmed = editingZoneValue.trim();
    if (trimmed) {
      setLocalZones((prev) =>
        prev.map((z) => (z.id === editingZoneId ? { ...z, label: trimmed } : z)),
      );
      setIsDirty(true);
    }
    setEditingZoneId(null);
  };

  const filteredCatalog = useMemo(() => {
    const q = paletteSearch.trim().toLowerCase();
    return NODE_CATALOG.filter((item) => {
      if (activeCatFilter !== 'all' && item.category !== activeCatFilter) return false;
      if (!q) return true;
      return item.label.toLowerCase().includes(q) || item.shortDesc.toLowerCase().includes(q);
    });
  }, [paletteSearch, activeCatFilter]);

  const nodeMap = useMemo(
    () => new Map(displayedGraph.nodes.map((n) => [n.id, n])),
    [displayedGraph.nodes],
  );

  // Fase 1: Layer filtering (Tudo / Principal / Recuperação / Perdas)
  const layerVisibility = useMemo(() => {
    if (canvasLayerFilter === 'all') {
      return { dimmedEdgeIds: new Set<string>(), dimmedNodeIds: new Set<string>() };
    }
    const activeEdgeIds = new Set<string>();
    const activeNodeIds = new Set<string>();
    for (const edge of displayedGraph.edges) {
      const src = nodeMap.get(edge.source);
      const dst = nodeMap.get(edge.target);
      const kind = edge.edgeKind ?? 'default';
      let matches = false;
      if (canvasLayerFilter === 'main') {
        matches =
          (kind === 'default' || kind === 'positive') &&
          (!dst || !LOSS_LAYER_TYPES.has(dst.type));
      } else if (canvasLayerFilter === 'recovery') {
        matches =
          kind === 'recovery' ||
          Boolean(src && RECOVERY_LAYER_TYPES.has(src.type)) ||
          Boolean(dst && RECOVERY_LAYER_TYPES.has(dst.type));
      } else if (canvasLayerFilter === 'losses') {
        matches =
          kind === 'negative' ||
          Boolean(src && LOSS_LAYER_TYPES.has(src.type)) ||
          Boolean(dst && LOSS_LAYER_TYPES.has(dst.type));
      }
      if (matches) {
        activeEdgeIds.add(edge.id);
        activeNodeIds.add(edge.source);
        activeNodeIds.add(edge.target);
      }
    }

    if (canvasLayerFilter === 'main') {
      for (const n of displayedGraph.nodes) {
        if (!LOSS_LAYER_TYPES.has(n.type) && !RECOVERY_LAYER_TYPES.has(n.type)) {
          activeNodeIds.add(n.id);
        }
      }
    }

    const dimmedEdgeIds = new Set<string>();
    for (const edge of displayedGraph.edges) {
      if (!activeEdgeIds.has(edge.id)) dimmedEdgeIds.add(edge.id);
    }
    const dimmedNodeIds = new Set<string>();
    for (const n of displayedGraph.nodes) {
      if (!activeNodeIds.has(n.id)) dimmedNodeIds.add(n.id);
    }
    return { dimmedEdgeIds, dimmedNodeIds };
  }, [canvasLayerFilter, displayedGraph.edges, displayedGraph.nodes, nodeMap]);

  // Unified "Ver Tudo" multi-layer layout (root funnel + all descendant subfunnels)
  const unifiedMapData = useMemo(() => {
    const map = funnelByIdMap.size > 0 ? new Map(funnelByIdMap) : new Map<string, Funnel>();
    map.set(funnel.id, funnel);

    // Walk up to root ancestor for true full-project view
    let root: Funnel = funnel;
    const seenUp = new Set<string>([root.id]);
    while (root.parentFunnelId) {
      const parent = map.get(root.parentFunnelId);
      if (!parent || seenUp.has(parent.id)) break;
      seenUp.add(parent.id);
      root = parent;
    }

    // BFS down collecting descendants (cycle-safe, max 16 layers)
    interface LayerEntry {
      funnel: Funnel;
      depth: number;
      parentFunnelId?: string;
      parentNodeId?: string;
      parentNodeLabel?: string;
    }
    const entries: LayerEntry[] = [{ funnel: root, depth: 0 }];
    const visited = new Set<string>([root.id]);
    const queue: LayerEntry[] = [{ funnel: root, depth: 0 }];

    while (queue.length > 0 && entries.length < 16) {
      const cur = queue.shift()!;
      const curNodes = cur.funnel.id === funnel.id ? localNodes : cur.funnel.nodes;
      for (const n of curNodes) {
        if (n.childFunnelId && map.has(n.childFunnelId) && !visited.has(n.childFunnelId)) {
          visited.add(n.childFunnelId);
          const childEntry: LayerEntry = {
            funnel: map.get(n.childFunnelId)!,
            depth: cur.depth + 1,
            parentFunnelId: cur.funnel.id,
            parentNodeId: n.id,
            parentNodeLabel: n.label,
          };
          entries.push(childEntry);
          queue.push(childEntry);
        }
      }
      const directChildren = getDirectChildFunnelIds(cur.funnel, Array.from(map.values()));
      for (const cid of directChildren) {
        if (!visited.has(cid) && map.has(cid) && entries.length < 16) {
          visited.add(cid);
          const childEntry: LayerEntry = {
            funnel: map.get(cid)!,
            depth: cur.depth + 1,
            parentFunnelId: cur.funnel.id,
          };
          entries.push(childEntry);
          queue.push(childEntry);
        }
      }
    }

    const byDepth = new Map<number, LayerEntry[]>();
    for (const entry of entries) {
      const list = byDepth.get(entry.depth) ?? [];
      list.push(entry);
      byDepth.set(entry.depth, list);
    }

    const framePadX = 48;
    const framePadTop = 64;
    const framePadBottom = 44;
    const gapX = 110;
    const gapY = 150;

    interface UnifiedFrame {
      funnel: Funnel;
      depth: number;
      x: number;
      y: number;
      width: number;
      height: number;
      parentNodeLabel?: string;
      nodeCount: number;
      isCurrent: boolean;
    }
    interface UnifiedNode {
      key: string;
      originalId: string;
      funnelId: string;
      node: FunnelNode;
      x: number;
      y: number;
      width: number;
      height: number;
    }
    interface UnifiedEdge {
      key: string;
      edge: FunnelEdge;
      from: UnifiedNode;
      to: UnifiedNode;
    }
    interface BridgeLink {
      key: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      label?: string;
    }

    const frames: UnifiedFrame[] = [];
    const nodes: UnifiedNode[] = [];
    const edges: UnifiedEdge[] = [];
    const frameByFunnelId = new Map<string, UnifiedFrame>();
    const nodeByKey = new Map<string, UnifiedNode>();

    const maxDepth = Math.max(...Array.from(byDepth.keys()));
    let cursorY = 40;

    for (let d = 0; d <= maxDepth; d++) {
      const row = byDepth.get(d) ?? [];
      const rowMeasured = row.map((entry) => {
        const rawNodes = entry.funnel.id === funnel.id ? localNodes : entry.funnel.nodes;
        const rawEdges = entry.funnel.id === funnel.id ? localEdges : entry.funnel.edges;
        if (rawNodes.length === 0) {
          return { entry, rawNodes, rawEdges, minX: 0, minY: 0, width: 420, height: 220 };
        }
        const minX = Math.min(...rawNodes.map((n) => n.x));
        const minY = Math.min(...rawNodes.map((n) => n.y));
        const maxX = Math.max(...rawNodes.map((n) => n.x + getNodeCardWidth(n)));
        const maxY = Math.max(...rawNodes.map((n) => n.y + getNodeCardHeight(n)));
        return {
          entry,
          rawNodes,
          rawEdges,
          minX,
          minY,
          width: Math.max(420, maxX - minX + framePadX * 2),
          height: Math.max(240, maxY - minY + framePadTop + framePadBottom),
        };
      });

      const totalRowW =
        rowMeasured.reduce((acc, r) => acc + r.width, 0) + Math.max(0, rowMeasured.length - 1) * gapX;
      let cursorX = -totalRowW / 2;
      let maxRowH = 0;

      for (const rm of rowMeasured) {
        const frame: UnifiedFrame = {
          funnel: rm.entry.funnel,
          depth: d,
          x: cursorX,
          y: cursorY,
          width: rm.width,
          height: rm.height,
          parentNodeLabel: rm.entry.parentNodeLabel,
          nodeCount: rm.rawNodes.length,
          isCurrent: rm.entry.funnel.id === funnel.id,
        };
        frames.push(frame);
        frameByFunnelId.set(rm.entry.funnel.id, frame);

        for (const n of rm.rawNodes) {
          const nw = getNodeCardWidth(n);
          const nh = getNodeCardHeight(n);
          const un: UnifiedNode = {
            key: `${rm.entry.funnel.id}:${n.id}`,
            originalId: n.id,
            funnelId: rm.entry.funnel.id,
            node: {
              ...n,
              x: frame.x + framePadX + (n.x - rm.minX),
              y: frame.y + framePadTop + (n.y - rm.minY),
            },
            x: frame.x + framePadX + (n.x - rm.minX),
            y: frame.y + framePadTop + (n.y - rm.minY),
            width: nw,
            height: nh,
          };
          nodes.push(un);
          nodeByKey.set(un.key, un);
        }

        for (const e of rm.rawEdges) {
          const from = nodeByKey.get(`${rm.entry.funnel.id}:${e.source}`);
          const to = nodeByKey.get(`${rm.entry.funnel.id}:${e.target}`);
          if (from && to) {
            edges.push({ key: `${rm.entry.funnel.id}:${e.id}`, edge: e, from, to });
          }
        }

        cursorX += rm.width + gapX;
        if (rm.height > maxRowH) maxRowH = rm.height;
      }
      cursorY += maxRowH + gapY;
    }

    const bridges: BridgeLink[] = [];
    for (const entry of entries) {
      if (!entry.parentFunnelId) continue;
      const childFrame = frameByFunnelId.get(entry.funnel.id);
      const parentFrame = frameByFunnelId.get(entry.parentFunnelId);
      if (!childFrame || !parentFrame) continue;

      if (entry.parentNodeId) {
        const parentUn = nodeByKey.get(`${entry.parentFunnelId}:${entry.parentNodeId}`);
        if (parentUn) {
          bridges.push({
            key: `br-${entry.parentFunnelId}-${entry.funnel.id}`,
            x1: parentUn.x + parentUn.width / 2,
            y1: parentUn.y + parentUn.height,
            x2: childFrame.x + childFrame.width / 2,
            y2: childFrame.y,
            label: entry.parentNodeLabel,
          });
          continue;
        }
      }
      bridges.push({
        key: `br-${entry.parentFunnelId}-${entry.funnel.id}`,
        x1: parentFrame.x + parentFrame.width / 2,
        y1: parentFrame.y + parentFrame.height,
        x2: childFrame.x + childFrame.width / 2,
        y2: childFrame.y,
      });
    }

    return {
      frames,
      nodes,
      edges,
      bridges,
      layerCount: frames.length,
      totalNodes: nodes.length,
    };
  }, [funnel, funnelByIdMap, localNodes, localEdges]);

  const hasMultipleLayers = unifiedMapData.layerCount > 1;

  // AI Smart Executive Filters
  const smartFilterPayload = smartFiltersByFunnel[funnel.id] ?? null;
  const activeSmartFilter = useMemo(
    () =>
      activeSmartFilterId && smartFilterPayload
        ? smartFilterPayload.filters.find((f) => f.id === activeSmartFilterId) ?? null
        : null,
    [activeSmartFilterId, smartFilterPayload],
  );
  const activeSmartNodeIdSet = useMemo(
    () => (activeSmartFilter ? new Set(activeSmartFilter.nodeIds) : null),
    [activeSmartFilter],
  );

  const handleGenerateSmartFilters = useCallback(async () => {
    if (loadingSmartFilters) return;
    setLoadingSmartFilters(true);
    setSmartFiltersError(null);
    try {
      const result = await generateSmartFiltersApi(funnel.id);
      setSmartFiltersByFunnel((prev) => ({
        ...prev,
        [funnel.id]: result,
      }));
      setActiveSmartFilterId(null);
    } catch (err) {
      setSmartFiltersError(err instanceof Error ? err.message : 'Não foi possível gerar filtros.');
    } finally {
      setLoadingSmartFilters(false);
    }
  }, [funnel.id, loadingSmartFilters]);

  const openSubfunnelForNode = useCallback(
    (node: FunnelNode) => {
      const linkedChild = node.childFunnelId ? funnelByIdMap.get(node.childFunnelId) : undefined;
      if (linkedChild) {
        if (onOpenSubfunnelFullscreen) {
          onOpenSubfunnelFullscreen(linkedChild.id);
        } else if (onOpenSubfunnelPopup) {
          onOpenSubfunnelPopup(linkedChild.id, {
            parentFunnelId: funnel.id,
            nodeId: node.id,
            ownerEntityType: 'node',
            ownerEntityId: node.id,
            ownerEntityLabel: node.label,
          });
        }
        return true;
      }
      if ((node.subflow?.nodes?.length ?? 0) > 0 && !activeParentSubflowNode) {
        setSelectedNodeIds([]);
        setSelectedEdgeId(null);
        setActiveSubflowNodeId(node.id);
        setPan({ x: 48, y: 48 });
        setZoom(0.9);
        return true;
      }
      return false;
    },
    [funnelByIdMap, onOpenSubfunnelFullscreen, onOpenSubfunnelPopup, funnel.id, activeParentSubflowNode],
  );

  // Fase 1: Minimap world bounding box
  const minimapBounds = useMemo(() => {
    const rects: Array<{ x: number; y: number; w: number; h: number }> = [];
    if (showAllLayers) {
      for (const f of unifiedMapData.frames) {
        rects.push({ x: f.x, y: f.y, w: f.width, h: f.height });
      }
    } else {
      for (const n of displayedGraph.nodes) {
        const sz = getNodeSize(n);
        rects.push({ x: n.x, y: n.y, w: sz.width, h: sz.height });
      }
      if (!activeParentSubflowNode) {
        for (const z of localZones) {
          rects.push({ x: z.x, y: z.y, w: z.width, h: z.height });
        }
      }
    }
    if (rects.length === 0) {
      return { minX: 0, minY: 0, width: 1200, height: 800 };
    }
    const minX = Math.min(...rects.map((r) => r.x)) - 80;
    const minY = Math.min(...rects.map((r) => r.y)) - 80;
    const maxX = Math.max(...rects.map((r) => r.x + r.w)) + 80;
    const maxY = Math.max(...rects.map((r) => r.y + r.h)) + 80;
    return {
      minX,
      minY,
      width: Math.max(800, maxX - minX),
      height: Math.max(500, maxY - minY),
    };
  }, [showAllLayers, unifiedMapData.frames, displayedGraph.nodes, localZones, activeParentSubflowNode, getNodeSize]);

  // Check if selected Split A/B node's outgoing edges sum != 100
  const selectedSplitWarning = useMemo(() => {
    if (!selectedNode || selectedNode.type !== 'split_ab') return null;
    const outgoing = displayedGraph.edges.filter((e) => e.source === selectedNode.id);
    if (outgoing.length < 2) return null;
    const total = outgoing.reduce((acc, e) => acc + e.conversionRate, 0);
    if (Math.abs(total - 100) > 0.5) {
      return `Saídas do Teste A/B somam ${total}% (ideal: 100%).`;
    }
    return null;
  }, [selectedNode, displayedGraph.edges]);

  useEffect(() => {
    if (!showAllLayers) return;
    const t = setTimeout(() => {
      if (!canvasRef.current || unifiedMapData.frames.length === 0) return;
      const rect = canvasRef.current.getBoundingClientRect();
      const minX = Math.min(...unifiedMapData.frames.map((f) => f.x));
      const maxX = Math.max(...unifiedMapData.frames.map((f) => f.x + f.width));
      const minY = Math.min(...unifiedMapData.frames.map((f) => f.y));
      const maxY = Math.max(...unifiedMapData.frames.map((f) => f.y + f.height));
      const contentW = Math.max(400, maxX - minX + 140);
      const contentH = Math.max(300, maxY - minY + 140);
      const nextZoom = Math.min(0.92, Math.max(0.14, Math.min(rect.width / contentW, rect.height / contentH)));
      setZoom(Number(nextZoom.toFixed(2)));
      setPan({
        x: Math.round((rect.width - (maxX - minX) * nextZoom) / 2 - minX * nextZoom),
        y: Math.round((rect.height - (maxY - minY) * nextZoom) / 2 - minY * nextZoom + 24),
      });
    }, 30);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAllLayers]);

  return (
    <div className="flex flex-col h-full w-full overflow-hidden bg-[#EFF6FF]">
      {/* KPI & Canvas Control Bar (Light Sub-header matching screenshot) */}
      <div className="bg-white border-b border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-3 shrink-0 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        {/* KPI Strip */}
        <div className="flex items-center gap-4 text-xs overflow-x-auto">
          <div>
            <span className="text-slate-500 block text-[11px]">Tráfego / Base</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums text-sm">
              {formatNumberBR(kpis.totalTraffic)}
            </span>
          </div>
          <div className="h-6 w-px bg-slate-200" />
          <div>
            <span className="text-slate-500 block text-[11px]">Conversões</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums text-sm">
              {formatNumberBR(kpis.totalPurchases)}
            </span>
          </div>
          <div className="h-6 w-px bg-slate-200" />
          <div>
            <span className="text-slate-500 block text-[11px]">Taxa Global</span>
            <span className="font-mono font-semibold text-blue-600 tabular-nums text-sm">
              {kpis.globalConversionRate}%
            </span>
          </div>
          <div className="h-6 w-px bg-slate-200" />
          <div>
            <span className="text-slate-500 block text-[11px]">Investimento</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums text-sm">
              {formatCurrencyBRL(kpis.totalCost)}
            </span>
          </div>
          <div className="h-6 w-px bg-slate-200" />
          <div>
            <span className="text-slate-500 block text-[11px]">Receita</span>
            <span className="font-mono font-semibold text-emerald-600 tabular-nums text-sm">
              {formatCurrencyBRL(kpis.totalRevenue)}
            </span>
          </div>
          <div className="h-6 w-px bg-slate-200" />
          <div>
            <span className="text-slate-500 block text-[11px]">ROAS</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums text-sm">
              {kpis.roas}x
            </span>
          </div>
        </div>

        {/* Essential Controls + Clean "Mais" Dropdown */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {funnel.variations.length > 0 && (
            <div className="flex items-center gap-1">
              <GitBranch className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <select
                value={previewVariationId}
                onChange={(e) => {
                  setEditingVariationMode(false);
                  onChangePreviewVariationId(e.target.value);
                }}
                className="text-xs font-medium bg-white border border-slate-200 rounded-lg px-2 py-1.5 text-slate-800 focus:outline-none focus:border-slate-400 cursor-pointer max-w-[170px]"
              >
                <option value="control">Original (Controle)</option>
                {activeVariations.map((v) => (
                  <option key={v.id} value={v.id}>
                    Ativa: {v.name} (+{v.expectedLiftPct}%)
                  </option>
                ))}
                {funnel.variations
                  .filter((v) => !v.isActive)
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      Inativa: {v.name}
                    </option>
                  ))}
              </select>
            </div>
          )}

          <div className="flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => {
                setMode('live');
                setIsDirty(true);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'live'
                  ? 'bg-[#000000] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Dados Reais
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('simulate');
                setIsDirty(true);
              }}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                mode === 'simulate'
                  ? 'bg-[#000000] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Simulador %
            </button>
          </div>

          <div className="flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden">
            <button
              type="button"
              disabled={past.length === 0 || isReadOnlyVariation || showAllLayers}
              onClick={handleUndo}
              title="Desfazer (Ctrl+Z)"
              className="p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-slate-200" />
            <button
              type="button"
              disabled={future.length === 0 || isReadOnlyVariation || showAllLayers}
              onClick={handleRedo}
              title="Refazer (Ctrl+Y)"
              className="p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              reloadFunnelAssets();
              setAssetsDrawerOpen(true);
            }}
            title="Abrir todos os arquivos salvos neste funil"
            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 hover:text-slate-900 rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>Arquivos ({funnelAssets.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setLeakMapMode((v) => !v)}
            title="Mapa de Vazamento: grossura pelo volume + top 3 perdas em R$"
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              leakMapMode
                ? 'bg-rose-600 text-white border-rose-500 font-semibold'
                : 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300'
            }`}
          >
            <Droplets className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Vazamento</span>
          </button>

          <button
            type="button"
            disabled={showAllLayers}
            onClick={() => setWhatIfOpen((v) => !v)}
            title='Simulador "E se...?" em Reais (Dinheiro na Mesa)'
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors disabled:opacity-40 ${
              whatIfOpen
                ? 'bg-[#000000] text-white border-[#000000] font-semibold'
                : 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">E se...?</span>
          </button>

          <button
            type="button"
            disabled={Boolean(activeParentSubflowNode)}
            onClick={() => {
              setSelectedNodeIds([]);
              setSelectedEdgeId(null);
              setShowAllLayers((v) => !v);
            }}
            title={
              hasMultipleLayers
                ? `Ver macro e todos os ${unifiedMapData.layerCount - 1} subfunis juntos no mesmo mapa`
                : 'Ver visão geral completa do funil'
            }
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors disabled:opacity-40 ${
              showAllLayers
                ? 'bg-[#000000] text-white border-[#000000] font-semibold'
                : 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300'
            }`}
          >
            <Network className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {showAllLayers ? 'Sair de Ver Tudo' : `Ver Tudo${hasMultipleLayers ? ` (${unifiedMapData.layerCount})` : ''}`}
            </span>
          </button>

          <button
            type="button"
            disabled={isReadOnlyVariation || Boolean(activeParentSubflowNode) || showAllLayers}
            onClick={() => {
              setSelectedNodeIds([]);
              setSelectedEdgeId(null);
              setAiDrawerOpen(true);
              setAiAutoStartSignal((n) => n + 1);
            }}
            title="Auditar estrutura e otimizar com aprovação item por item"
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors disabled:opacity-40 ${
              aiDrawerOpen
                ? 'bg-[#000000] text-white border-[#000000] font-semibold'
                : 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Auditar IA</span>
          </button>

          <button
            type="button"
            onClick={() => setExecutionCenterOpen(true)}
            title="Sala de Guerra, Sandbox, aprovações, sangramento em R$ e ROI"
            className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
              executionCenterOpen
                ? 'bg-[#000000] text-white border-[#000000] font-semibold'
                : 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50 hover:border-slate-300'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Execução</span>
          </button>

          {/* Compact "Mais" Menu for Secondary Controls */}
          <div ref={moreMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((v) => !v)}
              aria-expanded={moreMenuOpen}
              title="Mais opções do mapa"
              className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors ${
                moreMenuOpen || xrayMode || canvasLayerFilter !== 'all' || period !== 'all'
                  ? 'bg-[#000000] text-white border-[#000000] font-semibold'
                  : 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
              <span>Mais</span>
            </button>

            {moreMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-72 bg-[#18181B] border border-[#CBD5E1]/25 rounded-xl shadow-2xl p-3 z-40 space-y-3 text-xs text-[#F1F5F9]">
                {/* Período */}
                <div className="space-y-1">
                  <div className="text-[10.5px] font-semibold text-[#94a3b8]">Período dos números</div>
                  <div className="grid grid-cols-4 gap-1 p-0.5 bg-[#09090B] rounded-lg border border-white/[0.06]">
                    {(
                      [
                        { id: 'today', label: 'Hoje' },
                        { id: '7d', label: '7d' },
                        { id: '30d', label: '30d' },
                        { id: 'all', label: 'Tudo' },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onChangePeriod(p.id)}
                        className={`py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                          period === p.id
                            ? 'bg-[#e2e8f0] text-[#111318] shadow-xs'
                            : 'text-[#64748B] hover:text-[#F1F5F9]'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Camadas de Leitura */}
                <div className="space-y-1">
                  <div className="text-[10.5px] font-semibold text-[#94a3b8]">Mostrar no mapa</div>
                  <div className="grid grid-cols-4 gap-1 p-0.5 bg-[#09090B] rounded-lg border border-white/[0.06]">
                    {(
                      [
                        { id: 'all', label: 'Tudo' },
                        { id: 'main', label: 'Princ.' },
                        { id: 'recovery', label: 'Recup.' },
                        { id: 'losses', label: 'Perdas' },
                      ] as const
                    ).map((layer) => (
                      <button
                        key={layer.id}
                        type="button"
                        onClick={() => setCanvasLayerFilter(layer.id)}
                        className={`py-1 text-[11px] font-medium rounded-md cursor-pointer ${
                          canvasLayerFilter === layer.id
                            ? 'bg-[#e2e8f0] text-[#111318] shadow-xs'
                            : 'text-[#64748B] hover:text-[#F1F5F9]'
                        }`}
                      >
                        {layer.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Versões Salvas */}
                {onActivateVersion && (() => {
                  const versions = funnel.versions ?? [];
                  const activeIdx = versions.findIndex((v) => v.id === funnel.activeVersionId);
                  const resolvedIdx = activeIdx >= 0 ? activeIdx : versions.length - 1;
                  const prevVer = resolvedIdx > 0 ? versions[resolvedIdx - 1] : null;
                  const nextVer =
                    resolvedIdx >= 0 && resolvedIdx < versions.length - 1 ? versions[resolvedIdx + 1] : null;
                  const handleSwitchVer = async (verId: string) => {
                    setSwitchingVersion(true);
                    try {
                      await onActivateVersion(verId);
                    } finally {
                      setSwitchingVersion(false);
                    }
                  };

                  return (
                    <div className="space-y-1">
                      <div className="text-[10.5px] font-semibold text-[#94a3b8]">Versões salvas</div>
                      <div className="flex items-center border border-[#CBD5E1]/20 rounded-lg bg-[#09090B] overflow-hidden">
                        <button
                          type="button"
                          disabled={!prevVer || switchingVersion || isReadOnlyVariation}
                          onClick={() => prevVer && handleSwitchVer(prevVer.id)}
                          title={prevVer ? `Voltar para ${prevVer.label}` : 'Sem versão anterior'}
                          className="p-1.5 text-[#CBD5E1] hover:bg-white/[0.08] disabled:opacity-35 cursor-pointer"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </button>
                        <div className="flex-1 min-w-0 flex items-center px-1.5 gap-1 border-x border-[#CBD5E1]/15 bg-[#18181B]">
                          <History className="w-3 h-3 text-[#94a3b8] shrink-0" />
                          {versions.length > 0 ? (
                            <select
                              value={versions[resolvedIdx]?.id ?? ''}
                              disabled={switchingVersion || isReadOnlyVariation}
                              onChange={(e) => handleSwitchVer(e.target.value)}
                              className="w-full text-[11px] font-medium text-[#F1F5F9] bg-[#18181B] py-1 focus:outline-none cursor-pointer truncate"
                            >
                              {versions.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="py-1 text-[11px] text-[#64748B] truncate">v1 Base</span>
                          )}
                        </div>
                        <button
                          type="button"
                          disabled={!nextVer || switchingVersion || isReadOnlyVariation}
                          onClick={() => nextVer && handleSwitchVer(nextVer.id)}
                          title={nextVer ? `Avançar para ${nextVer.label}` : 'Já está na versão mais recente'}
                          className="p-1.5 text-[#CBD5E1] hover:bg-white/[0.08] disabled:opacity-35 cursor-pointer"
                        >
                          <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                        {onSaveVersionSnapshot && (
                          <button
                            type="button"
                            disabled={switchingVersion || isReadOnlyVariation}
                            onClick={() => {
                              setMoreMenuOpen(false);
                              void onSaveVersionSnapshot();
                            }}
                            title="Salvar nova versão no histórico"
                            className="p-1.5 border-l border-[#CBD5E1]/15 text-[#F1F5F9] hover:bg-white/[0.1] disabled:opacity-35 cursor-pointer"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })()}

                <div className="border-t border-[#CBD5E1]/15 pt-2 grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={isReadOnlyVariation || Boolean(activeParentSubflowNode)}
                    onClick={() => {
                      handleAddZone();
                      setMoreMenuOpen(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1]/20 bg-[#18181B] hover:bg-[#27272A] text-[#F1F5F9] font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#CBD5E1] shrink-0" />
                    <span className="truncate">+ Fase</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setXrayMode((v) => !v)}
                    className={`px-2.5 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 cursor-pointer ${
                      xrayMode
                        ? 'bg-rose-600 text-white border-rose-500'
                        : 'border-[#CBD5E1]/20 bg-[#18181B] hover:bg-[#27272A] text-[#F1F5F9]'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Raio-X</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setEdgeDisplayMode((m) =>
                        m === 'label_and_rate' ? 'rate_only' : m === 'rate_only' ? 'compact' : 'label_and_rate',
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1]/20 bg-[#18181B] hover:bg-[#27272A] text-[#F1F5F9] font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Tag className="w-3.5 h-3.5 text-[#94a3b8] shrink-0" />
                    <span className="truncate">
                      {edgeDisplayMode === 'label_and_rate'
                        ? 'Texto + %'
                        : edgeDisplayMode === 'rate_only'
                          ? '% + Vol'
                          : 'Só %'}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => {
                      void handleSync();
                      setMoreMenuOpen(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-emerald-400/25 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${syncing ? 'animate-spin' : ''}`} />
                    <span className="truncate">Censo Real</span>
                  </button>

                  {onOpenLibraryModal && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenLibraryModal();
                        setMoreMenuOpen(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1]/20 bg-[#18181B] hover:bg-[#27272A] text-[#F1F5F9] font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5 shrink-0 text-[#CBD5E1]" />
                      <span className="truncate">Biblioteca ({funnel.documents?.length ?? 0})</span>
                    </button>
                  )}

                  {onOpenPresentation && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenPresentation();
                        setMoreMenuOpen(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1]/20 bg-[#18181B] hover:bg-[#27272A] text-[#F1F5F9] font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <MonitorPlay className="w-3.5 h-3.5 shrink-0 text-[#CBD5E1]" />
                      <span className="truncate">Apresentar</span>
                    </button>
                  )}

                  {onOpenShareModal && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenShareModal();
                        setMoreMenuOpen(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1]/20 bg-[#18181B] hover:bg-[#27272A] text-[#F1F5F9] font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 shrink-0 text-[#CBD5E1]" />
                      <span className="truncate">Link isolado</span>
                    </button>
                  )}

                  {snapshotDiff.hasPublished && !displayedGraph.isVariationPreview && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSnapshotDiff((v) => !v);
                        setMoreMenuOpen(false);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg border font-medium flex items-center gap-1.5 cursor-pointer ${
                        showSnapshotDiff
                          ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                          : 'border-[#CBD5E1]/20 bg-[#18181B] hover:bg-[#27272A] text-[#F1F5F9]'
                      }`}
                    >
                      <GitMerge className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        Diff publicado{snapshotDiff.totalChanges > 0 ? ` (${snapshotDiff.totalChanges})` : ''}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      handleExportSvg();
                      setMoreMenuOpen(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1]/20 bg-[#18181B] hover:bg-[#27272A] text-[#F1F5F9] font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0 text-[#CBD5E1]" />
                    <span className="truncate">Exportar SVG</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onOpenJsonModal();
                      setMoreMenuOpen(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1]/20 bg-[#18181B] hover:bg-[#27272A] text-[#F1F5F9] font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5 shrink-0 text-[#CBD5E1]" />
                    <span className="truncate">JSON</span>
                  </button>
                </div>

                {onPublishFunnel && !isReadOnlyVariation && !hasDraftDelta && (
                  <button
                    type="button"
                    onClick={() => {
                      setPublishModalOpen(true);
                      setMoreMenuOpen(false);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#CBD5E1]/20 bg-[#18181B] hover:bg-[#27272A] text-[#CBD5E1] font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Rocket className="w-3.5 h-3.5 shrink-0" />
                    <span>Ver publicação ao vivo</span>
                  </button>
                )}
              </div>
            )}
          </div>

          <CanvasPresenceChip editors={activeEditors} />

          {onPublishFunnel && !isReadOnlyVariation && hasDraftDelta && (
            <button
              type="button"
              onClick={() => setPublishModalOpen(true)}
              title="Revisar alterações e publicar versão ao vivo"
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 text-emerald-300 bg-emerald-500/15 border-emerald-400/25 hover:bg-emerald-500/25 transition-colors"
            >
              <Rocket className="w-3.5 h-3.5 text-emerald-300" />
              <span>Publicar</span>
            </button>
          )}

          <button
            type="button"
            disabled={saving || isReadOnlyVariation}
            onClick={() => persistChanges(localNodes, localEdges, mode, false)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              isDirty
                ? 'bg-[#000000] text-white hover:bg-neutral-800 shadow-xs'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900'
            } disabled:opacity-50`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Salvando...' : isDirty ? 'Salvar' : 'Salvo'}</span>
          </button>
        </div>
      </div>

      {/* Main Split: Palette Drawer + Dot-Grid Canvas + Inspector */}
      <div className="flex-1 flex min-h-0 relative">
        {!showAllLayers && paletteOpen ? (
          <aside className="w-64 shrink-0 bg-[#000000] border-r border-white/10 flex flex-col min-h-0 z-20">
            <div className="px-3 py-2.5 border-b border-white/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-0.5 p-0.5 bg-[#18181B] rounded-lg border border-[#D4D4D8]/12 flex-1">
                <button
                  type="button"
                  onClick={() => setPaletteTab('nodes')}
                  className={`flex-1 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                    paletteTab === 'nodes'
                      ? 'bg-[#F4F4F5] text-[#09090B] font-semibold'
                      : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                  }`}
                >
                  Componentes
                </button>
                <button
                  type="button"
                  onClick={() => setPaletteTab('blocks')}
                  className={`flex-1 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                    paletteTab === 'blocks'
                      ? 'bg-[#F4F4F5] text-[#09090B] font-semibold'
                      : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                  }`}
                >
                  Blocos ({FUNNEL_BLOCKS.length + customBlocks.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setPaletteOpen(false)}
                title="Recolher paleta"
                className="p-1 text-[#A1A1AA] hover:text-[#F4F4F5] rounded-md cursor-pointer transition-colors shrink-0"
              >
                <PanelLeftClose className="w-3.5 h-3.5" />
              </button>
            </div>

            {paletteTab === 'blocks' ? (
              <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-2">
                <div className="relative">
                  <Search className="w-3 h-3 text-[#71717A] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={blockSearch}
                    onChange={(e) => setBlockSearch(e.target.value)}
                    placeholder="Buscar fluxo (pix, no-show, vácuo...)"
                    className="w-full pl-7 pr-2.5 py-1.5 text-[11px] bg-[#18181B] border border-[#D4D4D8]/14 rounded-lg text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#D4D4D8]/40"
                  />
                </div>
                <p className="text-[10px] text-[#A1A1AA] px-1 leading-snug">
                  Clique para inserir uma sequência completa já conectada no mapa.
                </p>
                {(() => {
                  const bq = blockSearch.trim().toLowerCase();
                  const matchBlk = (b: FunnelBlockTemplate) =>
                    !bq ||
                    b.title.toLowerCase().includes(bq) ||
                    b.subtitle.toLowerCase().includes(bq) ||
                    b.tag.toLowerCase().includes(bq) ||
                    b.nodes.some((n) => n.label.toLowerCase().includes(bq));
                  const filteredCustom = customBlocks.filter(matchBlk);
                  const filteredStd = FUNNEL_BLOCKS.filter(matchBlk);

                  const insertBlockOnCanvas = (blk: FunnelBlockTemplate) => {
                    const rect = canvasRef.current?.getBoundingClientRect();
                    const originX = rect
                      ? (rect.width * 0.28 - pan.x) / zoom
                      : (180 - pan.x) / zoom;
                    const originY = rect
                      ? (rect.height * 0.35 - pan.y) / zoom
                      : (160 - pan.y) / zoom;
                    const built = instantiateFunnelBlock(blk.id, originX, originY, customBlocks);
                    if (!built) return;
                    pushHistorySnapshot(workingNodes, workingEdges);
                    setWorkingNodes((prev) => [...prev, ...built.nodes]);
                    setWorkingEdges((prev) => [...prev, ...built.edges]);
                    setSelectedNodeIds(built.nodes.map((n) => n.id));
                    setSelectedEdgeId(null);
                    setIsDirty(true);
                  };

                  const renderItem = (blk: FunnelBlockTemplate) => {
                    const meta = getNodeVisualMeta(blk.badgeType, 'action');
                    const stats = getBlockStats(blk);
                    return (
                      <div
                        key={blk.id}
                        className="group relative rounded-xl bg-[#18181B]/70 hover:bg-[#18181B] border border-[#D4D4D8]/12 hover:border-[#D4D4D8]/30 transition-all"
                      >
                        <button
                          type="button"
                          disabled={isReadOnlyVariation}
                          onClick={() => insertBlockOnCanvas(blk)}
                          className="w-full px-2.5 py-2.5 text-left flex items-start gap-2.5 cursor-pointer disabled:opacity-45"
                        >
                          <div
                            className={`w-7 h-7 rounded-lg ${meta.badgeBg} ${meta.badgeText} flex items-center justify-center shrink-0 mt-0.5`}
                          >
                            {meta.icon}
                          </div>
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11.5px] font-semibold text-[#F4F4F5] truncate">
                                {blk.title}
                              </span>
                            </div>
                            <div className="text-[10px] text-[#A1A1AA] leading-snug">
                              {blk.subtitle}
                            </div>
                            <div className="pt-0.5 flex items-center gap-1.5 text-[9.5px] font-mono text-[#71717A]">
                              <span>{blk.tag}</span>
                              <span>·</span>
                              <span>{stats.cards} cards</span>
                              {stats.hasSla && (
                                <>
                                  <span>·</span>
                                  <span className="text-emerald-400">SLA</span>
                                </>
                              )}
                            </div>
                          </div>
                        </button>
                        {blk.isCustom && (
                          <button
                            type="button"
                            title="Excluir modelo salvo"
                            onClick={() => handleDeleteCustomBlock(blk.id)}
                            className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 p-1 text-[#71717A] hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  };

                  return (
                    <>
                      {filteredCustom.length > 0 && (
                        <div className="space-y-1.5 pb-2 border-b border-[#D4D4D8]/12">
                          <div className="px-1 text-[9.5px] font-bold uppercase tracking-wider text-amber-400">
                            Meus fluxos salvos ({filteredCustom.length})
                          </div>
                          {filteredCustom.map(renderItem)}
                        </div>
                      )}
                      <div className="space-y-1.5">
                        {filteredCustom.length > 0 && (
                          <div className="px-1 text-[9.5px] font-bold uppercase tracking-wider text-[#71717A]">
                            Biblioteca ({filteredStd.length})
                          </div>
                        )}
                        {filteredStd.length === 0 ? (
                          <p className="text-[11px] text-[#71717A] text-center py-6">
                            Nenhum fluxo encontrado.
                          </p>
                        ) : (
                          filteredStd.map(renderItem)
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            ) : (
              <>
                <div className="p-2.5 border-b border-[#D4D4D8]/12 space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={paletteSearch}
                      onChange={(e) => setPaletteSearch(e.target.value)}
                      placeholder="Buscar estado ou card..."
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-[#18181B] border border-[#D4D4D8]/14 rounded-lg text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#D4D4D8]/40 transition-colors"
                    />
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {(['all', 'traffic', 'page', 'action', 'sales'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setActiveCatFilter(cat)}
                        className={`px-2 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                          activeCatFilter === cat
                            ? 'bg-[#F4F4F5] text-[#09090B] font-semibold'
                            : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#18181B]'
                        }`}
                      >
                        {cat === 'all'
                          ? 'Todos'
                          : cat === 'traffic'
                            ? 'Tráfego'
                            : cat === 'page'
                              ? 'Páginas'
                              : cat === 'action'
                                ? 'Ações'
                                : 'Vendas'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sleek Flat Borderless Sidebar Rows on continuous #09090B */}
                <div className="flex-1 overflow-y-auto px-2 py-1.5 space-y-0.5">
                  {PALETTE_SOURCE_GROUPS.map((group) => {
                    const catalogByType = new Map(filteredCatalog.map((c) => [c.type, c]));
                    const groupItems = group.types
                      .map((t) => catalogByType.get(t))
                      .filter((item): item is NodeCatalogItem => Boolean(item));
                    if (groupItems.length === 0) return null;

                    const isSearchingOrFiltering =
                      paletteSearch.trim().length > 0 || activeCatFilter !== 'all';
                    const isOpen = isSearchingOrFiltering
                      ? !collapsedFilterGroupIds.includes(group.id)
                      : openGroupIds.includes(group.id);
                    const headerMeta = getNodeVisualMeta(group.badgeType, group.badgeCategory);

                    return (
                      <div key={group.id} className="border-b border-white/[0.05] last:border-b-0 py-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (isSearchingOrFiltering) {
                              setCollapsedFilterGroupIds((prev) =>
                                prev.includes(group.id)
                                  ? prev.filter((id) => id !== group.id)
                                  : [...prev, group.id],
                              );
                            } else {
                              setOpenGroupIds((prev) =>
                                prev.includes(group.id)
                                  ? prev.filter((id) => id !== group.id)
                                  : [...prev, group.id],
                              );
                            }
                          }}
                          className="w-full px-2 py-2 flex items-center gap-2 text-left cursor-pointer hover:bg-[#18181B] rounded-lg transition-colors"
                        >
                          <div
                            className={`w-6 h-6 rounded-md ${headerMeta.badgeBg} ${headerMeta.badgeText} flex items-center justify-center shrink-0`}
                          >
                            {headerMeta.icon}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[11.5px] font-semibold text-[#F4F4F5] truncate">
                                {group.title}
                              </span>
                              <span className="text-[10px] font-mono text-[#71717A] shrink-0">
                                {groupItems.length}
                              </span>
                            </div>
                          </div>
                          {isOpen ? (
                            <ChevronDown className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
                          )}
                        </button>

                        {isOpen && (
                          <div className="pl-2 pr-1 pb-1.5 pt-0.5 space-y-0.5">
                            {group.sections && group.sections.length > 0 ? (
                              group.sections.map((section) => {
                                const secItems = section.types
                                  .map((t) => catalogByType.get(t))
                                  .filter((item): item is NodeCatalogItem => Boolean(item));
                                if (secItems.length === 0) return null;
                                return (
                                  <div key={`${group.id}-${section.label}`} className="space-y-0.5 pt-1 first:pt-0">
                                    <div className="px-2 py-0.5 text-[10px] font-medium text-[#71717A]">
                                      {section.label}
                                    </div>
                                    {secItems.map((item) => {
                                      const meta = getNodeVisualMeta(item.type, item.category);
                                      return (
                                        <div
                                          key={`${group.id}-${item.type}`}
                                          draggable
                                          onDragStart={(e) => {
                                            e.dataTransfer.setData('application/vektor-node-type', item.type);
                                            e.dataTransfer.effectAllowed = 'copy';
                                          }}
                                          onClick={() =>
                                            addNodeAt(
                                              item,
                                              (160 - pan.x) / zoom + Math.random() * 60,
                                              (140 - pan.y) / zoom + Math.random() * 60,
                                            )
                                          }
                                          className="group flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#18181B] transition-colors cursor-grab active:cursor-grabbing select-none"
                                        >
                                          <div
                                            className={`w-5 h-5 rounded-md ${meta.badgeBg} ${meta.badgeText} flex items-center justify-center shrink-0`}
                                          >
                                            {meta.icon}
                                          </div>
                                          <div className="min-w-0 flex-1">
                                            <div className="text-[11.5px] font-medium text-[#F4F4F5] truncate">
                                              {item.label}
                                            </div>
                                            <div className="text-[10px] text-[#A1A1AA] truncate">
                                              {item.shortDesc}
                                            </div>
                                          </div>
                                          <Plus className="w-3.5 h-3.5 text-[#71717A] opacity-0 group-hover:opacity-100 group-hover:text-[#F4F4F5] shrink-0 transition-opacity" />
                                        </div>
                                      );
                                    })}
                                  </div>
                                );
                              })
                            ) : (
                              groupItems.map((item) => {
                                const meta = getNodeVisualMeta(item.type, item.category);
                                return (
                                  <div
                                    key={`${group.id}-${item.type}`}
                                    draggable
                                    onDragStart={(e) => {
                                      e.dataTransfer.setData('application/vektor-node-type', item.type);
                                      e.dataTransfer.effectAllowed = 'copy';
                                    }}
                                    onClick={() =>
                                      addNodeAt(
                                        item,
                                        (160 - pan.x) / zoom + Math.random() * 60,
                                        (140 - pan.y) / zoom + Math.random() * 60,
                                      )
                                    }
                                    className="group flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-[#18181B] transition-colors cursor-grab active:cursor-grabbing select-none"
                                  >
                                    <div
                                      className={`w-5 h-5 rounded-md ${meta.badgeBg} ${meta.badgeText} flex items-center justify-center shrink-0`}
                                    >
                                      {meta.icon}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                      <div className="text-[11.5px] font-medium text-[#F4F4F5] truncate">
                                        {item.label}
                                      </div>
                                      <div className="text-[10px] text-[#A1A1AA] truncate">
                                        {item.shortDesc}
                                      </div>
                                    </div>
                                    <Plus className="w-3.5 h-3.5 text-[#71717A] opacity-0 group-hover:opacity-100 group-hover:text-[#F4F4F5] shrink-0 transition-opacity" />
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </aside>
        ) : !showAllLayers ? (
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            title="Abrir paleta de nós"
            className="absolute left-3 top-3 z-20 px-2.5 py-2 bg-[#18181B]/95 backdrop-blur-md border border-[#CBD5E1]/25 rounded-lg shadow-lg text-xs font-medium text-white hover:bg-[#18181B] flex items-center gap-1.5 cursor-pointer"
          >
            <PanelLeftOpen className="w-4 h-4 text-slate-300" />
            <span>Nós</span>
          </button>
        ) : null}

        {/* Infinite Dot-Grid Canvas */}
        <div
          ref={canvasRef}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'copy';
          }}
          onDrop={handleDropOnCanvas}
          onWheel={(e) => {
            if (Math.abs(e.deltaY) === 0) return;
            const zoomingIn = e.deltaY < 0;
            const delta = zoomingIn ? 0.09 : -0.09;
            const minZoomAllowed = showAllLayers ? 0.14 : 0.2;
            const nextZoom = Number(Math.min(1.8, Math.max(minZoomAllowed, zoom + delta)).toFixed(2));
            setZoom(nextZoom);

            if (showAllLayers) return;

            // Reliable DOM hit-test under the cursor so zoom-to-enter works even on fast scrolls or nested icons
            const elUnderPointer = document.elementFromPoint(e.clientX, e.clientY);
            const cardEl = elUnderPointer?.closest?.('[data-node-card="true"]') as HTMLElement | null;
            const resolvedNodeId = cardEl?.getAttribute('data-node-id') || hoveredNodeId;

            // Spatial Zoom-to-Enter Portal when zooming in over a card that has a subfunnel
            if (zoomingIn && resolvedNodeId && nextZoom >= 1.18) {
              const targetNode = nodeMap.get(resolvedNodeId);
              const linkedChild = targetNode?.childFunnelId
                ? funnelByIdMap.get(targetNode.childFunnelId)
                : undefined;
              const hasLegacySubflow = Boolean(
                targetNode && !linkedChild && (targetNode.subflow?.nodes?.length ?? 0) > 0 && !activeParentSubflowNode,
              );
              if (targetNode && (linkedChild || hasLegacySubflow)) {
                const targetId = linkedChild ? linkedChild.id : `legacy:${targetNode.id}`;
                const acc = portalAccumRef.current;
                if (acc.direction !== 'enter' || acc.targetId !== targetId) {
                  acc.direction = 'enter';
                  acc.targetId = targetId;
                  acc.ticks = 0;
                }
                acc.ticks += 1;
                if (acc.timer) clearTimeout(acc.timer);
                acc.timer = setTimeout(clearPortalHint, 1200);
                const progress = Math.min(1, acc.ticks / 3);
                setPortalHint({
                  nodeId: targetNode.id,
                  direction: 'enter',
                  progress,
                  label: linkedChild
                    ? `Entrando em "${linkedChild.name}"…`
                    : `Entrando no subfluxo "${targetNode.label}"…`,
                });
                if (progress >= 1 && portalTransition === 'none') {
                  clearPortalHint();
                  setPortalTransition('entering');
                  setTimeout(() => {
                    openSubfunnelForNode(targetNode);
                    setTimeout(() => setPortalTransition('none'), 120);
                  }, 210);
                }
                return;
              }
            }

            // Spatial Zoom-Out-to-Exit Portal when inside a subfunnel
            if (!zoomingIn && nextZoom <= 0.30) {
              const canExitLegacy = Boolean(activeParentSubflowNode);
              const canExitFractal = Boolean(funnel.parentFunnelId && onOpenSubfunnelFullscreen);
              if (canExitLegacy || canExitFractal) {
                const targetId = canExitLegacy ? 'exit:legacy' : `exit:${funnel.parentFunnelId}`;
                const acc = portalAccumRef.current;
                if (acc.direction !== 'exit' || acc.targetId !== targetId) {
                  acc.direction = 'exit';
                  acc.targetId = targetId;
                  acc.ticks = 0;
                }
                acc.ticks += 1;
                if (acc.timer) clearTimeout(acc.timer);
                acc.timer = setTimeout(clearPortalHint, 1200);
                const progress = Math.min(1, acc.ticks / 3);
                setPortalHint({
                  direction: 'exit',
                  progress,
                  label: 'Continue afastando para voltar ao funil pai…',
                });
                if (progress >= 1 && portalTransition === 'none') {
                  clearPortalHint();
                  setPortalTransition('exiting');
                  setTimeout(() => {
                    if (canExitLegacy) {
                      setActiveSubflowNodeId(null);
                      setSelectedNodeIds([]);
                      setSelectedEdgeId(null);
                      setPan({ x: 32, y: 28 });
                      setZoom(0.86);
                    } else if (funnel.parentFunnelId && onOpenSubfunnelFullscreen) {
                      onOpenSubfunnelFullscreen(funnel.parentFunnelId);
                    }
                    setTimeout(() => setPortalTransition('none'), 120);
                  }, 210);
                }
                return;
              }
            }

            if (portalAccumRef.current.ticks > 0) {
              clearPortalHint();
            }
          }}
          onPointerDown={(e) => {
            const target = e.target as HTMLElement | null;
            const isBlockedTarget = Boolean(
              target?.closest(
                '[data-node-card="true"], [data-zone-handle="true"], [data-edge-item="true"], [data-canvas-ui="true"], button, input, select, textarea, a',
              ),
            );
            // Middle-click ALWAYS pans; Left-click anywhere outside cards/handles/edges/UI ALWAYS pans (or marquee selects when tool === 'select')
            if (e.button === 1) {
              e.preventDefault();
              setIsPanning(true);
              panStartRef.current = {
                mouseX: e.clientX,
                mouseY: e.clientY,
                panX: pan.x,
                panY: pan.y,
              };
              return;
            }
            if (e.button === 0 && !isBlockedTarget) {
              setSelectedNodeIds([]);
              setSelectedEdgeId(null);
              setEditingEdgeId(null);
              setQuickAddFromNodeId(null);

              if (canvasTool === 'select' || e.shiftKey) {
                if (!canvasRef.current) return;
                const rect = canvasRef.current.getBoundingClientRect();
                const wx = (e.clientX - rect.left - pan.x) / zoom;
                const wy = (e.clientY - rect.top - pan.y) / zoom;
                setMarqueeRect({ startX: wx, startY: wy, currX: wx, currY: wy });
              } else {
                setIsPanning(true);
                panStartRef.current = {
                  mouseX: e.clientX,
                  mouseY: e.clientY,
                  panX: pan.x,
                  panY: pan.y,
                };
              }
            }
          }}
          className={`flex-1 funnel-dot-grid relative overflow-hidden select-none ${
            isPanning
              ? 'cursor-grabbing'
              : canvasTool === 'select'
                ? 'cursor-crosshair'
                : 'cursor-grab'
          }`}
        >
          {/* Spatial Zoom Portal Exit Progress Pill */}
          {portalHint?.direction === 'exit' && (
            <div
              data-canvas-ui="true"
              className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-xl bg-[#18181B]/95 backdrop-blur-md border border-white/25 shadow-2xl flex flex-col items-center gap-1.5 min-w-[260px]"
            >
              <span className="text-xs font-medium text-white">{portalHint.label}</span>
              <div className="w-full h-1.5 bg-white/[0.14] rounded-full overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-100 rounded-full"
                  style={{ width: `${Math.round(portalHint.progress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Unified "Ver Tudo" Banner */}
          {showAllLayers && (
            <div
              data-canvas-ui="true"
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute top-3 left-3 z-30 bg-[#18181B]/95 backdrop-blur-md border border-[#CBD5E1]/25 shadow-xl rounded-xl px-3.5 py-2 flex flex-wrap items-center gap-2.5 text-xs text-white"
            >
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Network className="w-3.5 h-3.5 text-white" />
                Visão Geral Completa
              </span>
              <span className="text-[#64748B] font-mono text-[11px]">
                {unifiedMapData.layerCount} {unifiedMapData.layerCount === 1 ? 'camada' : 'camadas'} · {unifiedMapData.totalNodes} cards
              </span>
              <button
                type="button"
                onClick={() => setShowAllLayers(false)}
                className="px-2.5 py-1 rounded-lg bg-white text-[#09090B] hover:bg-[#CBD5E1] font-semibold text-[11px] cursor-pointer transition-colors"
              >
                Voltar ao modo edição
              </button>
            </div>
          )}

          {/* AI Smart Executive Filters Floating Strip */}
          {!activeParentSubflowNode && !displayedGraph.isVariationPreview && (
            <div
              data-canvas-ui="true"
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute top-3 right-3 z-20 flex flex-col items-end gap-1.5 max-w-[min(560px,52vw)]"
            >
              <div className="bg-[#18181B]/95 backdrop-blur-md border border-[#CBD5E1]/25 shadow-xl rounded-xl p-1 flex flex-wrap items-center justify-end gap-1">
                <button
                  type="button"
                  disabled={loadingSmartFilters}
                  onClick={() => void handleGenerateSmartFilters()}
                  title="A IA lê o funil e subfunis de ponta a ponta e sugere filtros importantes para o dono visualizar"
                  className="px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap bg-white text-[#09090B] hover:bg-[#CBD5E1] disabled:opacity-60"
                >
                  {loadingSmartFilters ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : smartFilterPayload ? (
                    <RefreshCw className="w-3 h-3" />
                  ) : (
                    <Filter className="w-3 h-3" />
                  )}
                  <span>{loadingSmartFilters ? 'Lendo funil...' : 'Filtros IA'}</span>
                </button>

                {smartFilterPayload && smartFilterPayload.filters.length > 0 && (
                  <>
                    <div className="w-px h-4 bg-white/[0.14] mx-0.5" />
                    <button
                      type="button"
                      onClick={() => setActiveSmartFilterId(null)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                        activeSmartFilterId === null
                          ? 'bg-white/[0.16] text-white font-semibold'
                          : 'text-[#64748B] hover:text-white hover:bg-white/[0.08]'
                      }`}
                    >
                      Todos
                    </button>
                    {smartFilterPayload.filters.map((f) => {
                      const isActive = activeSmartFilterId === f.id;
                      const dotClass =
                        f.accent === 'rose'
                          ? 'bg-rose-400'
                          : f.accent === 'emerald'
                            ? 'bg-emerald-400'
                            : f.accent === 'amber'
                              ? 'bg-amber-400'
                              : f.accent === 'violet'
                                ? 'bg-violet-400'
                                : 'bg-sky-400';
                      const visibleMatchCount = showAllLayers
                        ? unifiedMapData.nodes.filter((un) => f.nodeIds.includes(un.originalId)).length
                        : displayedGraph.nodes.filter((n) => f.nodeIds.includes(n.id)).length;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setActiveSmartFilterId((prev) => (prev === f.id ? null : f.id))}
                          title={f.description}
                          className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                            isActive
                              ? 'bg-white text-[#09090B] font-semibold'
                              : 'text-[#CBD5E1] hover:text-white hover:bg-white/[0.08]'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
                          <span className="max-w-[140px] truncate">{f.label}</span>
                          <span
                            className={`text-[10px] font-mono ${
                              isActive ? 'text-[#09090B]/60' : 'text-[#64748b]'
                            }`}
                          >
                            {visibleMatchCount}
                          </span>
                        </button>
                      );
                    })}
                  </>
                )}
              </div>

              {activeSmartFilter && (
                <div className="bg-[#18181B]/95 backdrop-blur-md border border-[#CBD5E1]/20 rounded-lg px-2.5 py-1.5 text-[11px] text-[#F1F5F9] shadow-lg flex items-center gap-2 max-w-full">
                  <Sparkles className="w-3 h-3 text-white shrink-0" />
                  <span className="leading-snug">{activeSmartFilter.description}</span>
                  <button
                    type="button"
                    onClick={() => setActiveSmartFilterId(null)}
                    className="text-[#94a3b8] hover:text-white cursor-pointer shrink-0"
                    title="Limpar filtro"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}

              {smartFiltersError && (
                <div className="bg-rose-950/95 border border-rose-500/40 rounded-lg px-2.5 py-1 text-[11px] text-rose-200 shadow-lg">
                  {smartFiltersError}
                </div>
              )}
            </div>
          )}

          {/* Universal Fractal Hierarchy Breadcrumb + Layer Config Button */}
          {!activeParentSubflowNode && !showAllLayers && (
            <div
              data-canvas-ui="true"
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute top-3 left-3 z-20 flex flex-col items-start gap-2 max-w-[min(560px,50vw)]"
            >
              <div className="bg-[#18181B]/95 backdrop-blur-md border border-[#CBD5E1]/25 shadow-xl rounded-xl px-2.5 py-1.5 flex items-center gap-1.5 text-xs overflow-x-auto max-w-full text-[#CBD5E1]">
                <Layers className="w-3.5 h-3.5 text-white shrink-0" />
                {fractalAncestors.map((step, i) => (
                  <span key={`${step.kind}-${step.id}-${i}`} className="inline-flex items-center gap-1 whitespace-nowrap">
                    {i > 0 && <ChevronRight className="w-3 h-3 text-[#64748b]" />}
                    {step.kind === 'funnel' && step.id !== funnel.id && onOpenSubfunnelFullscreen ? (
                      <button
                        type="button"
                        onClick={() => onOpenSubfunnelFullscreen(step.id)}
                        className="text-[#F1F5F9] hover:text-white hover:underline font-medium cursor-pointer"
                      >
                        {step.name}
                      </button>
                    ) : (
                      <span className={i === fractalAncestors.length - 1 ? 'text-white font-semibold' : 'text-[#94a3b8]'}>
                        {step.name}
                      </span>
                    )}
                  </span>
                ))}
                {funnel.parentFunnelId && onOpenSubfunnelFullscreen && (
                  <button
                    type="button"
                    onClick={() => onOpenSubfunnelFullscreen(funnel.parentFunnelId!)}
                    className="ml-1.5 px-2 py-0.5 text-[10.5px] font-medium bg-white/[0.12] text-white hover:bg-white/[0.2] rounded cursor-pointer shrink-0"
                  >
                    Subir 1 camada
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setLayerPanelOpen((v) => !v)}
                  className={`ml-1 px-2 py-0.5 text-[10.5px] font-semibold rounded border cursor-pointer shrink-0 whitespace-nowrap transition-colors ${
                    layerPanelOpen
                      ? 'bg-white text-[#09090B] border-white'
                      : 'bg-[#18181B] text-[#CBD5E1] border-[#CBD5E1]/20 hover:border-white/[0.25] hover:text-white'
                  }`}
                >
                  Portas ({(funnel.interfacePorts ?? []).length}) &amp; Herança
                </button>
              </div>

              {unattachedChildFunnels.length > 0 && (onOpenSubfunnelFullscreen || onOpenSubfunnelPopup) && (
                <div className="bg-[#18181B]/95 backdrop-blur-md border border-[#CBD5E1]/25 shadow-xl rounded-xl px-2.5 py-1.5 flex flex-wrap items-center gap-1.5 text-[11px] max-w-full">
                  <span className="inline-flex items-center gap-1 font-semibold text-[#F1F5F9] mr-0.5 whitespace-nowrap">
                    <GitMerge className="w-3.5 h-3.5 text-[#CBD5E1] shrink-0" />
                    Subfunis ({unattachedChildFunnels.length}):
                  </span>
                  {unattachedChildFunnels.map((child) => (
                    <span
                      key={child.id}
                      className="inline-flex items-center rounded-md border border-[#CBD5E1]/25 bg-[#18181B] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenSubfunnelFullscreen) {
                            onOpenSubfunnelFullscreen(child.id);
                          } else if (onOpenSubfunnelPopup) {
                            onOpenSubfunnelPopup(child.id, {
                              parentFunnelId: funnel.id,
                              ownerEntityType: 'funnel',
                              ownerEntityId: child.id,
                              ownerEntityLabel: child.name,
                            });
                          }
                        }}
                        title={`Entrar em "${child.name}"`}
                        className="px-2 py-0.5 font-semibold text-[#F1F5F9] hover:bg-white/[0.1] cursor-pointer flex items-center gap-1 whitespace-nowrap"
                      >
                        <span className="max-w-[180px] truncate">{child.name}</span>
                        <span className="text-[10px] font-mono text-[#64748B]">({child.nodes.length})</span>
                      </button>
                      {onOpenSubfunnelPopup && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenSubfunnelPopup(child.id, {
                              parentFunnelId: funnel.id,
                              ownerEntityType: 'funnel',
                              ownerEntityId: child.id,
                              ownerEntityLabel: child.name,
                            })
                          }
                          title={`Espiar "${child.name}" em popup`}
                          className="px-1.5 py-0.5 border-l border-[#CBD5E1]/20 text-[#CBD5E1] hover:bg-white/[0.1] cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              )}

              {layerPanelOpen && (
                <div className="w-[360px] max-w-[90vw] max-h-[60vh] overflow-y-auto bg-white border border-slate-200 shadow-2xl rounded-xl p-3.5 space-y-3 text-xs text-slate-800">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-indigo-600" />
                      Portas da Camada &amp; Contexto Herdado
                    </span>
                    <button
                      type="button"
                      onClick={() => setLayerPanelOpen(false)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Visual Interface Ports Editor */}
                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold text-slate-800">
                      Contrato Entrada / Saída
                    </div>
                    {(funnel.interfacePorts ?? []).length === 0 ? (
                      <div className="text-[10.5px] text-slate-400 bg-slate-50 rounded-lg px-2.5 py-2 border border-dashed border-slate-200">
                        Nenhuma porta configurada. Adicione portas de entrada e saída abaixo para mapear esta camada ao funil mãe.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {(funnel.interfacePorts ?? []).map((port) => (
                          <div
                            key={port.id}
                            className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-[11px]"
                          >
                            <span
                              className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] font-bold shrink-0 ${
                                port.direction === 'in'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-blue-100 text-blue-800'
                              }`}
                            >
                              {port.direction === 'in' ? 'IN' : 'OUT'}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="font-medium text-slate-900 truncate">{port.label}</div>
                              {port.targetEdgeLabel && (
                                <div className="text-[10px] text-indigo-600 truncate">
                                  Saída pai: {port.targetEdgeLabel}
                                </div>
                              )}
                            </div>
                            {!isReadOnlyVariation && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const nextPorts = (funnel.interfacePorts ?? []).filter((p) => p.id !== port.id);
                                  await onSaveFunnel({ ...funnel, interfacePorts: nextPorts }, true);
                                }}
                                className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                                title="Remover porta"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {!isReadOnlyVariation && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex gap-1.5">
                          <select
                            value={newPortDir}
                            onChange={(e) => setNewPortDir(e.target.value as 'in' | 'out')}
                            className="px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-lg"
                          >
                            <option value="in">Entrada</option>
                            <option value="out">Saída</option>
                          </select>
                          <input
                            type="text"
                            value={newPortLabel}
                            onChange={(e) => setNewPortLabel(e.target.value)}
                            placeholder="Ex: Assistiu 70%, Abandonou..."
                            className="flex-1 min-w-0 px-2 py-1 text-[11px] bg-white border border-slate-200 rounded-lg"
                          />
                        </div>
                        {newPortDir === 'out' && parentOutgoingEdgeLabels.length > 0 && (
                          <select
                            value={newPortTargetEdge}
                            onChange={(e) => setNewPortTargetEdge(e.target.value)}
                            className="w-full px-2 py-1 text-[10.5px] bg-white border border-slate-200 rounded-lg text-slate-600"
                          >
                            <option value="">Mapear p/ seta do funil mãe (opcional)...</option>
                            {parentOutgoingEdgeLabels.map((lbl) => (
                              <option key={lbl} value={lbl}>
                                {lbl}
                              </option>
                            ))}
                          </select>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            if (!newPortLabel.trim()) return;
                            const nextPorts = [
                              ...(funnel.interfacePorts ?? []),
                              {
                                id: `port-${Date.now()}`,
                                direction: newPortDir,
                                label: newPortLabel.trim(),
                                targetEdgeLabel: newPortDir === 'out' && newPortTargetEdge ? newPortTargetEdge : undefined,
                              },
                            ];
                            await onSaveFunnel({ ...funnel, interfacePorts: nextPorts }, true);
                            setNewPortLabel('');
                            setNewPortTargetEdge('');
                          }}
                          className="w-full py-1 px-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          + Adicionar Porta
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Inherited Context Section */}
                  <div className="pt-2 border-t border-slate-100 space-y-1.5">
                    <div className="text-[11px] font-semibold text-slate-800 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      Contexto Herdado
                    </div>
                    <div className="grid grid-cols-1 gap-1 text-[10.5px] text-slate-600">
                      <div>
                        <span className="text-slate-400">Empresa:</span>{' '}
                        <span className="font-medium text-slate-800">{inheritedContext.company?.name ?? 'Não vinculada'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Marca:</span>{' '}
                        <span className="font-medium text-slate-800">{inheritedContext.brand?.name ?? 'Não vinculada'}</span>
                      </div>
                      {inheritedContext.product && (
                        <div>
                          <span className="text-slate-400">Produto:</span>{' '}
                          <span className="font-medium text-slate-800">{inheritedContext.product.name}</span>
                        </div>
                      )}
                      {inheritedContext.ownerRoster.length > 0 && (
                        <div>
                          <span className="text-slate-400">Equipe:</span>{' '}
                          <span className="font-medium text-slate-800">{inheritedContext.ownerRoster.join(', ')}</span>
                        </div>
                      )}
                    </div>
                    {inheritedContext.lgpdRules.length > 0 && (
                      <div className="bg-emerald-50 border border-emerald-200/70 rounded-lg p-2 space-y-0.5 text-[10.5px] text-emerald-900">
                        <div className="font-semibold">Regras / LGPD &amp; QA ativas:</div>
                        {inheritedContext.lgpdRules.map((rule, idx) => (
                          <div key={idx}>• {rule}</div>
                        ))}
                      </div>
                    )}
                    {inheritedContext.playbooks.length > 0 && (
                      <div className="space-y-1">
                        <div className="text-[10.5px] font-semibold text-slate-700">Playbooks da marca:</div>
                        {inheritedContext.playbooks.map((pb) => (
                          <div key={pb.id} className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-[10px] text-slate-600">
                            <span className="font-semibold text-slate-800">{pb.title}:</span> {pb.content}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Fase 2: Subflow Breadcrumb Bar */}
          {activeParentSubflowNode && (
            <div
              data-canvas-ui="true"
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute top-3 left-3 z-20 bg-[#18181B]/95 backdrop-blur-md border border-[#CBD5E1]/25 shadow-xl rounded-xl px-3 py-1.5 flex items-center gap-2 text-xs"
            >
              <button
                type="button"
                onClick={() => {
                  setActiveSubflowNodeId(null);
                  setSelectedNodeIds([]);
                  setSelectedEdgeId(null);
                  setPan({ x: 32, y: 28 });
                  setZoom(0.86);
                }}
                className="inline-flex items-center gap-1 font-medium text-[#F1F5F9] hover:text-white cursor-pointer whitespace-nowrap"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Funil Principal
              </button>
              <span className="text-[#64748b]">/</span>
              <span className="font-semibold text-[#F1F5F9] truncate max-w-[200px]">
                Sub-fluxo: {activeParentSubflowNode.label}
              </span>
              <span className="text-[11px] font-mono text-[#94a3b8] whitespace-nowrap">
                ({workingNodes.length} etapas)
              </span>
            </div>
          )}

          {/* Fase 1: Phase Quick-Jump Strip */}
          {!showAllLayers && !activeParentSubflowNode && localZones.length > 0 && !displayedGraph.isVariationPreview && (
            <div
              data-canvas-ui="true"
              onPointerDown={(e) => e.stopPropagation()}
              className={`absolute top-3 z-20 flex items-center gap-1 bg-[#18181B]/95 backdrop-blur-md border border-[#CBD5E1]/25 rounded-xl p-1 shadow-xl max-w-[calc(100%-6rem)] overflow-x-auto ${
                paletteOpen ? 'left-3' : 'left-24'
              }`}
            >
              {localZones.map((zone) => {
                const dotColor: Record<FunnelZone['color'], string> = {
                  slate: 'bg-slate-400',
                  blue: 'bg-blue-400',
                  emerald: 'bg-emerald-400',
                  amber: 'bg-amber-400',
                  indigo: 'bg-indigo-400',
                };
                return (
                  <button
                    key={zone.id}
                    type="button"
                    onClick={() => handleJumpToZone(zone)}
                    title={`Centralizar na fase: ${zone.label}`}
                    className="px-2 py-1 rounded-md hover:bg-white/[0.08] text-[11px] font-medium text-[#CBD5E1] hover:text-[#F1F5F9] flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor[zone.color]}`} />
                    <span className="max-w-[140px] truncate">{zone.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Variation Preview / Direct Edit Banner */}
          {displayedGraph.isVariationPreview && displayedGraph.variation && (
            <div
              data-canvas-ui="true"
              className="absolute top-3 left-1/2 -translate-x-1/2 z-20 bg-[#18181B]/95 backdrop-blur-md border border-[#CBD5E1]/25 shadow-xl rounded-xl px-3.5 py-1.5 flex items-center gap-3 text-xs"
            >
              <span className="font-medium text-[#93c5fd]">
                Variação: {displayedGraph.variation.name} ({variationDiffMap.size} nós diferentes)
              </span>
              {onSaveVariation && (
                <button
                  type="button"
                  onClick={() => setEditingVariationMode((v) => !v)}
                  className={`px-2 py-0.5 rounded font-medium flex items-center gap-1 cursor-pointer ${
                    editingVariationMode
                      ? 'bg-[#e2e8f0] text-[#111318]'
                      : 'bg-white/[0.1] text-[#F1F5F9] hover:bg-white/[0.16]'
                  }`}
                >
                  <Pencil className="w-3 h-3" />
                  <span>{editingVariationMode ? 'Editando Variação' : 'Editar Variação'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setEditingVariationMode(false);
                  onChangePreviewVariationId('control');
                }}
                className="text-[#CBD5E1] hover:text-white font-medium underline cursor-pointer"
              >
                Voltar ao Original
              </button>
            </div>
          )}

          {/* Published vs Draft Visual Diff Summary Bar */}
          {showSnapshotDiff && snapshotDiff.hasPublished && !displayedGraph.isVariationPreview && (
            <CanvasDiffBanner diff={snapshotDiff} onClose={() => setShowSnapshotDiff(false)} />
          )}

          {/* Multi-select floating batch bar */}
          {selectedNodeIds.length > 1 && !isReadOnlyVariation && (
            <div
              data-canvas-ui="true"
              className="absolute top-3 left-1/2 -translate-x-1/2 z-20 bg-[#e2e8f0] text-[#111318] rounded-lg px-3.5 py-1.5 flex items-center gap-3 text-xs shadow-xl font-medium"
            >
              <span>{selectedNodeIds.length} nós selecionados</span>
              <button
                type="button"
                onClick={() => setSaveBlockModalOpen(true)}
                className="text-indigo-700 hover:text-indigo-900 flex items-center gap-1 cursor-pointer font-semibold"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Salvar fluxo
              </button>
              <button
                type="button"
                onClick={duplicateSelectedNodes}
                className="hover:opacity-75 flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Duplicar
              </button>
              <button
                type="button"
                onClick={deleteSelected}
                className="text-rose-700 hover:text-rose-800 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Excluir
              </button>
            </div>
          )}

          {/* Transformed World Layer */}
          <div
            data-canvas-bg="true"
            style={{
              transform:
                portalTransition === 'entering'
                  ? `translate(${pan.x}px, ${pan.y}px) scale(${zoom * 1.18})`
                  : portalTransition === 'exiting'
                    ? `translate(${pan.x}px, ${pan.y}px) scale(${zoom * 0.82})`
                    : `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              opacity: portalTransition === 'none' ? 1 : 0.15,
              transformOrigin: '0 0',
              transition: portalTransition === 'none' ? undefined : 'transform 220ms ease-out, opacity 220ms ease-out',
            }}
            className="absolute inset-0 pointer-events-none"
          >
            {showAllLayers ? (
              <>
                {/* Unified "Ver Tudo" Layer Frames */}
                {unifiedMapData.frames.map((frame) => (
                  <div
                    key={`uf-${frame.funnel.id}`}
                    style={{
                      left: frame.x,
                      top: frame.y,
                      width: frame.width,
                      height: frame.height,
                      zIndex: 0,
                    }}
                    className={`pointer-events-none absolute rounded-2xl border ${
                      frame.isCurrent
                        ? 'bg-white/65 border-[#09090B]/45 shadow-md'
                        : 'bg-slate-200/35 border-slate-400/55 border-dashed'
                    }`}
                  >
                    <div
                      data-canvas-ui="true"
                      className="pointer-events-auto px-4 py-2.5 flex items-center justify-between gap-2 border-b border-slate-300/60 bg-white/80 rounded-t-2xl"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-2 py-0.5 rounded bg-[#09090B] text-white text-[10px] font-mono font-semibold shrink-0">
                          {frame.depth === 0 ? 'MACRO' : `SUB · N${frame.depth}`}
                        </span>
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {frame.funnel.name}
                        </span>
                        {frame.parentNodeLabel && (
                          <span className="text-[10.5px] text-slate-500 truncate hidden sm:inline">
                            de &ldquo;{frame.parentNodeLabel}&rdquo;
                          </span>
                        )}
                        <span className="text-[10.5px] font-mono text-slate-500 shrink-0">
                          ({frame.nodeCount} cards)
                        </span>
                      </div>
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => {
                          setShowAllLayers(false);
                          if (!frame.isCurrent && onOpenSubfunnelFullscreen) {
                            onOpenSubfunnelFullscreen(frame.funnel.id);
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#09090B] hover:bg-[#1e293b] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0 transition-colors"
                      >
                        <Maximize2 className="w-3 h-3" />
                        <span>{frame.isCurrent ? 'Editar esta camada' : 'Entrar'}</span>
                      </button>
                    </div>
                  </div>
                ))}

                {/* Unified SVG Connections + Macro→Sub Bridges */}
                <svg
                  className="overflow-visible absolute top-0 left-0 w-full h-full pointer-events-none"
                  style={{ zIndex: 2 }}
                >
                  <defs>
                    <marker
                      id="u-arrow"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#64748B" />
                    </marker>
                    <marker
                      id="u-bridge-arrow"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="7"
                      markerHeight="7"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#09090B" />
                    </marker>
                  </defs>

                  {unifiedMapData.edges.map((ue) => {
                    const g = computeSmartEdgeGeometry(
                      ue.from.node,
                      ue.to.node,
                      { width: ue.from.width, height: ue.from.height },
                      { width: ue.to.width, height: ue.to.height },
                      ue.edge.sourcePort,
                      ue.edge.targetPort,
                    );
                    const matchesFilter =
                      !activeSmartNodeIdSet ||
                      (activeSmartNodeIdSet.has(ue.from.originalId) &&
                        activeSmartNodeIdSet.has(ue.to.originalId));
                    return (
                      <path
                        key={ue.key}
                        d={g.pathD}
                        fill="none"
                        stroke={matchesFilter ? '#334155' : 'rgba(100,116,139,0.22)'}
                        strokeWidth={1.8}
                        markerEnd="url(#u-arrow)"
                      />
                    );
                  })}

                  {unifiedMapData.bridges.map((br) => {
                    const midY = (br.y1 + br.y2) / 2;
                    const pathD = `M ${br.x1} ${br.y1} C ${br.x1} ${midY}, ${br.x2} ${midY}, ${br.x2} ${br.y2}`;
                    return (
                      <g key={br.key}>
                        <path
                          d={pathD}
                          fill="none"
                          stroke="#09090B"
                          strokeWidth={2.4}
                          strokeOpacity={0.28}
                        />
                        <path
                          d={pathD}
                          fill="none"
                          stroke="#09090B"
                          strokeWidth={2.2}
                          strokeDasharray="6 12"
                          strokeLinecap="round"
                          markerEnd="url(#u-bridge-arrow)"
                          className="vk-edge-flow"
                        />
                      </g>
                    );
                  })}
                </svg>

                {/* Unified Read-Only Cards */}
                {unifiedMapData.nodes.map((un) => {
                  const isDark =
                    un.node.type === 'tiktok_ads' ||
                    un.node.type === 'youtube_ads' ||
                    un.node.type === 'webhook_source' ||
                    un.node.type === 'webhook_out' ||
                    un.node.type === 'crm_tag';
                  const matchesFilter =
                    !activeSmartNodeIdSet || activeSmartNodeIdSet.has(un.originalId);
                  return (
                    <div
                      key={un.key}
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setShowAllLayers(false);
                        if (un.funnelId !== funnel.id && onOpenSubfunnelFullscreen) {
                          onOpenSubfunnelFullscreen(un.funnelId);
                        }
                      }}
                      style={{
                        left: un.x,
                        top: un.y,
                        width: un.width,
                        opacity: matchesFilter ? 1 : 0.2,
                        zIndex: matchesFilter && activeSmartNodeIdSet ? 10 : 4,
                      }}
                      className={`pointer-events-auto absolute rounded-xl border transition-opacity cursor-pointer ${
                        isDark
                          ? 'bg-[#111318] border-white/10 vk-card-dark-elevation'
                          : 'bg-white border-slate-200/90 vk-card-elevation'
                      } ${
                        matchesFilter && activeSmartNodeIdSet
                          ? 'ring-2 ring-[#09090B] border-[#09090B]'
                          : ''
                      }`}
                    >
                      <NodeCardBody
                        node={un.node}
                        isEditingTitle={false}
                        editingTitleValue=""
                        onStartEditTitle={() => {}}
                        onChangeTitleValue={() => {}}
                        onCommitTitle={() => {}}
                        onCancelTitle={() => {}}
                      />
                    </div>
                  );
                })}
              </>
            ) : (
              <>
            {/* Background Phase Containers (FunnelZones — light frosted frames on Ice Blue #EFF6FF canvas) */}
            {!activeParentSubflowNode && localZones.map((zone) => {
              const zoneStyles: Record<FunnelZone['color'], string> = {
                slate: 'bg-slate-200/30 border-slate-300/90 text-slate-700',
                blue: 'bg-blue-50/50 border-blue-200 text-blue-900',
                emerald: 'bg-emerald-50/50 border-emerald-200 text-emerald-900',
                amber: 'bg-amber-50/55 border-amber-200 text-amber-900',
                indigo: 'bg-indigo-50/50 border-indigo-200 text-indigo-900',
              };
              return (
                <div
                  key={zone.id}
                  style={{
                    left: zone.x,
                    top: zone.y,
                    width: zone.width,
                    height: zone.height,
                    zIndex: 0,
                  }}
                  className={`pointer-events-none absolute rounded-2xl border border-dashed ${zoneStyles[zone.color]} group/zone`}
                >
                  <div
                    data-zone-handle="true"
                    onPointerDown={(e) => {
                      if (isReadOnlyVariation || editingZoneId === zone.id) return;
                      e.stopPropagation();
                      zoneInteractionRef.current = {
                        zoneId: zone.id,
                        kind: 'move',
                        mouseX: e.clientX,
                        mouseY: e.clientY,
                        origX: zone.x,
                        origY: zone.y,
                        origW: zone.width,
                        origH: zone.height,
                      };
                    }}
                    className="pointer-events-auto px-3 py-2 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing"
                  >
                    {editingZoneId === zone.id ? (
                      <input
                        type="text"
                        autoFocus
                        value={editingZoneValue}
                        onPointerDown={(e) => e.stopPropagation()}
                        onChange={(e) => setEditingZoneValue(e.target.value)}
                        onBlur={commitZoneLabel}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitZoneLabel();
                          if (e.key === 'Escape') setEditingZoneId(null);
                        }}
                        className="text-xs font-semibold bg-[#09090B] border border-[#cbd5e1] rounded px-1.5 py-0.5 text-[#F1F5F9] focus:outline-none"
                      />
                    ) : (
                      <span
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          if (isReadOnlyVariation) return;
                          setEditingZoneId(zone.id);
                          setEditingZoneValue(zone.label);
                        }}
                        title="Duplo clique para renomear fase"
                        className="text-xs font-semibold tracking-tight select-none cursor-text"
                      >
                        {zone.label}
                      </span>
                    )}
                    {!isReadOnlyVariation && (
                      <div className="flex items-center gap-1 opacity-0 group-hover/zone:opacity-100 transition-opacity">
                        {onOpenOrCreateLinkedSubfunnel && (() => {
                          const existingZoneChildId = funnel.subfunnelLinks?.[`zone:${zone.id}`];
                          return (
                            <button
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={() =>
                                onOpenOrCreateLinkedSubfunnel(
                                  'zone',
                                  zone.id,
                                  zone.label,
                                  funnel.id,
                                  existingZoneChildId,
                                )
                              }
                              title={existingZoneChildId ? 'Abrir subfunil desta fase' : 'Criar subfunil para esta fase'}
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-0.5 cursor-pointer ${
                                existingZoneChildId
                                  ? 'bg-[#e2e8f0] text-[#111318]'
                                  : 'bg-[#18181B]/90 hover:bg-[#27272A] text-[#F1F5F9] border border-[#CBD5E1]/20'
                              }`}
                            >
                              <Layers className="w-2.5 h-2.5" />
                              {existingZoneChildId ? 'Subfunil' : '+ Sub'}
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => cycleZoneColor(zone.id)}
                          title="Trocar cor da fase"
                          className="p-1 rounded bg-[#18181B]/90 hover:bg-[#27272A] text-[#CBD5E1] cursor-pointer"
                        >
                          <Palette className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={() => {
                            setLocalZones((prev) => prev.filter((z) => z.id !== zone.id));
                            setIsDirty(true);
                          }}
                          title="Remover fase"
                          className="p-1 rounded bg-[#18181B]/90 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>

                  {!isReadOnlyVariation && (
                    <div
                      data-zone-handle="true"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        zoneInteractionRef.current = {
                          zoneId: zone.id,
                          kind: 'resize',
                          mouseX: e.clientX,
                          mouseY: e.clientY,
                          origX: zone.x,
                          origY: zone.y,
                          origW: zone.width,
                          origH: zone.height,
                        };
                      }}
                      title="Arrastar para redimensionar fase"
                      className="pointer-events-auto w-4 h-4 absolute right-1 bottom-1 cursor-nwse-resize opacity-0 group-hover/zone:opacity-100 flex items-end justify-end p-0.5 text-[#CBD5E1]"
                    >
                      <span className="w-2 h-2 border-r-2 border-b-2 border-current rounded-br-xs" />
                    </div>
                  )}
                </div>
              );
            })}

            {/* SVG Smart 4-Port Connections Layer (pointer-events-none so empty canvas is ALWAYS pannable) */}
            <svg
              className="overflow-visible absolute top-0 left-0 w-full h-full pointer-events-none"
              style={{ zIndex: 1 }}
            >
              <defs>
                <marker
                  id="arrow-default"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#64748B" />
                </marker>
                <marker
                  id="arrow-active"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#09090B" />
                </marker>
                <marker
                  id="arrow-xray-bad"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#e11d48" />
                </marker>
                <marker
                  id="arrow-xray-good"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#059669" />
                </marker>
                <marker
                  id="arrow-recovery"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#d97706" />
                </marker>
              </defs>

              {(() => {
                const activeFocusNodeId =
                  !isDraggingNodes && !connectingFrom
                    ? (hoveredNodeId ?? (selectedNodeIds.length === 1 ? selectedNodeIds[0] : null))
                    : null;
                const isLargeMap = displayedGraph.edges.length >= 6;

                return displayedGraph.edges.map((edge) => {
                  const src = nodeMap.get(edge.source);
                  const dst = nodeMap.get(edge.target);
                  if (!src || !dst) return null;

                  const geom = computeSmartEdgeGeometry(
                    src,
                    dst,
                    getNodeSize(src),
                    getNodeSize(dst),
                    edge.sourcePort,
                    edge.targetPort,
                  );

                  const isSelected = selectedEdgeId === edge.id;
                  const isEditingInline = editingEdgeId === edge.id;
                  const isLow = edge.conversionRate < 15 && dst.type !== 'downsell';
                  const isHigh = edge.conversionRate >= 35;
                  const isBottleneckEdge = xrayMode && kpis.bottleneckEdge?.edgeId === edge.id;
                  const isHealthyXray = xrayMode && !isBottleneckEdge && edge.conversionRate >= 30;
                  const kind = edge.edgeKind ?? 'default';

                  const isConnectedToFocus = Boolean(
                    activeFocusNodeId &&
                      (edge.source === activeFocusNodeId || edge.target === activeFocusNodeId),
                  );
                  const isDimmedByFocus = Boolean(
                    activeFocusNodeId && !isConnectedToFocus && !isSelected && !isEditingInline,
                  );
                  const leakInfo = leakMapMetrics.byEdgeId.get(edge.id);
                  const isTopLeakEdge = leakMapMode && Boolean(leakInfo?.isTopLeak);
                  const isInLeadPath = Boolean(leadPathResult && leadPathResult.edgeIds.has(edge.id));
                  const isDimmedByLeadPath = Boolean(leadPathResult && !isInLeadPath);
                  const isDimmedBySmartFilter = Boolean(
                    activeSmartNodeIdSet &&
                      !(activeSmartNodeIdSet.has(edge.source) && activeSmartNodeIdSet.has(edge.target)),
                  );

                  const controlEdge = displayedGraph.isVariationPreview
                    ? funnel.edges.find(
                        (ce) => ce.id === edge.id || (ce.source === edge.source && ce.target === edge.target),
                      )
                    : undefined;
                  const edgeRateDelta =
                    controlEdge !== undefined
                      ? Number((edge.conversionRate - controlEdge.conversionRate).toFixed(1))
                      : null;

                  // Crisp slate lines on bright silver-ice canvas matching reference screenshot
                  const calmDefault = isLargeMap && !activeFocusNodeId && !isSelected && !xrayMode && !leakMapMode && !leadPathResult;

                  const strokeColor = isSelected
                    ? '#09090B'
                    : isTopLeakEdge
                      ? '#E11D48'
                      : isInLeadPath
                        ? '#09090B'
                        : isBottleneckEdge
                          ? '#e11d48'
                          : isHealthyXray
                            ? '#059669'
                            : isDimmedByFocus || isDimmedBySmartFilter || isDimmedByLeadPath
                              ? 'rgba(100,116,139,0.2)'
                              : isConnectedToFocus
                                ? kind === 'positive'
                                  ? '#059669'
                                  : kind === 'negative'
                                    ? '#e11d48'
                                    : kind === 'recovery'
                                      ? '#d97706'
                                      : '#64748B'
                                : calmDefault || xrayMode
                                  ? '#64748B'
                                  : kind === 'positive'
                                    ? 'rgba(5,150,105,0.5)'
                                    : kind === 'negative'
                                      ? 'rgba(225,29,72,0.5)'
                                      : kind === 'recovery'
                                        ? 'rgba(217,119,6,0.5)'
                                        : '#64748B';

                  const flowColor = isSelected || isInLeadPath
                    ? '#09090B'
                    : isTopLeakEdge || isBottleneckEdge
                      ? '#E11D48'
                      : isHealthyXray
                        ? '#059669'
                        : kind === 'positive'
                          ? '#059669'
                          : kind === 'negative'
                            ? '#e11d48'
                            : kind === 'recovery'
                              ? '#d97706'
                              : '#64748B';

                  const flowAnimClass =
                    isSelected || isBottleneckEdge || isTopLeakEdge || isInLeadPath || isConnectedToFocus
                      ? 'vk-edge-flow-fast'
                      : calmDefault
                        ? 'vk-edge-flow-slow'
                        : 'vk-edge-flow';

                  const markerEnd = isSelected
                    ? 'url(#arrow-active)'
                    : isBottleneckEdge
                      ? 'url(#arrow-xray-bad)'
                      : isHealthyXray
                        ? 'url(#arrow-xray-good)'
                        : isDimmedByFocus || calmDefault
                          ? 'url(#arrow-default)'
                          : isConnectedToFocus && kind === 'default'
                            ? 'url(#arrow-active)'
                            : kind === 'positive'
                              ? 'url(#arrow-xray-good)'
                              : kind === 'negative'
                                ? 'url(#arrow-xray-bad)'
                                : kind === 'recovery'
                                  ? 'url(#arrow-recovery)'
                                  : 'url(#arrow-default)';

                  const isEdgeDimmed =
                    layerVisibility.dimmedEdgeIds.has(edge.id) ||
                    isDimmedByFocus ||
                    isDimmedBySmartFilter ||
                    isDimmedByLeadPath;
                  const cleanEdgeLabel =
                    edge.label &&
                    edge.label.trim() !== `${edge.conversionRate}%` &&
                    edge.label.trim() !== `${edge.conversionRate}`
                      ? edge.label.trim()
                      : '';

                  const showEdgeBadge =
                    isSelected ||
                    isEditingInline ||
                    isBottleneckEdge ||
                    isTopLeakEdge ||
                    isInLeadPath ||
                    isConnectedToFocus ||
                    !isLargeMap ||
                    zoom >= 0.55;

                  return (
                    <g
                      key={edge.id}
                      data-edge-item="true"
                      style={{
                        opacity: isEdgeDimmed ? 0.14 : calmDefault ? 0.85 : 1,
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedEdgeId(edge.id);
                        setSelectedNodeIds([]);
                        setQuickAddFromNodeId(null);
                      }}
                      className="pointer-events-auto cursor-pointer group transition-opacity duration-150"
                    >
                      <path d={geom.pathD} fill="none" stroke="transparent" strokeWidth={18} />
                      {/* Calm solid base rail + arrowhead */}
                      <path
                        d={geom.pathD}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth={
                          leakMapMode && leakInfo
                            ? leakInfo.strokeWidth
                            : isSelected || isConnectedToFocus || isInLeadPath
                              ? 2.6
                              : isBottleneckEdge
                                ? 3.2
                                : 1.7
                        }
                        markerEnd={markerEnd}
                        className="transition-colors group-hover:stroke-[#09090B]"
                      />
                      {/* Animated directional flow pulse (sum of dash+gap divides evenly into 36px for seamless loop) */}
                      {!isEdgeDimmed && (
                        <path
                          d={geom.pathD}
                          fill="none"
                          stroke={flowColor}
                          strokeWidth={
                            leakMapMode && leakInfo
                              ? Math.max(2, leakInfo.strokeWidth * 0.75)
                              : isSelected || isConnectedToFocus || isBottleneckEdge || isInLeadPath
                                ? 2.6
                                : 2
                          }
                          strokeLinecap="round"
                          strokeDasharray={kind === 'negative' ? '4 8' : '6 12'}
                          pointerEvents="none"
                          opacity={isSelected || isConnectedToFocus || isBottleneckEdge || isTopLeakEdge || isInLeadPath ? 1 : 0.82}
                          className={flowAnimClass}
                        />
                      )}

                      {showEdgeBadge && (
                        <foreignObject
                          x={geom.midX - 118}
                          y={geom.midY - 16}
                          width={236}
                          height={32}
                          className="overflow-visible pointer-events-none"
                        >
                          <div className="flex items-center justify-center">
                            {isEditingInline ? (
                              <div
                                data-edge-item="true"
                                onClick={(e) => e.stopPropagation()}
                                className="pointer-events-auto bg-[#09090B] border-2 border-white rounded-md px-1.5 py-0.5 shadow-lg flex items-center gap-1"
                              >
                                <input
                                  type="number"
                                  autoFocus
                                  min={0}
                                  max={100}
                                  step={0.5}
                                  value={editingEdgeValue}
                                  onChange={(e) => setEditingEdgeValue(e.target.value)}
                                  onBlur={commitInlineEdgeEdit}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitInlineEdgeEdit();
                                    if (e.key === 'Escape') setEditingEdgeId(null);
                                  }}
                                  className="w-12 text-[11px] font-mono font-semibold text-[#F1F5F9] bg-transparent focus:outline-none text-right"
                                />
                                <span className="text-[11px] font-mono text-[#94a3b8]">%</span>
                              </div>
                            ) : (
                              <button
                                type="button"
                                data-edge-item="true"
                                title={
                                  isReadOnlyVariation
                                    ? cleanEdgeLabel || undefined
                                    : `${cleanEdgeLabel ? `${cleanEdgeLabel} — ` : ''}Duplo clique para editar %`
                                }
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  if (isReadOnlyVariation) return;
                                  setEditingEdgeId(edge.id);
                                  setEditingEdgeValue(String(edge.conversionRate));
                                }}
                                className={`pointer-events-auto px-2 py-0.5 rounded-md border text-[10.5px] font-mono tabular-nums backdrop-blur-md shadow-md flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                                  isSelected
                                    ? 'bg-white text-[#09090B] border-[#09090B] font-semibold'
                                    : isTopLeakEdge || isBottleneckEdge
                                      ? 'bg-rose-600 text-white border-rose-500 font-semibold'
                                      : isInLeadPath
                                        ? 'bg-[#09090B] text-white border-white font-semibold'
                                        : calmDefault
                                          ? 'bg-[#18181B]/95 text-[#F4F4F5] border-[#D4D4D8]/22 hover:border-white/[0.35]'
                                          : kind === 'recovery'
                                            ? 'bg-[#1e1a12]/95 text-amber-200 border-amber-400/40'
                                            : kind === 'negative' || isLow
                                              ? 'bg-[#211519]/95 text-rose-200 border-rose-400/40'
                                              : kind === 'positive' || isHigh || isHealthyXray
                                                ? 'bg-[#11201a]/95 text-emerald-200 border-emerald-400/40'
                                                : 'bg-[#18181B]/95 text-[#F4F4F5] border-[#D4D4D8]/22 hover:border-white/[0.35]'
                                }`}
                              >
                                {isTopLeakEdge && leakInfo && (
                                  <span className="text-[9.5px] font-sans font-semibold">
                                    {leakInfo.hasRealTicket && leakInfo.lostRevenue > 0
                                      ? `#${leakInfo.leakRank} -${formatNumberBR(leakInfo.lostLeads)} · ~${formatCurrencyBRL(leakInfo.lostRevenue)} est. |`
                                      : `#${leakInfo.leakRank} -${formatNumberBR(leakInfo.lostLeads)} leads |`}
                                  </span>
                                )}
                                {!isTopLeakEdge && isBottleneckEdge && (
                                  <span className="text-[9.5px] font-sans font-semibold">Gargalo ·</span>
                                )}
                                {edgeDisplayMode === 'label_and_rate' && cleanEdgeLabel && (
                                  <>
                                    <span className="font-sans font-medium max-w-[116px] truncate">
                                      {cleanEdgeLabel}
                                    </span>
                                    <span className={isSelected ? 'text-[#111318]/45' : isBottleneckEdge ? 'text-white/60' : 'text-white/25'}>
                                      ·
                                    </span>
                                  </>
                                )}
                                <span className="font-semibold">{edge.conversionRate}%</span>
                                {edgeRateDelta !== null && Math.abs(edgeRateDelta) > 0 && (
                                  <span
                                    className={`text-[10px] font-semibold ${
                                      edgeRateDelta > 0 ? 'text-emerald-300' : 'text-rose-300'
                                    }`}
                                  >
                                    ({edgeRateDelta > 0 ? '+' : ''}{edgeRateDelta}%)
                                  </span>
                                )}
                                {edgeDisplayMode !== 'compact' && (
                                  <>
                                    <span className={isSelected ? 'text-[#111318]/45' : isBottleneckEdge ? 'text-white/60' : 'text-white/25'}>
                                      ·
                                    </span>
                                    <span>{formatNumberBR(edge.volume)}</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        </foreignObject>
                      )}
                    </g>
                  );
                });
              })()}

              {connectingFrom && connectPointer && (() => {
                const src = nodeMap.get(connectingFrom.nodeId);
                if (!src) return null;
                const srcSize = getNodeSize(src);
                const x1 =
                  connectingFrom.port === 'top' || connectingFrom.port === 'bottom'
                    ? src.x + srcSize.width / 2
                    : connectingFrom.port === 'left'
                      ? src.x
                      : src.x + srcSize.width;
                const y1 =
                  connectingFrom.port === 'top'
                    ? src.y
                    : connectingFrom.port === 'bottom'
                      ? src.y + srcSize.height
                      : src.y + srcSize.height / 2;
                const x2 = connectPointer.x;
                const y2 = connectPointer.y;
                const dx = Math.max(40, Math.abs(x2 - x1) * 0.45);
                return (
                  <path
                    d={`M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke="#2563EB"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    markerEnd="url(#arrow-active)"
                  />
                );
              })()}
            </svg>

            {/* Marquee Selection Box */}
            {marqueeRect && (
              <div
                style={{
                  left: Math.min(marqueeRect.startX, marqueeRect.currX),
                  top: Math.min(marqueeRect.startY, marqueeRect.currY),
                  width: Math.abs(marqueeRect.currX - marqueeRect.startX),
                  height: Math.abs(marqueeRect.currY - marqueeRect.startY),
                }}
                className="absolute border border-blue-500 bg-blue-500/10 rounded pointer-events-none z-30"
              />
            )}

            {/* Nodes Layer — 100% Personalized & Flexible Multi-Size Cards */}
            {(() => {
              const focusNodeIdForCards =
                !isDraggingNodes && !connectingFrom
                  ? (hoveredNodeId ?? (selectedNodeIds.length === 1 ? selectedNodeIds[0] : null))
                  : null;
              const focusNeighbors = new Set<string>();
              if (focusNodeIdForCards && displayedGraph.edges.length >= 12) {
                focusNeighbors.add(focusNodeIdForCards);
                for (const e of displayedGraph.edges) {
                  if (e.source === focusNodeIdForCards) focusNeighbors.add(e.target);
                  if (e.target === focusNodeIdForCards) focusNeighbors.add(e.source);
                }
              }

              const pinnedIds = new Set<string>(selectedNodeIds);
              if (hoveredNodeId) pinnedIds.add(hoveredNodeId);
              if (connectingFrom) pinnedIds.add(connectingFrom.nodeId);
              for (const id of aiHighlightedNodeIds) pinnedIds.add(id);
              for (const id of snapshotDiffNodeMap.keys()) pinnedIds.add(id);
              const rect = canvasRef.current?.getBoundingClientRect();
              const visibleNodeIds = computeVisibleNodeIds({
                nodes: displayedGraph.nodes,
                viewport: {
                  width: rect?.width ?? 1440,
                  height: rect?.height ?? 900,
                  panX: pan.x,
                  panY: pan.y,
                  zoom,
                },
                getNodeWidth: getNodeCardWidth,
                pinnedIds,
              });

              return displayedGraph.nodes
                .filter((node) => visibleNodeIds.has(node.id))
                .map((node) => {
                const isSelected = selectedNodeIds.includes(node.id);
                const cardWidth = getNodeCardWidth(node);
                const diffKind =
                  variationDiffMap.get(node.id) ?? snapshotDiffNodeMap.get(node.id);
                const nodeLeadsCount = leadsCountByNode.get(node.id) ?? 0;
                const isDimmedByFocus =
                  focusNeighbors.size > 0 && !focusNeighbors.has(node.id) && !isSelected;
                const isDimmedBySmartFilter = Boolean(
                  activeSmartNodeIdSet && !activeSmartNodeIdSet.has(node.id),
                );
                const isMatchedBySmartFilter = Boolean(
                  activeSmartNodeIdSet && activeSmartNodeIdSet.has(node.id),
                );
                const isDimmedByLeadPath = Boolean(
                  leadPathResult && !leadPathResult.nodeIds.has(node.id),
                );
                const isNodeDimmed =
                  (layerVisibility.dimmedNodeIds.has(node.id) && !isSelected) ||
                  isDimmedByFocus ||
                  isDimmedBySmartFilter ||
                  isDimmedByLeadPath;
                const rulesCount = countNodeOpsRules(node.opsRules);
                const subflowCount = node.subflow?.nodes?.length ?? 0;
                const isDarkSurface =
                  node.type === 'tiktok_ads' ||
                  node.type === 'youtube_ads' ||
                  node.type === 'webhook_source' ||
                  node.type === 'webhook_out' ||
                  node.type === 'crm_tag';

                return (
                  <div
                    key={node.id}
                    data-node-card="true"
                    ref={(el) => registerNodeRef(node.id, el)}
                    style={{
                      left: node.x,
                      top: node.y,
                      width: cardWidth,
                      opacity: isNodeDimmed
                        ? isDimmedByLeadPath
                          ? 0.2
                          : isDimmedBySmartFilter
                            ? 0.22
                            : layerVisibility.dimmedNodeIds.has(node.id)
                              ? 0.28
                              : 0.45
                        : 1,
                      zIndex:
                        isSelected || hoveredNodeId === node.id || quickAddFromNodeId === node.id
                          ? 16
                          : isMatchedBySmartFilter || (leadPathResult && leadPathResult.nodeIds.has(node.id))
                            ? 12
                            : 5,
                    }}
                    onDoubleClick={(e) => {
                      const t = e.target as HTMLElement | null;
                      if (t?.closest('button, input, textarea, select')) return;
                      if (editingTitleNodeId === node.id) return;
                      if (node.childFunnelId || (node.subflow?.nodes?.length ?? 0) > 0) {
                        e.stopPropagation();
                        openSubfunnelForNode(node);
                      }
                    }}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => {
                      setHoveredNodeId((prev) => (prev === node.id ? null : prev));
                      if (portalHint?.nodeId === node.id) {
                        clearPortalHint();
                      }
                    }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setQuickAddFromNodeId(null);
                      let nextSelection = selectedNodeIds;
                      if (e.shiftKey) {
                        nextSelection = selectedNodeIds.includes(node.id)
                          ? selectedNodeIds.filter((id) => id !== node.id)
                          : [...selectedNodeIds, node.id];
                        setSelectedNodeIds(nextSelection);
                      } else if (!selectedNodeIds.includes(node.id)) {
                        nextSelection = [node.id];
                        setSelectedNodeIds(nextSelection);
                      }
                      setSelectedEdgeId(null);
                      setEditingEdgeId(null);

                      if (!isReadOnlyVariation && editingTitleNodeId !== node.id) {
                        pushHistorySnapshot(workingNodes, workingEdges);
                        const origins = new Map<string, { x: number; y: number }>();
                        for (const n of workingNodes) {
                          if (nextSelection.includes(n.id)) {
                            origins.set(n.id, { x: n.x, y: n.y });
                          }
                        }
                        setIsDraggingNodes(true);
                        dragOriginsRef.current = {
                          mouseX: e.clientX,
                          mouseY: e.clientY,
                          origins,
                        };
                      }
                    }}
                    onPointerUp={(e) => {
                      if (connectingFrom && connectingFrom.nodeId !== node.id) {
                        e.stopPropagation();
                        completeConnection(node.id);
                      }
                    }}
                    className={`pointer-events-auto absolute transition-[opacity,box-shadow,border-color] duration-150 group ${
                    node.type === 'wait_delay'
                      ? 'rounded-2xl bg-white'
                      : node.type === 'tiktok_ads' || node.type === 'sms_push'
                        ? 'rounded-xl'
                        : 'rounded-xl'
                  } ${
                    node.type === 'tiktok_ads' ||
                    node.type === 'youtube_ads' ||
                    node.type === 'webhook_source' ||
                    node.type === 'webhook_out' ||
                    node.type === 'crm_tag'
                      ? 'bg-[#111318] border vk-card-dark-elevation'
                      : node.type === 'order_bump'
                        ? 'bg-[#FFFCF5] border border-dashed vk-card-elevation'
                        : 'bg-white border vk-card-elevation'
                  } ${
                    aiHighlightedNodeIds.includes(node.id)
                      ? 'border-[#09090B] ring-2 ring-[#09090B]/30 vk-card-selected'
                      : isMatchedBySmartFilter
                        ? 'border-[#09090B] ring-2 ring-[#09090B]/25 vk-card-selected'
                        : diffKind === 'added'
                          ? 'border-emerald-600 ring-2 ring-emerald-500/15'
                          : diffKind === 'modified'
                            ? 'border-blue-600 ring-2 ring-blue-500/15'
                            : isSelected
                              ? 'border-[#09090B] vk-card-selected'
                              : node.type === 'order_bump'
                                ? 'border-amber-400/80 hover:border-amber-500/90'
                                : node.type === 'tiktok_ads' ||
                                    node.type === 'youtube_ads' ||
                                    node.type === 'webhook_source' ||
                                    node.type === 'webhook_out' ||
                                    node.type === 'crm_tag'
                                  ? 'border-white/10 hover:border-white/25'
                                  : 'border-slate-200/90 hover:border-slate-400'
                  }`}
                >
                  {/* Spatial Zoom Portal Entering Progress Overlay */}
                  {portalHint?.direction === 'enter' && portalHint.nodeId === node.id && (
                    <div className="pointer-events-none absolute inset-0 rounded-xl z-30 bg-[#09090B]/75 backdrop-blur-[2px] border-2 border-white flex flex-col items-center justify-center p-3 gap-2 vk-portal-active">
                      <Maximize2 className="w-5 h-5 text-white" />
                      <span className="text-[11px] font-semibold text-white text-center leading-tight">
                        {portalHint.label}
                      </span>
                      <div className="w-4/5 h-1.5 bg-white/25 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-white transition-all duration-100 rounded-full"
                          style={{ width: `${Math.round(portalHint.progress * 100)}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Diff / AI Live / Active Leads Badge */}
                  {aiHighlightedNodeIds.includes(node.id) && (
                    <span className="absolute -top-2.5 right-2 px-1.5 py-0.5 text-[10px] font-semibold rounded border shadow-sm z-20 bg-[#09090B] text-white border-[#09090B]">
                      Destaque IA
                    </span>
                  )}

                  {!aiHighlightedNodeIds.includes(node.id) && diffKind && (
                    <span
                      className={`absolute -top-2.5 right-2 px-1.5 py-0.5 text-[10px] font-semibold rounded border shadow-2xs z-20 ${
                        diffKind === 'added'
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-blue-600 text-white border-blue-600'
                      }`}
                    >
                      {showSnapshotDiff && !displayedGraph.isVariationPreview
                        ? diffKind === 'added'
                          ? '+ Novo no rascunho'
                          : 'Alterado vs. publicado'
                        : diffKind === 'added'
                          ? '+ Novo na Variação'
                          : 'Modificado'}
                    </span>
                  )}

                  {!aiHighlightedNodeIds.includes(node.id) && !diffKind && nodeLeadsCount > 0 && (
                    <span className="absolute -top-2.5 right-2 px-1.5 py-0.5 text-[10px] font-mono font-semibold rounded border bg-white text-slate-700 border-slate-200 shadow-2xs z-20">
                      {nodeLeadsCount} {nodeLeadsCount === 1 ? 'lead' : 'leads'}
                    </span>
                  )}

                  {/* 4-Side Connection Ports */}
                  {/* Left Port (Input) */}
                  <div
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      completeConnection(node.id, 'left');
                    }}
                    title="Conectar pela esquerda"
                    className={`w-3 h-3 rounded-full border-2 bg-white absolute -left-1.5 top-1/2 -translate-y-1/2 transition-transform z-20 ${
                      connectingFrom && connectingFrom.nodeId !== node.id
                        ? 'border-blue-600 scale-125 bg-blue-50'
                        : 'border-slate-300 opacity-0 group-hover:opacity-100'
                    }`}
                  />

                  {/* Top Port (Vertical In/Out) */}
                  {!isReadOnlyVariation && (
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setConnectingFrom({ nodeId: node.id, port: 'top', moved: false });
                      }}
                      onPointerUp={(e) => {
                        if (connectingFrom && connectingFrom.nodeId !== node.id) {
                          e.stopPropagation();
                          completeConnection(node.id, 'top');
                        }
                      }}
                      title="Porta superior (conectar acima)"
                      className={`w-3 h-3 rounded-full border-2 bg-white absolute left-1/2 -translate-x-1/2 -top-1.5 transition-transform cursor-crosshair z-20 ${
                        connectingFrom && connectingFrom.nodeId !== node.id
                          ? 'border-blue-600 scale-125 bg-blue-50'
                          : 'border-slate-300 opacity-0 group-hover:opacity-100 hover:border-blue-600'
                      }`}
                    />
                  )}

                  {/* Bottom Port (Vertical In/Out) */}
                  {!isReadOnlyVariation && (
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setConnectingFrom({ nodeId: node.id, port: 'bottom', moved: false });
                      }}
                      onPointerUp={(e) => {
                        if (connectingFrom && connectingFrom.nodeId !== node.id) {
                          e.stopPropagation();
                          completeConnection(node.id, 'bottom');
                        }
                      }}
                      title="Porta inferior (conectar abaixo)"
                      className={`w-3 h-3 rounded-full border-2 bg-white absolute left-1/2 -translate-x-1/2 -bottom-1.5 transition-transform cursor-crosshair z-20 ${
                        connectingFrom && connectingFrom.nodeId !== node.id
                          ? 'border-blue-600 scale-125 bg-blue-50'
                          : 'border-slate-300 opacity-0 group-hover:opacity-100 hover:border-blue-600'
                      }`}
                    />
                  )}

                  {/* Right Output Port — Drag to connect OR Click to Quick-Add next node */}
                  {!isReadOnlyVariation && (
                    <button
                      type="button"
                      title="Clique para adicionar próxima etapa ou arraste para conectar"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setConnectingFrom({ nodeId: node.id, port: 'right', moved: false });
                        if (canvasRef.current) {
                          const rect = canvasRef.current.getBoundingClientRect();
                          setConnectPointer({
                            x: (e.clientX - rect.left - pan.x) / zoom,
                            y: (e.clientY - rect.top - pan.y) / zoom,
                          });
                        }
                      }}
                      className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center absolute -right-2.5 top-1/2 -translate-y-1/2 opacity-0 group-hover:opacity-100 hover:scale-110 transition-all shadow-xs cursor-crosshair z-20"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  )}

                  {/* Quick-Add Connected Next Node OR Contextual Flow Block Popover */}
                  {quickAddFromNodeId === node.id && !isReadOnlyVariation && (
                    <QuickAddFlowMenu
                      sourceNode={node}
                      quickAddTypes={QUICK_ADD_TYPES}
                      customBlocks={customBlocks}
                      onClose={() => setQuickAddFromNodeId(null)}
                      onAddSingleNode={(item) => handleQuickAddConnectedNode(node.id, item)}
                      onAddFlowBlock={(blockId) => handleQuickAddFlowBlock(node.id, blockId)}
                      onDeleteCustomBlock={handleDeleteCustomBlock}
                      onOpenSaveSelection={() => {
                        setSelectedNodeIds([node.id]);
                        setSaveBlockModalOpen(true);
                      }}
                    />
                  )}

                  {/* Real Uploaded Creative/Media Cover (only rendered when node has attached media) */}
                  {(() => {
                    const nodeFiles = funnelAssets.filter((a) => a.nodeId === node.id);
                    const cover =
                      (node.coverAssetId
                        ? nodeFiles.find((a) => a.id === node.coverAssetId)
                        : undefined) ?? nodeFiles.find((a) => a.isCover);
                    return (
                      <NodeCoverMediaStrip
                        coverAsset={cover}
                        assetsCount={nodeFiles.length}
                        onClickPreview={(asset) => setPreviewCardAsset(asset)}
                      />
                    );
                  })()}

                  {/* Custom Theme-Specific Card Body */}
                  <NodeCardBody
                    node={node}
                    isEditingTitle={editingTitleNodeId === node.id}
                    editingTitleValue={editingTitleValue}
                    onStartEditTitle={() => {
                      if (isReadOnlyVariation) return;
                      setEditingTitleNodeId(node.id);
                      setEditingTitleValue(node.label);
                    }}
                    onChangeTitleValue={setEditingTitleValue}
                    onCommitTitle={commitInlineTitleEdit}
                    onCancelTitle={() => setEditingTitleNodeId(null)}
                    linkedProductName={node.productId ? productById.get(node.productId)?.name : undefined}
                    dossierCount={
                      (node.dossier?.creatives?.length ?? 0) +
                      (node.dossier?.scripts?.length ?? 0) +
                      (node.dossier?.testHistory?.length ?? 0)
                    }
                    stalledLeadsCount={stalledLeadsByNode.get(node.id)?.length ?? 0}
                  />

                  {/* Fase 2 + Fractal: Prominent Subfunnel Entry Bar & QA indicator */}
                  {(() => {
                    const childFunnel = node.childFunnelId ? funnelByIdMap.get(node.childFunnelId) : undefined;
                    const divInfo = childFunnel ? detectNodeRollupDivergence(node, childFunnel) : null;
                    const showBar = rulesCount > 0 || subflowCount > 0 || Boolean(childFunnel);
                    if (!showBar) return null;
                    return (
                      <div
                        className={`px-2.5 py-2 border-t rounded-b-xl flex flex-col gap-1.5 text-[10.5px] font-medium ${
                          isDarkSurface
                            ? 'border-slate-700 text-slate-200 bg-slate-900/80'
                            : childFunnel
                              ? 'border-indigo-200 text-slate-700 bg-indigo-50/60'
                              : 'border-slate-100 text-slate-500 bg-slate-50/70'
                        }`}
                      >
                        {childFunnel && (onOpenSubfunnelFullscreen || onOpenSubfunnelPopup) && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (onOpenSubfunnelFullscreen) {
                                  onOpenSubfunnelFullscreen(childFunnel.id);
                                } else if (onOpenSubfunnelPopup) {
                                  onOpenSubfunnelPopup(childFunnel.id, {
                                    parentFunnelId: funnel.id,
                                    nodeId: node.id,
                                    ownerEntityType: 'node',
                                    ownerEntityId: node.id,
                                    ownerEntityLabel: node.label,
                                  });
                                }
                              }}
                              title={
                                divInfo?.diverges
                                  ? `Entrar em "${childFunnel.name}" · Divergência: ${divInfo.reasons.join(' | ')}`
                                  : `Entrar no subfunil "${childFunnel.name}"`
                              }
                              className={`flex-1 min-w-0 px-2.5 py-1.5 rounded-lg font-semibold text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                isDarkSurface
                                  ? 'bg-white hover:bg-[#CBD5E1] text-[#09090B]'
                                  : 'bg-[#09090B] hover:bg-[#1e293b] text-white shadow-xs'
                              }`}
                            >
                              <Maximize2 className="w-3 h-3 shrink-0" />
                              <span className="truncate">
                                Entrar no subfunil ({childFunnel.nodes.length})
                              </span>
                              {divInfo?.diverges && (
                                <span
                                  className="w-2 h-2 rounded-full bg-amber-300 shrink-0"
                                  title="Métricas diferentes do card pai"
                                />
                              )}
                            </button>
                            {onOpenSubfunnelPopup && (
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onOpenSubfunnelPopup(childFunnel.id, {
                                    parentFunnelId: funnel.id,
                                    nodeId: node.id,
                                    ownerEntityType: 'node',
                                    ownerEntityId: node.id,
                                    ownerEntityLabel: node.label,
                                  });
                                }}
                                title="Espiar subfunil sem sair deste mapa"
                                className={`px-2 py-1.5 rounded-lg border cursor-pointer shrink-0 transition-colors ${
                                  isDarkSurface
                                    ? 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
                                    : 'bg-white border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                                }`}
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                        {(rulesCount > 0 || (!childFunnel && subflowCount > 0 && !activeParentSubflowNode)) && (
                          <div className="flex items-center justify-between gap-2 text-[10px]">
                            {rulesCount > 0 ? (
                              <span className="inline-flex items-center gap-1 truncate">
                                <ShieldCheck
                                  className={`w-3 h-3 shrink-0 ${isDarkSurface ? 'text-emerald-400' : 'text-emerald-600'}`}
                                />
                                <span>QA · {rulesCount} {rulesCount === 1 ? 'regra' : 'regras'}</span>
                              </span>
                            ) : (
                              <span />
                            )}
                            {!childFunnel && subflowCount > 0 && !activeParentSubflowNode && (
                              <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedNodeIds([]);
                                  setSelectedEdgeId(null);
                                  setActiveSubflowNodeId(node.id);
                                  setPan({ x: 48, y: 48 });
                                  setZoom(0.9);
                                }}
                                className={`px-2 py-1 rounded-md font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                                  isDarkSurface
                                    ? 'bg-indigo-500/90 hover:bg-indigo-400 text-white'
                                    : 'bg-indigo-600 hover:bg-indigo-700 text-white'
                                }`}
                              >
                                <GitMerge className="w-3 h-3" />
                                <span>Abrir subfluxo ({subflowCount})</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                  </div>
                );
              });
            })()}
              </>
            )}
          </div>

          {/* Empty State (Crisp white card on bright silver-ice canvas) */}
          {!showAllLayers && displayedGraph.nodes.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div
                data-canvas-ui="true"
                className="bg-white border border-slate-200 rounded-xl p-6 text-center max-w-sm shadow-lg pointer-events-auto text-slate-900"
              >
                {funnelAssets.length > 0 && !activeParentSubflowNode ? (
                  <>
                    <FolderOpen className="w-6 h-6 text-slate-700 mx-auto mb-2" />
                    <h3 className="text-sm font-semibold text-slate-900">
                      {funnelAssets.length} arquivos salvos neste funil
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Nenhuma etapa foi desenhada ainda, mas todos os seus arquivos importados estão
                      guardados e prontos para abrir.
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      {onOpenAiCreator && (
                        <button
                          type="button"
                          onClick={onOpenAiCreator}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-[#09090B] hover:bg-[#1e293b] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          Criar com IA
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          reloadFunnelAssets();
                          setAssetsDrawerOpen(true);
                        }}
                        className="px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Ver arquivos ({funnelAssets.length})
                      </button>
                      <button
                        type="button"
                        onClick={onOpenJsonModal}
                        className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Construir via JSON
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <MousePointer2 className="w-6 h-6 text-slate-700 mx-auto mb-2" />
                    <h3 className="text-sm font-semibold text-slate-900">
                      {activeParentSubflowNode ? 'Sub-fluxo vazio' : 'Canvas pronto para construir'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {activeParentSubflowNode
                        ? 'Arraste ou clique nos componentes da paleta à esquerda para detalhar esta etapa sem poluir o funil principal.'
                        : 'Descreva o funil para a IA montar com layout e conexões prontas, arraste blocos da paleta ou importe um JSON.'}
                    </p>
                    {!activeParentSubflowNode && (
                      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                        {onOpenAiCreator && (
                          <button
                            type="button"
                            onClick={onOpenAiCreator}
                            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#09090B] hover:bg-[#1e293b] rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            Criar com IA
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={onOpenJsonModal}
                          className={`px-3.5 py-2 text-xs rounded-lg cursor-pointer whitespace-nowrap ${
                            onOpenAiCreator
                              ? 'font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50'
                              : 'font-semibold text-white bg-[#09090B] hover:bg-[#1e293b]'
                          }`}
                        >
                          Construir via JSON
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Bottom-Left Canvas Controls (Obsidian Bar matching reference) */}
          <div
            data-canvas-ui="true"
            className="absolute bottom-4 left-4 z-20 flex items-center gap-1 bg-[#18181B]/95 backdrop-blur-md border border-[#CBD5E1]/25 rounded-xl p-1 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setCanvasTool('pan')}
              title="Arrastar tela (Pan)"
              className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                canvasTool === 'pan'
                  ? 'bg-white text-[#09090B]'
                  : 'text-[#64748B] hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setCanvasTool('select')}
              title="Seleção múltipla em caixa (ou Shift+arrastar)"
              className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                canvasTool === 'select'
                  ? 'bg-white text-[#09090B]'
                  : 'text-[#64748B] hover:text-white hover:bg-white/[0.08]'
              }`}
            >
              <BoxSelect className="w-3.5 h-3.5" />
            </button>
            <div className="h-4 w-px bg-white/[0.12] mx-0.5" />
            <button
              type="button"
              onClick={() => setZoom((z) => Number(Math.max(showAllLayers ? 0.14 : 0.2, z - 0.1).toFixed(2)))}
              title="Diminuir zoom"
              className="p-1.5 text-[#CBD5E1] hover:text-white hover:bg-white/[0.08] rounded cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="text-xs font-mono tabular-nums text-white px-1.5 min-w-[44px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Number(Math.min(1.8, z + 0.1).toFixed(2)))}
              title="Aumentar zoom"
              className="p-1.5 text-[#CBD5E1] hover:text-white hover:bg-white/[0.08] rounded cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <div className="h-4 w-px bg-white/[0.12] mx-0.5" />
            <button
              type="button"
              onClick={handleFitView}
              title="Ajustar funil à tela"
              className="px-2 py-1 text-xs font-medium text-[#CBD5E1] hover:text-white hover:bg-white/[0.08] rounded flex items-center gap-1 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Ajustar</span>
            </button>
            {!showAllLayers && (
              <button
                type="button"
                onClick={handleAutoOrganize}
                title="Reorganizar layout e fases automaticamente"
                className="px-2 py-1 text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-white/[0.08] rounded flex items-center gap-1 cursor-pointer"
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Alinhar</span>
              </button>
            )}
            <div className="h-4 w-px bg-white/[0.12] mx-0.5" />
            <div className="relative">
              <button
                type="button"
                onClick={() => setLeadPickerOpen((v) => !v)}
                title="Iluminar caminho de 1 lead real no funil"
                className={`px-2 py-1 text-xs font-medium rounded flex items-center gap-1 cursor-pointer transition-colors ${
                  spotlightLeadId
                    ? 'bg-[#F4F4F5] text-[#09090B] font-semibold'
                    : 'text-[#D4D4D8] hover:text-white hover:bg-white/[0.08]'
                }`}
              >
                <Route className="w-3.5 h-3.5" />
                <span>Rastro Lead</span>
              </button>
              {leadPickerOpen && (
                <div
                  className="absolute bottom-full left-0 mb-2 w-64 rounded-xl bg-[#18181B] border border-[#D4D4D8]/22 shadow-2xl p-2 z-50 space-y-1 max-h-60 overflow-y-auto"
                  onPointerDown={(e) => e.stopPropagation()}
                >
                  <div className="px-2 py-1 flex items-center justify-between text-[10.5px] font-semibold text-[#A1A1AA]">
                    <span>Rastrear lead real</span>
                    {spotlightLeadId && (
                      <button
                        type="button"
                        onClick={() => {
                          setSpotlightLeadId(null);
                          setLeadPickerOpen(false);
                        }}
                        className="text-rose-300 hover:underline cursor-pointer"
                      >
                        Limpar
                      </button>
                    )}
                  </div>
                  {(funnel.leads ?? []).length === 0 ? (
                    <div className="px-2 py-2 text-[11px] text-[#A1A1AA]">
                      Nenhum lead cadastrado neste funil ainda.
                    </div>
                  ) : (
                    (funnel.leads ?? []).map((lead) => {
                      const active = spotlightLeadId === lead.id;
                      const nodeName =
                        displayedGraph.nodes.find((n) => n.id === lead.currentNodeId)?.label ??
                        'Etapa';
                      return (
                        <button
                          key={lead.id}
                          type="button"
                          onClick={() => {
                            setSpotlightLeadId(active ? null : lead.id);
                            setLeadPickerOpen(false);
                          }}
                          className={`w-full px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#F4F4F5] text-[#09090B]'
                              : 'hover:bg-[#27272A] text-[#F4F4F5]'
                          }`}
                        >
                          <div className="text-[11.5px] font-semibold truncate">{lead.name}</div>
                          <div
                            className={`text-[10px] truncate ${
                              active ? 'text-[#52525B]' : 'text-[#A1A1AA]'
                            }`}
                          >
                            {nodeName}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Fase 1: Interactive Corner Minimap (Obsidian frame with crisp white nodes matching reference) */}
          {(showAllLayers ? unifiedMapData.nodes.length > 0 : displayedGraph.nodes.length > 0) && (() => {
            const miniW = 176;
            const miniH = 108;
            const scale = Math.min(miniW / minimapBounds.width, miniH / minimapBounds.height);
            const canvasRect = canvasRef.current?.getBoundingClientRect();
            const viewW = canvasRect ? canvasRect.width / zoom : 1000;
            const viewH = canvasRect ? canvasRect.height / zoom : 600;
            const viewX = -pan.x / zoom;
            const viewY = -pan.y / zoom;

            const panToMinimapClientPos = (clientX: number, clientY: number) => {
              if (!minimapRef.current || !canvasRef.current) return;
              const mRect = minimapRef.current.getBoundingClientRect();
              const cRect = canvasRef.current.getBoundingClientRect();
              const worldX = minimapBounds.minX + (clientX - mRect.left) / scale;
              const worldY = minimapBounds.minY + (clientY - mRect.top) / scale;
              setPan({
                x: Math.round(cRect.width / 2 - worldX * zoom),
                y: Math.round(cRect.height / 2 - worldY * zoom),
              });
            };

            return (
              <div
                ref={minimapRef}
                data-canvas-ui="true"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  isDraggingMinimapRef.current = true;
                  panToMinimapClientPos(e.clientX, e.clientY);
                }}
                onPointerMove={(e) => {
                  if (!isDraggingMinimapRef.current) return;
                  e.stopPropagation();
                  panToMinimapClientPos(e.clientX, e.clientY);
                }}
                title="Minimapa interativo — clique ou arraste para navegar"
                style={{ width: miniW, height: miniH }}
                className="hidden md:block absolute bottom-4 right-4 z-20 bg-[#18181B]/95 backdrop-blur-md border border-[#CBD5E1]/25 rounded-xl shadow-2xl overflow-hidden cursor-crosshair"
              >
                {showAllLayers ? (
                  <>
                    {unifiedMapData.frames.map((f) => (
                      <div
                        key={`mm-f-${f.funnel.id}`}
                        style={{
                          left: (f.x - minimapBounds.minX) * scale,
                          top: (f.y - minimapBounds.minY) * scale,
                          width: Math.max(6, f.width * scale),
                          height: Math.max(5, f.height * scale),
                        }}
                        className="absolute border border-white/25 bg-white/[0.06] pointer-events-none"
                      />
                    ))}
                    {unifiedMapData.nodes.map((un) => (
                      <div
                        key={`mm-un-${un.key}`}
                        style={{
                          left: (un.x - minimapBounds.minX) * scale,
                          top: (un.y - minimapBounds.minY) * scale,
                          width: Math.max(3, un.width * scale),
                          height: Math.max(2.5, un.height * scale),
                        }}
                        className="absolute rounded-[1px] bg-white/85 pointer-events-none"
                      />
                    ))}
                  </>
                ) : (
                  <>
                    {!activeParentSubflowNode &&
                      localZones.map((z) => (
                        <div
                          key={`mm-z-${z.id}`}
                          style={{
                            left: (z.x - minimapBounds.minX) * scale,
                            top: (z.y - minimapBounds.minY) * scale,
                            width: Math.max(4, z.width * scale),
                            height: Math.max(4, z.height * scale),
                          }}
                          className="absolute border border-dashed border-white/[0.2] bg-white/[0.04] pointer-events-none"
                        />
                      ))}
                    {displayedGraph.nodes.map((n) => {
                      const sz = getNodeSize(n);
                      const isSel = selectedNodeIds.includes(n.id);
                      const isDim =
                        layerVisibility.dimmedNodeIds.has(n.id) ||
                        Boolean(activeSmartNodeIdSet && !activeSmartNodeIdSet.has(n.id));
                      return (
                        <div
                          key={`mm-n-${n.id}`}
                          style={{
                            left: (n.x - minimapBounds.minX) * scale,
                            top: (n.y - minimapBounds.minY) * scale,
                            width: Math.max(4, sz.width * scale),
                            height: Math.max(3, sz.height * scale),
                            opacity: isDim ? 0.2 : 1,
                          }}
                          className={`absolute rounded-[1.5px] pointer-events-none ${
                            isSel
                              ? 'bg-white'
                              : n.category === 'traffic'
                                ? 'bg-indigo-300/85'
                                : n.category === 'sales'
                                  ? 'bg-emerald-300/85'
                                  : 'bg-slate-300/80'
                          }`}
                        />
                      );
                    })}
                  </>
                )}
                <div
                  style={{
                    left: (viewX - minimapBounds.minX) * scale,
                    top: (viewY - minimapBounds.minY) * scale,
                    width: Math.max(12, viewW * scale),
                    height: Math.max(10, viewH * scale),
                  }}
                  className="absolute border border-white/85 bg-white/[0.09] rounded-[3px] pointer-events-none"
                />
              </div>
            );
          })()}
        </div>

        {/* Floating Wave 2: What-If R$ Simulator */}
        {whatIfOpen && !showAllLayers && (
          <WhatIfSimulatorDock
            nodes={workingNodes}
            edges={workingEdges}
            onClose={() => setWhatIfOpen(false)}
            onApplyRates={(rateOverrides) => {
              if (isReadOnlyVariation) return;
              pushHistorySnapshot(workingNodes, workingEdges);
              const patchedEdges = workingEdges.map((e) =>
                rateOverrides[e.id] !== undefined
                  ? { ...e, conversionRate: rateOverrides[e.id] }
                  : e,
              );
              const sim = simulateFunnelFlow(workingNodes, patchedEdges);
              setWorkingNodes(sim.nodes);
              setWorkingEdges(sim.edges);
              setIsDirty(true);
              setWhatIfOpen(false);
            }}
          />
        )}

        {/* Floating Wave 3: Lead Path Spotlight Banner */}
        {spotlightLead && leadPathResult && (
          <LeadPathBanner
            lead={spotlightLead}
            path={leadPathResult}
            onClose={() => setSpotlightLeadId(null)}
          />
        )}

        {/* Live Streaming AI Auditor & Optimizer Drawer */}
        <AiLiveOptimizeDrawer
          isOpen={aiDrawerOpen}
          funnel={funnel}
          liveGraph={{ nodes: localNodes, edges: localEdges, zones: localZones }}
          onBeforeApply={
            isDirty
              ? async () => {
                  await persistChanges(localNodes, localEdges, mode, true);
                }
              : undefined
          }
          onAutoOrganize={handleAutoOrganize}
          autoStartSignal={aiAutoStartSignal}
          onClose={() => {
            setAiDrawerOpen(false);
            setAiHighlightedNodeIds([]);
          }}
          onLivePreviewGraph={(next) => {
            setLocalNodes(next.nodes);
            setLocalEdges(next.edges);
            if (next.zones) setLocalZones(next.zones);
            setAiHighlightedNodeIds(next.touchedNodeIds);
            const firstTouched = next.nodes.find((n) => next.touchedNodeIds.includes(n.id));
            if (firstTouched && canvasRef.current) {
              const rect = canvasRef.current.getBoundingClientRect();
              const screenX = firstTouched.x * zoom + pan.x;
              const screenY = firstTouched.y * zoom + pan.y;
              if (screenX < 40 || screenX > rect.width - 260 || screenY < 40 || screenY > rect.height - 160) {
                setPan({
                  x: Math.round(rect.width / 2 - (firstTouched.x + 140) * zoom),
                  y: Math.round(rect.height / 2 - (firstTouched.y + 80) * zoom),
                });
              }
            }
          }}
          onCommitFinalFunnel={(updatedFunnel, msg) => {
            setIsDirty(false);
            onFunnelUpdated?.(updatedFunnel, msg);
          }}
          onSwitchVersion={onActivateVersion}
        />

        {/* Right Node / Edge Inspector Panel */}
        {!aiDrawerOpen && (selectedNode || selectedEdge) && (
          <aside className="w-80 shrink-0 bg-white border-l border-slate-200 flex flex-col min-h-0 z-20">
            <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900">
                {selectedNode ? 'Propriedades da Etapa' : 'Conexão & Rotas'}
              </span>
              <div className="flex items-center gap-1">
                {!isReadOnlyVariation && selectedNode && (
                  <button
                    type="button"
                    onClick={duplicateSelectedNodes}
                    title="Duplicar nó (Ctrl+D)"
                    className="p-1 text-slate-400 hover:text-blue-600 rounded cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                )}
                {!isReadOnlyVariation && (
                  <button
                    type="button"
                    onClick={deleteSelected}
                    title="Remover selecionado (Del)"
                    className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedNodeIds([]);
                    setSelectedEdgeId(null);
                  }}
                  className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {selectedNode && (
              <div className="p-4 overflow-y-auto space-y-3.5 text-xs">
                {selectedSplitWarning && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-medium">
                    {selectedSplitWarning}
                  </div>
                )}

                {/* Fase 2: Troca rápida de Tipo do Card sem perder dados */}
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Tipo do Card
                  </label>
                  <select
                    value={selectedNode.type}
                    disabled={isReadOnlyVariation}
                    onChange={(e) => {
                      const nextType = e.target.value as NodeTypeId;
                      const cat = NODE_CATALOG.find((c) => c.type === nextType);
                      if (!cat) return;
                      pushHistorySnapshot(workingNodes, workingEdges);
                      updateNodeById(selectedNode.id, {
                        type: nextType,
                        category: cat.category,
                      });
                    }}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-blue-500 cursor-pointer"
                  >
                    {(['traffic', 'page', 'action', 'sales'] as const).map((catKey) => (
                      <optgroup key={catKey} label={CATEGORY_LABELS[catKey]}>
                        {NODE_CATALOG.filter((c) => c.category === catKey).map((c) => (
                          <option key={c.type} value={c.type}>
                            {c.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                {/* Universal Fractal Sub-Funnel Controls (Unlimited Layers) */}
                {!isReadOnlyVariation && (() => {
                  const childFunnel = selectedNode.childFunnelId
                    ? funnelByIdMap.get(selectedNode.childFunnelId)
                    : undefined;
                  const divInfo = childFunnel ? detectNodeRollupDivergence(selectedNode, childFunnel) : null;
                  const candidateFunnels = allFunnels.filter(
                    (f) => f.id !== funnel.id && !wouldCreateCycle(allFunnels, funnel.id, f.id),
                  );
                  const legacyCount = selectedNode.subflow?.nodes?.length ?? 0;

                  return (
                    <div className="p-3 rounded-lg border border-indigo-200 bg-indigo-50/50 space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-indigo-900">
                        <span className="inline-flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-indigo-600" />
                          <span>Camada / Subfunil</span>
                        </span>
                        {childFunnel && (
                          <span className="font-mono text-[10px] text-indigo-700">
                            {childFunnel.nodes.length} nós
                          </span>
                        )}
                      </div>

                      {childFunnel ? (
                        <>
                          <div className="text-[11px] font-semibold text-slate-900 truncate">
                            {childFunnel.name}
                          </div>
                          {divInfo?.diverges && (
                            <div className="text-[10.5px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1">
                              Divergência: {divInfo.reasons[0]}
                            </div>
                          )}
                          <div className="grid grid-cols-2 gap-1.5">
                            {onOpenSubfunnelFullscreen && (
                              <button
                                type="button"
                                onClick={() => onOpenSubfunnelFullscreen(childFunnel.id)}
                                className="py-1.5 px-2 rounded-lg bg-slate-900 text-white hover:bg-slate-800 text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Maximize2 className="w-3 h-3" />
                                Tela Cheia
                              </button>
                            )}
                            {onOpenSubfunnelPopup && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenSubfunnelPopup(childFunnel.id, {
                                    parentFunnelId: funnel.id,
                                    nodeId: selectedNode.id,
                                    ownerEntityType: 'node',
                                    ownerEntityId: selectedNode.id,
                                    ownerEntityLabel: selectedNode.label,
                                  })
                                }
                                className="py-1.5 px-2 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 text-[11px] font-medium flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                Espiar (Popup)
                              </button>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-2 text-[10.5px] bg-white/80 border border-indigo-100 rounded px-2 py-1">
                            <span className="text-slate-600 font-medium">Roll-up automático</span>
                            <button
                              type="button"
                              onClick={() => {
                                const nextMode = selectedNode.childFunnelSyncMode === 'rollup' ? 'manual' : 'rollup';
                                updateNodeById(selectedNode.id, {
                                  childFunnelSyncMode: nextMode,
                                } as never);
                              }}
                              className={`px-2 py-0.5 rounded font-semibold cursor-pointer transition-colors ${
                                selectedNode.childFunnelSyncMode === 'rollup'
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                              }`}
                            >
                              {selectedNode.childFunnelSyncMode === 'rollup' ? 'Auto (Tempo Real)' : 'Manual'}
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-1 pt-0.5 text-[10.5px]">
                            {onSyncNodeRollup && (
                              <button
                                type="button"
                                disabled={fractalBusy}
                                onClick={async () => {
                                  setFractalBusy(true);
                                  try {
                                    await onSyncNodeRollup(funnel.id, selectedNode.id);
                                  } finally {
                                    setFractalBusy(false);
                                  }
                                }}
                                className="text-emerald-700 hover:underline font-medium inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RefreshCw className="w-3 h-3" />
                                Puxar Roll-up
                              </button>
                            )}
                            {onOpenJsonFeederForTarget && (
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenJsonFeederForTarget(childFunnel.id, childFunnel.name)
                                }
                                className="text-indigo-700 hover:underline font-medium cursor-pointer"
                              >
                                JSON da Camada
                              </button>
                            )}
                            {onUnlinkSubfunnelForNode && (
                              <button
                                type="button"
                                disabled={fractalBusy}
                                onClick={async () => {
                                  setFractalBusy(true);
                                  try {
                                    await onUnlinkSubfunnelForNode(funnel.id, selectedNode);
                                  } finally {
                                    setFractalBusy(false);
                                  }
                                }}
                                className="text-slate-500 hover:text-rose-600 cursor-pointer"
                              >
                                Desvincular
                              </button>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="space-y-1.5">
                          {onCreateSubfunnelForNode && (
                            <div className="space-y-1.5">
                              {legacyCount > 0 && (
                                <button
                                  type="button"
                                  disabled={fractalBusy}
                                  onClick={async () => {
                                    setSubfunnelError(null);
                                    setFractalBusy(true);
                                    try {
                                      await onCreateSubfunnelForNode(
                                        funnel.id,
                                        selectedNode,
                                        true,
                                        'suggested',
                                      );
                                    } catch (err) {
                                      setSubfunnelError(err instanceof Error ? err.message : 'Erro ao promover subfluxo.');
                                    } finally {
                                      setFractalBusy(false);
                                    }
                                  }}
                                  className="w-full py-1.5 px-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  Promover Subfluxo ({legacyCount}) p/ Subfunil Real
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={fractalBusy}
                                onClick={() => {
                                  setSubfunnelError(null);
                                  setSubfunnelMenuOpen((v) => !v);
                                }}
                                className="w-full py-1.5 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                {subfunnelAiBusy
                                  ? 'IA lendo cérebro e criando...'
                                  : 'Criar Subfunil nesta Etapa'}
                              </button>

                              {subfunnelMenuOpen && (
                                <div className="rounded-xl border border-indigo-200 bg-white shadow-sm p-1.5 space-y-1">
                                  <button
                                    type="button"
                                    disabled={fractalBusy}
                                    onClick={async () => {
                                      setSubfunnelError(null);
                                      setFractalBusy(true);
                                      try {
                                        await onCreateSubfunnelForNode(
                                          funnel.id,
                                          selectedNode,
                                          false,
                                          'empty',
                                        );
                                        setSubfunnelMenuOpen(false);
                                      } catch (err) {
                                        setSubfunnelError(err instanceof Error ? err.message : 'Erro ao criar subfunil.');
                                      } finally {
                                        setFractalBusy(false);
                                      }
                                    }}
                                    className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-50 text-left cursor-pointer border border-transparent hover:border-slate-200 transition-colors disabled:opacity-50"
                                  >
                                    <div className="text-[11px] font-semibold text-slate-900">
                                      1. Criar do zero (Livre)
                                    </div>
                                    <div className="text-[9.5px] text-slate-500">
                                      Abre canvas em branco pra montar do seu jeito
                                    </div>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={fractalBusy}
                                    onClick={async () => {
                                      setSubfunnelError(null);
                                      setFractalBusy(true);
                                      try {
                                        await onCreateSubfunnelForNode(
                                          funnel.id,
                                          selectedNode,
                                          false,
                                          'suggested',
                                        );
                                        setSubfunnelMenuOpen(false);
                                      } catch (err) {
                                        setSubfunnelError(err instanceof Error ? err.message : 'Erro ao criar subfunil.');
                                      } finally {
                                        setFractalBusy(false);
                                      }
                                    }}
                                    className="w-full px-2.5 py-2 rounded-lg hover:bg-slate-50 text-left cursor-pointer border border-transparent hover:border-slate-200 transition-colors disabled:opacity-50"
                                  >
                                    <div className="text-[11px] font-semibold text-slate-900">
                                      2. Sugestão automática do sistema
                                    </div>
                                    <div className="text-[9.5px] text-slate-500">
                                      Já cria uma estrutura inicial pronta (igual hoje)
                                    </div>
                                  </button>

                                  <button
                                    type="button"
                                    disabled={fractalBusy}
                                    onClick={async () => {
                                      setSubfunnelError(null);
                                      setFractalBusy(true);
                                      setSubfunnelAiBusy(true);
                                      try {
                                        await onCreateSubfunnelForNode(
                                          funnel.id,
                                          selectedNode,
                                          false,
                                          'ai',
                                        );
                                        setSubfunnelMenuOpen(false);
                                      } catch (err) {
                                        setSubfunnelError(
                                          err instanceof Error
                                            ? err.message
                                            : 'Falha ao gerar subfunil com IA.',
                                        );
                                      } finally {
                                        setSubfunnelAiBusy(false);
                                        setFractalBusy(false);
                                      }
                                    }}
                                    className="w-full px-2.5 py-2 rounded-lg bg-indigo-50/80 hover:bg-indigo-100/80 text-left cursor-pointer border border-indigo-200 transition-colors disabled:opacity-50"
                                  >
                                    <div className="text-[11px] font-semibold text-indigo-800 flex items-center gap-1">
                                      <Sparkles className="w-3 h-3" />
                                      {subfunnelAiBusy
                                        ? 'Gerando com IA...'
                                        : '3. Criar com IA (Cérebro completo)'}
                                    </div>
                                    <div className="text-[9.5px] text-indigo-700/80">
                                      Lê marca, produtos, cérebro, metas e funil inteiro
                                    </div>
                                  </button>
                                </div>
                              )}

                              {subfunnelError && (
                                <p className="text-[10px] text-rose-600 bg-rose-50 border border-rose-200 rounded-md px-2 py-1 leading-snug">
                                  {subfunnelError}
                                </p>
                              )}
                            </div>
                          )}

                          {candidateFunnels.length > 0 && onLinkSubfunnelForNode && (
                            <div className="flex items-center gap-1">
                              <select
                                value={linkChildPickId}
                                onChange={(e) => setLinkChildPickId(e.target.value)}
                                className="flex-1 min-w-0 text-[11px] bg-white border border-slate-200 rounded px-2 py-1 text-slate-700"
                              >
                                <option value="">Vincular existente...</option>
                                {candidateFunnels.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.name}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={linkRelationMode}
                                onChange={(e) =>
                                  setLinkRelationMode(e.target.value as 'linked' | 'owned')
                                }
                                title="Vínculo compartilhado vs filho direto"
                                className="text-[10.5px] bg-white border border-slate-200 rounded px-1 py-1 text-slate-600"
                              >
                                <option value="linked">Link</option>
                                <option value="owned">Filho</option>
                              </select>
                              <button
                                type="button"
                                disabled={!linkChildPickId || fractalBusy}
                                onClick={async () => {
                                  if (!linkChildPickId) return;
                                  setFractalBusy(true);
                                  try {
                                    await onLinkSubfunnelForNode(
                                      funnel.id,
                                      selectedNode,
                                      linkChildPickId,
                                      linkRelationMode,
                                    );
                                    setLinkChildPickId('');
                                  } finally {
                                    setFractalBusy(false);
                                  }
                                }}
                                className="px-2 py-1 text-[11px] font-semibold bg-white border border-indigo-200 text-indigo-700 rounded hover:bg-indigo-100 disabled:opacity-40 cursor-pointer"
                              >
                                Ok
                              </button>
                            </div>
                          )}

                          {onOpenJsonFeederForTarget && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenJsonFeederForTarget(
                                  funnel.id,
                                  `Card · ${selectedNode.label}`,
                                  'node',
                                  selectedNode.id,
                                )
                              }
                              className="w-full py-1 px-2 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-[10.5px] font-medium cursor-pointer"
                            >
                              + Jogar JSON como subfunil aqui
                            </button>
                          )}

                          {legacyCount > 0 && !activeParentSubflowNode && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedNodeIds([]);
                                setSelectedEdgeId(null);
                                setActiveSubflowNodeId(selectedNode.id);
                                setPan({ x: 48, y: 48 });
                                setZoom(0.9);
                              }}
                              className="w-full py-1 px-2 rounded text-[10.5px] text-slate-500 hover:underline cursor-pointer"
                            >
                              Abrir rascunho legado ({legacyCount} etapas)
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Nome da Etapa</label>
                  <input
                    type="text"
                    value={selectedNode.label}
                    disabled={isReadOnlyVariation}
                    onChange={(e) => updateNodeById(selectedNode.id, { label: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Subtítulo / Rota URL</label>
                  <input
                    type="text"
                    value={selectedNode.subtitle ?? ''}
                    disabled={isReadOnlyVariation}
                    onChange={(e) => updateNodeById(selectedNode.id, { subtitle: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:border-blue-500"
                  />
                </div>

                {/* Specialized WhatsApp & Conversational Operation Node Config */}
                {RICH_OPERATION_TYPES.has(selectedNode.type) && (
                  <div className="p-3 rounded-lg bg-emerald-50/50 border border-emerald-200 space-y-2.5">
                    <div className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1.5">
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Operação, Mensagem & Responsável</span>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Mensagem / Roteiro Exato</label>
                      <textarea
                        rows={3}
                        value={selectedNode.whatsappConfig?.exactMessage ?? ''}
                        disabled={isReadOnlyVariation}
                        onChange={(e) =>
                          updateNodeById(selectedNode.id, {
                            whatsappPatch: { exactMessage: e.target.value },
                          })
                        }
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Condição / Gatilho do Cliente</label>
                      <input
                        type="text"
                        value={selectedNode.whatsappConfig?.customerCondition ?? ''}
                        disabled={isReadOnlyVariation}
                        onChange={(e) =>
                          updateNodeById(selectedNode.id, {
                            whatsappPatch: { customerCondition: e.target.value },
                          })
                        }
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">Dono / Responsável</label>
                        <input
                          type="text"
                          value={selectedNode.whatsappConfig?.owner ?? ''}
                          disabled={isReadOnlyVariation}
                          onChange={(e) =>
                            updateNodeById(selectedNode.id, {
                              whatsappPatch: { owner: e.target.value },
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">Prazo Follow-up (h)</label>
                        <input
                          type="number"
                          min={0.5}
                          step={0.5}
                          value={selectedNode.whatsappConfig?.followUpDeadlineHours ?? 2}
                          disabled={isReadOnlyVariation}
                          onChange={(e) =>
                            updateNodeById(selectedNode.id, {
                              whatsappPatch: { followUpDeadlineHours: Number(e.target.value) || 1 },
                            })
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-mono text-slate-800"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Próximo Passo</label>
                      <input
                        type="text"
                        value={selectedNode.whatsappConfig?.nextStep ?? ''}
                        disabled={isReadOnlyVariation}
                        onChange={(e) =>
                          updateNodeById(selectedNode.id, {
                            whatsappPatch: { nextStep: e.target.value },
                          })
                        }
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-slate-800"
                      />
                    </div>

                    <label className="flex items-center gap-2 pt-0.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedNode.whatsappConfig?.window24hActive !== false}
                        disabled={isReadOnlyVariation}
                        onChange={(e) =>
                          updateNodeById(selectedNode.id, {
                            whatsappPatch: { window24hActive: e.target.checked },
                          })
                        }
                        className="rounded border-slate-300"
                      />
                      <span className="text-[11px] font-medium text-slate-700">
                        Dentro da Janela 24h Meta
                      </span>
                    </label>
                  </div>
                )}

                {/* Automação Ativa (Maestro) — Configuração dos 4 Blocos Lego */}
                {isAutomationNodeType(selectedNode.type) && (
                  <div className="p-3 rounded-lg bg-amber-50/60 border border-amber-300/80 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[11px] font-semibold text-amber-950 flex items-center gap-1.5">
                        <Zap className="w-3.5 h-3.5 text-amber-600" />
                        <span>Automação Ativa (Maestro)</span>
                      </div>
                      <label className="flex items-center gap-1.5 text-[10.5px] font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(selectedNode.automationConfig?.enabled)}
                          disabled={isReadOnlyVariation}
                          onChange={(e) =>
                            updateNodeById(selectedNode.id, {
                              automationPatch: { enabled: e.target.checked },
                            })
                          }
                          className="rounded border-amber-400"
                        />
                        <span
                          className={
                            selectedNode.automationConfig?.enabled
                              ? 'text-emerald-700'
                              : 'text-slate-600'
                          }
                        >
                          {selectedNode.automationConfig?.enabled ? 'Ligado' : 'Rascunho'}
                        </span>
                      </label>
                    </div>

                    {selectedNode.type === 'auto_trigger' && (
                      <div className="space-y-2">
                        <div>
                          <label className="block text-[10.5px] text-slate-600 mb-0.5">
                            Quando acontecer:
                          </label>
                          <select
                            value={selectedNode.automationConfig?.triggerEvent ?? 'pix_pending'}
                            disabled={isReadOnlyVariation}
                            onChange={(e) =>
                              updateNodeById(selectedNode.id, {
                                automationPatch: {
                                  triggerEvent: e.target.value as AutomationTriggerEvent,
                                },
                              })
                            }
                            className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                          >
                            {(Object.keys(AUTOMATION_TRIGGER_LABELS) as AutomationTriggerEvent[]).map(
                              (ev) => (
                                <option key={ev} value={ev}>
                                  {AUTOMATION_TRIGGER_LABELS[ev]}
                                </option>
                              ),
                            )}
                          </select>
                        </div>
                        {selectedNode.automationConfig?.triggerEvent === 'conversion_below' && (
                          <div>
                            <label className="block text-[10.5px] text-slate-600 mb-0.5">
                              Disparar se conversão cair abaixo de (%):
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={100}
                              value={selectedNode.automationConfig?.thresholdPercent ?? 10}
                              disabled={isReadOnlyVariation}
                              onChange={(e) =>
                                updateNodeById(selectedNode.id, {
                                  automationPatch: {
                                    thresholdPercent: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                                  },
                                })
                              }
                              className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-mono text-slate-800"
                            />
                            <p className="text-[10px] text-amber-800 mt-1">
                              Conecte a etapa que deseja monitorar (ex.: Checkout ou Página) antes deste gatilho.
                            </p>
                          </div>
                        )}
                        <div className="flex gap-1.5 pt-1">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await evaluateFunnelAutomationApi({
                                  funnelId: funnel.id,
                                  triggerNodeId: selectedNode.id,
                                  dryRun: true,
                                });
                                const flow = res.flows[0];
                                setAutomationFeedback(
                                  flow
                                    ? `Simulação: ${flow.reason} (${flow.steps.length} etapa(s) conectadas)`
                                    : 'Nenhuma cadeia conectada.',
                                );
                              } catch (err) {
                                setAutomationFeedback(err instanceof Error ? err.message : 'Erro ao simular.');
                              }
                            }}
                            className="flex-1 px-2 py-1.5 text-[10.5px] font-medium bg-white border border-amber-300 text-amber-900 rounded hover:bg-amber-100/50 cursor-pointer"
                          >
                            Simular Fluxo
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const res = await evaluateFunnelAutomationApi({
                                  funnelId: funnel.id,
                                  triggerNodeId: selectedNode.id,
                                  dryRun: false,
                                });
                                setAutomationFeedback(
                                  res.jobsScheduled > 0
                                    ? `${res.jobsScheduled} ação(ões) enviada(s) para o Maestro Ativo!`
                                    : res.flows[0]?.reason || 'Nenhuma ação enfileirada.',
                                );
                              } catch (err) {
                                setAutomationFeedback(err instanceof Error ? err.message : 'Erro ao disparar.');
                              }
                            }}
                            className="flex-1 px-2 py-1.5 text-[10.5px] font-semibold bg-amber-600 text-white rounded hover:bg-amber-700 cursor-pointer"
                          >
                            Testar no Maestro
                          </button>
                        </div>
                        {automationFeedback && (
                          <div className="text-[10.5px] text-amber-950 bg-white/90 border border-amber-200 rounded px-2 py-1.5">
                            {automationFeedback}
                          </div>
                        )}
                        <p className="text-[10px] text-slate-500">
                          Salve o funil antes de testar se acabou de mudar a chave ou as setas.
                        </p>
                      </div>
                    )}

                    {selectedNode.type === 'auto_wait' && (
                      <div className="space-y-2">
                        <label className="block text-[10.5px] text-slate-600">
                          Tempo de espera (minutos):
                        </label>
                        <div className="flex flex-wrap gap-1">
                          {[
                            { label: '15m', m: 15 },
                            { label: '1h', m: 60 },
                            { label: '2h', m: 120 },
                            { label: '24h', m: 1440 },
                            { label: '7d', m: 10080 },
                          ].map((p) => (
                            <button
                              key={p.label}
                              type="button"
                              disabled={isReadOnlyVariation}
                              onClick={() =>
                                updateNodeById(selectedNode.id, {
                                  automationPatch: { waitMinutes: p.m },
                                })
                              }
                              className={`px-2 py-1 text-[10.5px] font-mono rounded border cursor-pointer ${
                                (selectedNode.automationConfig?.waitMinutes ?? 15) === p.m
                                  ? 'bg-sky-600 text-white border-sky-600'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {p.label}
                            </button>
                          ))}
                        </div>
                        <input
                          type="number"
                          min={0}
                          max={43200}
                          value={selectedNode.automationConfig?.waitMinutes ?? 15}
                          disabled={isReadOnlyVariation}
                          onChange={(e) =>
                            updateNodeById(selectedNode.id, {
                              automationPatch: { waitMinutes: Math.max(0, Number(e.target.value) || 0) },
                            })
                          }
                          className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-mono text-slate-800"
                        />
                      </div>
                    )}

                    {selectedNode.type === 'auto_condition' && (
                      <div>
                        <label className="block text-[10.5px] text-slate-600 mb-0.5">
                          Checar antes de continuar:
                        </label>
                        <select
                          value={selectedNode.automationConfig?.conditionKind ?? 'not_paid'}
                          disabled={isReadOnlyVariation}
                          onChange={(e) =>
                            updateNodeById(selectedNode.id, {
                              automationPatch: {
                                conditionKind: e.target.value as AutomationConditionKind,
                              },
                            })
                          }
                          className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                        >
                          {(Object.keys(AUTOMATION_CONDITION_LABELS) as AutomationConditionKind[]).map(
                            (ck) => (
                              <option key={ck} value={ck}>
                                {AUTOMATION_CONDITION_LABELS[ck]}
                              </option>
                            ),
                          )}
                        </select>
                      </div>
                    )}

                    {selectedNode.type === 'auto_action' && (
                      <div className="space-y-2">
                        <div>
                          <label className="block text-[10.5px] text-slate-600 mb-0.5">
                            Ação a executar:
                          </label>
                          <select
                            value={selectedNode.automationConfig?.actionKind ?? 'whatsapp_message'}
                            disabled={isReadOnlyVariation}
                            onChange={(e) =>
                              updateNodeById(selectedNode.id, {
                                automationPatch: {
                                  actionKind: e.target.value as AutomationActionKind,
                                },
                              })
                            }
                            className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                          >
                            {(Object.keys(AUTOMATION_ACTION_LABELS) as AutomationActionKind[]).map(
                              (ak) => (
                                <option key={ak} value={ak}>
                                  {AUTOMATION_ACTION_LABELS[ak]}
                                </option>
                              ),
                            )}
                          </select>
                        </div>
                        {selectedNode.automationConfig?.actionKind === 'webhook_post' ? (
                          <div>
                            <label className="block text-[10.5px] text-slate-600 mb-0.5">
                              URL n8n / Make / API:
                            </label>
                            <input
                              type="url"
                              placeholder="https://hook.make.com/..."
                              value={selectedNode.automationConfig?.webhookUrl ?? ''}
                              disabled={isReadOnlyVariation}
                              onChange={(e) =>
                                updateNodeById(selectedNode.id, {
                                  automationPatch: { webhookUrl: e.target.value },
                                })
                              }
                              className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-mono text-slate-800"
                            />
                          </div>
                        ) : selectedNode.automationConfig?.actionKind === 'advance_lead' ? (
                          <div>
                            <label className="block text-[10.5px] text-slate-600 mb-0.5">
                              Mover lead para etapa:
                            </label>
                            <select
                              value={selectedNode.automationConfig?.targetNodeId ?? ''}
                              disabled={isReadOnlyVariation}
                              onChange={(e) =>
                                updateNodeById(selectedNode.id, {
                                  automationPatch: { targetNodeId: e.target.value },
                                })
                              }
                              className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                            >
                              <option value="">Selecione...</option>
                              {workingNodes
                                .filter((wn) => wn.id !== selectedNode.id && !isAutomationNodeType(wn.type))
                                .map((wn) => (
                                  <option key={wn.id} value={wn.id}>
                                    {wn.label}
                                  </option>
                                ))}
                            </select>
                          </div>
                        ) : (
                          <div>
                            <label className="block text-[10.5px] text-slate-600 mb-0.5">
                              Mensagem / texto do aviso:
                            </label>
                            <textarea
                              rows={2}
                              placeholder="Ex.: Oi! Vi que seu Pix ficou pendente..."
                              value={selectedNode.automationConfig?.message ?? ''}
                              disabled={isReadOnlyVariation}
                              onChange={(e) =>
                                updateNodeById(selectedNode.id, {
                                  automationPatch: { message: e.target.value },
                                })
                              }
                              className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800 resize-none"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Campos específicos por domínio para os 158 nós estendidos */}
                <NodeSpecInspectorSection
                  node={selectedNode}
                  disabled={isReadOnlyVariation}
                  onChangeSpec={(nodeSpecPatch) =>
                    updateNodeById(selectedNode.id, { nodeSpecPatch })
                  }
                />

                {/* Wave 2 & 3: Estado da Oferta / Produto + Plano B */}
                <div className="p-3 rounded-lg bg-amber-50/40 border border-amber-200/80 space-y-2">
                  <div className="text-[11px] font-semibold text-amber-900 flex items-center justify-between">
                    <span>Estado da Oferta / Produto</span>
                    {selectedNode.offerState?.status && (
                      <span className="text-[10px] font-mono text-amber-700">
                        {OFFER_STATUS_LABELS[selectedNode.offerState.status]}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10.5px] text-slate-500 mb-0.5">Status</label>
                      <select
                        value={selectedNode.offerState?.status ?? ''}
                        disabled={isReadOnlyVariation}
                        onChange={(e) => {
                          const val = e.target.value as OfferStatus | '';
                          if (!val) {
                            updateNodeById(selectedNode.id, { offerState: undefined });
                          } else {
                            updateNodeById(selectedNode.id, { offerPatch: { status: val } });
                          }
                        }}
                        className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                      >
                        <option value="">Sem etiqueta</option>
                        {(Object.keys(OFFER_STATUS_LABELS) as OfferStatus[]).map((st) => (
                          <option key={st} value={st}>
                            {OFFER_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10.5px] text-slate-500 mb-0.5">Preço / Lote</label>
                      <input
                        type="text"
                        value={selectedNode.offerState?.priceLabel ?? ''}
                        disabled={isReadOnlyVariation}
                        placeholder="Ex: R$ 497"
                        onChange={(e) =>
                          updateNodeById(selectedNode.id, {
                            offerPatch: { priceLabel: e.target.value },
                          })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10.5px] text-slate-500 mb-0.5">Cupom</label>
                      <input
                        type="text"
                        value={selectedNode.offerState?.couponCode ?? ''}
                        disabled={isReadOnlyVariation}
                        placeholder="Ex: VIP10"
                        onChange={(e) =>
                          updateNodeById(selectedNode.id, {
                            offerPatch: { couponCode: e.target.value },
                          })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] text-slate-500 mb-0.5">Vagas restantes</label>
                      <input
                        type="number"
                        min={0}
                        value={selectedNode.offerState?.spotsRemaining ?? ''}
                        disabled={isReadOnlyVariation}
                        placeholder="Ex: 15"
                        onChange={(e) =>
                          updateNodeById(selectedNode.id, {
                            offerPatch: {
                              spotsRemaining: e.target.value === '' ? undefined : Number(e.target.value),
                            },
                          })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] font-mono text-slate-800"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10.5px] text-slate-500 mb-0.5">Plano B Automático</label>
                    <select
                      value={selectedNode.offerState?.fallbackAction ?? 'none'}
                      disabled={isReadOnlyVariation}
                      onChange={(e) =>
                        updateNodeById(selectedNode.id, {
                          offerPatch: { fallbackAction: e.target.value as OfferFallbackAction },
                        })
                      }
                      className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                    >
                      {(Object.keys(OFFER_FALLBACK_LABELS) as OfferFallbackAction[]).map((fb) => (
                        <option key={fb} value={fb}>
                          {OFFER_FALLBACK_LABELS[fb]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Wave 3: Playbook, Script & SLA por Estado */}
                <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="text-[11px] font-semibold text-zinc-900 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-zinc-700" />
                      <span>Playbook &amp; SLA</span>
                    </div>
                    <label className="flex items-center gap-1.5 text-[10.5px] text-zinc-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(selectedNode.slaConfig?.alertEnabled)}
                        disabled={isReadOnlyVariation}
                        onChange={(e) =>
                          updateNodeById(selectedNode.id, {
                            slaPatch: { alertEnabled: e.target.checked },
                          })
                        }
                        className="rounded border-zinc-300"
                      />
                      <span>Alertar atraso</span>
                    </label>
                  </div>

                  <div>
                    <label className="block text-[10.5px] text-slate-500 mb-1">Prazo máximo (SLA)</label>
                    <div className="flex flex-wrap gap-1">
                      {SLA_PRESETS.map((preset) => {
                        const active = (selectedNode.slaConfig?.maxMinutes ?? 120) === preset.minutes;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            disabled={isReadOnlyVariation}
                            onClick={() =>
                              updateNodeById(selectedNode.id, {
                                slaPatch: { maxMinutes: preset.minutes, alertEnabled: true },
                              })
                            }
                            className={`px-2 py-0.5 text-[10.5px] font-mono rounded border cursor-pointer ${
                              active
                                ? 'bg-zinc-900 text-white border-zinc-900'
                                : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-100'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10.5px] text-slate-500 mb-0.5">Dono da etapa</label>
                    <input
                      type="text"
                      value={selectedNode.slaConfig?.owner ?? ''}
                      disabled={isReadOnlyVariation}
                      placeholder="Ex: SDR / Closer / Automação"
                      onChange={(e) =>
                        updateNodeById(selectedNode.id, {
                          slaPatch: { owner: e.target.value },
                        })
                      }
                      className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block text-[10.5px] text-slate-500 mb-0.5">Critério p/ avançar</label>
                    <input
                      type="text"
                      value={selectedNode.slaConfig?.advanceCriteria ?? ''}
                      disabled={isReadOnlyVariation}
                      placeholder="Ex: Lead respondeu e confirmou interesse"
                      onChange={(e) =>
                        updateNodeById(selectedNode.id, {
                          slaPatch: { advanceCriteria: e.target.value },
                        })
                      }
                      className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="text-[10.5px] text-slate-500">Script pronto</label>
                      {selectedNode.slaConfig?.playbookScript && (
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                selectedNode.slaConfig?.playbookScript ?? '',
                              );
                              setScriptCopiedNodeId(selectedNode.id);
                              setTimeout(() => setScriptCopiedNodeId(null), 1500);
                            } catch {
                              // Ignore restricted clipboard contexts
                            }
                          }}
                          className="text-[10px] font-medium text-zinc-700 hover:text-zinc-950 flex items-center gap-0.5 cursor-pointer"
                        >
                          {scriptCopiedNodeId === selectedNode.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    <textarea
                      rows={3}
                      value={selectedNode.slaConfig?.playbookScript ?? ''}
                      disabled={isReadOnlyVariation}
                      placeholder="Ex: Oi {{nome}}, vi que você ficou nesta etapa..."
                      onChange={(e) =>
                        updateNodeById(selectedNode.id, {
                          slaPatch: { playbookScript: e.target.value },
                        })
                      }
                      className="w-full px-2 py-1.5 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                    />
                  </div>
                </div>

                {/* Fase 2: Regras Operacionais, Critérios & QA (Recolhido por padrão) */}
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setOpsRulesExpanded((v) => !v)}
                    className="w-full flex items-center justify-between text-left cursor-pointer"
                  >
                    <div className="text-[11px] font-semibold text-slate-800 flex items-center gap-1.5">
                      {opsRulesExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
                      )}
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Regras, Critérios & QA</span>
                    </div>
                    {countNodeOpsRules(selectedNode.opsRules) > 0 ? (
                      <span className="text-[10px] font-mono text-emerald-700">
                        {countNodeOpsRules(selectedNode.opsRules)} ativos
                      </span>
                    ) : (
                      <span className="text-[10px] text-slate-400">
                        {opsRulesExpanded ? 'Recolher' : 'Expandir'}
                      </span>
                    )}
                  </button>

                  {opsRulesExpanded && (
                  <>

                  <div>
                    <label className="block text-[10.5px] text-slate-500 mb-0.5">Fase / Esteira</label>
                    <input
                      type="text"
                      value={selectedNode.opsRules?.phase ?? ''}
                      disabled={isReadOnlyVariation}
                      placeholder="Ex: Qualificação & Produção"
                      onChange={(e) =>
                        updateNodeById(selectedNode.id, {
                          opsPatch: { phase: e.target.value },
                        })
                      }
                      className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block text-[10.5px] text-slate-500 mb-0.5">Critérios & Regras</label>
                    <textarea
                      rows={2}
                      value={selectedNode.opsRules?.criteria ?? ''}
                      disabled={isReadOnlyVariation}
                      placeholder="Ex: Só dispara se cliente respondeu há < 24h e tem CNPJ..."
                      onChange={(e) =>
                        updateNodeById(selectedNode.id, {
                          opsPatch: { criteria: e.target.value },
                        })
                      }
                      className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                    />
                  </div>

                  <div>
                    <label className="block text-[10.5px] text-slate-500 mb-0.5">Trava / Gate de QA</label>
                    <input
                      type="text"
                      value={selectedNode.opsRules?.qaGate ?? ''}
                      disabled={isReadOnlyVariation}
                      placeholder="Ex: Conferir link e preço antes de liberar"
                      onChange={(e) =>
                        updateNodeById(selectedNode.id, {
                          opsPatch: { qaGate: e.target.value },
                        })
                      }
                      className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    <div>
                      <label className="block text-[10.5px] text-slate-500 mb-0.5">Referência / Thinker</label>
                      <input
                        type="text"
                        value={selectedNode.opsRules?.thinker ?? ''}
                        disabled={isReadOnlyVariation}
                        placeholder="Ex: Alex Hormozi — 100M Leads"
                        onChange={(e) =>
                          updateNodeById(selectedNode.id, {
                            opsPatch: { thinker: e.target.value },
                          })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] text-slate-500 mb-0.5">Exemplo Prático</label>
                      <input
                        type="text"
                        value={selectedNode.opsRules?.example ?? ''}
                        disabled={isReadOnlyVariation}
                        placeholder="Ex: Lead mandou áudio pedindo desconto..."
                        onChange={(e) =>
                          updateNodeById(selectedNode.id, {
                            opsPatch: { example: e.target.value },
                          })
                        }
                        className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10.5px] text-slate-500 mb-1">Checklist Interno</label>
                    {(selectedNode.opsRules?.checklist ?? []).length > 0 && (
                      <ul className="space-y-1 mb-1.5">
                        {(selectedNode.opsRules?.checklist ?? []).map((item, idx) => (
                          <li
                            key={`${idx}-${item}`}
                            className="flex items-center justify-between gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-700"
                          >
                            <span className="truncate">{item}</span>
                            {!isReadOnlyVariation && (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextList = (selectedNode.opsRules?.checklist ?? []).filter(
                                    (_, i) => i !== idx,
                                  );
                                  updateNodeById(selectedNode.id, {
                                    opsPatch: { checklist: nextList },
                                  });
                                }}
                                className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                    {!isReadOnlyVariation && (
                      <div className="flex gap-1">
                        <input
                          type="text"
                          value={opsChecklistDraft}
                          onChange={(e) => setOpsChecklistDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && opsChecklistDraft.trim()) {
                              e.preventDefault();
                              updateNodeById(selectedNode.id, {
                                opsPatch: {
                                  checklist: [
                                    ...(selectedNode.opsRules?.checklist ?? []),
                                    opsChecklistDraft.trim(),
                                  ],
                                },
                              });
                              setOpsChecklistDraft('');
                            }
                          }}
                          placeholder="Novo item de checklist..."
                          className="flex-1 px-2 py-1 bg-white border border-slate-200 rounded text-[11px] text-slate-800"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!opsChecklistDraft.trim()) return;
                            updateNodeById(selectedNode.id, {
                              opsPatch: {
                                checklist: [
                                  ...(selectedNode.opsRules?.checklist ?? []),
                                  opsChecklistDraft.trim(),
                                ],
                              },
                            });
                            setOpsChecklistDraft('');
                          }}
                          className="px-2 py-1 bg-slate-800 text-white rounded text-[11px] font-medium cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    )}
                  </div>
                  </>
                  )}
                </div>

                <NodeExecutionPanel
                  funnelId={funnel.id}
                  nodeId={selectedNode.id}
                  nodeLabel={selectedNode.label}
                  readOnly={isReadOnlyVariation}
                  onOpenCenter={() => setExecutionCenterOpen(true)}
                />

                {/* Traffic Source UTM & CPC/CTR Config */}
                {selectedNode.category === 'traffic' && !isWhatsAppNodeType(selectedNode.type) && (
                  <div className="p-3 rounded-lg bg-indigo-50/40 border border-indigo-200/80 space-y-2">
                    <div className="text-[11px] font-semibold text-indigo-800">Rastreamento UTM & Mídia</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-500 mb-0.5">utm_campaign</label>
                        <input
                          type="text"
                          value={selectedNode.trafficConfig?.utmCampaign ?? ''}
                          disabled={isReadOnlyVariation}
                          onChange={(e) =>
                            updateNodeById(selectedNode.id, {
                              trafficPatch: { utmCampaign: e.target.value },
                            })
                          }
                          className="w-full px-2 py-1 bg-white border border-slate-200 rounded font-mono text-[11px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 mb-0.5">CPC (R$) / CTR (%)</label>
                        <div className="flex gap-1">
                          <input
                            type="number"
                            step={0.05}
                            value={selectedNode.trafficConfig?.cpc ?? 0.65}
                            disabled={isReadOnlyVariation}
                            onChange={(e) =>
                              updateNodeById(selectedNode.id, {
                                trafficPatch: { cpc: Number(e.target.value) || 0 },
                              })
                            }
                            className="w-1/2 px-1.5 py-1 bg-white border border-slate-200 rounded font-mono text-[11px]"
                          />
                          <input
                            type="number"
                            step={0.1}
                            value={selectedNode.trafficConfig?.ctr ?? 2.1}
                            disabled={isReadOnlyVariation}
                            onChange={(e) =>
                              updateNodeById(selectedNode.id, {
                                trafficPatch: { ctr: Number(e.target.value) || 0 },
                              })
                            }
                            className="w-1/2 px-1.5 py-1 bg-white border border-slate-200 rounded font-mono text-[11px]"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Theme-specific fields (Email Subject / SMS Text, Webhook/CRM Tag, Delay Hours, Sales Call, Split A/B) */}
                {(selectedNode.type === 'email_blast' ||
                  selectedNode.type === 'email_sequence' ||
                  selectedNode.type === 'email_resend_unopened' ||
                  selectedNode.type === 'sms_push') && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      {selectedNode.type === 'sms_push' ? 'Texto da Notificação' : 'Assunto do E-mail'}
                    </label>
                    <input
                      type="text"
                      value={selectedNode.themeConfig?.emailSubject ?? ''}
                      disabled={isReadOnlyVariation}
                      onChange={(e) =>
                        updateNodeById(selectedNode.id, {
                          themePatch: { emailSubject: e.target.value },
                        })
                      }
                      placeholder={
                        selectedNode.type === 'sms_push'
                          ? 'Texto exibido na notificação...'
                          : 'Assunto exibido na caixa de entrada...'
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-slate-800"
                    />
                  </div>
                )}

                {(selectedNode.type === 'email_blast' ||
                  selectedNode.type === 'email_sequence' ||
                  selectedNode.type === 'email_resend_unopened' ||
                  selectedNode.type === 'whatsapp_blast' ||
                  selectedNode.type === 'sms_push') && (
                  <div className="p-3 rounded-lg bg-amber-50/40 border border-amber-200/80 space-y-2">
                    <div className="text-[11px] font-semibold text-amber-900">Saúde de Entregabilidade</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <div>
                        <label className="block text-[10px] text-slate-500 mb-0.5">Entrega %</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.1}
                          value={selectedNode.metrics.deliveryRate ?? 98}
                          disabled={isReadOnlyVariation}
                          onChange={(e) =>
                            updateNodeById(selectedNode.id, {
                              metricsPatch: { deliveryRate: Number(e.target.value) || 0 },
                            })
                          }
                          className="w-full px-1.5 py-1 bg-white border border-slate-200 rounded font-mono text-[11px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 mb-0.5">Bounce %</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.1}
                          value={selectedNode.metrics.bounceRate ?? 1.2}
                          disabled={isReadOnlyVariation}
                          onChange={(e) =>
                            updateNodeById(selectedNode.id, {
                              metricsPatch: { bounceRate: Number(e.target.value) || 0 },
                            })
                          }
                          className="w-full px-1.5 py-1 bg-white border border-slate-200 rounded font-mono text-[11px]"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 mb-0.5">Opt-out %</label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.1}
                          value={selectedNode.metrics.optOutRate ?? 0.3}
                          disabled={isReadOnlyVariation}
                          onChange={(e) =>
                            updateNodeById(selectedNode.id, {
                              metricsPatch: { optOutRate: Number(e.target.value) || 0 },
                            })
                          }
                          className="w-full px-1.5 py-1 bg-white border border-slate-200 rounded font-mono text-[11px]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {(selectedNode.type === 'webhook_source' ||
                  selectedNode.type === 'webhook_out' ||
                  selectedNode.type === 'crm_tag') && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      {selectedNode.type === 'crm_tag' ? 'Nome da Tag CRM' : 'Endpoint Webhook'}
                    </label>
                    <input
                      type="text"
                      value={selectedNode.themeConfig?.webhookEndpoint ?? ''}
                      disabled={isReadOnlyVariation}
                      onChange={(e) =>
                        updateNodeById(selectedNode.id, {
                          themePatch: { webhookEndpoint: e.target.value },
                        })
                      }
                      placeholder={
                        selectedNode.type === 'crm_tag'
                          ? 'tag: comprador_vip'
                          : 'POST /api/v1/webhooks/generic'
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-[11px] text-slate-800"
                    />
                  </div>
                )}

                {selectedNode.type === 'wait_delay' && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Tempo de Espera (h)</label>
                    <input
                      type="number"
                      min={1}
                      value={selectedNode.themeConfig?.delayHours ?? 24}
                      disabled={isReadOnlyVariation}
                      onChange={(e) =>
                        updateNodeById(selectedNode.id, {
                          themePatch: { delayHours: Number(e.target.value) || 1 },
                        })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-slate-800"
                    />
                  </div>
                )}

                {(selectedNode.type === 'split_ab' || selectedNode.type === 'condition_if') && (
                  <div className="space-y-2">
                    {selectedNode.type === 'condition_if' && (
                      <div>
                        <label className="block text-[11px] font-medium text-slate-500 mb-1">
                          Regra da Condição (Se / Então)
                        </label>
                        <input
                          type="text"
                          value={selectedNode.themeConfig?.conditionExpr ?? ''}
                          disabled={isReadOnlyVariation}
                          onChange={(e) =>
                            updateNodeById(selectedNode.id, {
                              themePatch: { conditionExpr: e.target.value },
                            })
                          }
                          placeholder="Ex: Respondeu no WhatsApp em 2h?"
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-slate-800"
                        />
                      </div>
                    )}
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        {selectedNode.type === 'condition_if' ? 'Percentual Rota SIM (%)' : 'Divisão Rota A (%)'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={selectedNode.themeConfig?.splitRatioA ?? 50}
                        disabled={isReadOnlyVariation}
                        onChange={(e) =>
                          updateNodeById(selectedNode.id, {
                            themePatch: { splitRatioA: Number(e.target.value) || 50 },
                          })
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono text-slate-800"
                      />
                    </div>
                  </div>
                )}

                {selectedNode.category === 'sales' &&
                  selectedNode.type !== 'contract_won' &&
                  selectedNode.type !== 'assisted_sale' &&
                  selectedNode.type !== 'subscription_mrr' && (
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Duração Call (min)</label>
                      <input
                        type="number"
                        min={5}
                        value={selectedNode.themeConfig?.callDurationMin ?? 30}
                        disabled={isReadOnlyVariation}
                        onChange={(e) =>
                          updateNodeById(selectedNode.id, {
                            themePatch: { callDurationMin: Number(e.target.value) || 30 },
                          })
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Taxa Show (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={selectedNode.themeConfig?.showRate ?? 76}
                        disabled={isReadOnlyVariation}
                        onChange={(e) =>
                          updateNodeById(selectedNode.id, {
                            themePatch: { showRate: Number(e.target.value) || 0 },
                          })
                        }
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono"
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Quantidade (Qtd)</label>
                    <input
                      type="number"
                      min={0}
                      value={selectedNode.metrics.visitors}
                      disabled={isReadOnlyVariation}
                      onChange={(e) =>
                        updateNodeById(selectedNode.id, {
                          metricsPatch: { visitors: Number(e.target.value) || 0 },
                        })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono tabular-nums text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Conversão (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.1}
                      value={selectedNode.metrics.conversionRate}
                      disabled={isReadOnlyVariation}
                      onChange={(e) =>
                        updateNodeById(selectedNode.id, {
                          metricsPatch: { conversionRate: Number(e.target.value) || 0 },
                        })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono tabular-nums text-blue-600 font-semibold focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Custo (R$)</label>
                    <input
                      type="number"
                      min={0}
                      value={selectedNode.metrics.cost}
                      disabled={isReadOnlyVariation}
                      onChange={(e) =>
                        updateNodeById(selectedNode.id, {
                          metricsPatch: { cost: Number(e.target.value) || 0 },
                        })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono tabular-nums text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Receita (R$)</label>
                    <input
                      type="number"
                      min={0}
                      value={selectedNode.metrics.revenue}
                      disabled={isReadOnlyVariation}
                      onChange={(e) =>
                        updateNodeById(selectedNode.id, {
                          metricsPatch: { revenue: Number(e.target.value) || 0 },
                        })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono tabular-nums text-emerald-700 font-semibold focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {(selectedNode.type === 'purchase' ||
                  selectedNode.type === 'order_bump' ||
                  selectedNode.type === 'upsell' ||
                  selectedNode.type === 'downsell' ||
                  selectedNode.type === 'contract_won' ||
                  selectedNode.type === 'assisted_sale' ||
                  selectedNode.type === 'subscription_mrr' ||
                  selectedNode.type === 'refund_chargeback') && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">Ticket Médio (R$)</label>
                    <input
                      type="number"
                      min={0}
                      value={selectedNode.metrics.avgTicket ?? 0}
                      disabled={isReadOnlyVariation}
                      onChange={(e) =>
                        updateNodeById(selectedNode.id, {
                          metricsPatch: { avgTicket: Number(e.target.value) || 0 },
                        })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono tabular-nums text-slate-900 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                )}

                {/* Produto do Catálogo (Escada de Valor) */}
                {PRODUCT_LINKABLE_NODE_TYPES.includes(selectedNode.type) && products.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Produto do Catálogo
                    </label>
                    <select
                      value={selectedNode.productId ?? ''}
                      disabled={isReadOnlyVariation}
                      onChange={(e) => {
                        const pid = e.target.value || undefined;
                        const prod = pid ? productById.get(pid) : undefined;
                        updateNodeById(selectedNode.id, {
                          productId: pid,
                          ...(prod ? { metricsPatch: { avgTicket: prod.avgTicket } } : {}),
                        });
                      }}
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white text-slate-800 text-xs"
                    >
                      <option value="">Sem vínculo de produto</option>
                      {brandProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — R$ {p.avgTicket}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Mídia & Arquivos Reais da Etapa (qualquer formato + Ctrl+V + capa do card) */}
                {!isReadOnlyVariation && (
                  <NodeAssetsPanel
                    funnelId={funnel.id}
                    nodeId={selectedNode.id}
                    coverAssetId={selectedNode.coverAssetId}
                    assets={funnelAssets}
                    onRefresh={reloadFunnelAssets}
                    subfunnelLinks={funnel.subfunnelLinks}
                    onOpenOrCreateAssetSubfunnel={
                      onOpenOrCreateLinkedSubfunnel
                        ? (asset, existingId) =>
                            onOpenOrCreateLinkedSubfunnel(
                              'asset',
                              asset.id,
                              asset.originalName,
                              funnel.id,
                              existingId,
                            )
                        : undefined
                    }
                    onCoverChange={(nextCoverId) => {
                      setLocalNodes((prev) =>
                        prev.map((n) =>
                          n.id === selectedNode.id ? { ...n, coverAssetId: nextCoverId } : n,
                        ),
                      );
                    }}
                  />
                )}

                {/* Cérebro Universal vinculado diretamente a esta etapa */}
                {(onCreateBrainItemForNode || onOpenBrainItem) && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-800">
                        Cérebro da Etapa (
                        {brainItems.filter((i) => i.funnelId === funnel.id && i.nodeId === selectedNode.id).length +
                          brainTasks.filter((t) => t.funnelId === funnel.id && t.nodeId === selectedNode.id).length}
                        )
                      </span>
                      {onCreateBrainItemForNode && (
                        <button
                          type="button"
                          onClick={() => onCreateBrainItemForNode(selectedNode.id, selectedNode.label)}
                          className="text-blue-600 hover:underline font-medium cursor-pointer"
                        >
                          + Conectar item
                        </button>
                      )}
                    </div>
                    {brainItems
                      .filter((i) => i.funnelId === funnel.id && i.nodeId === selectedNode.id)
                      .map((bi) => (
                        <button
                          key={bi.id}
                          type="button"
                          onClick={() => onOpenBrainItem?.(bi.id)}
                          className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-blue-400 text-[11px] cursor-pointer"
                        >
                          <div className="font-medium text-slate-900 truncate">{bi.title}</div>
                          <div className="text-[10px] text-slate-400">{bi.kind} · {bi.status}</div>
                        </button>
                      ))}
                    {brainTasks
                      .filter((t) => t.funnelId === funnel.id && t.nodeId === selectedNode.id)
                      .map((bt) => (
                        <div
                          key={bt.id}
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] flex items-center justify-between gap-2"
                        >
                          <span className="truncate text-slate-700">{bt.title}</span>
                          <span className="text-[10px] text-slate-400 shrink-0">{bt.status}</span>
                        </div>
                      ))}
                  </div>
                )}

                {/* Dossiê de Execução (Criativos, Scripts, URL e Histórico de Testes) */}
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <button
                    type="button"
                    onClick={() => setDossierOpen((v) => !v)}
                    className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-800 hover:text-blue-600 cursor-pointer"
                  >
                    <span>
                      Dossiê de Execução (
                      {(selectedNode.dossier?.creatives?.length ?? 0) +
                        (selectedNode.dossier?.scripts?.length ?? 0) +
                        (selectedNode.dossier?.testHistory?.length ?? 0)}
                      )
                    </span>
                    <span className="text-slate-400 font-normal">
                      {dossierOpen ? 'Ocultar' : 'Abrir'}
                    </span>
                  </button>

                  {dossierOpen && (
                    <div className="space-y-3 p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 text-[11px]">
                      <div>
                        <label className="block text-[10.5px] font-medium text-slate-500 mb-1">
                          URL da Página / Criativo
                        </label>
                        <input
                          type="url"
                          disabled={isReadOnlyVariation}
                          value={selectedNode.dossier?.pageUrl ?? ''}
                          onChange={(e) =>
                            updateNodeById(selectedNode.id, {
                              dossierPatch: { pageUrl: e.target.value },
                            })
                          }
                          placeholder="https://..."
                          className="w-full px-2 py-1 bg-white border border-slate-200 rounded font-mono text-[11px]"
                        />
                      </div>

                      {/* Criativos / Hooks */}
                      <div className="space-y-1.5">
                        <div className="font-semibold text-slate-700">Criativos & Hooks</div>
                        {(selectedNode.dossier?.creatives ?? []).map((c) => (
                          <div
                            key={c.id}
                            className="p-2 bg-white border border-slate-200 rounded flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 truncate">{c.name}</div>
                              {c.hook && <div className="text-[10.5px] text-slate-500 truncate">{c.hook}</div>}
                            </div>
                            {!isReadOnlyVariation && (
                              <div className="flex items-center gap-1 shrink-0">
                                {onOpenOrCreateLinkedSubfunnel && (() => {
                                  const existingChildId = funnel.subfunnelLinks?.[`creative:${c.id}`];
                                  return (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenOrCreateLinkedSubfunnel(
                                          'creative',
                                          c.id,
                                          c.name,
                                          funnel.id,
                                          existingChildId,
                                        )
                                      }
                                      title={existingChildId ? 'Abrir subfunil do criativo' : 'Criar subfunil do criativo'}
                                      className={`p-0.5 rounded cursor-pointer ${
                                        existingChildId ? 'text-indigo-700 bg-indigo-50' : 'text-slate-400 hover:text-indigo-700'
                                      }`}
                                    >
                                      <Layers className="w-3 h-3" />
                                    </button>
                                  );
                                })()}
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateNodeById(selectedNode.id, {
                                      dossierPatch: {
                                        creatives: (selectedNode.dossier?.creatives ?? []).filter(
                                          (x) => x.id !== c.id,
                                        ),
                                      },
                                    })
                                  }
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                        {!isReadOnlyVariation && (
                          <div className="flex flex-col gap-1">
                            <input
                              type="text"
                              value={newCreativeTitle}
                              onChange={(e) => setNewCreativeTitle(e.target.value)}
                              placeholder="Título do criativo..."
                              className="px-2 py-1 bg-white border border-slate-200 rounded"
                            />
                            <div className="flex gap-1">
                              <input
                                type="text"
                                value={newCreativeHook}
                                onChange={(e) => setNewCreativeHook(e.target.value)}
                                placeholder="Hook / promessa..."
                                className="flex-1 px-2 py-1 bg-white border border-slate-200 rounded"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (!newCreativeTitle.trim()) return;
                                  updateNodeById(selectedNode.id, {
                                    dossierPatch: {
                                      creatives: [
                                        ...(selectedNode.dossier?.creatives ?? []),
                                        {
                                          id: `cr-${Date.now()}`,
                                          name: newCreativeTitle.trim(),
                                          hook: newCreativeHook.trim() || 'Sem hook definido',
                                          format: 'video',
                                          status: 'ativo',
                                        },
                                      ],
                                      updatedAt: new Date().toISOString(),
                                    },
                                  });
                                  setNewCreativeTitle('');
                                  setNewCreativeHook('');
                                }}
                                className="px-2 py-1 bg-slate-900 text-white rounded cursor-pointer shrink-0"
                              >
                                Add
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Scripts WhatsApp / SDR */}
                      <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
                        <div className="font-semibold text-slate-700">Scripts & Áudios</div>
                        {(selectedNode.dossier?.scripts ?? []).map((s) => (
                          <div
                            key={s.id}
                            className="p-2 bg-white border border-slate-200 rounded flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-medium text-slate-900 truncate">{s.title}</div>
                              <div className="text-[10.5px] text-slate-500 line-clamp-2">{s.content}</div>
                            </div>
                            {!isReadOnlyVariation && (
                              <div className="flex items-center gap-1 shrink-0">
                                {onOpenOrCreateLinkedSubfunnel && (() => {
                                  const existingChildId = funnel.subfunnelLinks?.[`script:${s.id}`];
                                  return (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenOrCreateLinkedSubfunnel(
                                          'script',
                                          s.id,
                                          s.title,
                                          funnel.id,
                                          existingChildId,
                                        )
                                      }
                                      title={existingChildId ? 'Abrir subfunil do script' : 'Criar subfunil do script'}
                                      className={`p-0.5 rounded cursor-pointer ${
                                        existingChildId ? 'text-indigo-700 bg-indigo-50' : 'text-slate-400 hover:text-indigo-700'
                                      }`}
                                    >
                                      <Layers className="w-3 h-3" />
                                    </button>
                                  );
                                })()}
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateNodeById(selectedNode.id, {
                                      dossierPatch: {
                                        scripts: (selectedNode.dossier?.scripts ?? []).filter(
                                          (x) => x.id !== s.id,
                                        ),
                                      },
                                    })
                                  }
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                        {!isReadOnlyVariation && (
                          <div className="flex flex-col gap-1">
                            <input
                              type="text"
                              value={newScriptTitle}
                              onChange={(e) => setNewScriptTitle(e.target.value)}
                              placeholder="Título do script..."
                              className="px-2 py-1 bg-white border border-slate-200 rounded"
                            />
                            <div className="flex gap-1">
                              <input
                                type="text"
                                value={newScriptBody}
                                onChange={(e) => setNewScriptBody(e.target.value)}
                                placeholder="Texto ou resumo do áudio..."
                                className="flex-1 px-2 py-1 bg-white border border-slate-200 rounded"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (!newScriptTitle.trim() || !newScriptBody.trim()) return;
                                  updateNodeById(selectedNode.id, {
                                    dossierPatch: {
                                      scripts: [
                                        ...(selectedNode.dossier?.scripts ?? []),
                                        {
                                          id: `sc-${Date.now()}`,
                                          channel: 'whatsapp',
                                          title: newScriptTitle.trim(),
                                          content: newScriptBody.trim(),
                                        },
                                      ],
                                    },
                                  });
                                  setNewScriptTitle('');
                                  setNewScriptBody('');
                                }}
                                className="px-2 py-1 bg-slate-900 text-white rounded cursor-pointer shrink-0"
                              >
                                Add
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Histórico de Testes */}
                      <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
                        <div className="font-semibold text-slate-700">Histórico de Testes</div>
                        {(selectedNode.dossier?.testHistory ?? []).map((th) => (
                          <div
                            key={th.id}
                            className="p-2 bg-white border border-slate-200 rounded flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span
                                className={`font-semibold mr-1 ${
                                  th.result === 'vencedor_b'
                                    ? 'text-emerald-700'
                                    : th.result === 'vencedor_a'
                                      ? 'text-blue-700'
                                      : th.result === 'empate'
                                        ? 'text-slate-600'
                                        : 'text-amber-700'
                                }`}
                              >
                                [{th.result === 'vencedor_b' ? 'Venceu B' : th.result === 'vencedor_a' ? 'Venceu A' : th.result === 'empate' ? 'Empate' : 'Em teste'}]
                              </span>
                              <span className="text-slate-800">{th.hypothesis}</span>
                            </div>
                            {!isReadOnlyVariation && (
                              <div className="flex items-center gap-1 shrink-0">
                                {onOpenOrCreateLinkedSubfunnel && (() => {
                                  const existingChildId = funnel.subfunnelLinks?.[`test:${th.id}`];
                                  return (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onOpenOrCreateLinkedSubfunnel(
                                          'test',
                                          th.id,
                                          th.hypothesis,
                                          funnel.id,
                                          existingChildId,
                                        )
                                      }
                                      title={existingChildId ? 'Abrir subfunil do teste' : 'Criar subfunil do teste'}
                                      className={`p-0.5 rounded cursor-pointer ${
                                        existingChildId ? 'text-indigo-700 bg-indigo-50' : 'text-slate-400 hover:text-indigo-700'
                                      }`}
                                    >
                                      <Layers className="w-3 h-3" />
                                    </button>
                                  );
                                })()}
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateNodeById(selectedNode.id, {
                                      dossierPatch: {
                                        testHistory: (selectedNode.dossier?.testHistory ?? []).filter(
                                          (x) => x.id !== th.id,
                                        ),
                                      },
                                    })
                                  }
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                        {!isReadOnlyVariation && (
                          <div className="flex gap-1">
                            <select
                              value={newTestResult}
                              onChange={(e) =>
                                setNewTestResult(
                                  e.target.value as 'vencedor_b' | 'vencedor_a' | 'empate' | 'em_teste',
                                )
                              }
                              className="px-1.5 py-1 bg-white border border-slate-200 rounded"
                            >
                              <option value="vencedor_b">Venceu B</option>
                              <option value="vencedor_a">Venceu A</option>
                              <option value="empate">Empate</option>
                              <option value="em_teste">Em teste</option>
                            </select>
                            <input
                              type="text"
                              value={newTestHyp}
                              onChange={(e) => setNewTestHyp(e.target.value)}
                              placeholder="Hipótese testada..."
                              className="flex-1 min-w-0 px-2 py-1 bg-white border border-slate-200 rounded"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                if (!newTestHyp.trim()) return;
                                updateNodeById(selectedNode.id, {
                                  dossierPatch: {
                                    testHistory: [
                                      ...(selectedNode.dossier?.testHistory ?? []),
                                      {
                                        id: `th-${Date.now()}`,
                                        hypothesis: newTestHyp.trim(),
                                        variantA: 'Controle A',
                                        variantB: 'Variação B',
                                        result: newTestResult,
                                        metricDelta: 'A registrar',
                                        decidedAt: new Date().toISOString().slice(0, 10),
                                      },
                                    ],
                                    updatedAt: new Date().toISOString(),
                                  },
                                });
                                setNewTestHyp('');
                              }}
                              className="px-2 py-1 bg-slate-900 text-white rounded cursor-pointer shrink-0"
                            >
                              Add
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
                    <span>Fonte conectada</span>
                    <span className="font-mono text-slate-700">{selectedNode.externalSource || 'manual'}</span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSimulateEvent(selectedNode.id, 'page_view', 100)}
                      className="w-full py-1.5 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5 text-blue-600" />
                      Disparar +100 Visitas via API
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSimulateEvent(
                          selectedNode.id,
                          'purchase',
                          selectedNode.metrics.avgTicket || 197,
                        )
                      }
                      className="w-full py-1.5 px-3 rounded-lg border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 text-emerald-700 font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Zap className="w-3.5 h-3.5" />
                      Registrar +1 Conversão via API
                    </button>
                  </div>
                </div>
              </div>
            )}

            {selectedEdge && (
              <div className="p-4 space-y-3.5 text-xs">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Rótulo da Transição</label>
                  <input
                    type="text"
                    value={selectedEdge.label ?? ''}
                    disabled={isReadOnlyVariation}
                    onChange={(e) => updateEdgeById(selectedEdge.id, { label: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-slate-900 focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Taxa de Passagem / Conversão (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={selectedEdge.conversionRate}
                    disabled={isReadOnlyVariation}
                    onChange={(e) =>
                      updateEdgeById(selectedEdge.id, {
                        conversionRate: Math.min(100, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg font-mono tabular-nums text-blue-600 font-semibold focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Tipo de Transição (Ação / Reação)
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'default', label: 'Padrão', cls: 'border-slate-200 text-slate-700 bg-slate-50' },
                        { id: 'positive', label: 'Sim / Positivo', cls: 'border-emerald-300 text-emerald-700 bg-emerald-50' },
                        { id: 'negative', label: 'Não / Negativo', cls: 'border-rose-300 text-rose-700 bg-rose-50' },
                        { id: 'recovery', label: 'Recuperação', cls: 'border-amber-300 text-amber-800 bg-amber-50' },
                      ] as const
                    ).map((opt) => {
                      const active = (selectedEdge.edgeKind ?? 'default') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={isReadOnlyVariation}
                          onClick={() => updateEdgeById(selectedEdge.id, { edgeKind: opt.id as EdgeKind })}
                          className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-all ${
                            active
                              ? `${opt.cls} ring-2 ring-blue-500/30 font-semibold`
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Port Anchor Override */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-medium text-slate-500 mb-1">Porta Origem</label>
                    <select
                      value={selectedEdge.sourcePort ?? 'auto'}
                      disabled={isReadOnlyVariation}
                      onChange={(e) =>
                        updateEdgeById(selectedEdge.id, {
                          sourcePort: e.target.value === 'auto' ? undefined : (e.target.value as EdgePort),
                        })
                      }
                      className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="auto">Automática</option>
                      <option value="right">Direita</option>
                      <option value="bottom">Baixo</option>
                      <option value="top">Topo</option>
                      <option value="left">Esquerda</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-medium text-slate-500 mb-1">Porta Destino</label>
                    <select
                      value={selectedEdge.targetPort ?? 'auto'}
                      disabled={isReadOnlyVariation}
                      onChange={(e) =>
                        updateEdgeById(selectedEdge.id, {
                          targetPort: e.target.value === 'auto' ? undefined : (e.target.value as EdgePort),
                        })
                      }
                      className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="auto">Automática</option>
                      <option value="left">Esquerda</option>
                      <option value="top">Topo</option>
                      <option value="bottom">Baixo</option>
                      <option value="right">Direita</option>
                    </select>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Volume que avançou</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatNumberBR(selectedEdge.volume)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Perda (Drop-off)</span>
                    <span className="font-mono font-semibold text-rose-600 tabular-nums">
                      {Number((100 - selectedEdge.conversionRate).toFixed(1))}%
                    </span>
                  </div>
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Draft vs. Published Diff Modal */}
      {publishModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-md p-5 space-y-4 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Publicar Versão ao Vivo
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {funnel.brandId ? `${brandMap.get(funnel.brandId) ?? 'Marca'} · ` : ''}
                  {funnel.companyId ? `${companyMap.get(funnel.companyId) ?? ''} · ` : ''}
                  Revise o que mudou antes de atualizar a versão publicada.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPublishModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {draftDiff ? (
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80 space-y-1.5 font-mono tabular-nums text-[11px]">
                <div className="font-sans font-semibold text-slate-800">
                  {draftDiff.totalChanges === 0
                    ? 'Nenhuma diferença em relação à versão publicada.'
                    : `${draftDiff.totalChanges} mudança(s) detectada(s)`}
                </div>
                {draftDiff.addedNodes.length > 0 && (
                  <div className="text-emerald-700">+ Nós: {draftDiff.addedNodes.join(', ')}</div>
                )}
                {draftDiff.removedNodes.length > 0 && (
                  <div className="text-rose-700">- Nós: {draftDiff.removedNodes.join(', ')}</div>
                )}
                {draftDiff.modifiedNodes.length > 0 && (
                  <div className="text-blue-700">~ Editados: {draftDiff.modifiedNodes.join(', ')}</div>
                )}
                {(draftDiff.addedEdgesCount > 0 || draftDiff.removedEdgesCount > 0) && (
                  <div className="text-slate-600">
                    Conexões: +{draftDiff.addedEdgesCount} / -{draftDiff.removedEdgesCount}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-[11px] text-blue-800">
                Este funil ainda não possui uma versão publicada. Publicar cria o marco inicial protegido.
              </div>
            )}

            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Nota de Publicação (Opcional)
              </label>
              <input
                type="text"
                value={publishNote}
                onChange={(e) => setPublishNote(e.target.value)}
                placeholder="Ex.: Nova oferta de order bump e script WhatsApp"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-600"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              {onDiscardDraft && funnel.publishedSnapshot ? (
                <button
                  type="button"
                  disabled={publishBusy}
                  onClick={async () => {
                    setPublishBusy(true);
                    try {
                      await onDiscardDraft();
                      setPublishModalOpen(false);
                    } finally {
                      setPublishBusy(false);
                    }
                  }}
                  className="px-3 py-1.5 text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-lg font-medium cursor-pointer"
                >
                  Descartar Rascunho
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPublishModalOpen(false)}
                  className="px-3 py-1.5 text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={publishBusy}
                  onClick={async () => {
                    if (!onPublishFunnel) return;
                    setPublishBusy(true);
                    try {
                      if (isDirty) {
                        await persistChanges(localNodes, localEdges, mode, true);
                      }
                      await onPublishFunnel(publishNote.trim() || undefined);
                      setPublishNote('');
                      setPublishModalOpen(false);
                    } finally {
                      setPublishBusy(false);
                    }
                  }}
                  className="px-3.5 py-1.5 text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg font-semibold cursor-pointer"
                >
                  {publishBusy ? 'Publicando...' : 'Confirmar Publicação'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <FunnelAssetsDrawer
        isOpen={assetsDrawerOpen}
        onClose={() => setAssetsDrawerOpen(false)}
        funnelId={funnel.id}
        funnelName={funnel.name}
        nodes={localNodes}
        assets={funnelAssets}
        onRefresh={reloadFunnelAssets}
        onOpenImportModal={onOpenImportModal}
      />

      {previewCardAsset && (
        <AssetPreviewModal
          asset={previewCardAsset}
          onClose={() => setPreviewCardAsset(null)}
        />
      )}

      <SaveBlockModal
        open={saveBlockModalOpen}
        nodesCount={selectedNodeIds.length > 0 ? selectedNodeIds.length : localNodes.length}
        edgesCount={
          (() => {
            const idSet = new Set(
              selectedNodeIds.length > 0 ? selectedNodeIds : localNodes.map((n) => n.id),
            );
            return localEdges.filter((e) => idSet.has(e.source) && idSet.has(e.target)).length;
          })()
        }
        onClose={() => setSaveBlockModalOpen(false)}
        onSave={(title, subtitle, tag) => {
          const pickedNodes =
            selectedNodeIds.length > 0
              ? localNodes.filter((n) => selectedNodeIds.includes(n.id))
              : localNodes;
          const block = buildCustomBlockFromSelection(title, subtitle, tag, pickedNodes, localEdges);
          if (block) {
            setCustomBlocks(saveCustomFunnelBlock(block));
            setPaletteTab('blocks');
            saveCustomBlockApi(block)
              .then(({ blocks }) => {
                setCustomBlocks(replaceCustomFunnelBlocksCache(blocks));
              })
              .catch((err) => {
                console.error('Erro ao salvar fluxo no servidor:', err);
              });
          }
          setSaveBlockModalOpen(false);
        }}
      />

      <ExecutionCenterDrawer
        open={executionCenterOpen}
        funnelId={funnel.id}
        funnelName={funnel.name}
        nodes={localNodes.map((n) => ({ id: n.id, label: n.label }))}
        selectedNodeId={selectedNode?.id ?? null}
        onClose={() => setExecutionCenterOpen(false)}
      />
    </div>
  );
}
