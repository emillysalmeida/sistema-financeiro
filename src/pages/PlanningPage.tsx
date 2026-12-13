import React, { useMemo, useState } from 'react';
import {
  Archive,
  Calendar,
  CheckCircle2,
  CreditCard as CardIcon,
  Download,
  PartyPopper,
  Pencil,
  Plus,
  Repeat,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { db } from '../db/database';
import { useFaline } from '../context/FalineContext';
import {
  calculateCardInvoiceSummary,
  calculateCardUsedLimit,
  calculatePeriodSummary,
  isRecurringActiveInMonth,
} from '../services/financeEngine';
import { generateCalendarICS, triggerFileDownload } from '../services/exportService';
import { simulateDebtPayoff } from '../services/simulatorService';
import type { CreditCard, RecurringExpense, RecurringIncome } from '../types/finance';
import {
  addMonthsToMonthKey,
  formatCurrencyBRL,
  formatMonthYearBR,
  generateId,
  parseMoneyToCents,
  toISODate,
  toMonthKey,
} from '../utils/formatters';
import { Button, Card, CurrencyText, EmptyState, Modal } from '../components/ui/Primitives';

export function PlanningPage({
  onOpenCardModal,
}: {
  onOpenCardModal: (editing?: CreditCard | null) => void;
}) {
  const {
    accounts,
    institutions,
    creditCards,
    cardInvoices,
    transactions,
    categories,
    debts,
    goals,
    budgets,
    recurringIncomes,
    recurringExpenses,
    createTransaction,
    markRecurringExpensePaid,
    markRecurringIncomeReceived,
    recordDebtPayment,
    recordGoalContribution,
  } = useFaline();

  const [subTab, setSubTab] = useState<
    'cards' | 'recurring' | 'calendar' | 'debts' | 'goals_budget'
  >('cards');
  const [calendarView, setCalendarView] = useState<'list' | 'weekly' | 'monthly'>('list');

  const now = new Date();
  const currentMonth = toMonthKey(now);
  const todayDay = now.getDate();

  // Modal Recorrência (Receita ou Despesa)
  const [recModalOpen, setRecModalOpen] = useState(false);
  const [recKind, setRecKind] = useState<'expense' | 'income'>('expense');
  const [editingRecId, setEditingRecId] = useState<string | null>(null);
  const [recEditScope, setRecEditScope] = useState<'single' | 'future' | 'series'>('series');
  const [recName, setRecName] = useState('');
  const [recAmount, setRecAmount] = useState('');
  const [recDay, setRecDay] = useState('10');
  const [recFreq, setRecFreq] = useState<'monthly' | 'weekly' | 'yearly'>('monthly');
  const [recStartDate, setRecStartDate] = useState(toISODate());
  const [recEndDate, setRecEndDate] = useState('');
  const [recCatId, setRecCatId] = useState('cat-contas');
  const [recAccountId, setRecAccountId] = useState('');
  const [recCardId, setRecCardId] = useState('');
  const [recEssential, setRecEssential] = useState(true);
  const [recAdjustmentNotes, setRecAdjustmentNotes] = useState('');

  // Modais Dívida, Meta, Orçamento
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [debtName, setDebtName] = useState('');
  const [debtCreditor, setDebtCreditor] = useState('');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtParcel, setDebtParcel] = useState('');
  const [debtDueDay, setDebtDueDay] = useState('15');
  const [debtInterest, setDebtInterest] = useState('');
  const [debtPrePaid, setDebtPrePaid] = useState(false);
  const [celebrationMsg, setCelebrationMsg] = useState('');

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalMonthly, setGoalMonthly] = useState('');

  const [budgetModalOpen, setBudgetModalOpen] = useState(false);
  const [budgetCatId, setBudgetCatId] = useState('cat-delivery');
  const [budgetLimit, setBudgetLimit] = useState('');

  const [extraDebtPay, setExtraDebtPay] = useState('100,00');
  const [debtStrategy, setDebtStrategy] = useState<'highest_interest' | 'smallest_balance'>(
    'highest_interest',
  );

  const activeAccounts = accounts.filter((a) => !a.isArchived);

  const handlePayInvoice = async (card: CreditCard, amountCents: number) => {
    const accId = card.linkedAccountId || activeAccounts[0]?.id;
    if (amountCents <= 0) return;
    await createTransaction({
      type: 'invoice_payment',
      amountCents,
      date: toISODate(),
      description: `Pagamento fatura ${card.name}`,
      categoryId: 'cat-outros',
      accountId: accId,
      cardId: card.id,
      invoiceMonth: currentMonth,
      status: 'confirmed',
      recurrence: 'none',
      origin: 'manual',
    });
  };

  const openNewRecurring = (kind: 'expense' | 'income') => {
    setEditingRecId(null);
    setRecKind(kind);
    setRecEditScope('series');
    setRecName('');
    setRecAmount('');
    setRecDay(kind === 'income' ? '5' : '10');
    setRecFreq('monthly');
    setRecStartDate(toISODate());
    setRecEndDate('');
    setRecCatId(kind === 'income' ? 'cat-salario' : 'cat-contas');
    setRecAccountId(activeAccounts[0]?.id ?? '');
    setRecCardId('');
    setRecEssential(true);
    setRecAdjustmentNotes('');
    setRecModalOpen(true);
  };

  const openEditRecurringExpense = (exp: RecurringExpense) => {
    setEditingRecId(exp.id);
    setRecKind('expense');
    setRecEditScope('future');
    setRecName(exp.name);
    setRecAmount((exp.amountCents / 100).toFixed(2).replace('.', ','));
    setRecDay(String(exp.dueDay));
    setRecFreq(exp.frequency ?? 'monthly');
    setRecStartDate(exp.startDate ?? toISODate());
    setRecEndDate(exp.endDate ?? '');
    setRecCatId(exp.categoryId);
    setRecAccountId(exp.accountId ?? '');
    setRecCardId(exp.cardId ?? '');
    setRecEssential(exp.isEssential);
    setRecAdjustmentNotes(exp.adjustmentNotes ?? '');
    setRecModalOpen(true);
  };

  const openEditRecurringIncome = (inc: RecurringIncome) => {
    setEditingRecId(inc.id);
    setRecKind('income');
    setRecEditScope('future');
    setRecName(inc.name);
    setRecAmount((inc.amountCents / 100).toFixed(2).replace('.', ','));
    setRecDay(String(inc.expectedDay));
    setRecFreq(inc.frequency ?? 'monthly');
    setRecStartDate(inc.startDate ?? toISODate());
    setRecEndDate(inc.endDate ?? '');
    setRecCatId(inc.categoryId ?? 'cat-salario');
    setRecAccountId(inc.accountId ?? '');
    setRecCardId('');
    setRecEssential(!inc.isRestricted);
    setRecAdjustmentNotes(inc.adjustmentNotes ?? '');
    setRecModalOpen(true);
  };

  const handleSaveRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseMoneyToCents(recAmount);
    if (!recName.trim() || amountCents <= 0) return;
    const dayNum = Math.min(31, Math.max(1, Number(recDay) || 10));
    const nowIso = new Date().toISOString();

    if (editingRecId && recEditScope === 'series') {
      if (
        !window.confirm(
          'Confirmar alteração em toda a série recorrente? Ocorrências já lançadas poderão ser atualizadas.',
        )
      ) {
        return;
      }
    }

    if (recKind === 'expense') {
      if (editingRecId && recEditScope === 'single') {
        // Lança apenas a ocorrência ajustada deste mês e marca o mês atual como tratado na série
        const existing = await db.recurringExpenses.get(editingRecId);
        if (existing) {
          const skipped = Array.from(new Set([...(existing.skippedMonths ?? []), currentMonth]));
          await db.recurringExpenses.update(editingRecId, { skippedMonths: skipped });
          await createTransaction({
            type: recCardId ? 'card_purchase' : 'expense',
            amountCents,
            date: `${currentMonth}-${String(Math.min(28, dayNum)).padStart(2, '0')}`,
            description: recName.trim(),
            categoryId: recCatId,
            accountId: recCardId ? undefined : recAccountId || undefined,
            cardId: recCardId || undefined,
            invoiceMonth: recCardId ? currentMonth : undefined,
            recurringSourceId: editingRecId,
            status: 'confirmed',
            recurrence: recFreq,
            essentiality: recEssential ? 'essential' : 'non_essential',
            frequency: 'fixed',
            recurrenceClass: 'recurring',
            origin: 'manual',
          });
        }
      } else {
        const id = editingRecId ?? generateId();
        await db.recurringExpenses.put({
          id,
          name: recName.trim(),
          amountCents,
          categoryId: recCatId,
          frequency: recFreq,
          startDate: recStartDate,
          dueDay: dayNum,
          endDate: recEndDate || undefined,
          accountId: recCardId ? undefined : recAccountId || undefined,
          cardId: recCardId || undefined,
          adjustmentNotes: recAdjustmentNotes.trim() || undefined,
          isEssential: recEssential,
          isActive: true,
          createdAt: nowIso,
        });
        if (editingRecId && recEditScope === 'series') {
          await db.transactions
            .where('recurringSourceId')
            .equals(editingRecId)
            .modify({ description: recName.trim(), amountCents, categoryId: recCatId });
        }
      }
    } else {
      if (editingRecId && recEditScope === 'single') {
        const existing = await db.recurringIncomes.get(editingRecId);
        if (existing) {
          const skipped = Array.from(new Set([...(existing.skippedMonths ?? []), currentMonth]));
          await db.recurringIncomes.update(editingRecId, { skippedMonths: skipped });
          await createTransaction({
            type: 'income',
            amountCents,
            date: `${currentMonth}-${String(Math.min(28, dayNum)).padStart(2, '0')}`,
            description: recName.trim(),
            categoryId: recCatId,
            accountId: recAccountId || undefined,
            recurringSourceId: editingRecId,
            status: 'confirmed',
            recurrence: recFreq,
            recurrenceClass: 'recurring',
            origin: 'manual',
          });
        }
      } else {
        const id = editingRecId ?? generateId();
        await db.recurringIncomes.put({
          id,
          name: recName.trim(),
          incomeType: recCatId === 'cat-beneficios' ? 'benefit' : 'salary',
          amountCents,
          categoryId: recCatId,
          frequency: recFreq,
          startDate: recStartDate,
          expectedDay: dayNum,
          endDate: recEndDate || undefined,
          accountId: recAccountId || undefined,
          adjustmentNotes: recAdjustmentNotes.trim() || undefined,
          isRestricted: recCatId === 'cat-beneficios',
          isActive: true,
          createdAt: nowIso,
        });
        if (editingRecId && recEditScope === 'series') {
          await db.transactions
            .where('recurringSourceId')
            .equals(editingRecId)
            .modify({ description: recName.trim(), amountCents, categoryId: recCatId });
        }
      }
    }

    setRecModalOpen(false);
  };

  const handleCreateDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseMoneyToCents(debtAmount);
    if (!debtName.trim() || amountCents <= 0) return;
    const nowIso = new Date().toISOString();
    await db.debts.add({
      id: generateId(),
      name: debtName.trim(),
      creditor: debtCreditor.trim() || 'Credor não informado',
      originalAmountCents: amountCents,
      updatedAmountCents: amountCents,
      paidAmountCents: debtPrePaid ? amountCents : 0,
      monthlyInterestRate: debtInterest ? Number.parseFloat(debtInterest.replace(',', '.')) : undefined,
      installmentAmountCents: parseMoneyToCents(debtParcel) || undefined,
      dueDay: Math.min(31, Math.max(1, Number(debtDueDay) || 15)),
      priority: 'medium',
      status: debtPrePaid ? 'paid' : 'pending',
      isPreExistingPaid: debtPrePaid,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    setDebtName('');
    setDebtCreditor('');
    setDebtAmount('');
    setDebtParcel('');
    setDebtInterest('');
    setDebtPrePaid(false);
    setDebtModalOpen(false);
  };

  const handlePayDebtParcel = async (
    debtId: string,
    debtNameLabel: string,
    amountCents: number,
    remainingCents: number,
  ) => {
    if (amountCents <= 0) return;
    await recordDebtPayment({
      debtId,
      amountCents,
      date: toISODate(),
      accountId: activeAccounts[0]?.id,
    });
    if (amountCents >= remainingCents) {
      setCelebrationMsg(`Parabéns! Você quitou "${debtNameLabel}"!`);
    }
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCents = parseMoneyToCents(goalTarget);
    if (!goalName.trim() || targetCents <= 0) return;
    const nowIso = new Date().toISOString();
    await db.goals.add({
      id: generateId(),
      name: goalName.trim(),
      targetAmountCents: targetCents,
      currentAmountCents: 0,
      startDate: toISODate(),
      monthlyContributionCents: parseMoneyToCents(goalMonthly),
      priority: 'medium',
      isCompleted: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    setGoalName('');
    setGoalTarget('');
    setGoalMonthly('');
    setGoalModalOpen(false);
  };

  const handleSaveBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    const limitCents = parseMoneyToCents(budgetLimit);
    if (limitCents <= 0) return;
    const existing = budgets.find((b) => b.month === currentMonth && b.categoryId === budgetCatId);
    const nowIso = new Date().toISOString();
    if (existing) {
      await db.budgets.update(existing.id, { limitCents, updatedAt: nowIso });
    } else {
      await db.budgets.add({
        id: generateId(),
        month: currentMonth,
        categoryId: budgetCatId,
        limitCents,
        alertAt50: true,
        alertAt75: true,
        alertAt90: true,
        alertAt100: true,
        updatedAt: nowIso,
      });
    }
    setBudgetLimit('');
    setBudgetModalOpen(false);
  };

  const monthTxs = useMemo(
    () => transactions.filter((t) => toMonthKey(t.date) === currentMonth),
    [transactions, currentMonth],
  );

  const paidRecurringIds = useMemo(
    () => new Set(monthTxs.map((t) => t.recurringSourceId).filter(Boolean) as string[]),
    [monthTxs],
  );

  // Compromissos consolidados do mês para o Calendário Financeiro (Seção 15)
  const calendarItems = useMemo(() => {
    const items: Array<{
      id: string;
      day: number;
      title: string;
      amountCents: number;
      kind: 'income' | 'expense' | 'invoice' | 'debt';
      isPaid: boolean;
      status: 'paid' | 'overdue' | 'upcoming';
      onMarkPaid?: () => void;
    }> = [];

    for (const inc of recurringIncomes.filter((i) => isRecurringActiveInMonth(i, currentMonth))) {
      const isPaid =
        paidRecurringIds.has(inc.id) ||
        monthTxs.some(
          (t) => t.type === 'income' && t.description.toLowerCase() === inc.name.toLowerCase(),
        );
      items.push({
        id: `inc-${inc.id}`,
        day: inc.expectedDay,
        title: `Recebimento: ${inc.name}`,
        amountCents: inc.amountCents,
        kind: 'income',
        isPaid,
        status: isPaid ? 'paid' : inc.expectedDay < todayDay ? 'overdue' : 'upcoming',
        onMarkPaid: () => markRecurringIncomeReceived(inc),
      });
    }

    for (const exp of recurringExpenses.filter((e) => isRecurringActiveInMonth(e, currentMonth))) {
      const isPaid =
        paidRecurringIds.has(exp.id) ||
        monthTxs.some(
          (t) =>
            (t.type === 'expense' || t.type === 'card_purchase') &&
            t.description.toLowerCase() === exp.name.toLowerCase(),
        );
      items.push({
        id: `exp-${exp.id}`,
        day: exp.dueDay,
        title: exp.name,
        amountCents: exp.amountCents,
        kind: 'expense',
        isPaid,
        status: isPaid ? 'paid' : exp.dueDay < todayDay ? 'overdue' : 'upcoming',
        onMarkPaid: () => markRecurringExpensePaid(exp),
      });
    }

    for (const card of creditCards.filter((c) => !c.isArchived)) {
      const inv = calculateCardInvoiceSummary(card, currentMonth, transactions, cardInvoices);
      if (inv.netInvoiceCents > 0) {
        const isPaid = inv.remainingCents === 0;
        items.push({
          id: `inv-${card.id}`,
          day: card.dueDay,
          title: `Fatura ${card.name}`,
          amountCents: isPaid ? inv.netInvoiceCents : inv.remainingCents,
          kind: 'invoice',
          isPaid,
          status: isPaid ? 'paid' : card.dueDay < todayDay ? 'overdue' : 'upcoming',
          onMarkPaid: () => handlePayInvoice(card, inv.remainingCents),
        });
      }
    }

    for (const debt of debts.filter((d) => d.status !== 'paid' && !d.isPreExistingPaid)) {
      const remaining = Math.max(0, debt.updatedAmountCents - debt.paidAmountCents);
      const parcel = Math.min(remaining, debt.installmentAmountCents || remaining);
      const day = debt.dueDay ?? 15;
      const isPaid = monthTxs.some((t) => t.type === 'debt_payment' && t.debtId === debt.id);
      if (parcel > 0) {
        items.push({
          id: `debt-${debt.id}`,
          day,
          title: `Dívida: ${debt.name}`,
          amountCents: parcel,
          kind: 'debt',
          isPaid,
          status: isPaid ? 'paid' : day < todayDay ? 'overdue' : 'upcoming',
          onMarkPaid: () => handlePayDebtParcel(debt.id, debt.name, parcel, remaining),
        });
      }
    }

    return items.sort((a, b) => a.day - b.day);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    recurringIncomes,
    recurringExpenses,
    creditCards,
    debts,
    transactions,
    cardInvoices,
    monthTxs,
    paidRecurringIds,
    currentMonth,
    todayDay,
  ]);

  const spentByCategoryThisMonth = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of monthTxs) {
      if (t.type === 'expense' || t.type === 'card_purchase') {
        map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amountCents);
      }
    }
    return map;
  }, [monthTxs]);

  const debtSimulations = useMemo(
    () => simulateDebtPayoff(debts, parseMoneyToCents(extraDebtPay), debtStrategy),
    [debts, extraDebtPay, debtStrategy],
  );

  const projections = useMemo(() => {
    const monthlyFixedIncome = recurringIncomes
      .filter((r) => r.isActive && !r.isRestricted)
      .reduce((s, r) => s + r.amountCents, 0);
    const monthlyFixedExpense = recurringExpenses
      .filter((e) => e.isActive)
      .reduce((s, e) => s + e.amountCents, 0);
    const currentSum = calculatePeriodSummary(monthTxs);
    const baseNetMonthly =
      monthlyFixedIncome > 0
        ? monthlyFixedIncome - monthlyFixedExpense
        : currentSum.incomeCents - currentSum.consumptionCents;

    return [
      { label: '30 dias (1 mês)', months: 1 },
      { label: '60 dias (2 meses)', months: 2 },
      { label: '90 dias (3 meses)', months: 3 },
      { label: '6 meses', months: 6 },
      { label: '12 meses', months: 12 },
    ].map((h) => {
      let confirmedCardInstallments = 0;
      for (let i = 1; i <= h.months; i += 1) {
        const mKey = addMonthsToMonthKey(currentMonth, i);
        confirmedCardInstallments += transactions
          .filter(
            (t) =>
              t.type === 'card_purchase' &&
              (t.invoiceMonth === mKey || toMonthKey(t.date) === mKey),
          )
          .reduce((s, t) => s + t.amountCents, 0);
      }
      return {
        label: h.label,
        projectedNetCents: baseNetMonthly * h.months - confirmedCardInstallments,
        confirmedCardInstallments,
      };
    });
  }, [recurringIncomes, recurringExpenses, monthTxs, transactions, currentMonth]);

  const handleExportICS = async () => {
    const ics = generateCalendarICS({
      cards: creditCards,
      debts,
      recurringExpenses,
    });
    await triggerFileDownload(ics, 'faline-vencimentos.ics', 'text/calendar;charset=utf-8;');
  };

  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Planejamento</h1>

      <div className="flex gap-1 overflow-x-auto rounded-xl bg-surface-muted p-1 dark:bg-zinc-900">
        {[
          { id: 'cards', label: 'Cartões' },
          { id: 'recurring', label: 'Recorrências' },
          { id: 'calendar', label: 'Calendário' },
          { id: 'debts', label: 'Dívidas' },
          { id: 'goals_budget', label: 'Metas e Orçamento' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() =>
              setSubTab(
                tab.id as 'cards' | 'recurring' | 'calendar' | 'debts' | 'goals_budget',
              )
            }
            className={`shrink-0 flex-1 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
              subTab === tab.id
                ? 'bg-surface text-faline-deep shadow-xs dark:bg-zinc-800 dark:text-faline-blue'
                : 'text-faline-taupe hover:text-faline-coffee dark:text-zinc-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {celebrationMsg && (
        <Card className="flex items-center justify-between border-status-success bg-status-success/10 p-3.5">
          <div className="flex items-center gap-2 text-sm font-medium text-status-success">
            <PartyPopper className="h-5 w-5" />
            <span>{celebrationMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setCelebrationMsg('')}
            className="text-xs underline"
          >
            Fechar
          </button>
        </Card>
      )}

      {/* ABA CARTÕES */}
      {subTab === 'cards' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-faline-taupe">
              Cadastre cartões de qualquer banco ou múltiplos cartões da mesma instituição.
            </p>
            <Button size="sm" onClick={() => onOpenCardModal(null)}>
              <Plus className="h-4 w-4" />
              Novo cartão
            </Button>
          </div>

          {creditCards.length === 0 ? (
            <EmptyState
              icon={<CardIcon className="h-6 w-6" />}
              title="Nenhum cartão cadastrado"
              description="Adicione seus cartões para acompanhar limite, faturas e compras parceladas sem duplicar consumo."
              action={
                <Button onClick={() => onOpenCardModal(null)}>
                  <Plus className="h-4 w-4" />
                  Cadastrar cartão
                </Button>
              }
            />
          ) : (
            creditCards.map((card) => {
              const inv = calculateCardInvoiceSummary(card, currentMonth, transactions, cardInvoices);
              const used = calculateCardUsedLimit(card, transactions, cardInvoices);
              const available = Math.max(0, card.limitCents - used);
              const nextInv = calculateCardInvoiceSummary(
                card,
                addMonthsToMonthKey(currentMonth, 1),
                transactions,
                cardInvoices,
              );
              const inst = institutions.find((i) => i.id === card.institutionId);

              return (
                <Card
                  key={card.id}
                  className={`space-y-3 ${card.isArchived ? 'opacity-60' : ''}`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-white"
                        style={{ backgroundColor: card.color }}
                      >
                        <CardIcon className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold">
                          {card.name} {card.isArchived && '(Arquivado)'}
                        </p>
                        <p className="text-[11px] text-faline-taupe">
                          {inst?.customName || inst?.name}
                          {card.brand ? ` • ${card.brand}` : ''} • Fecha dia {card.closingDay} •
                          Vence dia {card.dueDay}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-[11px] text-faline-taupe">Fatura atual</span>
                      <p className="text-base font-bold">
                        <CurrencyText cents={inv.remainingCents} />
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-faline-cream/60 p-2.5 text-xs dark:bg-zinc-800">
                    <div>
                      <span className="text-[10px] text-faline-taupe">Limite total</span>
                      <p className="font-semibold">
                        {card.limitCents > 0 ? (
                          <CurrencyText cents={card.limitCents} />
                        ) : (
                          'Não informado'
                        )}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] text-faline-taupe">Disponível</span>
                      <p className="font-semibold text-status-success">
                        {card.limitCents > 0 ? <CurrencyText cents={available} /> : '—'}
                      </p>
                    </div>
                    <div>
                      <span className="text-[10px] text-faline-taupe">Próxima fatura</span>
                      <p className="font-semibold">
                        <CurrencyText cents={nextInv.netInvoiceCents} />
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {inv.remainingCents > 0 ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handlePayInvoice(card, inv.remainingCents)}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        Pagar fatura ({formatCurrencyBRL(inv.remainingCents)})
                      </Button>
                    ) : (
                      <span className="text-xs text-status-success">✓ Fatura em dia</span>
                    )}

                    <div className="flex items-center gap-3 text-xs">
                      <button
                        type="button"
                        onClick={() => onOpenCardModal(card)}
                        className="inline-flex items-center gap-1 text-faline-deep hover:underline dark:text-faline-blue"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          db.creditCards.update(card.id, { isArchived: !card.isArchived })
                        }
                        className="inline-flex items-center gap-1 text-faline-taupe hover:underline"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        {card.isArchived ? 'Reativar' : 'Arquivar'}
                      </button>
                    </div>
                  </div>
                </Card>
              );
            })
          )}
        </div>
      )}

      {/* ABA RECORRÊNCIAS (Seção 14) */}
      {subTab === 'recurring' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-faline-taupe">
              Cadastre salários, aluguel, assinaturas e contas fixas para prever seu saldo livre.
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => openNewRecurring('income')}>
                <Plus className="h-4 w-4" />
                Receita fixa
              </Button>
              <Button size="sm" onClick={() => openNewRecurring('expense')}>
                <Plus className="h-4 w-4" />
                Despesa fixa
              </Button>
            </div>
          </div>

          {recurringIncomes.length === 0 && recurringExpenses.length === 0 ? (
            <EmptyState
              icon={<Repeat className="h-6 w-6" />}
              title="Nenhuma recorrência cadastrada"
              description="Configure seus recebimentos e contas mensais para acompanhar o que já foi pago e o que falta vencer."
            />
          ) : (
            <div className="space-y-4">
              {recurringIncomes.length > 0 && (
                <div className="space-y-2">
                  <h2 className="text-sm font-semibold">Receitas recorrentes</h2>
                  {recurringIncomes.map((inc) => {
                    const isReceived =
                      paidRecurringIds.has(inc.id) ||
                      monthTxs.some(
                        (t) =>
                          t.type === 'income' &&
                          t.description.toLowerCase() === inc.name.toLowerCase(),
                      );
                    return (
                      <Card key={inc.id} className="flex items-center justify-between gap-2 p-3.5">
                        <div>
                          <p className="text-sm font-medium">{inc.name}</p>
                          <p className="text-xs text-faline-taupe">
                            Dia {inc.expectedDay} •{' '}
                            <CurrencyText cents={inc.amountCents} className="text-status-success" />
                            {isReceived ? ' • Recebido neste mês ✓' : ' • Previsto'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {!isReceived && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => markRecurringIncomeReceived(inc)}
                            >
                              Receber
                            </Button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditRecurringIncome(inc)}
                            aria-label={`Editar ${inc.name}`}
                            className="p-1.5 text-faline-taupe hover:text-faline-deep"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Excluir a recorrência "${inc.name}"?`)) {
                                db.recurringIncomes.delete(inc.id);
                              }
                            }}
                            aria-label={`Excluir ${inc.name}`}
                            className="p-1.5 text-faline-taupe hover:text-status-danger"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}

              {recurringExpenses.length > 0 && (
                <div className="space-y-2">
                  <h2 className="text-sm font-semibold">Compromissos e despesas recorrentes</h2>
                  {recurringExpenses.map((exp) => {
                    const isPaid =
                      paidRecurringIds.has(exp.id) ||
                      monthTxs.some(
                        (t) =>
                          (t.type === 'expense' || t.type === 'card_purchase') &&
                          t.description.toLowerCase() === exp.name.toLowerCase(),
                      );
                    return (
                      <Card key={exp.id} className="flex items-center justify-between gap-2 p-3.5">
                        <div>
                          <p className="text-sm font-medium">{exp.name}</p>
                          <p className="text-xs text-faline-taupe">
                            Vence dia {exp.dueDay} • <CurrencyText cents={exp.amountCents} />
                            {exp.isEssential ? ' • Essencial' : ''}
                            {isPaid ? ' • Pago ✓' : ' • Pendente'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {!isPaid && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => markRecurringExpensePaid(exp)}
                            >
                              Pagar
                            </Button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditRecurringExpense(exp)}
                            aria-label={`Editar ${exp.name}`}
                            className="p-1.5 text-faline-taupe hover:text-faline-deep"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Excluir a recorrência "${exp.name}"?`)) {
                                db.recurringExpenses.delete(exp.id);
                              }
                            }}
                            aria-label={`Excluir ${exp.name}`}
                            className="p-1.5 text-faline-taupe hover:text-status-danger"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ABA CALENDÁRIO E PROJEÇÕES (Seção 15) */}
      {subTab === 'calendar' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-1 rounded-xl bg-surface p-1 border border-border-soft dark:border-zinc-800 dark:bg-zinc-900">
              {[
                { id: 'list', label: 'Vencimentos' },
                { id: 'weekly', label: '7 dias' },
                { id: 'monthly', label: 'Mensal' },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setCalendarView(v.id as 'list' | 'weekly' | 'monthly')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                    calendarView === v.id
                      ? 'bg-faline-deep text-white'
                      : 'text-faline-taupe'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>

            <Button size="sm" variant="secondary" onClick={handleExportICS}>
              <Download className="h-4 w-4" />
              Exportar .ICS
            </Button>
          </div>

          {calendarView === 'monthly' && (
            <Card className="p-3.5">
              <h3 className="mb-2.5 text-sm font-semibold capitalize">
                {formatMonthYearBR(currentMonth)}
              </h3>
              <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
                {Array.from({ length: daysInMonth }, (_, idx) => {
                  const d = idx + 1;
                  const dayEvents = calendarItems.filter((it) => it.day === d);
                  const hasOverdue = dayEvents.some((it) => it.status === 'overdue');
                  const hasIncome = dayEvents.some((it) => it.kind === 'income');
                  const hasExpense = dayEvents.some((it) => it.kind !== 'income');
                  return (
                    <div
                      key={d}
                      className={`flex flex-col items-center justify-center rounded-xl border py-2 ${
                        d === todayDay
                          ? 'border-faline-deep bg-faline-blue/20 font-bold'
                          : 'border-border-soft/60 bg-faline-cream/30 dark:border-zinc-800 dark:bg-zinc-800/50'
                      }`}
                    >
                      <span>{d}</span>
                      <div className="mt-1 flex gap-0.5 h-1.5">
                        {hasOverdue && (
                          <span className="h-1.5 w-1.5 rounded-full bg-status-danger" />
                        )}
                        {!hasOverdue && hasExpense && (
                          <span className="h-1.5 w-1.5 rounded-full bg-faline-deep" />
                        )}
                        {hasIncome && (
                          <span className="h-1.5 w-1.5 rounded-full bg-status-success" />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {(calendarView === 'list' || calendarView === 'weekly') && (
            <div className="space-y-3">
              {calendarItems.length === 0 ? (
                <EmptyState
                  icon={<Calendar className="h-6 w-6" />}
                  title="Sem compromissos neste período"
                  description="Cadastre recorrências, cartões ou dívidas para visualizar seu calendário financeiro."
                />
              ) : (
                (['overdue', 'upcoming', 'paid'] as const).map((group) => {
                  const groupItems = calendarItems.filter((it) => {
                    if (it.status !== group) return false;
                    if (calendarView === 'weekly') {
                      return it.day >= todayDay - 1 && it.day <= todayDay + 7;
                    }
                    return true;
                  });
                  if (groupItems.length === 0) return null;

                  const groupTitle =
                    group === 'overdue'
                      ? 'Em atraso / pendentes de confirmação'
                      : group === 'upcoming'
                        ? calendarView === 'weekly'
                          ? 'Próximos 7 dias'
                          : 'Próximos vencimentos do mês'
                        : 'Já pagos ou recebidos';

                  return (
                    <Card key={group} className="space-y-2 p-3.5">
                      <h3
                        className={`text-xs font-semibold ${
                          group === 'overdue'
                            ? 'text-status-danger'
                            : group === 'paid'
                              ? 'text-status-success'
                              : 'text-faline-deep dark:text-faline-blue'
                        }`}
                      >
                        {groupTitle}
                      </h3>
                      {groupItems.map((it) => (
                        <div
                          key={it.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-faline-cream/60 px-3 py-2 text-xs dark:bg-zinc-800"
                        >
                          <div>
                            <p className="font-medium">
                              Dia {String(it.day).padStart(2, '0')} • {it.title}
                            </p>
                            <CurrencyText
                              cents={it.amountCents}
                              className={
                                it.kind === 'income' ? 'text-status-success font-semibold' : ''
                              }
                            />
                          </div>
                          {!it.isPaid && it.onMarkPaid && (
                            <Button size="sm" variant="secondary" onClick={it.onMarkPaid}>
                              {it.kind === 'income' ? 'Confirmar' : 'Marcar pago'}
                            </Button>
                          )}
                        </div>
                      ))}
                    </Card>
                  );
                })
              )}
            </div>
          )}

          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-faline-deep dark:text-faline-blue" />
              <h3 className="text-sm font-semibold">Projeções financeiras</h3>
            </div>
            <div className="space-y-2">
              {projections.map((p) => (
                <div
                  key={p.label}
                  className="flex items-center justify-between rounded-xl bg-faline-cream/60 px-3 py-2.5 text-xs dark:bg-zinc-800"
                >
                  <div>
                    <p className="font-medium">{p.label}</p>
                    <p className="text-[11px] text-faline-taupe">
                      Parcelas futuras no cartão:{' '}
                      <CurrencyText cents={p.confirmedCardInstallments} />
                    </p>
                  </div>
                  <CurrencyText
                    cents={p.projectedNetCents}
                    showSign
                    className={`font-semibold ${
                      p.projectedNetCents >= 0 ? 'text-status-success' : 'text-status-danger'
                    }`}
                  />
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* ABA DÍVIDAS */}
      {subTab === 'debts' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Acompanhamento de dívidas</h2>
            <Button size="sm" onClick={() => setDebtModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Cadastrar dívida
            </Button>
          </div>

          {debts.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-6 w-6" />}
              title="Nenhuma dívida cadastrada"
              description="Cadastre dívidas atuais ou conquistas já quitadas para acompanhar sua evolução."
            />
          ) : (
            <div className="space-y-3">
              {debts.map((debt) => {
                const remaining = Math.max(0, debt.updatedAmountCents - debt.paidAmountCents);
                const pct =
                  debt.updatedAmountCents > 0
                    ? Math.min(
                        100,
                        Math.round((debt.paidAmountCents / debt.updatedAmountCents) * 100),
                      )
                    : 100;
                const parcelToPay = Math.min(remaining, debt.installmentAmountCents || remaining);

                return (
                  <Card key={debt.id} className="space-y-2.5">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-sm font-semibold">{debt.name}</p>
                        <p className="text-xs text-faline-taupe">
                          {debt.creditor} •{' '}
                          {debt.status === 'paid'
                            ? 'Quitada'
                            : `Restante: ${formatCurrencyBRL(remaining)}`}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          debt.status === 'paid'
                            ? 'bg-status-success/15 text-status-success'
                            : 'bg-faline-blue/20 text-faline-deep dark:text-faline-blue'
                        }`}
                      >
                        {pct}% pago
                      </span>
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted dark:bg-zinc-800">
                      <div
                        className={`h-full rounded-full transition-all ${
                          debt.status === 'paid' ? 'bg-status-success' : 'bg-faline-deep'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {debt.status !== 'paid' && remaining > 0 && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          handlePayDebtParcel(debt.id, debt.name, parcelToPay, remaining)
                        }
                        className="w-full"
                      >
                        Registrar pagamento ({formatCurrencyBRL(parcelToPay)})
                      </Button>
                    )}
                  </Card>
                );
              })}
            </div>
          )}

          {debts.some((d) => d.status !== 'paid') && (
            <Card className="space-y-3">
              <h3 className="text-sm font-semibold">Simulador de quitação</h3>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-faline-taupe">
                    Aporte extra mensal (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={extraDebtPay}
                    onChange={(e) => setExtraDebtPay(e.target.value)}
                    className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-faline-taupe">Estratégia</label>
                  <select
                    value={debtStrategy}
                    onChange={(e) =>
                      setDebtStrategy(e.target.value as 'highest_interest' | 'smallest_balance')
                    }
                    className="w-full rounded-xl border border-border-soft bg-surface px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  >
                    <option value="highest_interest">Maiores juros primeiro</option>
                    <option value="smallest_balance">Menor saldo (bola de neve)</option>
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                {debtSimulations.map((sim) => (
                  <div
                    key={sim.debtName}
                    className="rounded-xl bg-faline-cream/60 p-2.5 text-xs dark:bg-zinc-800"
                  >
                    <div className="flex justify-between font-medium">
                      <span>{sim.debtName}</span>
                      <span>
                        {sim.monthsWithExtra !== null
                          ? `${sim.monthsWithExtra} meses (${sim.monthsSaved} meses a menos)`
                          : 'Prazo indefinido'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-faline-taupe">{sim.note}</p>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* ABA METAS E ORÇAMENTO */}
      {subTab === 'goals_budget' && (
        <div className="space-y-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Metas financeiras</h2>
              <Button size="sm" onClick={() => setGoalModalOpen(true)}>
                <Plus className="h-4 w-4" />
                Nova meta
              </Button>
            </div>
            {goals.length === 0 ? (
              <EmptyState
                icon={<Target className="h-6 w-6" />}
                title="Sem metas cadastradas"
                description="Crie objetivos personalizados. Valores reservados não são contabilizados como despesa."
              />
            ) : (
              goals.map((goal) => {
                const pct = Math.min(
                  100,
                  Math.round(
                    (goal.currentAmountCents / Math.max(1, goal.targetAmountCents)) * 100,
                  ),
                );
                return (
                  <Card key={goal.id} className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-semibold">{goal.name}</p>
                        <p className="text-xs text-faline-taupe">
                          <CurrencyText cents={goal.currentAmountCents} /> de{' '}
                          <CurrencyText cents={goal.targetAmountCents} />
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-faline-deep dark:text-faline-blue">
                        {pct}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-faline-blue transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => {
                          const raw = window.prompt('Valor do aporte (R$):', '100,00');
                          if (!raw) return;
                          const cents = parseMoneyToCents(raw);
                          if (cents > 0) {
                            recordGoalContribution({
                              goalId: goal.id,
                              type: 'deposit',
                              amountCents: cents,
                              date: toISODate(),
                            });
                          }
                        }}
                      >
                        + Aportar
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          const raw = window.prompt('Valor da retirada (R$):', '50,00');
                          if (!raw) return;
                          const cents = parseMoneyToCents(raw);
                          if (cents > 0) {
                            recordGoalContribution({
                              goalId: goal.id,
                              type: 'withdraw',
                              amountCents: cents,
                              date: toISODate(),
                            });
                          }
                        }}
                      >
                        Retirar
                      </Button>
                    </div>
                  </Card>
                );
              })
            )}
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">
                Orçamento de {formatMonthYearBR(currentMonth)}
              </h2>
              <Button size="sm" variant="secondary" onClick={() => setBudgetModalOpen(true)}>
                <Plus className="h-4 w-4" />
                Definir limite
              </Button>
            </div>
            {budgets
              .filter((b) => b.month === currentMonth)
              .map((b) => {
                const cat = categories.find((c) => c.id === b.categoryId);
                const spent = spentByCategoryThisMonth.get(b.categoryId) ?? 0;
                const pct = Math.round((spent / Math.max(1, b.limitCents)) * 100);
                return (
                  <Card key={b.id} className="space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">{cat?.name ?? 'Categoria'}</span>
                      <span className="text-xs">
                        <CurrencyText cents={spent} /> / <CurrencyText cents={b.limitCents} /> (
                        {pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted dark:bg-zinc-800">
                      <div
                        className={`h-full rounded-full ${
                          pct >= 100
                            ? 'bg-status-danger'
                            : pct >= 75
                              ? 'bg-status-warning'
                              : 'bg-faline-deep'
                        }`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </Card>
                );
              })}
          </div>
        </div>
      )}

      {/* Modal Recorrência (Seção 14) */}
      <Modal
        open={recModalOpen}
        onClose={() => setRecModalOpen(false)}
        title={
          editingRecId
            ? 'Editar série recorrente'
            : recKind === 'income'
              ? 'Nova receita recorrente'
              : 'Novo compromisso recorrente'
        }
      >
        <form onSubmit={handleSaveRecurring} className="space-y-3">
          {editingRecId && (
            <div className="rounded-xl bg-faline-blue/15 p-2.5 text-xs">
              <label className="mb-1 block font-semibold text-faline-deep dark:text-faline-blue">
                Aplicar alteração em:
              </label>
              <select
                value={recEditScope}
                onChange={(e) =>
                  setRecEditScope(e.target.value as 'single' | 'future' | 'series')
                }
                className="w-full rounded-lg border border-border-soft bg-surface px-2.5 py-1.5 dark:border-zinc-700 dark:bg-zinc-900"
              >
                <option value="single">Apenas a ocorrência deste mês</option>
                <option value="future">A ocorrência atual e as futuras</option>
                <option value="series">Toda a série (incluindo lançamentos vinculados)</option>
              </select>
            </div>
          )}

          <input
            type="text"
            required
            value={recName}
            onChange={(e) => setRecName(e.target.value)}
            placeholder={
              recKind === 'income'
                ? 'Descrição (ex: Salário, Aluguel recebido)'
                : 'Descrição (ex: Aluguel, Internet, Faculdade)'
            }
            className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
          />

          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              inputMode="decimal"
              required
              value={recAmount}
              onChange={(e) => setRecAmount(e.target.value)}
              placeholder="Valor R$"
              className="rounded-xl border border-border-soft bg-surface px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
            <input
              type="number"
              min={1}
              max={31}
              value={recDay}
              onChange={(e) => setRecDay(e.target.value)}
              placeholder="Dia"
              title="Dia do mês"
              className="rounded-xl border border-border-soft bg-surface px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
            <select
              value={recFreq}
              onChange={(e) => setRecFreq(e.target.value as 'monthly' | 'weekly' | 'yearly')}
              className="rounded-xl border border-border-soft bg-surface px-2 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
            >
              <option value="monthly">Mensal</option>
              <option value="weekly">Semanal</option>
              <option value="yearly">Anual</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] text-faline-taupe">Categoria</label>
              <select
                value={recCatId}
                onChange={(e) => setRecCatId(e.target.value)}
                className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              >
                {categories
                  .filter((c) => !c.isArchived && c.kind === recKind)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-faline-taupe">Conta vinculada</label>
              <select
                value={recAccountId}
                onChange={(e) => setRecAccountId(e.target.value)}
                className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              >
                <option value="">Padrão</option>
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] text-faline-taupe">Início</label>
              <input
                type="date"
                value={recStartDate}
                onChange={(e) => setRecStartDate(e.target.value)}
                className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-faline-taupe">
                Término (opcional)
              </label>
              <input
                type="date"
                value={recEndDate}
                onChange={(e) => setRecEndDate(e.target.value)}
                className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>
          </div>

          <input
            type="text"
            value={recAdjustmentNotes}
            onChange={(e) => setRecAdjustmentNotes(e.target.value)}
            placeholder="Observação de reajuste (ex: IGPM em maio)"
            className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
          />

          {recKind === 'expense' && (
            <label className="flex items-center gap-2 text-xs text-faline-taupe">
              <input
                type="checkbox"
                checked={recEssential}
                onChange={(e) => setRecEssential(e.target.checked)}
              />
              Despesa essencial
            </label>
          )}

          <Button type="submit" className="w-full">
            Salvar recorrência
          </Button>
        </form>
      </Modal>

      {/* Modal Dívida */}
      <Modal open={debtModalOpen} onClose={() => setDebtModalOpen(false)} title="Cadastrar dívida">
        <form onSubmit={handleCreateDebt} className="space-y-3">
          <input
            type="text"
            required
            value={debtName}
            onChange={(e) => setDebtName(e.target.value)}
            placeholder="Nome da dívida (ex: Empréstimo, Acordo cartão)"
            className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
          />
          <input
            type="text"
            value={debtCreditor}
            onChange={(e) => setDebtCreditor(e.target.value)}
            placeholder="Credor / Instituição"
            className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              inputMode="decimal"
              required
              value={debtAmount}
              onChange={(e) => setDebtAmount(e.target.value)}
              placeholder="Total (R$)"
              className="rounded-xl border border-border-soft bg-surface px-3 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
            <input
              type="text"
              inputMode="decimal"
              value={debtParcel}
              onChange={(e) => setDebtParcel(e.target.value)}
              placeholder="Parcela"
              className="rounded-xl border border-border-soft bg-surface px-3 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
            <input
              type="number"
              min={1}
              max={31}
              value={debtDueDay}
              onChange={(e) => setDebtDueDay(e.target.value)}
              placeholder="Dia venc."
              className="rounded-xl border border-border-soft bg-surface px-3 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
          <input
            type="text"
            inputMode="decimal"
            value={debtInterest}
            onChange={(e) => setDebtInterest(e.target.value)}
            placeholder="Taxa de juros % ao mês (opcional)"
            className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
          />
          <label className="flex items-center gap-2 text-xs text-faline-taupe">
            <input
              type="checkbox"
              checked={debtPrePaid}
              onChange={(e) => setDebtPrePaid(e.target.checked)}
            />
            Já foi quitada anteriormente (registrar conquista)
          </label>
          <Button type="submit" className="w-full">
            Salvar dívida
          </Button>
        </form>
      </Modal>

      {/* Modal Meta */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title="Nova meta financeira"
      >
        <form onSubmit={handleCreateGoal} className="space-y-3">
          <input
            type="text"
            required
            value={goalName}
            onChange={(e) => setGoalName(e.target.value)}
            placeholder="Nome da meta (ex: Reserva de emergência)"
            className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
          />
          <input
            type="text"
            inputMode="decimal"
            required
            value={goalTarget}
            onChange={(e) => setGoalTarget(e.target.value)}
            placeholder="Valor desejado (R$)"
            className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
          />
          <input
            type="text"
            inputMode="decimal"
            value={goalMonthly}
            onChange={(e) => setGoalMonthly(e.target.value)}
            placeholder="Contribuição mensal planejada (opcional)"
            className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
          />
          <Button type="submit" className="w-full">
            Criar meta
          </Button>
        </form>
      </Modal>

      {/* Modal Orçamento */}
      <Modal
        open={budgetModalOpen}
        onClose={() => setBudgetModalOpen(false)}
        title="Definir orçamento mensal"
      >
        <form onSubmit={handleSaveBudget} className="space-y-3">
          <select
            value={budgetCatId}
            onChange={(e) => setBudgetCatId(e.target.value)}
            className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
          >
            {categories
              .filter((c) => !c.isArchived && c.kind === 'expense')
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
          <input
            type="text"
            inputMode="decimal"
            required
            value={budgetLimit}
            onChange={(e) => setBudgetLimit(e.target.value)}
            placeholder="Limite mensal (R$)"
            className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
          />
          <Button type="submit" className="w-full">
            Salvar orçamento
          </Button>
        </form>
      </Modal>
    </div>
  );
}
