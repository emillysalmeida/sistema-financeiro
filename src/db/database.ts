import Dexie, { type EntityTable } from 'dexie';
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
  InsightFeedback,
  InstallmentPlan,
  Institution,
  InternalTransfer,
  RecurringExpense,
  RecurringIncome,
  Transaction,
  UserProfile,
} from '../types/finance';

export class FalineDatabase extends Dexie {
  profile!: EntityTable<UserProfile, 'id'>;
  settings!: EntityTable<AppSettings, 'id'>;
  institutions!: EntityTable<Institution, 'id'>;
  accounts!: EntityTable<BankAccount, 'id'>;
  creditCards!: EntityTable<CreditCard, 'id'>;
  cardInvoices!: EntityTable<CardInvoice, 'id'>;
  installmentPlans!: EntityTable<InstallmentPlan, 'id'>;
  transactions!: EntityTable<Transaction, 'id'>;
  transfers!: EntityTable<InternalTransfer, 'id'>;
  recurringIncomes!: EntityTable<RecurringIncome, 'id'>;
  recurringExpenses!: EntityTable<RecurringExpense, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  categorizationRules!: EntityTable<CategorizationRule, 'id'>;
  debts!: EntityTable<Debt, 'id'>;
  debtPayments!: EntityTable<DebtPayment, 'id'>;
  goals!: EntityTable<FinancialGoal, 'id'>;
  goalContributions!: EntityTable<GoalContribution, 'id'>;
  budgets!: EntityTable<Budget, 'id'>;
  importBatches!: EntityTable<ImportBatch, 'id'>;
  insightsFeedback!: EntityTable<InsightFeedback, 'id'>;
  notifications!: EntityTable<AppNotification, 'id'>;

  constructor(name = 'faline_finance_db') {
    super(name);
    this.version(1).stores({
      profile: 'id',
      settings: 'id',
      institutions: 'id, name',
      accounts: 'id, institutionId, isArchived',
      creditCards: 'id, institutionId, isArchived',
      cardInvoices: 'id, cardId, referenceMonth, [cardId+referenceMonth]',
      installmentPlans: 'id, cardId, firstReferenceMonth',
      transactions:
        'id, type, date, categoryId, accountId, cardId, invoiceMonth, status, transferGroupId, installmentPlanId, debtId, importBatchId, externalId, fingerprint',
      transfers: 'id, fromAccountId, toAccountId, date, status',
      recurringIncomes: 'id, isActive',
      recurringExpenses: 'id, isActive, categoryId',
      categories: 'id, kind, name, isArchived',
      categorizationRules: 'id, categoryId, priority',
      debts: 'id, status, priority',
      debtPayments: 'id, debtId, date, transactionId',
      goals: 'id, isCompleted, priority',
      goalContributions: 'id, goalId, date',
      budgets: 'id, month, categoryId, [month+categoryId]',
      importBatches: 'id, importedAt, status',
      insightsFeedback: 'id, insightKey',
      notifications: 'id, isRead, createdAt',
    });
  }
}

export const db = new FalineDatabase();
