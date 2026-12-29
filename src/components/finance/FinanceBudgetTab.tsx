import { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatFBu } from '../../finance/calculations.ts';
import { generateId } from '../../finance/crypto.ts';
import type { FinanceActor } from '../../finance/db.ts';
import { deleteBudget, saveBudget } from '../../finance/db.ts';
import type {
  BudgetPeriod,
  FinanceBudget,
  FinanceExpense,
  FinanceSalary,
  RolePermissions,
} from '../../finance/types.ts';
import { EXPENSE_CATEGORIES } from '../../finance/types.ts';
import { BudgetComparisonChart } from './FinanceCharts.tsx';

interface Props {
  budgets: FinanceBudget[];
  expenses: FinanceExpense[];
  salaries: FinanceSalary[];
  actor: FinanceActor;
  perms: RolePermissions;
  darkMode: boolean;
  onChanged: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const inputCls =
  'w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-sm text-[#062b55] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#ff7a00]/40 focus:border-[#ff7a00]';
const labelCls = 'block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1';

export function FinanceBudgetTab({
  budgets,
  expenses,
  salaries,
  actor,
  perms,
  darkMode,
  onChanged,
  onNotify,
}: Props) {
  const now = new Date();
  const currentMonth = now.toISOString().slice(0, 7);
  const currentYear = String(now.getFullYear());
  const [period, setPeriod] = useState<BudgetPeriod>('monthly');
  const [periodKey, setPeriodKey] = useState(currentMonth);
  const [showForm, setShowForm] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const [form, setForm] = useState({
    category: EXPENSE_CATEGORIES[0] as string,
    plannedAmount: '',
    notes: '',
  });

  const rows = useMemo(() => {
    const active = budgets.filter(
      (b) => b.period === period && b.periodKey === periodKey,
    );
    return active.map((b) => {
      const expSum = expenses
        .filter((e) => e.date.startsWith(periodKey) && e.category === b.category)
        .reduce((sum, e) => sum + e.amount, 0);
      const salSum =
        b.category === 'Salaires & primes'
          ? salaries
              .filter(
                (s) =>
                  s.status === 'paid' &&
                  (s.paymentDate || `${s.periodMonth}-01`).startsWith(periodKey),
              )
              .reduce((sum, s) => sum + s.netAmount, 0)
          : 0;
      const actual = expSum + salSum;
      const ratio = b.plannedAmount > 0 ? (actual / b.plannedAmount) * 100 : 0;
      return { budget: b, category: b.category, planned: b.plannedAmount, actual, ratio };
    });
  }, [budgets, expenses, salaries, period, periodKey]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const planned = Math.round(Number(form.plannedAmount || 0));
    if (!Number.isFinite(planned) || planned <= 0) {
      onNotify('Le montant du budget doit être supérieur à 0 FBu.');
      return;
    }
    try {
      const existing = budgets.find(
        (b) =>
          b.period === period &&
          b.periodKey === periodKey &&
          b.category === form.category,
      );
      const nowIso = new Date().toISOString();
      await saveBudget(
        {
          id: existing?.id ?? generateId('BUD'),
          period,
          periodKey,
          category: form.category,
          plannedAmount: planned,
          notes: form.notes.trim(),
          createdBy: existing?.createdBy ?? actor.id,
          createdAt: existing?.createdAt ?? nowIso,
          updatedAt: nowIso,
        },
        actor,
        !existing,
      );
      await onChanged();
      setForm({ category: EXPENSE_CATEGORIES[0], plannedAmount: '', notes: '' });
      setShowForm(false);
      onNotify(existing ? 'Budget mis à jour.' : 'Budget enregistré.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur d’enregistrement.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#062b55] dark:text-white">
            Budgets mensuels et annuels
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Suivi automatique des écarts entre prévisions et dépenses réelles.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={period}
            onChange={(e) => {
              const p = e.target.value as BudgetPeriod;
              setPeriod(p);
              setPeriodKey(p === 'monthly' ? currentMonth : currentYear);
            }}
            className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-2.5 py-1.5 text-xs"
          >
            <option value="monthly">Budget mensuel</option>
            <option value="annual">Budget annuel</option>
          </select>

          {period === 'monthly' ? (
            <input
              type="month"
              value={periodKey}
              onChange={(e) => setPeriodKey(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-2.5 py-1.5 text-xs"
            />
          ) : (
            <input
              type="number"
              min={2020}
              max={2100}
              value={periodKey}
              onChange={(e) => setPeriodKey(e.target.value)}
              className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-2.5 py-1.5 text-xs w-24"
            />
          )}

          {perms.canManageBudgets && (
            <button
              type="button"
              onClick={() => setShowForm((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-3 py-1.5 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Définir un budget</span>
            </button>
          )}
        </div>
      </div>

      {showForm && perms.canManageBudgets && (
        <form
          onSubmit={handleSave}
          className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-[#ff7a00]/40 p-5 grid grid-cols-1 md:grid-cols-3 gap-3.5"
        >
          <div>
            <label className={labelCls}>Catégorie *</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className={inputCls}
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Montant prévu ({periodKey}) en FBu *</label>
            <input
              required
              type="number"
              min={1}
              step={1}
              value={form.plannedAmount}
              onChange={(e) => setForm({ ...form, plannedAmount: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Notes</label>
            <input
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={inputCls}
            />
          </div>
          <div className="md:col-span-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#062b55] px-4 py-2 text-xs font-bold text-white"
            >
              Enregistrer le budget
            </button>
          </div>
        </form>
      )}

      <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-5">
        <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white mb-3">
          Comparaison Budget prévu vs Réalisé ({periodKey})
        </h3>
        <div className="h-[260px]">
          <BudgetComparisonChart
            rows={rows.map((r) => ({
              category: r.category,
              planned: r.planned,
              actual: r.actual,
            }))}
            darkMode={darkMode}
          />
        </div>
      </div>

      <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/8">
        {rows.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Aucun budget défini pour la période {periodKey}.
          </div>
        ) : (
          rows.map((r) => {
            const over = r.actual > r.planned;
            return (
              <div key={r.budget.id} className="p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span className="font-bold text-[#062b55] dark:text-white">
                      {r.category}
                    </span>
                    {over && (
                      <span className="ml-2 text-red-600 dark:text-red-400 font-semibold">
                        Dépassement !
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-tabular">
                      <strong>{formatFBu(r.actual)}</strong> / {formatFBu(r.planned)} (
                      {Math.round(r.ratio)} %)
                    </span>
                    {perms.canDelete && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (confirmDelete === r.budget.id) {
                            await deleteBudget(r.budget.id, actor);
                            await onChanged();
                            setConfirmDelete(null);
                            onNotify('Budget supprimé.');
                          } else {
                            setConfirmDelete(r.budget.id);
                          }
                        }}
                        className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                          confirmDelete === r.budget.id
                            ? 'bg-red-600 text-white'
                            : 'p-1 text-slate-400 hover:text-red-600'
                        }`}
                      >
                        {confirmDelete === r.budget.id ? (
                          'Confirmer ?'
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      over
                        ? 'bg-red-600'
                        : r.ratio >= 80
                          ? 'bg-[#ff7a00]'
                          : 'bg-[#062b55] dark:bg-[#38bdf8]'
                    }`}
                    style={{ width: `${Math.min(100, Math.round(r.ratio))}%` }}
                  />
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
