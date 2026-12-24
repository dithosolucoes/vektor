import type { MutableRefObject, RefObject } from 'react';
import type { FunnelNode, FunnelZone } from '../../shared/types';

interface UnifiedFrame {
  funnel: { id: string };
  x: number;
  y: number;
  width: number;
  height: number;
}

interface UnifiedNode {
  key: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface CanvasMinimapProps {
  minimapRef: RefObject<HTMLDivElement | null>;
  canvasRef: RefObject<HTMLDivElement | null>;
  isDraggingMinimapRef: MutableRefObject<boolean>;
  minimapBounds: { minX: number; minY: number; width: number; height: number };
  zoom: number;
  pan: { x: number; y: number };
  setPan: (pos: { x: number; y: number }) => void;
  showAllLayers: boolean;
  unifiedFrames: UnifiedFrame[];
  unifiedNodes: UnifiedNode[];
  hasActiveParentSubflow: boolean;
  localZones: FunnelZone[];
  displayedNodes: FunnelNode[];
  selectedNodeIds: string[];
  dimmedNodeIds: Set<string>;
  activeSmartNodeIdSet: Set<string> | null;
  getNodeSize: (n: FunnelNode) => { width: number; height: number };
}

export function CanvasMinimap({
  minimapRef,
  canvasRef,
  isDraggingMinimapRef,
  minimapBounds,
  zoom,
  pan,
  setPan,
  showAllLayers,
  unifiedFrames,
  unifiedNodes,
  hasActiveParentSubflow,
  localZones,
  displayedNodes,
  selectedNodeIds,
  dimmedNodeIds,
  activeSmartNodeIdSet,
  getNodeSize,
}: CanvasMinimapProps) {
  const miniW = 176;
  const miniH = 108;
  const scale = Math.min(miniW / minimapBounds.width, miniH / minimapBounds.height);
  const canvasRect = canvasRef.current?.getBoundingClientRect();
  const viewW = canvasRect ? canvasRect.width / zoom : 1000;
  const viewH = canvasRect ? canvasRect.height / zoom : 600;
  const viewX = -pan.x / zoom;
  const viewY = -pan.y / zoom;

  const panToMinimapClientPos = (clientX: number, clientY: number) => {
    if (!minimapRef.current || !canvasRef.current) return;
    const mRect = minimapRef.current.getBoundingClientRect();
    const cRect = canvasRef.current.getBoundingClientRect();
    const worldX = minimapBounds.minX + (clientX - mRect.left) / scale;
    const worldY = minimapBounds.minY + (clientY - mRect.top) / scale;
    setPan({
      x: Math.round(cRect.width / 2 - worldX * zoom),
      y: Math.round(cRect.height / 2 - worldY * zoom),
    });
  };

  return (
    <div
      ref={minimapRef}
      data-canvas-ui="true"
      onPointerDown={(e) => {
        e.stopPropagation();
        isDraggingMinimapRef.current = true;
        panToMinimapClientPos(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (!isDraggingMinimapRef.current) return;
        e.stopPropagation();
        panToMinimapClientPos(e.clientX, e.clientY);
      }}
      title="Minimapa interativo — clique ou arraste para navegar"
      style={{ width: miniW, height: miniH }}
      className="hidden md:block absolute bottom-4 right-4 z-20 bg-[#18181B]/95 backdrop-blur-md border border-[#CBD5E1]/25 rounded-xl shadow-2xl overflow-hidden cursor-crosshair"
    >
      {showAllLayers ? (
        <>
          {unifiedFrames.map((f) => (
            <div
              key={`mm-f-${f.funnel.id}`}
              style={{
                left: (f.x - minimapBounds.minX) * scale,
                top: (f.y - minimapBounds.minY) * scale,
                width: Math.max(6, f.width * scale),
                height: Math.max(5, f.height * scale),
              }}
              className="absolute border border-white/25 bg-white/[0.06] pointer-events-none"
            />
          ))}
          {unifiedNodes.map((un) => (
            <div
              key={`mm-un-${un.key}`}
              style={{
                left: (un.x - minimapBounds.minX) * scale,
                top: (un.y - minimapBounds.minY) * scale,
                width: Math.max(3, un.width * scale),
                height: Math.max(2.5, un.height * scale),
              }}
              className="absolute rounded-[1px] bg-white/85 pointer-events-none"
            />
          ))}
        </>
      ) : (
        <>
          {!hasActiveParentSubflow &&
            localZones.map((z) => (
              <div
                key={`mm-z-${z.id}`}
                style={{
                  left: (z.x - minimapBounds.minX) * scale,
                  top: (z.y - minimapBounds.minY) * scale,
                  width: Math.max(4, z.width * scale),
                  height: Math.max(4, z.height * scale),
                }}
                className="absolute border border-dashed border-white/[0.2] bg-white/[0.04] pointer-events-none"
              />
            ))}
          {displayedNodes.map((n) => {
            const sz = getNodeSize(n);
            const isSel = selectedNodeIds.includes(n.id);
            const isDim =
              dimmedNodeIds.has(n.id) ||
              Boolean(activeSmartNodeIdSet && !activeSmartNodeIdSet.has(n.id));
            return (
              <div
                key={`mm-n-${n.id}`}
                style={{
                  left: (n.x - minimapBounds.minX) * scale,
                  top: (n.y - minimapBounds.minY) * scale,
                  width: Math.max(4, sz.width * scale),
                  height: Math.max(3, sz.height * scale),
                  opacity: isDim ? 0.2 : 1,
                }}
                className={`absolute rounded-[1.5px] pointer-events-none ${
                  isSel
                    ? 'bg-white'
                    : n.category === 'traffic'
                      ? 'bg-indigo-300/85'
                      : n.category === 'sales'
                        ? 'bg-emerald-300/85'
                        : 'bg-slate-300/80'
                }`}
              />
            );
          })}
        </>
      )}
      <div
        style={{
          left: (viewX - minimapBounds.minX) * scale,
          top: (viewY - minimapBounds.minY) * scale,
          width: Math.max(12, viewW * scale),
          height: Math.max(10, viewH * scale),
        }}
        className="absolute border border-white/85 bg-white/[0.09] rounded-[3px] pointer-events-none"
      />
    </div>
  );
}
