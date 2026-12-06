import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Landmark,
  Lightbulb,
  PiggyBank,
  Plus,
  ShieldCheck,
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
import {
  calculateAccountSummary,
  calculateConsolidatedBalance,
  calculatePeriodSummary,
  calculateSafeToSpend,
} from '../services/financeEngine';
import { generateInsightsAndAlerts } from '../services/insightsService';
import {
  addMonthsToMonthKey,
  formatCurrencyBRL,
  formatMonthYearBR,
  toMonthKey,
} from '../utils/formatters';
import { Card, CurrencyText, EmptyState, Button } from '../components/ui/Primitives';

export function DashboardPage({
  onOpenQuickAction,
}: {
  onOpenQuickAction: () => void;
}) {
  const {
    profile,
    settings,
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
    setActiveTab,
  } = useFaline();

  const currentMonth = toMonthKey(new Date());
  const [periodFilter, setPeriodFilter] = useState<'current' | 'previous' | 'all'>('current');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [showMemory, setShowMemory] = useState(false);

  const selectedMonth =
    periodFilter === 'current'
      ? currentMonth
      : periodFilter === 'previous'
        ? addMonthsToMonthKey(currentMonth, -1)
        : null;

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (selectedMonth && toMonthKey(t.date) !== selectedMonth) return false;
      if (accountFilter !== 'all') {
        if (accountFilter.startsWith('card:')) {
          if (t.cardId !== accountFilter.replace('card:', '')) return false;
        } else if (t.accountId !== accountFilter) {
          return false;
        }
      }
      return true;
    });
  }, [transactions, selectedMonth, accountFilter]);

  const consolidatedBalance = useMemo(
    () => calculateConsolidatedBalance(accounts, transactions, transfers, true),
    [accounts, transactions, transfers],
  );

  const periodSummary = useMemo(
    () => calculatePeriodSummary(filteredTransactions),
    [filteredTransactions],
  );

  const safeToSpend = useMemo(
    () =>
      calculateSafeToSpend({
        profile,
        accounts,
        transactions,
        transfers,
        cards: creditCards,
        invoices: cardInvoices,
        debts,
        goals,
        recurringIncomes,
        recurringExpenses,
      }),
    [
      profile,
      accounts,
      transactions,
      transfers,
      creditCards,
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
        transactions,
        accounts,
        transfers,
        cards: creditCards,
        invoices: cardInvoices,
        categories,
        debts,
        budgets,
        feedbacks: insightsFeedback,
        currentMonth,
      }),
    [
      transactions,
      accounts,
      transfers,
      creditCards,
      cardInvoices,
      categories,
      debts,
      budgets,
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

  // Dados para gráfico de categorias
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

  // Evolução mensal (últimos 4 meses com base nos dados reais)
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

  const activeAccounts = accounts.filter((a) => !a.isArchived);

  return (
    <div className="space-y-5">
      {/* Saudação e controles */}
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
            onClick={toggleHideValues}
            aria-label={settings?.hideValues ? 'Exibir valores' : 'Ocultar valores'}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-border-soft bg-surface text-faline-deep transition-colors hover:bg-faline-blue/15 dark:border-zinc-800 dark:bg-zinc-900 dark:text-faline-blue"
          >
            {settings?.hideValues ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Filtros */}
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

        <select
          aria-label="Filtrar conta ou cartão"
          value={accountFilter}
          onChange={(e) => setAccountFilter(e.target.value)}
          className="rounded-xl border border-border-soft bg-surface px-3 py-2 text-xs font-medium outline-none focus:border-faline-deep dark:border-zinc-800 dark:bg-zinc-900"
        >
          <option value="all">Todas as contas e cartões</option>
          {activeAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
          {creditCards
            .filter((c) => !c.isArchived)
            .map((c) => (
              <option key={c.id} value={`card:${c.id}`}>
                {c.name}
              </option>
            ))}
        </select>
      </div>

      {/* Card principal: Saldo Consolidado + Quanto realmente posso gastar */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="bg-gradient-to-br from-faline-deep to-[#345670] text-white border-none">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-white/80">Saldo consolidado</span>
            <Landmark className="h-4 w-4 text-faline-blue" />
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight">
            <CurrencyText cents={consolidatedBalance} />
          </p>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/15 pt-3 text-xs">
            <div>
              <span className="flex items-center gap-1 text-white/75">
                <TrendingUp className="h-3.5 w-3.5" /> Receitas
              </span>
              <p className="mt-0.5 font-semibold">
                <CurrencyText cents={periodSummary.incomeCents} />
              </p>
            </div>
            <div>
              <span className="flex items-center gap-1 text-white/75">
                <TrendingDown className="h-3.5 w-3.5" /> Consumo
              </span>
              <p className="mt-0.5 font-semibold">
                <CurrencyText cents={periodSummary.consumptionCents} />
              </p>
            </div>
          </div>
        </Card>

        <Card>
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
            {showMemory ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {showMemory && (
            <div className="mt-3 space-y-1.5 rounded-xl bg-faline-cream/70 p-3 text-xs dark:bg-zinc-800">
              <div className="flex justify-between">
                <span>Saldo líquido disponível</span>
                <CurrencyText cents={safeToSpend.liquidBalanceCents} className="font-medium" />
              </div>
              <div className="flex justify-between text-faline-taupe">
                <span>(-) Contas previstas</span>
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
      </div>

      {/* Indicadores secundários */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-3.5">
          <span className="text-[11px] text-faline-taupe">Total comprometido</span>
          <p className="mt-1 text-base font-semibold">
            <CurrencyText cents={safeToSpend.totalCommittedCents} />
          </p>
        </Card>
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
        <Card className="p-3.5">
          <span className="text-[11px] text-faline-taupe">Reservado p/ metas</span>
          <p className="mt-1 text-base font-semibold text-faline-deep dark:text-faline-blue">
            <CurrencyText cents={goalReserved} />
          </p>
        </Card>
      </div>

      {/* Saldos por instituição */}
      <div>
        <h2 className="mb-2.5 text-sm font-semibold text-faline-coffee dark:text-faline-cream">
          Saldos por instituição
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {activeAccounts.map((acc) => {
            const sum = calculateAccountSummary(acc, transactions, transfers);
            return (
              <Card key={acc.id} className="flex items-center justify-between p-3.5">
                <div>
                  <p className="text-sm font-medium">{acc.name}</p>
                  <p className="text-[11px] text-faline-taupe">
                    {acc.isRestrictedBenefit ? 'Benefício restrito' : 'Conta'}
                  </p>
                </div>
                <CurrencyText
                  cents={sum.currentBalanceCents}
                  className={`text-sm font-semibold ${
                    sum.currentBalanceCents < 0 ? 'text-status-danger' : ''
                  }`}
                />
              </Card>
            );
          })}
        </div>
      </div>

      {/* Alertas e Recomendações prioritárias */}
      {(insights.alerts.length > 0 || insights.recommendations.length > 0) && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Faline Insights prioritários</h2>
            <button
              type="button"
              onClick={() => setActiveTab('insights')}
              className="text-xs font-medium text-faline-deep hover:underline dark:text-faline-blue"
            >
              Ver todos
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
      )}

      {/* Gráficos (somente com dados reais) */}
      {transactions.length === 0 ? (
        <EmptyState
          icon={<PiggyBank className="h-6 w-6" />}
          title="Sua jornada começa aqui"
          description="Registre sua primeira receita, despesa ou importe um extrato para visualizar gráficos e projeções reais."
          action={
            <Button onClick={onOpenQuickAction}>
              <Plus className="h-4 w-4" />
              Adicionar primeira movimentação
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <h3 className="mb-3 text-sm font-semibold">Despesas por categoria</h3>
            {categoryChartData.length === 0 ? (
              <p className="py-10 text-center text-xs text-faline-taupe">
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

          <Card>
            <h3 className="mb-3 text-sm font-semibold">Receitas vs. Consumo (4 meses)</h3>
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
        </div>
      )}
    </div>
  );
}
