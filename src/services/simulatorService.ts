import type { Cents, Debt } from '../types/finance';

export interface PurchaseSimulationInput {
  amountCents: Cents;
  installments: number;
  paymentMethod: 'cash' | 'card';
  currentFreeCents: Cents;
  monthlyIncomeCents: Cents;
}

export interface PurchaseSimulationResult {
  installmentValueCents: Cents;
  immediateImpactCents: Cents;
  remainingFreeCents: Cents;
  monthlyIncomeCommitmentPct: number;
  fitsInFreeBalance: boolean;
}

export function simulatePurchase(input: PurchaseSimulationInput): PurchaseSimulationResult {
  const safeInstallments = Math.max(1, input.installments);
  const installmentValueCents =
    input.paymentMethod === 'cash'
      ? input.amountCents
      : Math.round(input.amountCents / safeInstallments);
  const immediateImpactCents =
    input.paymentMethod === 'cash' ? input.amountCents : installmentValueCents;
  const remainingFreeCents = input.currentFreeCents - immediateImpactCents;
  const monthlyIncomeCommitmentPct =
    input.monthlyIncomeCents > 0
      ? Math.round((installmentValueCents / input.monthlyIncomeCents) * 100)
      : 0;

  return {
    installmentValueCents,
    immediateImpactCents,
    remainingFreeCents,
    monthlyIncomeCommitmentPct,
    fitsInFreeBalance: remainingFreeCents >= 0,
  };
}

export interface SavingsSimulationInput {
  initialCents: Cents;
  monthlyCents: Cents;
  months: number;
  annualYieldPct?: number; // opcional; se 0/undefined, sem rendimentos
}

export interface SavingsSimulationPoint {
  month: number;
  totalContributedCents: Cents;
  totalAccumulatedCents: Cents;
}

export function simulateSavings(input: SavingsSimulationInput): {
  points: SavingsSimulationPoint[];
  finalAmountCents: Cents;
  totalContributedCents: Cents;
  totalYieldCents: Cents;
} {
  const months = Math.max(1, input.months);
  const monthlyRate =
    input.annualYieldPct && input.annualYieldPct > 0
      ? Math.pow(1 + input.annualYieldPct / 100, 1 / 12) - 1
      : 0;

  let current = input.initialCents;
  let contributed = input.initialCents;
  const points: SavingsSimulationPoint[] = [];

  for (let m = 1; m <= months; m += 1) {
    if (monthlyRate > 0) {
      current = Math.round(current * (1 + monthlyRate));
    }
    current += input.monthlyCents;
    contributed += input.monthlyCents;
    points.push({
      month: m,
      totalContributedCents: contributed,
      totalAccumulatedCents: current,
    });
  }

  return {
    points,
    finalAmountCents: current,
    totalContributedCents: contributed,
    totalYieldCents: Math.max(0, current - contributed),
  };
}

export interface DebtPayoffSimulation {
  debtName: string;
  remainingCents: Cents;
  monthsNormal: number | null;
  monthsWithExtra: number | null;
  monthsSaved: number;
  note: string;
}

export function simulateDebtPayoff(
  debts: Debt[],
  extraMonthlyPaymentCents: Cents,
  strategy: 'highest_interest' | 'smallest_balance',
): DebtPayoffSimulation[] {
  const active = debts.filter((d) => d.status !== 'paid' && !d.isPreExistingPaid);
  const sorted = [...active].sort((a, b) => {
    if (strategy === 'highest_interest') {
      return (b.monthlyInterestRate ?? 0) - (a.monthlyInterestRate ?? 0);
    }
    const remA = Math.max(0, a.updatedAmountCents - a.paidAmountCents);
    const remB = Math.max(0, b.updatedAmountCents - b.paidAmountCents);
    return remA - remB;
  });

  return sorted.map((d, idx) => {
    const remainingCents = Math.max(0, d.updatedAmountCents - d.paidAmountCents);
    const baseInstallment = d.installmentAmountCents || 0;
    if (baseInstallment <= 0) {
      return {
        debtName: d.name,
        remainingCents,
        monthsNormal: null,
        monthsWithExtra: extraMonthlyPaymentCents > 0 ? Math.ceil(remainingCents / extraMonthlyPaymentCents) : null,
        monthsSaved: 0,
        note: 'Valor da parcela mensal não informado; cálculo exato de prazo indisponível.',
      };
    }

    const monthsNormal = Math.ceil(remainingCents / baseInstallment);
    const extraForThis = idx === 0 ? extraMonthlyPaymentCents : 0;
    const monthsWithExtra = Math.ceil(remainingCents / (baseInstallment + extraForThis));
    return {
      debtName: d.name,
      remainingCents,
      monthsNormal,
      monthsWithExtra,
      monthsSaved: Math.max(0, monthsNormal - monthsWithExtra),
      note:
        d.monthlyInterestRate !== undefined
          ? `Taxa informada: ${d.monthlyInterestRate}% a.m. (sem simulação de juros não informados).`
          : 'Cálculo linear sem taxa de juros informada.',
    };
  });
}
