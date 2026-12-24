import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Lock,
  MessageSquare,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildAbsoluteShareUrl,
  createShareLinkApi,
  deleteShareLinkApi,
  listShareLinksApi,
  listShareReviewsApi,
  resolveShareReviewApi,
  rotateShareLinkApi,
  updateShareLinkApi,
} from '../lib/shareLinksApi.ts';
import type { ShareLinkMeta, ShareReviewEntry } from '../shared/shareTypes.ts';
import type { Funnel } from '../shared/types.ts';
import { ShareAuditPanel } from './ShareAuditPanel.tsx';

interface ShareLinkManagerModalProps {
  funnels: Funnel[];
  initialFunnelId?: string;
  onClose: () => void;
}

const EXPIRY_OPTIONS: Array<{ label: string; value: string; days: number | null }> = [
  { label: '7 dias', value: '7', days: 7 },
  { label: '30 dias', value: '30', days: 30 },
  { label: '90 dias', value: '90', days: 90 },
  { label: 'Sem expiração', value: 'never', days: null },
];

export function ShareLinkManagerModal({
  funnels,
  initialFunnelId,
  onClose,
}: ShareLinkManagerModalProps) {
  const [links, setLinks] = useState<ShareLinkMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const initialFunnel = funnels.find((f) => f.id === initialFunnelId) ?? funnels[0];
  const [title, setTitle] = useState(initialFunnel ? initialFunnel.name : '');
  const [selectedIds, setSelectedIds] = useState<string[]>(
    initialFunnel ? [initialFunnel.id] : [],
  );
  const [funnelQuery, setFunnelQuery] = useState('');
  const [includeSubfunnels, setIncludeSubfunnels] = useState(true);
  const [showMetrics, setShowMetrics] = useState(true);
  const [showFinancials, setShowFinancials] = useState(false);
  const [showDossier, setShowDossier] = useState(true);
  const [allowExport, setAllowExport] = useState(true);
  const [allowComments, setAllowComments] = useState(true);
  const [openInExecutiveSummary, setOpenInExecutiveSummary] = useState(true);
  const [password, setPassword] = useState('');
  const [expiryValue, setExpiryValue] = useState('30');
  const [brandName, setBrandName] = useState('');
  const [brandLogoUrl, setBrandLogoUrl] = useState('');
  const [brandColor, setBrandColor] = useState('#0F172A');

  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [freshUrl, setFreshUrl] = useState<{ title: string; url: string } | null>(null);
  const [copiedFresh, setCopiedFresh] = useState(false);
  const [expandedReviewsId, setExpandedReviewsId] = useState<string | null>(null);
  const [reviewsByLink, setReviewsByLink] = useState<Record<string, ShareReviewEntry[]>>({});
  const [loadingReviewsId, setLoadingReviewsId] = useState<string | null>(null);

  const funnelNameById = useMemo(() => new Map(funnels.map((f) => [f.id, f.name])), [funnels]);

  const loadLinks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await listShareLinksApi();
      setLinks(items);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar links.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const filteredFunnels = useMemo(() => {
    const q = funnelQuery.trim().toLowerCase();
    if (!q) return funnels;
    return funnels.filter((f) => f.name.toLowerCase().includes(q));
  }, [funnels, funnelQuery]);

  const toggleFunnel = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCreate = async () => {
    if (selectedIds.length === 0) {
      setError('Selecione ao menos um funil.');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const expiry = EXPIRY_OPTIONS.find((o) => o.value === expiryValue)?.days ?? null;
      const res = await createShareLinkApi({
        title: title.trim() || 'Visualização compartilhada',
        funnelIds: selectedIds,
        includeSubfunnels,
        showMetrics,
        showFinancials,
        showDossier,
        allowExport,
        allowComments,
        openInExecutiveSummary,
        ...(password.trim() ? { password: password.trim() } : {}),
        ...(brandName.trim() ? { brandName: brandName.trim() } : {}),
        ...(brandLogoUrl.trim() ? { brandLogoUrl: brandLogoUrl.trim() } : {}),
        ...(brandColor && /^#[0-9a-fA-F]{6}$/.test(brandColor) ? { brandColor } : {}),
        expiresInDays: expiry,
      });
      const absUrl = buildAbsoluteShareUrl(res.sharePath);
      setFreshUrl({ title: res.link.title, url: absUrl });
      setPassword('');
      setCopiedFresh(false);
      setLinks((prev) => [res.link, ...prev]);
      try {
        await navigator.clipboard.writeText(absUrl);
        setCopiedFresh(true);
      } catch {
        // clipboard may be blocked in some contexts
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao criar link.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (link: ShareLinkMeta) => {
    setBusyId(link.id);
    setError(null);
    try {
      const updated = await updateShareLinkApi(link.id, { active: !link.active });
      setLinks((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRotate = async (link: ShareLinkMeta) => {
    setBusyId(link.id);
    setError(null);
    try {
      const res = await rotateShareLinkApi(link.id);
      const absUrl = buildAbsoluteShareUrl(res.sharePath);
      setLinks((prev) => prev.map((x) => (x.id === res.link.id ? res.link : x)));
      setFreshUrl({ title: res.link.title, url: absUrl });
      setCopiedFresh(false);
      try {
        await navigator.clipboard.writeText(absUrl);
        setCopiedFresh(true);
      } catch {
        // ignore clipboard error
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar novo link.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await deleteShareLinkApi(id);
      setLinks((prev) => prev.filter((x) => x.id !== id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro ao excluir link.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleReviews = async (linkId: string) => {
    if (expandedReviewsId === linkId) {
      setExpandedReviewsId(null);
      return;
    }
    setExpandedReviewsId(linkId);
    setLoadingReviewsId(linkId);
    try {
      const list = await listShareReviewsApi(linkId);
      setReviewsByLink((prev) => ({ ...prev, [linkId]: list }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar feedbacks.');
    } finally {
      setLoadingReviewsId(null);
    }
  };

  const handleToggleReviewResolved = async (linkId: string, review: ShareReviewEntry) => {
    try {
      const updated = await resolveShareReviewApi(linkId, review.id, !review.resolved);
      setReviewsByLink((prev) => ({
        ...prev,
        [linkId]: (prev[linkId] ?? []).map((r) => (r.id === updated.id ? updated : r)),
      }));
      setLinks((prev) =>
        prev.map((l) => {
          if (l.id !== linkId) return l;
          const delta = updated.resolved ? -1 : 1;
          return {
            ...l,
            unresolvedReviewCount:
              updated.kind === 'approved'
                ? l.unresolvedReviewCount
                : Math.max(0, l.unresolvedReviewCount + delta),
          };
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar feedback.');
    }
  };

  const copyFreshUrl = async () => {
    if (!freshUrl) return;
    try {
      await navigator.clipboard.writeText(freshUrl.url);
      setCopiedFresh(true);
      setTimeout(() => setCopiedFresh(false), 2500);
    } catch {
      setCopiedFresh(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] bg-white border border-slate-200 rounded-xl shadow-2xl flex flex-col overflow-hidden text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Link2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900">
                Links de visualização isolada
              </h2>
              <p className="text-xs text-slate-500 truncate">
                Quem abre o link vê somente os fluxos escolhidos, sem acesso ao restante do sistema.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {freshUrl && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-semibold text-emerald-900">
                  Link gerado para “{freshUrl.title}” — copie agora
                </div>
                <button
                  type="button"
                  onClick={() => setFreshUrl(null)}
                  className="text-emerald-700 hover:text-emerald-900 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={freshUrl.url}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 h-9 px-3 text-xs font-mono bg-white border border-emerald-200 rounded-lg text-slate-800"
                />
                <button
                  type="button"
                  onClick={() => void copyFreshUrl()}
                  className="h-9 px-3 text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copiedFresh ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedFresh ? 'Copiado' : 'Copiar'}
                </button>
                <a
                  href={freshUrl.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-9 px-3 text-xs font-medium bg-white hover:bg-emerald-100/60 text-emerald-900 border border-emerald-200 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir
                </a>
              </div>
              <p className="text-[11px] text-emerald-800">
                Por segurança, o token completo só aparece agora. Se precisar depois, use “Renovar link”.
              </p>
            </div>
          )}

          {error && (
            <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">
              {error}
            </div>
          )}

          {/* Create Form */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pb-6 border-b border-slate-200">
            <div className="lg:col-span-7 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5" htmlFor="share-title">
                  Título da entrega
                </label>
                <input
                  id="share-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Entrega do funil principal"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-medium text-slate-700">
                    Fluxos liberados ({selectedIds.length} selecionado{selectedIds.length === 1 ? '' : 's'})
                  </span>
                  {selectedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedIds([])}
                      className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Limpar
                    </button>
                  )}
                </div>
                <div className="relative mb-2">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={funnelQuery}
                    onChange={(e) => setFunnelQuery(e.target.value)}
                    placeholder="Buscar funil..."
                    className="w-full h-8 pl-8 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                </div>
                <div className="max-h-48 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
                  {filteredFunnels.map((f) => {
                    const checked = selectedIds.includes(f.id);
                    return (
                      <label
                        key={f.id}
                        className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFunnel(f.id)}
                          className="rounded border-slate-300 text-slate-900 focus:ring-blue-500/30"
                        />
                        <span className="truncate font-medium text-slate-800 flex-1">{f.name}</span>
                        <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                          {f.nodes?.length ?? 0} etapas
                        </span>
                      </label>
                    );
                  })}
                  {filteredFunnels.length === 0 && (
                    <div className="px-3 py-4 text-xs text-slate-400 text-center">
                      Nenhum funil encontrado.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-4">
              <div>
                <div className="text-xs font-medium text-slate-700 mb-2">O que o link pode mostrar</div>
                <div className="space-y-2.5 text-xs">
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-slate-700">Incluir subfunis vinculados</span>
                    <input
                      type="checkbox"
                      checked={includeSubfunnels}
                      onChange={(e) => setIncludeSubfunnels(e.target.checked)}
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-slate-700">Mostrar volume e taxas</span>
                    <input
                      type="checkbox"
                      checked={showMetrics}
                      onChange={(e) => setShowMetrics(e.target.checked)}
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-slate-700">Mostrar valores financeiros</span>
                    <input
                      type="checkbox"
                      checked={showFinancials}
                      onChange={(e) => setShowFinancials(e.target.checked)}
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-slate-700">Mostrar scripts e criativos</span>
                    <input
                      type="checkbox"
                      checked={showDossier}
                      onChange={(e) => setShowDossier(e.target.checked)}
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-slate-700">Permitir baixar PDF / HTML</span>
                    <input
                      type="checkbox"
                      checked={allowExport}
                      onChange={(e) => setAllowExport(e.target.checked)}
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-slate-700">Permitir comentários e aprovação</span>
                    <input
                      type="checkbox"
                      checked={allowComments}
                      onChange={(e) => setAllowComments(e.target.checked)}
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <span className="text-slate-700">Abrir direto no Resumo Executivo</span>
                    <input
                      type="checkbox"
                      checked={openInExecutiveSummary}
                      onChange={(e) => setOpenInExecutiveSummary(e.target.checked)}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5" htmlFor="share-password">
                  Senha opcional
                </label>
                <input
                  id="share-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Deixe em branco para link aberto"
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5" htmlFor="share-expiry">
                  Validade do link
                </label>
                <select
                  id="share-expiry"
                  value={expiryValue}
                  onChange={(e) => setExpiryValue(e.target.value)}
                  className="w-full h-9 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  {EXPIRY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2.5">
                <div className="text-xs font-medium text-slate-700">Marca própria (White-label opcional)</div>
                <input
                  type="text"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  maxLength={60}
                  placeholder="Nome da agência / cliente"
                  className="w-full h-8 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                />
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={brandLogoUrl}
                    onChange={(e) => setBrandLogoUrl(e.target.value)}
                    placeholder="URL da logo (https://...)"
                    className="flex-1 h-8 px-3 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  />
                  <input
                    type="color"
                    value={brandColor}
                    onChange={(e) => setBrandColor(e.target.value)}
                    title="Cor principal do cabeçalho"
                    aria-label="Cor principal da marca"
                    className="w-9 h-8 p-0.5 border border-slate-200 rounded-lg bg-white cursor-pointer shrink-0"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => void handleCreate()}
                disabled={creating || selectedIds.length === 0}
                className="w-full h-9 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-medium rounded-lg flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                {creating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                Gerar link isolado
              </button>

              <p className="text-[11px] text-slate-500 flex items-start gap-1.5 leading-relaxed">
                <Shield className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>Leads, dados pessoais, credenciais, webhooks e outros funis nunca são incluídos.</span>
              </p>
            </div>
          </div>

          {/* Existing Links */}
          <div>
            <h3 className="text-xs font-semibold text-slate-900 mb-3">
              Links criados ({links.length})
            </h3>
            {loading ? (
              <div className="py-6 flex items-center justify-center text-xs text-slate-400 gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Carregando...
              </div>
            ) : links.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                Nenhum link isolado criado ainda.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {links.map((link) => {
                  const expired = Boolean(link.expiresAt && Date.parse(link.expiresAt) < Date.now());
                  const statusLabel = !link.active ? 'Desativado' : expired ? 'Expirado' : 'Ativo';
                  const statusClass = !link.active
                    ? 'text-slate-500'
                    : expired
                      ? 'text-amber-700'
                      : 'text-emerald-700';
                  const funnelNames = link.funnelIds
                    .map((id) => funnelNameById.get(id) ?? 'Funil removido')
                    .join(', ');
                  const isBusy = busyId === link.id;
                  return (
                    <div key={link.id} className="p-3.5 space-y-2.5">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 text-xs min-w-0">
                            <span className="font-semibold text-slate-900 truncate">{link.title}</span>
                            {link.hasPassword && <Lock className="w-3 h-3 text-slate-400 shrink-0" />}
                            <span aria-hidden="true" className="text-slate-300">·</span>
                            <span className={`font-medium shrink-0 ${statusClass}`}>{statusLabel}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {funnelNames}
                            {link.includeSubfunnels ? ' (+ subfunis)' : ''}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                            {link.tokenPreview} · {link.viewCount} acesso{link.viewCount === 1 ? '' : 's'}
                            {link.reviewCount > 0
                              ? ` · ${link.reviewCount} retorno${link.reviewCount === 1 ? '' : 's'}`
                              : ''}
                            {link.expiresAt
                              ? ` · expira ${new Date(link.expiresAt).toLocaleDateString('pt-BR')}`
                              : ' · sem expiração'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                          {link.reviewCount > 0 && (
                            <button
                              type="button"
                              onClick={() => void handleToggleReviews(link.id)}
                              className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <MessageSquare className="w-3 h-3" />
                              Feedbacks ({link.reviewCount})
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleActive(link)}
                            className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            {link.active ? 'Desativar' : 'Reativar'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleRotate(link)}
                            title="Gerar um novo link e invalidar o anterior"
                            className="px-2.5 py-1.5 text-[11px] font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                          >
                            <RefreshCw className="w-3 h-3" />
                            Renovar
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(link.id)}
                            title="Excluir permanentemente"
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {expandedReviewsId === link.id && (
                        <div className="pt-2 border-t border-slate-100 space-y-2">
                          {loadingReviewsId === link.id ? (
                            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              Carregando feedbacks...
                            </div>
                          ) : (reviewsByLink[link.id] ?? []).length === 0 ? (
                            <div className="text-[11px] text-slate-400">Nenhum feedback registrado.</div>
                          ) : (
                            (reviewsByLink[link.id] ?? []).map((rev) => (
                              <div
                                key={rev.id}
                                className="flex items-start justify-between gap-3 text-xs py-1.5 border-b border-slate-100 last:border-b-0"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                                    <span className="font-semibold text-slate-800">{rev.authorName}</span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {rev.kind === 'approved'
                                        ? 'Aprovou'
                                        : rev.kind === 'changes_requested'
                                          ? 'Pediu ajuste'
                                          : 'Comentou'}
                                    </span>
                                    {rev.nodeLabel && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="truncate">{rev.nodeLabel}</span>
                                      </>
                                    )}
                                  </div>
                                  {rev.message && (
                                    <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">{rev.message}</p>
                                  )}
                                </div>
                                {rev.kind !== 'approved' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleReviewResolved(link.id, rev)}
                                    className={`px-2 py-1 rounded text-[11px] font-medium border cursor-pointer shrink-0 ${
                                      rev.resolved
                                        ? 'text-emerald-700 border-emerald-200 bg-emerald-50'
                                        : 'text-slate-600 border-slate-200 bg-white hover:bg-slate-50'
                                    }`}
                                  >
                                    {rev.resolved ? 'Resolvido' : 'Resolver'}
                                  </button>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <ShareAuditPanel />
          </div>
        </div>
      </div>
    </div>
  );
}
