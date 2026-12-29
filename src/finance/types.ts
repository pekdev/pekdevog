export type FinanceRole = 'dg' | 'treasurer' | 'cashier' | 'auditor';

export type IncomeType =
  | 'commercial'
  | 'capital_contribution'
  | 'loan'
  | 'repayment';

export type ExpenseKind = 'operating' | 'other' | 'loan_repayment';

export type PaymentMethod =
  | 'cash'
  | 'bank_transfer'
  | 'mobile_money'
  | 'cheque'
  | 'card';

export type InvoiceStatus = 'unpaid' | 'partial' | 'paid' | 'cancelled';

export type SalaryStatus = 'pending' | 'paid';

export type BudgetPeriod = 'monthly' | 'annual';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'annual';

export interface RolePermissions {
  canManageUsers: boolean;
  canManageSettings: boolean;
  canManageCapital: boolean;
  canCreateIncome: boolean;
  canCreateExpense: boolean;
  canEditRecords: boolean;
  canManageInvoices: boolean;
  canRecordPayment: boolean;
  canManageSalaries: boolean;
  canManageBudgets: boolean;
  canDelete: boolean;
  canBackupRestore: boolean;
}

export const FINANCE_ROLE_LABELS: Record<FinanceRole, string> = {
  dg: 'Directeur général',
  treasurer: 'Trésorier',
  cashier: 'Caissier',
  auditor: 'Auditeur',
};

export const FINANCE_ROLE_DESCRIPTIONS: Record<FinanceRole, string> = {
  dg: 'Accès complet : capital, opérations, budgets, salaires, utilisateurs, sauvegardes et suppressions.',
  treasurer:
    'Gestion financière complète : recettes, dépenses, factures, salaires, budgets et rapports (sans gestion des utilisateurs ni suppression).',
  cashier:
    'Saisie des recettes, dépenses et paiements clients au quotidien (sans modification des paramètres, budgets ni salaires).',
  auditor:
    'Accès en lecture seule : consultation du tableau de bord, des journaux, de l’historique et export des rapports.',
};

export const ROLE_PERMISSIONS: Record<FinanceRole, RolePermissions> = {
  dg: {
    canManageUsers: true,
    canManageSettings: true,
    canManageCapital: true,
    canCreateIncome: true,
    canCreateExpense: true,
    canEditRecords: true,
    canManageInvoices: true,
    canRecordPayment: true,
    canManageSalaries: true,
    canManageBudgets: true,
    canDelete: true,
    canBackupRestore: true,
  },
  treasurer: {
    canManageUsers: false,
    canManageSettings: false,
    canManageCapital: false,
    canCreateIncome: true,
    canCreateExpense: true,
    canEditRecords: true,
    canManageInvoices: true,
    canRecordPayment: true,
    canManageSalaries: true,
    canManageBudgets: true,
    canDelete: false,
    canBackupRestore: false,
  },
  cashier: {
    canManageUsers: false,
    canManageSettings: false,
    canManageCapital: false,
    canCreateIncome: true,
    canCreateExpense: true,
    canEditRecords: false,
    canManageInvoices: false,
    canRecordPayment: true,
    canManageSalaries: false,
    canManageBudgets: false,
    canDelete: false,
    canBackupRestore: false,
  },
  auditor: {
    canManageUsers: false,
    canManageSettings: false,
    canManageCapital: false,
    canCreateIncome: false,
    canCreateExpense: false,
    canEditRecords: false,
    canManageInvoices: false,
    canRecordPayment: false,
    canManageSalaries: false,
    canManageBudgets: false,
    canDelete: false,
    canBackupRestore: false,
  },
};

export const INCOME_TYPE_LABELS: Record<IncomeType, string> = {
  commercial: 'Recette commerciale',
  capital_contribution: 'Apport en capital',
  loan: 'Emprunt reçu',
  repayment: 'Remboursement reçu',
};

export const EXPENSE_KIND_LABELS: Record<ExpenseKind, string> = {
  operating: 'Charge d’exploitation',
  other: 'Autre charge',
  loan_repayment: 'Remboursement d’emprunt',
};

export const EXPENSE_CATEGORIES = [
  'Salaires & primes',
  'Loyer & locaux',
  'Électricité, eau & Internet',
  'Transport & déplacements',
  'Matériel & équipements',
  'Fournitures & impression',
  'Marketing & communication',
  'Logiciels & hébergement',
  'Impôts & taxes',
  'Maintenance & réparations',
  'Remboursement emprunt',
  'Frais bancaires & Mobile Money',
  'Autres charges',
] as const;

export const INCOME_SOURCES = [
  'Développement Web & Mobile',
  'Design & Création graphique',
  'Imprimerie',
  'Réseaux & Systèmes',
  'PEKDEV Academy (Formation)',
  'Studio & Média',
  'Boutique & Ventes',
  'Prestation / Conseil',
  'Apport associé / Capital',
  'Financement / Emprunt',
  'Autre source',
] as const;

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Espèces',
  bank_transfer: 'Virement bancaire',
  mobile_money: 'Mobile Money (Lumicash / EcoCash)',
  cheque: 'Chèque',
  card: 'Carte bancaire',
};

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  unpaid: 'Impayée',
  partial: 'Partiellement payée',
  paid: 'Payée',
  cancelled: 'Annulée',
};

