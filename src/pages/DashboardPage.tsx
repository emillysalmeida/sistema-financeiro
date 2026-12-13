import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  CreditCard as CardIcon,
  Eye,
  EyeOff,
  Landmark,
  Lightbulb,
  PiggyBank,
  Plus,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useFaline } from '../context/FalineContext';
import { DEFAULT_DASHBOARD_WIDGETS } from '../db/seed';
import {
  calculateAccountSummary,
  calculateCardInvoiceSummary,
  calculateConsolidatedBalance,
  calculatePeriodSummary,
  calculateSafeToSpend,
  isRecurringActiveInMonth,
} from '../services/financeEngine';
import { generateInsightsAndAlerts } from '../services/insightsService';
import type { DashboardWidgetConfig, DashboardWidgetId } from '../types/finance';
import {
  addMonthsToMonthKey,
  formatCurrencyBRL,
  formatMonthYearBR,
  toMonthKey,
} from '../utils/formatters';
import { Button, Card, CurrencyText, EmptyState, Modal } from '../components/ui/Primitives';

const WIDGET_LABELS: Record<DashboardWidgetId, string> = {
  consolidated_balance: 'Saldo consolidado',
  safe_to_spend: 'Quanto realmente posso gastar?',
  income_expense: 'Resumo de receitas e despesas',
  account_balances: 'Saldo por conta bancária',
  upcoming_dues: 'Próximos vencimentos recorrentes',
  invoices: 'Faturas de cartões',
  debts: 'Resumo de dívidas',
  goals: 'Metas financeiras',
  budgets: 'Orçamento do mês',
  insights: 'Recomendações da Faline Insights',
  category_chart: 'Gráfico de gastos por categoria',
  evolution_chart: 'Gráfico de evolução financeira',
};

