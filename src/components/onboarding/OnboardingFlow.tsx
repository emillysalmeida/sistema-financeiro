import { useState } from 'react';
import { ArrowRight, Check, Lock, Sparkles } from 'lucide-react';
import { db } from '../../db/database';
import { createPasswordVerifier } from '../../services/cryptoService';
import { parseMoneyToCents } from '../../utils/formatters';
import { FalineLogo } from '../brand/FalineLogo';
import { Button, Card } from '../ui/Primitives';

export function OnboardingFlow({ onComplete }: { onComplete: () => void }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [income, setIncome] = useState('');
  const [salaryDay, setSalaryDay] = useState('5');
  const [savingsGoal, setSavingsGoal] = useState('');
  const [itauBalance, setItauBalance] = useState('');
  const [nubankBalance, setNubankBalance] = useState('');
  const [mpBalance, setMpBalance] = useState('');
  const [nubankLimit, setNubankLimit] = useState('');
  const [mpLimit, setMpLimit] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const finishOnboarding = async () => {
    setSaving(true);
    try {
      const now = new Date().toISOString();
      await db.profile.update('default', {
        name: name.trim(),
        monthlyNetIncomeCents: parseMoneyToCents(income),
        salaryDay: Math.min(31, Math.max(1, Number(salaryDay) || 5)),
        monthlySavingsGoalCents: parseMoneyToCents(savingsGoal),
        onboardingCompleted: true,
        updatedAt: now,
      });

      if (itauBalance.trim()) {
        await db.accounts.update('acc-itau', {
          initialBalanceCents: parseMoneyToCents(itauBalance),
          lastUpdatedAt: now,
        });
      }
      if (nubankBalance.trim()) {
        await db.accounts.update('acc-nubank', {
          initialBalanceCents: parseMoneyToCents(nubankBalance),
          lastUpdatedAt: now,
        });
      }
      if (mpBalance.trim()) {
        await db.accounts.update('acc-mercadopago', {
          initialBalanceCents: parseMoneyToCents(mpBalance),
          lastUpdatedAt: now,
        });
      }
      if (nubankLimit.trim()) {
        await db.creditCards.update('card-nubank', {
          limitCents: parseMoneyToCents(nubankLimit),
        });
      }
      if (mpLimit.trim()) {
        await db.creditCards.update('card-mercadopago', {
          limitCents: parseMoneyToCents(mpLimit),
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

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-faline-cream px-4 py-8 dark:bg-zinc-950">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <FalineLogo variant="main" size="lg" />
          <p className="mt-2 text-sm text-faline-taupe dark:text-zinc-400">
            Sua vida financeira, no seu ritmo.
          </p>
        </div>

        <Card className="p-6">
          <div className="mb-5 flex items-center justify-between text-xs font-medium text-faline-taupe">
            <span>Etapa {step + 1} de 4</span>
            <div className="flex gap-1.5">
              {[0, 1, 2, 3].map((i) => (
                <span
                  key={i}
                  className={`h-1.5 w-6 rounded-full transition-colors ${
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
                Seus dados ficam salvos apenas no seu dispositivo, sem servidores externos e sem
                custos mensais. Tudo começa zerado e você preenche apenas o que quiser agora.
              </p>
              <div>
                <label className="mb-1 block text-sm font-medium">Como posso te chamar?</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome (opcional)"
                  className="w-full rounded-xl border border-border-soft bg-faline-cream/50 px-3.5 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Renda e economia mensal</h2>
              <p className="text-sm text-faline-taupe dark:text-zinc-400">
                Essas referências ajudam a calcular quanto realmente está livre até o próximo
                recebimento.
              </p>
              <div>
                <label className="mb-1 block text-sm font-medium">Renda mensal líquida (R$)</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={income}
                  onChange={(e) => setIncome(e.target.value)}
                  placeholder="Ex: 4.500,00"
                  className="w-full rounded-xl border border-border-soft bg-faline-cream/50 px-3.5 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm font-medium">Dia do salário</label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={salaryDay}
                    onChange={(e) => setSalaryDay(e.target.value)}
                    className="w-full rounded-xl border border-border-soft bg-faline-cream/50 px-3.5 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium">Meta economia (R$)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={savingsGoal}
                    onChange={(e) => setSavingsGoal(e.target.value)}
                    placeholder="Ex: 500,00"
                    className="w-full rounded-xl border border-border-soft bg-faline-cream/50 px-3.5 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <h2 className="text-lg font-semibold">Contas e cartões iniciais</h2>
              <p className="text-sm text-faline-taupe dark:text-zinc-400">
                Informe os saldos atuais e limites se desejar. Você poderá editar ou importar
                extratos depois.
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">Saldo Itaú</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={itauBalance}
                    onChange={(e) => setItauBalance(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-xl border border-border-soft bg-faline-cream/50 px-3 py-2 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Saldo Nubank</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={nubankBalance}
                    onChange={(e) => setNubankBalance(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-xl border border-border-soft bg-faline-cream/50 px-3 py-2 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Saldo Mercado Pago</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={mpBalance}
                    onChange={(e) => setMpBalance(e.target.value)}
                    placeholder="0,00"
                    className="w-full rounded-xl border border-border-soft bg-faline-cream/50 px-3 py-2 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">Limite Cartão Nubank</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={nubankLimit}
                    onChange={(e) => setNubankLimit(e.target.value)}
                    placeholder="Opcional"
                    className="w-full rounded-xl border border-border-soft bg-faline-cream/50 px-3 py-2 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Limite Mercado Pago</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={mpLimit}
                    onChange={(e) => setMpLimit(e.target.value)}
                    placeholder="Opcional"
                    className="w-full rounded-xl border border-border-soft bg-faline-cream/50 px-3 py-2 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-faline-deep dark:text-faline-blue">
                <Lock className="h-5 w-5" />
                <h2 className="text-lg font-semibold text-faline-coffee dark:text-faline-cream">
                  Senha de proteção (opcional)
                </h2>
              </div>
              <p className="text-sm text-faline-taupe dark:text-zinc-400">
                Defina uma senha local para bloquear o aplicativo por inatividade. A validação usa
                criptografia PBKDF2 + AES-GCM no próprio aparelho.
              </p>
              <div>
                <label className="mb-1 block text-sm font-medium">
                  Senha do aplicativo (mín. 4 caracteres)
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Deixe em branco para configurar depois"
                  className="w-full rounded-xl border border-border-soft bg-faline-cream/50 px-3.5 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
                />
              </div>
            </div>
          )}

          <div className="mt-6 flex items-center justify-between gap-3">
            <Button variant="ghost" onClick={finishOnboarding} disabled={saving}>
              Pular por agora
            </Button>

            {step < 3 ? (
              <Button onClick={() => setStep((s) => s + 1)}>
                Continuar
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={finishOnboarding} disabled={saving}>
                <Check className="h-4 w-4" />
                {saving ? 'Preparando...' : 'Começar a usar'}
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
