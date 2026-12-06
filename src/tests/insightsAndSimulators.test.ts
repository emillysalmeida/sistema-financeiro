import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../db/seed';
import { answerFalineQuestion, generateInsightsAndAlerts } from '../services/insightsService';
import { simulatePurchase, simulateSavings } from '../services/simulatorService';
import type { BankAccount, Transaction } from '../types/finance';
import { toMonthKey } from '../utils/formatters';

describe('Faline Insights e Simuladores', () => {
  const currentMonth = toMonthKey(new Date());
  const sampleDate = `${currentMonth}-10`;

  const acc: BankAccount = {
    id: 'acc-itau',
    institutionId: 'inst-itau',
    name: 'Conta Itaú',
    type: 'checking',
    initialBalanceCents: 200_000,
    lastUpdatedAt: sampleDate,
    isRestrictedBenefit: false,
    isArchived: false,
    createdAt: sampleDate,
  };

  const txs: Transaction[] = [
    {
      id: 't1',
      type: 'expense',
      amountCents: 40_000, // R$ 400,00 em delivery
      date: sampleDate,
      description: 'iFood',
      categoryId: 'cat-delivery',
      accountId: 'acc-itau',
      status: 'confirmed',
      recurrence: 'none',
      origin: 'manual',
      createdAt: sampleDate,
      updatedAt: sampleDate,
    },
    {
      id: 't2',
      type: 'expense',
      amountCents: 60_000, // R$ 600,00 em supermercado (essencial)
      date: sampleDate,
      description: 'Supermercado Dia',
      categoryId: 'cat-supermercado',
      accountId: 'acc-itau',
      status: 'confirmed',
      recurrence: 'none',
      origin: 'manual',
      createdAt: sampleDate,
      updatedAt: sampleDate,
    },
  ];

  it('gera recomendação real em categoria não essencial (25% de R$ 400 = R$ 100/mês) sem sugerir corte em essenciais', () => {
    const res = generateInsightsAndAlerts({
      transactions: txs,
      accounts: [acc],
      transfers: [],
      cards: [],
      invoices: [],
      categories: DEFAULT_CATEGORIES,
      debts: [],
      budgets: [],
      feedbacks: [],
      currentMonth,
    });

    expect(res.recommendations).toHaveLength(1);
    expect(res.recommendations[0].categoryId).toBe('cat-delivery');
    expect(res.recommendations[0].monthlySavingsCents).toBe(10_000); // R$ 100,00
    expect(res.recommendations[0].annualSavingsCents).toBe(120_000); // R$ 1.200,00
  });

  it('assistente local responde com dados reais sobre gastos, maior despesa e compra simulada', () => {
    const replySpent = answerFalineQuestion('Quanto gastei neste mês?', {
      transactions: txs,
      accounts: [acc],
      transfers: [],
      cards: [],
      invoices: [],
      categories: DEFAULT_CATEGORIES,
      debts: [],
      safeToSpendCents: 50_000,
      recommendations: [],
      detectedSubscriptions: [],
    });
    expect(replySpent).toContain('1.000,00');

    const replyBuy = answerFalineQuestion('Posso realizar uma compra de R$ 200,00?', {
      transactions: txs,
      accounts: [acc],
      transfers: [],
      cards: [],
      invoices: [],
      categories: DEFAULT_CATEGORIES,
      debts: [],
      safeToSpendCents: 50_000,
      recommendations: [],
      detectedSubscriptions: [],
    });
    expect(replyBuy).toContain('300,00');
  });

  it('simulador de economia sem rentabilidade calcula apenas aportes sem inventar juros', () => {
    const sim = simulateSavings({
      initialCents: 10_000,
      monthlyCents: 20_000,
      months: 6,
    });
    expect(sim.finalAmountCents).toBe(130_000);
    expect(sim.totalYieldCents).toBe(0);
  });

  it('simulador de compra parcelada calcula parcela mensal corretamente', () => {
    const sim = simulatePurchase({
      amountCents: 30_000,
      installments: 3,
      paymentMethod: 'card',
      currentFreeCents: 50_000,
      monthlyIncomeCents: 300_000,
    });
    expect(sim.installmentValueCents).toBe(10_000);
    expect(sim.fitsInFreeBalance).toBe(true);
  });
});
