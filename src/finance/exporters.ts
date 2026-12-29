import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import writeXlsxFile from 'write-excel-file/browser';
import type { Row, Sheet } from 'write-excel-file/browser';
import {
  computeFinancialSummary,
  formatFBu,
  formatPct,
  getInvoiceDebt,
  getInvoicePaidAmount,
} from './calculations.ts';
import type {
  FinanceBackupSnapshot,
  FinanceDataset,
  FinanceInvoice,
  FinanceInvoicePayment,
} from './types.ts';
import {
  EXPENSE_KIND_LABELS,
  FINANCE_ROLE_LABELS,
  INCOME_TYPE_LABELS,
  INVOICE_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
} from './types.ts';

function safeExcelText(val: string | number | null | undefined): string {
  const s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) return `'${s}`;
  return s;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadJsonBackup(snapshot: FinanceBackupSnapshot): void {
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const datePart = new Date().toISOString().slice(0, 10);
  downloadBlob(blob, `pekdev-finance-sauvegarde-${datePart}.json`);
}

export function downloadSqlSchema(sqlContent: string): void {
  const blob = new Blob([sqlContent], { type: 'text/sql;charset=utf-8' });
  downloadBlob(blob, 'pekdev-finance-mysql-schema.sql');
}

function headerCell(text: string) {
  return {
    value: text,
    fontWeight: 'bold' as const,
    backgroundColor: '#062B55',
    color: '#FFFFFF',
  };
}

