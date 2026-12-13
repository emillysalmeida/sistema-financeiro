import { useMemo, useState } from 'react';
import {
  Calculator,
  Check,
  Lightbulb,
  MessageCircle,
  Send,
  ShieldOff,
  XCircle,
} from 'lucide-react';
import { db } from '../db/database';
import { useFaline } from '../context/FalineContext';
import { calculateSafeToSpend } from '../services/financeEngine';
import { answerFalineQuestion, generateInsightsAndAlerts } from '../services/insightsService';
import { simulatePurchase, simulateSavings } from '../services/simulatorService';
import { formatCurrencyBRL, generateId, parseMoneyToCents, toMonthKey } from '../utils/formatters';
import { Button, Card, CurrencyText, EmptyState } from '../components/ui/Primitives';

interface ChatMessage {
  id: string;
  sender: 'user' | 'faline';
  text: string;
}

const SAMPLE_QUESTIONS = [
  'Quanto gastei neste mês?',
  'Qual foi minha maior despesa?',
  'Em qual banco tenho mais dinheiro?',
  'Quanto ainda devo?',
  'Quais assinaturas tenho?',
  'Posso realizar uma compra de R$ 200,00?',
];

export function InsightsPage() {
  const {
    profile,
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
  } = useFaline();

  const [subTab, setSubTab] = useState<'assistant' | 'recommendations' | 'simulators'>(
    'assistant',
  );
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'faline',
      text: 'Olá! Sou a Faline. Analiso exclusivamente os seus dados locais (incluindo seus bancos e categorias personalizadas) para responder dúvidas com clareza e sem julgamentos.',
    },
  ]);

  const [buyAmount, setBuyAmount] = useState('250,00');
  const [buyMethod, setBuyMethod] = useState<'cash' | 'card'>('card');
  const [buyInstallments, setBuyInstallments] = useState('3');

  const [saveInitial, setSaveInitial] = useState('0,00');
  const [saveMonthly, setSaveMonthly] = useState('300,00');
  const [saveMonths, setSaveMonths] = useState('12');
  const [saveYield, setSaveYield] = useState('');

  const currentMonth = toMonthKey(new Date());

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

  const handleAsk = (textToAsk: string) => {
    const trimmed = textToAsk.trim();
    if (!trimmed) return;
    const reply = answerFalineQuestion(trimmed, {
      transactions,
      accounts,
      institutions,
      transfers,
      cards: creditCards,
      invoices: cardInvoices,
      categories,
      debts,
      safeToSpendCents: safeToSpend.estimatedFreeCents,
      recommendations: insights.recommendations,
      detectedSubscriptions: insights.detectedSubscriptions,
    });
    setMessages((prev) => [
      ...prev,
      { id: generateId(), sender: 'user', text: trimmed },
      { id: generateId(), sender: 'faline', text: reply },
    ]);
    setQuestion('');
  };

  const handleFeedback = async (
    insightKey: string,
    status: 'ignored' | 'adopted' | 'not_applicable',
  ) => {
    const existing = insightsFeedback.find((f) => f.insightKey === insightKey);
    const now = new Date().toISOString();
    if (existing) {
      await db.insightsFeedback.update(existing.id, { status, updatedAt: now });
    } else {
      await db.insightsFeedback.add({
        id: generateId(),
        insightKey,
        status,
        updatedAt: now,
      });
    }
  };

  const handleExcludeCategoryFromCuts = async (categoryId: string) => {
    await db.categories.update(categoryId, { excludeFromCutSuggestions: true });
  };

  const purchaseResult = useMemo(
    () =>
      simulatePurchase({
        amountCents: parseMoneyToCents(buyAmount),
        installments: Number(buyInstallments) || 1,
        paymentMethod: buyMethod,
        currentFreeCents: safeToSpend.estimatedFreeCents,
        monthlyIncomeCents: profile?.monthlyNetIncomeCents ?? 0,
      }),
    [
      buyAmount,
      buyInstallments,
      buyMethod,
      safeToSpend.estimatedFreeCents,
      profile?.monthlyNetIncomeCents,
    ],
  );

  const savingsResult = useMemo(
    () =>
      simulateSavings({
        initialCents: parseMoneyToCents(saveInitial),
        monthlyCents: parseMoneyToCents(saveMonthly),
        months: Number(saveMonths) || 12,
        annualYieldPct: saveYield ? Number.parseFloat(saveYield.replace(',', '.')) : undefined,
      }),
    [saveInitial, saveMonthly, saveMonths, saveYield],
  );

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Faline Insights</h1>

      <div className="flex gap-1.5 rounded-xl bg-surface-muted p-1 dark:bg-zinc-900">
        {[
          { id: 'assistant', label: 'Assistente' },
          { id: 'recommendations', label: 'Oportunidades' },
          { id: 'simulators', label: 'Simuladores' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as 'assistant' | 'recommendations' | 'simulators')}
            className={`flex-1 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
              subTab === t.id
                ? 'bg-surface text-faline-deep shadow-xs dark:bg-zinc-800 dark:text-faline-blue'
                : 'text-faline-taupe hover:text-faline-coffee dark:text-zinc-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'assistant' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleAsk(q)}
                className="rounded-full border border-faline-blue/40 bg-faline-blue/10 px-3 py-1.5 text-xs text-faline-deep transition-colors hover:bg-faline-blue/20 dark:text-faline-blue"
              >
                {q}
              </button>
            ))}
          </div>

          <Card className="space-y-3 p-4">
            <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      m.sender === 'user'
                        ? 'bg-faline-deep text-white'
                        : 'bg-faline-cream text-faline-coffee dark:bg-zinc-800 dark:text-faline-cream'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAsk(question);
              }}
              className="flex gap-2 border-t border-border-soft pt-3 dark:border-zinc-800"
            >
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Pergunte sobre categorias, bancos, dívidas ou saldos..."
                className="flex-1 rounded-xl border border-border-soft bg-faline-cream/50 px-3.5 py-2 text-sm outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
              />
              <Button type="submit" size="sm" aria-label="Enviar pergunta">
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </Card>

          <p className="text-[11px] text-faline-taupe">
            <MessageCircle className="mr-1 inline h-3.5 w-3.5" />
            Motor 100% local baseado nos seus dados. Não utiliza APIs externas nem substitui
            aconselhamento financeiro profissional.
          </p>
        </div>
      )}

      {subTab === 'recommendations' && (
        <div className="space-y-3">
          {insights.recommendations.length === 0 ? (
            <EmptyState
              icon={<Lightbulb className="h-6 w-6" />}
              title="Sem recomendações pendentes"
              description="Continue registrando suas movimentações. A Faline analisa apenas despesas não essenciais para sugerir oportunidades respeitosas de economia."
            />
          ) : (
            insights.recommendations.map((rec) => (
              <Card key={rec.key} className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">{rec.title}</p>
                    <p className="mt-0.5 text-xs text-faline-taupe dark:text-zinc-400">
                      {rec.reason}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-faline-blue/20 px-2.5 py-0.5 text-xs font-semibold text-faline-deep dark:text-faline-blue">
                    {formatCurrencyBRL(rec.monthlySavingsCents)}/mês
                  </span>
                </div>

                <p className="text-xs font-medium text-faline-coffee dark:text-faline-cream">
                  {rec.suggestedAction}
                </p>
                <p className="text-[11px] text-faline-taupe">
                  Dados: {rec.dataUsed} ({rec.periodAnalyzed}) • Economia anual estimada:{' '}
                  {formatCurrencyBRL(rec.annualSavingsCents)} • {rec.premises}
                </p>

                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleFeedback(rec.key, 'adopted')}
                  >
                    <Check className="h-3.5 w-3.5" />
                    Adotar meta
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => handleFeedback(rec.key, 'ignored')}
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Ignorar neste mês
                  </Button>
                  {rec.categoryId && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleExcludeCategoryFromCuts(rec.categoryId!)}
                    >
                      <ShieldOff className="h-3.5 w-3.5" />
                      Proteger categoria
                    </Button>
                  )}
                </div>
              </Card>
            ))
          )}

          {insights.detectedSubscriptions.length > 0 && (
            <Card className="space-y-2">
              <h3 className="text-sm font-semibold">Assinaturas e cobranças recorrentes detectadas</h3>
              {insights.detectedSubscriptions.map((s) => (
                <div key={s.name} className="flex justify-between text-xs">
                  <span>
                    {s.name} ({s.monthsCount} meses)
                  </span>
                  <CurrencyText cents={s.averageCents} className="font-semibold" />
                </div>
              ))}
            </Card>
          )}

          {insights.topMerchants.length > 0 && (
            <Card className="space-y-2">
              <h3 className="text-sm font-semibold">Estabelecimentos mais frequentes no mês</h3>
              {insights.topMerchants.map((m) => (
                <div key={m.name} className="flex justify-between text-xs">
                  <span>
                    {m.name} ({m.count}x)
                  </span>
                  <CurrencyText cents={m.totalCents} className="font-semibold" />
                </div>
              ))}
            </Card>
          )}
        </div>
      )}

      {subTab === 'simulators' && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <div className="flex items-center gap-2">
              <Calculator className="h-4 w-4 text-faline-deep dark:text-faline-blue" />
              <h2 className="text-sm font-semibold">Simulador de compras</h2>
            </div>
            <p className="text-xs text-faline-taupe">
              Simule o impacto sem alterar seus registros reais.
            </p>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[11px] text-faline-taupe">Valor (R$)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={buyAmount}
                  onChange={(e) => setBuyAmount(e.target.value)}
                  className="w-full rounded-xl border border-border-soft bg-surface px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-faline-taupe">Forma</label>
                <select
                  value={buyMethod}
                  onChange={(e) => setBuyMethod(e.target.value as 'cash' | 'card')}
                  className="w-full rounded-xl border border-border-soft bg-surface px-2 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                >
                  <option value="card">Cartão</option>
                  <option value="cash">À vista</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-faline-taupe">Parcelas</label>
                <input
                  type="number"
                  min={1}
                  max={48}
                  disabled={buyMethod === 'cash'}
                  value={buyInstallments}
                  onChange={(e) => setBuyInstallments(e.target.value)}
                  className="w-full rounded-xl border border-border-soft bg-surface px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
            </div>
            <div className="rounded-xl bg-faline-cream/60 p-3 text-xs space-y-1 dark:bg-zinc-800">
              <div className="flex justify-between">
                <span>Impacto mensal estimado:</span>
                <strong>{formatCurrencyBRL(purchaseResult.installmentValueCents)}</strong>
              </div>
              <div className="flex justify-between">
                <span>Saldo livre após compra:</span>
                <strong
                  className={
                    purchaseResult.fitsInFreeBalance ? 'text-status-success' : 'text-status-danger'
                  }
                >
                  {formatCurrencyBRL(purchaseResult.remainingFreeCents)}
                </strong>
              </div>
            </div>
          </Card>

          <Card className="space-y-3">
            <h2 className="text-sm font-semibold">Simulador de economia</h2>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] text-faline-taupe">Inicial (R$)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={saveInitial}
                  onChange={(e) => setSaveInitial(e.target.value)}
                  className="w-full rounded-xl border border-border-soft bg-surface px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-faline-taupe">Mensal (R$)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={saveMonthly}
                  onChange={(e) => setSaveMonthly(e.target.value)}
                  className="w-full rounded-xl border border-border-soft bg-surface px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-faline-taupe">Meses</label>
                <input
                  type="number"
                  min={1}
                  max={360}
                  value={saveMonths}
                  onChange={(e) => setSaveMonths(e.target.value)}
                  className="w-full rounded-xl border border-border-soft bg-surface px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-faline-taupe">
                  Rentab. % a.a. (opc.)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={saveYield}
                  onChange={(e) => setSaveYield(e.target.value)}
                  placeholder="0"
                  className="w-full rounded-xl border border-border-soft bg-surface px-2.5 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
            </div>
            <div className="rounded-xl bg-faline-cream/60 p-3 text-xs space-y-1 dark:bg-zinc-800">
              <div className="flex justify-between">
                <span>Total acumulado:</span>
                <strong className="text-faline-deep dark:text-faline-blue">
                  {formatCurrencyBRL(savingsResult.finalAmountCents)}
                </strong>
              </div>
              <div className="flex justify-between text-faline-taupe">
                <span>Total aportado:</span>
                <span>{formatCurrencyBRL(savingsResult.totalContributedCents)}</span>
              </div>
              {savingsResult.totalYieldCents > 0 && (
                <div className="flex justify-between text-status-success">
                  <span>Rendimentos estimados:</span>
                  <span>+{formatCurrencyBRL(savingsResult.totalYieldCents)}</span>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
