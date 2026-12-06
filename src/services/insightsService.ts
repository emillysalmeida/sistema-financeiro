import type {
  BankAccount,
  Budget,
  CardInvoice,
  Category,
  Cents,
  CreditCard,
  Debt,
  InsightFeedback,
  InternalTransfer,
  Transaction,
} from '../types/finance';
import { addMonthsToMonthKey, formatCurrencyBRL, toMonthKey } from '../utils/formatters';
import {
  calculateAccountSummary,
  calculateCardInvoiceSummary,
  calculatePeriodSummary,
} from './financeEngine';
import { normalizeForMatch } from './categorizationService';

export interface SmartRecommendation {
  key: string;
  title: string;
  reason: string;
  dataUsed: string;
  periodAnalyzed: string;
  suggestedAction: string;
  monthlySavingsCents: Cents;
  annualSavingsCents: Cents;
  premises: string;
  categoryId?: string;
  severity: 'info' | 'opportunity' | 'alert';
}

export interface SmartAlert {
  id: string;
  title: string;
  message: string;
  severity: 'warning' | 'danger' | 'info';
}

export function generateInsightsAndAlerts(params: {
  transactions: Transaction[];
  accounts: BankAccount[];
  transfers: InternalTransfer[];
  cards: CreditCard[];
  invoices: CardInvoice[];
  categories: Category[];
  debts: Debt[];
  budgets: Budget[];
  feedbacks: InsightFeedback[];
  currentMonth?: string;
}): {
  recommendations: SmartRecommendation[];
  alerts: SmartAlert[];
  detectedSubscriptions: Array<{ name: string; averageCents: Cents; monthsCount: number }>;
  topMerchants: Array<{ name: string; totalCents: Cents; count: number }>;
} {
  const month = params.currentMonth ?? toMonthKey(new Date());
  const prevMonth = addMonthsToMonthKey(month, -1);

  const monthTxs = params.transactions.filter((t) => toMonthKey(t.date) === month);
  const prevMonthTxs = params.transactions.filter((t) => toMonthKey(t.date) === prevMonth);

  const catMap = new Map(params.categories.map((c) => [c.id, c]));
  const feedbackMap = new Map(params.feedbacks.map((f) => [f.insightKey, f]));

  const recommendations: SmartRecommendation[] = [];
  const alerts: SmartAlert[] = [];

  // 1. Análise de consumo por categoria (apenas não essenciais e não excluídas pela usuária)
  const spentByCategory = new Map<string, Cents>();
  const prevSpentByCategory = new Map<string, Cents>();

  for (const tx of monthTxs) {
    if (tx.type === 'expense' || tx.type === 'card_purchase') {
      spentByCategory.set(tx.categoryId, (spentByCategory.get(tx.categoryId) ?? 0) + tx.amountCents);
    }
  }
  for (const tx of prevMonthTxs) {
    if (tx.type === 'expense' || tx.type === 'card_purchase') {
      prevSpentByCategory.set(
        tx.categoryId,
        (prevSpentByCategory.get(tx.categoryId) ?? 0) + tx.amountCents,
      );
    }
  }

  for (const [catId, spentCents] of spentByCategory.entries()) {
    const cat = catMap.get(catId);
    if (!cat || cat.isEssential || cat.excludeFromCutSuggestions) continue;
    if (spentCents < 10_000) continue; // Mínimo R$ 100,00 para evitar ruído

    const key = `cut-${catId}`;
    const fb = feedbackMap.get(key);
    if (fb?.status === 'ignored' || fb?.status === 'not_applicable') continue;

    const reductionPct = fb?.customReductionPct ?? 25;
    const monthlySavingsCents = Math.round((spentCents * reductionPct) / 100);
    const annualSavingsCents = monthlySavingsCents * 12;

    const prevSpent = prevSpentByCategory.get(catId) ?? 0;
    const growthNote =
      prevSpent > 0 && spentCents > prevSpent
        ? ` Houve aumento de ${Math.round(((spentCents - prevSpent) / prevSpent) * 100)}% em relação ao mês anterior.`
        : '';

    recommendations.push({
      key,
      title: `Oportunidade em ${cat.name}`,
      reason: `Seus gastos em ${cat.name} somam ${formatCurrencyBRL(spentCents)} neste mês.${growthNote}`,
      dataUsed: `${monthTxs.filter((t) => t.categoryId === catId).length} lançamentos em ${cat.name}`,
      periodAnalyzed: month,
      suggestedAction: `Experimentar uma redução gradual de ${reductionPct}% nesta categoria.`,
      monthlySavingsCents,
      annualSavingsCents,
      premises: `Simulação baseada em ${reductionPct}% sobre o total registrado de ${formatCurrencyBRL(spentCents)}, mantendo gastos essenciais preservados.`,
      categoryId: catId,
      severity: 'opportunity',
    });
  }

  // 2. Detecção de assinaturas e cobranças recorrentes
  const recurringMap = new Map<string, { name: string; months: Set<string>; amounts: number[] }>();
  for (const tx of params.transactions) {
    if (tx.type !== 'expense' && tx.type !== 'card_purchase') continue;
    const norm = normalizeForMatch(tx.merchant || tx.description);
    if (!norm) continue;
    const entry = recurringMap.get(norm) ?? {
      name: tx.merchant || tx.description,
      months: new Set<string>(),
      amounts: [],
    };
    entry.months.add(toMonthKey(tx.date));
    entry.amounts.push(tx.amountCents);
    recurringMap.set(norm, entry);
  }

  const detectedSubscriptions: Array<{ name: string; averageCents: Cents; monthsCount: number }> = [];
  for (const item of recurringMap.values()) {
    if (item.months.size >= 2) {
      const avg = Math.round(item.amounts.reduce((a, b) => a + b, 0) / item.amounts.length);
      detectedSubscriptions.push({
        name: item.name,
        averageCents: avg,
        monthsCount: item.months.size,
      });
    }
  }

  // 3. Tarifas bancárias e juros evitáveis
  const feesThisMonth = monthTxs
    .filter((t) => t.type === 'fee' || t.categoryId === 'cat-impostos')
    .reduce((s, t) => s + t.amountCents, 0);
  if (feesThisMonth > 0 && feedbackMap.get('avoid-fees')?.status !== 'ignored') {
    recommendations.push({
      key: 'avoid-fees',
      title: 'Tarifas e encargos identificados',
      reason: `Foram registrados ${formatCurrencyBRL(feesThisMonth)} em tarifas ou impostos neste mês.`,
      dataUsed: 'Lançamentos classificados como tarifa/encargo',
      periodAnalyzed: month,
      suggestedAction: 'Verificar se há pacotes gratuitos ou conta digital sem tarifa aplicáveis.',
      monthlySavingsCents: feesThisMonth,
      annualSavingsCents: feesThisMonth * 12,
      premises: 'Considera eliminação integral das tarifas registradas no mês analisado.',
      severity: 'info',
    });
  }

  // 4. Estabelecimentos mais frequentados
  const merchantTotals = new Map<string, { name: string; totalCents: Cents; count: number }>();
  for (const tx of monthTxs) {
    if (tx.type !== 'expense' && tx.type !== 'card_purchase') continue;
    const label = tx.merchant || tx.description;
    const key = normalizeForMatch(label);
    if (!key) continue;
    const curr = merchantTotals.get(key) ?? { name: label, totalCents: 0, count: 0 };
    curr.totalCents += tx.amountCents;
    curr.count += 1;
    merchantTotals.set(key, curr);
  }
  const topMerchants = Array.from(merchantTotals.values())
    .sort((a, b) => b.totalCents - a.totalCents)
    .slice(0, 5);

  // 5. Alertas inteligentes
  const summary = calculatePeriodSummary(monthTxs);
  if (summary.incomeCents > 0 && summary.consumptionCents > summary.incomeCents) {
    alerts.push({
      id: 'alert-overspend',
      title: 'Consumo acima das receitas do mês',
      message: `Seu consumo (${formatCurrencyBRL(summary.consumptionCents)}) superou as receitas registradas (${formatCurrencyBRL(summary.incomeCents)}). Vale revisar prioridades sem pressa.`,
      severity: 'danger',
    });
  }

  for (const acc of params.accounts.filter((a) => !a.isArchived)) {
    const accSum = calculateAccountSummary(acc, params.transactions, params.transfers);
    if (accSum.currentBalanceCents < 0) {
      alerts.push({
        id: `alert-neg-${acc.id}`,
        title: `Saldo negativo em ${acc.name}`,
        message: `Esta conta está com saldo de ${formatCurrencyBRL(accSum.currentBalanceCents)}.`,
        severity: 'danger',
      });
    }
  }

  for (const budget of params.budgets.filter((b) => b.month === month)) {
    const spent = spentByCategory.get(budget.categoryId) ?? 0;
    if (budget.limitCents <= 0) continue;
    const pct = Math.round((spent / budget.limitCents) * 100);
    const catName = catMap.get(budget.categoryId)?.name ?? 'Categoria';
    if (pct >= 100 && budget.alertAt100) {
      alerts.push({
        id: `alert-budget-${budget.id}`,
        title: `Orçamento atingido: ${catName}`,
        message: `Você utilizou ${pct}% do limite definido (${formatCurrencyBRL(spent)} de ${formatCurrencyBRL(budget.limitCents)}).`,
        severity: 'danger',
      });
    } else if (pct >= 75 && budget.alertAt75) {
      alerts.push({
        id: `alert-budget-${budget.id}`,
        title: `Orçamento em atenção: ${catName}`,
        message: `Você já utilizou ${pct}% do orçamento de ${catName}.`,
        severity: 'warning',
      });
    }
  }

  return {
    recommendations,
    alerts,
    detectedSubscriptions: detectedSubscriptions.slice(0, 8),
    topMerchants,
  };
}

