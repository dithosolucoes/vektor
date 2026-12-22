import type { ReactNode } from 'react';
import type { ExtendedNodeSpecDefinition, NodeSpecValues } from '../../shared/extendedNodeSpecs';
import type { FunnelNode } from '../../shared/types';

export interface ExtendedCardRenderContext {
  node: FunnelNode;
  specDef: ExtendedNodeSpecDefinition;
  spec: NodeSpecValues | undefined;
  pillClass: string;
  barClass: string;
}

export type ExtendedCardRenderer = (ctx: ExtendedCardRenderContext) => ReactNode;

export const ACCENT_PILL: Record<ExtendedNodeSpecDefinition['accentTone'], string> = {
  blue: 'bg-blue-50 text-blue-700 border-blue-200/80',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
  violet: 'bg-violet-50 text-violet-700 border-violet-200/80',
  pink: 'bg-pink-50 text-pink-700 border-pink-200/80',
  rose: 'bg-rose-50 text-rose-700 border-rose-200/80',
  amber: 'bg-amber-50 text-amber-800 border-amber-200/80',
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  teal: 'bg-teal-50 text-teal-700 border-teal-200/80',
  sky: 'bg-sky-50 text-sky-700 border-sky-200/80',
  slate: 'bg-slate-100 text-slate-700 border-slate-200/80',
  red: 'bg-red-50 text-red-700 border-red-200/80',
};

export const ACCENT_BAR: Record<ExtendedNodeSpecDefinition['accentTone'], string> = {
  blue: 'bg-blue-600',
  indigo: 'bg-indigo-600',
  violet: 'bg-violet-600',
  pink: 'bg-pink-600',
  rose: 'bg-rose-600',
  amber: 'bg-amber-500',
  emerald: 'bg-emerald-600',
  teal: 'bg-teal-600',
  sky: 'bg-sky-500',
  slate: 'bg-slate-600',
  red: 'bg-red-600',
};

export function strVal(spec: NodeSpecValues | undefined, key: string, fallback = ''): string {
  const v = spec?.[key];
  if (typeof v === 'string' && v.trim()) return v.trim();
  if (typeof v === 'number') return String(v);
  return fallback;
}

export function numVal(spec: NodeSpecValues | undefined, key: string, fallback = 0): number {
  const v = spec?.[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function hasNum(spec: NodeSpecValues | undefined, key: string): boolean {
  const v = spec?.[key];
  return typeof v === 'number' && Number.isFinite(v);
}

export function hasStr(spec: NodeSpecValues | undefined, key: string): boolean {
  const v = spec?.[key];
  return typeof v === 'string' && v.trim().length > 0;
}

export function boolVal(spec: NodeSpecValues | undefined, key: string, fallback = false): boolean {
  const v = spec?.[key];
  return typeof v === 'boolean' ? v : fallback;
}

export function hasBool(spec: NodeSpecValues | undefined, key: string): boolean {
  return typeof spec?.[key] === 'boolean';
}
