import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/database';
import { DEFAULT_DASHBOARD_WIDGETS, ensureDatabaseSeeded } from '../db/seed';
import type {
  AppNotification,
  AppSettings,
  BankAccount,
  Budget,
  CardInvoice,
  CategorizationRule,
  Category,
  Cents,
  CreditCard,
  DashboardWidgetConfig,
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
import { replaceAndArchiveOrMergeCategory } from '../services/categorizationService';
import { verifyPasswordAndDeriveKey } from '../services/cryptoService';
import { addMonthsToMonthKey, generateId, toISODate, toMonthKey } from '../utils/formatters';

export type MainTab = 'home' | 'transactions' | 'planning' | 'insights' | 'profile';

const EMPTY_LIST: never[] = [];

interface FalineContextValue {
  ready: boolean;
  isLocked: boolean;
  activeTab: MainTab;
  setActiveTab: (tab: MainTab) => void;
  profile?: UserProfile;
  settings?: AppSettings;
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
  importTemplates: ImportTemplate[];
  debts: Debt[];
  debtPayments: DebtPayment[];
  goals: FinancialGoal[];
  goalContributions: GoalContribution[];
  budgets: Budget[];
  importBatches: ImportBatch[];
  insightsFeedback: InsightFeedback[];
  notifications: AppNotification[];
  toggleHideValues: () => Promise<void>;
  setTheme: (theme: 'light' | 'dark') => Promise<void>;
  updateDashboardWidgets: (widgets: DashboardWidgetConfig[]) => Promise<void>;
  resetDashboardWidgets: () => Promise<void>;
  unlockApp: (password: string) => Promise<boolean>;
  lockApp: () => void;
  addNotification: (n: Omit<AppNotification, 'id' | 'isRead' | 'createdAt'>) => Promise<void>;
  createTransaction: (
    tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>,
  ) => Promise<string>;
  createInlineCategory: (input: {
    name: string;
    kind: 'expense' | 'income';
    color?: string;
    isEssential?: boolean;
    isFixed?: boolean;
  }) => Promise<string>;
  mergeOrArchiveCategory: (params: {
    sourceCategoryId: string;
    replacementCategoryId: string;
    deleteSourceAfterMerge: boolean;
  }) => Promise<number>;
  createInstallmentPurchase: (input: {
    cardId: string;
    description: string;
    totalAmountCents: Cents;
    totalInstallments: number;
    purchaseDate: string;
    categoryId: string;
    firstReferenceMonth?: string;
  }) => Promise<void>;
  createInternalTransfer: (input: {
    fromAccountId: string;
    toAccountId: string;
    amountCents: Cents;
    feeCents?: Cents;
    date: string;
    notes?: string;
  }) => Promise<void>;
  markRecurringExpensePaid: (expense: RecurringExpense, dateIso?: string) => Promise<void>;
  markRecurringIncomeReceived: (income: RecurringIncome, dateIso?: string) => Promise<void>;
  recordDebtPayment: (input: {
    debtId: string;
    amountCents: Cents;
    principalCents?: Cents;
    interestCents?: Cents;
    date: string;
    accountId?: string;
    notes?: string;
  }) => Promise<void>;
  recordGoalContribution: (input: {
    goalId: string;
    type: 'deposit' | 'withdraw';
    amountCents: Cents;
    date: string;
    accountId?: string;
    notes?: string;
  }) => Promise<void>;
  saveLearnedRule: (pattern: string, categoryId: string, subcategory?: string) => Promise<void>;
  revertImportBatch: (batchId: string) => Promise<void>;
}

const FalineContext = createContext<FalineContextValue | null>(null);

export function FalineProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [activeTab, setActiveTab] = useState<MainTab>('home');

  useEffect(() => {
    let mounted = true;
    ensureDatabaseSeeded(db).then(async () => {
      const s = await db.settings.get('default');
      if (mounted) {
        if (s?.encryptionEnabled && s.passwordVerifier) {
          setIsLocked(true);
        }
        setReady(true);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  const profile = useLiveQuery(() => db.profile.get('default'), []);
  const settings = useLiveQuery(() => db.settings.get('default'), []);
  const institutions = useLiveQuery(() => db.institutions.toArray(), []) ?? EMPTY_LIST;
  const accounts = useLiveQuery(() => db.accounts.toArray(), []) ?? EMPTY_LIST;
  const creditCards = useLiveQuery(() => db.creditCards.toArray(), []) ?? EMPTY_LIST;
  const cardInvoices = useLiveQuery(() => db.cardInvoices.toArray(), []) ?? EMPTY_LIST;
  const installmentPlans = useLiveQuery(() => db.installmentPlans.toArray(), []) ?? EMPTY_LIST;
  const transactions =
    useLiveQuery(() => db.transactions.orderBy('date').reverse().toArray(), []) ?? EMPTY_LIST;
  const transfers = useLiveQuery(() => db.transfers.toArray(), []) ?? EMPTY_LIST;
  const recurringIncomes = useLiveQuery(() => db.recurringIncomes.toArray(), []) ?? EMPTY_LIST;
  const recurringExpenses = useLiveQuery(() => db.recurringExpenses.toArray(), []) ?? EMPTY_LIST;
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? EMPTY_LIST;
  const categorizationRules =
    useLiveQuery(() => db.categorizationRules.toArray(), []) ?? EMPTY_LIST;
  const importTemplates = useLiveQuery(() => db.importTemplates.toArray(), []) ?? EMPTY_LIST;
  const debts = useLiveQuery(() => db.debts.toArray(), []) ?? EMPTY_LIST;
  const debtPayments = useLiveQuery(() => db.debtPayments.toArray(), []) ?? EMPTY_LIST;
  const goals = useLiveQuery(() => db.goals.toArray(), []) ?? EMPTY_LIST;
  const goalContributions = useLiveQuery(() => db.goalContributions.toArray(), []) ?? EMPTY_LIST;
  const budgets = useLiveQuery(() => db.budgets.toArray(), []) ?? EMPTY_LIST;
  const importBatches =
    useLiveQuery(() => db.importBatches.orderBy('importedAt').reverse().toArray(), []) ??
    EMPTY_LIST;
  const insightsFeedback = useLiveQuery(() => db.insightsFeedback.toArray(), []) ?? EMPTY_LIST;
  const notifications =
    useLiveQuery(() => db.notifications.orderBy('createdAt').reverse().toArray(), []) ??
    EMPTY_LIST;

  useEffect(() => {
    const theme = settings?.theme ?? 'light';
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings?.theme]);

  useEffect(() => {
    const minutes = settings?.inactivityLockMinutes ?? 0;
    if (!settings?.encryptionEnabled || !settings.passwordVerifier || minutes <= 0 || isLocked) {
      return;
    }
    let timer = window.setTimeout(() => setIsLocked(true), minutes * 60_000);
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIsLocked(true), minutes * 60_000);
    };
    const events = ['pointerdown', 'keydown', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, reset, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, reset));
    };
  }, [settings?.encryptionEnabled, settings?.passwordVerifier, settings?.inactivityLockMinutes, isLocked]);

  const toggleHideValues = useCallback(async () => {
    if (!settings) return;
    await db.settings.update('default', {
      hideValues: !settings.hideValues,
      updatedAt: new Date().toISOString(),
    });
  }, [settings]);

  const setTheme = useCallback(async (theme: 'light' | 'dark') => {
    await db.settings.update('default', {
      theme,
      updatedAt: new Date().toISOString(),
    });
  }, []);

  const updateDashboardWidgets = useCallback(async (widgets: DashboardWidgetConfig[]) => {
    await db.settings.update('default', {
      dashboardWidgets: widgets,
      updatedAt: new Date().toISOString(),
    });
  }, []);

  const resetDashboardWidgets = useCallback(async () => {
    await db.settings.update('default', {
      dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
      updatedAt: new Date().toISOString(),
    });
  }, []);

  const unlockApp = useCallback(
    async (password: string): Promise<boolean> => {
      if (!settings?.passwordSalt || !settings?.passwordVerifier) {
        setIsLocked(false);
        return true;
      }
      const key = await verifyPasswordAndDeriveKey(
        password,
        settings.passwordSalt,
        settings.passwordVerifier,
      );
      if (key) {
        setIsLocked(false);
        return true;
      }
      return false;
    },
    [settings],
  );

  const lockApp = useCallback(() => {
    if (settings?.encryptionEnabled && settings.passwordVerifier) {
      setIsLocked(true);
    }
  }, [settings]);

  const addNotification = useCallback(
    async (n: Omit<AppNotification, 'id' | 'isRead' | 'createdAt'>) => {
      await db.notifications.add({
        ...n,
        id: generateId(),
        isRead: false,
        createdAt: new Date().toISOString(),
      });
    },
    [],
  );

  const createTransaction = useCallback(
    async (tx: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> => {
      const now = new Date().toISOString();
      const id = generateId();
      await db.transactions.add({
        ...tx,
        id,
        createdAt: now,
        updatedAt: now,
      });
      return id;
    },
    [],
  );

  const createInlineCategory = useCallback(
    async (input: {
      name: string;
      kind: 'expense' | 'income';
      color?: string;
      isEssential?: boolean;
      isFixed?: boolean;
    }): Promise<string> => {
      const id = generateId();
      const count = await db.categories.count();
      await db.categories.add({
        id,
        name: input.name.trim(),
        kind: input.kind,
        icon: 'Tag',
        color: input.color ?? '#426B89',
        isEssential: input.isEssential ?? false,
        isFixed: input.isFixed ?? false,
        sortOrder: count + 1,
        isArchived: false,
        excludeFromCutSuggestions: Boolean(input.isEssential),
        subcategories: [],
      });
      return id;
    },
    [],
  );

  const mergeOrArchiveCategory = useCallback(
    async (params: {
      sourceCategoryId: string;
      replacementCategoryId: string;
      deleteSourceAfterMerge: boolean;
    }): Promise<number> => {
      const res = await replaceAndArchiveOrMergeCategory({
        database: db,
        ...params,
      });
      return res.updatedTransactions;
    },
    [],
  );

  const createInstallmentPurchase = useCallback(
    async (input: {
      cardId: string;
      description: string;
      totalAmountCents: Cents;
      totalInstallments: number;
      purchaseDate: string;
      categoryId: string;
      firstReferenceMonth?: string;
    }) => {
      const now = new Date().toISOString();
      const planId = generateId();
      const count = Math.max(1, input.totalInstallments);
      const baseParcel = Math.floor(input.totalAmountCents / count);
      const remainder = input.totalAmountCents - baseParcel * count;
      const firstMonth = input.firstReferenceMonth || toMonthKey(input.purchaseDate);

      const plan: InstallmentPlan = {
        id: planId,
        cardId: input.cardId,
        description: input.description,
        totalAmountCents: input.totalAmountCents,
        totalInstallments: count,
        installmentAmountCents: baseParcel,
        purchaseDate: input.purchaseDate,
        categoryId: input.categoryId,
        firstReferenceMonth: firstMonth,
        createdAt: now,
      };

      const txs: Transaction[] = [];
      for (let i = 0; i < count; i += 1) {
        const refMonth = addMonthsToMonthKey(firstMonth, i);
        const parcelAmount = i === 0 ? baseParcel + remainder : baseParcel;
        const txDate = i === 0 ? input.purchaseDate : `${refMonth}-${input.purchaseDate.slice(8, 10)}`;
        txs.push({
          id: generateId(),
          type: 'card_purchase',
          amountCents: parcelAmount,
          date: txDate,
          description: count > 1 ? `${input.description} (${i + 1}/${count})` : input.description,
          categoryId: input.categoryId,
          cardId: input.cardId,
          invoiceMonth: refMonth,
          installmentPlanId: planId,
          installmentNumber: i + 1,
          totalInstallments: count,
          status: 'confirmed',
          recurrence: 'none',
          origin: 'manual',
          createdAt: now,
          updatedAt: now,
        });
      }

      await db.transaction('rw', [db.installmentPlans, db.transactions], async () => {
        await db.installmentPlans.add(plan);
        await db.transactions.bulkAdd(txs);
      });
    },
    [],
  );

  const createInternalTransfer = useCallback(
    async (input: {
      fromAccountId: string;
      toAccountId: string;
      amountCents: Cents;
      feeCents?: Cents;
      date: string;
      notes?: string;
    }) => {
      const now = new Date().toISOString();
      const transferId = generateId();
      const feeCents = input.feeCents ?? 0;

      const fromAcc = await db.accounts.get(input.fromAccountId);
      const toAcc = await db.accounts.get(input.toAccountId);
      const desc = `Transferência: ${fromAcc?.name ?? 'Origem'} → ${toAcc?.name ?? 'Destino'}`;

      const txId = generateId();
      const transfer: InternalTransfer = {
        id: transferId,
        fromAccountId: input.fromAccountId,
        toAccountId: input.toAccountId,
        amountCents: input.amountCents,
        feeCents,
        date: input.date,
        status: 'confirmed',
        debitTransactionId: txId,
        notes: input.notes,
        createdAt: now,
      };

      const tx: Transaction = {
        id: txId,
        type: 'transfer',
        amountCents: input.amountCents,
        date: input.date,
        description: desc,
        categoryId: 'cat-outros',
        accountId: input.fromAccountId,
        transferGroupId: transferId,
        status: 'confirmed',
        recurrence: 'none',
        origin: 'manual',
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
      };

      await db.transaction('rw', [db.transfers, db.transactions], async () => {
        await db.transfers.add(transfer);
        await db.transactions.add(tx);
      });
    },
    [],
  );

  const markRecurringExpensePaid = useCallback(
    async (expense: RecurringExpense, dateIso?: string) => {
      const targetDate = dateIso ?? toISODate();
      const monthKey = toMonthKey(targetDate);
      const alreadyPaid = await db.transactions
        .where('recurringSourceId')
        .equals(expense.id)
        .filter((t) => toMonthKey(t.date) === monthKey)
        .first();
      if (alreadyPaid) return;

      const now = new Date().toISOString();
      const fallbackAcc = (await db.accounts.filter((a) => !a.isArchived).first())?.id;
      await db.transactions.add({
        id: generateId(),
        type: expense.cardId ? 'card_purchase' : 'expense',
        amountCents: expense.amountCents,
        date: targetDate,
        description: expense.name,
        categoryId: expense.categoryId,
        accountId: expense.cardId ? undefined : expense.accountId ?? fallbackAcc,
        cardId: expense.cardId,
        invoiceMonth: expense.cardId ? monthKey : undefined,
        recurringSourceId: expense.id,
        status: 'confirmed',
        recurrence: expense.frequency ?? 'monthly',
        essentiality: expense.isEssential ? 'essential' : 'non_essential',
        frequency: 'fixed',
        recurrenceClass: 'recurring',
        origin: 'manual',
        createdAt: now,
        updatedAt: now,
      });
    },
    [],
  );

  const markRecurringIncomeReceived = useCallback(
    async (income: RecurringIncome, dateIso?: string) => {
      const targetDate = dateIso ?? toISODate();
      const monthKey = toMonthKey(targetDate);
      const alreadyReceived = await db.transactions
        .where('recurringSourceId')
        .equals(income.id)
        .filter((t) => toMonthKey(t.date) === monthKey)
        .first();
      if (alreadyReceived) return;

      const now = new Date().toISOString();
      const fallbackAcc = (await db.accounts.filter((a) => !a.isArchived).first())?.id;
      await db.transactions.add({
        id: generateId(),
        type: 'income',
        amountCents: income.amountCents,
        date: targetDate,
        description: income.name,
        categoryId: income.categoryId ?? 'cat-salario',
        accountId: income.accountId ?? fallbackAcc,
        recurringSourceId: income.id,
        status: 'confirmed',
        recurrence: income.frequency ?? 'monthly',
        recurrenceClass: 'recurring',
        origin: 'manual',
        createdAt: now,
        updatedAt: now,
      });
    },
    [],
  );

  const recordDebtPayment = useCallback(
    async (input: {
      debtId: string;
      amountCents: Cents;
      principalCents?: Cents;
      interestCents?: Cents;
      date: string;
      accountId?: string;
      notes?: string;
    }) => {
      const debt = await db.debts.get(input.debtId);
      if (!debt) return;
      const now = new Date().toISOString();
      const txId = generateId();

      await db.transaction('rw', [db.debts, db.debtPayments, db.transactions], async () => {
        await db.transactions.add({
          id: txId,
          type: 'debt_payment',
          amountCents: input.amountCents,
          date: input.date,
          description: `Pagamento dívida: ${debt.name}`,
          categoryId: 'cat-dividas',
          accountId: input.accountId,
          debtId: debt.id,
          status: 'confirmed',
          recurrence: 'none',
          origin: 'manual',
          notes: input.notes,
          createdAt: now,
          updatedAt: now,
        });

        const payment: DebtPayment = {
          id: generateId(),
          debtId: debt.id,
          amountCents: input.amountCents,
          principalCents: input.principalCents,
          interestCents: input.interestCents,
          date: input.date,
          transactionId: txId,
          notes: input.notes,
          createdAt: now,
        };
        await db.debtPayments.add(payment);

        const newPaid = debt.paidAmountCents + input.amountCents;
        const isPaid = newPaid >= debt.updatedAmountCents;
        await db.debts.update(debt.id, {
          paidAmountCents: newPaid,
          status: isPaid ? 'paid' : 'in_progress',
          updatedAt: now,
        });
      });
    },
    [],
  );

  const recordGoalContribution = useCallback(
    async (input: {
      goalId: string;
      type: 'deposit' | 'withdraw';
      amountCents: Cents;
      date: string;
      accountId?: string;
      notes?: string;
    }) => {
      const goal = await db.goals.get(input.goalId);
      if (!goal) return;
      const now = new Date().toISOString();

      await db.transaction('rw', [db.goals, db.goalContributions], async () => {
        const contribution: GoalContribution = {
          id: generateId(),
          goalId: goal.id,
          type: input.type,
          amountCents: input.amountCents,
          date: input.date,
          accountId: input.accountId,
          notes: input.notes,
          createdAt: now,
        };
        await db.goalContributions.add(contribution);

        const nextAmount =
          input.type === 'deposit'
            ? goal.currentAmountCents + input.amountCents
            : Math.max(0, goal.currentAmountCents - input.amountCents);
        await db.goals.update(goal.id, {
          currentAmountCents: nextAmount,
          isCompleted: nextAmount >= goal.targetAmountCents,
          updatedAt: now,
        });
      });
    },
    [],
  );

  const saveLearnedRule = useCallback(
    async (pattern: string, categoryId: string, subcategory?: string) => {
      const clean = pattern.trim();
      if (!clean) return;
      const existing = await db.categorizationRules
        .filter((r) => r.pattern.toLowerCase() === clean.toLowerCase())
        .first();
      if (existing) {
        await db.categorizationRules.update(existing.id, {
          categoryId,
          subcategory,
          isActive: true,
          hits: existing.hits + 1,
        });
      } else {
        await db.categorizationRules.add({
          id: generateId(),
          pattern: clean,
          matchType: 'contains',
          categoryId,
          subcategory,
          priority: 10,
          learnedFromCorrection: true,
          isActive: true,
          hits: 1,
          createdAt: toISODate(),
        });
      }
    },
    [],
  );

  const revertImportBatch = useCallback(async (batchId: string) => {
    const batch = await db.importBatches.get(batchId);
    if (!batch || batch.status === 'reverted') return;
    await db.transaction('rw', [db.transactions, db.importBatches], async () => {
      await db.transactions.where('importBatchId').equals(batchId).delete();
      await db.importBatches.update(batchId, { status: 'reverted' });
    });
  }, []);

  const value = useMemo<FalineContextValue>(
    () => ({
      ready,
      isLocked,
      activeTab,
      setActiveTab,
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
      toggleHideValues,
      setTheme,
      updateDashboardWidgets,
      resetDashboardWidgets,
      unlockApp,
      lockApp,
      addNotification,
      createTransaction,
      createInlineCategory,
      mergeOrArchiveCategory,
      createInstallmentPurchase,
      createInternalTransfer,
      markRecurringExpensePaid,
      markRecurringIncomeReceived,
      recordDebtPayment,
      recordGoalContribution,
      saveLearnedRule,
      revertImportBatch,
    }),
    [
      ready,
      isLocked,
      activeTab,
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
      toggleHideValues,
      setTheme,
      updateDashboardWidgets,
      resetDashboardWidgets,
      unlockApp,
      lockApp,
      addNotification,
      createTransaction,
      createInlineCategory,
      mergeOrArchiveCategory,
      createInstallmentPurchase,
      createInternalTransfer,
      markRecurringExpensePaid,
      markRecurringIncomeReceived,
      recordDebtPayment,
      recordGoalContribution,
      saveLearnedRule,
      revertImportBatch,
    ],
  );

  return <FalineContext.Provider value={value}>{children}</FalineContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useFaline(): FalineContextValue {
  const ctx = useContext(FalineContext);
  if (!ctx) throw new Error('useFaline deve ser utilizado dentro de FalineProvider');
  return ctx;
}
