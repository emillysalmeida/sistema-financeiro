export type Cents = number; // Valores monetários sempre em centavos inteiros

export type TransactionType =
  | 'income'
  | 'expense'
  | 'transfer'
  | 'card_purchase'
  | 'invoice_payment'
  | 'refund'
  | 'reimbursement'
  | 'yield'
  | 'fee'
  | 'debt_payment'
  | 'balance_adjustment';

export type TransactionStatus = 'confirmed' | 'pending_review' | 'scheduled';
export type TransactionOrigin = 'manual' | 'imported';
export type ExpenseEssentiality = 'essential' | 'non_essential';
export type ExpenseFrequency = 'fixed' | 'variable';
export type ExpenseRecurrenceClass = 'recurring' | 'occasional';
export type RecurrenceType = 'none' | 'monthly' | 'weekly' | 'yearly';

export type AccountType =
  | 'checking'
  | 'savings'
  | 'digital'
  | 'payment'
  | 'wallet'
  | 'cash'
  | 'investment'
  | 'benefit'
  | 'other';

export type DashboardWidgetId =
  | 'consolidated_balance'
  | 'safe_to_spend'
  | 'income_expense'
  | 'account_balances'
  | 'upcoming_dues'
  | 'invoices'
  | 'debts'
  | 'goals'
  | 'budgets'
  | 'category_chart'
  | 'evolution_chart'
  | 'insights';

export interface DashboardWidgetConfig {
  id: DashboardWidgetId;
  visible: boolean;
}

export interface NotificationPreferences {
  bills: boolean;
  invoices: boolean;
  installments: boolean;
  debts: boolean;
  incomes: boolean;
  goals: boolean;
  budgets: boolean;
  backups: boolean;
  monthlyClosing: boolean;
  localAndroidEnabled: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  monthlyNetIncomeCents: Cents;
  salaryDay: number;
  monthlySavingsGoalCents: Cents;
  onboardingCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  id: string;
  theme: 'light' | 'dark' | 'system';
  hideValues: boolean;
  budgetAlertThresholds: number[]; // e.g. [50, 75, 90, 100]
  inactivityLockMinutes: number; // 0 = desativado
  backupReminderDays: number;
  lastBackupAt?: string;
  passwordSalt?: string;
  passwordVerifier?: string; // Hash/token cifrado para validação sem guardar senha em texto puro
  encryptionEnabled: boolean;
  dashboardWidgets?: DashboardWidgetConfig[];
  notificationPrefs?: NotificationPreferences;
  updatedAt: string;
}

export interface Institution {
  id: string;
  name: string;
  customName?: string;
  color: string;
  shortName: string;
  icon?: string;
  supportsAccount: boolean;
  supportsCard: boolean;
  isDefault: boolean;
  isCustom?: boolean;
  createdAt: string;
}

export interface BankAccount {
  id: string;
  institutionId: string;
  name: string;
  type: AccountType;
  initialBalanceCents: Cents;
  balanceDate?: string;
  reportedBalanceCents?: Cents;
  lastUpdatedAt: string;
  isRestrictedBenefit: boolean;
  includeInConsolidatedBalance?: boolean;
  notes?: string;
  isArchived: boolean;
  createdAt: string;
}

export interface CreditCard {
  id: string;
  institutionId: string;
  name: string;
  linkedAccountId?: string;
  brand?: string;
  limitCents: Cents;
  closingDay: number;
  dueDay: number;
  color: string;
  notes?: string;
  isArchived: boolean;
  createdAt: string;
}

export interface CardInvoice {
  id: string;
  cardId: string;
  referenceMonth: string; // YYYY-MM
  closingDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  paidAmountCents: Cents;
  importedTotalCents?: Cents;
  status: 'open' | 'closed' | 'paid' | 'partial' | 'overdue';
  updatedAt: string;
}

