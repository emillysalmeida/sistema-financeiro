import type {
  BankAccount,
  CardInvoice,
  Cents,
  CreditCard,
  Debt,
  FinancialGoal,
  InternalTransfer,
  RecurringExpense,
  RecurringIncome,
  Transaction,
  UserProfile,
} from '../types/finance';
import { addMonthsToMonthKey, toISODate, toMonthKey } from '../utils/formatters';

export interface AccountSummary {
  account: BankAccount;
  currentBalanceCents: Cents;
  inflowsCents: Cents;
  outflowsCents: Cents;
  divergenceCents?: Cents;
}

/**
 * Calcula o saldo atual de uma conta bancária considerando:
 * - Saldo inicial
 * - Entradas e saídas em conta (excluindo compras no cartão que não saem direto da conta)
 * - Transferências internas (sem gerar receita ou despesa)
 */
export function calculateAccountSummary(
  account: BankAccount,
  transactions: Transaction[],
  transfers: InternalTransfer[],
): AccountSummary {
  let inflowsCents = 0;
  let outflowsCents = 0;

  for (const tx of transactions) {
    if (tx.status === 'scheduled') continue;
    if (tx.accountId !== account.id) continue;

    switch (tx.type) {
      case 'income':
      case 'reimbursement':
      case 'yield':
      case 'balance_adjustment':
        inflowsCents += tx.amountCents;
        break;
      case 'expense':
      case 'invoice_payment':
      case 'fee':
      case 'debt_payment':
        outflowsCents += tx.amountCents;
        break;
      case 'refund':
        if (!tx.cardId) {
          inflowsCents += tx.amountCents;
        }
        break;
      default:
        break;
    }
  }

  for (const tr of transfers) {
    if (tr.status !== 'confirmed') continue;
    if (tr.fromAccountId === account.id) {
      outflowsCents += tr.amountCents + tr.feeCents;
    }
    if (tr.toAccountId === account.id) {
      inflowsCents += tr.amountCents;
    }
  }

  const currentBalanceCents = account.initialBalanceCents + inflowsCents - outflowsCents;
  const divergenceCents =
    account.reportedBalanceCents !== undefined
      ? account.reportedBalanceCents - currentBalanceCents
      : undefined;

  return {
    account,
    currentBalanceCents,
    inflowsCents,
    outflowsCents,
    divergenceCents,
  };
}

export function isAccountIncludedInConsolidated(account: BankAccount): boolean {
  if (account.includeInConsolidatedBalance !== undefined) {
    return account.includeInConsolidatedBalance;
  }
  return !account.isRestrictedBenefit;
}

export function calculateConsolidatedBalance(
  accounts: BankAccount[],
  transactions: Transaction[],
  transfers: InternalTransfer[],
  includeExcludedOrRestricted = false,
): Cents {
  return accounts
    .filter((a) => !a.isArchived && (includeExcludedOrRestricted || isAccountIncludedInConsolidated(a)))
    .reduce((sum, acc) => sum + calculateAccountSummary(acc, transactions, transfers).currentBalanceCents, 0);
}

export interface PeriodSummary {
  incomeCents: Cents;
  consumptionCents: Cents;
  cashOutflowCents: Cents;
  invoicePaymentsCents: Cents;
  debtPaymentsCents: Cents;
  netCashFlowCents: Cents;
  savingsRatePct: number;
}

/**
 * Calcula indicadores do período respeitando as regras obrigatórias:
 * - Transferências internas NÃO entram em receitas nem despesas.
 * - Pagamento de fatura reduz fluxo de caixa, mas NÃO duplica consumo de compras no cartão.
 * - Estornos reduzem o consumo líquido.
 */
export function calculatePeriodSummary(transactions: Transaction[]): PeriodSummary {
  let incomeCents = 0;
  let consumptionCents = 0;
  let cashOutflowCents = 0;
  let invoicePaymentsCents = 0;
  let debtPaymentsCents = 0;

  for (const tx of transactions) {
    if (tx.status === 'scheduled') continue;

    switch (tx.type) {
      case 'income':
      case 'yield':
      case 'reimbursement':
        incomeCents += tx.amountCents;
        break;
      case 'expense':
        consumptionCents += tx.amountCents;
        cashOutflowCents += tx.amountCents;
        break;
      case 'card_purchase':
        consumptionCents += tx.amountCents;
        break;
      case 'fee':
        consumptionCents += tx.amountCents;
        cashOutflowCents += tx.amountCents;
        break;
      case 'refund':
        consumptionCents = Math.max(0, consumptionCents - tx.amountCents);
        break;
      case 'invoice_payment':
        invoicePaymentsCents += tx.amountCents;
        cashOutflowCents += tx.amountCents;
        break;
      case 'debt_payment':
        debtPaymentsCents += tx.amountCents;
        cashOutflowCents += tx.amountCents;
        break;
      default:
        break;
    }
  }

  const netCashFlowCents = incomeCents - cashOutflowCents;
  const savingsRatePct =
    incomeCents > 0 ? Math.round(((incomeCents - consumptionCents) / incomeCents) * 100) : 0;

  return {
    incomeCents,
    consumptionCents,
    cashOutflowCents,
    invoicePaymentsCents,
    debtPaymentsCents,
    netCashFlowCents,
    savingsRatePct,
  };
}

