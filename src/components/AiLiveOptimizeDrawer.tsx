import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Gauge,
  Layers,
  Loader2,
  MessageSquareText,
  RotateCcw,
  Sparkles,
  Square,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  applyCanvasAiAuditApi,
  streamCanvasAiOptimizeApi,
  type CanvasAuditOperationClient,
  type CanvasAuditPlanClient,
} from '../lib/api';
import {
  expandZonesToFitNodes,
  findNonOverlappingNodePosition,
  resolveNodeRef,
} from '../shared/autoLayout';
import { getNodeDefaultDimensions, inferEdgeKind } from '../shared/funnelMath';
import { NODE_CATALOG, type Funnel, type FunnelNode, type NodeTypeId } from '../shared/types';

const QUICK_AUDIT_IDEAS = [
  {
    id: 'bottleneck',
    label: 'Achar maior gargalo',
    prompt: 'Identifique o maior gargalo de conversão do funil e proponha correções práticas e diretas.',
    icon: Target,
  },
  {
    id: 'recovery',
    label: 'Recuperar abandono',
    prompt: 'Avalie se faltam etapas de recuperação de checkout/Pix abandonado e WhatsApp e crie os cards necessários.',
    icon: RotateCcw,
  },
  {
    id: 'ticket',
    label: 'Aumentar ticket médio',
    prompt: 'Sugira e estruture oportunidades práticas de order bump, upsell ou downsell para aumentar o ticket médio.',
    icon: TrendingUp,
  },
  {
    id: 'conversion',
    label: 'Melhorar conversão',
    prompt: 'Revise os pontos de atrito entre tráfego, página principal e checkout para elevar a taxa global.',
    icon: Gauge,
  },
  {
    id: 'simplify',
    label: 'Simplificar estrutura',
    prompt: 'Revise o mapa e proponha melhorias de clareza, nomes de etapas, fases e conexões para facilitar leitura.',
    icon: Layers,
  },
  {
    id: 'copy',
    label: 'Revisar mensagens e CTAs',
    prompt: 'Melhore os títulos, condições e mensagens práticas de WhatsApp, páginas e próximos passos.',
    icon: MessageSquareText,
  },
] as const;

const OP_KIND_META: Record<
  CanvasAuditOperationClient['kind'],
  { label: string; badgeClass: string }
> = {
  add_node: {
    label: '+ Novo card',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30',
  },
  update_node: {
    label: 'Editar card',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-400/30',
  },
  add_edge: {
    label: '+ Nova seta',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-400/30',
  },
  update_edge: {
    label: 'Ajustar seta',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-400/30',
  },
  add_zone: {
    label: '+ Fase',
    badgeClass: 'bg-white/10 text-slate-200 border-white/20',
  },
};

interface AiLiveOptimizeDrawerProps {
  isOpen: boolean;
  funnel: Funnel;
  liveGraph?: {
    nodes: FunnelNode[];
    edges: Funnel['edges'];
    zones: Funnel['zones'];
  };
  autoStartSignal: number;
  onClose: () => void;
  onBeforeApply?: () => Promise<void>;
  onAutoOrganize?: () => void;
  onLivePreviewGraph: (next: {
    nodes: FunnelNode[];
    edges: Funnel['edges'];
    zones: Funnel['zones'];
    touchedNodeIds: string[];
  }) => void;
  onCommitFinalFunnel: (updatedFunnel: Funnel, message?: string) => void;
  onSwitchVersion?: (versionId: string) => Promise<void>;
}

function getOperationTargetNodeIds(op: CanvasAuditOperationClient, funnel: Funnel): string[] {
  const ids = new Set<string>();
  if (op.targetNodeId) ids.add(op.targetNodeId);
  if (op.connectFromNodeId) ids.add(op.connectFromNodeId);
  if (op.connectToNodeId) ids.add(op.connectToNodeId);
  if (op.edgeId) {
    const edge = funnel.edges.find((e) => e.id === op.edgeId);
    if (edge) {
      ids.add(edge.source);
      ids.add(edge.target);
    }
  }
  return Array.from(ids);
}