export interface InstallmentPlan {
  id: string;
  cardId: string;
  description: string;
  totalAmountCents: Cents;
  totalInstallments: number;
  installmentAmountCents: Cents;
  purchaseDate: string; // YYYY-MM-DD
  categoryId: string;
  firstReferenceMonth: string; // YYYY-MM
  createdAt: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amountCents: Cents; // Sempre positivo; semântica pelo `type`
  date: string; // YYYY-MM-DD
  description: string;
  originalDescription?: string;
  merchant?: string;
  categoryId: string;
  subcategory?: string;
  accountId?: string;
  cardId?: string;
  invoiceMonth?: string; // YYYY-MM
  transferGroupId?: string;
  installmentPlanId?: string;
  installmentNumber?: number;
  totalInstallments?: number;
  debtId?: string;
  goalId?: string;
  recurringSourceId?: string;
  status: TransactionStatus;
  recurrence: RecurrenceType;
  essentiality?: ExpenseEssentiality;
  frequency?: ExpenseFrequency;
  recurrenceClass?: ExpenseRecurrenceClass;
  origin: TransactionOrigin;
  importBatchId?: string;
  externalId?: string;
  fingerprint?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InternalTransfer {
  id: string;
  fromAccountId: string;
  toAccountId: string;
  amountCents: Cents;
  feeCents: Cents;
  date: string;
  status: 'confirmed' | 'pending';
  debitTransactionId?: string;
  creditTransactionId?: string;
  notes?: string;
  createdAt: string;
}

export interface RecurringIncome {
  id: string;
  name: string;
  incomeType:
    | 'salary'
    | 'benefit'
    | 'thirteenth'
    | 'vacation'
    | 'bonus'
    | 'yield'
    | 'reimbursement'
    | 'extra';
  amountCents: Cents;
  categoryId?: string;
  frequency?: 'monthly' | 'weekly' | 'yearly';
  startDate?: string;
  expectedDay: number;
  endDate?: string;
  accountId?: string;
  adjustmentNotes?: string;
  isRestricted: boolean;
  isActive: boolean;
  skippedMonths?: string[];
  createdAt: string;
}

export interface RecurringExpense {
  id: string;
  name: string;
  amountCents: Cents;
  categoryId: string;
  frequency?: 'monthly' | 'weekly' | 'yearly';
  startDate?: string;
  dueDay: number;
  endDate?: string;
  accountId?: string;
  cardId?: string;
  adjustmentNotes?: string;
  isEssential: boolean;
  isActive: boolean;
  skippedMonths?: string[];
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  kind: 'expense' | 'income';
  icon: string;
  color: string;
  isEssential: boolean;
  isFixed: boolean;
  isRecurringDefault?: boolean;
  sortOrder?: number;
  isArchived: boolean;
  excludeFromCutSuggestions: boolean;
  subcategories: string[];
}

export interface CategorizationRule {
  id: string;
  pattern: string;
  matchType: 'contains' | 'exact';
  categoryId: string;
  subcategory?: string;
  priority: number;
  learnedFromCorrection: boolean;
  isActive?: boolean;
  hits: number;
  createdAt: string;
}

export interface ImportTemplate {
  id: string;
  name: string;
  institutionId?: string;
  docType: 'statement' | 'invoice';
  dateColumn: string;
  descriptionColumn: string;
  amountColumn?: string;
  creditColumn?: string;
  debitColumn?: string;
  typeColumn?: string;
  createdAt: string;
}

export type DebtStatus = 'pending' | 'in_progress' | 'negotiated' | 'overdue' | 'paid';

export interface Debt {
  id: string;
  name: string;
  creditor: string;
  institutionId?: string;
  originalAmountCents: Cents;
  updatedAmountCents: Cents;
  paidAmountCents: Cents;
  monthlyInterestRate?: number; // % ao mês, opcional, nunca inventado
  totalInstallments?: number;
  installmentAmountCents?: Cents;
  dueDay?: number;
  expectedPayoffDate?: string;
  priority: 'high' | 'medium' | 'low';
  status: DebtStatus;
  isPreExistingPaid: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DebtPayment {
  id: string;
  debtId: string;
  amountCents: Cents;
  principalCents?: Cents;
  interestCents?: Cents;
  date: string;
  transactionId?: string;
  notes?: string;
  createdAt: string;
}

export interface FinancialGoal {
  id: string;
  name: string;
  targetAmountCents: Cents;
  currentAmountCents: Cents;
  startDate: string;
  deadline?: string;
  monthlyContributionCents: Cents;
  priority: 'high' | 'medium' | 'low';
  notes?: string;
  isCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GoalContribution {
  id: string;
  goalId: string;
  type: 'deposit' | 'withdraw';
  amountCents: Cents;
  date: string;
  accountId?: string;
  notes?: string;
  createdAt: string;
}

export interface Budget {
  id: string;
  month: string; // YYYY-MM
  categoryId: string;
  limitCents: Cents;
  alertAt50: boolean;
  alertAt75: boolean;
  alertAt90: boolean;
  alertAt100: boolean;
  updatedAt: string;
}

export interface ImportBatch {
  id: string;
  fileName: string;
  format: 'csv' | 'ofx' | 'xls' | 'xlsx' | 'pdf';
  docType?: 'statement' | 'invoice';
  institutionId?: string;
  targetAccountId?: string;
  targetCardId?: string;
  importedAt: string;
  periodStart?: string;
  periodEnd?: string;
  recordCount: number;
  status: 'completed' | 'reverted' | 'partial_error';
  errors: string[];
  transactionIds: string[];
}

export interface InsightFeedback {
  id: string;
  insightKey: string;
  status: 'active' | 'ignored' | 'adopted' | 'not_applicable';
  customReductionPct?: number;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  type: 'bill' | 'invoice' | 'installment' | 'budget' | 'goal' | 'income' | 'import' | 'backup' | 'closing';
  title: string;
  message: string;
  dueDate?: string;
  isRead: boolean;
  actionTab?: string;
  createdAt: string;
}
