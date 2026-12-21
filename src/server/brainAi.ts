import { GoogleGenAI } from '@google/genai';
import {
  computeBottleneckRevenueImpact,
  computeFunnelKPIs,
  computeUnitEconomics,
} from '../shared/funnelMath.ts';
import type { BrainAiAnswer, BrainItemKind, BrainTaskPriority } from '../shared/brainTypes.ts';
import { createInteractionWithFallback } from './aiArchitect.ts';
import { canConsumeAiCall, recordAiCall } from './aiUsage.ts';
import { getBrainState, logAiBrainProof } from './brainStore.ts';
import { listEnterpriseCatalog, listFunnels } from './store.ts';

function formatBRL(v: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  }).format(v || 0);
}

export async function askBusinessBrain(input: {
  question: string;
  brandId?: string;
  funnelId?: string;
}): Promise<BrainAiAnswer> {
  const started = Date.now();
  const question = input.question.trim();
  const brain = getBrainState();
  const [ent, funnels] = await Promise.all([listEnterpriseCatalog(), listFunnels()]);

  const scopedFunnels = input.funnelId
    ? funnels.filter((f) => f.id === input.funnelId)
    : input.brandId
      ? funnels.filter((f) => f.brandId === input.brandId)
      : funnels;

  const scopedItems = brain.items.filter(
    (i) => i.status !== 'arquivado' && (!input.brandId || i.brandId === input.brandId || !i.brandId),
  );
  const scopedTasks = brain.tasks.filter(
    (t) => t.status !== 'done' && (!input.brandId || t.brandId === input.brandId || !t.brandId),
  );
  const scopedGoals = brain.goals.filter(
    (g) => !input.brandId || g.scopeId === input.brandId || g.scopeType === 'company',
  );

  // Build deterministic factual metrics snapshot
  const totalRevenue = scopedFunnels.reduce((s, f) => s + computeFunnelKPIs(f).totalRevenue, 0);
  const totalCost = scopedFunnels.reduce((s, f) => s + computeFunnelKPIs(f).totalCost, 0);
  const unitEcon = computeUnitEconomics(scopedFunnels, ent.products, 6.9);
  const allLevers = scopedFunnels
    .flatMap((f) => computeBottleneckRevenueImpact(f, 10).map((l) => ({ ...l, funnelName: f.name })))
    .sort((a, b) => b.estimatedRevenueLift - a.estimatedRevenueLift)
    .slice(0, 3);

  const overdueTasks = scopedTasks.filter(
    (t) => t.dueDate && new Date(t.dueDate).getTime() < Date.now(),
  );
  const decisions = scopedItems.filter((i) => i.kind === 'decision').slice(0, 5);
  const learnings = scopedItems.filter((i) => i.kind === 'learning').slice(0, 5);
  const strategies = scopedItems.filter((i) => i.kind === 'strategy').slice(0, 3);

  const buildFallbackAnswer = (): BrainAiAnswer => {
    const highlights: string[] = [
      `Receita consolidada: ${formatBRL(totalRevenue)} | Investimento: ${formatBRL(totalCost)} | Margem líquida: ${unitEcon.netMarginPct.toFixed(1)}%.`,
      `${scopedTasks.length} tarefa(s) aberta(s) (${overdueTasks.length} atrasada(s)) · ${scopedItems.length} item(ns) ativos no Cérebro.`,
    ];
    if (allLevers[0]) {
      highlights.push(
        `Maior alavanca financeira: ${allLevers[0].fromLabel} → ${allLevers[0].toLabel} (+${formatBRL(allLevers[0].estimatedRevenueLift)}/mês com +10 p.p.).`,
      );
    }

    const answerLines: string[] = [
      `Resumo direto com base nos dados reais do seu Cérebro:`,
      `• Financeiro: ${formatBRL(totalRevenue)} de receita, ${formatBRL(totalCost)} investidos, LTV/CAC de ${unitEcon.ltvCacRatio.toFixed(2)}x e margem líquida de ${unitEcon.netMarginPct.toFixed(1)}%.`,
    ];
    if (allLevers.length > 0) {
      answerLines.push(
        `• Maiores gargalos em R$: ${allLevers
          .map((l) => `${l.fromLabel} → ${l.toLabel} (+${formatBRL(l.estimatedRevenueLift)}/mês)`)
          .join('; ')}.`,
      );
    }
    if (decisions.length > 0) {
      answerLines.push(`• Decisões recentes: ${decisions.map((d) => d.title).join(' | ')}.`);
    }
    if (learnings.length > 0) {
      answerLines.push(`• Aprendizados ativos: ${learnings.map((l) => l.title).join(' | ')}.`);
    }
    if (scopedTasks.length > 0) {
      answerLines.push(
        `• Execução aberta: ${scopedTasks.slice(0, 3).map((t) => `${t.title} (${t.priority})`).join(' | ')}.`,
      );
    }

    const suggestedActions: BrainAiAnswer['suggestedActions'] = [];
    if (allLevers[0]) {
      suggestedActions.push({
        type: 'create_task',
        title: `Atacar gargalo: ${allLevers[0].fromLabel} → ${allLevers[0].toLabel}`,
        reason: `Potencial estimado de +${formatBRL(allLevers[0].estimatedRevenueLift)}/mês.`,
        priority: 'alta',
      });
    }
    if (overdueTasks.length > 0) {
      suggestedActions.push({
        type: 'create_task',
        title: `Desbloquear ${overdueTasks.length} pendência(s) atrasada(s)`,
        reason: 'Reduzir atrasos críticos da operação.',
        priority: 'urgente',
      });
    }
    if (question.toLowerCase().includes('ideia') || question.toLowerCase().includes('teste')) {
      suggestedActions.push({
        type: 'create_item',
        title: `Nova hipótese derivada: ${question.slice(0, 48)}`,
        reason: 'Capturar no banco de ideias com pontuação de impacto.',
        kind: 'idea',
      });
    }

    return {
      question,
      answer: answerLines.join('\n'),
      usedFallback: true,
      highlights,
      suggestedActions,
      sourcesCount: {
        items: scopedItems.length,
        tasks: scopedTasks.length,
        goals: scopedGoals.length,
        funnels: scopedFunnels.length,
      },
      generatedAt: new Date().toISOString(),
    };
  };

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const budget = canConsumeAiCall();
  if (!apiKey || !budget.allowed) {
    recordAiCall({ usedFallback: true });
    const fallback = buildFallbackAnswer();
    if (!budget.allowed && budget.reason) {
      fallback.answer = `${budget.reason}\n\n${fallback.answer}`;
    }
    logAiBrainProof(`Consulta respondida em modo analítico local: "${question.slice(0, 60)}"`, 'success', Date.now() - started);
    return fallback;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const contextPayload = {
      strategies: strategies.map((s) => ({ title: s.title, summary: s.summary })),
      decisions: decisions.map((d) => ({ title: d.title, summary: d.summary, rationale: d.decisionMeta?.rationale })),
      learnings: learnings.map((l) => ({ title: l.title, summary: l.summary })),
      openTasks: scopedTasks.slice(0, 12).map((t) => ({ title: t.title, status: t.status, priority: t.priority, owner: t.assigneeName, dueDate: t.dueDate })),
      goals: scopedGoals.map((g) => ({ title: g.title, current: g.currentValue, target: g.targetValue, unit: g.unit })),
      metrics: {
        totalRevenue,
        totalCost,
        netMarginPct: Number(unitEcon.netMarginPct.toFixed(1)),
        ltv: unitEcon.ltv,
        cac: unitEcon.cac,
        ltvCacRatio: unitEcon.ltvCacRatio,
      },
      topLevers: allLevers.map((l) => ({
        funnel: l.funnelName,
        step: `${l.fromLabel} -> ${l.toLabel}`,
        currentRate: l.currentRate,
        targetRate: l.targetRate,
        estimatedLiftBRL: l.estimatedRevenueLift,
      })),
    };

    const prompt = `Você é o analista estratégico do Cérebro Operacional de Negócios. Responda em português do Brasil, de forma direta, prática e baseada EXCLUSIVAMENTE nos dados reais abaixo.
Retorne JSON válido (sem markdown) no formato:
{
  "answer": "texto objetivo em 1-3 parágrafos curtos",
  "highlights": ["3 bullets curtos com números"],
  "suggestedActions": [{ "type": "create_task" | "create_item", "title": "ação objetiva", "reason": "motivo em 1 frase", "kind": "idea" | "decision" | "learning" | "asset", "priority": "alta" | "media" | "urgente" }]
}

Contexto real da operação:
${JSON.stringify(contextPayload)}

Pergunta do usuário: "${question}"`;

    const res = await createInteractionWithFallback(
      ai,
      {
        input: prompt,
        system_instruction:
          'Responda exclusivamente em Português (Brasil) no formato JSON solicitado, usando apenas os dados reais fornecidos.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              answer: { type: 'string' },
              highlights: { type: 'array', items: { type: 'string' } },
              suggestedActions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    type: { type: 'string', enum: ['create_task', 'create_item'] },
                    title: { type: 'string' },
                    reason: { type: 'string' },
                    kind: { type: 'string' },
                    priority: { type: 'string' },
                  },
                  required: ['type', 'title', 'reason'],
                },
              },
            },
            required: ['answer', 'highlights', 'suggestedActions'],
          },
        },
      },
      25000,
    );
    const outText = (res.output_text ?? '').trim();

    const jsonMatch = outText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Resposta fora do formato JSON');
    const parsed = JSON.parse(jsonMatch[0]) as {
      answer?: string;
      highlights?: string[];
      suggestedActions?: Array<{
        type?: 'create_task' | 'create_item';
        title?: string;
        reason?: string;
        kind?: BrainItemKind;
        priority?: BrainTaskPriority;
      }>;
    };

    const answer: BrainAiAnswer = {
      question,
      answer: parsed.answer?.trim() || buildFallbackAnswer().answer,
      usedFallback: false,
      highlights: Array.isArray(parsed.highlights) ? parsed.highlights.slice(0, 4) : [],
      suggestedActions: Array.isArray(parsed.suggestedActions)
        ? parsed.suggestedActions
            .filter((a) => a.title)
            .slice(0, 4)
            .map((a) => ({
              type: a.type === 'create_item' ? 'create_item' : 'create_task',
              title: String(a.title),
              reason: String(a.reason ?? ''),
              kind: a.kind,
              priority: a.priority,
            }))
        : [],
      sourcesCount: {
        items: scopedItems.length,
        tasks: scopedTasks.length,
        goals: scopedGoals.length,
        funnels: scopedFunnels.length,
      },
      generatedAt: new Date().toISOString(),
    };
    recordAiCall({ usedFallback: false, model: 'gemini' });
    logAiBrainProof(`Consulta respondida com IA contextual: "${question.slice(0, 60)}"`, 'success', Date.now() - started);
    return answer;
  } catch (err) {
    recordAiCall({ usedFallback: true });
    const fallback = buildFallbackAnswer();
    logAiBrainProof(
      `IA indisponível, usado fallback analítico (${err instanceof Error ? err.message : 'erro'})`,
      'success',
      Date.now() - started,
    );
    return fallback;
  }
}

export async function generateExecutiveDigest(brandId?: string): Promise<BrainAiAnswer> {
  return askBusinessBrain({
    brandId,
    question:
      'Gere um resumo executivo semanal completo: resultados financeiros, principais gargalos em R$, decisões recentes, aprendizados ativos, riscos de tarefas atrasadas e Top 3 prioridades.',
  });
}
