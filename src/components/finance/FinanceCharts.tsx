import { useEffect, useRef } from 'react';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  DoughnutController,
  Filler,
  Legend,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import type { ChartConfiguration } from 'chart.js';
import { formatFBu } from '../../finance/calculations.ts';
import type { FinanceDataset, FinancialSummary } from '../../finance/types.ts';
import { INCOME_TYPE_LABELS } from '../../finance/types.ts';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  DoughnutController,
  ArcElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
  Filler,
);

function useChartInstance(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  config: ChartConfiguration | null,
) {
  const chartRef = useRef<Chart | null>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !config) return;
    if (chartRef.current) {
      chartRef.current.destroy();
      chartRef.current = null;
    }
    chartRef.current = new Chart(canvas, config);
    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [canvasRef, config]);
}

export function MonthlyCashflowChart({
  data,
  darkMode,
}: {
  data: FinanceDataset;
  darkMode: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const monthMap = new Map<string, { income: number; expense: number }>();
  const now = new Date();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthMap.set(key, { income: 0, expense: 0 });
  }

  for (const inc of data.incomes) {
    const k = inc.date.slice(0, 7);
    if (!monthMap.has(k)) monthMap.set(k, { income: 0, expense: 0 });
    monthMap.get(k)!.income += inc.amount;
  }
  for (const pay of data.invoicePayments) {
    const k = pay.date.slice(0, 7);
    if (!monthMap.has(k)) monthMap.set(k, { income: 0, expense: 0 });
    monthMap.get(k)!.income += pay.amount;
  }
  for (const exp of data.expenses) {
    const k = exp.date.slice(0, 7);
    if (!monthMap.has(k)) monthMap.set(k, { income: 0, expense: 0 });
    monthMap.get(k)!.expense += exp.amount;
  }
  for (const sal of data.salaries) {
    if (sal.status !== 'paid') continue;
    const k = (sal.paymentDate || `${sal.periodMonth}-01`).slice(0, 7);
    if (!monthMap.has(k)) monthMap.set(k, { income: 0, expense: 0 });
    monthMap.get(k)!.expense += sal.netAmount;
  }

  const keys = Array.from(monthMap.keys()).sort().slice(-6);
  const labels = keys.map((k) => {
    const [y, m] = k.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', {
      month: 'short',
      year: '2-digit',
    });
  });
  const incomes = keys.map((k) => monthMap.get(k)!.income);
  const expenses = keys.map((k) => monthMap.get(k)!.expense);
  const nets = keys.map((k) => monthMap.get(k)!.income - monthMap.get(k)!.expense);

  const tickColor = darkMode ? '#a6b7cb' : '#5c6b7f';
  const gridColor = darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(6,43,85,0.08)';

  const config: ChartConfiguration = {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Encaissements',
          data: incomes,
          backgroundColor: '#062B55',
          borderRadius: 6,
          maxBarThickness: 28,
        },
        {
          label: 'Décaissements',
          data: expenses,
          backgroundColor: '#FF7A00',
          borderRadius: 6,
          maxBarThickness: 28,
        },
        {
          label: 'Solde net',
          type: 'line',
          data: nets,
          borderColor: '#10b981',
          backgroundColor: 'rgba(16,185,129,0.12)',
          tension: 0.35,
          fill: false,
          pointRadius: 4,
          pointBackgroundColor: '#10b981',
        } as never,
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          position: 'top',
          labels: { color: tickColor, font: { size: 11, weight: 600 }, usePointStyle: true },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label} : ${formatFBu(Number(ctx.raw || 0))}`,
          },
        },
      },
      scales: {
        x: { ticks: { color: tickColor, font: { size: 11 } }, grid: { display: false } },
        y: {
          ticks: {
            color: tickColor,
            font: { size: 10 },
            callback: (v) =>
              new Intl.NumberFormat('fr-FR', { notation: 'compact' }).format(Number(v)),
          },
          grid: { color: gridColor },
        },
      },
    },
  };

  useChartInstance(canvasRef, config);
  return <canvas ref={canvasRef} />;
}

export function ExpensesDoughnutChart({
  data,
  darkMode,
}: {
  data: FinanceDataset;
  darkMode: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const map = new Map<string, number>();
  for (const e of data.expenses) {
    map.set(e.category, (map.get(e.category) || 0) + e.amount);
  }
  const paidSalaries = data.salaries
    .filter((s) => s.status === 'paid')
    .reduce((sum, s) => sum + s.netAmount, 0);
  if (paidSalaries > 0) {
    map.set('Salaires & commissions (paie)', (map.get('Salaires & commissions (paie)') || 0) + paidSalaries);
  }

  const entries = Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 7);
  if (entries.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-slate-400">
        Aucune dépense enregistrée pour l’instant.
      </div>
    );
  }

  const colors = ['#062B55', '#FF7A00', '#0B3C73', '#FF9D2E', '#10b981', '#6366f1', '#64748b'];
  const tickColor = darkMode ? '#cbd5e1' : '#334155';

  const config: ChartConfiguration<'doughnut'> = {
    type: 'doughnut',
    data: {
      labels: entries.map(([k]) => k),
      datasets: [
        {
          data: entries.map(([, v]) => v),
          backgroundColor: colors.slice(0, entries.length),
          borderWidth: darkMode ? 2 : 1,
          borderColor: darkMode ? '#0d1b2b' : '#ffffff',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: tickColor, font: { size: 10 }, boxWidth: 10, padding: 8 },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.label} : ${formatFBu(Number(ctx.raw || 0))}`,
          },
        },
      },
    },
  };

  useChartInstance(canvasRef, config as ChartConfiguration);
  return <canvas ref={canvasRef} />;
}

