import { useEffect, useRef, useState } from 'react';
import {
  Building2,
  CheckSquare,
  FileText,
  FolderKanban,
  Layers,
  Package,
  Search,
  Target,
  User,
  X,
} from 'lucide-react';
import { searchUniverseApi } from '../lib/brainApi.ts';
import {
  BRAIN_ENTITY_TYPE_LABELS,
  type UniversalSearchResult,
} from '../shared/brainTypes.ts';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (result: UniversalSearchResult) => void;
}

function getEntityIcon(type: UniversalSearchResult['entityType']) {
  if (type === 'company' || type === 'brand') return Building2;
  if (type === 'product') return Package;
  if (type === 'funnel') return FolderKanban;
  if (type === 'node') return Layers;
  if (type === 'task') return CheckSquare;
  if (type === 'goal') return Target;
  if (type === 'lead' || type === 'user') return User;
  return FileText;
}

export function GlobalSearchModal({ isOpen, onClose, onSelect }: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UniversalSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTimeout(() => inputRef.current?.focus(), 40);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await searchUniverseApi(query);
        if (active) setResults(res.results);
      } catch {
        if (active) setResults([]);
      } finally {
        if (active) setLoading(false);
      }
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-start justify-center pt-[10vh] px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[75vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-200 flex items-center gap-3">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar empresas, marcas, produtos, funis, etapas, itens, tarefas, decisões ou leads..."
            className="flex-1 text-sm text-slate-900 placeholder:text-slate-400 outline-none bg-transparent"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {loading && results.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">Buscando no Cérebro...</div>
          ) : results.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Nenhum registro encontrado para &ldquo;{query}&rdquo;.
            </div>
          ) : (
            results.map((item) => {
              const Icon = getEntityIcon(item.entityType);
              return (
                <button
                  key={`${item.entityType}-${item.id}`}
                  type="button"
                  onClick={() => {
                    onSelect(item);
                    onClose();
                  }}
                  className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-slate-900 truncate">{item.title}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {BRAIN_ENTITY_TYPE_LABELS[item.entityType]} · {item.subtitle}
                    </div>
                  </div>
                  {item.meta && (
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0 whitespace-nowrap">
                      {item.meta}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-400">
          <span>Dica: use Ctrl+K (ou Cmd+K) em qualquer tela</span>
          <span>ESC para fechar</span>
        </div>
      </div>
    </div>
  );
}
