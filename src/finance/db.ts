import { z } from 'zod';
import { generateId } from './crypto.ts';
import type {
  FinanceAuditEntry,
  FinanceBackupSnapshot,
  FinanceBudget,
  FinanceClient,
  FinanceDataset,
  FinanceExpense,
  FinanceIncome,
  FinanceInvoice,
  FinanceInvoicePayment,
  FinanceRole,
  FinanceSalary,
  FinanceSettings,
  FinanceUser,
  PublicFinanceUser,
  RolePermissions,
} from './types.ts';
import { DEFAULT_FINANCE_SETTINGS, ROLE_PERMISSIONS } from './types.ts';

const DB_NAME = 'pekdev_finance_db';
const DB_VERSION = 1;

const STORES = {
  settings: 'settings',
  users: 'users',
  incomes: 'incomes',
  expenses: 'expenses',
  clients: 'clients',
  invoices: 'invoices',
  invoicePayments: 'invoice_payments',
  salaries: 'salaries',
  budgets: 'budgets',
  auditLogs: 'audit_logs',
} as const;

export interface FinanceActor {
  id: string;
  fullName: string;
  role: FinanceRole;
}

export function assertPermission(
  role: FinanceRole,
  permission: keyof RolePermissions,
): void {
  const perms = ROLE_PERMISSIONS[role];
  if (!perms || !perms[permission]) {
    throw new Error(
      'Accès refusé : votre rôle ne dispose pas des droits requis pour cette opération.',
    );
  }
}

export function toPublicUser(u: FinanceUser): PublicFinanceUser {
  const { passwordSalt: _s, passwordHash: _h, ...rest } = u;
  void _s;
  void _h;
  return rest;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.settings)) {
        db.createObjectStore(STORES.settings, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.users)) {
        const s = db.createObjectStore(STORES.users, { keyPath: 'id' });
        s.createIndex('email', 'email', { unique: true });
      }
      if (!db.objectStoreNames.contains(STORES.incomes)) {
        db.createObjectStore(STORES.incomes, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.expenses)) {
        db.createObjectStore(STORES.expenses, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.clients)) {
        db.createObjectStore(STORES.clients, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.invoices)) {
        db.createObjectStore(STORES.invoices, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.invoicePayments)) {
        db.createObjectStore(STORES.invoicePayments, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.salaries)) {
        db.createObjectStore(STORES.salaries, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.budgets)) {
        db.createObjectStore(STORES.budgets, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORES.auditLogs)) {
        db.createObjectStore(STORES.auditLogs, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('Impossible d’ouvrir la base locale IndexedDB.'));
  });
}

function getAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

