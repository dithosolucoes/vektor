import { Users } from 'lucide-react';

export interface ActiveEditor {
  clientId: string;
  userName: string;
  updatedAt: number;
}

interface CanvasPresenceChipProps {
  editors: ActiveEditor[];
}

export function CanvasPresenceChip({ editors }: CanvasPresenceChipProps) {
  if (editors.length === 0) return null;
  const names = editors.map((e) => e.userName).join(', ');
  const label =
    editors.length === 1
      ? `${editors[0].userName} editando`
      : `${editors.length} pessoas editando`;

  return (
    <div
      title={`Editores ativos agora: ${names}`}
      className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-400/30 text-amber-200 text-[11px] font-medium whitespace-nowrap shrink-0"
    >
      <Users className="w-3.5 h-3.5 text-amber-300 shrink-0" />
      <span className="max-w-[160px] truncate">{label}</span>
    </div>
  );
}
