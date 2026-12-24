import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { createInteractionWithFallback, formatFriendlyGeminiError } from './aiArchitect.ts';
import type { Funnel, FunnelExecutiveBrief, FunnelExecutiveStatus } from '../shared/types.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY não configurada no servidor. Verifique em Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeStringList(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is string => typeof x === 'string')
    .map((x) => x.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function sanitizeExecutiveBrief(raw: unknown): FunnelExecutiveBrief | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const validStatus: FunnelExecutiveStatus[] = ['diagnostico', 'em_revisao', 'em_execucao'];
  const projectStatus: FunnelExecutiveStatus = validStatus.includes(
    r.projectStatus as FunnelExecutiveStatus,
  )
    ? (r.projectStatus as FunnelExecutiveStatus)
    : 'diagnostico';

  const priorities = Array.isArray(r.priorities)
    ? r.priorities
        .map((p, idx) => {
          if (!p || typeof p !== 'object') return null;
          const pr = p as Record<string, unknown>;
          const title = String(pr.title ?? '').trim().slice(0, 180);
          if (!title) return null;
          return {
            id: String(pr.id || `pr-${idx + 1}-${crypto.randomBytes(2).toString('hex')}`),
            title,
            ...(typeof pr.owner === 'string' && pr.owner.trim()
              ? { owner: pr.owner.trim().slice(0, 60) }
              : {}),
            ...(typeof pr.dueDate === 'string' && pr.dueDate.trim()
              ? { dueDate: pr.dueDate.trim().slice(0, 40) }
              : {}),
            ...(typeof pr.impact === 'string' && pr.impact.trim()
              ? { impact: pr.impact.trim().slice(0, 80) }
              : {}),
            done: Boolean(pr.done),
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null)
        .slice(0, 10)
    : [];

  return {
    projectStatus,
    headline: typeof r.headline === 'string' ? r.headline.trim().slice(0, 260) : '',
    findings: sanitizeStringList(r.findings, 8, 220),
    risks: sanitizeStringList(r.risks, 8, 220),
    priorities,
    missingInputs: sanitizeStringList(r.missingInputs, 10, 200),
    updatedAt: typeof r.updatedAt === 'string' && r.updatedAt ? r.updatedAt : new Date().toISOString(),
  };
}

export async function generateExecutiveBriefDraftWithAi(input: {
  funnel: Funnel;
  subfunnels?: Funnel[];
}): Promise<FunnelExecutiveBrief> {
  const { funnel, subfunnels = [] } = input;
  const ai = getAiClient();

  const scopeFunnels = [funnel, ...subfunnels];
  const compactNodes = scopeFunnels.flatMap((f) =>
    (f.nodes ?? []).slice(0, 24).map((n) => ({
      funnel: f.name,
      label: n.label,
      type: n.type,
      confidence: n.confidence ?? 'nao_definido',
      confidenceNote: n.confidenceNote ?? '',
      visitors: n.metrics?.visitors ?? 0,
      convRate: n.metrics?.conversionRate ?? 0,
      revenue: n.metrics?.revenue ?? 0,
      cost: n.metrics?.cost ?? 0,
    })),
  );

  const compactDocs = scopeFunnels.flatMap((f) =>
    (f.documents ?? []).slice(0, 10).map((d) => ({
      title: d.title,
      excerpt: String(d.content ?? '').slice(0, 240),
    })),
  );

  const hasMetrics = compactNodes.some((n) => n.visitors > 0 || n.revenue > 0 || n.cost > 0);

  const systemInstruction = `Você é um estrategista executivo preparando um Resumo Executivo de 1 página para um CEO / sócio.
REGRAS:
1. Escreva em português do Brasil direto, sem jargão técnico e sem exageros.
2. NÃO invente números financeiros, taxas nem resultados que não estejam nos dados fornecidos.
3. Se não houver métricas reais preenchidas, deixe explícito em "missingInputs" quais dados internos o cliente precisa liberar (acessos, conversão real, CAC, churn, receita, etc.).
4. Separe claramente fatos/achados ("findings"), maiores riscos/gargalos ("risks"), próximos passos priorizados ("priorities") e pendências do cliente ("missingInputs").`;

  const prompt = `Monte um rascunho de Resumo Executivo para este projeto.
Funil principal: ${funnel.name}
Descrição: ${funnel.description || 'Sem descrição'}
Subfunis incluídos: ${subfunnels.length} (${subfunnels.map((s) => s.name).join(', ') || 'nenhum'})
Há métricas numéricas preenchidas: ${hasMetrics ? 'SIM' : 'NÃO (projeto em diagnóstico)'}

ETAPAS (${compactNodes.length} amostradas):
${JSON.stringify(compactNodes.slice(0, 45))}

DOCUMENTOS (${compactDocs.length} amostrados):
${JSON.stringify(compactDocs.slice(0, 16))}

Retorne apenas JSON válido no schema solicitado.`;

  const interaction = await createInteractionWithFallback(
    ai,
    {
      system_instruction: systemInstruction,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            projectStatus: { type: 'string', enum: ['diagnostico', 'em_revisao', 'em_execucao'] },
            headline: { type: 'string' },
            findings: { type: 'array', items: { type: 'string' } },
            risks: { type: 'array', items: { type: 'string' } },
            priorities: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  owner: { type: 'string' },
                  dueDate: { type: 'string' },
                  impact: { type: 'string' },
                },
                required: ['title'],
              },
            },
            missingInputs: { type: 'array', items: { type: 'string' } },
          },
          required: ['projectStatus', 'headline', 'findings', 'risks', 'priorities', 'missingInputs'],
        },
      },
    },
    55000,
    { maxOutputTokens: 6000, hydrogenTimeoutMs: 35000 },
  );

  const rawText = (interaction.output_text ?? '').trim();
  if (!rawText) {
    throw new Error('A IA retornou um rascunho vazio. Tente novamente.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error(formatFriendlyGeminiError(new Error('Resposta inválida ao gerar o resumo executivo.')));
  }

  const sanitized = sanitizeExecutiveBrief({
    ...(parsed as Record<string, unknown>),
    updatedAt: new Date().toISOString(),
  });
  if (!sanitized) {
    throw new Error('Não foi possível estruturar o rascunho do resumo executivo.');
  }
  return sanitized;
}
