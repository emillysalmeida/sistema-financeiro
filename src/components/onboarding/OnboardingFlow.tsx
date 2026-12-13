import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Lock, Plus, Sparkles, Trash2 } from 'lucide-react';
import { db } from '../../db/database';
import { useFaline } from '../../context/FalineContext';
import { createPasswordVerifier } from '../../services/cryptoService';
import type { AccountType } from '../../types/finance';
import { formatCurrencyBRL, generateId, parseMoneyToCents, toISODate } from '../../utils/formatters';
import { FalineLogo } from '../brand/FalineLogo';
import { ACCOUNT_TYPE_LABELS } from '../modals/AccountAndInstitutionModal';
import { Button, Card } from '../ui/Primitives';

interface DraftIncome {
  id: string;
  name: string;
  amountCents: number;
  day: number;
  isBenefit: boolean;
}

interface DraftAccount {
  id: string;
  institutionId: string;
  customBankName?: string;
  name: string;
  type: AccountType;
  initialBalanceCents: number;
}

interface DraftCard {
  id: string;
  institutionId: string;
  name: string;
  limitCents: number;
  closingDay: number;
  dueDay: number;
}

export function OnboardingFlow({ onComplete }: { onComplete: () => void }) {
  const { institutions, settings, setTheme } = useFaline();

  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [savingsGoal, setSavingsGoal] = useState('');

  // Rendas
  const [incomes, setIncomes] = useState<DraftIncome[]>([]);
  const [incName, setIncName] = useState('Salário');
  const [incAmount, setIncAmount] = useState('');
  const [incDay, setIncDay] = useState('5');
  const [incBenefit, setIncBenefit] = useState(false);

  // Contas
  const [draftAccounts, setDraftAccounts] = useState<DraftAccount[]>([]);
  const [accInstId, setAccInstId] = useState('inst-itau');
  const [accCustomBank, setAccCustomBank] = useState('');
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('checking');
  const [accBalance, setAccBalance] = useState('');

  // Cartões e Metas/Dívidas rápidas
  const [draftCards, setDraftCards] = useState<DraftCard[]>([]);
  const [cardInstId, setCardInstId] = useState('inst-nubank');
  const [cardName, setCardName] = useState('');
  const [cardLimit, setCardLimit] = useState('');
  const [cardClosing, setCardClosing] = useState('1');
  const [cardDue, setCardDue] = useState('8');
  const [firstGoalName, setFirstGoalName] = useState('');
  const [firstGoalTarget, setFirstGoalTarget] = useState('');

  // Categorias extras e Senha
  const [extraCategory, setExtraCategory] = useState('');
  const [extraCategories, setExtraCategories] = useState<string[]>([]);
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const addDraftIncome = () => {
    const cents = parseMoneyToCents(incAmount);
    if (!incName.trim() || cents <= 0) return;
    setIncomes((prev) => [
      ...prev,
      {
        id: generateId(),
        name: incName.trim(),
        amountCents: cents,
        day: Math.min(31, Math.max(1, Number(incDay) || 5)),
        isBenefit: incBenefit,
      },
    ]);
    setIncName('');
    setIncAmount('');
    setIncBenefit(false);
  };

  const addDraftAccount = () => {
    const inst = institutions.find((i) => i.id === accInstId);
    const label =
      accName.trim() ||
      (accInstId === 'inst-outros' && accCustomBank.trim()
        ? `Conta ${accCustomBank.trim()}`
        : `Conta ${inst?.name ?? 'Principal'}`);
    setDraftAccounts((prev) => [
      ...prev,
      {
        id: generateId(),
        institutionId: accInstId,
        customBankName: accCustomBank.trim() || undefined,
        name: label,
        type: accType,
        initialBalanceCents: parseMoneyToCents(accBalance),
      },
    ]);
    setAccName('');
    setAccBalance('');
    setAccCustomBank('');
  };

  const addDraftCard = () => {
    const inst = institutions.find((i) => i.id === cardInstId);
    const label = cardName.trim() || `Cartão ${inst?.name ?? 'Crédito'}`;
    setDraftCards((prev) => [
      ...prev,
      {
        id: generateId(),
        institutionId: cardInstId,
        name: label,
        limitCents: parseMoneyToCents(cardLimit),
        closingDay: Math.min(31, Math.max(1, Number(cardClosing) || 1)),
        dueDay: Math.min(31, Math.max(1, Number(cardDue) || 8)),
      },
    ]);
    setCardName('');
    setCardLimit('');
  };

  const finishOnboarding = async () => {
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const today = toISODate();

      // Se digitou renda mas não clicou em "+", adiciona automaticamente
      const allIncomes = [...incomes];
      if (incAmount.trim() && parseMoneyToCents(incAmount) > 0) {
        allIncomes.push({
          id: generateId(),
          name: incName.trim() || 'Renda principal',
          amountCents: parseMoneyToCents(incAmount),
          day: Math.min(31, Math.max(1, Number(incDay) || 5)),
          isBenefit: incBenefit,
        });
      }

      const netIncomeTotal = allIncomes
        .filter((i) => !i.isBenefit)
        .reduce((s, i) => s + i.amountCents, 0);
      const primaryDay = allIncomes[0]?.day ?? 5;

      await db.profile.update('default', {
        name: name.trim(),
        monthlyNetIncomeCents: netIncomeTotal,
        salaryDay: primaryDay,
        monthlySavingsGoalCents: parseMoneyToCents(savingsGoal),
        onboardingCompleted: true,
        updatedAt: now,
      });

      // Salva contas escolhidas pela pessoa (sem impor bancos fixos)
      for (const acc of draftAccounts) {
        let finalInstId = acc.institutionId;
        if (acc.customBankName) {
          finalInstId = `inst-${generateId().slice(0, 8)}`;
          await db.institutions.put({
            id: finalInstId,
            name: acc.customBankName,
            customName: acc.customBankName,
            shortName: acc.customBankName.slice(0, 3).toUpperCase(),
            color: '#426B89',
            icon: 'Building2',
            supportsAccount: true,
            supportsCard: true,
            isDefault: false,
            isCustom: true,
            createdAt: now,
          });
        }
        await db.accounts.put({
          id: acc.id,
          institutionId: finalInstId,
          name: acc.name,
          type: acc.type,
          initialBalanceCents: acc.initialBalanceCents,
          balanceDate: today,
          lastUpdatedAt: now,
          isRestrictedBenefit: acc.type === 'benefit',
          includeInConsolidatedBalance: acc.type !== 'benefit',
          isArchived: false,
          createdAt: now,
        });
      }

      // Salva fontes de renda recorrentes
      for (const inc of allIncomes) {
        await db.recurringIncomes.put({
          id: inc.id,
          name: inc.name,
          incomeType: inc.isBenefit ? 'benefit' : 'salary',
          amountCents: inc.amountCents,
          categoryId: inc.isBenefit ? 'cat-beneficios' : 'cat-salario',
          frequency: 'monthly',
          startDate: today,
          expectedDay: inc.day,
          accountId: draftAccounts[0]?.id,
          isRestricted: inc.isBenefit,
          isActive: true,
          createdAt: now,
        });
      }

      // Salva cartões escolhidos
      for (const c of draftCards) {
        const inst = institutions.find((i) => i.id === c.institutionId);
        await db.creditCards.put({
          id: c.id,
          institutionId: c.institutionId,
          name: c.name,
          limitCents: c.limitCents,
          closingDay: c.closingDay,
          dueDay: c.dueDay,
          color: inst?.color ?? '#426B89',
          isArchived: false,
          createdAt: now,
        });
      }

      // Meta inicial opcional
      if (firstGoalName.trim() && parseMoneyToCents(firstGoalTarget) > 0) {
        await db.goals.put({
          id: generateId(),
          name: firstGoalName.trim(),
          targetAmountCents: parseMoneyToCents(firstGoalTarget),
          currentAmountCents: 0,
          startDate: today,
          monthlyContributionCents: parseMoneyToCents(savingsGoal),
          priority: 'high',
          isCompleted: false,
          createdAt: now,
          updatedAt: now,
        });
      }

      // Categorias personalizadas criadas no onboarding
      for (const catLabel of extraCategories) {
        await db.categories.put({
          id: generateId(),
          name: catLabel,
          kind: 'expense',
          icon: 'Tag',
          color: '#426B89',
          isEssential: false,
          isFixed: false,
          isArchived: false,
          excludeFromCutSuggestions: false,
          subcategories: [],
        });
      }

      if (password.trim().length >= 4) {
        const { saltBase64, verifierBase64 } = await createPasswordVerifier(password.trim());
        await db.settings.update('default', {
          encryptionEnabled: true,
          passwordSalt: saltBase64,
          passwordVerifier: verifierBase64,
          updatedAt: now,
        });
      }
      onComplete();
    } finally {
      setSaving(false);
    }
  };

  const totalSteps = 5;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-faline-cream px-4 py-8 dark:bg-zinc-950">
      <div className="w-full max-w-md space-y-5">
        <div className="flex flex-col items-center text-center">
          <FalineLogo variant="main" size="lg" />
          <p className="mt-2 text-sm text-faline-taupe dark:text-zinc-400">
            Sua vida financeira, no seu ritmo.
          </p>
        </div>

        <Card className="p-6">
          <div className="mb-5 flex items-center justify-between text-xs font-medium text-faline-taupe">
            <span>
              Etapa {step + 1} de {totalSteps}
            </span>
            <div className="flex gap-1.5">
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className={`h-1.5 w-5 rounded-full transition-colors ${
                    i <= step ? 'bg-faline-deep' : 'bg-faline-beige/50 dark:bg-zinc-700'
                  }`}
                />
              ))}
            </div>
          </div>

          {step === 0 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-faline-deep dark:text-faline-blue">
                <Sparkles className="h-5 w-5" />
                <h1 className="text-lg font-semibold text-faline-coffee dark:text-faline-cream">
                  Boas-vindas à Faline
                </h1>
              </div>
              <p className="text-sm leading-relaxed text-faline-taupe dark:text-zinc-400">
                Esta instalação é 100% sua, privada e independente. Seus dados ficam apenas neste
                aparelho, sem bancos impostos e sem saldos fictícios.
              </p>
              <div>
                <label className="mb-1 block text-xs font-medium text-faline-taupe">
                  Como você prefere ser chamada(o)?
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome (opcional)"
                  className="w-full rounded-xl border border-border-soft bg-faline-cream/50 px-3.5 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-faline-taupe">
                  Aparência preferida
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                      settings?.theme !== 'dark'
                        ? 'border-faline-deep bg-faline-blue/20 text-faline-deep'
                        : 'border-border-soft dark:border-zinc-700'
                    }`}
                  >
                    Modo Claro (Creme)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('dark')}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                      settings?.theme === 'dark'
                        ? 'border-faline-blue bg-faline-blue/20 text-faline-blue'
                        : 'border-border-soft dark:border-zinc-700'
                    }`}
                  >
                    Modo Escuro
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3.5">
              <h2 className="text-lg font-semibold">Fontes de renda e benefícios</h2>
              <p className="text-xs text-faline-taupe dark:text-zinc-400">
                Adicione uma ou mais fontes de renda (salário, freelance, vale-alimentação) com a
                data prevista.
              </p>

              <div className="space-y-2 rounded-xl border border-border-soft p-3 dark:border-zinc-700">
                <input
                  type="text"
                  value={incName}
                  onChange={(e) => setIncName(e.target.value)}
                  placeholder="Descrição (ex: Salário, Freelance, VA)"
                  className="w-full rounded-lg border border-border-soft bg-faline-cream/40 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={incAmount}
                    onChange={(e) => setIncAmount(e.target.value)}
                    placeholder="Valor R$ (ex: 3.500,00)"
                    className="w-full rounded-lg border border-border-soft bg-faline-cream/40 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  />
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={incDay}
                    onChange={(e) => setIncDay(e.target.value)}
                    placeholder="Dia receb."
                    className="w-full rounded-lg border border-border-soft bg-faline-cream/40 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <label className="flex items-center gap-1.5 text-[11px] text-faline-taupe">
                    <input
                      type="checkbox"
                      checked={incBenefit}
                      onChange={(e) => setIncBenefit(e.target.checked)}
                    />
                    Benefício restrito (VA/VR)
                  </label>
                  <Button size="sm" variant="secondary" onClick={addDraftIncome}>
                    <Plus className="h-3.5 w-3.5" />
                    Adicionar renda
                  </Button>
                </div>
              </div>

              {incomes.length > 0 && (
                <div className="space-y-1.5">
                  {incomes.map((inc) => (
                    <div
                      key={inc.id}
                      className="flex items-center justify-between rounded-xl bg-surface-muted px-3 py-2 text-xs dark:bg-zinc-800"
                    >
                      <span>
                        {inc.name} (dia {inc.day})
                      </span>
                      <div className="flex items-center gap-2">
                        <strong>{formatCurrencyBRL(inc.amountCents)}</strong>
                        <button
                          type="button"
                          onClick={() =>
                            setIncomes((prev) => prev.filter((x) => x.id !== inc.id))
                          }
                          className="text-status-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3.5">
              <h2 className="text-lg font-semibold">Suas contas bancárias</h2>
              <p className="text-xs text-faline-taupe dark:text-zinc-400">
                Escolha apenas os bancos que você realmente utiliza (inclusive mais de uma conta do
                mesmo banco).
              </p>

              <div className="space-y-2 rounded-xl border border-border-soft p-3 dark:border-zinc-700">
                <select
                  value={accInstId}
                  onChange={(e) => setAccInstId(e.target.value)}
                  className="w-full rounded-lg border border-border-soft bg-faline-cream/40 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                >
                  {institutions.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.customName || i.name}
                    </option>
                  ))}
                </select>
                {accInstId === 'inst-outros' && (
                  <input
                    type="text"
                    value={accCustomBank}
                    onChange={(e) => setAccCustomBank(e.target.value)}
                    placeholder="Nome da instituição personalizada"
                    className="w-full rounded-lg border border-border-soft bg-faline-cream/40 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  />
                )}
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={accName}
                    onChange={(e) => setAccName(e.target.value)}
                    placeholder="Apelido (opc.)"
                    className="w-full rounded-lg border border-border-soft bg-faline-cream/40 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  />
                  <select
                    value={accType}
                    onChange={(e) => setAccType(e.target.value as AccountType)}
                    className="w-full rounded-lg border border-border-soft bg-faline-cream/40 px-2 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  >
                    {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={accBalance}
                    onChange={(e) => setAccBalance(e.target.value)}
                    placeholder="Saldo atual R$ (0,00)"
                    className="flex-1 rounded-lg border border-border-soft bg-faline-cream/40 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  />
                  <Button size="sm" variant="secondary" onClick={addDraftAccount}>
                    <Plus className="h-3.5 w-3.5" />
                    Incluir
                  </Button>
                </div>
              </div>

              {draftAccounts.length > 0 && (
                <div className="space-y-1.5">
                  {draftAccounts.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between rounded-xl bg-surface-muted px-3 py-2 text-xs dark:bg-zinc-800"
                    >
                      <span>{a.name}</span>
                      <div className="flex items-center gap-2">
                        <strong>{formatCurrencyBRL(a.initialBalanceCents)}</strong>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftAccounts((prev) => prev.filter((x) => x.id !== a.id))
                          }
                          className="text-status-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3.5">
              <h2 className="text-lg font-semibold">Cartões e objetivos (opcional)</h2>
              <div className="space-y-2 rounded-xl border border-border-soft p-3 dark:border-zinc-700">
                <p className="text-xs font-medium">Adicionar cartão de crédito</p>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={cardInstId}
                    onChange={(e) => setCardInstId(e.target.value)}
                    className="rounded-lg border border-border-soft bg-faline-cream/40 px-2 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  >
                    {institutions.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.customName || i.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={cardName}
                    onChange={(e) => setCardName(e.target.value)}
                    placeholder="Nome do cartão"
                    className="rounded-lg border border-border-soft bg-faline-cream/40 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={cardLimit}
                    onChange={(e) => setCardLimit(e.target.value)}
                    placeholder="Limite R$"
                    className="rounded-lg border border-border-soft bg-faline-cream/40 px-2 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  />
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={cardClosing}
                    onChange={(e) => setCardClosing(e.target.value)}
                    placeholder="Fecha"
                    title="Dia de fechamento"
                    className="rounded-lg border border-border-soft bg-faline-cream/40 px-2 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  />
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={cardDue}
                    onChange={(e) => setCardDue(e.target.value)}
                    placeholder="Vence"
                    title="Dia de vencimento"
                    className="rounded-lg border border-border-soft bg-faline-cream/40 px-2 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
                <Button size="sm" variant="secondary" onClick={addDraftCard} className="w-full">
                  <Plus className="h-3.5 w-3.5" />
                  Incluir cartão
                </Button>
              </div>

              {draftCards.length > 0 && (
                <div className="space-y-1">
                  {draftCards.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-xl bg-surface-muted px-3 py-1.5 text-xs dark:bg-zinc-800"
                    >
                      <span>
                        {c.name} (vence dia {c.dueDay})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftCards((prev) => prev.filter((x) => x.id !== c.id))
                        }
                        className="text-status-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="mb-1 block text-[11px] text-faline-taupe">
                    Meta economia mensal
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={savingsGoal}
                    onChange={(e) => setSavingsGoal(e.target.value)}
                    placeholder="R$ 0,00"
                    className="w-full rounded-xl border border-border-soft bg-faline-cream/40 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-faline-taupe">
                    1º Objetivo (ex: Reserva)
                  </label>
                  <input
                    type="text"
                    value={firstGoalName}
                    onChange={(e) => setFirstGoalName(e.target.value)}
                    placeholder="Nome do objetivo"
                    className="w-full rounded-xl border border-border-soft bg-faline-cream/40 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
              </div>
              {firstGoalName.trim() && (
                <input
                  type="text"
                  inputMode="decimal"
                  value={firstGoalTarget}
                  onChange={(e) => setFirstGoalTarget(e.target.value)}
                  placeholder="Valor alvo do objetivo (R$)"
                  className="w-full rounded-xl border border-border-soft bg-faline-cream/40 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
              )}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold">Categorias extras (opcional)</h2>
                <p className="mt-0.5 text-xs text-faline-taupe">
                  A Faline já traz 21 categorias editáveis. Deseja criar alguma específica agora?
                </p>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={extraCategory}
                    onChange={(e) => setExtraCategory(e.target.value)}
                    placeholder="Ex: Terapia, Academia, Condomínio..."
                    className="flex-1 rounded-xl border border-border-soft bg-faline-cream/50 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const clean = extraCategory.trim();
                      if (clean && !extraCategories.includes(clean)) {
                        setExtraCategories([...extraCategories, clean]);
                        setExtraCategory('');
                      }
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
                {extraCategories.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {extraCategories.map((c) => (
                      <span
                        key={c}
                        className="rounded-full bg-faline-blue/20 px-2.5 py-0.5 text-[11px] text-faline-deep dark:text-faline-blue"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="border-t border-border-soft pt-3 dark:border-zinc-800">
                <div className="flex items-center gap-2 text-faline-deep dark:text-faline-blue">
                  <Lock className="h-4 w-4" />
                  <h2 className="text-sm font-semibold text-faline-coffee dark:text-faline-cream">
                    Senha local de proteção (opcional)
                  </h2>
                </div>
                <p className="mt-1 text-xs text-faline-taupe dark:text-zinc-400">
                  Criptografia PBKDF2 + AES-GCM no próprio aparelho.
                </p>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mín. 4 caracteres (ou deixe em branco)"
                  className="mt-2 w-full rounded-xl border border-border-soft bg-faline-cream/50 px-3.5 py-2.5 text-sm outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
            </div>
          )}

          <div className="mt-6 flex items-center justify-between gap-2">
            {step > 0 ? (
              <Button variant="ghost" size="sm" onClick={() => setStep((s) => s - 1)}>
                <ArrowLeft className="h-4 w-4" />
                Voltar
              </Button>
            ) : (
              <Button variant="ghost" size="sm" onClick={finishOnboarding} disabled={saving}>
                Pular tudo
              </Button>
            )}

            <div className="flex items-center gap-2">
              {step > 0 && step < totalSteps - 1 && (
                <Button variant="ghost" size="sm" onClick={finishOnboarding} disabled={saving}>
                  Concluir agora
                </Button>
              )}
              {step < totalSteps - 1 ? (
                <Button size="sm" onClick={() => setStep((s) => s + 1)}>
                  Continuar
                  <ArrowRight className="h-4 w-4" />
                </Button>
              ) : (
                <Button size="sm" onClick={finishOnboarding} disabled={saving}>
                  <Check className="h-4 w-4" />
                  {saving ? 'Preparando...' : 'Começar a usar'}
                </Button>
              )}
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}