export interface ProfitAllocation {
  reinvestment: number;
  reserve: number;
  partners: number;
  innovation: number;
  marketing: number;
}

export interface FinanceSettings {
  id: 'default';
  companyName: string;
  currency: 'FBu';
  initialCapital: number;
  initialCapitalDate: string;
  initialCapitalNote: string;
  lowBalanceThreshold: number;
  excessiveExpenseThreshold: number;
  monthlyExpenseLimit: number;
  profitAllocation: ProfitAllocation;
  updatedAt: string;
}

export const DEFAULT_FINANCE_SETTINGS: FinanceSettings = {
  id: 'default',
  companyName: 'PEKDEV',
  currency: 'FBu',
  initialCapital: 0,
  initialCapitalDate: new Date().toISOString().slice(0, 10),
  initialCapitalNote: '',
  lowBalanceThreshold: 0,
  excessiveExpenseThreshold: 0,
  monthlyExpenseLimit: 0,
  profitAllocation: {
    reinvestment: 40,
    reserve: 20,
    partners: 20,
    innovation: 10,
    marketing: 10,
  },
  updatedAt: new Date().toISOString(),
};

export interface FinanceUser {
  id: string;
  fullName: string;
  email: string;
  role: FinanceRole;
  active: boolean;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
  lastLoginAt: string | null;
}

export type PublicFinanceUser = Omit<FinanceUser, 'passwordSalt' | 'passwordHash'>;

export interface FinanceIncome {
  id: string;
  reference: string;
  date: string;
  amount: number;
  incomeType: IncomeType;
  source: string;
  clientId: string | null;
  clientName: string;
  description: string;
  paymentMethod: PaymentMethod;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceExpense {
  id: string;
  reference: string;
  date: string;
  amount: number;
  kind: ExpenseKind;
  category: string;
  beneficiary: string;
  description: string;
  paymentMethod: PaymentMethod;
  receiptRef: string;
  receiptDataUrl: string | null;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceClient {
  id: string;
  name: string;
  company: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceInvoice {
  id: string;
  invoiceNumber: string;
  clientId: string;
  clientName: string;
  issueDate: string;
  dueDate: string;
  description: string;
  totalAmount: number;
  advanceAmount: number;
  status: InvoiceStatus;
  notes: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceInvoicePayment {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  clientId: string;
  clientName: string;
  date: string;
  amount: number;
  paymentMethod: PaymentMethod;
  note: string;
  isAdvance: boolean;
  createdBy: string;
  createdByName: string;
  createdAt: string;
}

export interface FinanceSalary {
  id: string;
  reference: string;
  employeeName: string;
  roleTitle: string;
  periodMonth: string;
  baseSalary: number;
  commission: number;
  deductions: number;
  netAmount: number;
  paymentDate: string;
  paymentMethod: PaymentMethod;
  status: SalaryStatus;
  notes: string;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceBudget {
  id: string;
  period: BudgetPeriod;
  periodKey: string;
  category: string;
  plannedAmount: number;
  notes: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinanceAuditEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: FinanceRole | 'system';
  action: string;
  entity: string;
  entityId: string;
  details: string;
}

export interface FinanceDataset {
  settings: FinanceSettings;
  users: FinanceUser[];
  incomes: FinanceIncome[];
  expenses: FinanceExpense[];
  clients: FinanceClient[];
  invoices: FinanceInvoice[];
  invoicePayments: FinanceInvoicePayment[];
  salaries: FinanceSalary[];
  budgets: FinanceBudget[];
  auditLogs: FinanceAuditEntry[];
}

export interface FinanceBackupSnapshot {
  app: 'PEKDEV FINANCE';
  schemaVersion: 1;
  exportedAt: string;
  data: FinanceDataset;
}

export interface FinanceAlert {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  category: 'balance' | 'expense' | 'budget' | 'debt';
}

export interface FinancialSummary {
  initialCapital: number;
  commercialIncomes: number;
  invoicePaymentsTotal: number;
  chiffreAffaires: number;
  capitalContributions: number;
  loansReceived: number;
  repaymentsReceived: number;
  totalEncaissements: number;
  operatingExpenses: number;
  otherExpenses: number;
  loanRepaymentsPaid: number;
  salariesPaid: number;
  salariesPending: number;
  totalCharges: number;
  totalOtherCharges: number;
  totalDecaissements: number;
  cashBalance: number;
  netProfit: number;
  netMarginPct: number;
  totalInvoiced: number;
  totalPaidOnInvoices: number;
  clientDebts: number;
  overdueInvoicesCount: number;
  allocation: {
    reinvestment: number;
    reserve: number;
    partners: number;
    innovation: number;
    marketing: number;
  };
}