function applyClientPreviewOp(
  graph: { nodes: FunnelNode[]; edges: Funnel['edges']; zones: Funnel['zones'] },
  op: CanvasAuditOperationClient,
  createdIdMap?: Map<string, string>,
): {
  nodes: FunnelNode[];
  edges: Funnel['edges'];
  zones: Funnel['zones'];
  touchedNodeIds: string[];
} {
  const catalogMap = new Map(NODE_CATALOG.map((c) => [c.type, c]));
  const nextNodes: FunnelNode[] = JSON.parse(JSON.stringify(graph.nodes));
  const nextEdges: Funnel['edges'] = JSON.parse(JSON.stringify(graph.edges));
  const nextZones: NonNullable<Funnel['zones']> = JSON.parse(JSON.stringify(graph.zones ?? []));
  const touched: string[] = [];

  if (op.kind === 'add_zone' && op.label?.trim()) {
    const exists = nextZones.some((z) => z.label.toLowerCase() === op.label!.trim().toLowerCase());
    if (!exists) {
      const maxRight =
        nextZones.length > 0
          ? Math.max(...nextZones.map((z) => z.x + z.width))
          : nextNodes.length > 0
            ? Math.max(...nextNodes.map((n) => n.x + getNodeDefaultDimensions(n).width))
            : 40;
      nextZones.push({
        id: `zn-prev-${op.id}`,
        label: op.label.trim(),
        color: op.zoneColor ?? 'blue',
        x: maxRight + 32,
        y: nextZones[0]?.y ?? 80,
        width: 420,
        height: nextZones[0]?.height ?? 780,
      });
    }
  } else if (op.kind === 'update_node' && op.targetNodeId) {
    const target = resolveNodeRef(nextNodes, op.targetNodeId, createdIdMap);
    if (target) {
      if (op.label?.trim()) target.label = op.label.trim();
      if (op.subtitle !== undefined) target.subtitle = op.subtitle;
      if (op.nodeType && catalogMap.has(op.nodeType as NodeTypeId)) {
        const cat = catalogMap.get(op.nodeType as NodeTypeId)!;
        target.type = cat.type;
        target.category = cat.category;
      }
      if (op.exactMessage || op.owner || op.nextStep) {
        target.whatsappConfig = {
          exactMessage: op.exactMessage ?? target.whatsappConfig?.exactMessage ?? '',
          customerCondition: target.whatsappConfig?.customerCondition ?? '',
          owner: op.owner ?? target.whatsappConfig?.owner ?? 'Equipe Comercial',
          window24hActive: target.whatsappConfig?.window24hActive ?? true,
          followUpDeadlineHours: target.whatsappConfig?.followUpDeadlineHours ?? 2,
          nextStep: op.nextStep ?? target.whatsappConfig?.nextStep ?? '',
        };
      }
      if (op.phase || op.criteria || op.qaGate || (op.checklistAppend && op.checklistAppend.length > 0)) {
        const prevOps = target.opsRules ?? {};
        const mergedChecklist = Array.from(
          new Set([...(prevOps.checklist ?? []), ...(op.checklistAppend ?? [])]),
        );
        target.opsRules = {
          ...prevOps,
          phase: op.phase ?? prevOps.phase,
          criteria: op.criteria ?? prevOps.criteria,
          qaGate: op.qaGate ?? prevOps.qaGate,
          checklist: mergedChecklist.length > 0 ? mergedChecklist : prevOps.checklist,
        };
      }
      touched.push(target.id);
    }
  } else if (op.kind === 'add_node' && op.label?.trim()) {
    const resolvedType: NodeTypeId =
      op.nodeType && catalogMap.has(op.nodeType as NodeTypeId)
        ? (op.nodeType as NodeTypeId)
        : 'whatsapp_flow';
    const cat = catalogMap.get(resolvedType)!;
    const newId = `n-prev-${op.id}`;
    const anchor = resolveNodeRef(nextNodes, op.connectFromNodeId, createdIdMap);
    const dst = resolveNodeRef(nextNodes, op.connectToNodeId, createdIdMap);
    const resolvedEdgeKind =
      op.edgeKind ??
      (anchor ? inferEdgeKind(anchor.type, resolvedType) : undefined);

    const pos = findNonOverlappingNodePosition(
      nextNodes,
      { type: resolvedType, category: cat.category },
      {
        anchorNode: anchor,
        targetNode: dst,
        edgeKind: resolvedEdgeKind,
        phase: op.phase,
        zones: nextZones,
      },
    );

    const newNode: FunnelNode = {
      id: newId,
      type: resolvedType,
      category: cat.category,
      label: op.label.trim(),
      subtitle: op.subtitle,
      x: pos.x,
      y: pos.y,
      metrics: {
        visitors: 0,
        conversions: 0,
        conversionRate: cat.defaultConversionRate ?? 25,
        cost: 0,
        revenue: 0,
      },
      opsRules:
        op.phase || op.criteria || op.qaGate
          ? { phase: op.phase, criteria: op.criteria, qaGate: op.qaGate }
          : undefined,
    };
    nextNodes.push(newNode);
    touched.push(newId);

    if (createdIdMap) {
      if (op.id?.trim()) createdIdMap.set(op.id.trim(), newId);
      createdIdMap.set(newNode.label, newId);
    }

    if (anchor && anchor.id !== newId) {
      const existsIn = nextEdges.some((e) => e.source === anchor.id && e.target === newId);
      if (!existsIn) {
        nextEdges.push({
          id: `e-prev-in-${op.id}`,
          source: anchor.id,
          target: newId,
          label: op.edgeLabel ?? 'Sugestão IA',
          conversionRate: Number(op.edgeConversionRate ?? 25) || 0,
          volume: 0,
          edgeKind: op.edgeKind ?? inferEdgeKind(anchor.type, newNode.type),
        });
      }
    }

    if (dst && dst.id !== newId) {
      const existsOut = nextEdges.some((e) => e.source === newId && e.target === dst.id);
      if (!existsOut) {
        nextEdges.push({
          id: `e-prev-out-${op.id}`,
          source: newId,
          target: dst.id,
          label: 'Avança',
          conversionRate: 30,
          volume: 0,
          edgeKind: inferEdgeKind(newNode.type, dst.type),
        });
      }
    }
  } else if (op.kind === 'update_edge' && op.edgeId) {
    const edge = nextEdges.find((e) => e.id === op.edgeId);
    if (edge) {
      if (op.edgeLabel !== undefined) edge.label = op.edgeLabel;
      if (op.edgeKind) edge.edgeKind = op.edgeKind;
      if (op.edgeConversionRate !== undefined) edge.conversionRate = op.edgeConversionRate;
      touched.push(edge.source, edge.target);
    }
  } else if (op.kind === 'add_edge' && op.connectFromNodeId && op.connectToNodeId) {
    const src = resolveNodeRef(nextNodes, op.connectFromNodeId, createdIdMap);
    const dst = resolveNodeRef(nextNodes, op.connectToNodeId, createdIdMap);
    if (src && dst && src.id !== dst.id) {
      const exists = nextEdges.some((e) => e.source === src.id && e.target === dst.id);
      if (!exists) {
        nextEdges.push({
          id: `e-prev-${op.id}`,
          source: src.id,
          target: dst.id,
          label: op.edgeLabel,
          conversionRate: Number(op.edgeConversionRate ?? 25) || 0,
          volume: dst.metrics.visitors ?? 0,
          edgeKind: op.edgeKind ?? inferEdgeKind(src.type, dst.type),
        });
      }
      touched.push(src.id, dst.id);
    }
  }

  const fittedZones = expandZonesToFitNodes(nextNodes, nextZones);
  return { nodes: nextNodes, edges: nextEdges, zones: fittedZones, touchedNodeIds: touched };
}

