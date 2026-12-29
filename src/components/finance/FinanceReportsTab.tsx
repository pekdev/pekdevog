import { useMemo, useState } from 'react';
import { FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import {
  computeFinancialSummary,
  filterDatasetByPeriod,
  formatFBu,
  formatPct,
  getPeriodLabel,
} from '../../finance/calculations.ts';
import {
  exportFinanceExcel,
  exportFinanceReportPdf,
} from '../../finance/exporters.ts';
import type { FinanceDataset, ReportPeriod } from '../../finance/types.ts';
import { INCOME_TYPE_LABELS } from '../../finance/types.ts';

interface Props {
  data: FinanceDataset;
  onNotify: (msg: string) => void;
}

export function FinanceReportsTab({ data, onNotify }: Props) {
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [anchorDate, setAnchorDate] = useState(new Date().toISOString().slice(0, 10));
  const [exporting, setExporting] = useState(false);

  const periodData = useMemo(
    () => filterDatasetByPeriod(data, period, anchorDate),
    [data, period, anchorDate],
  );
  const summary = useMemo(() => computeFinancialSummary(periodData), [periodData]);
  const label = getPeriodLabel(period, anchorDate);

  const handleExcel = async () => {
    setExporting(true);
    try {
      await exportFinanceExcel(periodData, label);
      onNotify('Classeur Excel (.xlsx) téléchargé.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur export Excel.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="no-print rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['daily', 'Journalier'],
              ['weekly', 'Hebdomadaire'],
              ['monthly', 'Mensuel'],
              ['annual', 'Annuel'],
            ] as Array<[ReportPeriod, string]>
          ).map(([id, text]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPeriod(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                period === id
                  ? 'bg-[#062b55] text-white'
                  : 'bg-slate-100 dark:bg-white/8 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/15'
              }`}
            >
              {text}
            </button>
          ))}
          <input
            type="date"
            value={anchorDate}
            onChange={(e) => setAnchorDate(e.target.value)}
            className="rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-2.5 py-1.5 text-xs"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              exportFinanceReportPdf(periodData, label);
              onNotify('Rapport PDF généré.');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#062b55] hover:bg-[#0b3c73] px-3 py-1.5 text-xs font-semibold text-white"
          >
            <FileDown className="h-3.5 w-3.5" />
            <span>PDF</span>
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExcel}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 px-3 py-1.5 text-xs font-semibold"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Imprimer</span>
          </button>
        </div>
      </div>

      {/* Printable Official Report Sheet */}
      <article className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-6 space-y-6">
        <div className="border-b-2 border-[#ff7a00] pb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-bold tracking-wider text-[#ff7a00] uppercase">
              PEKDEV FINANCE · Rapport officiel
            </div>
            <h2 className="mt-1 font-display text-xl font-extrabold text-[#062b55] dark:text-white">
              {label}
            </h2>
          </div>
          <div className="text-right text-xs text-slate-500">
            <div>Devise : FBu</div>
            <div>Édité le {new Date().toLocaleDateString('fr-FR')}</div>
          </div>
        </div>

        {/* Summary Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-3.5">
            <div className="text-slate-500">Chiffre d’affaires</div>
            <div className="mt-1 text-base font-extrabold font-mono-tabular text-[#062b55] dark:text-white">
              {formatFBu(summary.chiffreAffaires)}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-3.5">
            <div className="text-slate-500">Encaissements totaux</div>
            <div className="mt-1 text-base font-extrabold font-mono-tabular text-emerald-600 dark:text-emerald-400">
              {formatFBu(summary.totalEncaissements)}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-3.5">
            <div className="text-slate-500">Décaissements totaux</div>
            <div className="mt-1 text-base font-extrabold font-mono-tabular text-red-600 dark:text-red-400">
              {formatFBu(summary.totalDecaissements)}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-white/5 p-3.5">
            <div className="text-slate-500">Bénéfice net / marge</div>
            <div className="mt-1 text-base font-extrabold font-mono-tabular text-[#ff7a00]">
              {formatFBu(summary.netProfit)} · {formatPct(summary.netMarginPct)}
            </div>
          </div>
        </div>

        {/* Detailed Formula Breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
          <div className="space-y-2">
            <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
              Détail des entrées (période)
            </h3>
            {[
              ['Recettes commerciales directes', summary.commercialIncomes],
              ['Paiements & avances factures', summary.invoicePaymentsTotal],
              ['Apports en capital', summary.capitalContributions],
              ['Emprunts reçus', summary.loansReceived],
              ['Remboursements reçus', summary.repaymentsReceived],
            ].map(([k, v]) => (
              <div
                key={k as string}
                className="flex justify-between py-1.5 border-b border-slate-100 dark:border-white/5"
              >
                <span className="text-slate-600 dark:text-slate-300">{k}</span>
                <span className="font-mono-tabular font-semibold">{formatFBu(v as number)}</span>
              </div>
            ))}
          </div>
          <div className="space-y-2">
            <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
              Détail des sorties (période)
            </h3>
            {[
              ['Charges d’exploitation', summary.operatingExpenses],
              ['Salaires & commissions payés', summary.salariesPaid],
              ['Autres charges', summary.otherExpenses],
              ['Remboursements d’emprunt payés', summary.loanRepaymentsPaid],
              ['Dettes clients (période)', summary.clientDebts],
            ].map(([k, v]) => (
              <div
                key={k as string}
                className="flex justify-between py-1.5 border-b border-slate-100 dark:border-white/5"
              >
                <span className="text-slate-600 dark:text-slate-300">{k}</span>
                <span className="font-mono-tabular font-semibold">{formatFBu(v as number)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Period Income Lines */}
        <div className="space-y-2">
          <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
            Écritures de recettes ({periodData.incomes.length})
          </h3>
          {periodData.incomes.length === 0 ? (
            <p className="text-xs text-slate-400">Aucune recette sur cette période.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-white/5 text-[10px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3">Type</th>
                    <th className="py-2 px-3">Source</th>
                    <th className="py-2 px-3 text-right">Montant</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {periodData.incomes.map((i) => (
                    <tr key={i.id}>
                      <td className="py-2 px-3 font-mono-tabular">{i.date}</td>
                      <td className="py-2 px-3">{INCOME_TYPE_LABELS[i.incomeType]}</td>
                      <td className="py-2 px-3">{i.source}</td>
                      <td className="py-2 px-3 text-right font-mono-tabular font-semibold">
                        {formatFBu(i.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Period Expense Lines */}
        <div className="space-y-2">
          <h3 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
            Écritures de dépenses ({periodData.expenses.length})
          </h3>
          {periodData.expenses.length === 0 ? (
            <p className="text-xs text-slate-400">Aucune dépense sur cette période.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-white/5 text-[10px] uppercase text-slate-500">
                  <tr>
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3">Catégorie</th>
                    <th className="py-2 px-3">Bénéficiaire</th>
                    <th className="py-2 px-3 text-right">Montant</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                  {periodData.expenses.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2 px-3 font-mono-tabular">{e.date}</td>
                      <td className="py-2 px-3">{e.category}</td>
                      <td className="py-2 px-3">{e.beneficiary}</td>
                      <td className="py-2 px-3 text-right font-mono-tabular font-semibold">
                        {formatFBu(e.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
