import { describe, expect, it } from 'vitest';
import {
  calculateAccountSummary,
  calculateCardInvoiceSummary,
  calculateConsolidatedBalance,
  calculatePeriodSummary,
  calculateSafeToSpend,
} from '../services/financeEngine';
import type {
  BankAccount,
  CreditCard,
  FinancialGoal,
  InternalTransfer,
  Transaction,
} from '../types/finance';

const accItau: BankAccount = {
  id: 'acc-itau',
  institutionId: 'inst-itau',
  name: 'Conta Itaú',
  type: 'checking',
  initialBalanceCents: 100_000, // R$ 1.000,00
  lastUpdatedAt: '2026-03-01T00:00:00Z',
  isRestrictedBenefit: false,
  isArchived: false,
  createdAt: '2026-03-01T00:00:00Z',
};

const accNubank: BankAccount = {
  id: 'acc-nubank',
  institutionId: 'inst-nubank',
  name: 'Conta Nubank',
  type: 'checking',
  initialBalanceCents: 50_000, // R$ 500,00
  lastUpdatedAt: '2026-03-01T00:00:00Z',
  isRestrictedBenefit: false,
  isArchived: false,
  createdAt: '2026-03-01T00:00:00Z',
};

const cardNubank: CreditCard = {
  id: 'card-nubank',
  institutionId: 'inst-nubank',
  name: 'Cartão Nubank',
  limitCents: 300_000,
  closingDay: 1,
  dueDay: 8,
  color: '#820AD1',
  isArchived: false,
  createdAt: '2026-03-01T00:00:00Z',
};

describe('Regras Financeiras Obrigatórias (financeEngine)', () => {
  it('transferência de R$ 500 entre contas próprias mantém saldo consolidado e não gera receita ou despesa', () => {
    const transfers: InternalTransfer[] = [
      {
        id: 'tr-1',
        fromAccountId: 'acc-itau',
        toAccountId: 'acc-nubank',
        amountCents: 50_000,
        feeCents: 0,
        date: '2026-03-10',
        status: 'confirmed',
        createdAt: '2026-03-10T10:00:00Z',
      },
    ];
    const txs: Transaction[] = [
      {
        id: 'tx-tr-1',
        type: 'transfer',
        amountCents: 50_000,
        date: '2026-03-10',
        description: 'Transferência Itaú -> Nubank',
        categoryId: 'cat-outros',
        accountId: 'acc-itau',
        transferGroupId: 'tr-1',
        status: 'confirmed',
        recurrence: 'none',
        origin: 'manual',
        createdAt: '2026-03-10T10:00:00Z',
        updatedAt: '2026-03-10T10:00:00Z',
      },
    ];

    const itauSum = calculateAccountSummary(accItau, txs, transfers);
    const nubankSum = calculateAccountSummary(accNubank, txs, transfers);
    const consolidated = calculateConsolidatedBalance([accItau, accNubank], txs, transfers);
    const period = calculatePeriodSummary(txs);

    expect(itauSum.currentBalanceCents).toBe(50_000); // 1000 - 500
    expect(nubankSum.currentBalanceCents).toBe(100_000); // 500 + 500
    expect(consolidated).toBe(150_000); // Mantido!
    expect(period.incomeCents).toBe(0);
    expect(period.consumptionCents).toBe(0);
  });

  it('compra de R$ 300 no cartão seguida do pagamento da fatura NÃO contabiliza R$ 600 de consumo', () => {
    const txs: Transaction[] = [
      {
        id: 'tx-card-1',
        type: 'card_purchase',
        amountCents: 30_000,
        date: '2026-03-05',
        description: 'Farmácia',
        categoryId: 'cat-farmacia',
        cardId: 'card-nubank',
        invoiceMonth: '2026-03',
        status: 'confirmed',
        recurrence: 'none',
        origin: 'manual',
        createdAt: '2026-03-05T10:00:00Z',
        updatedAt: '2026-03-05T10:00:00Z',
      },
      {
        id: 'tx-pay-1',
        type: 'invoice_payment',
        amountCents: 30_000,
        date: '2026-03-08',
        description: 'Pagamento fatura Nubank',
        categoryId: 'cat-outros',
        accountId: 'acc-itau',
        cardId: 'card-nubank',
        invoiceMonth: '2026-03',
        status: 'confirmed',
        recurrence: 'none',
        origin: 'manual',
        createdAt: '2026-03-08T10:00:00Z',
        updatedAt: '2026-03-08T10:00:00Z',
      },
    ];

    const period = calculatePeriodSummary(txs);
    const invoice = calculateCardInvoiceSummary(cardNubank, '2026-03', txs, []);
    const itauSum = calculateAccountSummary(accItau, txs, []);

    expect(period.consumptionCents).toBe(30_000); // R$ 300,00, nunca R$ 600,00!
    expect(period.cashOutflowCents).toBe(30_000);
    expect(invoice.remainingCents).toBe(0);
    expect(invoice.status).toBe('paid');
    expect(itauSum.currentBalanceCents).toBe(70_000);
  });

  it('estorno de compra ajusta o consumo líquido e a fatura', () => {
    const txs: Transaction[] = [
      {
        id: 'tx-1',
        type: 'card_purchase',
        amountCents: 20_000,
        date: '2026-03-05',
        description: 'Compra Loja X',
        categoryId: 'cat-compras-online',
        cardId: 'card-nubank',
        invoiceMonth: '2026-03',
        status: 'confirmed',
        recurrence: 'none',
        origin: 'manual',
        createdAt: '2026-03-05T10:00:00Z',
        updatedAt: '2026-03-05T10:00:00Z',
      },
      {
        id: 'tx-2',
        type: 'refund',
        amountCents: 5_000,
        date: '2026-03-06',
        description: 'Estorno parcial Loja X',
        categoryId: 'cat-compras-online',
        cardId: 'card-nubank',
        invoiceMonth: '2026-03',
        status: 'confirmed',
        recurrence: 'none',
        origin: 'manual',
        createdAt: '2026-03-06T10:00:00Z',
        updatedAt: '2026-03-06T10:00:00Z',
      },
    ];

    const period = calculatePeriodSummary(txs);
    const invoice = calculateCardInvoiceSummary(cardNubank, '2026-03', txs, []);

    expect(period.consumptionCents).toBe(15_000);
    expect(invoice.netInvoiceCents).toBe(15_000);
  });

  it('reserva para meta não gera despesa fictícia e desconta apenas do livre disponível', () => {
    const goals: FinancialGoal[] = [
      {
        id: 'goal-1',
        name: 'Reserva de Emergência',
        targetAmountCents: 500_000,
        currentAmountCents: 40_000, // R$ 400,00 reservados
        startDate: '2026-03-01',
        monthlyContributionCents: 20_000,
        priority: 'high',
        isCompleted: false,
        createdAt: '2026-03-01T00:00:00Z',
        updatedAt: '2026-03-01T00:00:00Z',
      },
    ];

    const safe = calculateSafeToSpend({
      accounts: [accItau],
      transactions: [],
      transfers: [],
      cards: [],
      invoices: [],
      debts: [],
      goals,
      recurringIncomes: [],
      recurringExpenses: [],
      referenceDate: new Date('2026-03-10T12:00:00'),
    });

    expect(safe.liquidBalanceCents).toBe(100_000);
    expect(safe.reservedGoalsCents).toBe(40_000);
    expect(safe.estimatedFreeCents).toBe(60_000);
  });
});
