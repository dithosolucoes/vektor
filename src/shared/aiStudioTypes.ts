import type { Funnel, FunnelDocumentRecord, FunnelEdge, FunnelNode, FunnelZone } from './types.ts';

export type AiStudioFocusMode = 'commercial' | 'infra';

export interface AiStudioQuestion {
  id: string;
  question: string;
  placeholder: string;
  options?: string[];
  required?: boolean;
}

export interface AiStudioAnswer {
  id: string;
  question: string;
  answer: string;
}

export interface AiStudioValueLadderStep {
  stage: string;
  offer: string;
  price: string;
  purpose: string;
}

export interface AiStudioObjection {
  objection: string;
  counterMove: string;
  whereHandled: string;
}

export interface AiStudioPhasePlan {
  name: string;
  goal: string;
  keyMoves: string[];
}

export interface AiStudioBenchmarks {
  trafficToLeadPct: string;
  leadToCheckoutPct: string;
  checkoutToSalePct: string;
  overallConversionNote: string;
  biggestRisk: string;
}

export interface FunnelStrategyBlueprint {
  title: string;
  category: Funnel['category'];
  businessThesis: string;
  targetAudience: string;
  coreOffer: string;
  avgTicketEstimate: number;
  revenueGoalNote: string;
  valueLadder: AiStudioValueLadderStep[];
  objections: AiStudioObjection[];
  phasesPlan: AiStudioPhasePlan[];
  recoveryPlan: string[];
  expectedBenchmarks: AiStudioBenchmarks;
  smartRecommendations: string[];
  suggestedNodesCount: string;
}

export interface AiStudioStrategyResponse {
  status: 'needs_clarification' | 'strategy_ready';
  focusMode: AiStudioFocusMode;
  strategistNote: string;
  questions?: AiStudioQuestion[];
  strategy?: FunnelStrategyBlueprint;
  modelUsed?: string;
}

export interface AiStudioCritiquePillarScores {
  strategy: number;
  conversionAndRecovery: number;
  copyAndMessages: number;
  visualClarity: number;
}

export interface AiStudioCritiqueReport {
  score: number;
  verdict: string;
  pillars: AiStudioCritiquePillarScores;
  issuesFound: string[];
  fixesApplied: string[];
  remainingWarnings: string[];
}

export interface AiStudioFunnelPayload {
  name: string;
  description: string;
  category: Funnel['category'];
  mode: Funnel['mode'];
  status: Funnel['status'];
  zones: FunnelZone[];
  nodes: FunnelNode[];
  edges: FunnelEdge[];
  documents: FunnelDocumentRecord[];
}

export interface AiStudioBuildResponse {
  summary: string;
  focusMode: AiStudioFocusMode;
  strategy: FunnelStrategyBlueprint;
  critique: AiStudioCritiqueReport;
  funnelPayload: AiStudioFunnelPayload;
  stats: {
    nodesCount: number;
    edgesCount: number;
    zonesCount: number;
    rulesPreservedCount: number;
    autoFixesCount: number;
  };
  agentTrace: Array<{
    agent: 'strategist' | 'architect' | 'critic';
    label: string;
    detail: string;
  }>;
}

export interface AiStudioChatMessage {
  role: 'user' | 'assistant';
  content: string;
  changesApplied?: string[];
  timestamp: string;
}

export interface AiStudioRefineResponse {
  explanation: string;
  changesApplied: string[];
  critique: AiStudioCritiqueReport;
  strategy: FunnelStrategyBlueprint;
  funnelPayload: AiStudioFunnelPayload;
  stats: {
    nodesCount: number;
    edgesCount: number;
    zonesCount: number;
    rulesPreservedCount: number;
    autoFixesCount: number;
  };
}
