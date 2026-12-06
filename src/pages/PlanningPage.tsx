import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  CreditCard as CardIcon,
  Download,
  PartyPopper,
  Plus,
  Target,
  TrendingUp,
} from 'lucide-react';
import { db } from '../db/database';
import { useFaline } from '../context/FalineContext';
import {
  calculateCardInvoiceSummary,
  calculateCardUsedLimit,
  calculatePeriodSummary,
} from '../services/financeEngine';
import { generateCalendarICS, triggerFileDownload } from '../services/exportService';
import { simulateDebtPayoff } from '../services/simulatorService';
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

export function PlanningPage() {
  const {
    accounts,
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
    recordDebtPayment,
    recordGoalContribution,
  } = useFaline();

  const [subTab, setSubTab] = useState<'cards' | 'debts' | 'goals_budget' | 'projections'>('cards');
  const currentMonth = toMonthKey(new Date());

  // Modais
  const [debtModalOpen, setDebtModalOpen] = useState(false);
  const [debtName, setDebtName] = useState('');
  const [debtCreditor, setDebtCreditor] = useState('');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtParcel, setDebtParcel] = useState('');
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

  const handlePayInvoice = async (cardId: string, cardName: string, amountCents: number) => {
    const accId = accounts.find((a) => !a.isArchived)?.id;
    if (!accId || amountCents <= 0) return;
    await createTransaction({
      type: 'invoice_payment',
      amountCents,
      date: toISODate(),
      description: `Pagamento fatura ${cardName}`,
      categoryId: 'cat-outros',
      accountId: accId,
      cardId,
      invoiceMonth: currentMonth,
      status: 'confirmed',
      recurrence: 'none',
      origin: 'manual',
    });
  };

  const handleCreateDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseMoneyToCents(debtAmount);
    if (!debtName.trim() || amountCents <= 0) return;
    const now = new Date().toISOString();
    await db.debts.add({
      id: generateId(),
      name: debtName.trim(),
      creditor: debtCreditor.trim() || 'Credor não informado',
      originalAmountCents: amountCents,
      updatedAmountCents: amountCents,
      paidAmountCents: debtPrePaid ? amountCents : 0,
      monthlyInterestRate: debtInterest ? Number.parseFloat(debtInterest.replace(',', '.')) : undefined,
      installmentAmountCents: parseMoneyToCents(debtParcel) || undefined,
      priority: 'medium',
      status: debtPrePaid ? 'paid' : 'pending',
      isPreExistingPaid: debtPrePaid,
      createdAt: now,
      updatedAt: now,
    });
    setDebtName('');
    setDebtCreditor('');
    setDebtAmount('');
    setDebtParcel('');
    setDebtInterest('');
    setDebtPrePaid(false);
    setDebtModalOpen(false);
  };

  const handlePayDebtParcel = async (debtId: string, debtNameLabel: string, amountCents: number, remainingCents: number) => {
    if (amountCents <= 0) return;
    await recordDebtPayment({
      debtId,
      amountCents,
      date: toISODate(),
      accountId: accounts.find((a) => !a.isArchived)?.id,
    });
    if (amountCents >= remainingCents) {
      setCelebrationMsg(`Parabéns! Você quitou "${debtNameLabel}"!`);
    }
  };

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetCents = parseMoneyToCents(goalTarget);
    if (!goalName.trim() || targetCents <= 0) return;
    const now = new Date().toISOString();
    await db.goals.add({
      id: generateId(),
      name: goalName.trim(),
      targetAmountCents: targetCents,
      currentAmountCents: 0,
      startDate: toISODate(),
      monthlyContributionCents: parseMoneyToCents(goalMonthly),
      priority: 'medium',
      isCompleted: false,
      createdAt: now,
      updatedAt: now,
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
    const now = new Date().toISOString();
    if (existing) {
      await db.budgets.update(existing.id, { limitCents, updatedAt: now });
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
        updatedAt: now,
      });
    }
    setBudgetLimit('');
    setBudgetModalOpen(false);
  };

  const spentByCategoryThisMonth = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of transactions) {
      if (toMonthKey(t.date) === currentMonth && (t.type === 'expense' || t.type === 'card_purchase')) {
        map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amountCents);
      }
    }
    return map;
  }, [transactions, currentMonth]);

  const debtSimulations = useMemo(
    () => simulateDebtPayoff(debts, parseMoneyToCents(extraDebtPay), debtStrategy),
    [debts, extraDebtPay, debtStrategy],
  );

  // Projeções 30/60/90 dias, 6 e 12 meses
  const projections = useMemo(() => {
    const monthlyFixedIncome = recurringIncomes
      .filter((r) => r.isActive && !r.isRestricted)
      .reduce((s, r) => s + r.amountCents, 0);
    const monthlyFixedExpense = recurringExpenses
      .filter((e) => e.isActive)
      .reduce((s, e) => s + e.amountCents, 0);
    const currentSum = calculatePeriodSummary(
      transactions.filter((t) => toMonthKey(t.date) === currentMonth),
    );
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
      // Soma parcelas futuras confirmadas nos próximos meses
      let confirmedCardInstallments = 0;
      for (let i = 1; i <= h.months; i += 1) {
        const mKey = addMonthsToMonthKey(currentMonth, i);
        confirmedCardInstallments += transactions
          .filter((t) => t.type === 'card_purchase' && (t.invoiceMonth === mKey || toMonthKey(t.date) === mKey))
          .reduce((s, t) => s + t.amountCents, 0);
      }
      return {
        label: h.label,
        projectedNetCents: baseNetMonthly * h.months - confirmedCardInstallments,
        confirmedCardInstallments,
      };
    });
  }, [recurringIncomes, recurringExpenses, transactions, currentMonth]);

  const handleExportICS = () => {
    const ics = generateCalendarICS({
      cards: creditCards,
      debts,
      recurringExpenses,
    });
    triggerFileDownload(ics, 'faline-vencimentos.ics', 'text/calendar;charset=utf-8;');
  };

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Planejamento</h1>

      <div className="flex gap-1.5 overflow-x-auto rounded-xl bg-surface-muted p-1 dark:bg-zinc-900">
        {[
          { id: 'cards', label: 'Cartões' },
          { id: 'debts', label: 'Dívidas' },
          { id: 'goals_budget', label: 'Metas e Orçamento' },
          { id: 'projections', label: 'Calendário e Projeções' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() =>
              setSubTab(tab.id as 'cards' | 'debts' | 'goals_budget' | 'projections')
            }
            className={`shrink-0 flex-1 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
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

      {subTab === 'cards' && (
        <div className="space-y-3">
          {creditCards
            .filter((c) => !c.isArchived)
            .map((card) => {
              const inv = calculateCardInvoiceSummary(card, currentMonth, transactions, cardInvoices);
              const used = calculateCardUsedLimit(card, transactions, cardInvoices);
              const available = Math.max(0, card.limitCents - used);
              const nextInv = calculateCardInvoiceSummary(
                card,
                addMonthsToMonthKey(currentMonth, 1),
                transactions,
                cardInvoices,
              );

              return (
                <Card key={card.id} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-faline-blue/20 text-faline-deep">
                        <CardIcon className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-sm font-semibold">{card.name}</p>
                        <p className="text-[11px] text-faline-taupe">
                          Fecha dia {card.closingDay} • Vence dia {card.dueDay}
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
                        {card.limitCents > 0 ? <CurrencyText cents={card.limitCents} /> : 'Não informado'}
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

                  {inv.remainingCents > 0 && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handlePayInvoice(card.id, card.name, inv.remainingCents)}
                      className="w-full"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Registrar pagamento da fatura ({formatCurrencyBRL(inv.remainingCents)})
                    </Button>
                  )}
                </Card>
              );
            })}
        </div>
      )}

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
              description="Cadastre dívidas atuais ou até dívidas já quitadas para acompanhar sua evolução."
            />
          ) : (
            <div className="space-y-3">
              {debts.map((debt) => {
                const remaining = Math.max(0, debt.updatedAmountCents - debt.paidAmountCents);
                const pct =
                  debt.updatedAmountCents > 0
                    ? Math.min(100, Math.round((debt.paidAmountCents / debt.updatedAmountCents) * 100))
                    : 100;
                const parcelToPay = Math.min(
                  remaining,
                  debt.installmentAmountCents || remaining,
                );

                return (
                  <Card key={debt.id} className="space-y-2.5">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-sm font-semibold">{debt.name}</p>
                        <p className="text-xs text-faline-taupe">
                          {debt.creditor} •{' '}
                          {debt.status === 'paid' ? 'Quitada' : `Restante: ${formatCurrencyBRL(remaining)}`}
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

      {subTab === 'goals_budget' && (
        <div className="space-y-5">
          {/* Metas */}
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
                description="Crie reservas de emergência, viagens ou objetivos pessoais. Valores reservados não contam como despesa."
              />
            ) : (
              goals.map((goal) => {
                const pct = Math.min(
                  100,
                  Math.round((goal.currentAmountCents / Math.max(1, goal.targetAmountCents)) * 100),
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

          {/* Orçamento mensal */}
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
                        <CurrencyText cents={spent} /> / <CurrencyText cents={b.limitCents} /> ({pct}%)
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

      {subTab === 'projections' && (
        <div className="space-y-4">
          <Card className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Calendar className="h-5 w-5 text-faline-deep dark:text-faline-blue" />
              <div>
                <p className="text-sm font-semibold">Calendário no iPhone (ICS)</p>
                <p className="text-xs text-faline-taupe">
                  Exporte vencimentos de faturas e dívidas para o app Calendário do iOS.
                </p>
              </div>
            </div>
            <Button size="sm" variant="secondary" onClick={handleExportICS}>
              <Download className="h-4 w-4" />
              .ICS
            </Button>
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-faline-deep dark:text-faline-blue" />
              <h3 className="text-sm font-semibold">Projeções financeiras</h3>
            </div>
            <p className="text-xs text-faline-taupe">
              Baseadas nas receitas/despesas recorrentes informadas e parcelas futuras já lançadas
              (estimativa).
            </p>
            <div className="space-y-2">
              {projections.map((p) => (
                <div
                  key={p.label}
                  className="flex items-center justify-between rounded-xl bg-faline-cream/60 px-3 py-2.5 text-xs dark:bg-zinc-800"
                >
                  <div>
                    <p className="font-medium">{p.label}</p>
                    <p className="text-[11px] text-faline-taupe">
                      Parcelas confirmadas: <CurrencyText cents={p.confirmedCardInstallments} />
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
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              inputMode="decimal"
              required
              value={debtAmount}
              onChange={(e) => setDebtAmount(e.target.value)}
              placeholder="Valor total (R$)"
              className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
            />
            <input
              type="text"
              inputMode="decimal"
              value={debtParcel}
              onChange={(e) => setDebtParcel(e.target.value)}
              placeholder="Valor da parcela (opcional)"
              className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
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
      <Modal open={goalModalOpen} onClose={() => setGoalModalOpen(false)} title="Nova meta financeira">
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
      <Modal open={budgetModalOpen} onClose={() => setBudgetModalOpen(false)} title="Definir orçamento mensal">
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