export async function exportFinanceExcel(
  data: FinanceDataset,
  periodLabel: string,
): Promise<void> {
  const summary = computeFinancialSummary(data);

  const summaryRows: Row[] = [
    [headerCell('PEKDEV FINANCE — Synthèse financière'), headerCell(safeExcelText(periodLabel))],
    ['Capital initial (FBu)', summary.initialCapital],
    ['Recettes commerciales directes (FBu)', summary.commercialIncomes],
    ['Encaissements sur factures (FBu)', summary.invoicePaymentsTotal],
    ['Chiffre d’affaires total (FBu)', summary.chiffreAffaires],
    ['Apports en capital (FBu)', summary.capitalContributions],
    ['Emprunts reçus (FBu)', summary.loansReceived],
    ['Remboursements reçus (FBu)', summary.repaymentsReceived],
    ['Total encaissements (FBu)', summary.totalEncaissements],
    ['Charges d’exploitation (dépenses) (FBu)', summary.operatingExpenses],
    ['Salaires & commissions payés (FBu)', summary.salariesPaid],
    ['Autres charges (FBu)', summary.otherExpenses],
    ['Remboursements d’emprunt payés (FBu)', summary.loanRepaymentsPaid],
    ['Total décaissements (FBu)', summary.totalDecaissements],
    ['Solde de trésorerie (FBu)', summary.cashBalance],
    ['Bénéfice net (FBu)', summary.netProfit],
    ['Taux de marge nette (%)', Number(summary.netMarginPct.toFixed(2))],
    ['Total facturé clients (FBu)', summary.totalInvoiced],
    ['Dettes clients restantes (FBu)', summary.clientDebts],
    ['Part réinvestissement (FBu)', summary.allocation.reinvestment],
    ['Part réserve (FBu)', summary.allocation.reserve],
    ['Part associés (FBu)', summary.allocation.partners],
    ['Part innovation (FBu)', summary.allocation.innovation],
    ['Part marketing (FBu)', summary.allocation.marketing],
  ];

  const incomeRows: Row[] = [
    [
      headerCell('Référence'),
      headerCell('Date'),
      headerCell('Type'),
      headerCell('Source'),
      headerCell('Client'),
      headerCell('Description'),
      headerCell('Paiement'),
      headerCell('Montant (FBu)'),
    ],
    ...data.incomes.map((i) => [
      safeExcelText(i.reference),
      safeExcelText(i.date),
      safeExcelText(INCOME_TYPE_LABELS[i.incomeType]),
      safeExcelText(i.source),
      safeExcelText(i.clientName),
      safeExcelText(i.description),
      safeExcelText(PAYMENT_METHOD_LABELS[i.paymentMethod]),
      i.amount,
    ]),
  ];

  const expenseRows: Row[] = [
    [
      headerCell('Référence'),
      headerCell('Date'),
      headerCell('Nature'),
      headerCell('Catégorie'),
      headerCell('Bénéficiaire'),
      headerCell('Description'),
      headerCell('Paiement'),
      headerCell('Justificatif'),
      headerCell('Montant (FBu)'),
    ],
    ...data.expenses.map((e) => [
      safeExcelText(e.reference),
      safeExcelText(e.date),
      safeExcelText(EXPENSE_KIND_LABELS[e.kind]),
      safeExcelText(e.category),
      safeExcelText(e.beneficiary),
      safeExcelText(e.description),
      safeExcelText(PAYMENT_METHOD_LABELS[e.paymentMethod]),
      safeExcelText(e.receiptRef || (e.receiptDataUrl ? 'Pièce jointe' : '')),
      e.amount,
    ]),
  ];

  const invoiceRows: Row[] = [
    [
      headerCell('N° Facture'),
      headerCell('Client'),
      headerCell('Émission'),
      headerCell('Échéance'),
      headerCell('Statut'),
      headerCell('Montant facturé (FBu)'),
      headerCell('Payé (FBu)'),
      headerCell('Dette restante (FBu)'),
    ],
    ...data.invoices.map((inv) => {
      const paid = getInvoicePaidAmount(inv.id, data.invoicePayments);
      const debt = getInvoiceDebt(inv, data.invoicePayments);
      return [
        safeExcelText(inv.invoiceNumber),
        safeExcelText(inv.clientName),
        safeExcelText(inv.issueDate),
        safeExcelText(inv.dueDate),
        safeExcelText(INVOICE_STATUS_LABELS[inv.status]),
        inv.totalAmount,
        paid,
        debt,
      ];
    }),
  ];

  const salaryRows: Row[] = [
    [
      headerCell('Référence'),
      headerCell('Mois'),
      headerCell('Employé'),
      headerCell('Poste'),
      headerCell('Salaire base (FBu)'),
      headerCell('Commission (FBu)'),
      headerCell('Retenues (FBu)'),
      headerCell('Net (FBu)'),
      headerCell('Statut'),
    ],
    ...data.salaries.map((s) => [
      safeExcelText(s.reference),
      safeExcelText(s.periodMonth),
      safeExcelText(s.employeeName),
      safeExcelText(s.roleTitle),
      s.baseSalary,
      s.commission,
      s.deductions,
      s.netAmount,
      s.status === 'paid' ? 'Payé' : 'En attente',
    ]),
  ];

  const budgetRows: Row[] = [
    [
      headerCell('Type'),
      headerCell('Période'),
      headerCell('Catégorie'),
      headerCell('Budget prévu (FBu)'),
      headerCell('Notes'),
    ],
    ...data.budgets.map((b) => [
      b.period === 'monthly' ? 'Mensuel' : 'Annuel',
      safeExcelText(b.periodKey),
      safeExcelText(b.category),
      b.plannedAmount,
      safeExcelText(b.notes),
    ]),
  ];

  const auditRows: Row[] = [
    [
      headerCell('Horodatage'),
      headerCell('Acteur'),
      headerCell('Rôle'),
      headerCell('Action'),
      headerCell('Module'),
      headerCell('Détails'),
    ],
    ...data.auditLogs.map((a) => [
      safeExcelText(a.timestamp),
      safeExcelText(a.actorName),
      safeExcelText(a.actorRole === 'system' ? 'Système' : FINANCE_ROLE_LABELS[a.actorRole]),
      safeExcelText(a.action),
      safeExcelText(a.entity),
      safeExcelText(a.details),
    ]),
  ];

  const sheets: Sheet<Blob>[] = [
    { sheet: 'Résumé', data: summaryRows, columns: [{ width: 42 }, { width: 24 }] },
    { sheet: 'Recettes', data: incomeRows },
    { sheet: 'Dépenses', data: expenseRows },
    { sheet: 'Factures', data: invoiceRows },
    { sheet: 'Salaires', data: salaryRows },
    { sheet: 'Budgets', data: budgetRows },
    { sheet: 'Historique', data: auditRows },
  ];

  const datePart = new Date().toISOString().slice(0, 10);
  await writeXlsxFile(sheets).toFile(`pekdev-finance-${datePart}.xlsx`);
}

