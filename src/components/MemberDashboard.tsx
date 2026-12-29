import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CheckCheck,
  ExternalLink,
  FileCheck,
  FileText,
  FolderKanban,
  History,
  LayoutDashboard,
  Mail,
  MessageSquare,
  Phone,
  Printer,
  Save,
  Search,
  ShieldCheck,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { DashboardBottomBar } from './DashboardBottomBar.tsx';
import { MessagingPanel } from './MessagingPanel.tsx';
import { ReportsPanel } from './ReportsPanel.tsx';
import type {
  AuthMeResponse,
  DocumentRecord,
  MemberRecord,
  NotificationRecord,
  ProjectRecord,
  TaskRecord,
} from '../types.ts';
import { ROLE_LABELS, STATUS_LABELS } from '../types.ts';

interface MemberDashboardProps {
  authState: AuthMeResponse;
  onNotify: (msg: string) => void;
}

interface DashboardPayload {
  member: MemberRecord | null;
  tasks: TaskRecord[];
  projects: ProjectRecord[];
  documents: DocumentRecord[];
  notifications: NotificationRecord[];
  directory: MemberRecord[];
}

type MemberTab =
  | 'overview'
  | 'tasks'
  | 'messages'
  | 'reports'
  | 'profile'
  | 'documents'
  | 'directory';

const TASK_STATUS_LABELS: Record<string, string> = {
  todo: 'À faire',
  in_progress: 'En cours',
  review: 'En revue',
  done: 'Terminée',
};

const TASK_PRIORITY_LABELS: Record<string, string> = {
  low: 'Basse',
  medium: 'Moyenne',
  high: 'Haute',
};

const DOC_TYPE_LABELS: Record<string, string> = {
  attestation: 'Attestation de participation',
  certificate: 'Certificat de reconnaissance',
  nomination: 'Lettre de nomination',
  report: 'Rapport annuel',
  contract: 'Contrat',
};

