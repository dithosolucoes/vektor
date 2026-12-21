import fs from 'node:fs';
import path from 'node:path';

export interface AiUsageState {
  dateKey: string;
  callsToday: number;
  fallbackCallsToday: number;
  totalCalls: number;
  totalFallbackCalls: number;
  dailyLimit: number;
  lastCallAt?: string;
  lastModel?: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const USAGE_FILE = path.join(DATA_DIR, 'vektor-ai-usage.json');

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getConfiguredLimit(): number {
  const raw = Number(process.env.GEMINI_DAILY_CALL_LIMIT || 0);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
}

function readState(): AiUsageState {
  const today = todayKey();
  try {
    if (fs.existsSync(USAGE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(USAGE_FILE, 'utf8')) as Partial<AiUsageState>;
      const sameDay = parsed.dateKey === today;
      return {
        dateKey: today,
        callsToday: sameDay ? Number(parsed.callsToday || 0) : 0,
        fallbackCallsToday: sameDay ? Number(parsed.fallbackCallsToday || 0) : 0,
        totalCalls: Number(parsed.totalCalls || 0),
        totalFallbackCalls: Number(parsed.totalFallbackCalls || 0),
        dailyLimit: getConfiguredLimit(),
        lastCallAt: parsed.lastCallAt,
        lastModel: parsed.lastModel,
      };
    }
  } catch {
    // ignore corrupt usage file
  }
  return {
    dateKey: today,
    callsToday: 0,
    fallbackCallsToday: 0,
    totalCalls: 0,
    totalFallbackCalls: 0,
    dailyLimit: getConfiguredLimit(),
  };
}

function writeState(state: AiUsageState): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${USAGE_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, USAGE_FILE);
}

export function isGeminiKeyConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim() || '';
  return key.length > 0 && !key.startsWith('MY_GEMINI_API_KEY');
}

export function getAiUsageStatus() {
  const state = readState();
  const limit = getConfiguredLimit();
  const keyReady = isGeminiKeyConfigured();
  const remaining = limit > 0 ? Math.max(0, limit - state.callsToday) : null;
  return {
    ...state,
    dailyLimit: limit,
    remainingToday: remaining,
    geminiKeyConfigured: keyReady,
    modeLabel: keyReady ? 'IA Gemini ativa' : 'Modo local (sem API)',
    budgetBlocked: limit > 0 && state.callsToday >= limit,
  };
}

export function canConsumeAiCall(): { allowed: boolean; reason?: string } {
  const state = readState();
  const limit = getConfiguredLimit();
  if (limit > 0 && state.callsToday >= limit) {
    return {
      allowed: false,
      reason: `Limite diário de IA atingido (${state.callsToday}/${limit} chamadas hoje).`,
    };
  }
  return { allowed: true };
}

export function recordAiCall(params: { usedFallback: boolean; model?: string }): AiUsageState {
  const state = readState();
  state.totalCalls += 1;
  if (params.usedFallback) {
    state.fallbackCallsToday += 1;
    state.totalFallbackCalls += 1;
  } else {
    state.callsToday += 1;
  }
  state.lastCallAt = new Date().toISOString();
  if (params.model) state.lastModel = params.model;
  state.dailyLimit = getConfiguredLimit();
  writeState(state);
  return state;
}

export function resetAiUsageForTests(): void {
  if (fs.existsSync(USAGE_FILE)) fs.rmSync(USAGE_FILE, { force: true });
}
