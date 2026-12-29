import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Edit3,
  Eye,
  Paperclip,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { formatFBu } from '../../finance/calculations.ts';
import { generateDocRef, generateId } from '../../finance/crypto.ts';
import type { FinanceActor } from '../../finance/db.ts';
import {
  deleteExpense,
  deleteIncome,
  saveExpense,
  saveIncome,
} from '../../finance/db.ts';
import type {
  ExpenseKind,
  FinanceClient,
  FinanceExpense,
  FinanceIncome,
  IncomeType,
  PaymentMethod,
  RolePermissions,
} from '../../finance/types.ts';
import {
  EXPENSE_CATEGORIES,
  EXPENSE_KIND_LABELS,
  INCOME_SOURCES,
  INCOME_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
} from '../../finance/types.ts';

interface Props {
  mode: 'incomes' | 'expenses';
  incomes: FinanceIncome[];
  expenses: FinanceExpense[];
  clients: FinanceClient[];
  actor: FinanceActor;
  perms: RolePermissions;
  onChanged: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const inputCls =
  'w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-sm text-[#062b55] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ff7a00]/40 focus:border-[#ff7a00]';
const labelCls = 'block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1';

export function FinanceTransactionsTab({
  mode,
  incomes,
  expenses,
  clients,
  actor,
  perms,
  onChanged,
  onNotify,
}: Props) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'>('date_desc');
  const [showForm, setShowForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewReceipt, setPreviewReceipt] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const today = new Date().toISOString().slice(0, 10);

  const [incForm, setIncForm] = useState({
    date: today,
    amount: '',
    incomeType: 'commercial' as IncomeType,
    source: INCOME_SOURCES[0] as string,
    clientId: '',
    clientName: '',
    description: '',
    paymentMethod: 'cash' as PaymentMethod,
  });

  const [expForm, setExpForm] = useState({
    date: today,
    amount: '',
    kind: 'operating' as ExpenseKind,
    category: EXPENSE_CATEGORIES[0] as string,
    beneficiary: '',
    description: '',
    paymentMethod: 'cash' as PaymentMethod,
    receiptRef: '',
    receiptDataUrl: null as string | null,
  });