export function AiLiveOptimizeDrawer({
  isOpen,
  funnel,
  liveGraph,
  autoStartSignal,
  onClose,
  onBeforeApply,
  onAutoOrganize,
  onLivePreviewGraph,
  onCommitFinalFunnel,
  onSwitchVersion,
}: AiLiveOptimizeDrawerProps) {
  const [focusGoal, setFocusGoal] = useState('');
  const [running, setRunning] = useState(false);
  const [applying, setApplying] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [statusLog, setStatusLog] = useState<string[]>([]);
  const [charsReceived, setCharsReceived] = useState(0);
  const [plan, setPlan] = useState<CanvasAuditPlanClient | null>(null);
  const [awaitingApproval, setAwaitingApproval] = useState(false);
  const [approvedOpIds, setApprovedOpIds] = useState<Set<string>>(new Set());
  const [appliedDoneCount, setAppliedDoneCount] = useState<number | null>(null);
  const [appliedWarnings, setAppliedWarnings] = useState<string[]>([]);
  const [animatedStepIdx, setAnimatedStepIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [previousVersionId, setPreviousVersionId] = useState<string | null>(null);
  const [appliedVersionId, setAppliedVersionId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const lastSignalRef = useRef<number>(0);

  const currentNodes = liveGraph?.nodes ?? funnel.nodes;
  const currentEdges = liveGraph?.edges ?? funnel.edges;
  const currentZones = liveGraph?.zones ?? funnel.zones;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => {
      setElapsedSec((prev) => Number((prev + 0.2).toFixed(1)));
    }, 200);
    return () => clearInterval(id);
  }, [running]);

  const highlightNodesOnCanvas = (nodeIds: string[]) => {
    onLivePreviewGraph({
      nodes: currentNodes,
      edges: currentEdges,
      zones: currentZones,
      touchedNodeIds: nodeIds,
    });
  };

  const handleRunAudit = async (overrideGoal?: string) => {
    const resolvedGoal = (overrideGoal ?? focusGoal).trim();
    if (overrideGoal !== undefined) {
      setFocusGoal(overrideGoal);
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setRunning(true);
    setApplying(false);
    setElapsedSec(0);
    setCharsReceived(0);
    setStatusLog(['Lendo funil principal e subfunis...']);
    setPlan(null);
    setAwaitingApproval(false);
    setApprovedOpIds(new Set());
    setAppliedDoneCount(null);
    setAppliedWarnings([]);
    setAnimatedStepIdx(0);
    setError(null);
    setPreviousVersionId(funnel.activeVersionId ?? funnel.versions?.slice(-1)[0]?.id ?? null);
    setAppliedVersionId(null);

    let completedPayload: {
      plan: CanvasAuditPlanClient;
      funnel: Funnel;
      appliedSteps: string[];
      touchedNodeIds: string[];
      awaitingApproval?: boolean;
    } | null = null;

    try {
      await streamCanvasAiOptimizeApi(
        funnel.id,
        { focusGoal: resolvedGoal || undefined, previewOnly: true },
        (ev) => {
          if (ev.type === 'status' && ev.message) {
            setStatusLog((prev) =>
              prev[prev.length - 1] === ev.message ? prev : [...prev.slice(-6), ev.message!],
            );
            if (ev.charsReceived) setCharsReceived(ev.charsReceived);
          } else if (ev.type === 'progress') {
            setCharsReceived(ev.charsReceived);
          } else if (ev.type === 'plan') {
            setPlan(ev.plan);
          } else if (ev.type === 'complete') {
            completedPayload = {
              plan: ev.plan,
              funnel: ev.funnel,
              appliedSteps: ev.appliedSteps,
              touchedNodeIds: ev.touchedNodeIds,
              awaitingApproval: ev.awaitingApproval,
            };
            setPlan(ev.plan);
          } else if (ev.type === 'error') {
            setError(ev.error);
          }
        },
        controller.signal,
      );

      if (completedPayload && !controller.signal.aborted) {
        const finalData = completedPayload as {
          plan: CanvasAuditPlanClient;
          funnel: Funnel;
          appliedSteps: string[];
          touchedNodeIds: string[];
          awaitingApproval?: boolean;
        };

        if (finalData.plan.operations.length > 0 && finalData.awaitingApproval !== false) {
          const allIds = finalData.plan.operations.map((o) => o.id);
          setApprovedOpIds(new Set(allIds));
          setAwaitingApproval(true);
          setStatusLog((prev) => [
            ...prev,
            `${allIds.length} ${allIds.length === 1 ? 'melhoria sugerida' : 'melhorias sugeridas'} — revise e aprove abaixo.`,
          ]);
          const initialHighlights = new Set<string>();
          for (const op of finalData.plan.operations) {
            for (const id of getOperationTargetNodeIds(op, funnel)) initialHighlights.add(id);
          }
          highlightNodesOnCanvas(Array.from(initialHighlights));
        } else {
          setAwaitingApproval(false);
          highlightNodesOnCanvas([]);
          setStatusLog((prev) => [...prev, 'Análise concluída sem alterações pendentes.']);
        }
      }
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') {
        setStatusLog((prev) => [...prev, 'Auditoria interrompida pelo usuário.']);
      } else {
        setError(err instanceof Error ? err.message : 'Falha na auditoria ao vivo.');
      }
    } finally {
      setRunning(false);
    }
  };

  const handleToggleOp = (opId: string) => {
    setApprovedOpIds((prev) => {
      const next = new Set(prev);
      if (next.has(opId)) next.delete(opId);
      else next.add(opId);
      return next;
    });
  };

  const handleApplyApproved = async () => {
    if (!plan || applying) return;
    const selectedOps = plan.operations.filter((op) => approvedOpIds.has(op.id));
    if (selectedOps.length === 0) return;

    setApplying(true);
    setError(null);
    setAppliedWarnings([]);
    setAnimatedStepIdx(0);
    setStatusLog((prev) => [
      ...prev.slice(-5),
      `Aplicando ${selectedOps.length} ${selectedOps.length === 1 ? 'melhoria aprovada' : 'melhorias aprovadas'}...`,
    ]);

    try {
      // Persist any unsaved manual drags first so the server applies ops on top of the latest positions
      if (onBeforeApply) {
        await onBeforeApply();
      }

      const saved = await applyCanvasAiAuditApi(funnel.id, {
        headline: plan.headline,
        overallReason: plan.overallReason,
        operations: selectedOps,
      });

      let previewGraph = {
        nodes: JSON.parse(JSON.stringify(currentNodes)) as FunnelNode[],
        edges: JSON.parse(JSON.stringify(currentEdges)) as Funnel['edges'],
        zones: JSON.parse(JSON.stringify(currentZones ?? [])) as Funnel['zones'],
      };
      const accumulatedTouched = new Set<string>();
      const createdIdMap = new Map<string, string>();

      for (let i = 0; i < selectedOps.length; i++) {
        const op = selectedOps[i];
        const stepped = applyClientPreviewOp(previewGraph, op, createdIdMap);
        previewGraph = {
          nodes: stepped.nodes,
          edges: stepped.edges,
          zones: stepped.zones,
        };
        for (const tid of stepped.touchedNodeIds) accumulatedTouched.add(tid);
        setAnimatedStepIdx(i + 1);
        onLivePreviewGraph({
          ...previewGraph,
          touchedNodeIds: Array.from(accumulatedTouched),
        });
        await new Promise((r) => setTimeout(r, 260));
      }

      setAwaitingApproval(false);
      setAppliedDoneCount(saved.appliedSteps.length);
      setAppliedWarnings(saved.warnings ?? []);
      setAppliedVersionId(saved.funnel.activeVersionId ?? null);
      setStatusLog((prev) => [
        ...prev.slice(-5),
        `Pronto! ${saved.appliedSteps.length} alterações salvas em nova versão.`,
      ]);
      onCommitFinalFunnel(
        saved.funnel,
        `IA aplicou ${saved.appliedSteps.length} ${saved.appliedSteps.length === 1 ? 'ajuste aprovado' : 'ajustes aprovados'} (nova versão salva).`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível aplicar as alterações.');
    } finally {
      setApplying(false);
    }
  };

  const handleDiscardPlan = () => {
    setAwaitingApproval(false);
    setPlan(null);
    setApprovedOpIds(new Set());
    setAppliedDoneCount(null);
    setAnimatedStepIdx(0);
    setStatusLog(['Sugestões descartadas. Nenhuma alteração foi feita no mapa.']);
    highlightNodesOnCanvas([]);
  };

  useEffect(() => {
    if (isOpen && autoStartSignal > 0 && autoStartSignal !== lastSignalRef.current) {
      lastSignalRef.current = autoStartSignal;
      handleRunAudit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, autoStartSignal]);

  if (!isOpen) return null;

  const versions = funnel.versions ?? [];
  const activeVersionIdx = versions.findIndex((v) => v.id === funnel.activeVersionId);
  const prevVersion = activeVersionIdx > 0 ? versions[activeVersionIdx - 1] : null;
  const nextVersion =
    activeVersionIdx >= 0 && activeVersionIdx < versions.length - 1
      ? versions[activeVersionIdx + 1]
      : null;

  const selectedCount = plan
    ? plan.operations.filter((op) => approvedOpIds.has(op.id)).length
    : 0;
  const allSelected = Boolean(plan && plan.operations.length > 0 && selectedCount === plan.operations.length);

  return (
    <aside className="w-[410px] max-w-[92vw] shrink-0 bg-[#09090B] border-l border-[#D4D4D8]/15 flex flex-col min-h-0 z-20 text-[#F4F4F5] shadow-2xl">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-[#D4D4D8]/15 flex items-center justify-between gap-2 bg-[#09090B]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#FFFFFF] text-[#09090B] flex items-center justify-center shrink-0 shadow-xs">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-semibold text-white truncate">
              Auditor &amp; Otimizador IA
            </h3>
            <p className="text-[11px] text-[#A1A1AA] truncate">
              Você revisa e aprova cada mudança antes de aplicar
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            abortRef.current?.abort();
            highlightNodesOnCanvas([]);
            onClose();
          }}
          className="p-1.5 text-[#A1A1AA] hover:text-white rounded-lg hover:bg-white/[0.08] cursor-pointer transition-colors"
          title="Fechar painel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Idea Buttons + Free-text Focus + Action */}
      <div className="p-3.5 border-b border-[#D4D4D8]/15 space-y-3 bg-[#09090B]">
        <div className="space-y-1.5">
          <div className="text-[10.5px] font-semibold uppercase tracking-wide text-[#A1A1AA]">
            Ideias rápidas
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {QUICK_AUDIT_IDEAS.map((idea) => {
              const Icon = idea.icon;
              const isActive = focusGoal.trim() === idea.prompt;
              return (
                <button
                  key={idea.id}
                  type="button"
                  disabled={running || applying}
                  onClick={() => void handleRunAudit(idea.prompt)}
                  className={`px-2.5 py-2 rounded-lg border text-left text-[11px] font-medium flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50 ${
                    isActive
                      ? 'bg-[#FFFFFF] text-[#09090B] border-white shadow-xs'
                      : 'bg-[#18181B] border-[#D4D4D8]/15 text-[#D4D4D8] hover:bg-[#27272A] hover:border-[#D4D4D8]/35 hover:text-white'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isActive ? 'text-[#09090B]' : 'text-[#A1A1AA]'
                    }`}
                  />
                  <span className="truncate">{idea.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-[#A1A1AA] mb-1">
            Ou peça algo específico
          </label>
          <input
            type="text"
            value={focusGoal}
            onChange={(e) => setFocusGoal(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !running && !applying) {
                void handleRunAudit();
              }
            }}
            placeholder="Ex: criar recuperação de Pix e revisar texto do VSL..."
            className="w-full px-3 py-2 text-xs bg-[#09090B] border border-[#D4D4D8]/20 rounded-lg text-white placeholder:text-[#71717A] focus:outline-none focus:border-white/40 transition-colors"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={running || applying}
            onClick={() => void handleRunAudit()}
            className="flex-1 px-3 py-2 text-xs font-semibold text-[#09090B] bg-white hover:bg-[#D4D4D8] disabled:opacity-60 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs transition-all"
          >
            {running ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Analisando ({elapsedSec}s)</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>{plan ? 'Gerar nova auditoria' : 'Analisar funil agora'}</span>
              </>
            )}
          </button>
          {running && (
            <button
              type="button"
              onClick={() => abortRef.current?.abort()}
              className="px-2.5 py-2 text-xs font-medium text-rose-200 bg-rose-500/15 border border-rose-400/30 hover:bg-rose-500/25 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
              title="Parar auditoria"
            >
              <Square className="w-3 h-3" />
              <span>Parar</span>
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Live Streaming Status Feed */}
        {statusLog.length > 0 && (
          <div className="space-y-1.5 pb-3 border-b border-[#D4D4D8]/15">
            <div className="flex items-center justify-between text-[11px] font-medium text-[#A1A1AA]">
              <span>Progresso</span>
              {charsReceived > 0 && (
                <span className="font-mono tabular-nums text-[#71717A]">
                  {charsReceived} bytes
                </span>
              )}
            </div>
            <div className="space-y-1">
              {statusLog.map((line, i) => {
                const isLast = i === statusLog.length - 1 && (running || applying);
                return (
                  <div key={`${i}-${line}`} className="flex items-start gap-2 text-xs text-[#D4D4D8]">
                    {isLast ? (
                      <Loader2 className="w-3.5 h-3.5 text-white animate-spin shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    )}
                    <span>{line}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {error && (
          <div className="px-3 py-2.5 rounded-lg bg-rose-500/10 border border-rose-400/30 text-xs text-rose-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Verdict Card */}
        {plan && (
          <div className="space-y-4">
            <div
              className={`rounded-lg border p-3.5 space-y-1.5 ${
                plan.verdict === 'already_optimal' && plan.operations.length === 0
                  ? 'border-emerald-400/30 bg-emerald-500/10'
                  : 'border-[#D4D4D8]/20 bg-[#18181B]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                {plan.verdict === 'already_optimal' && plan.operations.length === 0 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <Sparkles className="w-4 h-4 text-slate-300 shrink-0" />
                )}
                <span>{plan.headline}</span>
              </div>
              <p className="text-xs text-[#D4D4D8] leading-relaxed">{plan.overallReason}</p>
              {plan.operations.length === 0 && (
                <p className="text-[11px] font-medium text-emerald-300 pt-1">
                  Nenhum card foi alterado porque a estrutura já está bem resolvida.
                </p>
              )}
              {appliedDoneCount !== null && !awaitingApproval && (
                <div className="pt-1.5 space-y-2">
                  <p className="text-[11px] font-medium text-emerald-300">
                    Aplicado com sucesso: {appliedDoneCount}{' '}
                    {appliedDoneCount === 1 ? 'alteração salva' : 'alterações salvas'} no mapa.
                  </p>
                  {appliedWarnings.length > 0 && (
                    <div className="rounded-lg bg-amber-500/10 border border-amber-400/30 p-2 space-y-1 text-[11px] text-amber-200">
                      <div className="font-semibold flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>Pontos para revisar manualmente:</span>
                      </div>
                      {appliedWarnings.map((w, i) => (
                        <div key={i} className="leading-snug">
                          • {w}
                        </div>
                      ))}
                    </div>
                  )}
                  {onAutoOrganize && (
                    <button
                      type="button"
                      onClick={onAutoOrganize}
                      className="w-full px-3 py-1.5 text-[11px] font-semibold text-white bg-[#27272A] hover:bg-[#3F3F46] border border-white/15 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      <span>Reorganizar mapa automaticamente</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Reviewable Approval List OR Applied List */}
            {plan.operations.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-white">
                    {awaitingApproval
                      ? `Propostas para aprovar (${selectedCount}/${plan.operations.length})`
                      : `Alterações aplicadas (${Math.min(animatedStepIdx, selectedCount)}/${selectedCount || plan.operations.length})`}
                  </div>
                  {awaitingApproval && (
                    <button
                      type="button"
                      onClick={() => {
                        if (allSelected) {
                          setApprovedOpIds(new Set());
                        } else {
                          setApprovedOpIds(new Set(plan.operations.map((o) => o.id)));
                        }
                      }}
                      className="text-[11px] font-medium text-slate-300 hover:text-white underline cursor-pointer"
                    >
                      {allSelected ? 'Desmarcar tudo' : 'Aprovar tudo'}
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {plan.operations.map((op, idx) => {
                    const checked = approvedOpIds.has(op.id);
                    const meta = OP_KIND_META[op.kind] ?? OP_KIND_META.update_node;
                    const done = !awaitingApproval && appliedDoneCount !== null && checked && idx < plan.operations.length;
                    const isAnimating = applying && checked && idx === animatedStepIdx - 1;
                    const targetIds = getOperationTargetNodeIds(op, funnel);

                    return (
                      <div
                        key={op.id}
                        onMouseEnter={() => {
                          if (targetIds.length > 0) highlightNodesOnCanvas(targetIds);
                        }}
                        onMouseLeave={() => {
                          if (awaitingApproval) {
                            const all = new Set<string>();
                            for (const item of plan.operations) {
                              if (approvedOpIds.has(item.id)) {
                                for (const id of getOperationTargetNodeIds(item, funnel)) all.add(id);
                              }
                            }
                            highlightNodesOnCanvas(Array.from(all));
                          }
                        }}
                        onClick={() => {
                          if (awaitingApproval && !applying) handleToggleOp(op.id);
                        }}
                        className={`rounded-lg border p-2.5 space-y-1.5 transition-all ${
                          awaitingApproval ? 'cursor-pointer' : ''
                        } ${
                          checked
                            ? 'bg-[#18181B] border-[#D4D4D8]/35'
                            : 'bg-[#09090B]/70 border-white/[0.06] opacity-55'
                        } ${isAnimating ? 'ring-1 ring-white' : ''}`}
                      >
                        <div className="flex items-start gap-2">
                          {awaitingApproval ? (
                            <span
                              className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                                checked
                                  ? 'bg-white border-white text-[#09090B]'
                                  : 'bg-[#09090B] border-white/25 text-transparent'
                              }`}
                            >
                              <Check className="w-3 h-3 stroke-[3]" />
                            </span>
                          ) : done ? (
                            <CheckCircle2 className="mt-0.5 w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <span className="mt-0.5 w-4 h-4 rounded border border-white/15 shrink-0" />
                          )}

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span
                                className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded border ${meta.badgeClass}`}
                              >
                                {meta.label}
                              </span>
                              <span className="text-[10.5px] font-medium text-[#A1A1AA] shrink-0">
                                {awaitingApproval
                                  ? checked
                                    ? 'Aprovado'
                                    : 'Ignorar'
                                  : done
                                    ? 'Aplicado'
                                    : 'Ignorado'}
                              </span>
                            </div>

                            <div className="text-xs font-semibold text-white leading-snug">
                              {op.label || op.edgeLabel || op.targetNodeId || meta.label}
                            </div>

                            {op.subtitle && (
                              <div className="text-[11px] text-[#A1A1AA] leading-snug">
                                {op.subtitle}
                              </div>
                            )}

                            {op.exactMessage && (
                              <div className="text-[11px] text-emerald-200/90 bg-[#09090B] border border-white/[0.06] rounded px-2 py-1 leading-snug">
                                &ldquo;{op.exactMessage}&rdquo;
                              </div>
                            )}

                            {(op.kind === 'add_node' || op.kind === 'add_edge') && (() => {
                              const resolveHintLabel = (ref?: string) => {
                                if (!ref) return null;
                                const existing = resolveNodeRef(currentNodes, ref);
                                if (existing) return existing.label;
                                const earlierOp = plan.operations.find(
                                  (cand) => cand.id === ref && cand.kind === 'add_node',
                                );
                                if (earlierOp?.label) return `${earlierOp.label} (novo)`;
                                return ref;
                              };
                              const fromLabel = resolveHintLabel(op.connectFromNodeId);
                              const toLabel = resolveHintLabel(op.connectToNodeId);
                              if (!fromLabel && !toLabel) {
                                return (
                                  <div className="text-[10.5px] text-amber-300 flex items-center gap-1">
                                    <AlertTriangle className="w-3 h-3 shrink-0" />
                                    <span>Sem conexão definida — revise antes de aplicar</span>
                                  </div>
                                );
                              }
                              return (
                                <div className="text-[10.5px] text-[#A1A1AA] truncate">
                                  {fromLabel && (
                                    <span>
                                      De: <span className="text-[#E4E4E7]">{fromLabel}</span>
                                    </span>
                                  )}
                                  {fromLabel && toLabel && <span className="mx-1.5">·</span>}
                                  {toLabel && (
                                    <span>
                                      Para: <span className="text-[#E4E4E7]">{toLabel}</span>
                                    </span>
                                  )}
                                </div>
                              );
                            })()}

                            <p className="text-[11px] text-[#A1A1AA] leading-relaxed">
                              <span className="font-medium text-[#F4F4F5]">Por quê:</span> {op.reason}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quick Version Back / Forward inside Drawer */}
            {onSwitchVersion && versions.length > 1 && (
              <div className="pt-2 flex items-center justify-between gap-2 border-t border-[#D4D4D8]/15">
                <button
                  type="button"
                  disabled={!prevVersion && !previousVersionId}
                  onClick={() => {
                    const target = prevVersion?.id ?? previousVersionId;
                    if (target) onSwitchVersion(target);
                  }}
                  className="px-2.5 py-1.5 text-xs font-medium text-[#D4D4D8] bg-[#18181B] border border-[#D4D4D8]/20 hover:bg-[#27272A] disabled:opacity-40 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Desfazer versão</span>
                </button>
                <div className="flex items-center gap-1">
                  {prevVersion && (
                    <button
                      type="button"
                      onClick={() => onSwitchVersion(prevVersion.id)}
                      className="p-1.5 text-[#D4D4D8] bg-[#18181B] hover:bg-[#27272A] rounded-md border border-[#D4D4D8]/20 cursor-pointer"
                      title={`Voltar para ${prevVersion.label}`}
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {(nextVersion || appliedVersionId) && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = nextVersion?.id ?? appliedVersionId;
                        if (target) onSwitchVersion(target);
                      }}
                      className="p-1.5 text-[#D4D4D8] bg-[#18181B] hover:bg-[#27272A] rounded-md border border-[#D4D4D8]/20 cursor-pointer"
                      title="Avançar para versão mais nova"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Phase-by-phase "Porquês" */}
            {plan.phaseReviews.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#D4D4D8]/15">
                <div className="text-xs font-semibold text-white">
                  Parecer por fase
                </div>
                <div className="divide-y divide-white/[0.08] border border-[#D4D4D8]/15 rounded-lg bg-[#18181B]">
                  {plan.phaseReviews.map((pr, idx) => (
                    <div key={`${pr.phase}-${idx}`} className="p-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{pr.phase}</span>
                        <span
                          className={`text-[11px] font-medium ${
                            pr.status === 'solid' ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {pr.status === 'solid' ? 'Ok' : 'Atenção'}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-[#A1A1AA] leading-relaxed">{pr.why}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sticky Approval Action Footer */}
      {awaitingApproval && plan && plan.operations.length > 0 && (
        <div className="p-3 border-t border-[#D4D4D8]/20 bg-[#09090B] flex items-center gap-2">
          <button
            type="button"
            disabled={applying}
            onClick={handleDiscardPlan}
            className="px-3 py-2 text-xs font-medium text-[#D4D4D8] bg-[#18181B] border border-[#D4D4D8]/20 hover:bg-[#27272A] disabled:opacity-50 rounded-lg cursor-pointer transition-colors"
          >
            Descartar
          </button>
          <button
            type="button"
            disabled={applying || selectedCount === 0}
            onClick={() => void handleApplyApproved()}
            className="flex-1 px-3 py-2 text-xs font-semibold text-[#09090B] bg-white hover:bg-[#D4D4D8] disabled:opacity-45 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-xs"
          >
            {applying ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Aplicando...</span>
              </>
            ) : (
              <>
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>
                  Aplicar {selectedCount}{' '}
                  {selectedCount === 1 ? 'aprovada' : 'aprovadas'}
                </span>
              </>
            )}
          </button>
        </div>
      )}
    </aside>
  );
}