/**
 * Calcula a fatura de um cartão em determinado mês (YYYY-MM).
 */
export function calculateCardInvoiceSummary(
  card: CreditCard,
  monthKey: string,
  transactions: Transaction[],
  invoices: CardInvoice[],
): {
  totalPurchasesCents: Cents;
  refundsCents: Cents;
  netInvoiceCents: Cents;
  paidCents: Cents;
  remainingCents: Cents;
  status: CardInvoice['status'];
} {
  const cardTxs = transactions.filter(
    (t) =>
      t.cardId === card.id &&
      (t.invoiceMonth === monthKey || (!t.invoiceMonth && toMonthKey(t.date) === monthKey)),
  );

  let totalPurchasesCents = 0;
  let refundsCents = 0;
  let txPaidCents = 0;

  for (const t of cardTxs) {
    if (t.type === 'card_purchase') totalPurchasesCents += t.amountCents;
    if (t.type === 'refund') refundsCents += t.amountCents;
    if (t.type === 'invoice_payment') txPaidCents += t.amountCents;
  }

  const savedInv = invoices.find((i) => i.cardId === card.id && i.referenceMonth === monthKey);
  const netInvoiceCents = Math.max(0, totalPurchasesCents - refundsCents);
  const paidCents = Math.max(txPaidCents, savedInv?.paidAmountCents ?? 0);
  const remainingCents = Math.max(0, netInvoiceCents - paidCents);

  let status: CardInvoice['status'] = 'open';
  if (netInvoiceCents > 0 && remainingCents === 0) {
    status = 'paid';
  } else if (paidCents > 0 && remainingCents > 0) {
    status = 'partial';
  } else if (savedInv) {
    status = savedInv.status;
  }

  return {
    totalPurchasesCents,
    refundsCents,
    netInvoiceCents,
    paidCents,
    remainingCents,
    status,
  };
}

export function calculateCardUsedLimit(
  card: CreditCard,
  transactions: Transaction[],
  invoices: CardInvoice[],
): Cents {
  let purchases = 0;
  let refunds = 0;
  let payments = 0;

  for (const t of transactions) {
    if (t.cardId !== card.id) continue;
    if (t.type === 'card_purchase') purchases += t.amountCents;
    if (t.type === 'refund') refunds += t.amountCents;
    if (t.type === 'invoice_payment') payments += t.amountCents;
  }

  const savedPaid = invoices
    .filter((i) => i.cardId === card.id)
    .reduce((s, i) => s + i.paidAmountCents, 0);

  return Math.max(0, purchases - refunds - Math.max(payments, savedPaid));
}

export function isRecurringActiveInMonth(
  item: { isActive: boolean; startDate?: string; endDate?: string; skippedMonths?: string[] },
  monthKey: string,
): boolean {
  if (!item.isActive) return false;
  if (item.skippedMonths?.includes(monthKey)) return false;
  if (item.startDate && toMonthKey(item.startDate) > monthKey) return false;
  if (item.endDate && toMonthKey(item.endDate) < monthKey) return false;
  return true;
}

export interface SafeToSpendResult {
  liquidBalanceCents: Cents;
  committedBillsCents: Cents;
  essentialCommittedCents: Cents;
  pendingInvoicesCents: Cents;
  pendingDebtsCents: Cents;
  reservedGoalsCents: Cents;
  totalCommittedCents: Cents;
  estimatedFreeCents: Cents;
  daysUntilNextIncome: number;
  suggestedDailyLimitCents: Cents;
  isEstimate: boolean;
  missingDataWarnings: string[];
}

