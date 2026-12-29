import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileBarChart2,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { exportOfficialReportPdf } from '../lib/pdfExport.ts';
import type { ReportRecord } from '../types.ts';
import { REPORT_STATUS_LABELS, REPORT_TYPE_LABELS } from '../types.ts';

interface ReportsResponse {
  reports: ReportRecord[];
  departments: Array<{ id: number; name: string }>;
  years: Array<{ id: number; label: string; isActive: boolean }>;
  canReview: boolean;
}

function formatDate(iso: string): string {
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

export function ReportsPanel({
  onNotify,
  isAdminView = false,
}: {
  onNotify: (msg: string) => void;
  isAdminView?: boolean;
}) {
  const [payload, setPayload] = useState<ReportsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exportingId, setExportingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [selected, setSelected] = useState<ReportRecord | null>(null);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [reviewStatus, setReviewStatus] = useState('reviewed');
  const [reviewFeedback, setReviewFeedback] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  const [form, setForm] = useState({
    title: '',
    reportType: 'activity',
    periodLabel: '',
    summary: '',
    content: '',
    departmentId: '',
    pekdevYearId: '',
    status: 'submitted',
  });

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await authFetch('/api/reports');
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Chargement impossible.');
      setPayload(json);
      const activeYear = json.years?.find((y: { isActive: boolean }) => y.isActive) || json.years?.[0];
      setForm((prev) => ({
        ...prev,
        pekdevYearId: prev.pekdevYearId || (activeYear ? String(activeYear.id) : ''),
        departmentId: prev.departmentId || (json.departments?.[0] ? String(json.departments[0].id) : ''),
      }));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur rapports.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [onNotify]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    if (!payload) return [];
    const q = search.trim().toLowerCase();
    return payload.reports.filter((r) => {
      if (typeFilter !== 'all' && r.reportType !== typeFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.reference.toLowerCase().includes(q) ||
        r.authorName.toLowerCase().includes(q) ||
        (r.periodLabel || '').toLowerCase().includes(q)
      );
    });
  }, [payload, search, typeFilter, statusFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          title: form.title,
          reportType: form.reportType,
          periodLabel: form.periodLabel,
          summary: form.summary,
          content: form.content,
          departmentId: form.departmentId ? Number(form.departmentId) : null,
          pekdevYearId: form.pekdevYearId ? Number(form.pekdevYearId) : null,
          status: form.status,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Création impossible.');
      onNotify(`Rapport ${json.report.reference} enregistré.`);
      setForm((prev) => ({
        ...prev,
        title: '',
        periodLabel: '',
        summary: '',
        content: '',
      }));
      setShowForm(false);
      await load(true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    } finally {
      setSaving(false);
    }
  };

  const openReport = (r: ReportRecord) => {
    setSelected(r);
    setReviewStatus(r.status);
    setReviewFeedback(r.adminFeedback || '');
  };

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSavingReview(true);
    try {
      const res = await authFetch(`/api/reports/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: reviewStatus,
          adminFeedback: reviewFeedback,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Validation refusée.');
      onNotify(`Rapport ${selected.reference} mis à jour.`);
      setSelected((prev) =>
        prev ? { ...prev, status: reviewStatus, adminFeedback: reviewFeedback } : prev,
      );
      await load(true);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur.');
    } finally {
      setSavingReview(false);
    }
  };

  const handleExportPdf = async (r: ReportRecord) => {
    setExportingId(r.id);
    try {
      await exportOfficialReportPdf(r);
      onNotify(`Rapport ${r.reference} exporté en PDF.`);
    } catch {
      onNotify('Impossible de générer le PDF.');
    } finally {
      setExportingId(null);
    }
  };

  const handleDelete = async (r: ReportRecord) => {
    if (confirmDeleteId !== r.id) {
      setConfirmDeleteId(r.id);
      setTimeout(() => setConfirmDeleteId((c) => (c === r.id ? null : c)), 5000);
      return;
    }
    setConfirmDeleteId(null);
    try {
      const res = await authFetch(`/api/reports/${r.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Suppression refusée.');
      if (selected?.id === r.id) setSelected(null);
      onNotify(`Rapport ${r.reference} supprimé.`);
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
        <div className="h-28 rounded-xl bg-slate-100 dark:bg-white/5" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              placeholder="Rechercher titre, référence, auteur…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className={`${inputCls} pl-9`}
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-xs font-medium"
          >
            <option value="all">Tous les types</option>
            {Object.entries(REPORT_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-xs font-medium"
          >
            <option value="all">Tous les statuts</option>
            {Object.entries(REPORT_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => load(true)}
            disabled={refreshing}
            aria-label="Actualiser les rapports"
            className="h-[38px] w-[38px] rounded-lg border border-slate-200 dark:border-white/15 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-white/10"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-4 py-2 text-xs font-bold text-white whitespace-nowrap shrink-0"
          >
            {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            <span>{showForm ? 'Fermer' : 'Nouveau rapport'}</span>
          </button>
        </div>
      </div>

      {/* Create Report Form */}
      {showForm && (
        <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6">
          <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white mb-4 flex items-center gap-2">
            <FileBarChart2 className="h-4 w-4 text-[#ff7a00]" />
            <span>Rédiger un rapport officiel PEKDEV</span>
          </h2>
          <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className={labelCls}>Titre du rapport *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="ex: Rapport mensuel du pôle développement web"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Type</label>
              <select
                value={form.reportType}
                onChange={(e) => setForm({ ...form, reportType: e.target.value })}
                className={inputCls}
              >
                {Object.entries(REPORT_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Période couverte</label>
              <input
                value={form.periodLabel}
                onChange={(e) => setForm({ ...form, periodLabel: e.target.value })}
                placeholder="ex: Décembre 2026 / T4"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Département</label>
              <select
                value={form.departmentId}
                onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                className={inputCls}
              >
                <option value="">Direction générale / Global</option>
                {(payload?.departments || []).map((d) => (
                  <option key={d.id} value={String(d.id)}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelCls}>Statut initial</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className={inputCls}
              >
                <option value="submitted">Soumettre directement</option>
                <option value="draft">Enregistrer en brouillon</option>
                {payload?.canReview && <option value="approved">Publier approuvé</option>}
              </select>
            </div>
            <div className="md:col-span-2 lg:col-span-3">
              <label className={labelCls}>Synthèse exécutive (courte)</label>
              <input
                value={form.summary}
                onChange={(e) => setForm({ ...form, summary: e.target.value })}
                placeholder="Résumé en 1 ou 2 phrases des résultats clés…"
                className={inputCls}
              />
            </div>
            <div className="md:col-span-2 lg:col-span-3">
              <label className={labelCls}>Contenu détaillé du rapport *</label>
              <textarea
                required
                minLength={10}
                rows={6}
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
                placeholder="Détaillez les activités réalisées, chiffres clés, difficultés rencontrées et recommandations…"
                className={inputCls}
              />
            </div>
            <div className="md:col-span-2 lg:col-span-3 flex justify-end gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-lg border border-slate-200 dark:border-white/15 px-4 py-2 text-xs font-semibold"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#062b55] hover:bg-[#0b3c73] dark:bg-[#ff7a00] disabled:opacity-60 px-5 py-2 text-xs font-bold text-white"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                <span>{saving ? 'Enregistrement…' : 'Enregistrer le rapport'}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Reports Table */}
      <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
            {isAdminView ? 'Registre des rapports PEKDEV' : 'Mes rapports soumis'}
          </h2>
          <span className="text-xs font-mono-tabular text-slate-400">{filtered.length}</span>
        </div>

        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
            Aucun rapport enregistré pour le moment.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 bg-slate-50/70 dark:bg-white/[0.02]">
                  <th className="py-3 pl-6 pr-3 font-semibold">Référence</th>
                  <th className="py-3 px-3 font-semibold">Titre &amp; période</th>
                  <th className="py-3 px-3 font-semibold">Type</th>
                  <th className="py-3 px-3 font-semibold">Auteur</th>
                  <th className="py-3 px-3 font-semibold">Statut</th>
                  <th className="py-3 pl-3 pr-6 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-white/8">
                {filtered.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                    <td className="py-3 pl-6 pr-3 font-mono-tabular font-semibold text-[#062b55] dark:text-white whitespace-nowrap">
                      {r.reference}
                    </td>
                    <td className="py-3 px-3 min-w-[200px]">
                      <button
                        type="button"
                        onClick={() => openReport(r)}
                        className="font-bold text-[#062b55] dark:text-white hover:text-[#ff7a00] text-left"
                      >
                        {r.title}
                      </button>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {r.periodLabel || formatDate(r.createdAt)}
                        {r.departmentName ? ` · ${r.departmentName}` : ''}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {REPORT_TYPE_LABELS[r.reportType] || r.reportType}
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {r.authorName}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          r.status === 'approved'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : r.status === 'needs_revision'
                              ? 'text-red-600 dark:text-red-400'
                              : r.status === 'submitted'
                                ? 'text-[#ff7a00]'
                                : 'text-slate-500'
                        }`}
                      >
                        {REPORT_STATUS_LABELS[r.status] || r.status}
                      </span>
                    </td>
                    <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openReport(r)}
                          className="rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 font-semibold hover:bg-slate-100 dark:hover:bg-white/10"
                        >
                          Ouvrir
                        </button>
                        <button
                          type="button"
                          disabled={exportingId === r.id}
                          onClick={() => handleExportPdf(r)}
                          title="Exporter en PDF"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-white/15 hover:bg-[#062b55] hover:text-white dark:hover:bg-[#ff7a00]"
                        >
                          {exportingId === r.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Download className="h-3.5 w-3.5" />
                          )}
                        </button>
                        {(isAdminView || r.status === 'draft') && (
                          <button
                            type="button"
                            onClick={() => handleDelete(r)}
                            className={`inline-flex items-center gap-1 p-1.5 rounded-lg transition-colors ${
                              confirmDeleteId === r.id
                                ? 'bg-red-600 text-white px-2 text-[11px] font-bold'
                                : 'border border-red-200 dark:border-red-900/60 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white'
                            }`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {confirmDeleteId === r.id && <span>Confirmer</span>}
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

      {/* Report Detail / Review Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/15 p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-mono-tabular font-semibold text-[#ff7a00]">
                  {selected.reference} · {REPORT_TYPE_LABELS[selected.reportType] || selected.reportType}
                </div>
                <h3 className="mt-0.5 font-display text-xl font-extrabold text-[#062b55] dark:text-white">
                  {selected.title}
                </h3>
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Par {selected.authorName} · {selected.periodLabel || formatDate(selected.createdAt)}
                  {selected.departmentName ? ` · ${selected.departmentName}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleExportPdf(selected)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#062b55] hover:bg-[#0b3c73] dark:bg-[#ff7a00] px-3 py-1.5 text-xs font-bold text-white"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {selected.summary && (
              <div className="rounded-xl bg-[#fffaf2] dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-4 text-xs text-slate-700 dark:text-slate-200 italic">
                {selected.summary}
              </div>
            )}

            <div className="whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {selected.content}
            </div>

            {selected.adminFeedback && !payload?.canReview && (
              <div className="rounded-xl bg-[#fff6ea] dark:bg-[#ff7a00]/12 border border-[#ff7a00]/30 p-4 text-xs">
                <div className="font-bold text-[#ff7a00] mb-1">Avis de la direction</div>
                <div className="text-[#062b55] dark:text-orange-100">{selected.adminFeedback}</div>
              </div>
            )}

            {payload?.canReview && (
              <form
                onSubmit={handleSaveReview}
                className="pt-4 border-t border-slate-200/80 dark:border-white/10 space-y-3"
              >
                <div className="text-xs font-bold text-[#062b55] dark:text-white">
                  Validation &amp; retour de la direction
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelCls}>Statut du rapport</label>
                    <select
                      value={reviewStatus}
                      onChange={(e) => setReviewStatus(e.target.value)}
                      className={inputCls}
                    >
                      {Object.entries(REPORT_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className={labelCls}>Commentaire / recommandations</label>
                  <textarea
                    rows={3}
                    value={reviewFeedback}
                    onChange={(e) => setReviewFeedback(e.target.value)}
                    placeholder="Observation destinée à l'auteur du rapport…"
                    className={inputCls}
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={savingReview}
                    className="rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] disabled:opacity-60 px-4 py-2 text-xs font-bold text-white"
                  >
                    {savingReview ? 'Enregistrement…' : 'Enregistrer la validation'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
