import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bell,
  Info,
  PieChart,
  Plus,
  Receipt,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { formatFBu, formatPct } from '../../finance/calculations.ts';
import type {
  FinanceAlert,
  FinanceDataset,
  FinancialSummary,
  RolePermissions,
} from '../../finance/types.ts';
import {
  ExpensesDoughnutChart,
  IncomeSourcesDoughnutChart,
  MonthlyCashflowChart,
  ProfitAllocationChart,
} from './FinanceCharts.tsx';

interface FinanceDashboardTabProps {
  data: FinanceDataset;
  summary: FinancialSummary;
  alerts: FinanceAlert[];
  perms: RolePermissions;
  darkMode: boolean;
  onJump: (tab: 'incomes' | 'expenses' | 'clients' | 'salaries' | 'budgets' | 'reports' | 'settings') => void;
}

export function FinanceDashboardTab({
  data,
  summary,
  alerts,
  perms,
  darkMode,
  onJump,
}: FinanceDashboardTabProps) {
  const isEmpty =
    data.incomes.length === 0 &&
    data.expenses.length === 0 &&
    data.invoices.length === 0 &&
    data.salaries.length === 0 &&
    summary.initialCapital === 0;

  return (
    <div className="space-y-5">
      {/* Smart Alerts */}
      {alerts.length > 0 && (
        <section className="space-y-2">
          {alerts.map((alert) => {
            const cls =
              alert.severity === 'critical'
                ? 'bg-red-50 dark:bg-red-950/35 border-red-200 dark:border-red-800/50 text-red-900 dark:text-red-200'
                : alert.severity === 'warning'
                  ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800/50 text-amber-900 dark:text-amber-200'
                  : 'bg-sky-50 dark:bg-sky-950/35 border-sky-200 dark:border-sky-800/50 text-sky-900 dark:text-sky-200';
            const Icon =
              alert.severity === 'critical'
                ? AlertTriangle
                : alert.severity === 'warning'
                  ? Bell
                  : Info;
            return (
              <div
                key={alert.id}
                className={`rounded-xl border px-4 py-3 flex items-start gap-3 text-xs ${cls}`}
              >
                <Icon className="h-4 w-4 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-bold">{alert.title}</div>
                  <div className="opacity-90 mt-0.5">{alert.message}</div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Honest Empty Onboarding State */}
      {isEmpty && (
        <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-dashed border-[#ff7a00]/50 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-[#062b55] dark:text-white">
              Votre coffre-fort financier est prêt (aucune donnée fictive)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
              Toutes les valeurs démarrent à <strong>0 FBu</strong>. Commencez par définir votre capital initial, puis enregistrez vos premières recettes, dépenses et factures clients.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            {perms.canManageSettings && (
              <button
                type="button"
                onClick={() => onJump('settings')}
                className="rounded-lg bg-[#062b55] hover:bg-[#0b3c73] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
              >
                Définir le capital initial
              </button>
            )}
            {perms.canCreateIncome && (
              <button
                type="button"
                onClick={() => onJump('incomes')}
                className="rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-3.5 py-2 text-xs font-semibold text-white whitespace-nowrap"
              >
                Saisir une recette
              </button>
            )}
          </div>
        </section>
      )}

      {/* Primary KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3.5">
        <div className="rounded-2xl bg-[#062b55] text-white p-4 border border-white/10">
          <div className="flex items-center justify-between text-[11px] font-semibold text-orange-300">
            <span>Solde de trésorerie</span>
            <Wallet className="h-4 w-4" />
          </div>
          <div className="mt-2 font-display text-xl font-extrabold font-mono-tabular">
            {formatFBu(summary.cashBalance)}
          </div>
          <div className="mt-1 text-[11px] text-slate-300">
            Capital initial : {formatFBu(summary.initialCapital)}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
            <span>Encaissements totaux</span>
            <ArrowUpRight className="h-4 w-4" />
          </div>
          <div className="mt-2 font-display text-xl font-extrabold text-[#062b55] dark:text-white font-mono-tabular">
            {formatFBu(summary.totalEncaissements)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            CA commercial : {formatFBu(summary.chiffreAffaires)}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-red-600 dark:text-red-400">
            <span>Décaissements totaux</span>
            <ArrowDownRight className="h-4 w-4" />
          </div>
          <div className="mt-2 font-display text-xl font-extrabold text-[#062b55] dark:text-white font-mono-tabular">
            {formatFBu(summary.totalDecaissements)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Salaires payés : {formatFBu(summary.salariesPaid)}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-[#ff7a00]">
            <span>Bénéfice net</span>
            <TrendingUp className="h-4 w-4" />
          </div>
          <div
            className={`mt-2 font-display text-xl font-extrabold font-mono-tabular ${
              summary.netProfit >= 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {formatFBu(summary.netProfit)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Marge nette : {formatPct(summary.netMarginPct)}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-slate-300">
            <span>Dettes clients</span>
            <Receipt className="h-4 w-4 text-[#ff7a00]" />
          </div>
          <div className="mt-2 font-display text-xl font-extrabold text-[#062b55] dark:text-white font-mono-tabular">
            {formatFBu(summary.clientDebts)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            {summary.overdueInvoicesCount} facture(s) en retard
          </div>
        </div>
      </section>

      {/* Distinction des flux */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Recettes commerciales', val: summary.chiffreAffaires, tone: 'text-[#062b55] dark:text-white' },
          { label: 'Apports en capital', val: summary.capitalContributions, tone: 'text-[#ff7a00]' },
          { label: 'Emprunts reçus', val: summary.loansReceived, tone: 'text-indigo-600 dark:text-indigo-400' },
          { label: 'Remboursements reçus / payés', val: summary.repaymentsReceived - summary.loanRepaymentsPaid, tone: 'text-slate-700 dark:text-slate-200' },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl bg-white dark:bg-[#0d1b2b] border border-slate-200/80 dark:border-white/10 px-4 py-3"
          >
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.label}</div>
            <div className={`mt-1 text-sm font-bold font-mono-tabular ${item.tone}`}>
              {formatFBu(item.val)}
            </div>
          </div>
        ))}
      </section>

      {/* Quick Actions */}
      <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
          Actions rapides
        </span>
        <div className="flex flex-wrap gap-2">
          {perms.canCreateIncome && (
            <button
              type="button"
              onClick={() => onJump('incomes')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#062b55] hover:bg-[#0b3c73] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Recette</span>
            </button>
          )}
          {perms.canCreateExpense && (
            <button
              type="button"
              onClick={() => onJump('expenses')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-3 py-1.5 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Dépense</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onJump('clients')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 px-3 py-1.5 text-xs font-semibold text-[#062b55] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/5"
          >
            <Users className="h-3.5 w-3.5" />
            <span>Factures & Clients</span>
          </button>
          <button
            type="button"
            onClick={() => onJump('reports')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 px-3 py-1.5 text-xs font-semibold text-[#062b55] dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/5"
          >
            <PieChart className="h-3.5 w-3.5" />
            <span>Rapports PDF / Excel</span>
          </button>
        </div>
      </section>

      {/* Main Chart.js Visualizations */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
              Évolution de la trésorerie (6 derniers mois)
            </h3>
            <span className="text-[11px] text-slate-400">Chart.js · FBu</span>
          </div>
          <div className="h-[260px]">
            <MonthlyCashflowChart data={data} darkMode={darkMode} />
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-5">
          <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white mb-3">
            Sources des encaissements
          </h3>
          <div className="h-[260px]">
            <IncomeSourcesDoughnutChart summary={summary} darkMode={darkMode} />
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-5">
          <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white mb-3">
            Répartition des dépenses par catégorie
          </h3>
          <div className="h-[240px]">
            <ExpensesDoughnutChart data={data} darkMode={darkMode} />
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
              Répartition automatique des bénéfices
            </h3>
            {perms.canManageSettings && (
              <button
                type="button"
                onClick={() => onJump('settings')}
                className="text-[11px] font-semibold text-[#ff7a00] hover:underline"
              >
                Configurer (%)
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div className="h-[200px]">
              <ProfitAllocationChart
                summary={summary}
                percentages={data.settings.profitAllocation}
                darkMode={darkMode}
              />
            </div>
            <div className="space-y-2 text-xs">
              {[
                ['Réinvestissement', data.settings.profitAllocation.reinvestment, summary.allocation.reinvestment],
                ['Réserve', data.settings.profitAllocation.reserve, summary.allocation.reserve],
                ['Associés', data.settings.profitAllocation.partners, summary.allocation.partners],
                ['Innovation', data.settings.profitAllocation.innovation, summary.allocation.innovation],
                ['Marketing', data.settings.profitAllocation.marketing, summary.allocation.marketing],
              ].map(([label, pct, val]) => (
                <div
                  key={label as string}
                  className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-white/5 last:border-0"
                >
                  <span className="text-slate-600 dark:text-slate-300">
                    {label} ({pct}%)
                  </span>
                  <span className="font-bold font-mono-tabular text-[#062b55] dark:text-white">
                    {formatFBu(val as number)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
