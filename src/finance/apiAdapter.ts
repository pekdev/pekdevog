import type { FinanceDataset } from './types.ts';

/**
 * Architecture prête pour migration vers PHP / MySQL.
 * Actuellement le pilote actif est 'indexeddb' (fonctionnement 100 % hors connexion).
 * Lors de la migration vers un serveur PHP/MySQL, basculez `ACTIVE_DRIVER` sur 'php_mysql'
 * et implémentez les endpoints REST sécurisés (PDO requêtes préparées + password_hash/verify + sessions).
 */
export type StorageDriver = 'indexeddb' | 'php_mysql';

export const ACTIVE_STORAGE_DRIVER: StorageDriver = 'indexeddb';

export interface PhpMysqlConfig {
  baseUrl: string;
  endpoints: {
    authLogin: string;
    authLogout: string;
    syncPull: string;
    syncPush: string;
    settings: string;
    incomes: string;
    expenses: string;
    clients: string;
    invoices: string;
    invoicePayments: string;
    salaries: string;
    budgets: string;
    users: string;
    auditLogs: string;
  };
}

export const PHP_MYSQL_API_CONTRACT: PhpMysqlConfig = {
  baseUrl: '/api/finance',
  endpoints: {
    authLogin: '/auth/login.php',
    authLogout: '/auth/logout.php',
    syncPull: '/sync/pull.php',
    syncPush: '/sync/push.php',
    settings: '/settings.php',
    incomes: '/incomes.php',
    expenses: '/expenses.php',
    clients: '/clients.php',
    invoices: '/invoices.php',
    invoicePayments: '/invoice_payments.php',
    salaries: '/salaries.php',
    budgets: '/budgets.php',
    users: '/users.php',
    auditLogs: '/audit_logs.php',
  },
};