function getOne<T>(
  db: IDBDatabase,
  storeName: string,
  key: IDBValidKey,
): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function putOne<T>(db: IDBDatabase, storeName: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function deleteOne(
  db: IDBDatabase,
  storeName: string,
  key: IDBValidKey,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function recordAudit(
  actor: FinanceActor | { id: string; fullName: string; role: 'system' },
  action: string,
  entity: string,
  entityId: string,
  details: string,
): Promise<void> {
  const db = await openDatabase();
  const entry: FinanceAuditEntry = {
    id: generateId('AUD'),
    timestamp: new Date().toISOString(),
    actorId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action,
    entity,
    entityId,
    details,
  };
  await putOne(db, STORES.auditLogs, entry);
  db.close();
}

export async function loadAllFinanceData(): Promise<FinanceDataset> {
  const db = await openDatabase();
  try {
    const [
      settingsRow,
      users,
      incomes,
      expenses,
      clients,
      invoices,
      invoicePayments,
      salaries,
      budgets,
      auditLogs,
    ] = await Promise.all([
      getOne<FinanceSettings>(db, STORES.settings, 'default'),
      getAll<FinanceUser>(db, STORES.users),
      getAll<FinanceIncome>(db, STORES.incomes),
      getAll<FinanceExpense>(db, STORES.expenses),
      getAll<FinanceClient>(db, STORES.clients),
      getAll<FinanceInvoice>(db, STORES.invoices),
      getAll<FinanceInvoicePayment>(db, STORES.invoicePayments),
      getAll<FinanceSalary>(db, STORES.salaries),
      getAll<FinanceBudget>(db, STORES.budgets),
      getAll<FinanceAuditEntry>(db, STORES.auditLogs),
    ]);

    const settings: FinanceSettings = settingsRow
      ? {
          ...DEFAULT_FINANCE_SETTINGS,
          ...settingsRow,
          profitAllocation: {
            ...DEFAULT_FINANCE_SETTINGS.profitAllocation,
            ...(settingsRow.profitAllocation || {}),
          },
        }
      : { ...DEFAULT_FINANCE_SETTINGS };

    return {
      settings,
      users,
      incomes: incomes.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
      expenses: expenses.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
      clients: clients.sort((a, b) => a.name.localeCompare(b.name, 'fr')),
      invoices: invoices.sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.createdAt.localeCompare(a.createdAt)),
      invoicePayments: invoicePayments.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
      salaries: salaries.sort((a, b) => b.periodMonth.localeCompare(a.periodMonth) || b.createdAt.localeCompare(a.createdAt)),
      budgets: budgets.sort((a, b) => b.periodKey.localeCompare(a.periodKey) || a.category.localeCompare(b.category, 'fr')),
      auditLogs: auditLogs.sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    };
  } finally {
    db.close();
  }
}

export async function initializeFirstRun(
  dgUser: FinanceUser,
  settings: FinanceSettings,
): Promise<void> {
  const db = await openDatabase();
  try {
    const existingUsers = await getAll<FinanceUser>(db, STORES.users);
    if (existingUsers.length > 0) {
      throw new Error('L’espace PEKDEV FINANCE est déjà initialisé.');
    }
    await putOne(db, STORES.users, dgUser);
    await putOne(db, STORES.settings, settings);
  } finally {
    db.close();
  }
  await recordAudit(
    { id: dgUser.id, fullName: dgUser.fullName, role: dgUser.role },
    'initialisation',
    'settings',
    'default',
    `Initialisation PEKDEV FINANCE par ${dgUser.fullName} (capital initial : ${settings.initialCapital} FBu).`,
  );
}

export async function saveSettings(
  settings: FinanceSettings,
  actor: FinanceActor,
): Promise<void> {
  assertPermission(actor.role, 'canManageSettings');
  const alloc = settings.profitAllocation;
  const totalPct =
    alloc.reinvestment + alloc.reserve + alloc.partners + alloc.innovation + alloc.marketing;
  if (Math.round(totalPct) !== 100) {
    throw new Error(
      `La répartition des bénéfices doit totaliser exactement 100 % (actuellement ${totalPct} %).`,
    );
  }
  const db = await openDatabase();
  try {
    await putOne(db, STORES.settings, {
      ...settings,
      id: 'default',
      updatedAt: new Date().toISOString(),
    });
  } finally {
    db.close();
  }
  await recordAudit(
    actor,
    'modification',
    'settings',
    'default',
    `Paramètres mis à jour (capital initial : ${settings.initialCapital} FBu, seuil alerte : ${settings.lowBalanceThreshold} FBu).`,
  );
}

export async function saveUser(
  user: FinanceUser,
  actor: FinanceActor,
  isNew: boolean,
): Promise<void> {
  assertPermission(actor.role, 'canManageUsers');
  const db = await openDatabase();
  try {
    const all = await getAll<FinanceUser>(db, STORES.users);
    const emailLower = user.email.trim().toLowerCase();
    const dup = all.find(
      (u) => u.email.toLowerCase() === emailLower && u.id !== user.id,
    );
    if (dup) {
      throw new Error('Un utilisateur avec cette adresse e-mail existe déjà.');
    }
    if (!user.active && user.id === actor.id) {
      throw new Error('Vous ne pouvez pas désactiver votre propre compte.');
    }
    await putOne(db, STORES.users, { ...user, email: emailLower });
  } finally {
    db.close();
  }
  await recordAudit(
    actor,
    isNew ? 'création' : 'modification',
    'user',
    user.id,
    `${isNew ? 'Création' : 'Mise à jour'} de l’utilisateur ${user.fullName} (${user.role}).`,
  );
}

export async function updateUserLastLogin(userId: string): Promise<void> {
  const db = await openDatabase();
  try {
    const user = await getOne<FinanceUser>(db, STORES.users, userId);
    if (user) {
      user.lastLoginAt = new Date().toISOString();
      await putOne(db, STORES.users, user);
    }
  } finally {
    db.close();
  }
}

export async function saveIncome(
  item: FinanceIncome,
  actor: FinanceActor,
  isNew: boolean,
): Promise<void> {
  assertPermission(actor.role, isNew ? 'canCreateIncome' : 'canEditRecords');
  if (!Number.isFinite(item.amount) || item.amount <= 0) {
    throw new Error('Le montant de la recette doit être strictement positif.');
  }
  const db = await openDatabase();
  try {
    await putOne(db, STORES.incomes, item);
  } finally {
    db.close();
  }
  await recordAudit(
    actor,
    isNew ? 'création' : 'modification',
    'income',
    item.id,
    `${isNew ? 'Ajout' : 'Modification'} recette ${item.reference} : ${item.amount} FBu (${item.source}).`,
  );
}

export async function deleteIncome(id: string, actor: FinanceActor): Promise<void> {
  assertPermission(actor.role, 'canDelete');
  const db = await openDatabase();
  try {
    await deleteOne(db, STORES.incomes, id);
  } finally {
    db.close();
  }
  await recordAudit(actor, 'suppression', 'income', id, `Suppression de la recette ${id}.`);
}

export async function saveExpense(
  item: FinanceExpense,
  actor: FinanceActor,
  isNew: boolean,
): Promise<void> {
  assertPermission(actor.role, isNew ? 'canCreateExpense' : 'canEditRecords');
  if (!Number.isFinite(item.amount) || item.amount <= 0) {
    throw new Error('Le montant de la dépense doit être strictement positif.');
  }
  const db = await openDatabase();
  try {
    await putOne(db, STORES.expenses, item);
  } finally {
    db.close();
  }
  await recordAudit(
    actor,
    isNew ? 'création' : 'modification',
    'expense',
    item.id,
    `${isNew ? 'Ajout' : 'Modification'} dépense ${item.reference} : ${item.amount} FBu (${item.category} → ${item.beneficiary}).`,
  );
}

export async function deleteExpense(id: string, actor: FinanceActor): Promise<void> {
  assertPermission(actor.role, 'canDelete');
  const db = await openDatabase();
  try {
    await deleteOne(db, STORES.expenses, id);
  } finally {
    db.close();
  }
  await recordAudit(actor, 'suppression', 'expense', id, `Suppression de la dépense ${id}.`);
}

export async function saveClient(
  client: FinanceClient,
  actor: FinanceActor,
  isNew: boolean,
): Promise<void> {
  assertPermission(actor.role, isNew ? 'canManageInvoices' : 'canEditRecords');
  const db = await openDatabase();
  try {
    await putOne(db, STORES.clients, client);
  } finally {
    db.close();
  }
  await recordAudit(
    actor,
    isNew ? 'création' : 'modification',
    'client',
    client.id,
    `${isNew ? 'Ajout' : 'Modification'} client : ${client.name}.`,
  );
}

export async function deleteClient(id: string, actor: FinanceActor): Promise<void> {
  assertPermission(actor.role, 'canDelete');
  const db = await openDatabase();
  try {
    await deleteOne(db, STORES.clients, id);
  } finally {
    db.close();
  }
  await recordAudit(actor, 'suppression', 'client', id, `Suppression du client ${id}.`);
}

export async function saveInvoice(
  invoice: FinanceInvoice,
  actor: FinanceActor,
  isNew: boolean,
): Promise<void> {
  assertPermission(actor.role, 'canManageInvoices');
  if (!Number.isFinite(invoice.totalAmount) || invoice.totalAmount <= 0) {
    throw new Error('Le montant facturé doit être strictement positif.');
  }
  const db = await openDatabase();
  try {
    await putOne(db, STORES.invoices, invoice);
  } finally {
    db.close();
  }
  await recordAudit(
    actor,
    isNew ? 'création' : 'modification',
    'invoice',
    invoice.id,
    `${isNew ? 'Création' : 'Modification'} facture ${invoice.invoiceNumber} (${invoice.clientName}) : ${invoice.totalAmount} FBu.`,
  );
}

export async function recordInvoicePayment(
  payment: FinanceInvoicePayment,
  actor: FinanceActor,
): Promise<void> {
  assertPermission(actor.role, 'canRecordPayment');
  if (!Number.isFinite(payment.amount) || payment.amount <= 0) {
    throw new Error('Le montant payé doit être strictement positif.');
  }
  const db = await openDatabase();
  try {
    const invoice = await getOne<FinanceInvoice>(db, STORES.invoices, payment.invoiceId);
    if (!invoice) {
      throw new Error('Facture introuvable.');
    }
    if (invoice.status === 'cancelled') {
      throw new Error('Impossible d’encaisser un paiement sur une facture annulée.');
    }
    const existingPayments = await getAll<FinanceInvoicePayment>(
      db,
      STORES.invoicePayments,
    );
    const alreadyPaid = existingPayments
      .filter((p) => p.invoiceId === invoice.id)
      .reduce((sum, p) => sum + p.amount, 0);
    const remaining = Math.max(0, invoice.totalAmount - alreadyPaid);
    if (payment.amount > remaining) {
      throw new Error(
        `Le paiement (${payment.amount} FBu) dépasse la dette restante (${remaining} FBu).`,
      );
    }
    await putOne(db, STORES.invoicePayments, payment);

    const newTotalPaid = alreadyPaid + payment.amount;
    invoice.status = newTotalPaid >= invoice.totalAmount ? 'paid' : 'partial';
    invoice.updatedAt = new Date().toISOString();
    if (payment.isAdvance) {
      invoice.advanceAmount = (invoice.advanceAmount || 0) + payment.amount;
    }
    await putOne(db, STORES.invoices, invoice);
  } finally {
    db.close();
  }
  await recordAudit(
    actor,
    'paiement',
    'invoice_payment',
    payment.id,
    `Paiement ${payment.isAdvance ? '(avance) ' : ''}sur ${payment.invoiceNumber} : ${payment.amount} FBu (${payment.clientName}).`,
  );
}

export async function deleteInvoice(id: string, actor: FinanceActor): Promise<void> {
  assertPermission(actor.role, 'canDelete');
  const db = await openDatabase();
  try {
    const payments = await getAll<FinanceInvoicePayment>(db, STORES.invoicePayments);
    for (const p of payments.filter((x) => x.invoiceId === id)) {
      await deleteOne(db, STORES.invoicePayments, p.id);
    }
    await deleteOne(db, STORES.invoices, id);
  } finally {
    db.close();
  }
  await recordAudit(actor, 'suppression', 'invoice', id, `Suppression de la facture ${id} et de ses paiements.`);
}

export async function saveSalary(
  item: FinanceSalary,
  actor: FinanceActor,
  isNew: boolean,
): Promise<void> {
  assertPermission(actor.role, 'canManageSalaries');
  const net = Math.max(0, Math.round(item.baseSalary + item.commission - item.deductions));
  const payload: FinanceSalary = { ...item, netAmount: net };
  const db = await openDatabase();
  try {
    await putOne(db, STORES.salaries, payload);
  } finally {
    db.close();
  }
  await recordAudit(
    actor,
    isNew ? 'création' : 'modification',
    'salary',
    payload.id,
    `${isNew ? 'Ajout' : 'Mise à jour'} fiche de paie ${payload.employeeName} (${payload.periodMonth}) : ${payload.netAmount} FBu (${payload.status === 'paid' ? 'Payé' : 'En attente'}).`,
  );
}

export async function deleteSalary(id: string, actor: FinanceActor): Promise<void> {
  assertPermission(actor.role, 'canDelete');
  const db = await openDatabase();
  try {
    await deleteOne(db, STORES.salaries, id);
  } finally {
    db.close();
  }
  await recordAudit(actor, 'suppression', 'salary', id, `Suppression de la fiche de paie ${id}.`);
}

export async function saveBudget(
  item: FinanceBudget,
  actor: FinanceActor,
  isNew: boolean,
): Promise<void> {
  assertPermission(actor.role, 'canManageBudgets');
  if (!Number.isFinite(item.plannedAmount) || item.plannedAmount < 0) {
    throw new Error('Le montant budgété doit être positif ou nul.');
  }
  const db = await openDatabase();
  try {
    await putOne(db, STORES.budgets, item);
  } finally {
    db.close();
  }
  await recordAudit(
    actor,
    isNew ? 'création' : 'modification',
    'budget',
    item.id,
    `${isNew ? 'Définition' : 'Modification'} budget ${item.periodKey} — ${item.category} : ${item.plannedAmount} FBu.`,
  );
}

export async function deleteBudget(id: string, actor: FinanceActor): Promise<void> {
  assertPermission(actor.role, 'canDelete');
  const db = await openDatabase();
  try {
    await deleteOne(db, STORES.budgets, id);
  } finally {
    db.close();
  }
  await recordAudit(actor, 'suppression', 'budget', id, `Suppression du budget ${id}.`);
}

const backupSnapshotSchema = z.object({
  app: z.literal('PEKDEV FINANCE'),
  schemaVersion: z.literal(1),
  exportedAt: z.string(),
  data: z.object({
    settings: z.object({
      id: z.literal('default'),
      companyName: z.string().max(120),
      currency: z.literal('FBu'),
      initialCapital: z.number().finite().min(0),
      initialCapitalDate: z.string(),
      initialCapitalNote: z.string().max(500).default(''),
      lowBalanceThreshold: z.number().finite().min(0),
      excessiveExpenseThreshold: z.number().finite().min(0),
      monthlyExpenseLimit: z.number().finite().min(0),
      profitAllocation: z.object({
        reinvestment: z.number().finite().min(0).max(100),
        reserve: z.number().finite().min(0).max(100),
        partners: z.number().finite().min(0).max(100),
        innovation: z.number().finite().min(0).max(100),
        marketing: z.number().finite().min(0).max(100),
      }),
      updatedAt: z.string(),
    }),
    users: z.array(z.any()),
    incomes: z.array(z.any()),
    expenses: z.array(z.any()),
    clients: z.array(z.any()),
    invoices: z.array(z.any()),
    invoicePayments: z.array(z.any()),
    salaries: z.array(z.any()),
    budgets: z.array(z.any()),
    auditLogs: z.array(z.any()),
  }),
});

export async function createBackupSnapshot(
  actor: FinanceActor,
): Promise<FinanceBackupSnapshot> {
  assertPermission(actor.role, 'canBackupRestore');
  const data = await loadAllFinanceData();
  await recordAudit(
    actor,
    'sauvegarde',
    'backup',
    'snapshot',
    'Export complet de sauvegarde JSON de la base PEKDEV FINANCE.',
  );
  return {
    app: 'PEKDEV FINANCE',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    data,
  };
}

export async function restoreBackupSnapshot(
  rawJson: unknown,
  actor: FinanceActor,
): Promise<void> {
  assertPermission(actor.role, 'canBackupRestore');
  const parsed = backupSnapshotSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new Error('Fichier de sauvegarde invalide ou incompatible avec PEKDEV FINANCE.');
  }
  const { data } = parsed.data;
  const db = await openDatabase();
  try {
    const storeEntries: Array<[string, unknown[]]> = [
      [STORES.settings, [data.settings]],
      [STORES.users, data.users],
      [STORES.incomes, data.incomes],
      [STORES.expenses, data.expenses],
      [STORES.clients, data.clients],
      [STORES.invoices, data.invoices],
      [STORES.invoicePayments, data.invoicePayments],
      [STORES.salaries, data.salaries],
      [STORES.budgets, data.budgets],
      [STORES.auditLogs, data.auditLogs],
    ];
    for (const [storeName, rows] of storeEntries) {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        store.clear();
        for (const row of rows) {
          if (
            row &&
            typeof row === 'object' &&
            !Array.isArray(row) &&
            'id' in row &&
            typeof (row as Record<string, unknown>).id === 'string'
          ) {
            const clean = Object.fromEntries(
              Object.entries(row as Record<string, unknown>).filter(
                ([k]) => k !== '__proto__' && k !== 'constructor' && k !== 'prototype',
              ),
            );
            store.put(clean);
          }
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }
  } finally {
    db.close();
  }
  await recordAudit(
    actor,
    'restauration',
    'backup',
    'restore',
    `Restauration complète effectuée depuis une sauvegarde datée du ${parsed.data.exportedAt}.`,
  );
}
