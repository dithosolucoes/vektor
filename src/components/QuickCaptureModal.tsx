import { useState, type FormEvent } from 'react';
import { X, Zap } from 'lucide-react';
import { createBrainItemApi, createBrainTaskApi } from '../lib/brainApi.ts';
import type { BrainItem, BrainItemKind, BrainTask } from '../shared/brainTypes.ts';
import type { BrandRecord, Funnel } from '../shared/types.ts';

interface QuickCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  brands: BrandRecord[];
  funnels: Funnel[];
  defaultBrandId?: string;
  defaultFunnelId?: string;
  onCaptured: (result: { item?: BrainItem; task?: BrainTask }, message: string) => void;
}

type CaptureKind = 'idea' | 'task' | 'decision' | 'learning' | 'reference' | 'asset' | 'note';

const CAPTURE_OPTIONS: Array<{ id: CaptureKind; label: string }> = [
  { id: 'idea', label: 'Ideia' },
  { id: 'task', label: 'Tarefa' },
  { id: 'note', label: 'Nota' },
  { id: 'reference', label: 'Referência / Link' },
  { id: 'asset', label: 'Ativo / Peça' },
  { id: 'decision', label: 'Decisão' },
  { id: 'learning', label: 'Aprendizado' },
];

export function QuickCaptureModal({
  isOpen,
  onClose,
  brands,
  funnels,
  defaultBrandId,
  defaultFunnelId,
  onCaptured,
}: QuickCaptureModalProps) {
  const [kind, setKind] = useState<CaptureKind>('idea');
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [url, setUrl] = useState('');
  const [brandId, setBrandId] = useState(defaultBrandId ?? '');
  const [funnelId, setFunnelId] = useState(defaultFunnelId ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Digite um título curto.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const chosenBrand = brands.find((b) => b.id === brandId);
      if (kind === 'task') {
        const res = await createBrainTaskApi({
          title: title.trim(),
          description: summary.trim(),
          companyId: chosenBrand?.companyId,
          brandId: brandId || undefined,
          funnelId: funnelId || undefined,
          status: 'todo',
          priority: 'media',
        });
        onCaptured({ task: res.task }, 'Tarefa capturada na fila de execução.');
      } else {
        const res = await createBrainItemApi({
          kind: kind as BrainItemKind,
          title: title.trim(),
          summary: summary.trim(),
          status: 'captura',
          companyId: chosenBrand?.companyId,
          brandId: brandId || undefined,
          funnelId: funnelId || undefined,
          blocks: url.trim()
            ? [{ id: `blk-${Date.now()}`, type: 'link', label: title.trim(), url: url.trim() }]
            : [],
          sourceLabel: 'Captura Rápida',
        });
        onCaptured({ item: res.item }, 'Registrado no Cérebro (fila de captura).');
      }
      setTitle('');
      setSummary('');
      setUrl('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar captura.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Zap className="w-4 h-4 text-blue-600" />
            <span>Captura Rápida</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {CAPTURE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setKind(opt.id)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                  kind === opt.id
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div>
            <input
              type="text"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="O que você quer registrar agora?"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <textarea
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Contexto rápido, detalhe ou próximo passo (opcional)..."
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 resize-none"
            />
          </div>

          {kind !== 'task' && (
            <div>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="Link ou referência (https://... opcional)"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={brandId}
              onChange={(e) => setBrandId(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="">Sem marca (Geral)</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  Marca: {b.name}
                </option>
              ))}
            </select>
            <select
              value={funnelId}
              onChange={(e) => setFunnelId(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-700"
            >
              <option value="">Sem funil vinculado</option>
              {funnels.map((f) => (
                <option key={f.id} value={f.id}>
                  Funil: {f.name}
                </option>
              ))}
            </select>
          </div>

          {error && <div className="text-xs text-rose-600">{error}</div>}
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-200/60 rounded-lg cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg cursor-pointer"
          >
            {submitting ? 'Salvando...' : 'Salvar no Cérebro'}
          </button>
        </div>
      </form>
    </div>
  );
}