  const filteredIncomes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = incomes.filter((i) => {
      if (typeFilter !== 'all' && i.incomeType !== typeFilter) return false;
      if (methodFilter !== 'all' && i.paymentMethod !== methodFilter) return false;
      if (!q) return true;
      return `${i.reference} ${i.source} ${i.clientName} ${i.description}`
        .toLowerCase()
        .includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'date_asc') return a.date.localeCompare(b.date);
      if (sortBy === 'amount_desc') return b.amount - a.amount;
      if (sortBy === 'amount_asc') return a.amount - b.amount;
      return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
    });
  }, [incomes, search, typeFilter, methodFilter, sortBy]);

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = expenses.filter((e) => {
      if (typeFilter !== 'all' && e.kind !== typeFilter) return false;
      if (methodFilter !== 'all' && e.paymentMethod !== methodFilter) return false;
      if (!q) return true;
      return `${e.reference} ${e.category} ${e.beneficiary} ${e.description} ${e.receiptRef}`
        .toLowerCase()
        .includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'date_asc') return a.date.localeCompare(b.date);
      if (sortBy === 'amount_desc') return b.amount - a.amount;
      if (sortBy === 'amount_asc') return a.amount - b.amount;
      return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt);
    });
  }, [expenses, search, typeFilter, methodFilter, sortBy]);

  const resetForms = () => {
    setEditingId(null);
    setIncForm({
      date: today,
      amount: '',
      incomeType: 'commercial',
      source: INCOME_SOURCES[0],
      clientId: '',
      clientName: '',
      description: '',
      paymentMethod: 'cash',
    });
    setExpForm({
      date: today,
      amount: '',
      kind: 'operating',
      category: EXPENSE_CATEGORIES[0],
      beneficiary: '',
      description: '',
      paymentMethod: 'cash',
      receiptRef: '',
      receiptDataUrl: null,
    });
  };

  const handleReceiptFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('Format non pris en charge : veuillez joindre une image (PNG, JPG, WebP).');
      return;
    }
    if (file.size > 1_500_000) {
      onNotify('Image trop volumineuse (maximum 1,5 Mo pour le stockage hors ligne).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (result && result.startsWith('data:image/')) {
        setExpForm((prev) => ({ ...prev, receiptDataUrl: result }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitIncome = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.round(Number(incForm.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
      onNotify('Veuillez saisir un montant valide supérieur à 0 FBu.');
      return;
    }
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const existing = editingId ? incomes.find((x) => x.id === editingId) : null;
      const client = clients.find((c) => c.id === incForm.clientId);
      const record: FinanceIncome = {
        id: existing?.id ?? generateId('REC'),
        reference: existing?.reference ?? generateDocRef('REC'),
        date: incForm.date,
        amount,
        incomeType: incForm.incomeType,
        source: incForm.source,
        clientId: incForm.clientId || null,
        clientName: client?.name || incForm.clientName.trim(),
        description: incForm.description.trim(),
        paymentMethod: incForm.paymentMethod,
        createdBy: existing?.createdBy ?? actor.id,
        createdByName: existing?.createdByName ?? actor.fullName,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      await saveIncome(record, actor, !existing);
      await onChanged();
      resetForms();
      setShowForm(false);
      onNotify(existing ? 'Recette mise à jour.' : 'Recette enregistrée.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.round(Number(expForm.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
      onNotify('Veuillez saisir un montant valide supérieur à 0 FBu.');
      return;
    }
    setBusy(true);
    try {
      const now = new Date().toISOString();
      const existing = editingId ? expenses.find((x) => x.id === editingId) : null;
      const record: FinanceExpense = {
        id: existing?.id ?? generateId('DEP'),
        reference: existing?.reference ?? generateDocRef('DEP'),
        date: expForm.date,
        amount,
        kind: expForm.kind,
        category: expForm.category,
        beneficiary: expForm.beneficiary.trim(),
        description: expForm.description.trim(),
        paymentMethod: expForm.paymentMethod,
        receiptRef: expForm.receiptRef.trim(),
        receiptDataUrl: expForm.receiptDataUrl,
        createdBy: existing?.createdBy ?? actor.id,
        createdByName: existing?.createdByName ?? actor.fullName,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      await saveExpense(record, actor, !existing);
      await onChanged();
      resetForms();
      setShowForm(false);
      onNotify(existing ? 'Dépense mise à jour.' : 'Dépense enregistrée.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    try {
      if (mode === 'incomes') await deleteIncome(id, actor);
      else await deleteExpense(id, actor);
      await onChanged();
      setConfirmDeleteId(null);
      onNotify(mode === 'incomes' ? 'Recette supprimée.' : 'Dépense supprimée.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Suppression refusée.');
    } finally {
      setBusy(false);
    }
  };

  const canCreate = mode === 'incomes' ? perms.canCreateIncome : perms.canCreateExpense;
  const totalFiltered =
    mode === 'incomes'
      ? filteredIncomes.reduce((s, x) => s + x.amount, 0)
      : filteredExpenses.reduce((s, x) => s + x.amount, 0);

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-[#062b55] dark:text-white">
            {mode === 'incomes' ? 'Gestion des recettes' : 'Gestion des dépenses'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Total filtré :{' '}
            <strong className="font-mono-tabular text-[#062b55] dark:text-white">
              {formatFBu(totalFiltered)}
            </strong>{' '}
            ({mode === 'incomes' ? filteredIncomes.length : filteredExpenses.length} écriture(s))
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher…"
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] text-xs w-44 focus:outline-none focus:ring-2 focus:ring-[#ff7a00]/40"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-2.5 py-1.5 text-xs"
          >
            <option value="all">Tous types</option>
            {mode === 'incomes'
              ? Object.entries(INCOME_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))
              : Object.entries(EXPENSE_KIND_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
          </select>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-2.5 py-1.5 text-xs"
          >
            <option value="all">Tous paiements</option>
            {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() =>
              setSortBy((prev) =>
                prev === 'date_desc'
                  ? 'amount_desc'
                  : prev === 'amount_desc'
                    ? 'date_asc'
                    : prev === 'date_asc'
                      ? 'amount_asc'
                      : 'date_desc',
              )
            }
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300"
          >
            <ArrowDownUp className="h-3.5 w-3.5" />
            <span>
              {sortBy === 'date_desc'
                ? 'Récent'
                : sortBy === 'date_asc'
                  ? 'Ancien'
                  : sortBy === 'amount_desc'
                    ? 'Montant ↓'
                    : 'Montant ↑'}
            </span>
          </button>

          {canCreate && (
            <button
              type="button"
              onClick={() => {
                resetForms();
                setShowForm((p) => !p);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-3 py-1.5 text-xs font-bold text-white whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{mode === 'incomes' ? 'Nouvelle recette' : 'Nouvelle dépense'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Add/Edit Form */}
      {showForm && canCreate && (
        <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-[#ff7a00]/40 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
              {editingId
                ? mode === 'incomes'
                  ? 'Modifier la recette'
                  : 'Modifier la dépense'
                : mode === 'incomes'
                  ? 'Enregistrer une recette'
                  : 'Enregistrer une dépense'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForms();
              }}
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {mode === 'incomes' ? (
            <form onSubmit={handleSubmitIncome} className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div>
                <label className={labelCls}>Date *</label>
                <input
                  required
                  type="date"
                  value={incForm.date}
                  onChange={(e) => setIncForm({ ...incForm, date: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Montant (FBu) *</label>
                <input
                  required
                  type="number"
                  min={1}
                  step={1}
                  value={incForm.amount}
                  onChange={(e) => setIncForm({ ...incForm, amount: e.target.value })}
                  placeholder="Ex. 250000"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Classification du flux *</label>
                <select
                  value={incForm.incomeType}
                  onChange={(e) =>
                    setIncForm({ ...incForm, incomeType: e.target.value as IncomeType })
                  }
                  className={inputCls}
                >
                  {Object.entries(INCOME_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Source *</label>
                <select
                  value={incForm.source}
                  onChange={(e) => setIncForm({ ...incForm, source: e.target.value })}
                  className={inputCls}
                >
                  {INCOME_SOURCES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Client (existant ou libre)</label>
                <select
                  value={incForm.clientId}
                  onChange={(e) => {
                    const c = clients.find((x) => x.id === e.target.value);
                    setIncForm({
                      ...incForm,
                      clientId: e.target.value,
                      clientName: c ? c.name : incForm.clientName,
                    });
                  }}
                  className={inputCls}
                >
                  <option value="">— Saisie libre / Sans client —</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Mode de paiement *</label>
                <select
                  value={incForm.paymentMethod}
                  onChange={(e) =>
                    setIncForm({ ...incForm, paymentMethod: e.target.value as PaymentMethod })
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
              <div className="md:col-span-3">
                <label className={labelCls}>Description / objet *</label>
                <input
                  required
                  value={incForm.description}
                  onChange={(e) => setIncForm({ ...incForm, description: e.target.value })}
                  placeholder="Détails de l’encaissement…"
                  className={inputCls}
                />
              </div>
              <div className="md:col-span-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    resetForms();
                  }}
                  className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold"
                >
                  Annuler
                </button>
                <button
                  disabled={busy}
                  type="submit"
                  className="rounded-lg bg-[#062b55] hover:bg-[#0b3c73] disabled:opacity-60 px-4 py-2 text-xs font-bold text-white"
                >
                  {editingId ? 'Mettre à jour' : 'Enregistrer la recette'}
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmitExpense} className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              <div>
                <label className={labelCls}>Date *</label>
                <input
                  required
                  type="date"
                  value={expForm.date}
                  onChange={(e) => setExpForm({ ...expForm, date: e.target.value })}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Montant (FBu) *</label>
                <input
                  required
                  type="number"
                  min={1}
                  step={1}
                  value={expForm.amount}
                  onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
                  placeholder="Ex. 75000"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Nature comptable *</label>
                <select
                  value={expForm.kind}
                  onChange={(e) =>
                    setExpForm({ ...expForm, kind: e.target.value as ExpenseKind })
                  }
                  className={inputCls}
                >
                  {Object.entries(EXPENSE_KIND_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Catégorie *</label>
                <select
                  value={expForm.category}
                  onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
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
                <label className={labelCls}>Bénéficiaire *</label>
                <input
                  required
                  value={expForm.beneficiary}
                  onChange={(e) => setExpForm({ ...expForm, beneficiary: e.target.value })}
                  placeholder="Nom du fournisseur ou personne"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Mode de paiement *</label>
                <select
                  value={expForm.paymentMethod}
                  onChange={(e) =>
                    setExpForm({ ...expForm, paymentMethod: e.target.value as PaymentMethod })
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
              <div className="md:col-span-2">
                <label className={labelCls}>Description</label>
                <input
                  value={expForm.description}
                  onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
                  placeholder="Motif de la dépense…"
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>N° / Réf. justificatif</label>
                <input
                  value={expForm.receiptRef}
                  onChange={(e) => setExpForm({ ...expForm, receiptRef: e.target.value })}
                  placeholder="Ex. RECU-042"
                  className={inputCls}
                />
              </div>
              <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-white/20 px-3 py-2 text-xs font-semibold cursor-pointer hover:border-[#ff7a00]">
                  <Paperclip className="h-3.5 w-3.5 text-[#ff7a00]" />
                  <span>
                    {expForm.receiptDataUrl
                      ? 'Justificatif image joint (cliquer pour remplacer)'
                      : 'Joindre une photo du justificatif (max 1,5 Mo)'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleReceiptFile}
                    className="hidden"
                  />
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      resetForms();
                    }}
                    className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold"
                  >
                    Annuler
                  </button>
                  <button
                    disabled={busy}
                    type="submit"
                    className="rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-60 px-4 py-2 text-xs font-bold text-white"
                  >
                    {editingId ? 'Mettre à jour' : 'Enregistrer la dépense'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Table */}
      <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
        <div className="overflow-x-auto">
          {mode === 'incomes' ? (
            filteredIncomes.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-400">
                Aucune recette enregistrée.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-white/5 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-3 pl-5 pr-3">Date / Réf.</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3">Source / Client</th>
                    <th className="py-3 px-3">Description</th>
                    <th className="py-3 px-3">Paiement</th>
                    <th className="py-3 px-3 text-right">Montant</th>
                    <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/8">
                  {filteredIncomes.map((i) => (
                    <tr key={i.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                        <div className="font-mono-tabular font-semibold text-[#062b55] dark:text-white">
                          {i.date}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-slate-400">
                          {i.reference}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-semibold text-[#ff7a00]">
                          {INCOME_TYPE_LABELS[i.incomeType]}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#062b55] dark:text-slate-100">
                          {i.source}
                        </div>
                        {i.clientName && (
                          <div className="text-[11px] text-slate-500">{i.clientName}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-slate-600 dark:text-slate-300 max-w-xs">
                        {i.description}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-500">
                        {PAYMENT_METHOD_LABELS[i.paymentMethod]}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        + {formatFBu(i.amount)}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {perms.canEditRecords && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(i.id);
                                setIncForm({
                                  date: i.date,
                                  amount: String(i.amount),
                                  incomeType: i.incomeType,
                                  source: i.source,
                                  clientId: i.clientId || '',
                                  clientName: i.clientName,
                                  description: i.description,
                                  paymentMethod: i.paymentMethod,
                                });
                                setShowForm(true);
                              }}
                              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500"
                              title="Modifier"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {perms.canDelete && (
                            <button
                              type="button"
                              onClick={() =>
                                confirmDeleteId === i.id
                                  ? handleDelete(i.id)
                                  : setConfirmDeleteId(i.id)
                              }
                              className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                                confirmDeleteId === i.id
                                  ? 'bg-red-600 text-white'
                                  : 'p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30'
                              }`}
                              title="Supprimer"
                            >
                              {confirmDeleteId === i.id ? (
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
            )
          ) : filteredExpenses.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-400">
              Aucune dépense enregistrée.
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-white/5 text-slate-500 dark:text-slate-400 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 pl-5 pr-3">Date / Réf.</th>
                  <th className="py-3 px-3">Catégorie</th>
                  <th className="py-3 px-3">Bénéficiaire</th>
                  <th className="py-3 px-3">Justificatif</th>
                  <th className="py-3 px-3">Paiement</th>
                  <th className="py-3 px-3 text-right">Montant</th>
                  <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/8">
                {filteredExpenses.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                    <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                      <div className="font-mono-tabular font-semibold text-[#062b55] dark:text-white">
                        {e.date}
                      </div>
                      <div className="text-[10px] font-mono-tabular text-slate-400">
                        {e.reference}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-[#062b55] dark:text-slate-100">
                        {e.category}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {EXPENSE_KIND_LABELS[e.kind]}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-700 dark:text-slate-200">
                        {e.beneficiary}
                      </div>
                      {e.description && (
                        <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                          {e.description}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        {e.receiptRef && (
                          <span className="font-mono-tabular text-slate-500">
                            {e.receiptRef}
                          </span>
                        )}
                        {e.receiptDataUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewReceipt(e.receiptDataUrl)}
                            className="inline-flex items-center gap-1 text-[#ff7a00] font-semibold hover:underline"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Voir</span>
                          </button>
                        )}
                        {!e.receiptRef && !e.receiptDataUrl && (
                          <span className="text-slate-400">—</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-slate-500">
                      {PAYMENT_METHOD_LABELS[e.paymentMethod]}
                    </td>
                    <td className="py-3 px-3 text-right font-mono-tabular font-bold text-red-600 dark:text-red-400 whitespace-nowrap">
                      − {formatFBu(e.amount)}
                    </td>
                    <td className="py-3 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {perms.canEditRecords && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(e.id);
                              setExpForm({
                                date: e.date,
                                amount: String(e.amount),
                                kind: e.kind,
                                category: e.category,
                                beneficiary: e.beneficiary,
                                description: e.description,
                                paymentMethod: e.paymentMethod,
                                receiptRef: e.receiptRef,
                                receiptDataUrl: e.receiptDataUrl,
                              });
                              setShowForm(true);
                            }}
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500"
                            title="Modifier"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {perms.canDelete && (
                          <button
                            type="button"
                            onClick={() =>
                              confirmDeleteId === e.id
                                ? handleDelete(e.id)
                                : setConfirmDeleteId(e.id)
                            }
                            className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors ${
                              confirmDeleteId === e.id
                                ? 'bg-red-600 text-white'
                                : 'p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30'
                            }`}
                            title="Supprimer"
                          >
                            {confirmDeleteId === e.id ? (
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
          )}
        </div>
      </section>

      {/* Receipt Image Preview Modal */}
      {previewReceipt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
          onClick={() => setPreviewReceipt(null)}
        >
          <div
            className="max-w-lg w-full rounded-2xl bg-white dark:bg-[#0d1b2b] p-4 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#062b55] dark:text-white">
                Pièce justificative
              </span>
              <button
                type="button"
                onClick={() => setPreviewReceipt(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={previewReceipt}
              alt="Justificatif de dépense"
              className="w-full max-h-[70vh] object-contain rounded-xl border border-slate-200 dark:border-white/10"
            />
          </div>
        </div>
      )}
    </div>
  );
}
