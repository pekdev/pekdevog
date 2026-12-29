import type {
  FinanceAlert,
  FinanceDataset,
  FinanceInvoice,
  FinanceInvoicePayment,
  FinancialSummary,
  ReportPeriod,
} from './types.ts';

export function formatFBu(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const formatted = new Intl.NumberFormat('fr-FR', {
    maximumFractionDigits: 0,
  })
    .format(safe)
    .replace(/\u202f|\u00a0/g, ' ');
  return `${formatted} FBu`;
}

export function formatPct(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe.toFixed(1).replace('.', ',')} %`;
}

export function getInvoicePaidAmount(
  invoiceId: string,
  payments: FinanceInvoicePayment[],
): number {
  return payments
    .filter((p) => p.invoiceId === invoiceId)
    .reduce((sum, p) => sum + (Number.isFinite(p.amount) ? p.amount : 0), 0);
}

export function getInvoiceDebt(
  invoice: FinanceInvoice,
  payments: FinanceInvoicePayment[],
): number {
  if (invoice.status === 'cancelled') return 0;
  const paid = getInvoicePaidAmount(invoice.id, payments);
  return Math.max(0, invoice.totalAmount - paid);
}

export function computeFinancialSummary(data: FinanceDataset): FinancialSummary {
  const initialCapital = data.settings.initialCapital || 0;

  let commercialIncomes = 0;
  let capitalContributions = 0;
  let loansReceived = 0;
  let repaymentsReceived = 0;

  for (const inc of data.incomes) {
    const amt = Math.max(0, Math.round(inc.amount || 0));
    if (inc.incomeType === 'commercial') commercialIncomes += amt;
    else if (inc.incomeType === 'capital_contribution') capitalContributions += amt;
    else if (inc.incomeType === 'loan') loansReceived += amt;
    else if (inc.incomeType === 'repayment') repaymentsReceived += amt;
  }

  const invoicePaymentsTotal = data.invoicePayments.reduce(
    (sum, p) => sum + Math.max(0, Math.round(p.amount || 0)),
    0,
  );

  // Chiffre d'affaires = recettes commerciales encaissées + encaissements sur factures
  const chiffreAffaires = commercialIncomes + invoicePaymentsTotal;

  // Total encaissements = toutes entrées de trésorerie
  const totalEncaissements =
    commercialIncomes +
    invoicePaymentsTotal +
    capitalContributions +
    loansReceived +
    repaymentsReceived;

  let operatingExpenses = 0;
  let otherExpenses = 0;
  let loanRepaymentsPaid = 0;

  for (const exp of data.expenses) {
    const amt = Math.max(0, Math.round(exp.amount || 0));
    if (exp.kind === 'operating') operatingExpenses += amt;
    else if (exp.kind === 'loan_repayment') loanRepaymentsPaid += amt;
    else otherExpenses += amt;
  }

  let salariesPaid = 0;
  let salariesPending = 0;
  for (const sal of data.salaries) {
    const net = Math.max(0, Math.round(sal.netAmount || 0));
    if (sal.status === 'paid') salariesPaid += net;
    else salariesPending += net;
  }

  // Charges d'exploitation = dépenses d'exploitation + salaires payés
  const totalCharges = operatingExpenses + salariesPaid;
  // Autres charges = autres dépenses (les remboursements d'emprunt réduisent la trésorerie mais sont tracés à part)
  const totalOtherCharges = otherExpenses;

  const totalDecaissements =
    operatingExpenses + otherExpenses + loanRepaymentsPaid + salariesPaid;

  // Solde de trésorerie = capital initial + encaissements − décaissements
  const cashBalance = initialCapital + totalEncaissements - totalDecaissements;

  // Bénéfice net = chiffre d'affaires − charges − autres charges
  const netProfit = chiffreAffaires - totalCharges - totalOtherCharges;

  // Taux de marge nette = bénéfice net / chiffre d'affaires × 100
  const netMarginPct =
    chiffreAffaires > 0 ? (netProfit / chiffreAffaires) * 100 : 0;

  const activeInvoices = data.invoices.filter((inv) => inv.status !== 'cancelled');
  const totalInvoiced = activeInvoices.reduce(
    (sum, inv) => sum + Math.max(0, Math.round(inv.totalAmount || 0)),
    0,
  );
  const totalPaidOnInvoices = activeInvoices.reduce(
    (sum, inv) => sum + getInvoicePaidAmount(inv.id, data.invoicePayments),
    0,
  );
  const clientDebts = activeInvoices.reduce(
    (sum, inv) => sum + getInvoiceDebt(inv, data.invoicePayments),
    0,
  );

  const today = new Date().toISOString().slice(0, 10);
  const overdueInvoicesCount = activeInvoices.filter((inv) => {
    const debt = getInvoiceDebt(inv, data.invoicePayments);
    return debt > 0 && inv.dueDate && inv.dueDate < today;
  }).length;

  // Répartition configurable des bénéfices positifs
  const alloc = data.settings.profitAllocation;
  const distributable = netProfit > 0 ? netProfit : 0;
  const allocation = {
    reinvestment: Math.round((distributable * alloc.reinvestment) / 100),
    reserve: Math.round((distributable * alloc.reserve) / 100),
    partners: Math.round((distributable * alloc.partners) / 100),
    innovation: Math.round((distributable * alloc.innovation) / 100),
    marketing: Math.round((distributable * alloc.marketing) / 100),
  };

  return {
    initialCapital,
    commercialIncomes,
    invoicePaymentsTotal,
    chiffreAffaires,
    capitalContributions,
    loansReceived,
    repaymentsReceived,
    totalEncaissements,
    operatingExpenses,
    otherExpenses,
    loanRepaymentsPaid,
    salariesPaid,
    salariesPending,
    totalCharges,
    totalOtherCharges,
    totalDecaissements,
    cashBalance,
    netProfit,
    netMarginPct,
    totalInvoiced,
    totalPaidOnInvoices,
    clientDebts,
    overdueInvoicesCount,
    allocation,
  };
}

export function computeSmartAlerts(
  data: FinanceDataset,
  summary: FinancialSummary,
): FinanceAlert[] {
  const alerts: FinanceAlert[] = [];
  const { settings } = data;
  const currentMonth = new Date().toISOString().slice(0, 7);

  if (summary.cashBalance < 0) {
    alerts.push({
      id: 'negative-balance',
      severity: 'critical',
      category: 'balance',
      title: 'Solde de trésorerie négatif',
      message: `La trésorerie est en déficit de ${formatFBu(Math.abs(summary.cashBalance))}. Vérifiez les décaissements ou planifiez un apport.`,
    });
  } else if (
    settings.lowBalanceThreshold > 0 &&
    summary.cashBalance < settings.lowBalanceThreshold
  ) {
    alerts.push({
      id: 'low-balance',
      severity: 'warning',
      category: 'balance',
      title: 'Solde de trésorerie faible',
      message: `Le solde actuel (${formatFBu(summary.cashBalance)}) est inférieur au seuil défini (${formatFBu(settings.lowBalanceThreshold)}).`,
    });
  }

  const monthExpenses = data.expenses
    .filter((e) => e.date.startsWith(currentMonth))
    .reduce((sum, e) => sum + e.amount, 0);
  const monthSalaries = data.salaries
    .filter((s) => s.status === 'paid' && s.paymentDate.startsWith(currentMonth))
    .reduce((sum, s) => sum + s.netAmount, 0);
  const totalMonthOutflow = monthExpenses + monthSalaries;

  if (
    settings.monthlyExpenseLimit > 0 &&
    totalMonthOutflow > settings.monthlyExpenseLimit
  ) {
    alerts.push({
      id: 'monthly-limit',
      severity: 'critical',
      category: 'expense',
      title: 'Plafond de dépenses mensuel dépassé',
      message: `Les sorties du mois (${formatFBu(totalMonthOutflow)}) dépassent la limite fixée à ${formatFBu(settings.monthlyExpenseLimit)}.`,
    });
  }

  if (settings.excessiveExpenseThreshold > 0) {
    const bigExpenses = data.expenses.filter(
      (e) =>
        e.date.startsWith(currentMonth) &&
        e.amount >= settings.excessiveExpenseThreshold,
    );
    if (bigExpenses.length > 0) {
      const top = bigExpenses.sort((a, b) => b.amount - a.amount)[0];
      alerts.push({
        id: 'excessive-expense',
        severity: 'warning',
        category: 'expense',
        title: `${bigExpenses.length} dépense(s) importante(s) ce mois`,
        message: `Dépense la plus élevée : ${top.category} (${formatFBu(top.amount)}) le ${top.date}.`,
      });
    }
  }

  // Budget overruns for current month
  const currentBudgets = data.budgets.filter(
    (b) => b.period === 'monthly' && b.periodKey === currentMonth,
  );
  for (const b of currentBudgets) {
    const spent = data.expenses
      .filter((e) => e.date.startsWith(currentMonth) && e.category === b.category)
      .reduce((sum, e) => sum + e.amount, 0);
    if (b.plannedAmount > 0 && spent > b.plannedAmount) {
      alerts.push({
        id: `budget-over-${b.id}`,
        severity: 'warning',
        category: 'budget',
        title: `Budget dépassé : ${b.category}`,
        message: `Dépensé ${formatFBu(spent)} sur un budget de ${formatFBu(b.plannedAmount)}.`,
      });
    }
  }

  if (summary.overdueInvoicesCount > 0) {
    alerts.push({
      id: 'overdue-invoices',
      severity: 'info',
      category: 'debt',
      title: `${summary.overdueInvoicesCount} facture(s) en retard`,
      message: `Total des dettes clients en cours : ${formatFBu(summary.clientDebts)}.`,
    });
  }

  return alerts;
}

export function isDateInPeriod(
  dateStr: string,
  period: ReportPeriod,
  anchorDate: string,
): boolean {
  if (!dateStr || !anchorDate) return false;
  if (period === 'daily') {
    return dateStr.slice(0, 10) === anchorDate.slice(0, 10);
  }
  if (period === 'monthly') {
    return dateStr.slice(0, 7) === anchorDate.slice(0, 7);
  }
  if (period === 'annual') {
    return dateStr.slice(0, 4) === anchorDate.slice(0, 4);
  }
  // weekly (ISO Monday-Sunday week containing anchorDate)
  const anchor = new Date(`${anchorDate.slice(0, 10)}T00:00:00Z`);
  const day = anchor.getUTCDay() || 7;
  const monday = new Date(anchor);
  monday.setUTCDate(anchor.getUTCDate() - (day - 1));
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  const target = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  return target >= monday && target <= sunday;
}

export function getPeriodLabel(period: ReportPeriod, anchorDate: string): string {
  const safe = anchorDate.slice(0, 10);
  const d = new Date(`${safe}T00:00:00Z`);
  if (period === 'daily') {
    return `Rapport journalier — ${d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric', timeZone: 'UTC' })}`;
  }
  if (period === 'monthly') {
    return `Rapport mensuel — ${d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })}`;
  }
  if (period === 'annual') {
    return `Rapport annuel — ${safe.slice(0, 4)}`;
  }
  const day = d.getUTCDay() || 7;
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() - (day - 1));
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);
  const fmt = (x: Date) =>
    x.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', timeZone: 'UTC' });
  return `Rapport hebdomadaire — ${fmt(monday)} au ${fmt(sunday)} ${sunday.getUTCFullYear()}`;
}

export function filterDatasetByPeriod(
  data: FinanceDataset,
  period: ReportPeriod,
  anchorDate: string,
): FinanceDataset {
  return {
    ...data,
    incomes: data.incomes.filter((x) => isDateInPeriod(x.date, period, anchorDate)),
    expenses: data.expenses.filter((x) => isDateInPeriod(x.date, period, anchorDate)),
    invoices: data.invoices.filter((x) => isDateInPeriod(x.issueDate, period, anchorDate)),
    invoicePayments: data.invoicePayments.filter((x) =>
      isDateInPeriod(x.date, period, anchorDate),
    ),
    salaries: data.salaries.filter((x) =>
      isDateInPeriod(x.paymentDate || `${x.periodMonth}-01`, period, anchorDate),
    ),
  };
}
