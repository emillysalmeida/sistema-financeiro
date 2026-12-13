import { db } from '../db/database';
import { ensureDatabaseSeeded } from '../db/seed';
import {
  decryptBackupWithPassword,
  encryptBackupWithPassword,
  type EncryptedBackupEnvelope,
} from './cryptoService';
import type {
  AppNotification,
  AppSettings,
  BankAccount,
  Budget,
  CardInvoice,
  CategorizationRule,
  Category,
  CreditCard,
  Debt,
  DebtPayment,
  FinancialGoal,
  GoalContribution,
  ImportBatch,
  ImportTemplate,
  InsightFeedback,
  InstallmentPlan,
  Institution,
  InternalTransfer,
  RecurringExpense,
  RecurringIncome,
  Transaction,
  UserProfile,
} from '../types/finance';

export interface FalineBackupPayload {
  schemaVersion: 1 | 2;
  exportedAt: string;
  data: {
    profile: UserProfile[];
    settings: AppSettings[];
    institutions: Institution[];
    accounts: BankAccount[];
    creditCards: CreditCard[];
    cardInvoices: CardInvoice[];
    installmentPlans: InstallmentPlan[];
    transactions: Transaction[];
    transfers: InternalTransfer[];
    recurringIncomes: RecurringIncome[];
    recurringExpenses: RecurringExpense[];
    categories: Category[];
    categorizationRules: CategorizationRule[];
    importTemplates?: ImportTemplate[];
    debts: Debt[];
    debtPayments: DebtPayment[];
    goals: FinancialGoal[];
    goalContributions: GoalContribution[];
    budgets: Budget[];
    importBatches: ImportBatch[];
    insightsFeedback: InsightFeedback[];
    notifications: AppNotification[];
  };
}

export async function exportAllDataSnapshot(): Promise<FalineBackupPayload> {
  const [
    profile,
    settings,
    institutions,
    accounts,
    creditCards,
    cardInvoices,
    installmentPlans,
    transactions,
    transfers,
    recurringIncomes,
    recurringExpenses,
    categories,
    categorizationRules,
    importTemplates,
    debts,
    debtPayments,
    goals,
    goalContributions,
    budgets,
    importBatches,
    insightsFeedback,
    notifications,
  ] = await Promise.all([
    db.profile.toArray(),
    db.settings.toArray(),
    db.institutions.toArray(),
    db.accounts.toArray(),
    db.creditCards.toArray(),
    db.cardInvoices.toArray(),
    db.installmentPlans.toArray(),
    db.transactions.toArray(),
    db.transfers.toArray(),
    db.recurringIncomes.toArray(),
    db.recurringExpenses.toArray(),
    db.categories.toArray(),
    db.categorizationRules.toArray(),
    db.importTemplates.toArray(),
    db.debts.toArray(),
    db.debtPayments.toArray(),
    db.goals.toArray(),
    db.goalContributions.toArray(),
    db.budgets.toArray(),
    db.importBatches.toArray(),
    db.insightsFeedback.toArray(),
    db.notifications.toArray(),
  ]);

  return {
    schemaVersion: 2,
    exportedAt: new Date().toISOString(),
    data: {
      profile,
      settings,
      institutions,
      accounts,
      creditCards,
      cardInvoices,
      installmentPlans,
      transactions,
      transfers,
      recurringIncomes,
      recurringExpenses,
      categories,
      categorizationRules,
      importTemplates,
      debts,
      debtPayments,
      goals,
      goalContributions,
      budgets,
      importBatches,
      insightsFeedback,
      notifications,
    },
  };
}