function formatDateShort(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('fr-FR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function MemberDashboard({ authState, onNotify }: MemberDashboardProps) {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<MemberTab>('overview');
  const [saving, setSaving] = useState(false);
  const [requestingAttestation, setRequestingAttestation] = useState(false);
  const [taskFilter, setTaskFilter] = useState('all');
  const [dirSearch, setDirSearch] = useState('');
  const [dirDeptFilter, setDirDeptFilter] = useState('all');
  const [sliderDraft, setSliderDraft] = useState<Record<number, number>>({});
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);

  const [form, setForm] = useState({
    biography: '',
    professionalPhone: '',
    linkedinUrl: '',
    githubUrl: '',
    portfolioUrl: '',
    showEmailPublic: false,
    showPhonePublic: false,
  });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/member/dashboard');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erreur de chargement.');
      setData(json);
      if (json.member) {
        setForm({
          biography: json.member.biography || '',
          professionalPhone: json.member.professionalPhone || '',
          linkedinUrl: json.member.linkedinUrl || '',
          githubUrl: json.member.githubUrl || '',
          portfolioUrl: json.member.portfolioUrl || '',
          showEmailPublic: Boolean(json.member.showEmailPublic),
          showPhonePublic: Boolean(json.member.showPhonePublic),
        });
      }
      setSliderDraft({});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur serveur.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/member/profile', {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Échec de la mise à jour.');
      onNotify('Profil mis à jour avec succès.');
      load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    } finally {
      setSaving(false);
    }
  };

  const commitTaskUpdate = async (
    taskId: number,
    status: string,
    progressPct: number,
  ) => {
    try {
      const res = await authFetch(`/api/member/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, progressPct }),
      });
      if (!res.ok) throw new Error('Mise à jour refusée.');
      setData((prev) =>
        prev
          ? {
              ...prev,
              tasks: prev.tasks.map((t) =>
                t.id === taskId ? { ...t, status, progressPct } : t,
              ),
            }
          : prev,
      );
      onNotify('Avancement de la mission enregistré.');
    } catch {
      onNotify('Impossible de mettre à jour la mission.');
    }
  };

  const handleRequestAttestation = async () => {
    setRequestingAttestation(true);
    try {
      const res = await authFetch('/api/member/request-attestation', {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Erreur.');
      onNotify('Demande d’attestation transmise à la direction.');
      load();
    } catch {
      onNotify('Impossible d’envoyer la demande.');
    } finally {
      setRequestingAttestation(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await authFetch('/api/member/notifications/read', {
        method: 'PATCH',
      });
      if (!res.ok) throw new Error();
      setData((prev) =>
        prev
          ? {
              ...prev,
              notifications: prev.notifications.map((n) => ({ ...n, isRead: true })),
            }
          : prev,
      );
      onNotify('Toutes les notifications sont marquées comme lues.');
    } catch {
      onNotify('Impossible de mettre à jour les notifications.');
    }
  };

  const completedTasks = useMemo(
    () => data?.tasks.filter((t) => t.status === 'done').length || 0,
    [data],
  );

  const avgProgress = useMemo(() => {
    const list = data?.tasks || [];
    if (list.length === 0) return 0;
    const sum = list.reduce((acc, t) => acc + (sliderDraft[t.id] ?? t.progressPct), 0);
    return Math.round(sum / list.length);
  }, [data, sliderDraft]);

  const unreadCount = useMemo(
    () => data?.notifications.filter((n) => !n.isRead).length || 0,
    [data],
  );

  const filteredTasks = useMemo(() => {
    if (!data) return [];
    return data.tasks.filter((t) => (taskFilter === 'all' ? true : t.status === taskFilter));
  }, [data, taskFilter]);

  const directoryDepartments = useMemo(() => {
    const set = new Set<string>();
    for (const m of data?.directory || []) {
      const dept = m.assignments[0]?.departmentName;
      if (dept) set.add(dept);
    }
    return Array.from(set).sort();
  }, [data]);

  const filteredDirectory = useMemo(() => {
    if (!data) return [];
    const q = dirSearch.trim().toLowerCase();
    return data.directory.filter((m) => {
      if (dirDeptFilter !== 'all' && m.assignments[0]?.departmentName !== dirDeptFilter) {
        return false;
      }
      if (!q) return true;
      return (
        m.displayName.toLowerCase().includes(q) ||
        m.memberCode.toLowerCase().includes(q) ||
        (m.assignments[0]?.positionTitle || '').toLowerCase().includes(q) ||
        (m.assignments[0]?.departmentName || '').toLowerCase().includes(q)
      );
    });
  }, [data, dirSearch, dirDeptFilter]);

  // Skeleton Loader
  if (loading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-32 rounded-2xl bg-slate-200/80 dark:bg-white/10" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-slate-200/70 dark:bg-white/8" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-white/8" />
          <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-white/8" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-red-200 dark:border-red-900 p-8 text-sm text-red-700 dark:text-red-300 flex items-center justify-between gap-4">
        <span>{error || 'Impossible d’ouvrir le tableau de bord.'}</span>
        <button
          type="button"
          onClick={load}
          className="rounded-lg bg-red-600 hover:bg-red-700 px-4 py-2 text-xs font-bold text-white whitespace-nowrap"
        >
          Réessayer
        </button>
      </div>
    );
  }

  const member = data.member;
  const TABS: Array<{ id: MemberTab; label: string; count?: number }> = [
    { id: 'overview', label: "Vue d'ensemble" },
    { id: 'tasks', label: 'Mes missions', count: data.tasks.length },
    { id: 'messages', label: 'Messagerie' },
    { id: 'reports', label: 'Rapports' },
    { id: 'profile', label: 'Profil & confidentialité' },
    { id: 'documents', label: 'Documents', count: data.documents.length },
    { id: 'directory', label: 'Annuaire', count: data.directory.length },
  ];
  const activeTabLabel = TABS.find((t) => t.id === tab)?.label || '';

  const inputCls =
    'w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3.5 py-2 text-sm text-[#062b55] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ff7a00]/40 focus:border-[#ff7a00] transition-colors';
  const labelCls = 'block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5';

  const renderTaskCard = (t: TaskRecord) => {
    const pct = sliderDraft[t.id] ?? t.progressPct;
    return (
      <div
        key={t.id}
        className="py-4 first:pt-0 last:pb-0 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
          <div className="min-w-0">
            <div className="text-sm font-bold text-[#062b55] dark:text-white">
              {t.title}
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
              {t.projectTitle && (
                <>
                  <span>{t.projectTitle}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span
                className={
                  t.priority === 'high'
                    ? 'font-semibold text-red-600 dark:text-red-400'
                    : t.priority === 'medium'
                      ? 'font-semibold text-amber-700 dark:text-amber-400'
                      : ''
                }
              >
                Priorité {TASK_PRIORITY_LABELS[t.priority] || t.priority}
              </span>
              {t.dueDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">Échéance {formatDateShort(t.dueDate)}</span>
                </>
              )}
            </div>
            {t.description && (
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {t.description}
              </p>
            )}
          </div>
          <select
            value={t.status}
            onChange={(e) =>
              commitTaskUpdate(
                t.id,
                e.target.value,
                e.target.value === 'done' ? 100 : e.target.value === 'todo' ? 0 : pct,
              )
            }
            aria-label={`Statut de ${t.title}`}
            className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-2.5 py-1.5 text-xs font-semibold text-[#062b55] dark:text-slate-100 shrink-0 self-start"
          >
            {Object.entries(TASK_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={pct}
            aria-label={`Avancement de ${t.title}`}
            onChange={(e) =>
              setSliderDraft((prev) => ({ ...prev, [t.id]: Number(e.target.value) }))
            }
            onMouseUp={() => {
              const nextPct = sliderDraft[t.id] ?? t.progressPct;
              if (nextPct !== t.progressPct) {
                commitTaskUpdate(t.id, nextPct === 100 ? 'done' : t.status, nextPct);
              }
            }}
            onTouchEnd={() => {
              const nextPct = sliderDraft[t.id] ?? t.progressPct;
              if (nextPct !== t.progressPct) {
                commitTaskUpdate(t.id, nextPct === 100 ? 'done' : t.status, nextPct);
              }
            }}
            onKeyUp={() => {
              const nextPct = sliderDraft[t.id] ?? t.progressPct;
              if (nextPct !== t.progressPct) {
                commitTaskUpdate(t.id, nextPct === 100 ? 'done' : t.status, nextPct);
              }
            }}
            className="flex-1 accent-[#ff7a00] cursor-pointer"
          />
          <span className="font-mono-tabular text-xs font-bold text-[#062b55] dark:text-white w-10 text-right">
            {pct}%
          </span>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Card */}
      <section className="rounded-2xl bg-[#062b55] text-white p-6 flex flex-col md:flex-row md:items-center justify-between gap-5 border border-white/10">
        <div className="flex items-center gap-4 min-w-0">
          {authState.user.photoUrl || member?.profilePhoto ? (
            <img
              src={authState.user.photoUrl || member?.profilePhoto || ''}
              alt={authState.user.displayName || authState.user.email}
              className="h-14 w-14 rounded-full object-cover border-2 border-[#ff7a00] shrink-0"
              referrerPolicy="no-referrer"
            />
          ) : (
            <div className="h-14 w-14 rounded-full bg-[#ff7a00] flex items-center justify-center font-display text-lg font-bold shrink-0">
              {authState.user.email.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <span className="font-semibold text-orange-300">Espace membre</span>
              <span aria-hidden="true">/</span>
              <span>{member ? activeTabLabel : 'Accueil'}</span>
              <span aria-hidden="true">·</span>
              <span>{ROLE_LABELS[authState.user.role] || authState.user.role}</span>
            </div>
            <h1 className="mt-0.5 font-display text-2xl font-extrabold truncate">
              {member?.displayName || authState.user.displayName || authState.user.email}
            </h1>
            <div className="text-xs text-slate-300 mt-0.5 truncate">
              {member
                ? `${member.memberCode} · ${member.assignments[0]?.positionTitle || STATUS_LABELS[member.status]} · ${member.assignments[0]?.departmentName || 'Direction générale'}`
                : authState.user.email}
            </div>
          </div>
        </div>

        {member && (
          <button
            type="button"
            disabled={requestingAttestation}
            onClick={handleRequestAttestation}
            className="inline-flex items-center gap-2 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-60 px-4 py-2.5 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            <FileCheck className="h-4 w-4" />
            <span>{requestingAttestation ? 'Envoi…' : 'Demander une attestation'}</span>
          </button>
        )}
      </section>

      {!member ? (
        <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-8">
          <div className="flex items-start gap-4">
            <ShieldCheck className="h-6 w-6 text-[#ff7a00] shrink-0 mt-0.5" />
            <div className="space-y-2 max-w-2xl">
              <h2 className="font-display text-lg font-bold text-[#062b55] dark:text-white">
                Compte connecté — fiche membre en attente d&apos;association
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Votre compte Google (<strong className="text-[#062b55] dark:text-white">{authState.user.email}</strong>) est bien vérifié. Pour accéder à vos missions, documents officiels et affectations PEKDEV, la direction doit créer votre fiche membre avec cette même adresse email.
              </p>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* Single-line navigation tabs */}
          <nav
            aria-label="Sections de l'espace membre"
            className="flex items-center gap-1 overflow-x-auto p-1 rounded-xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10"
          >
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#062b55] text-white dark:bg-[#ff7a00]'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/8 hover:text-[#062b55] dark:hover:text-white'
                  }`}
                >
                  <span>{t.label}</span>
                  {t.count !== undefined && (
                    <span
                      className={`font-mono-tabular text-[11px] ${
                        active ? 'text-white/80' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* ================= TAB: OVERVIEW ================= */}
          {tab === 'overview' && (
            <div className="space-y-5">
              {/* Unified 4-column KPI strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-white/10 overflow-hidden">
                {[
                  {
                    label: 'Exercices rejoints',
                    val: String(member.assignments.length),
                    sub: member.assignments[0]?.yearLabel
                      ? `Dernier : ${member.assignments[0].yearLabel}`
                      : 'Parcours PEKDEV',
                    target: 'overview' as MemberTab,
                  },
                  {
                    label: 'Missions actives',
                    val: String(data.tasks.length - completedTasks),
                    sub: `${completedTasks} terminée${completedTasks > 1 ? 's' : ''} sur ${data.tasks.length}`,
                    target: 'tasks' as MemberTab,
                  },
                  {
                    label: 'Progression moyenne',
                    val: `${avgProgress}%`,
                    sub: data.tasks.length > 0 ? 'Calculée sur vos missions' : 'Aucune mission en cours',
                    target: 'tasks' as MemberTab,
                  },
                  {
                    label: 'Documents officiels',
                    val: String(data.documents.length),
                    sub: `${unreadCount} notification${unreadCount > 1 ? 's' : ''} non lue${unreadCount > 1 ? 's' : ''}`,
                    target: 'documents' as MemberTab,
                  },
                ].map((k) => (
                  <button
                    key={k.label}
                    type="button"
                    onClick={() => setTab(k.target)}
                    className="p-5 text-left hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors flex flex-col justify-between gap-2"
                  >
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {k.label}
                    </span>
                    <div>
                      <div className="font-display text-3xl font-extrabold text-[#062b55] dark:text-white tabular-nums tracking-tight">
                        {k.val}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {k.sub}
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Priority Tasks */}
                <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6">
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white flex items-center gap-2">
                      <FolderKanban className="h-4 w-4 text-[#ff7a00]" />
                      <span>Mes missions prioritaires</span>
                    </h2>
                    {data.tasks.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setTab('tasks')}
                        className="text-xs font-semibold text-[#ff7a00] hover:underline"
                      >
                        Tout voir
                      </button>
                    )}
                  </div>
                  {data.tasks.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                      Aucune mission assignée pour le moment. Vous recevrez une notification dès qu&apos;une tâche vous sera attribuée.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200/70 dark:divide-white/8">
                      {data.tasks.slice(0, 4).map(renderTaskCard)}
                    </div>
                  )}
                </section>

                {/* History & Notifications */}
                <section className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6 space-y-6">
                  <div>
                    <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white flex items-center gap-2 mb-3">
                      <History className="h-4 w-4 text-[#ff7a00]" />
                      <span>Mon parcours PEKDEV</span>
                    </h2>
                    <div className="divide-y divide-slate-200/70 dark:divide-white/8">
                      {member.assignments.map((a) => (
                        <div key={a.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <div className="font-bold text-[#062b55] dark:text-white truncate">
                              {a.positionTitle}
                            </div>
                            <div className="text-slate-500 dark:text-slate-400 truncate">
                              {a.departmentName}
                            </div>
                          </div>
                          <span className="font-mono-tabular font-semibold text-[#ff7a00] whitespace-nowrap shrink-0">
                            {a.yearLabel}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200/80 dark:border-white/10">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white flex items-center gap-2">
                        <Bell className="h-4 w-4 text-[#ff7a00]" />
                        <span>Notifications</span>
                        {unreadCount > 0 && (
                          <span className="font-mono-tabular text-xs font-semibold text-[#ff7a00]">
                            ({unreadCount})
                          </span>
                        )}
                      </h3>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-[#ff7a00] transition-colors"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          <span>Tout lire</span>
                        </button>
                      )}
                    </div>
                    {data.notifications.length === 0 ? (
                      <p className="text-xs text-slate-500">Aucune notification.</p>
                    ) : (
                      <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                        {data.notifications.map((n) => (
                          <div
                            key={n.id}
                            className={`rounded-lg px-3 py-2.5 text-xs ${
                              n.isRead
                                ? 'bg-slate-50 dark:bg-white/[0.03] text-slate-500'
                                : 'bg-[#fff6ea] dark:bg-[#ff7a00]/12 border border-[#ff7a00]/20 text-[#062b55] dark:text-orange-100'
                            }`}
                          >
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="font-bold">{n.title}</span>
                              <span className="font-mono-tabular text-[10px] opacity-75 shrink-0">
                                {formatDateShort(n.createdAt)}
                              </span>
                            </div>
                            <div className="mt-0.5 text-slate-600 dark:text-slate-300">
                              {n.message}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* ================= TAB: TASKS ================= */}
          {tab === 'tasks' && (
            <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-white/10">
                <div>
                  <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                    Toutes mes missions ({filteredTasks.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Faites glisser le curseur pour enregistrer votre pourcentage d&apos;avancement.
                  </p>
                </div>
                <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-white/8 text-[11px] self-start">
                  {[
                    { id: 'all', label: 'Toutes' },
                    { id: 'todo', label: 'À faire' },
                    { id: 'in_progress', label: 'En cours' },
                    { id: 'review', label: 'En revue' },
                    { id: 'done', label: 'Terminées' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setTaskFilter(s.id)}
                      className={`px-2.5 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
                        taskFilter === s.id
                          ? 'bg-white dark:bg-[#0d1b2b] text-[#062b55] dark:text-white shadow-xs'
                          : 'text-slate-500 hover:text-[#062b55] dark:hover:text-white'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
              {filteredTasks.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                  Aucune mission dans cette catégorie.
                </div>
              ) : (
                <div className="mt-2 divide-y divide-slate-200/70 dark:divide-white/8">
                  {filteredTasks.map(renderTaskCard)}
                </div>
              )}
            </section>
          )}

          {/* ================= TAB: PROFILE ================= */}
          {tab === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <section className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6 space-y-4">
                <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                  Identité institutionnelle
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Ces informations officielles sont administrées exclusivement par la direction PEKDEV.
                </p>
                <dl className="divide-y divide-slate-200/70 dark:divide-white/8 text-xs">
                  {[
                    { k: 'Matricule', v: member.memberCode, mono: true },
                    { k: 'Nom complet', v: member.displayName },
                    { k: 'Rôle plateforme', v: ROLE_LABELS[authState.user.role] || authState.user.role },
                    { k: 'Statut', v: STATUS_LABELS[member.status] || member.status },
                    { k: 'Département', v: member.assignments[0]?.departmentName || 'Direction générale' },
                    { k: 'Poste', v: member.assignments[0]?.positionTitle || '—' },
                    { k: 'Email vérifié', v: authState.user.email },
                    { k: 'Date d’adhésion', v: formatDateShort(member.joinedAt), mono: true },
                  ].map((item) => (
                    <div key={item.k} className="py-2.5 flex items-center justify-between gap-3">
                      <dt className="text-slate-500 dark:text-slate-400 shrink-0">{item.k}</dt>
                      <dd
                        className={`font-semibold text-[#062b55] dark:text-slate-100 text-right truncate ${
                          item.mono ? 'font-mono-tabular' : ''
                        }`}
                      >
                        {item.v}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>

              <section className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6">
                <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
                  Informations modifiables &amp; confidentialité
                </h2>
                <form onSubmit={handleSaveProfile} className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="md:col-span-2">
                    <label className={labelCls}>Biographie professionnelle</label>
                    <textarea
                      rows={4}
                      value={form.biography}
                      onChange={(e) => setForm({ ...form, biography: e.target.value })}
                      placeholder="Décrivez votre parcours, vos domaines d'expertise et votre contribution chez PEKDEV."
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Téléphone professionnel</label>
                    <input
                      value={form.professionalPhone}
                      onChange={(e) => setForm({ ...form, professionalPhone: e.target.value })}
                      placeholder="+257 …"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>LinkedIn</label>
                    <input
                      value={form.linkedinUrl}
                      onChange={(e) => setForm({ ...form, linkedinUrl: e.target.value })}
                      placeholder="https://linkedin.com/in/…"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>GitHub</label>
                    <input
                      value={form.githubUrl}
                      onChange={(e) => setForm({ ...form, githubUrl: e.target.value })}
                      placeholder="https://github.com/…"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Portfolio / Site web</label>
                    <input
                      value={form.portfolioUrl}
                      onChange={(e) => setForm({ ...form, portfolioUrl: e.target.value })}
                      placeholder="https://…"
                      className={inputCls}
                    />
                  </div>

                  <div className="md:col-span-2 pt-3 border-t border-slate-200/80 dark:border-white/10 space-y-2.5 text-xs">
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.showEmailPublic}
                        onChange={(e) =>
                          setForm({ ...form, showEmailPublic: e.target.checked })
                        }
                        className="accent-[#ff7a00] mt-0.5"
                      />
                      <span>
                        <span className="font-semibold text-[#062b55] dark:text-white block">
                          Afficher mon adresse email publiquement
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          Visible uniquement sur la page Notre équipe et votre fiche membre.
                        </span>
                      </span>
                    </label>
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.showPhonePublic}
                        onChange={(e) =>
                          setForm({ ...form, showPhonePublic: e.target.checked })
                        }
                        className="accent-[#ff7a00] mt-0.5"
                      />
                      <span>
                        <span className="font-semibold text-[#062b55] dark:text-white block">
                          Afficher mon numéro de téléphone publiquement
                        </span>
                        <span className="text-slate-500 dark:text-slate-400">
                          Désactivé par défaut pour protéger votre vie privée.
                        </span>
                      </span>
                    </label>
                  </div>

                  <div className="md:col-span-2 pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#062b55] hover:bg-[#0b3c73] dark:bg-[#ff7a00] dark:hover:bg-[#ff9d2e] disabled:opacity-60 px-5 py-2.5 text-xs font-bold text-white transition-colors"
                    >
                      <Save className="h-3.5 w-3.5" />
                      <span>{saving ? 'Enregistrement…' : 'Enregistrer les modifications'}</span>
                    </button>
                  </div>
                </form>
              </section>
            </div>
          )}

          {/* ================= TAB: DOCUMENTS ================= */}
          {tab === 'documents' && (
            <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white flex items-center gap-2">
                  <FileText className="h-4 w-4 text-[#ff7a00]" />
                  <span>Mes documents &amp; attestations ({data.documents.length})</span>
                </h2>
                <button
                  type="button"
                  disabled={requestingAttestation}
                  onClick={handleRequestAttestation}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-60 px-3.5 py-1.5 text-xs font-bold text-white"
                >
                  <FileCheck className="h-3.5 w-3.5" />
                  <span>Demander une attestation</span>
                </button>
              </div>
              {data.documents.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Aucun document officiel n&apos;a encore été émis pour votre compte.
                  </p>
                  <button
                    type="button"
                    onClick={handleRequestAttestation}
                    className="text-xs font-bold text-[#ff7a00] hover:underline"
                  >
                    Faire une première demande d&apos;attestation
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-6">
                  {data.documents.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl border border-slate-200 dark:border-white/10 p-4 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#ff7a00]">
                            {DOC_TYPE_LABELS[d.documentType] || d.documentType}
                          </span>
                          <span className="font-mono-tabular">{formatDateShort(d.createdAt)}</span>
                        </div>
                        <div className="mt-1 font-display text-sm font-bold text-[#062b55] dark:text-white">
                          {d.title}
                        </div>
                        {d.contentSummary && (
                          <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {d.contentSummary}
                          </p>
                        )}
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(d)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#062b55] dark:text-orange-300 hover:underline"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>Aperçu &amp; impression</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* ================= TAB: DIRECTORY ================= */}
          {tab === 'directory' && (
            <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#ff7a00]" />
                  <span>Annuaire interne ({filteredDirectory.length})</span>
                </h2>
                <div className="flex flex-wrap gap-2">
                  <div className="relative">
                    <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      placeholder="Rechercher un membre…"
                      value={dirSearch}
                      onChange={(e) => setDirSearch(e.target.value)}
                      className={`${inputCls} pl-9 sm:w-56`}
                    />
                  </div>
                  <select
                    value={dirDeptFilter}
                    onChange={(e) => setDirDeptFilter(e.target.value)}
                    aria-label="Filtrer par département"
                    className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-xs font-medium"
                  >
                    <option value="all">Tous départements</option>
                    {directoryDepartments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredDirectory.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-500">
                  Aucun membre trouvé pour cette recherche.
                </div>
              ) : (
                <div className="divide-y divide-slate-200/70 dark:divide-white/8">
                  {filteredDirectory.map((m) => (
                    <div
                      key={m.id}
                      className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {m.profilePhoto ? (
                          <img
                            src={m.profilePhoto}
                            alt={m.displayName}
                            className="h-10 w-10 rounded-full object-cover border border-slate-200 dark:border-white/15 shrink-0"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-full bg-[#062b55] text-white flex items-center justify-center font-display text-xs font-bold shrink-0">
                            {m.firstName.slice(0, 1)}
                            {m.lastName.slice(0, 1)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#062b55] dark:text-white truncate">
                            {m.displayName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {m.assignments[0]?.positionTitle || STATUS_LABELS[m.status]} ·{' '}
                            {m.assignments[0]?.departmentName || 'Direction générale'}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs shrink-0">
                        <span className="font-mono-tabular text-slate-400">{m.memberCode}</span>
                        {m.showEmailPublic && m.professionalEmail && (
                          <a
                            href={`mailto:${m.professionalEmail}`}
                            className="inline-flex items-center gap-1 font-semibold text-[#062b55] dark:text-slate-200 hover:text-[#ff7a00]"
                          >
                            <Mail className="h-3.5 w-3.5" />
                            <span className="hidden md:inline">{m.professionalEmail}</span>
                          </a>
                        )}
                        {m.showPhonePublic && m.professionalPhone && (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <Phone className="h-3.5 w-3.5" />
                            <span className="hidden md:inline font-mono-tabular">{m.professionalPhone}</span>
                          </span>
                        )}
                        {m.linkedinUrl && (
                          <a
                            href={m.linkedinUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#ff7a00] hover:underline"
                          >
                            <span>LinkedIn</span>
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'messages' && <MessagingPanel onNotify={onNotify} />}

          {tab === 'reports' && <ReportsPanel onNotify={onNotify} />}

          <DashboardBottomBar
            ariaLabel="Navigation rapide de l'espace membre"
            items={[
              { id: 'overview', label: 'Accueil', icon: LayoutDashboard, active: tab === 'overview', onClick: () => setTab('overview') },
              { id: 'tasks', label: 'Missions', icon: FolderKanban, active: tab === 'tasks', badge: data.tasks.filter((t) => t.status !== 'done').length, onClick: () => setTab('tasks') },
              { id: 'messages', label: 'Messages', icon: MessageSquare, active: tab === 'messages', onClick: () => setTab('messages') },
              { id: 'reports', label: 'Rapports', icon: FileText, active: tab === 'reports', onClick: () => setTab('reports') },
              { id: 'profile', label: 'Profil', icon: UserCircle, active: tab === 'profile', onClick: () => setTab('profile') },
            ]}
          />
        </>
      )}

      {/* Document Preview & Print Modal */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/15 p-8 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 dark:border-white/10 pb-4">
              <div>
                <div className="text-xs font-semibold text-[#ff7a00]">
                  PEKDEV — {DOC_TYPE_LABELS[previewDoc.documentType] || previewDoc.documentType}
                </div>
                <h3 className="mt-1 font-display text-xl font-extrabold text-[#062b55] dark:text-white">
                  {previewDoc.title}
                </h3>
                <div className="mt-1 text-xs text-slate-500 font-mono-tabular">
                  Émis le {formatDateShort(previewDoc.createdAt)} · Réf. PKD-DOC-{previewDoc.id}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="no-print p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              <p>
                Bénéficiaire : <strong className="text-[#062b55] dark:text-white">{member?.displayName}</strong>{' '}
                (<span className="font-mono-tabular">{member?.memberCode}</span>)
              </p>
              <p>{previewDoc.contentSummary || 'Document officiel certifié par la direction PEKDEV.'}</p>
            </div>
            <div className="no-print pt-4 border-t border-slate-200 dark:border-white/10 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#062b55] hover:bg-[#0b3c73] dark:bg-[#ff7a00] px-4 py-2 text-xs font-bold text-white"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Imprimer / PDF</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
