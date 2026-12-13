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
  importTemplates!: EntityTable<ImportTemplate, 'id'>;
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

    // Migração segura v1 -> v2 preservando 100% dos dados existentes
    this.version(2)
      .stores({
        profile: 'id',
        settings: 'id',
        institutions: 'id, name',
        accounts: 'id, institutionId, isArchived',
        creditCards: 'id, institutionId, isArchived',
        cardInvoices: 'id, cardId, referenceMonth, [cardId+referenceMonth]',
        installmentPlans: 'id, cardId, firstReferenceMonth',
        transactions:
          'id, type, date, categoryId, accountId, cardId, invoiceMonth, status, transferGroupId, installmentPlanId, debtId, recurringSourceId, importBatchId, externalId, fingerprint',
        transfers: 'id, fromAccountId, toAccountId, date, status',
        recurringIncomes: 'id, isActive',
        recurringExpenses: 'id, isActive, categoryId',
        categories: 'id, kind, name, isArchived, sortOrder',
        categorizationRules: 'id, categoryId, priority, isActive',
        importTemplates: 'id, name, institutionId, docType',
        debts: 'id, status, priority',
        debtPayments: 'id, debtId, date, transactionId',
        goals: 'id, isCompleted, priority',
        goalContributions: 'id, goalId, date',
        budgets: 'id, month, categoryId, [month+categoryId]',
        importBatches: 'id, importedAt, status',
        insightsFeedback: 'id, insightKey',
        notifications: 'id, isRead, createdAt',
      })
      .upgrade(async (tx) => {
        await tx
          .table('accounts')
          .toCollection()
          .modify((acc: BankAccount) => {
            if (acc.includeInConsolidatedBalance === undefined) {
              acc.includeInConsolidatedBalance = !acc.isRestrictedBenefit;
            }
          });

        await tx
          .table('categorizationRules')
          .toCollection()
          .modify((rule: CategorizationRule) => {
            if (rule.isActive === undefined) {
              rule.isActive = true;
            }
          });

        let idx = 0;
        await tx
          .table('categories')
          .toCollection()
          .modify((cat: Category) => {
            if (cat.sortOrder === undefined) {
              cat.sortOrder = idx;
              idx += 1;
            }
          });
      });
  }
}

export const db = new FalineDatabase();