export function IncomeSourcesDoughnutChart({
  summary,
  darkMode,
}: {
  summary: FinancialSummary;
  darkMode: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const items: Array<[string, number, string]> = [
    [INCOME_TYPE_LABELS.commercial, summary.commercialIncomes + summary.invoicePaymentsTotal, '#062B55'],
    [INCOME_TYPE_LABELS.capital_contribution, summary.capitalContributions, '#FF7A00'],
    [INCOME_TYPE_LABELS.loan, summary.loansReceived, '#6366f1'],
    [INCOME_TYPE_LABELS.repayment, summary.repaymentsReceived, '#10b981'],
  ].filter(([, v]) => (v as number) > 0) as Array<[string, number, string]>;

  if (items.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-slate-400">
        Aucun encaissement enregistré pour l’instant.
      </div>
    );
  }

  const tickColor = darkMode ? '#cbd5e1' : '#334155';
  const config: ChartConfiguration<'doughnut'> = {
    type: 'doughnut',
    data: {
      labels: items.map(([label]) => label),
      datasets: [
        {
          data: items.map(([, val]) => val),
          backgroundColor: items.map(([, , col]) => col),
          borderWidth: darkMode ? 2 : 1,
          borderColor: darkMode ? '#0d1b2b' : '#ffffff',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: tickColor, font: { size: 10 }, boxWidth: 10, padding: 8 },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.label} : ${formatFBu(Number(ctx.raw || 0))}`,
          },
        },
      },
    },
  };

  useChartInstance(canvasRef, config as ChartConfiguration);
  return <canvas ref={canvasRef} />;
}

export function BudgetComparisonChart({
  rows,
  darkMode,
}: {
  rows: Array<{ category: string; planned: number; actual: number }>;
  darkMode: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  if (rows.length === 0) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-slate-400">
        Définissez au moins un budget pour afficher la comparaison graphique.
      </div>
    );
  }

  const tickColor = darkMode ? '#a6b7cb' : '#5c6b7f';
  const gridColor = darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(6,43,85,0.08)';
  const config: ChartConfiguration<'bar'> = {
    type: 'bar',
    data: {
      labels: rows.map((r) => r.category),
      datasets: [
        {
          label: 'Budget prévu',
          data: rows.map((r) => r.planned),
          backgroundColor: '#062B55',
          borderRadius: 6,
          maxBarThickness: 28,
        },
        {
          label: 'Réalisé',
          data: rows.map((r) => r.actual),
          backgroundColor: '#FF7A00',
          borderRadius: 6,
          maxBarThickness: 28,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          labels: { color: tickColor, font: { size: 11, weight: 600 }, usePointStyle: true },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label} : ${formatFBu(Number(ctx.raw || 0))}`,
          },
        },
      },
      scales: {
        x: { ticks: { color: tickColor, font: { size: 10 } }, grid: { display: false } },
        y: {
          ticks: {
            color: tickColor,
            font: { size: 10 },
            callback: (v) =>
              new Intl.NumberFormat('fr-FR', { notation: 'compact' }).format(Number(v)),
          },
          grid: { color: gridColor },
        },
      },
    },
  };

  useChartInstance(canvasRef, config as ChartConfiguration);
  return <canvas ref={canvasRef} />;
}

export function ProfitAllocationChart({
  summary,
  percentages,
  darkMode,
}: {
  summary: FinancialSummary;
  percentages: {
    reinvestment: number;
    reserve: number;
    partners: number;
    innovation: number;
    marketing: number;
  };
  darkMode: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  if (summary.netProfit <= 0) {
    return (
      <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center px-4">
        La répartition s’active automatiquement dès que le bénéfice net est positif.
      </div>
    );
  }
  const tickColor = darkMode ? '#cbd5e1' : '#334155';
  const config: ChartConfiguration<'doughnut'> = {
    type: 'doughnut',
    data: {
      labels: [
        `Réinvestissement (${percentages.reinvestment}%)`,
        `Réserve (${percentages.reserve}%)`,
        `Associés (${percentages.partners}%)`,
        `Innovation (${percentages.innovation}%)`,
        `Marketing (${percentages.marketing}%)`,
      ],
      datasets: [
        {
          data: [
            summary.allocation.reinvestment,
            summary.allocation.reserve,
            summary.allocation.partners,
            summary.allocation.innovation,
            summary.allocation.marketing,
          ],
          backgroundColor: ['#062B55', '#0B3C73', '#FF7A00', '#10b981', '#FF9D2E'],
          borderWidth: darkMode ? 2 : 1,
          borderColor: darkMode ? '#0d1b2b' : '#ffffff',
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '60%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: { color: tickColor, font: { size: 10 }, boxWidth: 10, padding: 6 },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.label} : ${formatFBu(Number(ctx.raw || 0))}`,
          },
        },
      },
    },
  };

  useChartInstance(canvasRef, config as ChartConfiguration);
  return <canvas ref={canvasRef} />;
}
