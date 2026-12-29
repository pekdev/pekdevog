import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import writeXlsxFile from 'write-excel-file/browser';
import type { Row, Sheet } from 'write-excel-file/browser';
import { formatFBuExact } from './pfmMath.ts';

export interface PfmPdfMember {
  id: number;
  memberCode: string;
  fullName: string;
  nickname: string;
  phone: string;
  email: string;
  roleTitle: string;
  isActive: boolean;
  totalContribution: number;
  totalRemuneration: number;
  totalCommission: number;
  activitiesCount: number;
}

export interface PfmPdfActivity {
  id: number;
  reference: string;
  activityDate: string;
  serviceName: string;
  serviceCategory: string;
  clientName: string;
  totalRevenue: number;
  totalRemunerations: number;
  totalCommissions: number;
  totalExpenses: number;
  cashboxAmount: number;
  contributorsCount: number;
  memberContribution: number;
  pekdevContribution: number;
  calculationMode: string;
  paymentStatus: string;
  validationStatus: string;
  participants: Array<{
    pfmMemberId: number;
    memberName?: string;
    remuneration: number;
    commission: number;
    contribution: number;
  }>;
}

export interface PfmPdfCashboxEntry {
  id: number;
  reference: string;
  entryDate: string;
  direction: string;
  category: string;
  amount: number;
  description: string;
  counterparty: string;
  receiptRef: string;
  status: string;
}

export const PFM_CASHBOX_CATEGORY_LABELS: Record<string, string> = {
  activity_deposit: 'Versement d’activité',
  material_purchase: 'Achat de matériel',
  admin_expense: 'Dépense administrative',
  investment: 'Investissement',
  transfer: 'Transfert interne',
  withdrawal: 'Retrait de caisse',
  other_income: 'Autre entrée',
  other_expense: 'Autre sortie',
};

function safeExcelText(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) return `'${s}`;
  return s;
}

