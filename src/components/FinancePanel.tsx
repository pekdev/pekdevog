import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Edit3,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { exportFinanceReportPdf } from '../lib/pdfExport.ts';
import type { FinanceTransactionRecord } from '../types.ts';
import {
  FINANCE_CATEGORIES,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../types.ts';

interface FinanceSummaryBucket {
  incomePaid: number;
  expensePaid: number;
  netPaid: number;
  incomePending: number;
  expensePending: number;
}

interface FinanceResponse {
  transactions: FinanceTransactionRecord[];
  summaryByCurrency: Record<string, FinanceSummaryBucket>;
  years: Array<{ id: number; label: string; isActive: boolean }>;
  departments: Array<{ id: number; name: string }>;
  projects: Array<{ id: number; title: string }>;
}

function formatMoney(amount: number, currency: string): string {
  return `${new Intl.NumberFormat('fr-FR').format(amount)} ${currency}`;
}

export function FinancePanel({ onNotify }: { onNotify: (msg: string) => void }) {
  const [payload, setPayload] = useState<FinanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [currencyView, setCurrencyView] = useState<'BIF' | 'USD' | 'EUR'>('BIF');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending' | 'cancelled'>('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<FinanceTransactionRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    entryType: 'income' as 'income' | 'expense',
    category: FINANCE_CATEGORIES.income[0],
    title: '',
    description: '',
    amount: '',
    currency: 'BIF' as 'BIF' | 'USD' | 'EUR',
    paymentMethod: 'mobile_money',
    counterparty: '',
    paymentStatus: 'paid',
    transactionDate: today,
    pekdevYearId: '',
    departmentId: '',
    projectId: '',
  });

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await authFetch('/api/admin/finance');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Accès comptabilité refusé.');
      setPayload(json);
      const activeYear = json.years?.find((y: { isActive: boolean }) => y.isActive) || json.years?.[0];
      setForm((prev) => ({
        ...prev,
        pekdevYearId: prev.pekdevYearId || (activeYear ? String(activeYear.id) : ''),
      }));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur comptabilité.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [onNotify]);

  useEffect(() => {
    load();
  }, [load]);

  const activeBucket: FinanceSummaryBucket = useMemo(
    () =>
      payload?.summaryByCurrency?.[currencyView] || {
        incomePaid: 0,
        expensePaid: 0,
        netPaid: 0,
        incomePending: 0,
        expensePending: 0,
      },
    [payload, currencyView],
  );

  const filtered = useMemo(() => {
    if (!payload) return [];
    const q = search.trim().toLowerCase();
    return payload.transactions.filter((t) => {
      if (t.currency !== currencyView) return false;
      if (typeFilter !== 'all' && t.entryType !== typeFilter) return false;
      if (statusFilter !== 'all' && t.paymentStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.reference.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.counterparty || '').toLowerCase().includes(q)
      );
    });
  }, [payload, currencyView, typeFilter, statusFilter, search]);

  const monthlySeries = useMemo(() => {
    if (!payload) return [];
    const buckets = new Map<string, { month: string; income: number; expense: number }>();
    for (const t of payload.transactions) {
      if (t.currency !== currencyView || t.paymentStatus !== 'paid') continue;
      const month = t.transactionDate.slice(0, 7);
      const existing = buckets.get(month) || { month, income: 0, expense: 0 };
      if (t.entryType === 'income') existing.income += t.amount;
      else existing.expense += t.amount;
      buckets.set(month, existing);
    }
    return Array.from(buckets.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .slice(-6);
  }, [payload, currencyView]);

  const categoryTotals = useMemo(() => {
    if (!payload) return [];
    const map = new Map<string, { category: string; type: string; total: number }>();
    for (const t of payload.transactions) {
      if (t.currency !== currencyView || t.paymentStatus === 'cancelled') continue;
      const key = `${t.entryType}::${t.category}`;
      const existing = map.get(key) || { category: t.category, type: t.entryType, total: 0 };
      existing.total += t.amount;
      map.set(key, existing);
    }
    return Array.from(map.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
  }, [payload, currencyView]);

  const resetForm = (nextType: 'income' | 'expense' = 'income') => {
    setEditing(null);
    setForm((prev) => ({
      ...prev,
      entryType: nextType,
      category: FINANCE_CATEGORIES[nextType][0],
      title: '',
      description: '',
      amount: '',
      currency: currencyView,
      paymentMethod: 'mobile_money',
      counterparty: '',
      paymentStatus: 'paid',
      transactionDate: today,
      departmentId: '',
      projectId: '',
    }));
  };

  const openEdit = (t: FinanceTransactionRecord) => {
    setEditing(t);
    setForm({
      entryType: t.entryType === 'expense' ? 'expense' : 'income',
      category: t.category,
      title: t.title,
      description: t.description || '',
      amount: String(t.amount),
      currency: (t.currency === 'USD' || t.currency === 'EUR' ? t.currency : 'BIF'),
      paymentMethod: t.paymentMethod,
      counterparty: t.counterparty || '',
      paymentStatus: t.paymentStatus,
      transactionDate: t.transactionDate,
      pekdevYearId: t.pekdevYearId ? String(t.pekdevYearId) : '',
      departmentId: t.departmentId ? String(t.departmentId) : '',
      projectId: t.projectId ? String(t.projectId) : '',
    });
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Math.round(Number(form.amount));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      onNotify('Veuillez saisir un montant entier positif.');
      return;
    }
    setSaving(true);
    try {
      const body = {
        entryType: form.entryType,
        category: form.category,
        title: form.title,
        description: form.description,
        amount: numericAmount,
        currency: form.currency,
        paymentMethod: form.paymentMethod,
        counterparty: form.counterparty,
        paymentStatus: form.paymentStatus,
        transactionDate: form.transactionDate,
        pekdevYearId: form.pekdevYearId ? Number(form.pekdevYearId) : null,
        departmentId: form.departmentId ? Number(form.departmentId) : null,
        projectId: form.projectId ? Number(form.projectId) : null,
      };
      const res = await authFetch(
        editing ? `/api/admin/finance/${editing.id}` : '/api/admin/finance',
        { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(body) },
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Enregistrement impossible.');
      onNotify(
        editing
          ? `Écriture ${editing.reference} mise à jour.`
          : `Écriture ${json.transaction.reference} enregistrée.`,
      );
      setCurrencyView(form.currency);
      setShowForm(false);
      resetForm(form.entryType);
      await load(true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePaid = async (t: FinanceTransactionRecord) => {
    const nextStatus = t.paymentStatus === 'paid' ? 'pending' : 'paid';
    try {
      const res = await authFetch(`/api/admin/finance/${t.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ paymentStatus: nextStatus }),
      });
      if (!res.ok) throw new Error();
      onNotify(`Écriture ${t.reference} marquée « ${PAYMENT_STATUS_LABELS[nextStatus]} ».`);
      await load(true);
    } catch {
      onNotify('Impossible de modifier le statut.');
    }
  };

  const handleDelete = async (t: FinanceTransactionRecord) => {
    if (confirmDeleteId !== t.id) {
      setConfirmDeleteId(t.id);
      setTimeout(() => setConfirmDeleteId((c) => (c === t.id ? null : c)), 5000);
      return;
    }
    setConfirmDeleteId(null);
    try {
      const res = await authFetch(`/api/admin/finance/${t.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Suppression refusée.');
      onNotify(`Écriture ${t.reference} supprimée.`);
      await load(true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await authFetch('/api/admin/finance/export-csv');
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'pekdev-comptabilite.csv';
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Export CSV comptable téléchargé.');
    } catch {
      onNotify('Impossible d’exporter le CSV.');
    }
  };

  const handleExportPdf = async () => {
    if (!payload) return;
    setExportingPdf(true);
    try {
      const activeYear = payload.years.find((y) => y.isActive) || payload.years[0];
      await exportFinanceReportPdf({
        transactions: payload.transactions,
        currency: currencyView,
        yearLabel: activeYear?.label || String(new Date().getFullYear()),
      });
      onNotify(`Rapport financier PDF (${currencyView}) exporté.`);
    } catch {
      onNotify('Impossible de générer le PDF financier.');
    } finally {
      setExportingPdf(false);
    }
  };

  const inputCls =
    'w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3.5 py-2 text-sm text-[#062b55] dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#ff7a00]/40 focus:border-[#ff7a00] transition-colors';
  const labelCls = 'block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5';

  if (loading && !payload) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-2xl bg-slate-200/80 dark:bg-white/10" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-slate-200/70 dark:bg-white/8" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-white/8">
            {(['BIF', 'USD', 'EUR'] as const).map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => setCurrencyView(cur)}
                className={`px-3 py-1 rounded-md text-xs font-mono-tabular font-bold transition-colors ${
                  currencyView === cur
                    ? 'bg-[#062b55] text-white dark:bg-[#ff7a00]'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {cur}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={exportingPdf}
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap"
          >
            {exportingPdf ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileText className="h-3.5 w-3.5" />}
            <span>Grand livre PDF</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 px-3 py-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-white/10 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => load(true)}
            disabled={refreshing}
            aria-label="Actualiser la comptabilité"
            className="h-[36px] w-[36px] rounded-lg border border-slate-200 dark:border-white/15 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              resetForm('income');
              setShowForm(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Recette</span>
          </button>
          <button
            type="button"
            onClick={() => {
              resetForm('expense');
              setShowForm(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Dépense</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-white/10 overflow-hidden">
        {[
          {
            label: 'Recettes encaissées',
            value: formatMoney(activeBucket.incomePaid, currencyView),
            sub: `${formatMoney(activeBucket.incomePending, currencyView)} en attente`,
            color: 'text-emerald-700 dark:text-emerald-400',
            icon: ArrowDownLeft,
          },
          {
            label: 'Dépenses payées',
            value: formatMoney(activeBucket.expensePaid, currencyView),
            sub: `${formatMoney(activeBucket.expensePending, currencyView)} à régler`,
            color: 'text-red-600 dark:text-red-400',
            icon: ArrowUpRight,
          },
          {
            label: 'Solde net trésorerie',
            value: formatMoney(activeBucket.netPaid, currencyView),
            sub: activeBucket.netPaid >= 0 ? 'Trésorerie excédentaire' : 'Trésorerie déficitaire',
            color: activeBucket.netPaid >= 0 ? 'text-[#062b55] dark:text-white' : 'text-red-600 dark:text-red-400',
            icon: Wallet,
          },
          {
            label: 'Écritures enregistrées',
            value: String(filtered.length),
            sub: `Journal filtré (${currencyView})`,
            color: 'text-[#062b55] dark:text-white',
            icon: FileText,
          },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="p-5 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{k.label}</span>
                <Icon className="h-4 w-4 opacity-70" />
              </div>
              <div className={`font-display text-xl lg:text-2xl font-extrabold tabular-nums tracking-tight ${k.color}`}>
                {k.value}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">{k.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Add / Edit Transaction Form */}
      {showForm && (
        <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
              {editing ? `Modifier l'écriture ${editing.reference}` : 'Nouvelle écriture comptable'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditing(null);
              }}
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className={labelCls}>Type de mouvement</label>
              <select
                value={form.entryType}
                onChange={(e) => {
                  const next = e.target.value === 'expense' ? 'expense' : 'income';
                  setForm({
                    ...form,
                    entryType: next,
                    category: FINANCE_CATEGORIES[next][0],
                  });
                }}
                className={inputCls}
              >
                <option value="income">Recette (entrée)</option>
                <option value="expense">Dépense (sortie)</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Catégorie</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={inputCls}
              >
                {FINANCE_CATEGORIES[form.entryType].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Date *</label>
              <input
                type="date"
                required
                value={form.transactionDate}
                onChange={(e) => setForm({ ...form, transactionDate: e.target.value })}
                className={inputCls}
              />
            </div>
            <div className="md:col-span-2">
              <label className={labelCls}>Libellé / motif *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="ex: Facture site vitrine — Entreprise ABC"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Client / fournisseur</label>
              <input
                value={form.counterparty}
                onChange={(e) => setForm({ ...form, counterparty: e.target.value })}
                placeholder="Nom du tiers"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Montant *</label>
              <input
                type="number"
                required
                min={1}
                step={1}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="ex: 250000"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Devise</label>
              <select
                value={form.currency}
                onChange={(e) =>
                  setForm({
                    ...form,
                    currency: e.target.value as 'BIF' | 'USD' | 'EUR',
                  })
                }
                className={inputCls}
              >
                <option value="BIF">BIF (Franc burundais)</option>
                <option value="USD">USD (Dollar US)</option>
                <option value="EUR">EUR (Euro)</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Mode de paiement</label>
              <select
                value={form.paymentMethod}
                onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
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
                value={form.paymentStatus}
                onChange={(e) => setForm({ ...form, paymentStatus: e.target.value })}
                className={inputCls}
              >
                {Object.entries(PAYMENT_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Département lié</label>
              <select
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                className={inputCls}
              >
                <option value="">Global / Non affecté</option>
                {(payload?.departments || []).map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Projet lié</label>
              <select
                value={form.projectId}
                onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                className={inputCls}
              >
                <option value="">Aucun projet</option>
                {(payload?.projects || []).map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2 lg:col-span-3">
              <label className={labelCls}>Détails / justificatif (optionnel)</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Numéro de reçu, référence de virement, remarques…"
                className={inputCls}
              />
            </div>
            <div className="md:col-span-2 lg:col-span-3 flex justify-end gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditing(null);
                }}
                className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#062b55] hover:bg-[#0b3c73] dark:bg-[#ff7a00] disabled:opacity-60 px-5 py-2 text-xs font-bold text-white"
              >
                {saving ? 'Enregistrement…' : editing ? 'Mettre à jour' : 'Enregistrer'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Charts & Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6">
          <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white mb-4">
            Flux de trésorerie mensuel ({currencyView})
          </h3>
          {monthlySeries.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              Aucune écriture payée en {currencyView} pour le moment.
            </div>
          ) : (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlySeries} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(100,116,139,0.18)" />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <Tooltip />
                  <Bar dataKey="income" name="Recettes" fill="#16a34a" radius={[5, 5, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="expense" name="Dépenses" fill="#ff7a00" radius={[5, 5, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6">
          <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white mb-4">
            Principales catégories ({currencyView})
          </h3>
          {categoryTotals.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500">
              Les ventilations apparaîtront après la première écriture.
            </div>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-white/8 text-xs">
              {categoryTotals.map((c) => (
                <div key={`${c.type}-${c.category}`} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#062b55] dark:text-white truncate">
                      {c.category}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {c.type === 'income' ? 'Recette' : 'Dépense'}
                    </div>
                  </div>
                  <span
                    className={`font-mono-tabular font-bold whitespace-nowrap ${
                      c.type === 'income'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-red-600 dark:text-red-400'
                    }`}
                  >
                    {c.type === 'income' ? '+' : '-'}
                    {formatMoney(c.total, currencyView)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Ledger Table */}
      <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
            Journal comptable ({filtered.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                placeholder="Filtrer libellé, réf., tiers…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${inputCls} pl-9 sm:w-52`}
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | 'income' | 'expense')}
              className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-xs font-medium"
            >
              <option value="all">Tous types</option>
              <option value="income">Recettes</option>
              <option value="expense">Dépenses</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'paid' | 'pending' | 'cancelled')
              }
              className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-xs font-medium"
            >
              <option value="all">Tous statuts</option>
              <option value="paid">Payé</option>
              <option value="pending">En attente</option>
              <option value="cancelled">Annulé</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Aucune écriture comptable en {currencyView} pour ces critères.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 bg-slate-50/70 dark:bg-white/[0.02]">
                  <th className="py-3 pl-6 pr-3 font-semibold">Date &amp; Réf.</th>
                  <th className="py-3 px-3 font-semibold">Libellé &amp; catégorie</th>
                  <th className="py-3 px-3 font-semibold">Tiers</th>
                  <th className="py-3 px-3 font-semibold">Statut</th>
                  <th className="py-3 px-3 text-right font-semibold">Montant</th>
                  <th className="py-3 pl-3 pr-6 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/8">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                    <td className="py-3 pl-6 pr-3 whitespace-nowrap">
                      <div className="font-mono-tabular font-semibold text-[#062b55] dark:text-white">
                        {t.transactionDate}
                      </div>
                      <div className="font-mono-tabular text-[11px] text-slate-400">
                        {t.reference}
                      </div>
                    </td>
                    <td className="py-3 px-3 min-w-[200px]">
                      <div className="font-bold text-[#062b55] dark:text-white">{t.title}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {t.category} · {PAYMENT_METHOD_LABELS[t.paymentMethod] || t.paymentMethod}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {t.counterparty || '—'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleTogglePaid(t)}
                        className={`font-semibold hover:underline ${
                          t.paymentStatus === 'paid'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : t.paymentStatus === 'pending'
                              ? 'text-[#ff7a00]'
                              : 'text-slate-400'
                        }`}
                      >
                        {PAYMENT_STATUS_LABELS[t.paymentStatus] || t.paymentStatus}
                      </button>
                    </td>
                    <td
                      className={`py-3 px-3 text-right font-mono-tabular font-bold whitespace-nowrap ${
                        t.paymentStatus === 'cancelled'
                          ? 'text-slate-400 line-through'
                          : t.entryType === 'income'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {t.entryType === 'income' ? '+' : '-'}
                      {formatMoney(t.amount, t.currency)}
                    </td>
                    <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(t)}
                          title="Modifier"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-slate-100 dark:hover:bg-white/10"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(t)}
                          className={`inline-flex items-center gap-1 p-1.5 rounded-lg transition-colors ${
                            confirmDeleteId === t.id
                              ? 'bg-red-600 text-white px-2 text-[11px] font-bold'
                              : 'border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {confirmDeleteId === t.id && <span>Supprimer</span>}
                        </button>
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
