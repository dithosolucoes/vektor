import type { PrismaClient } from '@prisma/client';
import type {
  EdgeKind,
  EdgePort,
  Funnel,
  FunnelCategory,
  FunnelDocumentRecord,
  FunnelEdge,
  FunnelEventRecord,
  FunnelInterfacePort,
  FunnelMetricSyncMode,
  FunnelMode,
  FunnelNode,
  FunnelOwnerEntityType,
  FunnelStatus,
  FunnelVariation,
  FunnelVersionRecord,
  FunnelZone,
  LeadClassification,
  LeadMessageEntry,
  LeadStageStatus,
  NodeCategory,
  NodeOpsRules,
  NodeSubflow,
  NodeTypeId,
  SubfunnelRelationMode,
} from '../shared/types.ts';

export function mapPrismaFunnelToDomain(row: {
  id: string;
  name: string;
  description: string;
  category: string;
  status: string;
  mode: string;
  currency: string;
  companyId?: string | null;
  brandId?: string | null;
  parentFunnelId?: string | null;
  ownerEntityType?: string | null;
  ownerEntityId?: string | null;
  ownerEntityLabel?: string | null;
  isSubfunnel?: boolean | null;
  interfacePorts?: unknown;
  metricSyncMode?: string | null;
  subfunnelLinks?: unknown;
  zones?: unknown;
  ownerRoster?: unknown;
  documents?: unknown;
  versions?: unknown;
  activeVersionId?: string | null;
  createdAt: Date;
  updatedAt: Date;
  nodes: Array<{
    id: string;
    type: string;
    category: string;
    label: string;
    subtitle: string | null;
    url: string | null;
    x: number;
    y: number;
    visitors: number;
    conversions: number;
    conversionRate: number;
    cost: number;
    revenue: number;
    avgTicket: number | null;
    openRate: number | null;
    clickRate: number | null;
    deliveryRate: number | null;
    bounceRate: number | null;
    optOutRate: number | null;
    externalSource: string | null;
    exactMessage: string | null;
    customerCondition: string | null;
    owner: string | null;
    window24hActive: boolean | null;
    followUpDeadlineHours: number | null;
    nextStep: string | null;
    utmSource: string | null;
    utmCampaign: string | null;
    cpc: number | null;
    ctr: number | null;
    emailSubject: string | null;
    delayHours: number | null;
    showRate: number | null;
    callDurationMin: number | null;
    webhookEndpoint: string | null;
    splitRatioA: number | null;
    conditionExpr: string | null;
    opsRules?: unknown;
    subflow?: unknown;
    productId?: string | null;
    childFunnelId?: string | null;
    childFunnelRelation?: string | null;
    childFunnelSyncMode?: string | null;
  }>;
  edges: Array<{
    id: string;
    source: string;
    target: string;
    label: string | null;
    conversionRate: number;
    volume: number;
    splitWeight: number | null;
    sourcePort: string | null;
    targetPort: string | null;
    edgeKind: string | null;
  }>;
  leads: Array<{
    id: string;
    funnelId: string;
    currentNodeId: string;
    name: string;
    phone: string;
    email: string;
    stageStatus: string;
    classification: string;
    owner: string;
    utmSource: string | null;
    utmCampaign: string | null;
    lastMessage: string | null;
    messages?: Array<{
      id: string;
      direction: string;
      text: string;
      sender: string;
      channel: string;
      templateName: string | null;
      createdAt: Date;
    }>;
    whatsappWindowExpiresAt: Date | null;
    nextFollowUpAt: Date | null;
    nextStep: string;
    dealValue: number;
    source: string;
    createdAt: Date;
    updatedAt: Date;
  }>;
  variations: Array<{
    id: string;
    funnelId: string;
    name: string;
    hypothesis: string;
    bottleneckDetected: string;
    isActive: boolean;
    source: string;
    expectedLiftPct: number;
    projectedRevenueDelta: number;
    projectedConversionRate: number;
    changesSummary: unknown;
    nodesSnapshot: unknown;
    edgesSnapshot: unknown;
    createdAt: Date;
  }>;
  events: Array<{
    id: string;
    funnelId: string;
    nodeId: string;
    leadId: string | null;
    sessionId: string | null;
    eventType: string;
    value: number;
    quantity: number;
    source: string;
    utmSource: string | null;
    utmCampaign: string | null;
    createdAt: Date;
  }>;
}): Funnel {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    category: row.category as FunnelCategory,
    status: row.status as FunnelStatus,
    mode: row.mode as FunnelMode,
    currency: (row.currency === 'USD' ? 'USD' : 'BRL') as 'BRL' | 'USD',
    companyId: row.companyId ?? undefined,
    brandId: row.brandId ?? undefined,
    parentFunnelId: row.parentFunnelId ?? undefined,
    ownerEntityType: (row.ownerEntityType as FunnelOwnerEntityType | null) ?? undefined,
    ownerEntityId: row.ownerEntityId ?? undefined,
    ownerEntityLabel: row.ownerEntityLabel ?? undefined,
    isSubfunnel: Boolean(row.isSubfunnel),
    interfacePorts: Array.isArray(row.interfacePorts)
      ? (row.interfacePorts as FunnelInterfacePort[])
      : undefined,
    metricSyncMode: (row.metricSyncMode as FunnelMetricSyncMode | null) ?? undefined,
    subfunnelLinks:
      row.subfunnelLinks && typeof row.subfunnelLinks === 'object' && !Array.isArray(row.subfunnelLinks)
        ? (row.subfunnelLinks as Record<string, string>)
        : undefined,
    zones: Array.isArray(row.zones) ? (row.zones as FunnelZone[]) : undefined,
    ownerRoster: Array.isArray(row.ownerRoster) ? (row.ownerRoster as string[]) : undefined,
    documents: Array.isArray(row.documents) ? (row.documents as FunnelDocumentRecord[]) : undefined,
    versions: Array.isArray(row.versions) ? (row.versions as FunnelVersionRecord[]) : undefined,
    activeVersionId: row.activeVersionId ?? undefined,
    nodes: row.nodes.map((n) => ({
      id: n.id,
      type: n.type as NodeTypeId,
      category: n.category as NodeCategory,
      label: n.label,
      subtitle: n.subtitle ?? undefined,
      url: n.url ?? undefined,
      x: n.x,
      y: n.y,
      externalSource: n.externalSource ?? undefined,
      metrics: {
        visitors: n.visitors,
        conversions: n.conversions,
        conversionRate: n.conversionRate,
        cost: n.cost,
        revenue: n.revenue,
        avgTicket: n.avgTicket ?? undefined,
        openRate: n.openRate ?? undefined,
        clickRate: n.clickRate ?? undefined,
        deliveryRate: n.deliveryRate ?? undefined,
        bounceRate: n.bounceRate ?? undefined,
        optOutRate: n.optOutRate ?? undefined,
      },
      whatsappConfig:
        n.exactMessage || n.owner || n.customerCondition
          ? {
              exactMessage: n.exactMessage ?? '',
              customerCondition: n.customerCondition ?? '',
              owner: n.owner ?? 'Equipe Comercial',
              window24hActive: n.window24hActive ?? true,
              followUpDeadlineHours: n.followUpDeadlineHours ?? 2,
              nextStep: n.nextStep ?? '',
            }
          : undefined,
      trafficConfig:
        n.utmSource || n.utmCampaign || n.cpc !== null || n.ctr !== null
          ? {
              utmSource: n.utmSource ?? undefined,
              utmCampaign: n.utmCampaign ?? undefined,
              cpc: n.cpc ?? undefined,
              ctr: n.ctr ?? undefined,
            }
          : undefined,
      themeConfig:
        n.emailSubject !== null ||
        n.delayHours !== null ||
        n.showRate !== null ||
        n.callDurationMin !== null ||
        n.webhookEndpoint !== null ||
        n.splitRatioA !== null ||
        n.conditionExpr !== null
          ? {
              emailSubject: n.emailSubject ?? undefined,
              delayHours: n.delayHours ?? undefined,
              showRate: n.showRate ?? undefined,
              callDurationMin: n.callDurationMin ?? undefined,
              webhookEndpoint: n.webhookEndpoint ?? undefined,
              splitRatioA: n.splitRatioA ?? undefined,
              conditionExpr: n.conditionExpr ?? undefined,
            }
          : undefined,
      opsRules: n.opsRules && typeof n.opsRules === 'object' ? (n.opsRules as NodeOpsRules) : undefined,
      subflow: n.subflow && typeof n.subflow === 'object' ? (n.subflow as NodeSubflow) : undefined,
      productId: n.productId ?? undefined,
      childFunnelId: n.childFunnelId ?? undefined,
      childFunnelRelation: (n.childFunnelRelation as SubfunnelRelationMode | null) ?? undefined,
      childFunnelSyncMode: (n.childFunnelSyncMode as FunnelMetricSyncMode | null) ?? undefined,
    })),
    edges: row.edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: e.label ?? undefined,
      conversionRate: e.conversionRate,
      volume: e.volume,
      splitWeight: e.splitWeight ?? undefined,
      sourcePort: (e.sourcePort as EdgePort | null) ?? undefined,
      targetPort: (e.targetPort as EdgePort | null) ?? undefined,
      edgeKind: (e.edgeKind as EdgeKind | null) ?? undefined,
    })),
    leads: row.leads.map((l) => ({
      id: l.id,
      funnelId: l.funnelId,
      currentNodeId: l.currentNodeId,
      name: l.name,
      phone: l.phone,
      email: l.email,
      stageStatus: l.stageStatus as LeadStageStatus,
      classification: l.classification as LeadClassification,
      owner: l.owner,
      utmSource: l.utmSource ?? undefined,
      utmCampaign: l.utmCampaign ?? undefined,
      lastMessage: l.lastMessage ?? undefined,
      messages: Array.isArray(l.messages)
        ? l.messages.map((m) => ({
            id: m.id,
            direction: m.direction as LeadMessageEntry['direction'],
            text: m.text,
            sender: m.sender,
            channel: m.channel as LeadMessageEntry['channel'],
            templateName: m.templateName ?? undefined,
            createdAt: m.createdAt.toISOString(),
          }))
        : undefined,
      whatsappWindowExpiresAt: l.whatsappWindowExpiresAt ? l.whatsappWindowExpiresAt.toISOString() : null,
      nextFollowUpAt: l.nextFollowUpAt ? l.nextFollowUpAt.toISOString() : null,
      nextStep: l.nextStep,
      dealValue: l.dealValue,
      source: l.source,
      createdAt: l.createdAt.toISOString(),
      updatedAt: l.updatedAt.toISOString(),
    })),
    variations: row.variations.map((v) => ({
      id: v.id,
      funnelId: v.funnelId,
      name: v.name,
      hypothesis: v.hypothesis,
      bottleneckDetected: v.bottleneckDetected,
      isActive: v.isActive,
      source: v.source as FunnelVariation['source'],
      expectedLiftPct: v.expectedLiftPct,
      projectedRevenueDelta: v.projectedRevenueDelta,
      projectedConversionRate: v.projectedConversionRate,
      changesSummary: Array.isArray(v.changesSummary) ? (v.changesSummary as string[]) : [],
      nodes: Array.isArray(v.nodesSnapshot) ? (v.nodesSnapshot as FunnelNode[]) : [],
      edges: Array.isArray(v.edgesSnapshot) ? (v.edgesSnapshot as FunnelEdge[]) : [],
      createdAt: v.createdAt.toISOString(),
    })),
    recentEvents: row.events.map((ev) => ({
      id: ev.id,
      funnelId: ev.funnelId,
      nodeId: ev.nodeId,
      leadId: ev.leadId ?? undefined,
      sessionId: ev.sessionId ?? undefined,
      eventType: ev.eventType as FunnelEventRecord['eventType'],
      value: ev.value,
      quantity: ev.quantity,
      source: ev.source,
      utmSource: ev.utmSource ?? undefined,
      utmCampaign: ev.utmCampaign ?? undefined,
      createdAt: ev.createdAt.toISOString(),
    })),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function saveFunnelWithPrisma(prisma: PrismaClient, funnel: Funnel): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.funnel.upsert({
      where: { id: funnel.id },
      create: {
        id: funnel.id,
        name: funnel.name,
        description: funnel.description,
        category: funnel.category,
        status: funnel.status,
        mode: funnel.mode,
        currency: funnel.currency,
        companyId: funnel.companyId ?? null,
        brandId: funnel.brandId ?? null,
        parentFunnelId: funnel.parentFunnelId ?? null,
        ownerEntityType: funnel.ownerEntityType ?? null,
        ownerEntityId: funnel.ownerEntityId ?? null,
        ownerEntityLabel: funnel.ownerEntityLabel ?? null,
        isSubfunnel: Boolean(funnel.isSubfunnel),
        interfacePorts: (funnel.interfacePorts ?? null) as unknown as object,
        metricSyncMode: funnel.metricSyncMode ?? null,
        subfunnelLinks: (funnel.subfunnelLinks ?? null) as unknown as object,
        zones: (funnel.zones ?? null) as unknown as object,
        ownerRoster: (funnel.ownerRoster ?? null) as unknown as object,
        documents: (funnel.documents ?? null) as unknown as object,
        versions: (funnel.versions ?? null) as unknown as object,
        activeVersionId: funnel.activeVersionId ?? null,
        createdAt: new Date(funnel.createdAt),
        updatedAt: new Date(funnel.updatedAt),
      },
      update: {
        name: funnel.name,
        description: funnel.description,
        category: funnel.category,
        status: funnel.status,
        mode: funnel.mode,
        currency: funnel.currency,
        companyId: funnel.companyId ?? null,
        brandId: funnel.brandId ?? null,
        parentFunnelId: funnel.parentFunnelId ?? null,
        ownerEntityType: funnel.ownerEntityType ?? null,
        ownerEntityId: funnel.ownerEntityId ?? null,
        ownerEntityLabel: funnel.ownerEntityLabel ?? null,
        isSubfunnel: Boolean(funnel.isSubfunnel),
        interfacePorts: (funnel.interfacePorts ?? null) as unknown as object,
        metricSyncMode: funnel.metricSyncMode ?? null,
        subfunnelLinks: (funnel.subfunnelLinks ?? null) as unknown as object,
        zones: (funnel.zones ?? null) as unknown as object,
        ownerRoster: (funnel.ownerRoster ?? null) as unknown as object,
        documents: (funnel.documents ?? null) as unknown as object,
        versions: (funnel.versions ?? null) as unknown as object,
        activeVersionId: funnel.activeVersionId ?? null,
        updatedAt: new Date(funnel.updatedAt),
      },
    });

    await tx.funnelNode.deleteMany({ where: { funnelId: funnel.id } });
    if (funnel.nodes.length > 0) {
      await tx.funnelNode.createMany({
        data: funnel.nodes.map((n) => ({
          id: `${funnel.id}::${n.id}`,
          funnelId: funnel.id,
          type: n.type,
          category: n.category,
          label: n.label,
          subtitle: n.subtitle ?? null,
          url: n.url ?? null,
          x: n.x,
          y: n.y,
          visitors: n.metrics.visitors,
          conversions: n.metrics.conversions,
          conversionRate: n.metrics.conversionRate,
          cost: n.metrics.cost,
          revenue: n.metrics.revenue,
          avgTicket: n.metrics.avgTicket ?? null,
          openRate: n.metrics.openRate ?? null,
          clickRate: n.metrics.clickRate ?? null,
          deliveryRate: n.metrics.deliveryRate ?? null,
          bounceRate: n.metrics.bounceRate ?? null,
          optOutRate: n.metrics.optOutRate ?? null,
          externalSource: n.externalSource ?? null,
          exactMessage: n.whatsappConfig?.exactMessage ?? null,
          customerCondition: n.whatsappConfig?.customerCondition ?? null,
          owner: n.whatsappConfig?.owner ?? null,
          window24hActive: n.whatsappConfig?.window24hActive ?? null,
          followUpDeadlineHours: n.whatsappConfig?.followUpDeadlineHours ?? null,
          nextStep: n.whatsappConfig?.nextStep ?? null,
          utmSource: n.trafficConfig?.utmSource ?? null,
          utmCampaign: n.trafficConfig?.utmCampaign ?? null,
          cpc: n.trafficConfig?.cpc ?? null,
          ctr: n.trafficConfig?.ctr ?? null,
          emailSubject: n.themeConfig?.emailSubject ?? null,
          delayHours: n.themeConfig?.delayHours ?? null,
          showRate: n.themeConfig?.showRate ?? null,
          callDurationMin: n.themeConfig?.callDurationMin ?? null,
          webhookEndpoint: n.themeConfig?.webhookEndpoint ?? null,
          splitRatioA: n.themeConfig?.splitRatioA ?? null,
          conditionExpr: n.themeConfig?.conditionExpr ?? null,
          opsRules: (n.opsRules ?? null) as unknown as object,
          subflow: (n.subflow ?? null) as unknown as object,
          productId: n.productId ?? null,
          childFunnelId: n.childFunnelId ?? null,
          childFunnelRelation: n.childFunnelRelation ?? null,
          childFunnelSyncMode: n.childFunnelSyncMode ?? null,
        })),
      });
    }

    await tx.funnelEdge.deleteMany({ where: { funnelId: funnel.id } });
    if (funnel.edges.length > 0) {
      await tx.funnelEdge.createMany({
        data: funnel.edges.map((e) => ({
          id: `${funnel.id}::${e.id}`,
          funnelId: funnel.id,
          source: e.source,
          target: e.target,
          label: e.label ?? null,
          conversionRate: e.conversionRate,
          volume: e.volume,
          splitWeight: e.splitWeight ?? null,
          sourcePort: e.sourcePort ?? null,
          targetPort: e.targetPort ?? null,
          edgeKind: e.edgeKind ?? null,
        })),
      });
    }

    await tx.leadRecord.deleteMany({ where: { funnelId: funnel.id } });
    if (funnel.leads.length > 0) {
      await tx.leadRecord.createMany({
        data: funnel.leads.map((l) => ({
          id: l.id,
          funnelId: funnel.id,
          currentNodeId: l.currentNodeId,
          name: l.name,
          phone: l.phone,
          email: l.email,
          stageStatus: l.stageStatus,
          classification: l.classification,
          owner: l.owner,
          utmSource: l.utmSource ?? null,
          utmCampaign: l.utmCampaign ?? null,
          lastMessage: l.lastMessage ?? null,
          whatsappWindowExpiresAt: l.whatsappWindowExpiresAt
            ? new Date(l.whatsappWindowExpiresAt)
            : null,
          nextFollowUpAt: l.nextFollowUpAt ? new Date(l.nextFollowUpAt) : null,
          nextStep: l.nextStep,
          dealValue: l.dealValue,
          source: l.source,
          createdAt: new Date(l.createdAt),
          updatedAt: new Date(l.updatedAt),
        })),
      });

      const messageRows = funnel.leads.flatMap((l) =>
        (l.messages ?? []).map((m) => ({
          id: m.id,
          leadId: l.id,
          direction: m.direction,
          text: m.text,
          sender: m.sender,
          channel: m.channel,
          templateName: m.templateName ?? null,
          createdAt: new Date(m.createdAt),
        })),
      );
      if (messageRows.length > 0) {
        await tx.leadMessage.createMany({ data: messageRows });
      }
    }

    await tx.funnelVariation.deleteMany({ where: { funnelId: funnel.id } });
    if (funnel.variations.length > 0) {
      await tx.funnelVariation.createMany({
        data: funnel.variations.map((v) => ({
          id: v.id,
          funnelId: funnel.id,
          name: v.name,
          hypothesis: v.hypothesis,
          bottleneckDetected: v.bottleneckDetected,
          isActive: v.isActive,
          source: v.source,
          expectedLiftPct: v.expectedLiftPct,
          projectedRevenueDelta: v.projectedRevenueDelta,
          projectedConversionRate: v.projectedConversionRate,
          changesSummary: v.changesSummary,
          nodesSnapshot: v.nodes as unknown as object,
          edgesSnapshot: v.edges as unknown as object,
          createdAt: new Date(v.createdAt),
        })),
      });
    }

    if (funnel.recentEvents && funnel.recentEvents.length > 0) {
      await tx.funnelEvent.deleteMany({ where: { funnelId: funnel.id } });
      await tx.funnelEvent.createMany({
        data: funnel.recentEvents.slice(0, 5000).map((ev) => ({
          id: ev.id,
          funnelId: funnel.id,
          nodeId: ev.nodeId,
          leadId: ev.leadId ?? null,
          sessionId: ev.sessionId ?? null,
          eventType: ev.eventType,
          value: ev.value,
          quantity: ev.quantity,
          source: ev.source,
          utmSource: ev.utmSource ?? null,
          utmCampaign: ev.utmCampaign ?? null,
          createdAt: new Date(ev.createdAt),
        })),
      });
    }
  });
}
