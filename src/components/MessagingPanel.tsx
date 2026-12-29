import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Inbox,
  Loader2,
  Megaphone,
  MessageSquare,
  Plus,
  RefreshCw,
  Reply,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import type { InternalMessageRecord } from '../types.ts';

interface RecipientOption {
  id: number;
  displayName: string;
  memberCode: string;
  status: string;
  departmentName: string;
}

interface MessagesResponse {
  messages: InternalMessageRecord[];
  recipients: RecipientOption[];
  myMemberId: number | null;
  myUserId: number;
  canAnnounce: boolean;
}

type BoxFilter = 'inbox' | 'sent' | 'announcements' | 'all';

function formatShort(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function MessagingPanel({
  onNotify,
  isAdminView = false,
}: {
  onNotify: (msg: string) => void;
  isAdminView?: boolean;
}) {
  const [payload, setPayload] = useState<MessagesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [box, setBox] = useState<BoxFilter>('inbox');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<InternalMessageRecord | null>(null);
  const [showCompose, setShowCompose] = useState(false);
  const [sending, setSending] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const [composeForm, setComposeForm] = useState({
    isAnnouncement: false,
    recipientMemberId: '',
    subject: '',
    body: '',
    parentMessageId: null as number | null,
  });

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await authFetch('/api/messages');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Chargement impossible.');
      setPayload(json);
      setComposeForm((prev) => ({
        ...prev,
        recipientMemberId:
          prev.recipientMemberId || String(json.recipients?.[0]?.id || ''),
      }));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur messagerie.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [onNotify]);

  useEffect(() => {
    load();
  }, [load]);

  const filteredMessages = useMemo(() => {
    if (!payload) return [];
    const q = search.trim().toLowerCase();
    return payload.messages.filter((m) => {
      const isSent =
        m.senderUserId === payload.myUserId ||
        (payload.myMemberId !== null && m.senderMemberId === payload.myMemberId);
      const isInbox =
        !m.isAnnouncement &&
        ((payload.myMemberId !== null && m.recipientMemberId === payload.myMemberId) ||
          (isAdminView && !isSent));

      if (box === 'announcements' && !m.isAnnouncement) return false;
      if (box === 'sent' && !isSent) return false;
      if (box === 'inbox' && !isInbox) return false;

      if (!q) return true;
      return (
        m.subject.toLowerCase().includes(q) ||
        m.body.toLowerCase().includes(q) ||
        m.senderName.toLowerCase().includes(q) ||
        m.recipientName.toLowerCase().includes(q)
      );
    });
  }, [payload, box, search, isAdminView]);

  const unreadInbox = useMemo(() => {
    if (!payload) return 0;
    return payload.messages.filter(
      (m) =>
        !m.isAnnouncement &&
        !m.isRead &&
        payload.myMemberId !== null &&
        m.recipientMemberId === payload.myMemberId,
    ).length;
  }, [payload]);

  const announcementCount = useMemo(
    () => payload?.messages.filter((m) => m.isAnnouncement).length || 0,
    [payload],
  );

  const openMessage = async (m: InternalMessageRecord) => {
    setSelected(m);
    if (
      !m.isRead &&
      !m.isAnnouncement &&
      payload &&
      ((payload.myMemberId !== null && m.recipientMemberId === payload.myMemberId) ||
        isAdminView)
    ) {
      try {
        const res = await authFetch(`/api/messages/${m.id}/read`, { method: 'PATCH' });
        if (res.ok) {
          setPayload((prev) =>
            prev
              ? {
                  ...prev,
                  messages: prev.messages.map((item) =>
                    item.id === m.id ? { ...item, isRead: true } : item,
                  ),
                }
              : prev,
          );
        }
      } catch {
        // non-blocking
      }
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await authFetch('/api/messages', {
        method: 'POST',
        body: JSON.stringify({
          isAnnouncement: composeForm.isAnnouncement,
          recipientMemberId: composeForm.isAnnouncement
            ? null
            : Number(composeForm.recipientMemberId) || null,
          subject: composeForm.subject,
          body: composeForm.body,
          parentMessageId: composeForm.parentMessageId,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Envoi impossible.');
      onNotify(
        composeForm.isAnnouncement
          ? 'Annonce publiée à toute l’équipe PEKDEV.'
          : 'Message envoyé avec succès.',
      );
      setComposeForm((prev) => ({
        ...prev,
        isAnnouncement: false,
        subject: '',
        body: '',
        parentMessageId: null,
      }));
      setShowCompose(false);
      await load(true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur d’envoi.');
    } finally {
      setSending(false);
    }
  };

  const handleReply = (m: InternalMessageRecord) => {
    const replyTarget = m.senderMemberId || Number(payload?.recipients?.[0]?.id || 0);
    setComposeForm({
      isAnnouncement: false,
      recipientMemberId: replyTarget ? String(replyTarget) : '',
      subject: m.subject.startsWith('Re:') ? m.subject : `Re: ${m.subject}`,
      body: '',
      parentMessageId: m.id,
    });
    setShowCompose(true);
  };

  const handleDelete = async (m: InternalMessageRecord) => {
    if (confirmDeleteId !== m.id) {
      setConfirmDeleteId(m.id);
      setTimeout(() => setConfirmDeleteId((c) => (c === m.id ? null : c)), 5000);
      return;
    }
    setConfirmDeleteId(null);
    try {
      const res = await authFetch(`/api/messages/${m.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Suppression refusée.');
      if (selected?.id === m.id) setSelected(null);
      onNotify('Message supprimé.');
      await load(true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const inputCls =
    'w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3.5 py-2 text-sm text-[#062b55] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ff7a00]/40 focus:border-[#ff7a00] transition-colors';
  const labelCls = 'block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5';

  if (loading && !payload) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-8 animate-pulse space-y-3">
        <div className="h-8 w-56 rounded-lg bg-slate-200 dark:bg-white/10" />
        <div className="h-20 rounded-xl bg-slate-100 dark:bg-white/5" />
        <div className="h-20 rounded-xl bg-slate-100 dark:bg-white/5" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-white/8 overflow-x-auto">
          {[
            { id: 'inbox' as const, label: 'Reçus', count: unreadInbox, icon: Inbox },
            { id: 'sent' as const, label: 'Envoyés', icon: Send },
            { id: 'announcements' as const, label: 'Annonces', count: announcementCount, icon: Megaphone },
            ...(isAdminView ? [{ id: 'all' as const, label: 'Tous', icon: MessageSquare }] : []),
          ].map((item) => {
            const Icon = item.icon;
            const active = box === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setBox(item.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-[#0d1b2b] text-[#062b55] dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-[#062b55] dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
                {item.count !== undefined && item.count > 0 && (
                  <span className="font-mono-tabular text-[11px] font-bold text-[#ff7a00]">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-56">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              placeholder="Rechercher un message…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${inputCls} pl-9`}
            />
          </div>
          <button
            type="button"
            onClick={() => load(true)}
            disabled={refreshing}
            aria-label="Actualiser la messagerie"
            className="h-[38px] w-[38px] rounded-lg border border-slate-200 dark:border-white/15 flex items-center justify-center text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => {
              setComposeForm({
                isAnnouncement: false,
                recipientMemberId: String(payload?.recipients?.[0]?.id || ''),
                subject: '',
                body: '',
                parentMessageId: null,
              });
              setShowCompose(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-4 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Nouveau message</span>
          </button>
        </div>
      </div>

      {/* Main Split View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-white/10 text-xs font-bold text-[#062b55] dark:text-white flex items-center justify-between">
            <span>
              {box === 'inbox'
                ? 'Boîte de réception'
                : box === 'sent'
                  ? 'Messages envoyés'
                  : box === 'announcements'
                    ? 'Annonces officielles'
                    : 'Tous les messages'}
            </span>
            <span className="font-mono-tabular text-slate-400">{filteredMessages.length}</span>
          </div>
          {filteredMessages.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Aucun message dans ce dossier.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-white/8 max-h-[520px] overflow-y-auto">
              {filteredMessages.map((m) => {
                const isSelected = selected?.id === m.id;
                const isUnread =
                  !m.isRead &&
                  !m.isAnnouncement &&
                  payload?.myMemberId !== null &&
                  m.recipientMemberId === payload?.myMemberId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => openMessage(m)}
                    className={`w-full text-left px-5 py-3.5 transition-colors space-y-1 ${
                      isSelected
                        ? 'bg-[#fff6ea] dark:bg-[#ff7a00]/12'
                        : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`truncate ${
                          isUnread
                            ? 'font-extrabold text-[#062b55] dark:text-white'
                            : 'font-semibold text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {m.isAnnouncement ? 'Annonce · ' : ''}
                        {box === 'sent' ? `À : ${m.recipientName}` : m.senderName}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                        {formatShort(m.createdAt)}
                      </span>
                    </div>
                    <div
                      className={`text-xs truncate ${
                        isUnread
                          ? 'font-bold text-[#ff7a00]'
                          : 'font-medium text-[#062b55] dark:text-slate-100'
                      }`}
                    >
                      {m.subject}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                      {m.body}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6 flex flex-col justify-between min-h-[320px]">
          {!selected ? (
            <div className="my-auto text-center space-y-2 py-12">
              <MessageSquare className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <div className="text-sm font-semibold text-[#062b55] dark:text-white">
                Sélectionnez un message pour le lire
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Échangez directement avec les membres ou diffusez des annonces officielles.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-white/10">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#ff7a00]">
                    {selected.isAnnouncement ? 'Annonce générale PEKDEV' : 'Message interne'}
                  </div>
                  <h3 className="mt-1 font-display text-lg font-extrabold text-[#062b55] dark:text-white">
                    {selected.subject}
                  </h3>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    De : <strong className="text-[#062b55] dark:text-slate-200">{selected.senderName}</strong>
                    {' · '}À : <strong className="text-[#062b55] dark:text-slate-200">{selected.recipientName}</strong>
                    {' · '}
                    <span className="font-mono-tabular">{formatShort(selected.createdAt)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {!selected.isAnnouncement && selected.senderMemberId && (
                    <button
                      type="button"
                      onClick={() => handleReply(selected)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#062b55] hover:bg-[#0b3c73] dark:bg-[#ff7a00] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <Reply className="h-3.5 w-3.5" />
                      <span>Répondre</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(selected)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      confirmDeleteId === selected.id
                        ? 'bg-red-600 text-white font-bold'
                        : 'border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white'
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {confirmDeleteId === selected.id && <span>Confirmer</span>}
                  </button>
                </div>
              </div>

              <div className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {selected.body}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Compose Modal */}
      {showCompose && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setShowCompose(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/15 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <h3 className="font-display text-lg font-bold text-[#062b55] dark:text-white">
                Nouveau message interne
              </h3>
              <button
                type="button"
                onClick={() => setShowCompose(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSend} className="space-y-4">
              {payload?.canAnnounce && (
                <label className="flex items-center gap-2 text-xs font-semibold text-[#062b55] dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={composeForm.isAnnouncement}
                    onChange={(e) =>
                      setComposeForm({ ...composeForm, isAnnouncement: e.target.checked })
                    }
                    className="accent-[#ff7a00]"
                  />
                  <span>Publier comme annonce officielle à toute l&apos;équipe</span>
                </label>
              )}

              {!composeForm.isAnnouncement && (
                <div>
                  <label className={labelCls}>Destinataire *</label>
                  <select
                    required
                    value={composeForm.recipientMemberId}
                    onChange={(e) =>
                      setComposeForm({ ...composeForm, recipientMemberId: e.target.value })
                    }
                    className={inputCls}
                  >
                    {(payload?.recipients || []).map((r) => (
                      <option key={r.id} value={String(r.id)}>
                        {r.displayName} — {r.departmentName}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className={labelCls}>Objet *</label>
                <input
                  required
                  value={composeForm.subject}
                  onChange={(e) => setComposeForm({ ...composeForm, subject: e.target.value })}
                  placeholder="Objet du message"
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Message *</label>
                <textarea
                  required
                  rows={5}
                  value={composeForm.body}
                  onChange={(e) => setComposeForm({ ...composeForm, body: e.target.value })}
                  placeholder="Rédigez votre message…"
                  className={inputCls}
                />
              </div>

              <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowCompose(false)}
                  className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-60 px-4 py-2 text-xs font-bold text-white"
                >
                  {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  <span>{sending ? 'Envoi…' : 'Envoyer'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