export async function createEncryptedBackupFile(password: string): Promise<string> {
  if (!password || password.length < 4) {
    throw new Error('Informe uma senha com pelo menos 4 caracteres para proteger o backup.');
  }
  const snapshot = await exportAllDataSnapshot();
  const envelope = await encryptBackupWithPassword(JSON.stringify(snapshot), password);
  await db.settings.update('default', {
    lastBackupAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  return JSON.stringify(envelope, null, 2);
}

export function validateBackupSnapshot(parsed: unknown): FalineBackupPayload {
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Estrutura de backup inválida.');
  }
  const candidate = parsed as Partial<FalineBackupPayload>;
  if (
    (candidate.schemaVersion !== 1 && candidate.schemaVersion !== 2) ||
    !candidate.data ||
    typeof candidate.data !== 'object'
  ) {
    throw new Error('Versão ou conteúdo do backup incompatível.');
  }
  const requiredArrays = ['accounts', 'transactions', 'categories'] as const;
  for (const key of requiredArrays) {
    if (!Array.isArray(candidate.data[key])) {
      throw new Error(`Backup incompleto: campo "${key}" ausente.`);
    }
  }
  return candidate as FalineBackupPayload;
}

export async function restoreEncryptedBackup(
  rawFileText: string,
  password: string,
  mode: 'replace' | 'merge' = 'replace',
): Promise<{ importedTransactions: number }> {
  let envelope: EncryptedBackupEnvelope;
  try {
    envelope = JSON.parse(rawFileText) as EncryptedBackupEnvelope;
  } catch {
    throw new Error('O arquivo selecionado não é um backup Faline válido.');
  }

  const decryptedJson = await decryptBackupWithPassword(envelope, password);
  let parsedSnapshot: unknown;
  try {
    parsedSnapshot = JSON.parse(decryptedJson);
  } catch {
    throw new Error('Conteúdo do backup corrompido.');
  }

  const snapshot = validateBackupSnapshot(parsedSnapshot);
  const d = snapshot.data;

  await db.transaction(
    'rw',
    [
      db.profile,
      db.settings,
      db.institutions,
      db.accounts,
      db.creditCards,
      db.cardInvoices,
      db.installmentPlans,
      db.transactions,
      db.transfers,
      db.recurringIncomes,
      db.recurringExpenses,
      db.categories,
      db.categorizationRules,
      db.importTemplates,
      db.debts,
      db.debtPayments,
      db.goals,
      db.goalContributions,
      db.budgets,
      db.importBatches,
      db.insightsFeedback,
      db.notifications,
    ],
    async () => {
      if (mode === 'replace') {
        await Promise.all([
          db.profile.clear(),
          db.settings.clear(),
          db.institutions.clear(),
          db.accounts.clear(),
          db.creditCards.clear(),
          db.cardInvoices.clear(),
          db.installmentPlans.clear(),
          db.transactions.clear(),
          db.transfers.clear(),
          db.recurringIncomes.clear(),
          db.recurringExpenses.clear(),
          db.categories.clear(),
          db.categorizationRules.clear(),
          db.importTemplates.clear(),
          db.debts.clear(),
          db.debtPayments.clear(),
          db.goals.clear(),
          db.goalContributions.clear(),
          db.budgets.clear(),
          db.importBatches.clear(),
          db.insightsFeedback.clear(),
          db.notifications.clear(),
        ]);
      }

      if (d.profile?.length) await db.profile.bulkPut(d.profile);
      if (d.settings?.length) await db.settings.bulkPut(d.settings);
      if (d.institutions?.length) await db.institutions.bulkPut(d.institutions);
      if (d.accounts?.length) {
        const migratedAccounts = d.accounts.map((acc) => ({
          ...acc,
          includeInConsolidatedBalance:
            acc.includeInConsolidatedBalance ?? !acc.isRestrictedBenefit,
        }));
        await db.accounts.bulkPut(migratedAccounts);
      }
      if (d.creditCards?.length) await db.creditCards.bulkPut(d.creditCards);
      if (d.cardInvoices?.length) await db.cardInvoices.bulkPut(d.cardInvoices);
      if (d.installmentPlans?.length) await db.installmentPlans.bulkPut(d.installmentPlans);
      if (d.transactions?.length) await db.transactions.bulkPut(d.transactions);
      if (d.transfers?.length) await db.transfers.bulkPut(d.transfers);
      if (d.recurringIncomes?.length) await db.recurringIncomes.bulkPut(d.recurringIncomes);
      if (d.recurringExpenses?.length) await db.recurringExpenses.bulkPut(d.recurringExpenses);
      if (d.categories?.length) await db.categories.bulkPut(d.categories);
      if (d.categorizationRules?.length) {
        const migratedRules = d.categorizationRules.map((r) => ({
          ...r,
          isActive: r.isActive ?? true,
        }));
        await db.categorizationRules.bulkPut(migratedRules);
      }
      if (d.importTemplates?.length) await db.importTemplates.bulkPut(d.importTemplates);
      if (d.debts?.length) await db.debts.bulkPut(d.debts);
      if (d.debtPayments?.length) await db.debtPayments.bulkPut(d.debtPayments);
      if (d.goals?.length) await db.goals.bulkPut(d.goals);
      if (d.goalContributions?.length) await db.goalContributions.bulkPut(d.goalContributions);
      if (d.budgets?.length) await db.budgets.bulkPut(d.budgets);
      if (d.importBatches?.length) await db.importBatches.bulkPut(d.importBatches);
      if (d.insightsFeedback?.length) await db.insightsFeedback.bulkPut(d.insightsFeedback);
      if (d.notifications?.length) await db.notifications.bulkPut(d.notifications);
    },
  );

  // Garante o catálogo completo de instituições após restaurar um backup v1
  await ensureDatabaseSeeded(db);

  return { importedTransactions: d.transactions.length };
}

export async function wipeAllLocalData(): Promise<void> {
  await db.delete();
  await db.open();
  await ensureDatabaseSeeded(db);
}