/**
 * Assistente interativa local da Faline (reconhecimento de intenções sem API externa).
 */
export function answerFalineQuestion(
  question: string,
  context: {
    transactions: Transaction[];
    accounts: BankAccount[];
    transfers: InternalTransfer[];
    cards: CreditCard[];
    invoices: CardInvoice[];
    categories: Category[];
    debts: Debt[];
    safeToSpendCents: Cents;
    recommendations: SmartRecommendation[];
    detectedSubscriptions: Array<{ name: string; averageCents: Cents }>;
  },
): string {
  const q = normalizeForMatch(question);
  const currentMonth = toMonthKey(new Date());
  const prevMonth = addMonthsToMonthKey(currentMonth, -1);
  const monthTxs = context.transactions.filter((t) => toMonthKey(t.date) === currentMonth);
  const prevTxs = context.transactions.filter((t) => toMonthKey(t.date) === prevMonth);
  const periodSummary = calculatePeriodSummary(monthTxs);

  if (q.includes('quanto gastei') && (q.includes('mes') || q.includes('esse') || q.includes('neste'))) {
    // Verifica se perguntou por categoria específica
    for (const cat of context.categories) {
      const normCat = normalizeForMatch(cat.name);
      if (q.includes(normCat)) {
        const total = monthTxs
          .filter(
            (t) =>
              t.categoryId === cat.id &&
              (t.type === 'expense' || t.type === 'card_purchase'),
          )
          .reduce((s, t) => s + t.amountCents, 0);
        return `Neste mês, você registrou ${formatCurrencyBRL(total)} em ${cat.name}.`;
      }
    }
    return `Neste mês, seu consumo registrado está em ${formatCurrencyBRL(periodSummary.consumptionCents)} (com ${formatCurrencyBRL(periodSummary.incomeCents)} em receitas).`;
  }

  for (const cat of context.categories) {
    const normCat = normalizeForMatch(cat.name);
    if (normCat.length > 3 && q.includes(normCat)) {
      const total = monthTxs
        .filter(
          (t) =>
            t.categoryId === cat.id &&
            (t.type === 'expense' || t.type === 'card_purchase'),
        )
        .reduce((s, t) => s + t.amountCents, 0);
      return `Em ${cat.name}, seus gastos registrados neste mês somam ${formatCurrencyBRL(total)}.`;
    }
  }

  if (q.includes('maior despesa') || q.includes('maior gasto')) {
    const expenses = monthTxs
      .filter((t) => t.type === 'expense' || t.type === 'card_purchase')
      .sort((a, b) => b.amountCents - a.amountCents);
    if (expenses.length === 0) {
      return 'Ainda não há despesas registradas neste mês para identificar a maior delas.';
    }
    const top = expenses[0];
    return `Sua maior despesa neste mês foi "${top.description}", no valor de ${formatCurrencyBRL(top.amountCents)}.`;
  }

  if (q.includes('banco') && (q.includes('mais dinheiro') || q.includes('maior saldo'))) {
    const active = context.accounts.filter((a) => !a.isArchived);
    if (active.length === 0) return 'Você ainda não possui contas bancárias cadastradas.';
    const ranked = active
      .map((a) => calculateAccountSummary(a, context.transactions, context.transfers))
      .sort((a, b) => b.currentBalanceCents - a.currentBalanceCents);
    const top = ranked[0];
    return `A conta com maior saldo no momento é ${top.account.name}, com ${formatCurrencyBRL(top.currentBalanceCents)}.`;
  }

  if (q.includes('devo') || q.includes('divida')) {
    const pending = context.debts
      .filter((d) => d.status !== 'paid' && !d.isPreExistingPaid)
      .reduce((s, d) => s + Math.max(0, d.updatedAmountCents - d.paidAmountCents), 0);
    const paid = context.debts.reduce((s, d) => s + d.paidAmountCents, 0);
    if (q.includes('quitar') || q.includes('quitado') || q.includes('ja consegui')) {
      return `Você já quitou ${formatCurrencyBRL(paid)} em dívidas registradas — cada passo conta muito!`;
    }
    return `Seu saldo pendente em dívidas atualmente é ${formatCurrencyBRL(pending)}. Você já pagou ${formatCurrencyBRL(paid)} até aqui.`;
  }

  if (q.includes('quitar') || q.includes('quitado')) {
    const paid = context.debts.reduce((s, d) => s + d.paidAmountCents, 0);
    return `Você já conseguiu quitar ${formatCurrencyBRL(paid)} em dívidas registradas.`;
  }

  if (q.includes('assinatura')) {
    if (context.detectedSubscriptions.length === 0) {
      return 'Ainda não identifiquei assinaturas recorrentes nos seus registros (são necessários pelo menos 2 meses com a mesma cobrança).';
    }
    const list = context.detectedSubscriptions
      .map((s) => `${s.name} (~${formatCurrencyBRL(s.averageCents)})`)
      .join(', ');
    return `Identifiquei estas cobranças recorrentes: ${list}.`;
  }

  if (q.includes('posso realizar uma compra') || q.includes('posso comprar') || q.includes('posso gastar')) {
    const moneyMatch = /(\d+(?:[.,]\d{1,2})?)/.exec(question.replace(/\./g, '').replace(',', '.'));
    if (moneyMatch) {
      const requestedCents = Math.round(Number.parseFloat(moneyMatch[1]) * 100);
      if (context.safeToSpendCents >= requestedCents) {
        return `Com base nos seus dados atuais, seu valor livre estimado é de ${formatCurrencyBRL(context.safeToSpendCents)}. Uma compra de ${formatCurrencyBRL(requestedCents)} cabe no saldo livre, restando ${formatCurrencyBRL(context.safeToSpendCents - requestedCents)}.`;
      }
      return `Hoje seu valor livre estimado é de ${formatCurrencyBRL(context.safeToSpendCents)}. Uma compra de ${formatCurrencyBRL(requestedCents)} ultrapassaria esse limite disponível neste ciclo.`;
    }
    return `Seu valor realmente disponível estimado até o próximo recebimento é ${formatCurrencyBRL(context.safeToSpendCents)}.`;
  }

  if (q.includes('economizar') || q.includes('reduzir')) {
    if (context.recommendations.length === 0) {
      return 'Ainda preciso de mais movimentações registradas em categorias não essenciais para sugerir oportunidades concretas de economia.';
    }
    const top = context.recommendations[0];
    return `${top.title}: ${top.suggestedAction} Isso pode representar cerca de ${formatCurrencyBRL(top.monthlySavingsCents)} por mês (${formatCurrencyBRL(top.annualSavingsCents)}/ano).`;
  }

  if (q.includes('cartao') && q.includes('maior fatura')) {
    const activeCards = context.cards.filter((c) => !c.isArchived);
    if (activeCards.length === 0) return 'Nenhum cartão cadastrado no momento.';
    const ranked = activeCards
      .map((card) => ({
        card,
        sum: calculateCardInvoiceSummary(card, currentMonth, context.transactions, context.invoices),
      }))
      .sort((a, b) => b.sum.netInvoiceCents - a.sum.netInvoiceCents);
    return `O cartão com a maior fatura neste mês é o ${ranked[0].card.name}, somando ${formatCurrencyBRL(ranked[0].sum.netInvoiceCents)}.`;
  }

  if (q.includes('proximo mes') || q.includes('comprometido')) {
    const nextMonth = addMonthsToMonthKey(currentMonth, 1);
    const nextCommitted = context.transactions
      .filter((t) => toMonthKey(t.date) === nextMonth && (t.type === 'card_purchase' || t.type === 'expense'))
      .reduce((s, t) => s + t.amountCents, 0);
    return `Para o próximo mês (${nextMonth}), você já tem ${formatCurrencyBRL(nextCommitted)} em parcelas e compromissos lançados.`;
  }

  if (q.includes('evoluiu') || q.includes('situacao')) {
    const prevSummary = calculatePeriodSummary(prevTxs);
    return `Neste mês você teve ${formatCurrencyBRL(periodSummary.incomeCents)} de receitas e ${formatCurrencyBRL(periodSummary.consumptionCents)} de consumo. No mês anterior foram ${formatCurrencyBRL(prevSummary.incomeCents)} de receitas e ${formatCurrencyBRL(prevSummary.consumptionCents)} de consumo.`;
  }

  return 'Ainda não sei responder exatamente a essa pergunta com segurança. Você pode me perguntar: "Quanto gastei neste mês?", "Qual foi minha maior despesa?", "Em qual banco tenho mais dinheiro?", "Quanto ainda devo?", "Quais assinaturas tenho?", "Posso realizar uma compra de R$ 200,00?" ou "Onde posso reduzir meus gastos?".';
}
