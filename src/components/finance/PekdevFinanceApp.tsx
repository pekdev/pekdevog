import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  FileBarChart2,
  LayoutDashboard,
  Lock,
  LogOut,
  PieChart,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import {
  computeFinancialSummary,
  computeSmartAlerts,
} from '../../finance/calculations.ts';
import {
  generateId,
  hashPassword,
  verifyPassword,
} from '../../finance/crypto.ts';
import {
  initializeFirstRun,
  loadAllFinanceData,
  recordAudit,
  toPublicUser,
  updateUserLastLogin,
} from '../../finance/db.ts';
import type {
  FinanceDataset,
  FinanceUser,
  PublicFinanceUser,
} from '../../finance/types.ts';
import {
  DEFAULT_FINANCE_SETTINGS,
  FINANCE_ROLE_LABELS,
  ROLE_PERMISSIONS,
} from '../../finance/types.ts';
import { IMAGE_MAP } from '../../types.ts';
import { DashboardBottomBar } from '../DashboardBottomBar.tsx';
import { FinanceBudgetTab } from './FinanceBudgetTab.tsx';
import { FinanceClientsTab } from './FinanceClientsTab.tsx';
import { FinanceDashboardTab } from './FinanceDashboardTab.tsx';
import { FinancePayrollTab } from './FinancePayrollTab.tsx';
import { FinanceReportsTab } from './FinanceReportsTab.tsx';
import { FinanceSettingsTab } from './FinanceSettingsTab.tsx';
import { FinanceTransactionsTab } from './FinanceTransactionsTab.tsx';

type FinanceTab =
  | 'dashboard'
  | 'incomes'
  | 'expenses'
  | 'clients'
  | 'salaries'
  | 'budgets'
  | 'reports'
  | 'settings';

interface PekdevFinanceAppProps {
  darkMode: boolean;
  onNotify: (msg: string) => void;
}

const inputCls =
  'w-full rounded-xl border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3.5 py-2.5 text-sm text-[#062b55] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ff7a00]/40 focus:border-[#ff7a00]';
const labelCls = 'block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5';