export function DashboardPage({
  onOpenQuickAction,
  onOpenNewAccount,
}: {
  onOpenQuickAction: () => void;
  onOpenNewAccount: () => void;
}) {
  const {
    profile,
    settings,
    institutions,
    accounts,
    creditCards,
    cardInvoices,
    transactions,
    transfers,
    categories,
    debts,
    goals,
    budgets,
    insightsFeedback,
    recurringIncomes,
    recurringExpenses,
    toggleHideValues,
    updateDashboardWidgets,
    resetDashboardWidgets,
    setActiveTab,
  } = useFaline();

  const currentMonth = toMonthKey(new Date());
  const [periodFilter, setPeriodFilter] = useState<'current' | 'previous' | 'all'>('current');
  const [institutionFilter, setInstitutionFilter] = useState<string>('all');
  const [entityFilter, setEntityFilter] = useState<string>('all');
  const [showMemory, setShowMemory] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const widgets: DashboardWidgetConfig[] = useMemo(() => {
    const saved = settings?.dashboardWidgets;
    if (!saved || saved.length === 0) return DEFAULT_DASHBOARD_WIDGETS;
    const existingIds = new Set(saved.map((w) => w.id));
    const missing = DEFAULT_DASHBOARD_WIDGETS.filter((w) => !existingIds.has(w.id));
    return [...saved, ...missing];
  }, [settings?.dashboardWidgets]);

  const selectedMonth =
    periodFilter === 'current'
      ? currentMonth
      : periodFilter === 'previous'
        ? addMonthsToMonthKey(currentMonth, -1)
        : null;

  const activeAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          !a.isArchived &&
          (institutionFilter === 'all' || a.institutionId === institutionFilter),
      ),
    [accounts, institutionFilter],
  );

  const activeCards = useMemo(
    () =>
      creditCards.filter(
        (c) =>
          !c.isArchived &&
          (institutionFilter === 'all' || c.institutionId === institutionFilter),
      ),
    [creditCards, institutionFilter],
  );

  const filteredTransactions = useMemo(() => {
    const allowedAccIds = new Set(activeAccounts.map((a) => a.id));
    const allowedCardIds = new Set(activeCards.map((c) => c.id));

    return transactions.filter((t) => {
      if (selectedMonth && toMonthKey(t.date) !== selectedMonth) return false;
      if (institutionFilter !== 'all') {
        const matchesInstAcc = t.accountId ? allowedAccIds.has(t.accountId) : false;
        const matchesInstCard = t.cardId ? allowedCardIds.has(t.cardId) : false;
        if (!matchesInstAcc && !matchesInstCard) return false;
      }
      if (entityFilter !== 'all') {
        if (entityFilter.startsWith('card:')) {
          if (t.cardId !== entityFilter.replace('card:', '')) return false;
        } else if (t.accountId !== entityFilter) {
          return false;
        }
      }
      return true;
    });
  }, [transactions, selectedMonth, institutionFilter, entityFilter, activeAccounts, activeCards]);

  const consolidatedBalance = useMemo(
    () => calculateConsolidatedBalance(activeAccounts, transactions, transfers, false),
    [activeAccounts, transactions, transfers],
  );

  const periodSummary = useMemo(
    () => calculatePeriodSummary(filteredTransactions),
    [filteredTransactions],
  );

  const safeToSpend = useMemo(
    () =>
      calculateSafeToSpend({
        profile,
        accounts: activeAccounts,
        transactions,
        transfers,
        cards: activeCards,
        invoices: cardInvoices,
        debts,
        goals,
        recurringIncomes,
        recurringExpenses,
      }),
    [
      profile,
      activeAccounts,
      transactions,
      transfers,
      activeCards,
      cardInvoices,
      debts,
      goals,
      recurringIncomes,
      recurringExpenses,
    ],
  );

  const insights = useMemo(
    () =>
      generateInsightsAndAlerts({
        profile,
        transactions,
        accounts,
        institutions,
        transfers,
        cards: creditCards,
        invoices: cardInvoices,
        categories,
        debts,
        budgets,
        recurringIncomes,
        recurringExpenses,
        feedbacks: insightsFeedback,
        currentMonth,
      }),
    [
      profile,
      transactions,
      accounts,
      institutions,
      transfers,
      creditCards,
      cardInvoices,
      categories,
      debts,
      budgets,
      recurringIncomes,
      recurringExpenses,
      insightsFeedback,
      currentMonth,
    ],
  );

  const debtTotals = useMemo(() => {
    const pending = debts
      .filter((d) => d.status !== 'paid' && !d.isPreExistingPaid)
      .reduce((s, d) => s + Math.max(0, d.updatedAmountCents - d.paidAmountCents), 0);
    const paid = debts.reduce((s, d) => s + d.paidAmountCents, 0);
    return { pending, paid };
  }, [debts]);

  const goalReserved = useMemo(
    () => goals.filter((g) => !g.isCompleted).reduce((s, g) => s + g.currentAmountCents, 0),
    [goals],
  );

  const categoryChartData = useMemo(() => {
    const catMap = new Map(categories.map((c) => [c.id, c]));
    const totals = new Map<string, number>();
    for (const tx of filteredTransactions) {
      if (tx.type === 'expense' || tx.type === 'card_purchase') {
        totals.set(tx.categoryId, (totals.get(tx.categoryId) ?? 0) + tx.amountCents);
      }
    }
    return Array.from(totals.entries())
      .map(([catId, cents]) => ({
        name: catMap.get(catId)?.name ?? 'Outros',
        value: Number((cents / 100).toFixed(2)),
        color: catMap.get(catId)?.color ?? '#91BBD4',
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [filteredTransactions, categories]);

  const monthlyEvolutionData = useMemo(() => {
    const months = [-3, -2, -1, 0].map((offset) => addMonthsToMonthKey(currentMonth, offset));
    return months.map((m) => {
      const txs = transactions.filter((t) => toMonthKey(t.date) === m);
      const sum = calculatePeriodSummary(txs);
      return {
        month: m.slice(5, 7) + '/' + m.slice(2, 4),
        Receitas: Number((sum.incomeCents / 100).toFixed(2)),
        Consumo: Number((sum.consumptionCents / 100).toFixed(2)),
      };
    });
  }, [transactions, currentMonth]);

  // Instituições que realmente têm contas ou cartões cadastrados na instalação
  const usedInstitutions = useMemo(() => {
    const usedIds = new Set([
      ...accounts.filter((a) => !a.isArchived).map((a) => a.institutionId),
      ...creditCards.filter((c) => !c.isArchived).map((c) => c.institutionId),
    ]);
    return institutions.filter((i) => usedIds.has(i.id));
  }, [institutions, accounts, creditCards]);

  const toggleWidget = async (id: DashboardWidgetId) => {
    const next = widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w));
    await updateDashboardWidgets(next);
  };

  const moveWidget = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= widgets.length) return;
    const next = [...widgets];
    const [removed] = next.splice(index, 1);
    next.splice(target, 0, removed);
    await updateDashboardWidgets(next);
  };

  const renderWidget = (id: DashboardWidgetId): React.ReactNode => {
    switch (id) {
      case 'consolidated_balance':
        return (
          <Card key={id} className="bg-gradient-to-br from-faline-deep to-[#345670] text-white border-none">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-white/80">Saldo disponível consolidado</span>
              <Landmark className="h-4 w-4 text-faline-blue" />
            </div>
            <p className="mt-2 text-2xl font-bold tracking-tight">
              <CurrencyText cents={consolidatedBalance} />
            </p>
            <p className="mt-1 text-[11px] text-white/75">
              {activeAccounts.length} conta(s) ativa(s) considerada(s)
            </p>
          </Card>
        );

      case 'safe_to_spend':
        return (
          <Card key={id}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-faline-taupe dark:text-zinc-400">
                Quanto realmente posso gastar?
              </span>
              <ShieldCheck className="h-4 w-4 text-faline-deep dark:text-faline-blue" />
            </div>
            <p
              className={`mt-2 text-2xl font-bold ${
                safeToSpend.estimatedFreeCents >= 0
                  ? 'text-faline-deep dark:text-faline-blue'
                  : 'text-status-danger'
              }`}
            >
              <CurrencyText cents={safeToSpend.estimatedFreeCents} />
            </p>
            <p className="mt-1 text-xs text-faline-taupe dark:text-zinc-400">
              Sugestão diária:{' '}
              <strong className="text-faline-coffee dark:text-faline-cream">
                <CurrencyText cents={safeToSpend.suggestedDailyLimitCents} />
              </strong>{' '}
              nos próximos {safeToSpend.daysUntilNextIncome} dias
              {safeToSpend.isEstimate ? ' (estimativa)' : ''}.
            </p>

            <button
              type="button"
              onClick={() => setShowMemory((v) => !v)}
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-faline-deep hover:underline dark:text-faline-blue"
            >
              {showMemory ? 'Ocultar memória de cálculo' : 'Ver memória de cálculo'}
              {showMemory ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>

            {showMemory && (
              <div className="mt-3 space-y-1.5 rounded-xl bg-faline-cream/70 p-3 text-xs dark:bg-zinc-800">
                <div className="flex justify-between">
                  <span>Saldo líquido disponível</span>
                  <CurrencyText cents={safeToSpend.liquidBalanceCents} className="font-medium" />
                </div>
                <div className="flex justify-between text-faline-taupe">
                  <span>(-) Compromissos recorrentes pendentes</span>
                  <CurrencyText cents={safeToSpend.committedBillsCents} />
                </div>
                <div className="flex justify-between text-faline-taupe">
                  <span>(-) Faturas pendentes</span>
                  <CurrencyText cents={safeToSpend.pendingInvoicesCents} />
                </div>
                <div className="flex justify-between text-faline-taupe">
                  <span>(-) Parcelas de dívidas</span>
                  <CurrencyText cents={safeToSpend.pendingDebtsCents} />
                </div>
                <div className="flex justify-between text-faline-taupe">
                  <span>(-) Reservado para metas</span>
                  <CurrencyText cents={safeToSpend.reservedGoalsCents} />
                </div>
                {safeToSpend.missingDataWarnings.length > 0 && (
                  <div className="mt-2 border-t border-border-soft pt-2 text-[11px] text-status-warning dark:border-zinc-700">
                    {safeToSpend.missingDataWarnings.map((w) => (
                      <p key={w}>• {w}</p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>
        );

      case 'income_expense':
        return (
          <div key={id} className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Card className="p-3.5">
              <span className="flex items-center gap-1 text-[11px] text-faline-taupe">
                <TrendingUp className="h-3.5 w-3.5 text-status-success" /> Receitas
              </span>
              <p className="mt-1 text-base font-semibold text-status-success">
                <CurrencyText cents={periodSummary.incomeCents} />
              </p>
            </Card>
            <Card className="p-3.5">
              <span className="flex items-center gap-1 text-[11px] text-faline-taupe">
                <TrendingDown className="h-3.5 w-3.5 text-status-danger" /> Despesas/Consumo
              </span>
              <p className="mt-1 text-base font-semibold">
                <CurrencyText cents={periodSummary.consumptionCents} />
              </p>
            </Card>
            <Card className="col-span-2 sm:col-span-1 p-3.5">
              <span className="text-[11px] text-faline-taupe">Comprometido pendente</span>
              <p className="mt-1 text-base font-semibold">
                <CurrencyText cents={safeToSpend.totalCommittedCents} />
              </p>
            </Card>
          </div>
        );

      case 'account_balances':
        return (
          <Card key={id} className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Saldo por conta</h2>
              <button
                type="button"
                onClick={onOpenNewAccount}
                className="text-xs font-medium text-faline-deep hover:underline dark:text-faline-blue"
              >
                + Cadastrar conta
              </button>
            </div>
            {activeAccounts.length === 0 ? (
              <p className="text-xs text-faline-taupe">
                Nenhuma conta cadastrada ainda. Adicione os bancos que você utiliza.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {activeAccounts.map((acc) => {
                  const sum = calculateAccountSummary(acc, transactions, transfers);
                  const inst = institutions.find((i) => i.id === acc.institutionId);
                  return (
                    <div
                      key={acc.id}
                      className="flex items-center justify-between rounded-xl bg-faline-cream/60 px-3 py-2.5 text-xs dark:bg-zinc-800"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: inst?.color ?? '#426B89' }}
                        />
                        <span className="font-medium truncate">{acc.name}</span>
                      </div>
                      <CurrencyText
                        cents={sum.currentBalanceCents}
                        className={`font-semibold ${
                          sum.currentBalanceCents < 0 ? 'text-status-danger' : ''
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        );

      case 'upcoming_dues': {
        const upcoming = recurringExpenses.filter((e) =>
          isRecurringActiveInMonth(e, currentMonth),
        );
        if (upcoming.length === 0) return null;
        return (
          <Card key={id} className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <CalendarClock className="h-4 w-4 text-faline-deep dark:text-faline-blue" />
                Próximos vencimentos recorrentes
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('planning')}
                className="text-xs text-faline-deep hover:underline dark:text-faline-blue"
              >
                Calendário
              </button>
            </div>
            <div className="space-y-1.5">
              {upcoming.slice(0, 4).map((e) => (
                <div key={e.id} className="flex justify-between text-xs">
                  <span>
                    Dia {String(e.dueDay).padStart(2, '0')} • {e.name}
                  </span>
                  <CurrencyText cents={e.amountCents} className="font-medium" />
                </div>
              ))}
            </div>
          </Card>
        );
      }

      case 'invoices':
        if (activeCards.length === 0) return null;
        return (
          <Card key={id} className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                <CardIcon className="h-4 w-4 text-faline-deep dark:text-faline-blue" />
                Faturas do mês
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('planning')}
                className="text-xs text-faline-deep hover:underline dark:text-faline-blue"
              >
                Gerenciar cartões
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {activeCards.map((c) => {
                const inv = calculateCardInvoiceSummary(
                  c,
                  currentMonth,
                  transactions,
                  cardInvoices,
                );
                return (
                  <div
                    key={c.id}
                    className="flex items-center justify-between rounded-xl bg-faline-cream/60 px-3 py-2 text-xs dark:bg-zinc-800"
                  >
                    <span>
                      {c.name} (vence dia {c.dueDay})
                    </span>
                    <CurrencyText cents={inv.remainingCents} className="font-semibold" />
                  </div>
                );
              })}
            </div>
          </Card>
        );

      case 'debts':
        return (
          <div key={id} className="grid grid-cols-2 gap-3">
            <Card className="p-3.5">
              <span className="text-[11px] text-faline-taupe">Dívidas pendentes</span>
              <p className="mt-1 text-base font-semibold text-status-danger">
                <CurrencyText cents={debtTotals.pending} />
              </p>
            </Card>
            <Card className="p-3.5">
              <span className="text-[11px] text-faline-taupe">Dívidas quitadas</span>
              <p className="mt-1 text-base font-semibold text-status-success">
                <CurrencyText cents={debtTotals.paid} />
              </p>
            </Card>
          </div>
        );

      case 'goals':
        return (
          <Card key={id} className="flex items-center justify-between p-3.5">
            <div className="flex items-center gap-2.5">
              <Target className="h-4 w-4 text-faline-deep dark:text-faline-blue" />
              <div>
                <p className="text-xs font-semibold">Reservado para objetivos</p>
                <p className="text-[11px] text-faline-taupe">{goals.length} meta(s) ativa(s)</p>
              </div>
            </div>
            <CurrencyText
              cents={goalReserved}
              className="text-base font-bold text-faline-deep dark:text-faline-blue"
            />
          </Card>
        );

      case 'budgets': {
        const monthBudgets = budgets.filter((b) => b.month === currentMonth);
        if (monthBudgets.length === 0) return null;
        return (
          <Card key={id} className="space-y-2">
            <h3 className="text-sm font-semibold">Orçamento do mês</h3>
            {monthBudgets.slice(0, 3).map((b) => {
              const cat = categories.find((c) => c.id === b.categoryId);
              const spent = filteredTransactions
                .filter(
                  (t) =>
                    t.categoryId === b.categoryId &&
                    (t.type === 'expense' || t.type === 'card_purchase'),
                )
                .reduce((s, t) => s + t.amountCents, 0);
              const pct = Math.round((spent / Math.max(1, b.limitCents)) * 100);
              return (
                <div key={b.id} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>{cat?.name ?? 'Categoria'}</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted dark:bg-zinc-800">
                    <div
                      className={`h-full rounded-full ${
                        pct >= 100 ? 'bg-status-danger' : pct >= 75 ? 'bg-status-warning' : 'bg-faline-deep'
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </Card>
        );
      }

      case 'insights':
        if (insights.alerts.length === 0 && insights.recommendations.length === 0) return null;
        return (
          <div key={id} className="space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Faline Insights</h2>
              <button
                type="button"
                onClick={() => setActiveTab('insights')}
                className="text-xs font-medium text-faline-deep hover:underline dark:text-faline-blue"
              >
                Ver análise completa
              </button>
            </div>
            {insights.alerts.slice(0, 2).map((alert) => (
              <Card
                key={alert.id}
                className={`border-l-4 p-3.5 ${
                  alert.severity === 'danger' ? 'border-l-status-danger' : 'border-l-status-warning'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle
                    className={`mt-0.5 h-4 w-4 shrink-0 ${
                      alert.severity === 'danger' ? 'text-status-danger' : 'text-status-warning'
                    }`}
                  />
                  <div>
                    <p className="text-xs font-semibold">{alert.title}</p>
                    <p className="mt-0.5 text-xs text-faline-taupe dark:text-zinc-400">
                      {alert.message}
                    </p>
                  </div>
                </div>
              </Card>
            ))}
            {insights.recommendations.slice(0, 1).map((rec) => (
              <Card key={rec.key} className="border-l-4 border-l-faline-blue p-3.5">
                <div className="flex items-start gap-2.5">
                  <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-faline-deep dark:text-faline-blue" />
                  <div>
                    <p className="text-xs font-semibold">{rec.title}</p>
                    <p className="mt-0.5 text-xs text-faline-taupe dark:text-zinc-400">
                      {rec.suggestedAction} Economia estimada:{' '}
                      <strong>{formatCurrencyBRL(rec.monthlySavingsCents)}/mês</strong>.
                    </p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        );

      case 'category_chart':
        if (transactions.length === 0) return null;
        return (
          <Card key={id}>
            <h3 className="mb-3 text-sm font-semibold">Gastos por categoria</h3>
            {categoryChartData.length === 0 ? (
              <p className="py-8 text-center text-xs text-faline-taupe">
                Sem despesas registradas neste filtro.
              </p>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {categoryChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: number) =>
                        settings?.hideValues ? 'R$ •••••' : formatCurrencyBRL(Math.round(val * 100))
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>
        );

      case 'evolution_chart':
        if (transactions.length === 0) return null;
        return (
          <Card key={id}>
            <h3 className="mb-3 text-sm font-semibold">Evolução financeira (4 meses)</h3>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyEvolutionData}>
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} width={48} />
                  <Tooltip
                    formatter={(val: number) =>
                      settings?.hideValues ? 'R$ •••••' : formatCurrencyBRL(Math.round(val * 100))
                    }
                  />
                  <Bar dataKey="Receitas" fill="#426B89" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Consumo" fill="#D1C1AB" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-4">
      {/* Cabeçalho e controles de visibilidade / personalização */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-faline-coffee dark:text-faline-cream">
            {profile?.name ? `Olá, ${profile.name}` : 'Visão geral'}
          </h1>
          <p className="text-xs text-faline-taupe dark:text-zinc-400">
            {selectedMonth ? formatMonthYearBR(selectedMonth) : 'Todo o período'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCustomizeOpen(true)}
            title="Personalizar dashboard"
            aria-label="Personalizar indicadores do dashboard"
            className="flex h-10 items-center gap-1.5 rounded-xl border border-border-soft bg-surface px-3 text-xs font-medium text-faline-deep transition-colors hover:bg-faline-blue/15 dark:border-zinc-800 dark:bg-zinc-900 dark:text-faline-blue"
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span className="hidden sm:inline">Personalizar</span>
          </button>

          <button
            type="button"
            onClick={toggleHideValues}
            aria-label={settings?.hideValues ? 'Exibir valores' : 'Ocultar valores'}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-border-soft bg-surface text-faline-deep transition-colors hover:bg-faline-blue/15 dark:border-zinc-800 dark:bg-zinc-900 dark:text-faline-blue"
          >
            {settings?.hideValues ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Filtros: Período, Instituição, Conta ou Cartão */}
      <div className="flex flex-wrap gap-2">
        <select
          aria-label="Filtrar período"
          value={periodFilter}
          onChange={(e) => setPeriodFilter(e.target.value as 'current' | 'previous' | 'all')}
          className="rounded-xl border border-border-soft bg-surface px-3 py-2 text-xs font-medium outline-none focus:border-faline-deep dark:border-zinc-800 dark:bg-zinc-900"
        >
          <option value="current">Mês atual</option>
          <option value="previous">Mês anterior</option>
          <option value="all">Todo o histórico</option>
        </select>

        {usedInstitutions.length > 0 && (
          <select
            aria-label="Filtrar instituição"
            value={institutionFilter}
            onChange={(e) => {
              setInstitutionFilter(e.target.value);
              setEntityFilter('all');
            }}
            className="rounded-xl border border-border-soft bg-surface px-3 py-2 text-xs font-medium outline-none focus:border-faline-deep dark:border-zinc-800 dark:bg-zinc-900"
          >
            <option value="all">Todas as instituições</option>
            {usedInstitutions.map((inst) => (
              <option key={inst.id} value={inst.id}>
                {inst.customName || inst.name}
              </option>
            ))}
          </select>
        )}

        {(activeAccounts.length > 0 || activeCards.length > 0) && (
          <select
            aria-label="Filtrar conta ou cartão"
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            className="rounded-xl border border-border-soft bg-surface px-3 py-2 text-xs font-medium outline-none focus:border-faline-deep dark:border-zinc-800 dark:bg-zinc-900"
          >
            <option value="all">Todas as contas e cartões</option>
            {activeAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                Conta: {a.name}
              </option>
            ))}
            {activeCards.map((c) => (
              <option key={c.id} value={`card:${c.id}`}>
                Cartão: {c.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Widgets ordenados e filtrados pelas preferências da instalação */}
      <div className="space-y-4">
        {widgets.filter((w) => w.visible).map((w) => renderWidget(w.id))}
      </div>

      {transactions.length === 0 && accounts.length === 0 && (
        <EmptyState
          icon={<PiggyBank className="h-6 w-6" />}
          title="Sua instalação está pronta para começar"
          description="Cadastre as contas dos bancos que você usa ou registre sua primeira movimentação."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="secondary" onClick={onOpenNewAccount}>
                <Landmark className="h-4 w-4" />
                Cadastrar conta
              </Button>
              <Button onClick={onOpenQuickAction}>
                <Plus className="h-4 w-4" />
                Nova movimentação
              </Button>
            </div>
          }
        />
      )}

      {/* Modal Personalizar Dashboard */}
      <Modal
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        title="Personalizar tela inicial"
      >
        <div className="space-y-3">
          <p className="text-xs text-faline-taupe">
            Escolha quais indicadores exibir e organize a ordem dos cartões. Ocultar um indicador
            não apaga dados nem altera seus cálculos.
          </p>
          <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1">
            {widgets.map((w, idx) => (
              <div
                key={w.id}
                className="flex items-center justify-between rounded-xl border border-border-soft bg-surface px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              >
                <label className="flex items-center gap-2.5 font-medium">
                  <input
                    type="checkbox"
                    checked={w.visible}
                    onChange={() => toggleWidget(w.id)}
                    className="h-4 w-4 accent-faline-deep"
                  />
                  <span>{WIDGET_LABELS[w.id]}</span>
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveWidget(idx, -1)}
                    aria-label="Subir card"
                    className="p-1 text-faline-taupe hover:text-faline-deep"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveWidget(idx, 1)}
                    aria-label="Descer card"
                    className="p-1 text-faline-taupe hover:text-faline-deep"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-between pt-2">
            <Button variant="ghost" size="sm" onClick={resetDashboardWidgets}>
              <RotateCcw className="h-3.5 w-3.5" />
              Restaurar layout padrão
            </Button>
            <Button size="sm" onClick={() => setCustomizeOpen(false)}>
              Concluir
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