function addBrandHeader(doc: jsPDF, title: string, period: string, landscape = false) {
  const w = landscape ? 297 : 210;
  doc.setFillColor(6, 43, 85);
  doc.rect(0, 0, w, 28, 'F');
  // Gold + orange accent bars
  doc.setFillColor(201, 150, 43);
  doc.rect(0, 28, w, 1.5, 'F');
  doc.setFillColor(255, 122, 0);
  doc.rect(0, 29.5, w, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('PEKDEV FINANCE MANAGER', 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(225, 232, 242);
  doc.text('PEKDEV – Digital Solutions & Innovation · Gérer avec transparence, contribuer avec équité.', 14, 19);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(title, w - 14, 12, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 210, 153);
  doc.text(period, w - 14, 19, { align: 'right' });
}

function addSignaturesAndFooter(
  doc: jsPDF,
  responsibleName: string,
  landscape = false,
) {
  const w = landscape ? 297 : 210;
  const h = landscape ? 210 : 297;
  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150;
  let sigY = lastY + 14;
  if (sigY + 34 > h - 18) {
    doc.addPage();
    sigY = 24;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 43, 85);
  doc.text('Zone de signature — Directeur général', 18, sigY);
  doc.text('Zone de signature — Trésorier', w - 85, sigY);

  doc.setDrawColor(180, 190, 205);
  doc.rect(18, sigY + 3, 68, 22);
  doc.rect(w - 85, sigY + 3, 68, 22);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Établi par : ${responsibleName}`, 18, sigY + 31);
  doc.text(`Date d’édition : ${new Date().toLocaleDateString('fr-FR')}`, w - 17, sigY + 31, {
    align: 'right',
  });

  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(210, 218, 228);
    doc.line(14, h - 12, w - 14, h - 12);
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'PEKDEV – Digital Solutions & Innovation · Rapport officiel (FBu)',
      14,
      h - 7,
    );
    doc.text(`Page ${i} / ${total}`, w - 14, h - 7, { align: 'right' });
  }
}

export function exportMemberStatementPdf(params: {
  member: PfmPdfMember;
  activities: PfmPdfActivity[];
  responsibleName: string;
}) {
  const { member, activities, responsibleName } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  addBrandHeader(
    doc,
    'Relevé financier individuel',
    `${member.fullName} (${member.memberCode})`,
    false,
  );

  autoTable(doc, {
    startY: 38,
    head: [['Informations du membre', 'Synthèse financière cumulée']],
    body: [
      [`Identifiant : ${member.memberCode}`, `Contributions : ${formatFBuExact(member.totalContribution)}`],
      [`Nom complet : ${member.fullName}`, `Rémunérations : ${formatFBuExact(member.totalRemuneration)}`],
      [`Fonction : ${member.roleTitle}`, `Commissions : ${formatFBuExact(member.totalCommission)}`],
      [`Téléphone : ${member.phone || '—'}`, `Activités participées : ${member.activitiesCount}`],
    ],
    headStyles: { fillColor: [6, 43, 85], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.5, textColor: [36, 52, 74] },
  });

  const rows = activities
    .map((a) => {
      const part = a.participants.find((p) => p.pfmMemberId === member.id);
      if (!part) return null;
      return [
        a.activityDate,
        a.reference,
        a.serviceName,
        formatFBuExact(part.remuneration),
        formatFBuExact(part.commission),
        formatFBuExact(part.contribution),
      ];
    })
    .filter((r): r is string[] => r !== null);

  autoTable(doc, {
    startY: ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 85) + 8,
    head: [['Date', 'Réf.', 'Service / Activité', 'Rémunération', 'Commission', 'Contribution']],
    body: rows.length > 0 ? rows : [['—', '—', 'Aucune activité validée enregistrée', '0 FBu', '0 FBu', '0 FBu']],
    headStyles: { fillColor: [201, 150, 43], textColor: 255, fontSize: 8 },
    bodyStyles: { fontSize: 7.5 },
    columnStyles: {
      3: { halign: 'right' },
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold' },
    },
  });

  addSignaturesAndFooter(doc, responsibleName, false);
  doc.save(`releve-${member.memberCode}.pdf`);
}

export type PfmReportType =
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'annual'
  | 'by_activity'
  | 'by_member'
  | 'contributions'
  | 'remunerations'
  | 'commissions'
  | 'expenses'
  | 'cashbox_balance';

export const PFM_REPORT_LABELS: Record<PfmReportType, string> = {
  daily: 'Rapport financier journalier',
  weekly: 'Rapport financier hebdomadaire',
  monthly: 'Rapport financier mensuel',
  annual: 'Rapport financier annuel',
  by_activity: 'Rapport détaillé par activité',
  by_member: 'Rapport financier par membre',
  contributions: 'Rapport des contributions',
  remunerations: 'Rapport des rémunérations',
  commissions: 'Rapport des commissions',
  expenses: 'Rapport des dépenses',
  cashbox_balance: 'Bilan de trésorerie',
};

export function exportPfmOfficialReportPdf(params: {
  reportType: PfmReportType;
  periodLabel: string;
  responsibleName: string;
  activities: PfmPdfActivity[];
  members: PfmPdfMember[];
  cashbox: PfmPdfCashboxEntry[];
  totals: {
    revenue: number;
    expenses: number;
    remunerations: number;
    commissions: number;
    cashboxDeposited: number;
    withdrawals: number;
    availableBalance: number;
    pekdevContribution: number;
    membersContribution: number;
  };
}) {
  const { reportType, periodLabel, responsibleName, activities, members, cashbox, totals } =
    params;
  const landscape = reportType === 'by_activity' || reportType === 'contributions';
  const doc = new jsPDF({
    orientation: landscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  addBrandHeader(doc, PFM_REPORT_LABELS[reportType], periodLabel, landscape);

  if (
    reportType === 'daily' ||
    reportType === 'weekly' ||
    reportType === 'monthly' ||
    reportType === 'annual' ||
    reportType === 'cashbox_balance'
  ) {
    autoTable(doc, {
      startY: 38,
      head: [['Indicateur financier PEKDEV', 'Montant (FBu)']],
      body: [
        ['Recettes totales', formatFBuExact(totals.revenue)],
        ['Rémunérations totales', formatFBuExact(totals.remunerations)],
        ['Commissions totales', formatFBuExact(totals.commissions)],
        ['Dépenses liées & sorties caisse', formatFBuExact(totals.expenses)],
        ['Montant total versé dans la caisse', formatFBuExact(totals.cashboxDeposited)],
        ['Retraits & sorties hors activité', formatFBuExact(totals.withdrawals)],
        ['Solde disponible en caisse', formatFBuExact(totals.availableBalance)],
        ['Contribution cumulée de PEKDEV', formatFBuExact(totals.pekdevContribution)],
        ['Contributions cumulées des membres', formatFBuExact(totals.membersContribution)],
      ],
      headStyles: { fillColor: [6, 43, 85], textColor: 255, fontSize: 9 },
      bodyStyles: { fontSize: 8.5 },
      columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
    });
  }

  const nextY =
    ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 32) + 8;

  if (reportType === 'by_member' || reportType === 'remunerations' || reportType === 'commissions') {
    autoTable(doc, {
      startY: nextY,
      head: [['Code', 'Membre', 'Fonction', 'Activités', 'Rémunérations', 'Commissions', 'Contributions']],
      body: members.map((m) => [
        m.memberCode,
        m.fullName,
        m.roleTitle,
        String(m.activitiesCount),
        formatFBuExact(m.totalRemuneration),
        formatFBuExact(m.totalCommission),
        formatFBuExact(m.totalContribution),
      ]),
      headStyles: { fillColor: [6, 43, 85], textColor: 255, fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      columnStyles: {
        3: { halign: 'center' },
        4: { halign: 'right' },
        5: { halign: 'right' },
        6: { halign: 'right', fontStyle: 'bold' },
      },
    });
  } else if (reportType === 'expenses' || reportType === 'cashbox_balance') {
    const activeEntries =
      reportType === 'expenses'
        ? cashbox.filter((e) => e.status === 'active' && e.direction === 'out')
        : cashbox.filter((e) => e.status === 'active');
    autoTable(doc, {
      startY: nextY,
      head: [['Date', 'Réf.', 'Sens', 'Catégorie', 'Description / Tiers', 'Justificatif', 'Montant']],
      body: activeEntries.map((e) => [
        e.entryDate,
        e.reference,
        e.direction === 'in' ? 'Entrée' : 'Sortie',
        PFM_CASHBOX_CATEGORY_LABELS[e.category] || e.category,
        `${e.description}${e.counterparty ? ` (${e.counterparty})` : ''}`,
        e.receiptRef || '—',
        formatFBuExact(e.amount),
      ]),
      headStyles: { fillColor: [6, 43, 85], textColor: 255, fontSize: 7.5 },
      bodyStyles: { fontSize: 7.2 },
      columnStyles: { 6: { halign: 'right', fontStyle: 'bold' } },
    });
  } else {
    autoTable(doc, {
      startY: nextY,
      head: [
        [
          'Date',
          'Réf.',
          'Service',
          'Client',
          'Recette',
          'Rémun.',
          'Comm.',
          'Dépenses',
          'Caisse',
          'Part membre',
          'Part PEKDEV',
        ],
      ],
      body: activities.map((a) => [
        a.activityDate,
        a.reference,
        a.serviceName,
        a.clientName || '—',
        formatFBuExact(a.totalRevenue),
        formatFBuExact(a.totalRemunerations),
        formatFBuExact(a.totalCommissions),
        formatFBuExact(a.totalExpenses),
        formatFBuExact(a.cashboxAmount),
        formatFBuExact(a.memberContribution),
        formatFBuExact(a.pekdevContribution),
      ]),
      headStyles: { fillColor: [6, 43, 85], textColor: 255, fontSize: 7 },
      bodyStyles: { fontSize: 6.8 },
    });
  }

  addSignaturesAndFooter(doc, responsibleName, landscape);
  doc.save(`pekdev-finance-${reportType}-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export async function exportCashboxExcel(entries: PfmPdfCashboxEntry[]) {
  const headerCell = (text: string) => ({
    value: text,
    fontWeight: 'bold' as const,
    backgroundColor: '#062B55',
    color: '#FFFFFF',
  });
  const rows: Row[] = [
    [
      headerCell('Référence'),
      headerCell('Date'),
      headerCell('Sens'),
      headerCell('Catégorie'),
      headerCell('Description'),
      headerCell('Tiers'),
      headerCell('Justificatif'),
      headerCell('Statut'),
      headerCell('Montant (FBu)'),
    ],
    ...entries.map((e) => [
      safeExcelText(e.reference),
      safeExcelText(e.entryDate),
      e.direction === 'in' ? 'Entrée' : 'Sortie',
      safeExcelText(PFM_CASHBOX_CATEGORY_LABELS[e.category] || e.category),
      safeExcelText(e.description),
      safeExcelText(e.counterparty),
      safeExcelText(e.receiptRef),
      e.status === 'active' ? 'Active' : 'Annulée',
      e.amount,
    ]),
  ];
  const sheets: Sheet<Blob>[] = [{ sheet: 'Journal de caisse', data: rows }];
  await writeXlsxFile(sheets).toFile(
    `pekdev-journal-caisse-${new Date().toISOString().slice(0, 10)}.xlsx`,
  );
}
