import { BoxSelect, Hand, LayoutGrid, Maximize2, Minus, Plus, Route } from 'lucide-react';
import type { FunnelNode, LeadRecord } from '../../shared/types';

interface CanvasZoomControlsProps {
  canvasTool: 'pan' | 'select';
  setCanvasTool: (tool: 'pan' | 'select') => void;
  zoom: number;
  minZoom: number;
  onZoomChange: (delta: number) => void;
  onFitView: () => void;
  onAutoOrganize: () => void;
  showAllLayers: boolean;
  leadPickerOpen: boolean;
  setLeadPickerOpen: (updater: (v: boolean) => boolean) => void;
  spotlightLeadId: string | null;
  setSpotlightLeadId: (id: string | null) => void;
  leads: LeadRecord[];
  displayedNodes: FunnelNode[];
}

export function CanvasZoomControls({
  canvasTool,
  setCanvasTool,
  zoom,
  minZoom,
  onZoomChange,
  onFitView,
  onAutoOrganize,
  showAllLayers,
  leadPickerOpen,
  setLeadPickerOpen,
  spotlightLeadId,
  setSpotlightLeadId,
  leads,
  displayedNodes,
}: CanvasZoomControlsProps) {
  return (
    <div
      data-canvas-ui="true"
      className="absolute bottom-4 left-4 z-20 flex items-center gap-1 bg-[#18181B]/95 backdrop-blur-md border border-[#CBD5E1]/25 rounded-xl p-1 shadow-2xl"
    >
      <button
        type="button"
        onClick={() => setCanvasTool('pan')}
        title="Arrastar tela (Pan)"
        className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
          canvasTool === 'pan'
            ? 'bg-white text-[#09090B]'
            : 'text-[#64748B] hover:text-white hover:bg-white/[0.08]'
        }`}
      >
        <Hand className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={() => setCanvasTool('select')}
        title="Seleção múltipla em caixa (ou Shift+arrastar)"
        className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
          canvasTool === 'select'
            ? 'bg-white text-[#09090B]'
            : 'text-[#64748B] hover:text-white hover:bg-white/[0.08]'
        }`}
      >
        <BoxSelect className="w-3.5 h-3.5" />
      </button>
      <div className="h-4 w-px bg-white/[0.12] mx-0.5" />
      <button
        type="button"
        onClick={() => onZoomChange(Math.max(minZoom, zoom - 0.1))}
        title="Diminuir zoom"
        className="p-1.5 text-[#CBD5E1] hover:text-white hover:bg-white/[0.08] rounded cursor-pointer"
      >
        <Minus className="w-3.5 h-3.5" />
      </button>
      <span className="text-xs font-mono tabular-nums text-white px-1.5 min-w-[44px] text-center">
        {Math.round(zoom * 100)}%
      </span>
      <button
        type="button"
        onClick={() => onZoomChange(Math.min(1.8, zoom + 0.1))}
        title="Aumentar zoom"
        className="p-1.5 text-[#CBD5E1] hover:text-white hover:bg-white/[0.08] rounded cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" />
      </button>
      <div className="h-4 w-px bg-white/[0.12] mx-0.5" />
      <button
        type="button"
        onClick={onFitView}
        title="Ajustar funil à tela"
        className="px-2 py-1 text-xs font-medium text-[#CBD5E1] hover:text-white hover:bg-white/[0.08] rounded flex items-center gap-1 cursor-pointer"
      >
        <Maximize2 className="w-3.5 h-3.5" />
        <span>Ajustar</span>
      </button>
      {!showAllLayers && (
        <button
          type="button"
          onClick={onAutoOrganize}
          title="Reorganizar layout e fases automaticamente"
          className="px-2 py-1 text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-white/[0.08] rounded flex items-center gap-1 cursor-pointer"
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span>Alinhar</span>
        </button>
      )}
      <div className="h-4 w-px bg-white/[0.12] mx-0.5" />
      <div className="relative">
        <button
          type="button"
          onClick={() => setLeadPickerOpen((v) => !v)}
          title="Iluminar caminho de 1 lead real no funil"
          className={`px-2 py-1 text-xs font-medium rounded flex items-center gap-1 cursor-pointer transition-colors ${
            spotlightLeadId
              ? 'bg-[#F4F4F5] text-[#09090B] font-semibold'
              : 'text-[#D4D4D8] hover:text-white hover:bg-white/[0.08]'
          }`}
        >
          <Route className="w-3.5 h-3.5" />
          <span>Rastro Lead</span>
        </button>
        {leadPickerOpen && (
          <div
            className="absolute bottom-full left-0 mb-2 w-64 rounded-xl bg-[#18181B] border border-[#D4D4D8]/22 shadow-2xl p-2 z-50 space-y-1 max-h-60 overflow-y-auto"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="px-2 py-1 flex items-center justify-between text-[10.5px] font-semibold text-[#A1A1AA]">
              <span>Rastrear lead real</span>
              {spotlightLeadId && (
                <button
                  type="button"
                  onClick={() => {
                    setSpotlightLeadId(null);
                    setLeadPickerOpen(() => false);
                  }}
                  className="text-rose-300 hover:underline cursor-pointer"
                >
                  Limpar
                </button>
              )}
            </div>
            {leads.length === 0 ? (
              <div className="px-2 py-2 text-[11px] text-[#A1A1AA]">
                Nenhum lead cadastrado neste funil ainda.
              </div>
            ) : (
              leads.map((lead) => {
                const active = spotlightLeadId === lead.id;
                const nodeName =
                  displayedNodes.find((n) => n.id === lead.currentNodeId)?.label ?? 'Etapa';
                return (
                  <button
                    key={lead.id}
                    type="button"
                    onClick={() => {
                      setSpotlightLeadId(active ? null : lead.id);
                      setLeadPickerOpen(() => false);
                    }}
                    className={`w-full px-2 py-1.5 rounded-lg text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F4F4F5] text-[#09090B]'
                        : 'hover:bg-[#27272A] text-[#F4F4F5]'
                    }`}
                  >
                    <div className="text-[11.5px] font-semibold truncate">{lead.name}</div>
                    <div
                      className={`text-[10px] truncate ${
                        active ? 'text-[#52525B]' : 'text-[#A1A1AA]'
                      }`}
                    >
                      {nodeName}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
