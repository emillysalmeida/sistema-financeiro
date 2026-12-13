import React, { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CreditCard,
  Landmark,
  Plus,
  Tag,
  Upload,
} from 'lucide-react';
import { useFaline } from '../../context/FalineContext';
import type {
  ExpenseEssentiality,
  ExpenseFrequency,
  ExpenseRecurrenceClass,
} from '../../types/finance';
import { parseMoneyToCents, toISODate } from '../../utils/formatters';
import { Button, Modal } from '../ui/Primitives';

export type QuickActionKind = 'income' | 'expense' | 'transfer' | 'card_purchase';

export function QuickActionModal({
  open,
  onClose,
  initialKind = 'expense',
  onOpenImport,
  onOpenNewAccount,
  onOpenNewCard,
  onOpenCategories,
}: {
  open: boolean;
  onClose: () => void;
  initialKind?: QuickActionKind;
  onOpenImport: () => void;
  onOpenNewAccount: () => void;
  onOpenNewCard: () => void;
  onOpenCategories: () => void;
}) {
  const {
    accounts,
    creditCards,
    categories,
    createTransaction,
    createInlineCategory,
    createInstallmentPurchase,
    createInternalTransfer,
  } = useFaline();

  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const activeCards = creditCards.filter((c) => !c.isArchived);

  const [kind, setKind] = useState<QuickActionKind>(initialKind);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(toISODate());
  const [accountId, setAccountId] = useState(activeAccounts[0]?.id ?? '');
  const [toAccountId, setToAccountId] = useState(activeAccounts[1]?.id ?? '');
  const [cardId, setCardId] = useState(activeCards[0]?.id ?? '');
  const [installments, setInstallments] = useState('1');
  const [categoryId, setCategoryId] = useState('cat-alimentacao');
  const [subcategory, setSubcategory] = useState('');

  // Classificações independentes da despesa
  const [essentiality, setEssentiality] = useState<ExpenseEssentiality>('essential');
  const [frequency, setFrequency] = useState<ExpenseFrequency>('variable');
  const [recurrenceClass, setRecurrenceClass] =
    useState<ExpenseRecurrenceClass>('occasional');

  // Criação inline de categoria sem sair do formulário
  const [showInlineCat, setShowInlineCat] = useState(false);
  const [inlineCatName, setInlineCatName] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (open) {
      setKind(initialKind);
      setFormError('');
      if (!accountId && activeAccounts[0]) setAccountId(activeAccounts[0].id);
      if (!toAccountId && activeAccounts[1]) setToAccountId(activeAccounts[1].id);
      if (!cardId && activeCards[0]) setCardId(activeCards[0].id);
    }
  }, [open, initialKind, activeAccounts, activeCards, accountId, toAccountId, cardId]);

  const availableCategories = categories.filter(
    (c) => !c.isArchived && c.kind === (kind === 'income' ? 'income' : 'expense'),
  );
  const selectedCategory = categories.find((c) => c.id === categoryId);

  const handleCreateInlineCat = async () => {
    if (!inlineCatName.trim()) return;
    const newId = await createInlineCategory({
      name: inlineCatName.trim(),
      kind: kind === 'income' ? 'income' : 'expense',
      isEssential: essentiality === 'essential',
      isFixed: frequency === 'fixed',
    });
    setCategoryId(newId);
    setInlineCatName('');
    setShowInlineCat(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const amountCents = parseMoneyToCents(amount);
    if (amountCents <= 0) {
      setFormError('Informe um valor maior que zero.');
      return;
    }

    if ((kind === 'expense' || kind === 'income') && !accountId && activeAccounts.length > 0) {
      setFormError('Selecione uma conta bancária.');
      return;
    }
    if (kind === 'transfer') {
      if (activeAccounts.length < 2) {
        setFormError('Cadastre pelo menos duas contas para realizar uma transferência.');
        return;
      }
      if (accountId === toAccountId) {
        setFormError('A conta de destino deve ser diferente da conta de origem.');
        return;
      }
    }
    if (kind === 'card_purchase' && !cardId) {
      setFormError('Cadastre um cartão de crédito primeiro.');
      return;
    }

    setSaving(true);
    try {
      const targetCatId =
        availableCategories.some((c) => c.id === categoryId)
          ? categoryId
          : availableCategories[0]?.id ?? (kind === 'income' ? 'cat-salario' : 'cat-outros');

      if (kind === 'transfer') {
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
          categoryId: targetCatId,
        });
      } else {
        await createTransaction({
          type: kind === 'income' ? 'income' : 'expense',
          amountCents,
          date,
          description: description.trim() || (kind === 'income' ? 'Receita' : 'Despesa'),
          categoryId: targetCatId,
          subcategory: subcategory || undefined,
          accountId: accountId || undefined,
          status: 'confirmed',
          recurrence: recurrenceClass === 'recurring' ? 'monthly' : 'none',
          essentiality: kind === 'expense' ? essentiality : undefined,
          frequency: kind === 'expense' ? frequency : undefined,
          recurrenceClass: kind === 'expense' ? recurrenceClass : undefined,
          origin: 'manual',
        });
      }
      setDescription('');
      setAmount('');
      setSubcategory('');
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Ação rápida">
      {/* Atalhos principais de lançamento */}
      <div className="mb-3 grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => {
            setKind('expense');
            setCategoryId('cat-alimentacao');
          }}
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
          onClick={() => {
            setKind('income');
            setCategoryId('cat-salario');
          }}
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
      </div>

      {/* Atalhos rápidos complementares (Extrato, Conta, Cartão, Categoria) */}
      <div className="mb-4 grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenImport();
          }}
          className="flex items-center justify-center gap-1 rounded-xl bg-faline-blue/20 px-2 py-1.5 text-[11px] font-medium text-faline-deep dark:text-faline-blue"
        >
          <Upload className="h-3.5 w-3.5" />
          Extrato
        </button>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenNewAccount();
          }}
          className="flex items-center justify-center gap-1 rounded-xl bg-faline-beige/35 px-2 py-1.5 text-[11px] font-medium text-faline-coffee dark:bg-zinc-800 dark:text-zinc-200"
        >
          <Landmark className="h-3.5 w-3.5" />
          + Conta
        </button>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenNewCard();
          }}
          className="flex items-center justify-center gap-1 rounded-xl bg-faline-beige/35 px-2 py-1.5 text-[11px] font-medium text-faline-coffee dark:bg-zinc-800 dark:text-zinc-200"
        >
          <CreditCard className="h-3.5 w-3.5" />
          + Cartão
        </button>
        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenCategories();
          }}
          className="flex items-center justify-center gap-1 rounded-xl bg-faline-beige/35 px-2 py-1.5 text-[11px] font-medium text-faline-coffee dark:bg-zinc-800 dark:text-zinc-200"
        >
          <Tag className="h-3.5 w-3.5" />
          Categorias
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        {formError && (
          <p className="rounded-xl bg-status-danger/10 px-3 py-2 text-xs text-status-danger">
            {formError}
          </p>
        )}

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
              kind === 'transfer' ? 'Opcional (ex: Reserva mensal)' : 'Ex: Supermercado, Salário...'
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
              {activeAccounts.length === 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenNewAccount();
                  }}
                  className="w-full rounded-xl border border-dashed border-faline-blue px-3 py-2.5 text-xs font-medium text-faline-deep"
                >
                  + Cadastrar conta
                </button>
              ) : (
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
              )}
            </div>
          )}
        </div>

        {kind === 'transfer' && activeAccounts.length > 0 && (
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
            {activeCards.length === 0 ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenNewCard();
                }}
                className="w-full rounded-xl border border-dashed border-faline-blue px-3 py-2.5 text-xs font-medium text-faline-deep"
              >
                + Cadastrar cartão de crédito
              </button>
            ) : (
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
            )}
          </div>
        )}

        {kind !== 'transfer' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-faline-taupe">Categoria</label>
              <button
                type="button"
                onClick={() => setShowInlineCat((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-medium text-faline-deep hover:underline dark:text-faline-blue"
              >
                <Plus className="h-3.5 w-3.5" />
                Criar categoria aqui
              </button>
            </div>

            {showInlineCat && (
              <div className="flex gap-2 rounded-xl bg-faline-blue/10 p-2">
                <input
                  type="text"
                  value={inlineCatName}
                  onChange={(e) => setInlineCatName(e.target.value)}
                  placeholder="Nome da nova categoria"
                  className="flex-1 rounded-lg border border-border-soft bg-surface px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                />
                <Button size="sm" onClick={handleCreateInlineCat}>
                  Criar
                </Button>
              </div>
            )}

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <select
                value={categoryId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setCategoryId(nextId);
                  setSubcategory('');
                  const found = categories.find((c) => c.id === nextId);
                  if (found) {
                    setEssentiality(found.isEssential ? 'essential' : 'non_essential');
                    setFrequency(found.isFixed ? 'fixed' : 'variable');
                    setRecurrenceClass(found.isRecurringDefault ? 'recurring' : 'occasional');
                  }
                }}
                className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
              >
                {availableCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              {selectedCategory && selectedCategory.subcategories.length > 0 && (
                <select
                  value={subcategory}
                  onChange={(e) => setSubcategory(e.target.value)}
                  className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
                >
                  <option value="">Subcategoria (opcional)</option>
                  {selectedCategory.subcategories.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        )}

        {(kind === 'expense' || kind === 'card_purchase') && (
          <div className="grid grid-cols-3 gap-2 rounded-xl bg-faline-cream/60 p-2.5 text-[11px] dark:bg-zinc-800">
            <div>
              <label className="mb-1 block text-faline-taupe">Prioridade</label>
              <select
                value={essentiality}
                onChange={(e) => setEssentiality(e.target.value as ExpenseEssentiality)}
                className="w-full rounded-lg border border-border-soft bg-surface px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
              >
                <option value="essential">Essencial</option>
                <option value="non_essential">Não essencial</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-faline-taupe">Natureza</label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as ExpenseFrequency)}
                className="w-full rounded-lg border border-border-soft bg-surface px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
              >
                <option value="variable">Variável</option>
                <option value="fixed">Fixa</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-faline-taupe">Frequência</label>
              <select
                value={recurrenceClass}
                onChange={(e) => setRecurrenceClass(e.target.value as ExpenseRecurrenceClass)}
                className="w-full rounded-lg border border-border-soft bg-surface px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
              >
                <option value="occasional">Eventual</option>
                <option value="recurring">Recorrente</option>
              </select>
            </div>
          </div>
        )}

        <Button type="submit" className="w-full" disabled={saving}>
          {saving ? 'Salvando...' : 'Confirmar registro'}
        </Button>
      </form>
    </Modal>
  );
}
