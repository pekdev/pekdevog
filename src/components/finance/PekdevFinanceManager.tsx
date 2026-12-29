import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  CheckCircle2,
  Download,
  Edit3,
  FileBarChart2,
  FileSpreadsheet,
  History,
  LayoutDashboard,
  Lock,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import {
  computeContributionSplit,
  formatFBuExact,
  type PfmCalculationMode,
} from '../../lib/pfmMath.ts';
import {
  exportCashboxExcel,
  exportMemberStatementPdf,
  exportPfmOfficialReportPdf,
  PFM_CASHBOX_CATEGORY_LABELS,
  PFM_REPORT_LABELS,
  type PfmPdfActivity,
  type PfmPdfCashboxEntry,
  type PfmPdfMember,
  type PfmReportType,
} from '../../lib/pfmPdf.ts';
import type { AuthMeResponse } from '../../types.ts';
import { IMAGE_MAP } from '../../types.ts';
import { DashboardBottomBar } from '../DashboardBottomBar.tsx';
import { ImageUploader } from '../ImageUploader.tsx';
import {
  PfmCashboxEvolutionChart,
  PfmExpensesByCategoryChart,
  PfmMemberContributionsChart,
  PfmMonthlyRevenueExpenseChart,
} from './PfmCharts.tsx';

type PfmTab = 'dashboard' | 'members' | 'activities' | 'cashbox' | 'reports' | 'alerts' | 'settings';

interface PfmMember extends PfmPdfMember {
  userId: number | null;
  financeRole: string;
  photoUrl: string | null;
  emailPhotoUrl?: string | null;
}

interface PfmActivity extends PfmPdfActivity {
  description: string;
  deficitAuthorized: boolean;
  isPosted: boolean;
  receiptRef: string;
  receiptImageUrl: string | null;
  observations: string;
}

interface PfmCashboxEntry extends PfmPdfCashboxEntry {
  receiptImageUrl: string | null;
  cancelledReason: string;
}

interface PfmAuditLog {
  id: number;
  actorEmail: string;
  action: string;
  entityType: string;
  details: string;
  createdAt: string;
}

interface PfmAlert {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
}

interface PfmOverview {
  accessLevel: 'dg' | 'treasurer' | 'manager' | 'member';
  canManageFinance: boolean;
  canValidate: boolean;
  canAuthorizeDeficit: boolean;
  canManageMembers: boolean;
  canManageSettings: boolean;
  myMember: PfmMember | null;
  members: PfmMember[];
  activities: PfmActivity[];
  cashbox: PfmCashboxEntry[];
  auditLogs: PfmAuditLog[];
  settings: {
    lowBalanceThreshold: number;
    historicalTarget: number;
    defaultCalculationMode: PfmCalculationMode;
    lastBackupAt: string | null;
  };
  kpis: {
    totalRevenue: number;
    totalExpenses: number;
    totalRemunerations: number;
    totalCommissions: number;
    totalCashboxDeposited: number;
    totalWithdrawals: number;
    availableBalance: number;
    pekdevContribution: number;
    membersContribution: number;
    activitiesCount: number;
    activeMembersCount: number;
    currentMonthActivitiesCount: number;
    reconciliationDelta: number;
  };
  alerts: PfmAlert[];
}

const ROLE_TITLES = [
  'Directeur général',
  'Manager général',
  'Trésorier',
  'Responsable technique',
  'Responsable du développement',
  'Responsable communication et marketing',
  'Membre',
];

const SERVICE_CATEGORIES = [
  'Développement Web & Mobile',
  'Design & Création graphique',
  'Imprimerie',
  'Réseaux & Systèmes',
  'PEKDEV Academy',
  'Studio & Média',
  'Conseil & Maintenance',
];

const inputCls =
  'w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-sm text-[#062b55] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#ff7a00]/40 focus:border-[#ff7a00]';
const labelCls = 'block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1';

