import { useEffect, useMemo, useRef } from 'react';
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
import type { ChartConfiguration, ChartType } from 'chart.js';
import { formatFBuExact } from '../../lib/pfmMath.ts';
import type {
  PfmPdfActivity,
  PfmPdfCashboxEntry,
  PfmPdfMember,
} from '../../lib/pfmPdf.ts';
import { PFM_CASHBOX_CATEGORY_LABELS } from '../../lib/pfmPdf.ts';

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

function useChart<TType extends ChartType>(
  ref: React.RefObject<HTMLCanvasElement | null>,
  config: ChartConfiguration<TType> | null,
) {
  const inst = useRef<Chart<TType> | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (inst.current) {
      inst.current.destroy();
      inst.current = null;
    }
    if (!canvas || !config) return;
    inst.current = new Chart(canvas, config);
    return () => {
      inst.current?.destroy();
      inst.current = null;
    };
  }, [ref, config]);
}

function EmptyChart({ text }: { text: string }) {
  return (
    <div className="h-full flex items-center justify-center text-xs text-slate-400 text-center px-3">
      {text}
    </div>
  );
}

export function PfmMonthlyRevenueExpenseChart({
  activities,
  cashbox,
  darkMode,
}: {
  activities: PfmPdfActivity[];
  cashbox: PfmPdfCashboxEntry[];
  darkMode: boolean;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  const config = useMemo<ChartConfiguration<'bar'> | null>(() => {
    const map = new Map<string, { rev: number; exp: number; caisse: number }>();

    for (const a of activities.filter((x) => x.validationStatus === 'validated')) {
      const k = a.activityDate.slice(0, 7);
      const cur = map.get(k) ?? { rev: 0, exp: 0, caisse: 0 };
      cur.rev += a.totalRevenue;
      cur.exp += a.totalExpenses + a.totalRemunerations + a.totalCommissions;
      cur.caisse += a.cashboxAmount;
      map.set(k, cur);
    }
    for (const e of cashbox.filter((x) => x.status === 'active' && x.direction === 'out')) {
      const k = e.entryDate.slice(0, 7);
      const cur = map.get(k) ?? { rev: 0, exp: 0, caisse: 0 };
      cur.exp += e.amount;
      cur.caisse -= e.amount;
      map.set(k, cur);
    }

    const keys = Array.from(map.keys()).sort().slice(-8);
    if (keys.length === 0) return null;

    const tickColor = darkMode ? '#a6b7cb' : '#5c6b7f';
    const gridColor = darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(6,43,85,0.08)';
    const labels = keys.map((k) => {
      const [y, m] = k.split('-').map(Number);
      return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' });
    });

    return {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Recettes',
            data: keys.map((k) => map.get(k)!.rev),
            backgroundColor: '#062b55',
            borderRadius: 6,
            maxBarThickness: 28,
          },
          {
            label: 'Charges & sorties',
            data: keys.map((k) => map.get(k)!.exp),
            backgroundColor: '#ff7a00',
            borderRadius: 6,
            maxBarThickness: 28,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top', labels: { color: tickColor, font: { size: 11 } } },
          tooltip: {
            callbacks: { label: (c) => `${c.dataset.label} : ${formatFBuExact(Number(c.raw || 0))}` },
          },
        },
        scales: {
          x: { ticks: { color: tickColor, font: { size: 10 } }, grid: { display: false } },
          y: { ticks: { color: tickColor, font: { size: 10 } }, grid: { color: gridColor } },
        },
      },
    };
  }, [activities, cashbox, darkMode]);

  useChart(ref, config);
  if (!config) return <EmptyChart text="Aucune activité validée à afficher." />;
  return <canvas ref={ref} />;
}