export function PekdevFinanceApp({ darkMode, onNotify }: PekdevFinanceAppProps) {
  const [dataset, setDataset] = useState<FinanceDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionUser, setSessionUser] = useState<PublicFinanceUser | null>(null);
  const [tab, setTab] = useState<FinanceTab>('dashboard');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // First-run setup form
  const [setupForm, setSetupForm] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    initialCapital: '0',
    lowBalanceThreshold: '0',
    monthlyExpenseLimit: '0',
  });

  // Login form
  const [loginForm, setLoginForm] = useState({
    email: '',
    password: '',
  });

  const reload = useCallback(async () => {
    const fresh = await loadAllFinanceData();
    setDataset(fresh);
  }, []);

  useEffect(() => {
    reload()
      .catch(() => onNotify('Erreur d’accès à la base locale IndexedDB.'))
      .finally(() => setLoading(false));
  }, [reload, onNotify]);

  const summary = useMemo(
    () => (dataset ? computeFinancialSummary(dataset) : null),
    [dataset],
  );
  const alerts = useMemo(
    () => (dataset && summary ? computeSmartAlerts(dataset, summary) : []),
    [dataset, summary],
  );

  const handleFirstRunSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (setupForm.password.length < 8) {
      setAuthError('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (setupForm.password !== setupForm.confirmPassword) {
      setAuthError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setAuthBusy(true);
    try {
      const now = new Date().toISOString();
      const { salt, hash } = await hashPassword(setupForm.password);
      const dgUser: FinanceUser = {
        id: generateId('USR'),
        fullName: setupForm.fullName.trim(),
        email: setupForm.email.trim().toLowerCase(),
        role: 'dg',
        active: true,
        passwordSalt: salt,
        passwordHash: hash,
        createdAt: now,
        lastLoginAt: now,
      };
      await initializeFirstRun(dgUser, {
        ...DEFAULT_FINANCE_SETTINGS,
        initialCapital: Math.max(0, Math.round(Number(setupForm.initialCapital || 0))),
        initialCapitalDate: now.slice(0, 10),
        lowBalanceThreshold: Math.max(0, Math.round(Number(setupForm.lowBalanceThreshold || 0))),
        monthlyExpenseLimit: Math.max(0, Math.round(Number(setupForm.monthlyExpenseLimit || 0))),
        updatedAt: now,
      });
      await reload();
      setSessionUser(toPublicUser(dgUser));
      onNotify('Espace PEKDEV FINANCE initialisé avec succès.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Erreur d’initialisation.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dataset) return;
    setAuthError(null);
    setAuthBusy(true);
    try {
      const email = loginForm.email.trim().toLowerCase();
      const found = dataset.users.find((u) => u.email.toLowerCase() === email);
      if (!found || !found.active) {
        setAuthError('Identifiants invalides ou compte désactivé.');
        return;
      }
      const ok = await verifyPassword(
        loginForm.password,
        found.passwordSalt,
        found.passwordHash,
      );
      if (!ok) {
        setAuthError('Identifiants invalides ou compte désactivé.');
        return;
      }
      await updateUserLastLogin(found.id);
      await recordAudit(
        { id: found.id, fullName: found.fullName, role: found.role },
        'connexion',
        'session',
        found.id,
        `Connexion réussie de ${found.fullName} (${FINANCE_ROLE_LABELS[found.role]}).`,
      );
      await reload();
      setSessionUser(toPublicUser(found));
      setLoginForm({ email: '', password: '' });
      onNotify(`Bienvenue, ${found.fullName}.`);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    if (sessionUser) {
      await recordAudit(
        { id: sessionUser.id, fullName: sessionUser.fullName, role: sessionUser.role },
        'déconnexion',
        'session',
        sessionUser.id,
        `Déconnexion de ${sessionUser.fullName}.`,
      );
    }
    setSessionUser(null);
    setTab('dashboard');
    onNotify('Session PEKDEV FINANCE verrouillée.');
  };

  if (loading || !dataset || !summary) {
    return (
      <div className="rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-12 text-center text-sm text-slate-500">
        Chargement du coffre-fort local IndexedDB…
      </div>
    );
  }

  // First-run setup gate (no hardcoded credentials!)
  if (dataset.users.length === 0) {
    return (
      <section className="max-w-2xl mx-auto rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 shadow-xl overflow-hidden">
        <div className="bg-[#062b55] text-white p-6 md:p-8 flex items-center gap-4 border-b-4 border-[#ff7a00]">
          <div className="h-14 w-14 rounded-2xl bg-white p-2 flex items-center justify-center shrink-0">
            <img
              src={IMAGE_MAP.logo}
              alt="Logo PEKDEV FINANCE"
              className="h-full w-full object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">
              PEKDEV FINANCE
            </h1>
            <p className="text-xs text-orange-300 font-semibold">
              Configuration initiale · Stockage hors ligne IndexedDB (FBu)
            </p>
          </div>
        </div>

        <form onSubmit={handleFirstRunSetup} className="p-6 md:p-8 space-y-4">
          <div className="rounded-xl bg-[#fffaf2] dark:bg-white/5 border border-[#ff7a00]/30 p-3.5 text-xs text-slate-700 dark:text-slate-200">
            Créez le compte <strong>Directeur général</strong> pour sécuriser l’application. Aucun mot de passe par défaut ni donnée fictive n’est enregistré.
          </div>

          {authError && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 px-4 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300">
              {authError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={labelCls}>Nom complet du DG *</label>
              <input
                required
                value={setupForm.fullName}
                onChange={(e) => setSetupForm({ ...setupForm, fullName: e.target.value })}
                placeholder="Ex. MUGISHA Elvis"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>E-mail / identifiant *</label>
              <input
                required
                type="email"
                value={setupForm.email}
                onChange={(e) => setSetupForm({ ...setupForm, email: e.target.value })}
                placeholder="dg@pekdev.bi"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Mot de passe (min. 8 car.) *</label>
              <input
                required
                type="password"
                minLength={8}
                value={setupForm.password}
                onChange={(e) => setSetupForm({ ...setupForm, password: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Confirmer le mot de passe *</label>
              <input
                required
                type="password"
                minLength={8}
                value={setupForm.confirmPassword}
                onChange={(e) =>
                  setSetupForm({ ...setupForm, confirmPassword: e.target.value })
                }
                className={inputCls}
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 dark:border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className={labelCls}>Capital initial (FBu)</label>
              <input
                type="number"
                min={0}
                step={1}
                value={setupForm.initialCapital}
                onChange={(e) =>
                  setSetupForm({ ...setupForm, initialCapital: e.target.value })
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Alerte solde faible (FBu)</label>
              <input
                type="number"
                min={0}
                step={1}
                value={setupForm.lowBalanceThreshold}
                onChange={(e) =>
                  setSetupForm({ ...setupForm, lowBalanceThreshold: e.target.value })
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Plafond dépenses / mois</label>
              <input
                type="number"
                min={0}
                step={1}
                value={setupForm.monthlyExpenseLimit}
                onChange={(e) =>
                  setSetupForm({ ...setupForm, monthlyExpenseLimit: e.target.value })
                }
                className={inputCls}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={authBusy}
            className="w-full rounded-xl bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-60 py-3 text-sm font-extrabold text-white transition-colors"
          >
            {authBusy ? 'Initialisation…' : 'Initialiser PEKDEV FINANCE'}
          </button>
        </form>
      </section>
    );
  }

  // Login gate
  if (!sessionUser) {
    return (
      <section className="max-w-md mx-auto rounded-[28px] bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 shadow-xl overflow-hidden">
        <div className="bg-[#062b55] text-white p-6 flex items-center gap-3.5 border-b-4 border-[#ff7a00]">
          <div className="h-12 w-12 rounded-2xl bg-white p-1.5 flex items-center justify-center shrink-0">
            <img
              src={IMAGE_MAP.logo}
              alt="Logo PEKDEV FINANCE"
              className="h-full w-full object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div>
            <h1 className="font-display text-xl font-extrabold">PEKDEV FINANCE</h1>
            <p className="text-[11px] text-orange-300 font-semibold">
              Accès sécurisé · Gestion financière intelligente
            </p>
          </div>
        </div>

        <form onSubmit={handleLogin} className="p-6 space-y-4">
          {authError && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/50 px-4 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300">
              {authError}
            </div>
          )}
          <div>
            <label className={labelCls}>Adresse e-mail / identifiant</label>
            <input
              required
              type="email"
              value={loginForm.email}
              onChange={(e) => setLoginForm({ ...loginForm, email: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Mot de passe</label>
            <input
              required
              type="password"
              value={loginForm.password}
              onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
              className={inputCls}
            />
          </div>
          <button
            type="submit"
            disabled={authBusy}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#062b55] hover:bg-[#0b3c73] disabled:opacity-60 py-3 text-sm font-bold text-white transition-colors"
          >
            <Lock className="h-4 w-4" />
            <span>{authBusy ? 'Vérification…' : 'Déverrouiller l’espace'}</span>
          </button>
          <p className="text-[11px] text-center text-slate-400">
            Session en mémoire uniquement · Données chiffrées en local (IndexedDB).
          </p>
        </form>
      </section>
    );
  }

  const perms = ROLE_PERMISSIONS[sessionUser.role];
  const actor = {
    id: sessionUser.id,
    fullName: sessionUser.fullName,
    role: sessionUser.role,
  };

  const TABS: Array<{ id: FinanceTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
    { id: 'incomes', label: 'Recettes', icon: ArrowUpRight },
    { id: 'expenses', label: 'Dépenses', icon: ArrowDownRight },
    { id: 'clients', label: 'Clients & Factures', icon: Users },
    { id: 'salaries', label: 'Salaires', icon: Wallet },
    { id: 'budgets', label: 'Budgets', icon: PieChart },
    { id: 'reports', label: 'Rapports', icon: FileBarChart2 },
    { id: 'settings', label: 'Paramètres', icon: Settings },
  ];

  return (
    <div className="space-y-5">
      {/* Executive Brand Header */}
      <header className="no-print rounded-2xl bg-[#062b55] text-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-white/10">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="h-12 w-12 rounded-2xl bg-white p-1.5 flex items-center justify-center shrink-0">
            <img
              src={IMAGE_MAP.logo}
              alt="Logo PEKDEV FINANCE"
              className="h-full w-full object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-xl md:text-2xl font-extrabold tracking-tight truncate">
              PEKDEV FINANCE
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300 mt-0.5">
              <span className="text-orange-300 font-semibold">
                {FINANCE_ROLE_LABELS[sessionUser.role]}
              </span>
              <span aria-hidden="true">·</span>
              <span>{sessionUser.fullName}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <ShieldCheck className="h-3 w-3" />
                Hors ligne (IndexedDB · FBu)
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {alerts.length > 0 && (
            <button
              type="button"
              onClick={() => setTab('dashboard')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] px-3 py-2 text-xs font-bold text-white"
            >
              <Bell className="h-3.5 w-3.5" />
              <span>{alerts.length} alerte(s)</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-3 py-2 text-xs font-semibold text-white transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Verrouiller</span>
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav
        aria-label="Navigation PEKDEV FINANCE"
        className="no-print flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-[#062b55] text-white shadow-sm'
                  : 'bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-[#062b55] dark:hover:text-white'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#ff9d2e]' : ''}`} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Tab Content */}
      {tab === 'dashboard' && (
        <FinanceDashboardTab
          data={dataset}
          summary={summary}
          alerts={alerts}
          perms={perms}
          darkMode={darkMode}
          onJump={(next) => setTab(next)}
        />
      )}

      {(tab === 'incomes' || tab === 'expenses') && (
        <FinanceTransactionsTab
          mode={tab}
          incomes={dataset.incomes}
          expenses={dataset.expenses}
          clients={dataset.clients}
          actor={actor}
          perms={perms}
          onChanged={reload}
          onNotify={onNotify}
        />
      )}

      {tab === 'clients' && (
        <FinanceClientsTab
          clients={dataset.clients}
          invoices={dataset.invoices}
          payments={dataset.invoicePayments}
          actor={actor}
          perms={perms}
          onChanged={reload}
          onNotify={onNotify}
        />
      )}

      {tab === 'salaries' && (
        <FinancePayrollTab
          salaries={dataset.salaries}
          actor={actor}
          perms={perms}
          onChanged={reload}
          onNotify={onNotify}
        />
      )}

      {tab === 'budgets' && (
        <FinanceBudgetTab
          budgets={dataset.budgets}
          expenses={dataset.expenses}
          salaries={dataset.salaries}
          actor={actor}
          perms={perms}
          darkMode={darkMode}
          onChanged={reload}
          onNotify={onNotify}
        />
      )}

      {tab === 'reports' && <FinanceReportsTab data={dataset} onNotify={onNotify} />}

      {tab === 'settings' && (
        <FinanceSettingsTab
          data={dataset}
          actor={actor}
          perms={perms}
          onChanged={reload}
          onNotify={onNotify}
        />
      )}

      <DashboardBottomBar
        ariaLabel="Navigation rapide PEKDEV FINANCE hors ligne"
        items={[
          { id: 'dashboard', label: 'Pilotage', icon: LayoutDashboard, active: tab === 'dashboard', onClick: () => setTab('dashboard') },
          { id: 'incomes', label: 'Recettes', icon: ArrowUpRight, active: tab === 'incomes', onClick: () => setTab('incomes') },
          { id: 'expenses', label: 'Dépenses', icon: ArrowDownRight, active: tab === 'expenses', onClick: () => setTab('expenses') },
          { id: 'clients', label: 'Clients', icon: Users, active: tab === 'clients', onClick: () => setTab('clients') },
          { id: 'reports', label: 'Rapports', icon: FileBarChart2, active: tab === 'reports', onClick: () => setTab('reports') },
          { id: 'settings', label: 'Réglages', icon: Settings, active: tab === 'settings', onClick: () => setTab('settings') },
        ]}
      />
    </div>
  );
}