export function PekdevFinanceManager({
  authState,
  darkMode,
  onSignIn,
  onNotify,
  onOpenOffline,
}: {
  authState: AuthMeResponse | null;
  darkMode: boolean;
  onSignIn: () => void;
  onNotify: (msg: string) => void;
  onOpenOffline?: () => void;
}) {
  const [data, setData] = useState<PfmOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<PfmTab>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Dashboard Filters
  const [filterMonth, setFilterMonth] = useState('');
  const [filterYear, setFilterYear] = useState('');
  const [filterMemberId, setFilterMemberId] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');

  // Forms visibility
  const [showMemberForm, setShowMemberForm] = useState(false);
  const [editingMemberId, setEditingMemberId] = useState<number | null>(null);
  const [showActivityForm, setShowActivityForm] = useState(false);
  const [showCashboxForm, setShowCashboxForm] = useState(false);
  const [cashboxSearch, setCashboxSearch] = useState('');

  // Report selector
  const [reportType, setReportType] = useState<PfmReportType>('monthly');
  const [reportPeriodLabel, setReportPeriodLabel] = useState(
    new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }),
  );

  // Member CRUD Form
  const [memberForm, setMemberForm] = useState({
    fullName: '',
    nickname: '',
    phone: '',
    email: '',
    roleTitle: 'Membre',
    financeRole: 'member' as 'dg' | 'general_manager' | 'treasurer' | 'member',
    isActive: true,
    photoUrl: null as string | null,
  });

  // Activity CRUD Form
  const today = new Date().toISOString().slice(0, 10);
  const [activityForm, setActivityForm] = useState({
    activityDate: today,
    serviceName: '',
    serviceCategory: SERVICE_CATEGORIES[0],
    description: '',
    clientName: '',
    totalRevenue: '',
    totalExpenses: '0',
    calculationMode: 'automatic' as PfmCalculationMode,
    historicalMemberContribution: '',
    historicalPekdevContribution: '',
    paymentStatus: 'paid' as 'pending' | 'partial' | 'paid',
    validateNow: true,
    deficitAuthorized: false,
    receiptRef: '',
    receiptImageUrl: null as string | null,
    observations: '',
    participants: [] as Array<{ pfmMemberId: number; remuneration: number; commission: number }>,
  });

  // Cashbox Form
  const [cashboxForm, setCashboxForm] = useState({
    entryDate: today,
    direction: 'out' as 'in' | 'out',
    category: 'material_purchase',
    amount: '',
    description: '',
    counterparty: '',
    receiptRef: '',
    receiptImageUrl: null as string | null,
  });

  // Settings Form
  const [settingsDraft, setSettingsDraft] = useState({
    lowBalanceThreshold: '25000',
    historicalTarget: '87500',
    defaultCalculationMode: 'automatic' as PfmCalculationMode,
  });

  const load = useCallback(async () => {
    if (!authState) {
      setLoading(false);
      return;
    }
    try {
      const res = await authFetch('/api/pfm/overview');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Erreur de chargement.');
      setData(json);
      setSettingsDraft({
        lowBalanceThreshold: String(json.settings.lowBalanceThreshold),
        historicalTarget: String(json.settings.historicalTarget),
        defaultCalculationMode: json.settings.defaultCalculationMode,
      });
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur réseau.');
    } finally {
      setLoading(false);
    }
  }, [authState, onNotify]);

  useEffect(() => {
    load();
  }, [load]);

  const liveSplit = useMemo(
    () =>
      computeContributionSplit({
        totalRevenue: Number(activityForm.totalRevenue || 0),
        totalExpenses: Number(activityForm.totalExpenses || 0),
        participants: activityForm.participants,
        calculationMode: activityForm.calculationMode,
        historicalMemberContribution:
          activityForm.calculationMode === 'historical' && activityForm.historicalMemberContribution
            ? Number(activityForm.historicalMemberContribution)
            : undefined,
        historicalPekdevContribution:
          activityForm.calculationMode === 'historical' && activityForm.historicalPekdevContribution
            ? Number(activityForm.historicalPekdevContribution)
            : undefined,
      }),
    [activityForm],
  );

  const filteredActivities = useMemo(() => {
    if (!data) return [];
    return data.activities.filter((a) => {
      if (filterMonth && !a.activityDate.startsWith(filterMonth)) return false;
      if (filterYear && !a.activityDate.startsWith(filterYear)) return false;
      if (filterCategory !== 'all' && a.serviceCategory !== filterCategory) return false;
      if (filterMemberId !== 'all') {
        const mid = Number(filterMemberId);
        if (!a.participants.some((p) => p.pfmMemberId === mid)) return false;
      }
      return true;
    });
  }, [data, filterMonth, filterYear, filterMemberId, filterCategory]);

  if (!authState) {
    return (
      <section className="max-w-xl mx-auto rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden shadow-xl">
        <div className="bg-[#062b55] text-white p-7 flex items-center gap-4 border-b-4 border-[#c9962b]">
          <div className="h-14 w-14 rounded-2xl bg-white p-2 shrink-0">
            <img src={IMAGE_MAP.logo} alt="PEKDEV" className="h-full w-full object-contain" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold">PEKDEV FINANCE MANAGER</h1>
            <p className="text-xs text-[#f0d07a]">
              Gérer avec transparence, contribuer avec équité.
            </p>
          </div>
        </div>
        <div className="p-7 text-center space-y-4">
          <Lock className="h-8 w-8 mx-auto text-[#ff7a00]" />
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Connectez-vous avec votre compte Google pour accéder à votre espace financier sécurisé PEKDEV (synchronisé sur Cloud SQL avec transactions exactes en FBu).
          </p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <button
              type="button"
              onClick={onSignIn}
              className="rounded-xl bg-[#ff7a00] hover:bg-[#ff9d2e] px-5 py-2.5 text-sm font-bold text-white"
            >
              Se connecter avec Google
            </button>
            {onOpenOffline && (
              <button
                type="button"
                onClick={onOpenOffline}
                className="rounded-xl border border-slate-200 dark:border-white/15 px-4 py-2.5 text-xs font-semibold text-[#062b55] dark:text-slate-200"
              >
                Mode hors ligne (IndexedDB)
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (loading || !data) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-10 text-center text-sm text-slate-500">
        Chargement de PEKDEV FINANCE MANAGER…
      </div>
    );
  }

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const url = editingMemberId ? `/api/pfm/members/${editingMemberId}` : '/api/pfm/members';
      const method = editingMemberId ? 'PATCH' : 'POST';
      const res = await authFetch(url, {
        method,
        body: JSON.stringify(memberForm),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Opération refusée.');
      onNotify(editingMemberId ? 'Membre financier mis à jour.' : 'Membre financier ajouté.');
      setShowMemberForm(false);
      setEditingMemberId(null);
      setMemberForm({
        fullName: '',
        nickname: '',
        phone: '',
        email: '',
        roleTitle: 'Membre',
        financeRole: 'member',
        isActive: true,
        photoUrl: null,
      });
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/pfm/activities', {
        method: 'POST',
        body: JSON.stringify({
          ...activityForm,
          totalRevenue: Math.round(Number(activityForm.totalRevenue || 0)),
          totalExpenses: Math.round(Number(activityForm.totalExpenses || 0)),
          historicalMemberContribution: activityForm.historicalMemberContribution
            ? Math.round(Number(activityForm.historicalMemberContribution))
            : undefined,
          historicalPekdevContribution: activityForm.historicalPekdevContribution
            ? Math.round(Number(activityForm.historicalPekdevContribution))
            : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Création refusée.');
      onNotify('Activité financière enregistrée avec répartition exacte.');
      setShowActivityForm(false);
      setActivityForm({
        activityDate: today,
        serviceName: '',
        serviceCategory: SERVICE_CATEGORIES[0],
        description: '',
        clientName: '',
        totalRevenue: '',
        totalExpenses: '0',
        calculationMode: data.settings.defaultCalculationMode,
        historicalMemberContribution: '',
        historicalPekdevContribution: '',
        paymentStatus: 'paid',
        validateNow: true,
        deficitAuthorized: false,
        receiptRef: '',
        receiptImageUrl: null,
        observations: '',
        participants: [],
      });
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleCreateCashbox = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/pfm/cashbox', {
        method: 'POST',
        body: JSON.stringify({
          ...cashboxForm,
          amount: Math.round(Number(cashboxForm.amount || 0)),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Écriture refusée.');
      onNotify('Mouvement de caisse enregistré.');
      setShowCashboxForm(false);
      setCashboxForm({
        entryDate: today,
        direction: 'out',
        category: 'material_purchase',
        amount: '',
        description: '',
        counterparty: '',
        receiptRef: '',
        receiptImageUrl: null,
      });
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleBackupDownload = async () => {
    try {
      const res = await authFetch('/api/pfm/backup');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Sauvegarde refusée.');
      const blob = new Blob([JSON.stringify(json, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pekdev-finance-manager-backup-${today}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Sauvegarde JSON complète téléchargée.');
      await load();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const toggleParticipant = (memberId: number) => {
    setActivityForm((prev) => {
      const exists = prev.participants.some((p) => p.pfmMemberId === memberId);
      if (exists) {
        return {
          ...prev,
          participants: prev.participants.filter((p) => p.pfmMemberId !== memberId),
        };
      }
      return {
        ...prev,
        participants: [...prev.participants, { pfmMemberId: memberId, remuneration: 0, commission: 0 }],
      };
    });
  };

  const isMemberOnly = data.accessLevel === 'member';
  const navItems: Array<{ id: PfmTab; label: string; icon: typeof LayoutDashboard }> = isMemberOnly
    ? [
        { id: 'dashboard', label: 'Mon espace', icon: LayoutDashboard },
        { id: 'activities', label: 'Mes activités', icon: Award },
        { id: 'reports', label: 'Mon relevé PDF', icon: FileBarChart2 },
      ]
    : [
        { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
        { id: 'members', label: 'Membres', icon: Users },
        { id: 'activities', label: 'Activités', icon: Award },
        { id: 'cashbox', label: 'Caisse', icon: Wallet },
        { id: 'reports', label: 'Rapports PDF', icon: FileBarChart2 },
        { id: 'alerts', label: 'Alertes & Audit', icon: Bell },
        ...(data.canManageSettings
          ? [{ id: 'settings' as PfmTab, label: 'Paramètres', icon: Settings }]
          : []),
      ];

  const responsibleName = authState.user.displayName || authState.user.email;

  return (
    <div className="space-y-5 pb-20 lg:pb-6">
      {/* Executive Header with Gold Recognition Accent */}
      <header className="no-print rounded-2xl bg-[#062b55] text-white p-5 border border-[#c9962b]/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="h-12 w-12 rounded-2xl bg-white p-1.5 shrink-0 border-2 border-[#c9962b]">
            <img src={IMAGE_MAP.logo} alt="PEKDEV" className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-lg md:text-2xl font-extrabold tracking-tight truncate">
              PEKDEV FINANCE MANAGER
            </h1>
            <p className="text-[11px] text-[#f0d07a] font-semibold truncate">
              Gérer avec transparence, contribuer avec équité. · PEKDEV – Digital Solutions &amp; Innovation
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden lg:inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-2 text-xs font-semibold"
            title="Réduire / déployer le menu"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-semibold"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Actualiser</span>
          </button>
          <div className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-2.5 py-1.5">
            {authState.user.photoUrl ? (
              <img
                src={authState.user.photoUrl}
                alt={responsibleName}
                className="h-6 w-6 rounded-full object-cover border border-[#c9962b]"
                referrerPolicy="no-referrer"
              />
            ) : (
              <span className="h-6 w-6 rounded-full bg-[#ff7a00] text-[10px] font-bold flex items-center justify-center">
                {responsibleName.slice(0, 1).toUpperCase()}
              </span>
            )}
            <span className="text-[11px] font-semibold text-orange-200">
              {data.accessLevel === 'dg'
                ? 'DG / Admin'
                : data.accessLevel === 'treasurer'
                  ? 'Trésorier'
                  : data.accessLevel === 'manager'
                    ? 'Manager'
                    : 'Membre'}
            </span>
          </div>
        </div>
      </header>

      <div className="flex flex-col lg:flex-row gap-5">
        {/* Retractable Internal Sidebar (Desktop) */}
        <aside
          className={`hidden lg:flex flex-col shrink-0 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-2.5 gap-1 self-start transition-all ${
            sidebarCollapsed ? 'w-16' : 'w-56'
          }`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#062b55] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/8'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#f0d07a]' : ''}`} />
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
          {onOpenOffline && (
            <button
              type="button"
              onClick={onOpenOffline}
              className="mt-2 pt-2 border-t border-slate-100 dark:border-white/10 flex items-center gap-2.5 rounded-xl px-3 py-2 text-[11px] font-semibold text-[#ff7a00] hover:bg-[#ff7a00]/10"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              {!sidebarCollapsed && <span className="truncate">Mode hors ligne</span>}
            </button>
          )}
        </aside>

        {/* Main Panel Content */}
        <div className="flex-1 min-w-0 space-y-5">
          {/* ================= TAB: DASHBOARD ================= */}
          {tab === 'dashboard' && (
            <div className="space-y-5">
              {/* Alerts Strip */}
              {data.alerts.length > 0 && (
                <div className="space-y-2">
                  {data.alerts.slice(0, 3).map((al) => (
                    <div
                      key={al.id}
                      className={`rounded-xl border px-4 py-2.5 flex items-start gap-2.5 text-xs ${
                        al.severity === 'critical'
                          ? 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-800/50 text-red-800 dark:text-red-200'
                          : al.severity === 'warning'
                            ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/50 text-amber-800 dark:text-amber-200'
                            : 'bg-sky-50 dark:bg-sky-950/35 border-sky-200 dark:border-sky-800/50 text-sky-800 dark:text-sky-200'
                      }`}
                    >
                      <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                      <div>
                        <strong>{al.title}</strong> — {al.message}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Filters Bar */}
              {!isMemberOnly && (
                <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-3.5 flex flex-wrap items-center gap-2.5 text-xs">
                  <input
                    type="month"
                    value={filterMonth}
                    onChange={(e) => setFilterMonth(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-2.5 py-1.5"
                    aria-label="Filtrer par mois"
                  />
                  <input
                    type="number"
                    placeholder="Année"
                    value={filterYear}
                    onChange={(e) => setFilterYear(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-2.5 py-1.5 w-24"
                  />
                  <select
                    value={filterMemberId}
                    onChange={(e) => setFilterMemberId(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-2.5 py-1.5"
                  >
                    <option value="all">Tous les membres</option>
                    {data.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-2.5 py-1.5"
                  >
                    <option value="all">Toutes catégories</option>
                    {SERVICE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* 11 KPIs Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
                {!isMemberOnly ? (
                  <>
                    <div className="rounded-2xl bg-[#062b55] text-white p-4 border border-[#c9962b]/40">
                      <div className="text-[11px] font-semibold text-[#f0d07a]">
                        Solde disponible en caisse
                      </div>
                      <div className="mt-1.5 font-display text-2xl font-extrabold font-mono-tabular">
                        {formatFBuExact(data.kpis.availableBalance)}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-300">
                        Total versé : {formatFBuExact(data.kpis.totalCashboxDeposited)}
                      </div>
                    </div>

                    <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-[#c9962b]/40 p-4">
                      <div className="text-[11px] font-semibold text-[#b8861e] dark:text-[#f0d07a]">
                        Contribution cumulée PEKDEV (+1)
                      </div>
                      <div className="mt-1.5 font-display text-xl font-extrabold font-mono-tabular text-[#062b55] dark:text-white">
                        {formatFBuExact(data.kpis.pekdevContribution)}
                      </div>
                      <div className="mt-1 text-[11px] text-slate-500">
                        Membres : {formatFBuExact(data.kpis.membersContribution)}
                      </div>
                    </div>

                    {[
                      { label: 'Recettes totales', val: formatFBuExact(data.kpis.totalRevenue) },
                      { label: 'Dépenses totales', val: formatFBuExact(data.kpis.totalExpenses) },
                      { label: 'Rémunérations totales', val: formatFBuExact(data.kpis.totalRemunerations) },
                      { label: 'Commissions totales', val: formatFBuExact(data.kpis.totalCommissions) },
                      { label: 'Activités réalisées', val: `${data.kpis.activitiesCount} (${data.kpis.currentMonthActivitiesCount} ce mois)` },
                      { label: 'Membres actifs', val: String(data.kpis.activeMembersCount) },
                    ].map((k) => (
                      <div
                        key={k.label}
                        className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4"
                      >
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{k.label}</div>
                        <div className="mt-1.5 font-display text-lg font-extrabold font-mono-tabular text-[#062b55] dark:text-white">
                          {k.val}
                        </div>
                      </div>
                    ))}
                  </>
                ) : (
                  <>
                    <div className="rounded-2xl bg-[#062b55] text-white p-4 border border-[#c9962b]/40">
                      <div className="text-[11px] text-[#f0d07a]">Mes contributions cumulées</div>
                      <div className="mt-1.5 font-display text-xl font-extrabold font-mono-tabular">
                        {formatFBuExact(data.kpis.membersContribution)}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4">
                      <div className="text-[11px] text-slate-500">Mes rémunérations</div>
                      <div className="mt-1.5 font-display text-xl font-extrabold font-mono-tabular">
                        {formatFBuExact(data.kpis.totalRemunerations)}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4">
                      <div className="text-[11px] text-slate-500">Mes commissions</div>
                      <div className="mt-1.5 font-display text-xl font-extrabold font-mono-tabular">
                        {formatFBuExact(data.kpis.totalCommissions)}
                      </div>
                    </div>
                    <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4">
                      <div className="text-[11px] text-slate-500">Activités participées</div>
                      <div className="mt-1.5 font-display text-xl font-extrabold font-mono-tabular">
                        {data.kpis.activitiesCount}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* Historical Reconciliation Checker (87 500 FBu target) */}
              {!isMemberOnly && (
                <div className="rounded-2xl bg-[#fffaf2] dark:bg-[#0d1b2b] border border-[#c9962b]/50 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5">
                    <Award className="h-5 w-5 text-[#c9962b] shrink-0" />
                    <div>
                      <div className="font-bold text-[#062b55] dark:text-white">
                        Contrôle de réconciliation caisse (référence historique :{' '}
                        {formatFBuExact(data.settings.historicalTarget)})
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        Total versé validé :{' '}
                        <strong className="font-mono-tabular">
                          {formatFBuExact(data.kpis.totalCashboxDeposited)}
                        </strong>{' '}
                        · Écart :{' '}
                        <strong
                          className={`font-mono-tabular ${
                            data.kpis.reconciliationDelta === 0
                              ? 'text-emerald-600'
                              : 'text-[#ff7a00]'
                          }`}
                        >
                          {data.kpis.reconciliationDelta === 0
                            ? '0 FBu (conforme)'
                            : `${formatFBuExact(data.kpis.reconciliationDelta)}`}
                        </strong>
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-[#b8861e] dark:text-[#f0d07a]">
                    Mode : {data.settings.defaultCalculationMode === 'historical' ? 'Historique' : 'Automatique (exact BigInt)'}
                  </span>
                </div>
              )}

              {/* 4 Chart.js Charts Grid */}
              {!isMemberOnly && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4">
                    <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white mb-2">
                      Recettes vs Dépenses mensuelles
                    </h3>
                    <div className="h-[220px]">
                      <PfmMonthlyRevenueExpenseChart
                        activities={filteredActivities}
                        cashbox={data.cashbox}
                        darkMode={darkMode}
                      />
                    </div>
                  </div>
                  <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4">
                    <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white mb-2">
                      Évolution du solde de caisse
                    </h3>
                    <div className="h-[220px]">
                      <PfmCashboxEvolutionChart cashbox={data.cashbox} darkMode={darkMode} />
                    </div>
                  </div>
                  <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4">
                    <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white mb-2">
                      Contributions cumulées par membre (+ PEKDEV)
                    </h3>
                    <div className="h-[220px]">
                      <PfmMemberContributionsChart
                        members={data.members}
                        pekdevContribution={data.kpis.pekdevContribution}
                        darkMode={darkMode}
                      />
                    </div>
                  </div>
                  <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4">
                    <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white mb-2">
                      Dépenses par catégorie
                    </h3>
                    <div className="h-[220px]">
                      <PfmExpensesByCategoryChart
                        cashbox={data.cashbox}
                        activitiesExpenses={filteredActivities
                          .filter((a) => a.validationStatus === 'validated')
                          .reduce((s, a) => s + a.totalExpenses, 0)}
                        darkMode={darkMode}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ================= TAB: MEMBERS (with Admin Photo CRUD) ================= */}
          {tab === 'members' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#062b55] dark:text-white">
                    Membres financiers PEKDEV ({data.members.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Utilise la photo du compte email si disponible, ou la photo CRUD gérée par l’admin.
                  </p>
                </div>
                {data.canManageMembers && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMemberId(null);
                      setMemberForm({
                        fullName: '',
                        nickname: '',
                        phone: '',
                        email: '',
                        roleTitle: 'Membre',
                        financeRole: 'member',
                        isActive: true,
                        photoUrl: null,
                      });
                      setShowMemberForm((p) => !p);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Ajouter un membre</span>
                  </button>
                )}
              </div>

              {showMemberForm && data.canManageMembers && (
                <form
                  onSubmit={handleSaveMember}
                  className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-[#ff7a00]/40 p-5 space-y-4"
                >
                  <ImageUploader
                    label="Photo du membre (CRUD Admin)"
                    value={memberForm.photoUrl}
                    onChange={(val) => setMemberForm({ ...memberForm, photoUrl: val })}
                    onError={onNotify}
                    circular
                  />
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className={labelCls}>Nom complet *</label>
                      <input
                        required
                        value={memberForm.fullName}
                        onChange={(e) => setMemberForm({ ...memberForm, fullName: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Surnom</label>
                      <input
                        value={memberForm.nickname}
                        onChange={(e) => setMemberForm({ ...memberForm, nickname: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Téléphone</label>
                      <input
                        value={memberForm.phone}
                        onChange={(e) => setMemberForm({ ...memberForm, phone: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Email (associe photo Google)</label>
                      <input
                        type="email"
                        value={memberForm.email}
                        onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Fonction dans PEKDEV</label>
                      <select
                        value={memberForm.roleTitle}
                        onChange={(e) => setMemberForm({ ...memberForm, roleTitle: e.target.value })}
                        className={inputCls}
                      >
                        {ROLE_TITLES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Rôle permissions</label>
                      <select
                        value={memberForm.financeRole}
                        onChange={(e) =>
                          setMemberForm({
                            ...memberForm,
                            financeRole: e.target.value as 'dg' | 'general_manager' | 'treasurer' | 'member',
                          })
                        }
                        className={inputCls}
                      >
                        <option value="dg">Directeur général</option>
                        <option value="general_manager">Manager général</option>
                        <option value="treasurer">Trésorier</option>
                        <option value="member">Membre</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowMemberForm(false)}
                      className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      className="rounded-lg bg-[#062b55] px-4 py-2 text-xs font-bold text-white"
                    >
                      {editingMemberId ? 'Mettre à jour' : 'Enregistrer'}
                    </button>
                  </div>
                </form>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {data.members.map((m) => (
                  <div
                    key={m.id}
                    className={`rounded-2xl bg-white dark:bg-[#0d1b2b] border p-4 space-y-3 ${
                      m.isActive ? 'border-slate-200 dark:border-white/10' : 'border-dashed border-slate-300 opacity-70'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {m.photoUrl ? (
                        <img
                          src={m.photoUrl}
                          alt={m.fullName}
                          className="h-12 w-12 rounded-full object-cover border-2 border-[#c9962b]"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="h-12 w-12 rounded-full bg-[#062b55] text-white font-bold flex items-center justify-center">
                          {m.fullName.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-sm text-[#062b55] dark:text-white truncate">
                          {m.fullName}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {m.memberCode} · {m.roleTitle}
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center text-[11px] bg-slate-50 dark:bg-white/5 rounded-xl p-2.5">
                      <div>
                        <div className="text-slate-400">Contrib.</div>
                        <div className="font-bold font-mono-tabular text-[#b8861e] dark:text-[#f0d07a]">
                          {formatFBuExact(m.totalContribution)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">Rémun.</div>
                        <div className="font-bold font-mono-tabular">
                          {formatFBuExact(m.totalRemuneration)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400">Comm.</div>
                        <div className="font-bold font-mono-tabular">
                          {formatFBuExact(m.totalCommission)}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500">{m.activitiesCount} activité(s)</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            exportMemberStatementPdf({
                              member: m,
                              activities: data.activities.filter(
                                (a) => a.validationStatus === 'validated',
                              ),
                              responsibleName,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[#062b55] text-white px-2.5 py-1 text-[11px] font-semibold"
                        >
                          <Download className="h-3 w-3" />
                          <span>Relevé PDF</span>
                        </button>
                        {data.canManageMembers && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMemberId(m.id);
                              setMemberForm({
                                fullName: m.fullName,
                                nickname: m.nickname,
                                phone: m.phone,
                                email: m.email,
                                roleTitle: m.roleTitle,
                                financeRole: m.financeRole as 'dg' | 'general_manager' | 'treasurer' | 'member',
                                isActive: m.isActive,
                                photoUrl: m.photoUrl,
                              });
                              setShowMemberForm(true);
                            }}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-white/15"
                            title="Modifier"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= TAB: ACTIVITIES & AUTOMATIC SPLIT ================= */}
          {tab === 'activities' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#062b55] dark:text-white">
                    Activités &amp; services ({data.activities.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Algorithme exact : Montant_caisse ÷ (N participants + 1 PEKDEV)
                  </p>
                </div>
                {data.canManageFinance && (
                  <button
                    type="button"
                    onClick={() => setShowActivityForm((p) => !p)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Nouvelle activité</span>
                  </button>
                )}
              </div>

              {showActivityForm && data.canManageFinance && (
                <form
                  onSubmit={handleCreateActivity}
                  className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-[#c9962b]/60 p-5 space-y-4"
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className={labelCls}>Date *</label>
                      <input
                        required
                        type="date"
                        value={activityForm.activityDate}
                        onChange={(e) =>
                          setActivityForm({ ...activityForm, activityDate: e.target.value })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Nom du service *</label>
                      <input
                        required
                        value={activityForm.serviceName}
                        onChange={(e) =>
                          setActivityForm({ ...activityForm, serviceName: e.target.value })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Catégorie</label>
                      <select
                        value={activityForm.serviceCategory}
                        onChange={(e) =>
                          setActivityForm({ ...activityForm, serviceCategory: e.target.value })
                        }
                        className={inputCls}
                      >
                        {SERVICE_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Client</label>
                      <input
                        value={activityForm.clientName}
                        onChange={(e) =>
                          setActivityForm({ ...activityForm, clientName: e.target.value })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Recette totale (FBu) *</label>
                      <input
                        required
                        type="number"
                        min={0}
                        step={1}
                        value={activityForm.totalRevenue}
                        onChange={(e) =>
                          setActivityForm({ ...activityForm, totalRevenue: e.target.value })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Dépenses liées (FBu)</label>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={activityForm.totalExpenses}
                        onChange={(e) =>
                          setActivityForm({ ...activityForm, totalExpenses: e.target.value })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Mode de répartition</label>
                      <select
                        value={activityForm.calculationMode}
                        onChange={(e) =>
                          setActivityForm({
                            ...activityForm,
                            calculationMode: e.target.value as PfmCalculationMode,
                          })
                        }
                        className={inputCls}
                      >
                        <option value="automatic">Automatique (arrondi attribué à PEKDEV)</option>
                        <option value="historical">Historique (valeurs validées manuellement)</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Statut de paiement</label>
                      <select
                        value={activityForm.paymentStatus}
                        onChange={(e) =>
                          setActivityForm({
                            ...activityForm,
                            paymentStatus: e.target.value as 'pending' | 'partial' | 'paid',
                          })
                        }
                        className={inputCls}
                      >
                        <option value="paid">Payé</option>
                        <option value="partial">Partiel</option>
                        <option value="pending">En attente</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Réf. justificatif</label>
                      <input
                        value={activityForm.receiptRef}
                        onChange={(e) =>
                          setActivityForm({ ...activityForm, receiptRef: e.target.value })
                        }
                        className={inputCls}
                      />
                    </div>
                  </div>

                  {activityForm.calculationMode === 'historical' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/40">
                      <div>
                        <label className={labelCls}>Part membre historique (FBu)</label>
                        <input
                          type="number"
                          value={activityForm.historicalMemberContribution}
                          onChange={(e) =>
                            setActivityForm({
                              ...activityForm,
                              historicalMemberContribution: e.target.value,
                            })
                          }
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Part PEKDEV historique (FBu)</label>
                        <input
                          type="number"
                          value={activityForm.historicalPekdevContribution}
                          onChange={(e) =>
                            setActivityForm({
                              ...activityForm,
                              historicalPekdevContribution: e.target.value,
                            })
                          }
                          className={inputCls}
                        />
                      </div>
                    </div>
                  )}

                  {/* Participants selection */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-[#062b55] dark:text-white">
                      Participants uniques ({activityForm.participants.length} membre(s) + 1 PEKDEV ={' '}
                      {liveSplit.contributorsCount} parts)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {data.members
                        .filter((m) => m.isActive)
                        .map((m) => {
                          const selected = activityForm.participants.some(
                            (p) => p.pfmMemberId === m.id,
                          );
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => toggleParticipant(m.id)}
                              className={`rounded-lg px-3 py-1.5 text-xs font-semibold border transition-colors ${
                                selected
                                  ? 'bg-[#062b55] text-white border-[#062b55]'
                                  : 'border-slate-200 dark:border-white/15 hover:bg-slate-50 dark:hover:bg-white/10'
                              }`}
                            >
                              {m.fullName}
                            </button>
                          );
                        })}
                    </div>

                    {activityForm.participants.map((p) => {
                      const mem = data.members.find((m) => m.id === p.pfmMemberId);
                      return (
                        <div
                          key={p.pfmMemberId}
                          className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center bg-slate-50 dark:bg-white/5 p-2.5 rounded-xl text-xs"
                        >
                          <div className="font-semibold">{mem?.fullName}</div>
                          <input
                            type="number"
                            min={0}
                            placeholder="Rémunération (FBu)"
                            value={p.remuneration || ''}
                            onChange={(e) =>
                              setActivityForm((prev) => ({
                                ...prev,
                                participants: prev.participants.map((x) =>
                                  x.pfmMemberId === p.pfmMemberId
                                    ? { ...x, remuneration: Math.max(0, Math.round(Number(e.target.value || 0))) }
                                    : x,
                                ),
                              }))
                            }
                            className={inputCls}
                          />
                          <input
                            type="number"
                            min={0}
                            placeholder="Commission (FBu)"
                            value={p.commission || ''}
                            onChange={(e) =>
                              setActivityForm((prev) => ({
                                ...prev,
                                participants: prev.participants.map((x) =>
                                  x.pfmMemberId === p.pfmMemberId
                                    ? { ...x, commission: Math.max(0, Math.round(Number(e.target.value || 0))) }
                                    : x,
                                ),
                              }))
                            }
                            className={inputCls}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Live Exact BigInt Split Preview */}
                  <div className="rounded-xl bg-[#062b55] text-white p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <div className="text-slate-300">Montant caisse</div>
                      <div className={`font-mono-tabular text-base font-extrabold ${liveSplit.isDeficit ? 'text-red-300' : 'text-[#f0d07a]'}`}>
                        {formatFBuExact(liveSplit.cashboxAmount)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-300">Nombre de parts</div>
                      <div className="font-mono-tabular text-base font-bold">
                        {liveSplit.contributorsCount} ({liveSplit.participantsCount} + PEKDEV)
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-300">Part / membre</div>
                      <div className="font-mono-tabular text-base font-bold">
                        {formatFBuExact(liveSplit.memberContribution)}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-300">Part PEKDEV</div>
                      <div className="font-mono-tabular text-base font-bold text-orange-300">
                        {formatFBuExact(liveSplit.pekdevContribution)}
                      </div>
                    </div>
                  </div>

                  <ImageUploader
                    label="Justificatif (photo reçu/facture)"
                    value={activityForm.receiptImageUrl}
                    onChange={(val) => setActivityForm({ ...activityForm, receiptImageUrl: val })}
                    onError={onNotify}
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-4 text-xs">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activityForm.validateNow}
                          onChange={(e) =>
                            setActivityForm({ ...activityForm, validateNow: e.target.checked })
                          }
                        />
                        <span>Valider immédiatement et verser en caisse</span>
                      </label>
                      {liveSplit.isDeficit && data.canAuthorizeDeficit && (
                        <label className="inline-flex items-center gap-2 text-red-600 font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activityForm.deficitAuthorized}
                            onChange={(e) =>
                              setActivityForm({
                                ...activityForm,
                                deficitAuthorized: e.target.checked,
                              })
                            }
                          />
                          <span>Autoriser ce déficit (DG)</span>
                        </label>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setShowActivityForm(false)}
                        className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold"
                      >
                        Annuler
                      </button>
                      <button
                        type="submit"
                        className="rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-4 py-2 text-xs font-bold text-white"
                      >
                        Enregistrer l’activité
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
                {data.activities.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    Aucune activité enregistrée.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 dark:bg-white/5 text-[10px] uppercase text-slate-500">
                        <tr>
                          <th className="py-3 pl-4 pr-2">Date / Réf.</th>
                          <th className="py-3 px-2">Service</th>
                          <th className="py-3 px-2 text-right">Recette</th>
                          <th className="py-3 px-2 text-right">Caisse</th>
                          <th className="py-3 px-2 text-right">Part / membre</th>
                          <th className="py-3 px-2 text-right">Part PEKDEV</th>
                          <th className="py-3 px-2">Statut</th>
                          <th className="py-3 pl-2 pr-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/8">
                        {data.activities.map((a) => (
                          <tr key={a.id}>
                            <td className="py-3 pl-4 pr-2 whitespace-nowrap font-mono-tabular">
                              <div className="font-semibold">{a.activityDate}</div>
                              <div className="text-[10px] text-slate-400">{a.reference}</div>
                            </td>
                            <td className="py-3 px-2">
                              <div className="font-bold text-[#062b55] dark:text-white">{a.serviceName}</div>
                              <div className="text-[10px] text-slate-500">
                                {a.contributorsCount} parts · {a.calculationMode}
                              </div>
                            </td>
                            <td className="py-3 px-2 text-right font-mono-tabular whitespace-nowrap">
                              {formatFBuExact(a.totalRevenue)}
                            </td>
                            <td className="py-3 px-2 text-right font-mono-tabular font-bold text-[#b8861e] dark:text-[#f0d07a] whitespace-nowrap">
                              {formatFBuExact(a.cashboxAmount)}
                            </td>
                            <td className="py-3 px-2 text-right font-mono-tabular whitespace-nowrap">
                              {formatFBuExact(a.memberContribution)}
                            </td>
                            <td className="py-3 px-2 text-right font-mono-tabular font-semibold whitespace-nowrap">
                              {formatFBuExact(a.pekdevContribution)}
                            </td>
                            <td className="py-3 px-2 whitespace-nowrap font-semibold">
                              <span
                                className={
                                  a.validationStatus === 'validated'
                                    ? 'text-emerald-600'
                                    : a.validationStatus === 'cancelled'
                                      ? 'text-red-500'
                                      : 'text-[#ff7a00]'
                                }
                              >
                                {a.validationStatus === 'validated'
                                  ? 'Validée'
                                  : a.validationStatus === 'cancelled'
                                    ? 'Annulée'
                                    : 'En attente'}
                              </span>
                            </td>
                            <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                              <div className="inline-flex gap-1">
                                {data.canValidate && a.validationStatus === 'pending' && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await authFetch(`/api/pfm/activities/${a.id}/validate`, {
                                        method: 'POST',
                                        body: JSON.stringify({ deficitAuthorized: data.canAuthorizeDeficit }),
                                      });
                                      const json = await res.json();
                                      if (!res.ok) onNotify(json.error || 'Refusé.');
                                      else {
                                        onNotify(`Activité ${a.reference} validée.`);
                                        await load();
                                      }
                                    }}
                                    className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                                    title="Valider"
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                  </button>
                                )}
                                {data.canManageSettings && a.validationStatus !== 'cancelled' && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await authFetch(`/api/pfm/activities/${a.id}/cancel`, {
                                        method: 'POST',
                                        body: JSON.stringify({ reason: 'Annulation DG' }),
                                      });
                                      if (res.ok) {
                                        onNotify(`Activité ${a.reference} annulée.`);
                                        await load();
                                      }
                                    }}
                                    className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                                    title="Annuler"
                                  >
                                    <XCircle className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= TAB: CASHBOX ================= */}
          {tab === 'cashbox' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#062b55] dark:text-white">
                    Caisse &amp; Trésorerie — Solde : {formatFBuExact(data.kpis.availableBalance)}
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    placeholder="Rechercher…"
                    value={cashboxSearch}
                    onChange={(e) => setCashboxSearch(e.target.value)}
                    className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => exportCashboxExcel(data.cashbox)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-xs font-semibold"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                    <span>Excel</span>
                  </button>
                  {data.canManageFinance && (
                    <button
                      type="button"
                      onClick={() => setShowCashboxForm((p) => !p)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] text-white px-3 py-1.5 text-xs font-bold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Mouvement</span>
                    </button>
                  )}
                </div>
              </div>

              {showCashboxForm && data.canManageFinance && (
                <form
                  onSubmit={handleCreateCashbox}
                  className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-[#ff7a00]/40 p-5 space-y-3"
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className={labelCls}>Date *</label>
                      <input
                        required
                        type="date"
                        value={cashboxForm.entryDate}
                        onChange={(e) => setCashboxForm({ ...cashboxForm, entryDate: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Sens</label>
                      <select
                        value={cashboxForm.direction}
                        onChange={(e) =>
                          setCashboxForm({ ...cashboxForm, direction: e.target.value as 'in' | 'out' })
                        }
                        className={inputCls}
                      >
                        <option value="in">Entrée d’argent</option>
                        <option value="out">Sortie / Retrait</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Catégorie</label>
                      <select
                        value={cashboxForm.category}
                        onChange={(e) => setCashboxForm({ ...cashboxForm, category: e.target.value })}
                        className={inputCls}
                      >
                        <option value="material_purchase">Achat de matériel</option>
                        <option value="admin_expense">Dépense administrative</option>
                        <option value="investment">Investissement</option>
                        <option value="transfer">Transfert</option>
                        <option value="withdrawal">Retrait de caisse</option>
                        <option value="other_income">Autre entrée</option>
                        <option value="other_expense">Autre sortie</option>
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Montant (FBu) *</label>
                      <input
                        required
                        type="number"
                        min={1}
                        step={1}
                        value={cashboxForm.amount}
                        onChange={(e) => setCashboxForm({ ...cashboxForm, amount: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Tiers / bénéficiaire</label>
                      <input
                        value={cashboxForm.counterparty}
                        onChange={(e) => setCashboxForm({ ...cashboxForm, counterparty: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>N° justificatif</label>
                      <input
                        value={cashboxForm.receiptRef}
                        onChange={(e) => setCashboxForm({ ...cashboxForm, receiptRef: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className={labelCls}>Description *</label>
                      <input
                        required
                        value={cashboxForm.description}
                        onChange={(e) => setCashboxForm({ ...cashboxForm, description: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <ImageUploader
                    label="Facture / Reçu (photo)"
                    value={cashboxForm.receiptImageUrl}
                    onChange={(val) => setCashboxForm({ ...cashboxForm, receiptImageUrl: val })}
                    onError={onNotify}
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowCashboxForm(false)}
                      className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold"
                    >
                      Annuler
                    </button>
                    <button type="submit" className="rounded-lg bg-[#062b55] px-4 py-2 text-xs font-bold text-white">
                      Enregistrer
                    </button>
                  </div>
                </form>
              )}

              <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-white/5 text-[10px] uppercase text-slate-500">
                      <tr>
                        <th className="py-3 pl-4 pr-2">Date / Réf.</th>
                        <th className="py-3 px-2">Catégorie</th>
                        <th className="py-3 px-2">Description</th>
                        <th className="py-3 px-2">Justificatif</th>
                        <th className="py-3 px-2 text-right">Montant</th>
                        <th className="py-3 pl-2 pr-4 text-right">Statut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/8">
                      {data.cashbox
                        .filter((e) =>
                          !cashboxSearch.trim()
                            ? true
                            : `${e.reference} ${e.description} ${e.counterparty} ${e.receiptRef}`
                                .toLowerCase()
                                .includes(cashboxSearch.trim().toLowerCase()),
                        )
                        .map((e) => (
                          <tr key={e.id} className={e.status === 'cancelled' ? 'opacity-50 line-through' : ''}>
                            <td className="py-3 pl-4 pr-2 font-mono-tabular whitespace-nowrap">
                              <div>{e.entryDate}</div>
                              <div className="text-[10px] text-slate-400">{e.reference}</div>
                            </td>
                            <td className="py-3 px-2 whitespace-nowrap">
                              {PFM_CASHBOX_CATEGORY_LABELS[e.category] || e.category}
                            </td>
                            <td className="py-3 px-2">{e.description}</td>
                            <td className="py-3 px-2 font-mono-tabular text-slate-500">
                              {e.receiptRef || (e.receiptImageUrl ? 'Photo jointe' : '—')}
                            </td>
                            <td
                              className={`py-3 px-2 text-right font-mono-tabular font-bold whitespace-nowrap ${
                                e.direction === 'in' ? 'text-emerald-600' : 'text-red-600'
                              }`}
                            >
                              {e.direction === 'in' ? '+' : '−'} {formatFBuExact(e.amount)}
                            </td>
                            <td className="py-3 pl-2 pr-4 text-right whitespace-nowrap">
                              {e.status === 'active' ? (
                                data.canManageSettings && e.category !== 'activity_deposit' ? (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await authFetch(`/api/pfm/cashbox/${e.id}/cancel`, {
                                        method: 'POST',
                                        body: JSON.stringify({ reason: 'Annulation caisse DG' }),
                                      });
                                      if (res.ok) {
                                        onNotify('Opération annulée (conservée dans l’historique).');
                                        await load();
                                      }
                                    }}
                                    className="text-[11px] font-semibold text-red-500 hover:underline"
                                  >
                                    Annuler
                                  </button>
                                ) : (
                                  <span className="text-emerald-600 font-semibold">Active</span>
                                )
                              ) : (
                                <span className="text-red-500 font-semibold">Annulée</span>
                              )}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB: 11 OFFICIAL REPORTS ================= */}
          {tab === 'reports' && (
            <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-5 space-y-4">
              <div className="flex items-center gap-2">
                <FileBarChart2 className="h-5 w-5 text-[#c9962b]" />
                <h2 className="font-display text-base font-bold text-[#062b55] dark:text-white">
                  Rapports financiers officiels PEKDEV (PDF avec signatures DG &amp; Trésorier)
                </h2>
              </div>

              {isMemberOnly && data.myMember ? (
                <button
                  type="button"
                  onClick={() =>
                    exportMemberStatementPdf({
                      member: data.myMember!,
                      activities: data.activities.filter((a) => a.validationStatus === 'validated'),
                      responsibleName,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-[#062b55] text-white px-5 py-3 text-sm font-bold"
                >
                  <Download className="h-4 w-4 text-[#f0d07a]" />
                  <span>Télécharger mon relevé financier personnel (PDF)</span>
                </button>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>Type de rapport officiel</label>
                      <select
                        value={reportType}
                        onChange={(e) => setReportType(e.target.value as PfmReportType)}
                        className={inputCls}
                      >
                        {(Object.keys(PFM_REPORT_LABELS) as PfmReportType[]).map((k) => (
                          <option key={k} value={k}>
                            {PFM_REPORT_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Période affichée sur le rapport</label>
                      <input
                        value={reportPeriodLabel}
                        onChange={(e) => setReportPeriodLabel(e.target.value)}
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      exportPfmOfficialReportPdf({
                        reportType,
                        periodLabel: reportPeriodLabel,
                        responsibleName,
                        activities: data.activities.filter((a) => a.validationStatus === 'validated'),
                        members: data.members,
                        cashbox: data.cashbox,
                        totals: {
                          revenue: data.kpis.totalRevenue,
                          expenses: data.kpis.totalExpenses,
                          remunerations: data.kpis.totalRemunerations,
                          commissions: data.kpis.totalCommissions,
                          cashboxDeposited: data.kpis.totalCashboxDeposited,
                          withdrawals: data.kpis.totalWithdrawals,
                          availableBalance: data.kpis.availableBalance,
                          pekdevContribution: data.kpis.pekdevContribution,
                          membersContribution: data.kpis.membersContribution,
                        },
                      });
                      onNotify('Rapport officiel PDF généré.');
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#062b55] hover:bg-[#0b3c73] text-white px-5 py-3 text-sm font-bold"
                  >
                    <Download className="h-4 w-4 text-[#f0d07a]" />
                    <span>Générer le rapport PDF officiel</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ================= TAB: ALERTS & AUDIT ================= */}
          {tab === 'alerts' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-5 space-y-2.5">
                <h2 className="font-display text-base font-bold text-[#062b55] dark:text-white flex items-center gap-2">
                  <Bell className="h-4 w-4 text-[#ff7a00]" />
                  Alertes actives ({data.alerts.length})
                </h2>
                {data.alerts.length === 0 ? (
                  <p className="text-xs text-emerald-600 font-semibold">
                    Aucune anomalie détectée. Les contrôles financiers sont conformes.
                  </p>
                ) : (
                  data.alerts.map((al) => (
                    <div key={al.id} className="rounded-xl border border-slate-200 dark:border-white/10 p-3 text-xs">
                      <div className="font-bold text-[#062b55] dark:text-white">{al.title}</div>
                      <div className="text-slate-600 dark:text-slate-300 mt-0.5">{al.message}</div>
                    </div>
                  ))
                )}
              </div>

              <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-100 dark:border-white/10 flex items-center gap-2 font-display text-sm font-bold text-[#062b55] dark:text-white">
                  <History className="h-4 w-4 text-[#c9962b]" />
                  <span>Journal des modifications ({data.auditLogs.length})</span>
                </div>
                <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-white/5 text-xs">
                  {data.auditLogs.map((log) => (
                    <div key={log.id} className="px-5 py-3 flex flex-wrap justify-between gap-2">
                      <div>
                        <span className="font-mono-tabular font-bold text-[#ff7a00]">{log.action}</span>{' '}
                        <span className="text-slate-700 dark:text-slate-200">{log.details}</span>
                      </div>
                      <div className="text-slate-400 font-mono-tabular">
                        {log.actorEmail} · {new Date(log.createdAt).toLocaleString('fr-FR')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB: SETTINGS & BACKUP ================= */}
          {tab === 'settings' && data.canManageSettings && (
            <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-5 space-y-5">
              <h2 className="font-display text-base font-bold text-[#062b55] dark:text-white">
                Paramètres financiers &amp; sauvegarde
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className={labelCls}>Seuil alerte solde faible (FBu)</label>
                  <input
                    type="number"
                    value={settingsDraft.lowBalanceThreshold}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, lowBalanceThreshold: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Cible historique de caisse (FBu)</label>
                  <input
                    type="number"
                    value={settingsDraft.historicalTarget}
                    onChange={(e) =>
                      setSettingsDraft({ ...settingsDraft, historicalTarget: e.target.value })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Mode de calcul par défaut</label>
                  <select
                    value={settingsDraft.defaultCalculationMode}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        defaultCalculationMode: e.target.value as PfmCalculationMode,
                      })
                    }
                    className={inputCls}
                  >
                    <option value="automatic">Automatique (arrondis → PEKDEV)</option>
                    <option value="historical">Historique (saisie manuelle)</option>
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={async () => {
                    const res = await authFetch('/api/pfm/settings', {
                      method: 'PATCH',
                      body: JSON.stringify({
                        lowBalanceThreshold: Math.max(0, Math.round(Number(settingsDraft.lowBalanceThreshold || 0))),
                        historicalTarget: Math.max(0, Math.round(Number(settingsDraft.historicalTarget || 0))),
                        defaultCalculationMode: settingsDraft.defaultCalculationMode,
                      }),
                    });
                    if (res.ok) {
                      onNotify('Paramètres mis à jour.');
                      await load();
                    }
                  }}
                  className="rounded-lg bg-[#062b55] text-white px-4 py-2 text-xs font-bold"
                >
                  Enregistrer les paramètres
                </button>
                <button
                  type="button"
                  onClick={handleBackupDownload}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#c9962b] text-white px-4 py-2 text-xs font-bold"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Exporter sauvegarde JSON</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Dedicated Dashboard Bottom Navigation Bar (Mobile + Desktop!) */}
      <DashboardBottomBar
        ariaLabel="Navigation rapide PEKDEV FINANCE MANAGER"
        items={
          isMemberOnly
            ? [
                { id: 'dashboard', label: 'Accueil', icon: LayoutDashboard, active: tab === 'dashboard', onClick: () => setTab('dashboard') },
                { id: 'activities', label: 'Activités', icon: Award, active: tab === 'activities', onClick: () => setTab('activities') },
                { id: 'reports', label: 'Relevé PDF', icon: FileBarChart2, active: tab === 'reports', onClick: () => setTab('reports') },
              ]
            : [
                { id: 'dashboard', label: 'Pilotage', icon: LayoutDashboard, active: tab === 'dashboard', onClick: () => setTab('dashboard') },
                { id: 'members', label: 'Membres', icon: Users, active: tab === 'members', onClick: () => setTab('members') },
                { id: 'activities', label: 'Activités', icon: Award, active: tab === 'activities', onClick: () => setTab('activities') },
                { id: 'cashbox', label: 'Caisse', icon: Wallet, active: tab === 'cashbox', onClick: () => setTab('cashbox') },
                { id: 'reports', label: 'Rapports', icon: FileBarChart2, active: tab === 'reports', onClick: () => setTab('reports') },
                { id: 'alerts', label: 'Alertes', icon: Bell, active: tab === 'alerts', badge: data.alerts.length, onClick: () => setTab('alerts') },
              ]
        }
      />
    </div>
  );
}
