import { SlidersHorizontal } from 'lucide-react';
import {
  getExtendedNodeSpec,
  type NodeSpecValues,
} from '../shared/extendedNodeSpecs';
import type { FunnelNode } from '../shared/types';

interface NodeSpecInspectorSectionProps {
  node: FunnelNode;
  disabled?: boolean;
  onChangeSpec: (patch: NodeSpecValues) => void;
}

export function NodeSpecInspectorSection({
  node,
  disabled = false,
  onChangeSpec,
}: NodeSpecInspectorSectionProps) {
  const def = getExtendedNodeSpec(node.type);
  if (!def) return null;

  const spec = node.nodeSpec ?? {};

  return (
    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/90 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="text-[11px] font-semibold text-slate-900 flex items-center gap-1.5">
          <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600" />
          <span>Configuração da Etapa</span>
        </div>
        <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[9px] font-mono font-semibold text-slate-600">
          {def.badgeTag}
        </span>
      </div>

      <div className="space-y-2">
        {def.fields.map((field) => {
          const current = spec[field.key] ?? field.defaultValue;

          if (field.type === 'boolean') {
            return (
              <label key={field.key} className="flex items-center gap-2 pt-0.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(current)}
                  disabled={disabled}
                  onChange={(e) => onChangeSpec({ [field.key]: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <span className="text-[11px] font-medium text-slate-700">{field.label}</span>
              </label>
            );
          }

          if (field.type === 'select') {
            return (
              <div key={field.key} className="space-y-1">
                <label className="block text-[10.5px] font-medium text-slate-600">
                  {field.label}
                </label>
                <select
                  value={typeof current === 'string' ? current : field.options?.[0] ?? ''}
                  disabled={disabled}
                  onChange={(e) => onChangeSpec({ [field.key]: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-[11px] bg-white border border-slate-200 rounded-lg text-slate-800"
                >
                  {(field.options ?? []).map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            );
          }

          if (field.type === 'number') {
            return (
              <div key={field.key} className="space-y-1">
                <label className="block text-[10.5px] font-medium text-slate-600">
                  {field.label}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    value={typeof current === 'number' ? current : ''}
                    disabled={disabled}
                    onChange={(e) => {
                      const n = e.target.value === '' ? 0 : Number(e.target.value);
                      onChangeSpec({ [field.key]: Number.isFinite(n) ? n : 0 });
                    }}
                    className="w-full px-2.5 py-1.5 text-[11px] font-mono bg-white border border-slate-200 rounded-lg text-slate-800"
                  />
                  {field.suffix && (
                    <span className="text-[10px] font-mono text-slate-500 shrink-0">
                      {field.suffix}
                    </span>
                  )}
                </div>
              </div>
            );
          }

          return (
            <div key={field.key} className="space-y-1">
              <label className="block text-[10.5px] font-medium text-slate-600">
                {field.label}
              </label>
              <input
                type="text"
                value={typeof current === 'string' ? current : ''}
                placeholder={field.placeholder}
                disabled={disabled}
                onChange={(e) => onChangeSpec({ [field.key]: e.target.value })}
                className="w-full px-2.5 py-1.5 text-[11px] bg-white border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400"
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
