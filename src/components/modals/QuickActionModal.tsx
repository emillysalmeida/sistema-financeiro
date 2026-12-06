import React, { useState } from 'react';
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CreditCard, Upload } from 'lucide-react';
import { useFaline } from '../../context/FalineContext';
import { parseMoneyToCents, toISODate } from '../../utils/formatters';
import { Button, Modal } from '../ui/Primitives';

export type QuickActionKind = 'income' | 'expense' | 'transfer' | 'card_purchase' | 'import';

export function QuickActionModal({
  open,
  onClose,
  initialKind = 'expense',
  onOpenImport,
}: {
  open: boolean;
  onClose: () => void;
  initialKind?: QuickActionKind;
  onOpenImport: () => void;
}) {
  const {
    accounts,
    creditCards,
    categories,
    createTransaction,
    createInstallmentPurchase,
    createInternalTransfer,
  } = useFaline();

  const [kind, setKind] = useState<QuickActionKind>(initialKind);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(toISODate());
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? 'acc-itau');
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id ?? 'acc-nubank');
  const [cardId, setCardId] = useState(creditCards[0]?.id ?? 'card-nubank');
  const [installments, setInstallments] = useState('1');
  const [categoryId, setCategoryId] = useState('cat-alimentacao');
  const [saving, setSaving] = useState(false);

  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const activeCards = creditCards.filter((c) => !c.isArchived);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = parseMoneyToCents(amount);
    if (amountCents <= 0) return;
    setSaving(true);
    try {
      if (kind === 'transfer') {
        if (accountId === toAccountId) return;
        await createInternalTransfer({
          fromAccountId: accountId,
          toAccountId,
          amountCents,
          date,
          notes: description.trim() || undefined,
        });
      } else if (kind === 'card_purchase') {
        await createInstallmentPurchase({
          cardId,
          description: description.trim() || 'Compra no cartão',
          totalAmountCents: amountCents,
          totalInstallments: Math.max(1, Number(installments) || 1),
          purchaseDate: date,
          categoryId,
        });
      } else {
        await createTransaction({
          type: kind === 'income' ? 'income' : 'expense',
          amountCents,
          date,
          description: description.trim() || (kind === 'income' ? 'Receita' : 'Despesa'),
          categoryId: kind === 'income' ? 'cat-salario' : categoryId,
          accountId,
          status: 'confirmed',
          recurrence: 'none',
          origin: 'manual',
        });
      }
      setDescription('');
      setAmount('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Ação rápida">
      <div className="mb-4 grid grid-cols-5 gap-1.5">
        <button
          type="button"
          onClick={() => setKind('expense')}
          className={`flex flex-col items-center gap-1 rounded-xl p-2 text-xs font-medium ${
            kind === 'expense'
              ? 'bg-faline-deep text-white'
              : 'bg-surface text-faline-coffee dark:bg-zinc-800 dark:text-zinc-300'
          }`}
        >
          <ArrowUpRight className="h-4 w-4" />
          Despesa
        </button>
        <button
          type="button"
          onClick={() => setKind('income')}
          className={`flex flex-col items-center gap-1 rounded-xl p-2 text-xs font-medium ${
            kind === 'income'
              ? 'bg-faline-deep text-white'
              : 'bg-surface text-faline-coffee dark:bg-zinc-800 dark:text-zinc-300'
          }`}
        >
          <ArrowDownLeft className="h-4 w-4" />
          Receita
        </button>
        <button
          type="button"
          onClick={() => setKind('card_purchase')}
          className={`flex flex-col items-center gap-1 rounded-xl p-2 text-xs font-medium ${
            kind === 'card_purchase'
              ? 'bg-faline-deep text-white'
              : 'bg-surface text-faline-coffee dark:bg-zinc-800 dark:text-zinc-300'
          }`}
        >
          <CreditCard className="h-4 w-4" />
          Cartão
        </button>
        <button
          type="button"
          onClick={() => setKind('transfer')}
          className={`flex flex-col items-center gap-1 rounded-xl p-2 text-xs font-medium ${
            kind === 'transfer'
              ? 'bg-faline-deep text-white'
              : 'bg-surface text-faline-coffee dark:bg-zinc-800 dark:text-zinc-300'
          }`}
        >
          <ArrowLeftRight className="h-4 w-4" />
          Transf.
        </button>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenImport();
          }}
          className="flex flex-col items-center gap-1 rounded-xl bg-faline-blue/25 p-2 text-xs font-medium text-faline-deep dark:text-faline-blue"
        >
          <Upload className="h-4 w-4" />
          Extrato
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-medium text-faline-taupe">Valor (R$)</label>
          <input
            type="text"
            inputMode="decimal"
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0,00"
            className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 text-lg font-semibold outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-faline-taupe">Descrição</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              kind === 'transfer' ? 'Opcional (ex: Reserva para Nubank)' : 'Ex: Supermercado, Salário...'
            }
            className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">Data</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>

          {kind === 'card_purchase' ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-faline-taupe">Parcelas</label>
              <input
                type="number"
                min={1}
                max={48}
                value={installments}
                onChange={(e) => setInstallments(e.target.value)}
                className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs font-medium text-faline-taupe">
                {kind === 'transfer' ? 'Conta de origem' : 'Conta'}
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
              >
                {activeAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {kind === 'transfer' && (
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">
              Conta de destino
            </label>
            <select
              value={toAccountId}
              onChange={(e) => setToAccountId(e.target.value)}
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
            >
              {activeAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {kind === 'card_purchase' && (
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">Cartão</label>
            <select
              value={cardId}
              onChange={(e) => setCardId(e.target.value)}
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
            >
              {activeCards.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {(kind === 'expense' || kind === 'card_purchase') && (
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">Categoria</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
            >
              {categories
                .filter((c) => !c.isArchived && c.kind === 'expense')
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </div>
        )}

        <Button type="submit" className="w-full" disabled={saving}>
          {saving ? 'Salvando...' : 'Confirmar registro'}
        </Button>
      </form>
    </Modal>
  );
}