export function generateMysqlSchemaSql(): string {
  return `-- PEKDEV FINANCE — Schéma MySQL prêt pour migration PHP/PDO
-- Encodage : utf8mb4 / Moteur : InnoDB
-- IMPORTANT : Toujours utiliser des requêtes préparées PDO et password_hash() / password_verify().

CREATE DATABASE IF NOT EXISTS pekdev_finance
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE pekdev_finance;

CREATE TABLE IF NOT EXISTS finance_settings (
  id VARCHAR(24) PRIMARY KEY,
  company_name VARCHAR(120) NOT NULL DEFAULT 'PEKDEV',
  currency CHAR(3) NOT NULL DEFAULT 'FBu',
  initial_capital BIGINT NOT NULL DEFAULT 0,
  initial_capital_date DATE NOT NULL,
  initial_capital_note VARCHAR(500) NOT NULL DEFAULT '',
  low_balance_threshold BIGINT NOT NULL DEFAULT 0,
  excessive_expense_threshold BIGINT NOT NULL DEFAULT 0,
  monthly_expense_limit BIGINT NOT NULL DEFAULT 0,
  alloc_reinvestment TINYINT UNSIGNED NOT NULL DEFAULT 40,
  alloc_reserve TINYINT UNSIGNED NOT NULL DEFAULT 20,
  alloc_partners TINYINT UNSIGNED NOT NULL DEFAULT 20,
  alloc_innovation TINYINT UNSIGNED NOT NULL DEFAULT 10,
  alloc_marketing TINYINT UNSIGNED NOT NULL DEFAULT 10,
  updated_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS finance_users (
  id VARCHAR(64) PRIMARY KEY,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  role ENUM('dg','treasurer','cashier','auditor') NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  password_hash VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL,
  last_login_at DATETIME NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS finance_clients (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  company VARCHAR(160) NOT NULL DEFAULT '',
  phone VARCHAR(60) NOT NULL DEFAULT '',
  email VARCHAR(190) NOT NULL DEFAULT '',
  address VARCHAR(255) NOT NULL DEFAULT '',
  notes TEXT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS finance_incomes (
  id VARCHAR(64) PRIMARY KEY,
  reference VARCHAR(40) NOT NULL UNIQUE,
  tx_date DATE NOT NULL,
  amount BIGINT NOT NULL,
  income_type ENUM('commercial','capital_contribution','loan','repayment') NOT NULL,
  source VARCHAR(120) NOT NULL,
  client_id VARCHAR(64) NULL,
  client_name VARCHAR(160) NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  payment_method ENUM('cash','bank_transfer','mobile_money','cheque','card') NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  INDEX idx_incomes_date (tx_date),
  INDEX idx_incomes_type (income_type),
  CONSTRAINT fk_incomes_client FOREIGN KEY (client_id) REFERENCES finance_clients(id) ON DELETE SET NULL,
  CONSTRAINT fk_incomes_user FOREIGN KEY (created_by) REFERENCES finance_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS finance_expenses (
  id VARCHAR(64) PRIMARY KEY,
  reference VARCHAR(40) NOT NULL UNIQUE,
  tx_date DATE NOT NULL,
  amount BIGINT NOT NULL,
  kind ENUM('operating','other','loan_repayment') NOT NULL,
  category VARCHAR(120) NOT NULL,
  beneficiary VARCHAR(160) NOT NULL,
  description TEXT NOT NULL,
  payment_method ENUM('cash','bank_transfer','mobile_money','cheque','card') NOT NULL,
  receipt_ref VARCHAR(120) NOT NULL DEFAULT '',
  receipt_path VARCHAR(255) NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  INDEX idx_expenses_date (tx_date),
  INDEX idx_expenses_category (category),
  CONSTRAINT fk_expenses_user FOREIGN KEY (created_by) REFERENCES finance_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS finance_invoices (
  id VARCHAR(64) PRIMARY KEY,
  invoice_number VARCHAR(40) NOT NULL UNIQUE,
  client_id VARCHAR(64) NOT NULL,
  client_name VARCHAR(160) NOT NULL,
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  description TEXT NOT NULL,
  total_amount BIGINT NOT NULL,
  advance_amount BIGINT NOT NULL DEFAULT 0,
  status ENUM('unpaid','partial','paid','cancelled') NOT NULL DEFAULT 'unpaid',
  notes TEXT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  INDEX idx_invoices_client (client_id),
  INDEX idx_invoices_status (status),
  CONSTRAINT fk_invoices_client FOREIGN KEY (client_id) REFERENCES finance_clients(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS finance_invoice_payments (
  id VARCHAR(64) PRIMARY KEY,
  invoice_id VARCHAR(64) NOT NULL,
  invoice_number VARCHAR(40) NOT NULL,
  client_id VARCHAR(64) NOT NULL,
  client_name VARCHAR(160) NOT NULL,
  pay_date DATE NOT NULL,
  amount BIGINT NOT NULL,
  payment_method ENUM('cash','bank_transfer','mobile_money','cheque','card') NOT NULL,
  note VARCHAR(255) NOT NULL DEFAULT '',
  is_advance TINYINT(1) NOT NULL DEFAULT 0,
  created_by VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL,
  INDEX idx_payments_invoice (invoice_id),
  CONSTRAINT fk_payments_invoice FOREIGN KEY (invoice_id) REFERENCES finance_invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS finance_salaries (
  id VARCHAR(64) PRIMARY KEY,
  reference VARCHAR(40) NOT NULL UNIQUE,
  employee_name VARCHAR(160) NOT NULL,
  role_title VARCHAR(120) NOT NULL,
  period_month CHAR(7) NOT NULL,
  base_salary BIGINT NOT NULL DEFAULT 0,
  commission BIGINT NOT NULL DEFAULT 0,
  deductions BIGINT NOT NULL DEFAULT 0,
  net_amount BIGINT NOT NULL DEFAULT 0,
  payment_date DATE NOT NULL,
  payment_method ENUM('cash','bank_transfer','mobile_money','cheque','card') NOT NULL,
  status ENUM('pending','paid') NOT NULL DEFAULT 'pending',
  notes TEXT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  INDEX idx_salaries_month (period_month)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS finance_budgets (
  id VARCHAR(64) PRIMARY KEY,
  period ENUM('monthly','annual') NOT NULL,
  period_key VARCHAR(10) NOT NULL,
  category VARCHAR(120) NOT NULL,
  planned_amount BIGINT NOT NULL,
  notes TEXT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  UNIQUE KEY uq_budget_period_cat (period, period_key, category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS finance_audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  timestamp DATETIME NOT NULL,
  actor_id VARCHAR(64) NOT NULL,
  actor_name VARCHAR(150) NOT NULL,
  actor_role VARCHAR(24) NOT NULL,
  action VARCHAR(40) NOT NULL,
  entity VARCHAR(40) NOT NULL,
  entity_id VARCHAR(64) NOT NULL,
  details TEXT NOT NULL,
  INDEX idx_audit_time (timestamp)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;
}

export function buildSyncPayloadPreview(data: FinanceDataset) {
  return {
    driver: ACTIVE_STORAGE_DRIVER,
    targetDriver: 'php_mysql',
    endpoints: PHP_MYSQL_API_CONTRACT,
    counts: {
      users: data.users.length,
      incomes: data.incomes.length,
      expenses: data.expenses.length,
      clients: data.clients.length,
      invoices: data.invoices.length,
      invoicePayments: data.invoicePayments.length,
      salaries: data.salaries.length,
      budgets: data.budgets.length,
      auditLogs: data.auditLogs.length,
    },
  };
}