function addPdfBrandHeader(
  doc: jsPDF,
  title: string,
  subtitle: string,
  landscape = false,
): void {
  const width = landscape ? 297 : 210;
  doc.setFillColor(6, 43, 85);
  doc.rect(0, 0, width, 26, 'F');
  doc.setFillColor(255, 122, 0);
  doc.rect(0, 26, width, 2.2, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('PEKDEV FINANCE', 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(225, 232, 242);
  doc.text('Gestion financière intelligente — Burundi (FBu)', 14, 19);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(title, width - 14, 12, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 204, 153);
  doc.text(subtitle, width - 14, 19, { align: 'right' });
}

function addPdfFooter(doc: jsPDF, landscape = false): void {
  const total = doc.getNumberOfPages();
  const width = landscape ? 297 : 210;
  const height = landscape ? 210 : 297;
  const dateStr = new Date().toLocaleDateString('fr-FR');
  for (let i = 1; i <= total; i += 1) {
    doc.setPage(i);
    doc.setDrawColor(210, 218, 228);
    doc.line(14, height - 13, width - 14, height - 13);
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(`PEKDEV FINANCE · Généré le ${dateStr} · Devise : FBu`, 14, height - 8);
    doc.text(`Page ${i} / ${total}`, width - 14, height - 8, { align: 'right' });
  }
}

export function exportFinanceReportPdf(
  data: FinanceDataset,
  periodLabel: string,
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const summary = computeFinancialSummary(data);

  addPdfBrandHeader(doc, 'Rapport financier officiel', periodLabel, false);

  autoTable(doc, {
    startY: 36,
    head: [['Indicateur financier', 'Montant / Valeur']],
    body: [
      ['Capital initial', formatFBu(summary.initialCapital)],
      ['Chiffre d’affaires (commercial + paiements factures)', formatFBu(summary.chiffreAffaires)],
      ['Apports en capital', formatFBu(summary.capitalContributions)],
      ['Emprunts reçus', formatFBu(summary.loansReceived)],
      ['Remboursements reçus', formatFBu(summary.repaymentsReceived)],
      ['Total des encaissements', formatFBu(summary.totalEncaissements)],
      ['Charges d’exploitation (dépenses + salaires payés)', formatFBu(summary.totalCharges)],
      ['Autres charges', formatFBu(summary.totalOtherCharges)],
      ['Remboursements d’emprunt payés', formatFBu(summary.loanRepaymentsPaid)],
      ['Total des décaissements', formatFBu(summary.totalDecaissements)],
      ['Solde de trésorerie', formatFBu(summary.cashBalance)],
      ['Bénéfice net', formatFBu(summary.netProfit)],
      ['Taux de marge nette', formatPct(summary.netMarginPct)],
      ['Dettes clients en cours', formatFBu(summary.clientDebts)],
    ],
    theme: 'striped',
    headStyles: { fillColor: [6, 43, 85], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 8.5, textColor: [36, 52, 74] },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  let nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 120;

  if (summary.netProfit > 0) {
    const a = data.settings.profitAllocation;
    autoTable(doc, {
      startY: nextY + 6,
      head: [['Affectation du bénéfice net', '%', 'Montant (FBu)']],
      body: [
        ['Réinvestissement', `${a.reinvestment} %`, formatFBu(summary.allocation.reinvestment)],
        ['Réserve de sécurité', `${a.reserve} %`, formatFBu(summary.allocation.reserve)],
        ['Associés', `${a.partners} %`, formatFBu(summary.allocation.partners)],
        ['Innovation & R&D', `${a.innovation} %`, formatFBu(summary.allocation.innovation)],
        ['Marketing & croissance', `${a.marketing} %`, formatFBu(summary.allocation.marketing)],
      ],
      theme: 'grid',
      headStyles: { fillColor: [255, 122, 0], textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8 },
      columnStyles: { 1: { halign: 'center' }, 2: { halign: 'right', fontStyle: 'bold' } },
    });
    nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? nextY + 40;
  }

  if (data.incomes.length > 0) {
    autoTable(doc, {
      startY: nextY + 8,
      head: [['Date', 'Réf.', 'Type', 'Source', 'Client', 'Montant']],
      body: data.incomes.map((i) => [
        i.date,
        i.reference,
        INCOME_TYPE_LABELS[i.incomeType],
        i.source,
        i.clientName || '—',
        formatFBu(i.amount),
      ]),
      headStyles: { fillColor: [6, 43, 85], fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      columnStyles: { 5: { halign: 'right' } },
    });
    nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? nextY + 30;
  }

  if (data.expenses.length > 0) {
    autoTable(doc, {
      startY: nextY + 8,
      head: [['Date', 'Réf.', 'Catégorie', 'Bénéficiaire', 'Justificatif', 'Montant']],
      body: data.expenses.map((e) => [
        e.date,
        e.reference,
        e.category,
        e.beneficiary,
        e.receiptRef || (e.receiptDataUrl ? 'Joint' : '—'),
        formatFBu(e.amount),
      ]),
      headStyles: { fillColor: [185, 28, 28], fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      columnStyles: { 5: { halign: 'right' } },
    });
  }

  addPdfFooter(doc, false);
  const datePart = new Date().toISOString().slice(0, 10);
  doc.save(`pekdev-finance-rapport-${datePart}.pdf`);
}

export function exportInvoicePdf(
  invoice: FinanceInvoice,
  payments: FinanceInvoicePayment[],
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const related = payments.filter((p) => p.invoiceId === invoice.id);
  const paid = related.reduce((sum, p) => sum + p.amount, 0);
  const debt = Math.max(0, invoice.totalAmount - paid);

  addPdfBrandHeader(doc, `Facture ${invoice.invoiceNumber}`, INVOICE_STATUS_LABELS[invoice.status], false);

  doc.setTextColor(6, 43, 85);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Client :', 14, 40);
  doc.setFont('helvetica', 'normal');
  doc.text(invoice.clientName, 14, 46);
  doc.setFontSize(9);
  doc.setTextColor(80, 96, 118);
  doc.text(`Date d’émission : ${invoice.issueDate}`, 14, 53);
  doc.text(`Date d’échéance : ${invoice.dueDate}`, 14, 59);

  autoTable(doc, {
    startY: 68,
    head: [['Description de la prestation', 'Montant facturé (FBu)']],
    body: [[invoice.description, formatFBu(invoice.totalAmount)]],
    headStyles: { fillColor: [6, 43, 85], textColor: 255 },
    columnStyles: { 1: { halign: 'right', fontStyle: 'bold' } },
  });

  let y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 100;

  if (related.length > 0) {
    autoTable(doc, {
      startY: y + 8,
      head: [['Date', 'Type', 'Mode de paiement', 'Note', 'Montant payé']],
      body: related.map((p) => [
        p.date,
        p.isAdvance ? 'Avance' : 'Paiement',
        PAYMENT_METHOD_LABELS[p.paymentMethod],
        p.note || '—',
        formatFBu(p.amount),
      ]),
      headStyles: { fillColor: [255, 122, 0], textColor: 255, fontSize: 8.5 },
      bodyStyles: { fontSize: 8 },
      columnStyles: { 4: { halign: 'right' } },
    });
    y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 30;
  }

  autoTable(doc, {
    startY: y + 8,
    body: [
      ['Total facturé', formatFBu(invoice.totalAmount)],
      ['Total payé (avances incluses)', formatFBu(paid)],
      ['Reste à payer (dette client)', formatFBu(debt)],
    ],
    theme: 'grid',
    bodyStyles: { fontSize: 9.5, fontStyle: 'bold' },
    columnStyles: { 1: { halign: 'right' } },
    margin: { left: 105 },
  });

  addPdfFooter(doc, false);
  doc.save(`${invoice.invoiceNumber}.pdf`);
}
