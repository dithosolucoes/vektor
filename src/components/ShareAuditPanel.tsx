import { useState } from 'react';
import { ChevronDown, ChevronRight, History, Loader2, ShieldAlert, Unlock, Eye, MessageSquare } from 'lucide-react';
import { listShareAuditEventsApi } from '../lib/shareLinksApi.ts';
import type { ShareAuditEvent } from '../shared/shareTypes.ts';

const KIND_LABELS: Record<ShareAuditEvent['kind'], string> = {
  share_open: 'Abriu o link',
  share_unlock_ok: 'Senha válida',
  share_unlock_fail: 'Senha incorreta',
  share_review: 'Enviou feedback',
};

function KindIcon({ kind }: { kind: ShareAuditEvent['kind'] }) {
  switch (kind) {
    case 'share_unlock_fail':
      return <ShieldAlert className="w-3.5 h-3.5 text-rose-600 shrink-0" />;
    case 'share_unlock_ok':
      return <Unlock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />;
    case 'share_review':
      return <MessageSquare className="w-3.5 h-3.5 text-blue-600 shrink-0" />;
    default:
      return <Eye className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
  }
}

export function ShareAuditPanel() {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [events, setEvents] = useState<ShareAuditEvent[]>([]);
  const [error, setError] = useState<string | null>(null);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next) {
      setLoading(true);
      setError(null);
      try {
        setEvents(await listShareAuditEventsApi());
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar auditoria.');
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="mt-4 pt-4 border-t border-slate-200">
      <button
        type="button"
        onClick={() => void toggle()}
        className="w-full flex items-center justify-between text-left cursor-pointer py-1"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
          {open ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
          )}
          <History className="w-3.5 h-3.5 text-slate-600" />
          <span>Auditoria de acessos aos links</span>
        </div>
        <span className="text-[11px] text-slate-400">
          {open ? 'Recolher' : 'Ver histórico'}
        </span>
      </button>

      {open && (
        <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50/70 max-h-56 overflow-y-auto divide-y divide-slate-100">
          {loading ? (
            <div className="p-3 text-xs text-slate-500 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Carregando eventos...
            </div>
          ) : error ? (
            <div className="p-3 text-xs text-rose-700">{error}</div>
          ) : events.length === 0 ? (
            <div className="p-3 text-xs text-slate-400">
              Nenhum acesso ou tentativa registrada ainda.
            </div>
          ) : (
            events.map((ev) => (
              <div key={ev.id} className="px-3 py-2 flex items-start justify-between gap-3 text-xs">
                <div className="flex items-start gap-2 min-w-0">
                  <div className="mt-0.5">
                    <KindIcon kind={ev.kind} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-slate-800 font-medium truncate">
                      {KIND_LABELS[ev.kind]} · {ev.shareTitle}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {ev.detail || ev.tokenPreview}
                      {ev.sourceLabel ? ` · ${ev.sourceLabel}` : ''}
                    </div>
                  </div>
                </div>
                <span className="text-[10.5px] font-mono text-slate-400 whitespace-nowrap shrink-0">
                  {new Date(ev.ts).toLocaleString('pt-BR', {
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
