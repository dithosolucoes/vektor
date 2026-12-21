import React, { useState } from 'react';
import { BookmarkPlus, X } from 'lucide-react';

interface SaveBlockModalProps {
  open: boolean;
  nodesCount: number;
  edgesCount: number;
  defaultTitle?: string;
  onClose: () => void;
  onSave: (title: string, subtitle: string, tag: string) => void;
}

const TAG_SUGGESTIONS = ['Meu Modelo', 'WhatsApp', 'Comercial', 'Financeiro', 'Cadência', 'Retenção', 'Lançamento'];

export const SaveBlockModal: React.FC<SaveBlockModalProps> = ({
  open,
  nodesCount,
  edgesCount,
  defaultTitle,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState(defaultTitle || '');
  const [subtitle, setSubtitle] = useState('');
  const [tag, setTag] = useState('Meu Modelo');

  if (!open) return null;

  return (
    <div
      data-canvas-ui="true"
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-[#09090B] border border-[#D4D4D8]/20 shadow-2xl text-[#F4F4F5] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#D4D4D8]/12 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#18181B] border border-[#D4D4D8]/15 flex items-center justify-center text-[#F4F4F5]">
              <BookmarkPlus className="w-3.5 h-3.5" />
            </div>
            <div>
              <h3 className="text-[13px] font-semibold leading-tight">Salvar como fluxo pronto</h3>
              <p className="text-[10.5px] text-[#A1A1AA]">
                {nodesCount} {nodesCount === 1 ? 'card' : 'cards'} · {edgesCount}{' '}
                {edgesCount === 1 ? 'conexão' : 'conexões'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#A1A1AA] hover:text-[#F4F4F5] rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            onSave(title.trim(), subtitle.trim(), tag);
            setTitle('');
            setSubtitle('');
          }}
          className="p-4 space-y-3"
        >
          <div className="space-y-1">
            <label className="text-[10.5px] font-medium text-[#A1A1AA]">Nome do modelo</label>
            <input
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Meu fechamento de WhatsApp"
              className="w-full px-3 py-2 text-xs rounded-lg bg-[#18181B] border border-[#D4D4D8]/18 text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#D4D4D8]/50"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10.5px] font-medium text-[#A1A1AA]">Descrição curta (opcional)</label>
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="Ex: Abordagem consultiva + link Pix + follow-up"
              className="w-full px-3 py-2 text-xs rounded-lg bg-[#18181B] border border-[#D4D4D8]/18 text-[#F4F4F5] placeholder-[#71717A] focus:outline-none focus:border-[#D4D4D8]/50"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10.5px] font-medium text-[#A1A1AA]">Categoria</label>
            <div className="flex flex-wrap gap-1.5">
              {TAG_SUGGESTIONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTag(t)}
                  className={`px-2 py-1 rounded-md text-[10.5px] font-medium cursor-pointer transition-colors ${
                    tag === t
                      ? 'bg-[#F4F4F5] text-[#09090B]'
                      : 'bg-[#18181B] text-[#A1A1AA] hover:text-[#F4F4F5] border border-[#D4D4D8]/12'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-[11.5px] font-medium text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!title.trim()}
              className="px-3.5 py-1.5 rounded-lg bg-[#F4F4F5] hover:bg-white text-[#09090B] text-[11.5px] font-semibold cursor-pointer disabled:opacity-40"
            >
              Salvar na biblioteca
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