export function PfmCashboxEvolutionChart({
  cashbox,
  darkMode,
}: {
  cashbox: PfmPdfCashboxEntry[];
  darkMode: boolean;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  const config = useMemo<ChartConfiguration<'line'> | null>(() => {
    const active = [...cashbox]
      .filter((e) => e.status === 'active')
      .sort((a, b) => a.entryDate.localeCompare(b.entryDate) || a.id - b.id);

    if (active.length === 0) return null;

    let running = 0;
    const labels: string[] = [];
    const points: number[] = [];
    for (const e of active) {
      running += e.direction === 'in' ? e.amount : -e.amount;
      labels.push(e.entryDate.slice(5));
      points.push(running);
    }

    const tickColor = darkMode ? '#a6b7cb' : '#5c6b7f';
    const gridColor = darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(6,43,85,0.08)';
    return {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Solde cumulé de caisse',
            data: points,
            borderColor: '#c9962b',
            backgroundColor: 'rgba(201,150,43,0.16)',
            fill: true,
            tension: 0.3,
            pointRadius: 3,
            pointBackgroundColor: '#c9962b',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: tickColor, font: { size: 11 } } },
          tooltip: {
            callbacks: { label: (c) => `${c.dataset.label} : ${formatFBuExact(Number(c.raw || 0))}` },
          },
        },
        scales: {
          x: { ticks: { color: tickColor, font: { size: 10 } }, grid: { display: false } },
          y: { ticks: { color: tickColor, font: { size: 10 } }, grid: { color: gridColor } },
        },
      },
    };
  }, [cashbox, darkMode]);

  useChart(ref, config);
  if (!config) return <EmptyChart text="Aucun mouvement de caisse enregistré." />;
  return <canvas ref={ref} />;
}

export function PfmMemberContributionsChart({
  members,
  pekdevContribution,
  darkMode,
}: {
  members: PfmPdfMember[];
  pekdevContribution: number;
  darkMode: boolean;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  const config = useMemo<ChartConfiguration<'bar'> | null>(() => {
    const items = members
      .filter((m) => m.totalContribution > 0)
      .sort((a, b) => b.totalContribution - a.totalContribution)
      .slice(0, 8);

    if (items.length === 0 && pekdevContribution <= 0) return null;

    const labels = ['PEKDEV (+1)', ...items.map((m) => m.nickname || m.fullName.split(' ')[0])];
    const values = [pekdevContribution, ...items.map((m) => m.totalContribution)];
    const colors = ['#c9962b', ...items.map((_, i) => (i % 2 === 0 ? '#062b55' : '#ff7a00'))];

    const tickColor = darkMode ? '#a6b7cb' : '#5c6b7f';
    const gridColor = darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(6,43,85,0.08)';
    return {
      type: 'bar',
      data: {
        labels,
        datasets: [
          {
            label: 'Contributions cumulées (FBu)',
            data: values,
            backgroundColor: colors,
            borderRadius: 6,
            maxBarThickness: 32,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: { label: (c) => `${formatFBuExact(Number(c.raw || 0))}` },
          },
        },
        scales: {
          x: { ticks: { color: tickColor, font: { size: 10 } }, grid: { display: false } },
          y: { ticks: { color: tickColor, font: { size: 10 } }, grid: { color: gridColor } },
        },
      },
    };
  }, [members, pekdevContribution, darkMode]);

  useChart(ref, config);
  if (!config) return <EmptyChart text="Aucune contribution enregistrée." />;
  return <canvas ref={ref} />;
}

export function PfmExpensesByCategoryChart({
  cashbox,
  activitiesExpenses,
  darkMode,
}: {
  cashbox: PfmPdfCashboxEntry[];
  activitiesExpenses: number;
  darkMode: boolean;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  const config = useMemo<ChartConfiguration<'doughnut'> | null>(() => {
    const map = new Map<string, number>();
    if (activitiesExpenses > 0) {
      map.set('Dépenses liées aux activités', activitiesExpenses);
    }
    for (const e of cashbox.filter((x) => x.status === 'active' && x.direction === 'out')) {
      const label = PFM_CASHBOX_CATEGORY_LABELS[e.category] || e.category;
      map.set(label, (map.get(label) || 0) + e.amount);
    }
    const entries = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    if (entries.length === 0) return null;

    const tickColor = darkMode ? '#cbd5e1' : '#334155';
    return {
      type: 'doughnut',
      data: {
        labels: entries.map(([k]) => k),
        datasets: [
          {
            data: entries.map(([, v]) => v),
            backgroundColor: ['#062b55', '#ff7a00', '#c9962b', '#0b3c73', '#10b981', '#64748b'],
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
          legend: { position: 'bottom', labels: { color: tickColor, font: { size: 10 }, boxWidth: 10 } },
          tooltip: {
            callbacks: { label: (c) => `${c.label} : ${formatFBuExact(Number(c.raw || 0))}` },
          },
        },
      },
    };
  }, [cashbox, activitiesExpenses, darkMode]);

  useChart(ref, config);
  if (!config) return <EmptyChart text="Aucune dépense enregistrée." />;
  return <canvas ref={ref} />;
}