export function calculateSafeToSpend(params: {
  profile?: UserProfile;
  accounts: BankAccount[];
  transactions: Transaction[];
  transfers: InternalTransfer[];
  cards: CreditCard[];
  invoices: CardInvoice[];
  debts: Debt[];
  goals: FinancialGoal[];
  recurringIncomes: RecurringIncome[];
  recurringExpenses: RecurringExpense[];
  referenceDate?: Date;
}): SafeToSpendResult {
  const now = params.referenceDate ?? new Date();
  const currentMonth = toMonthKey(now);
  const todayDay = now.getDate();

  const liquidBalanceCents = calculateConsolidatedBalance(
    params.accounts,
    params.transactions,
    params.transfers,
    false,
  );

  // Determina a próxima data de recebimento considerando as múltiplas fontes de renda ou dia padrão
  const activeIncomeDays = params.recurringIncomes
    .filter((inc) => !inc.isRestricted && isRecurringActiveInMonth(inc, currentMonth))
    .map((inc) => inc.expectedDay);
  if (params.profile?.salaryDay) {
    activeIncomeDays.push(params.profile.salaryDay);
  }
  const candidateDates = (activeIncomeDays.length > 0 ? activeIncomeDays : [5]).map((day) => {
    const safeDay = Math.min(28, Math.max(1, day));
    return todayDay < safeDay
      ? new Date(now.getFullYear(), now.getMonth(), safeDay)
      : new Date(now.getFullYear(), now.getMonth() + 1, safeDay);
  });
  candidateDates.sort((a, b) => a.getTime() - b.getTime());
  const nextIncomeDate = candidateDates[0];

  const daysUntilNextIncome = Math.max(
    1,
    Math.ceil((nextIncomeDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)),
  );

  // Evita descontar duas vezes compromissos recorrentes já pagos (por recurringSourceId ou nome)
  const monthTxs = params.transactions.filter((t) => toMonthKey(t.date) === currentMonth);
  const paidRecurringIds = new Set(
    monthTxs.map((t) => t.recurringSourceId).filter(Boolean) as string[],
  );
  const paidDescriptionsThisMonth = new Set(
    monthTxs
      .filter((t) => t.type === 'expense' || t.type === 'card_purchase')
      .map((t) => t.description.toLowerCase().trim()),
  );

  const unpaidRecurringExpenses = params.recurringExpenses.filter(
    (e) =>
      isRecurringActiveInMonth(e, currentMonth) &&
      !e.cardId && // Despesas recorrentes no cartão já compõem a fatura quando lançadas, ou evitam dupla contagem se vinculadas
      !paidRecurringIds.has(e.id) &&
      !paidDescriptionsThisMonth.has(e.name.toLowerCase().trim()),
  );

  const committedBillsCents = unpaidRecurringExpenses.reduce((s, e) => s + e.amountCents, 0);
  const essentialCommittedCents = unpaidRecurringExpenses
    .filter((e) => e.isEssential)
    .reduce((s, e) => s + e.amountCents, 0);

  // Faturas pendentes do mês atual e anterior
  const prevMonth = addMonthsToMonthKey(currentMonth, -1);
  let pendingInvoicesCents = 0;
  for (const card of params.cards.filter((c) => !c.isArchived)) {
    const curr = calculateCardInvoiceSummary(card, currentMonth, params.transactions, params.invoices);
    const prev = calculateCardInvoiceSummary(card, prevMonth, params.transactions, params.invoices);
    pendingInvoicesCents += curr.remainingCents + prev.remainingCents;
  }

  // Parcelas de dívidas em andamento ainda não pagas no mês atual
  const paidDebtIdsThisMonth = new Set(
    monthTxs
      .filter((t) => t.type === 'debt_payment' && t.debtId)
      .map((t) => t.debtId as string),
  );
  const pendingDebtsCents = params.debts
    .filter((d) => d.status !== 'paid' && !d.isPreExistingPaid && !paidDebtIdsThisMonth.has(d.id))
    .reduce((s, d) => {
      const remaining = Math.max(0, d.updatedAmountCents - d.paidAmountCents);
      return s + Math.min(remaining, d.installmentAmountCents || 0);
    }, 0);

  const reservedGoalsCents = params.goals
    .filter((g) => !g.isCompleted)
    .reduce((s, g) => s + g.currentAmountCents, 0);

  const totalCommittedCents = committedBillsCents + pendingInvoicesCents + pendingDebtsCents;
  const estimatedFreeCents = liquidBalanceCents - totalCommittedCents - reservedGoalsCents;
  const suggestedDailyLimitCents =
    estimatedFreeCents > 0 ? Math.floor(estimatedFreeCents / daysUntilNextIncome) : 0;

  const missingDataWarnings: string[] = [];
  if (params.accounts.filter((a) => !a.isArchived).length === 0) {
    missingDataWarnings.push('Nenhuma conta bancária ativa cadastrada.');
  }
  if (!params.profile?.monthlyNetIncomeCents && params.recurringIncomes.length === 0) {
    missingDataWarnings.push('Renda mensal ainda não informada.');
  }
  if (params.cards.some((c) => !c.isArchived && c.limitCents === 0)) {
    missingDataWarnings.push('Há cartões sem limite configurado.');
  }

  const todayIso = toISODate(now);
  const hasRecentTx = params.transactions.some((t) => t.date <= todayIso);
  if (!hasRecentTx && liquidBalanceCents === 0) {
    missingDataWarnings.push('Sem movimentações registradas para confirmar saldos.');
  }

  return {
    liquidBalanceCents,
    committedBillsCents,
    essentialCommittedCents,
    pendingInvoicesCents,
    pendingDebtsCents,
    reservedGoalsCents,
    totalCommittedCents,
    estimatedFreeCents,
    daysUntilNextIncome,
    suggestedDailyLimitCents,
    isEstimate: missingDataWarnings.length > 0,
    missingDataWarnings,
  };
}
