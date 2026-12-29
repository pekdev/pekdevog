import { useState } from 'react';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { formatFBu } from '../../finance/calculations.ts';
import { generateDocRef, generateId } from '../../finance/crypto.ts';
import type { FinanceActor } from '../../finance/db.ts';
import { deleteSalary, saveSalary } from '../../finance/db.ts';
import type {
  FinanceSalary,
  PaymentMethod,
  RolePermissions,
  SalaryStatus,
} from '../../finance/types.ts';
import { PAYMENT_METHOD_LABELS } from '../../finance/types.ts';

interface Props {
  salaries: FinanceSalary[];
  actor: FinanceActor;
  perms: RolePermissions;
  onChanged: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const inputCls =
  'w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-sm text-[#062b55] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#ff7a00]/40 focus:border-[#ff7a00]';
const labelCls = 'block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1';

export function FinancePayrollTab({
  salaries,
  actor,
  perms,
  onChanged,
  onNotify,
}: Props) {
  const today = new Date().toISOString().slice(0, 10);
  const currentMonth = today.slice(0, 7);
  const [showForm, setShowForm] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const [form, setForm] = useState({
    employeeName: '',
    roleTitle: '',
    periodMonth: currentMonth,
    baseSalary: '',
    commission: '0',
    deductions: '0',
    paymentDate: today,
    paymentMethod: 'bank_transfer' as PaymentMethod,
    status: 'pending' as SalaryStatus,
    notes: '',
  });

  const paidTotal = salaries
    .filter((s) => s.status === 'paid')
    .reduce((sum, s) => sum + s.netAmount, 0);
  const pendingTotal = salaries
    .filter((s) => s.status === 'pending')
    .reduce((sum, s) => sum + s.netAmount, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const base = Math.max(0, Math.round(Number(form.baseSalary || 0)));
    const comm = Math.max(0, Math.round(Number(form.commission || 0)));
    const ded = Math.max(0, Math.round(Number(form.deductions || 0)));
    const net = Math.max(0, base + comm - ded);
    if (net <= 0) {
      onNotify('Le montant net à payer doit être supérieur à 0 FBu.');
      return;
    }
    try {
      const now = new Date().toISOString();
      await saveSalary(
        {
          id: generateId('SAL'),
          reference: generateDocRef('SAL'),
          employeeName: form.employeeName.trim(),
          roleTitle: form.roleTitle.trim(),
          periodMonth: form.periodMonth,
          baseSalary: base,
          commission: comm,
          deductions: ded,
          netAmount: net,
          paymentDate: form.paymentDate,
          paymentMethod: form.paymentMethod,
          status: form.status,
          notes: form.notes.trim(),
          createdBy: actor.id,
          createdByName: actor.fullName,
          createdAt: now,
          updatedAt: now,
        },
        actor,
        true,
      );
      await onChanged();
      setForm({
        employeeName: '',
        roleTitle: '',
        periodMonth: currentMonth,
        baseSalary: '',
        commission: '0',
        deductions: '0',
        paymentDate: today,
        paymentMethod: 'bank_transfer',
        status: 'pending',
        notes: '',
      });
      setShowForm(false);
      onNotify('Fiche de salaire / commission enregistrée.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur d’enregistrement.');
    }
  };

  const handleToggleStatus = async (sal: FinanceSalary) => {
    try {
      await saveSalary(
        {
          ...sal,
          status: sal.status === 'paid' ? 'pending' : 'paid',
          paymentDate: sal.status === 'pending' ? today : sal.paymentDate,
          updatedAt: new Date().toISOString(),
        },
        actor,
        false,
      );
      await onChanged();
      onNotify(
        sal.status === 'pending'
          ? `Salaire de ${sal.employeeName} marqué payé.`
          : `Salaire de ${sal.employeeName} remis en attente.`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Action non autorisée.');
    }
  };

  const previewNet = Math.max(
    0,
    Math.round(Number(form.baseSalary || 0)) +
      Math.round(Number(form.commission || 0)) -
      Math.round(Number(form.deductions || 0)),
  );

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#062b55] dark:text-white">
            Salaires et commissions
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Payés : <strong className="font-mono-tabular text-emerald-600 dark:text-emerald-400">{formatFBu(paidTotal)}</strong> · En attente : <strong className="font-mono-tabular text-[#ff7a00]">{formatFBu(pendingTotal)}</strong>
          </p>
        </div>
        {perms.canManageSalaries && (
          <button
            type="button"
            onClick={() => setShowForm((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-3 py-1.5 text-xs font-bold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Ajouter salaire / commission</span>
          </button>
        )}
      </div>

      {showForm && perms.canManageSalaries && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-[#ff7a00]/40 p-5 grid grid-cols-1 md:grid-cols-3 gap-3.5"
        >
          <div>
            <label className={labelCls}>Nom du collaborateur *</label>
            <input
              required
              value={form.employeeName}
              onChange={(e) => setForm({ ...form, employeeName: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Poste / fonction *</label>
            <input
              required
              value={form.roleTitle}
              onChange={(e) => setForm({ ...form, roleTitle: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Mois concerné *</label>
            <input
              required
              type="month"
              value={form.periodMonth}
              onChange={(e) => setForm({ ...form, periodMonth: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Salaire de base (FBu)</label>
            <input
              type="number"
              min={0}
              value={form.baseSalary}
              onChange={(e) => setForm({ ...form, baseSalary: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Commission / prime (FBu)</label>
            <input
              type="number"
              min={0}
              value={form.commission}
              onChange={(e) => setForm({ ...form, commission: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Retenues / avances (FBu)</label>
            <input
              type="number"
              min={0}
              value={form.deductions}
              onChange={(e) => setForm({ ...form, deductions: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Date de paiement</label>
            <input
              type="date"
              value={form.paymentDate}
              onChange={(e) => setForm({ ...form, paymentDate: e.target.value })}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>Mode de paiement</label>
            <select
              value={form.paymentMethod}
              onChange={(e) =>
                setForm({ ...form, paymentMethod: e.target.value as PaymentMethod })
              }
              className={inputCls}
            >
              {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Statut</label>
            <select
              value={form.status}
              onChange={(e) =>
                setForm({ ...form, status: e.target.value as SalaryStatus })
              }
              className={inputCls}
            >
              <option value="pending">En attente</option>
              <option value="paid">Payé (impacte la trésorerie)</option>
            </select>
          </div>
          <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-white/10">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              Net à payer calculé :{' '}
              <strong className="font-mono-tabular text-base text-[#062b55] dark:text-white">
                {formatFBu(previewNet)}
              </strong>
            </div>
            <div className="flex gap-2">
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
                Enregistrer
              </button>
            </div>
          </div>
        </form>
      )}

      <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
        {salaries.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">
            Aucune fiche de paie ou commission enregistrée.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-white/5 text-slate-500 dark:text-slate-400 uppercase text-[10px]">
                <tr>
                  <th className="py-3 pl-5 pr-3">Mois / Réf.</th>
                  <th className="py-3 px-3">Collaborateur</th>
                  <th className="py-3 px-3 text-right">Base</th>
                  <th className="py-3 px-3 text-right">Commission</th>
                  <th className="py-3 px-3 text-right">Retenues</th>
                  <th className="py-3 px-3 text-right">Net</th>
                  <th className="py-3 px-3">Statut</th>
                  <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/8">
                {salaries.map((s) => (
                  <tr key={s.id}>
                    <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                      <div className="font-mono-tabular font-semibold">{s.periodMonth}</div>
                      <div className="text-[10px] font-mono-tabular text-slate-400">{s.reference}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-[#062b55] dark:text-white">{s.employeeName}</div>
                      <div className="text-[11px] text-slate-500">{s.roleTitle}</div>
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular whitespace-nowrap">
                      {formatFBu(s.baseSalary)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                      {formatFBu(s.commission)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular text-slate-500 whitespace-nowrap">
                      {formatFBu(s.deductions)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular font-bold text-[#062b55] dark:text-white whitespace-nowrap">
                      {formatFBu(s.netAmount)}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap font-semibold">
                      <span
                        className={
                          s.status === 'paid'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-[#ff7a00]'
                        }
                      >
                        {s.status === 'paid' ? 'Payé' : 'En attente'}
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {perms.canManageSalaries && (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(s)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-semibold hover:bg-slate-50 dark:hover:bg-white/10"
                          >
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            <span>{s.status === 'paid' ? 'Remettre en attente' : 'Marquer payé'}</span>
                          </button>
                        )}
                        {perms.canDelete && (
                          <button
                            type="button"
                            onClick={async () => {
                              if (confirmDelete === s.id) {
                                await deleteSalary(s.id, actor);
                                await onChanged();
                                setConfirmDelete(null);
                                onNotify('Fiche de paie supprimée.');
                              } else {
                                setConfirmDelete(s.id);
                              }
                            }}
                            className={`rounded-lg px-2 py-1 text-[11px] font-semibold ${
                              confirmDelete === s.id
                                ? 'bg-red-600 text-white'
                                : 'p-1.5 text-slate-400 hover:text-red-600'
                            }`}
                          >
                            {confirmDelete === s.id ? (
                              'Confirmer ?'
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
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
      </section>
    </div>
  );
}
