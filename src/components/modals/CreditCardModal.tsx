import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { db } from '../../db/database';
import { useFaline } from '../../context/FalineContext';
import type { CreditCard } from '../../types/finance';
import { generateId, parseMoneyToCents } from '../../utils/formatters';
import { Button, Modal } from '../ui/Primitives';

const CARD_BRANDS = ['Mastercard', 'Visa', 'Elo', 'American Express', 'Hipercard', 'Outra'];

export function CreditCardModal({
  open,
  onClose,
  editingCard,
}: {
  open: boolean;
  onClose: () => void;
  editingCard?: CreditCard | null;
}) {
  const { institutions, accounts } = useFaline();
  const activeAccounts = accounts.filter((a) => !a.isArchived);

  const [institutionId, setInstitutionId] = useState(institutions[0]?.id ?? 'inst-nubank');
  const [name, setName] = useState('');
  const [linkedAccountId, setLinkedAccountId] = useState('');
  const [brand, setBrand] = useState('Mastercard');
  const [color, setColor] = useState('#426B89');
  const [limit, setLimit] = useState('');
  const [closingDay, setClosingDay] = useState('1');
  const [dueDay, setDueDay] = useState('8');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editingCard) {
      setInstitutionId(editingCard.institutionId);
      setName(editingCard.name);
      setLinkedAccountId(editingCard.linkedAccountId ?? '');
      setBrand(editingCard.brand ?? 'Mastercard');
      setColor(editingCard.color);
      setLimit(
        editingCard.limitCents > 0
          ? (editingCard.limitCents / 100).toFixed(2).replace('.', ',')
          : '',
      );
      setClosingDay(String(editingCard.closingDay));
      setDueDay(String(editingCard.dueDay));
      setNotes(editingCard.notes ?? '');
    } else {
      setName('');
      setLinkedAccountId('');
      setBrand('Mastercard');
      setColor('#426B89');
      setLimit('');
      setClosingDay('1');
      setDueDay('8');
      setNotes('');
    }
  }, [editingCard, open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const inst = institutions.find((i) => i.id === institutionId);
    const finalName = name.trim() || (inst ? `Cartão ${inst.customName || inst.name}` : 'Meu Cartão');
    setSaving(true);
    try {
      const payload: CreditCard = {
        id: editingCard?.id ?? generateId(),
        institutionId,
        name: finalName,
        linkedAccountId: linkedAccountId || undefined,
        brand,
        color,
        limitCents: parseMoneyToCents(limit),
        closingDay: Math.min(31, Math.max(1, Number(closingDay) || 1)),
        dueDay: Math.min(31, Math.max(1, Number(dueDay) || 8)),
        notes: notes.trim() || undefined,
        isArchived: editingCard?.isArchived ?? false,
        createdAt: editingCard?.createdAt ?? new Date().toISOString(),
      };
      await db.creditCards.put(payload);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingCard ? 'Editar cartão de crédito' : 'Cadastrar cartão de crédito'}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <p className="flex items-center gap-1.5 rounded-xl bg-faline-blue/15 p-2.5 text-[11px] text-faline-deep dark:text-faline-blue">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          A Faline nunca solicita número do cartão, código CVV ou senha bancária.
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">Instituição</label>
            <select
              value={institutionId}
              onChange={(e) => {
                const nextId = e.target.value;
                setInstitutionId(nextId);
                const inst = institutions.find((i) => i.id === nextId);
                if (inst && !editingCard) setColor(inst.color);
              }}
              className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
            >
              {institutions.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.customName || i.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">
              Nome do cartão
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Nubank Ultravioleta, Cartão Casa"
              className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">Bandeira</label>
            <select
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
            >
              {CARD_BRANDS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">
              Conta p/ débito fatura (opc.)
            </label>
            <select
              value={linkedAccountId}
              onChange={(e) => setLinkedAccountId(e.target.value)}
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
            >
              <option value="">Selecionar ao pagar</option>
              {activeAccounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">
              Limite total (R$)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              placeholder="0,00"
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">
              Dia fechamento
            </label>
            <input
              type="number"
              min={1}
              max={31}
              value={closingDay}
              onChange={(e) => setClosingDay(e.target.value)}
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">
              Dia vencimento
            </label>
            <input
              type="number"
              min={1}
              max={31}
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 items-end">
          <div className="col-span-2">
            <label className="mb-1 block text-xs font-medium text-faline-taupe">Observações</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Opcional"
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">Cor visual</label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="h-10 w-full cursor-pointer rounded-xl border border-border-soft"
            />
          </div>
        </div>

        <Button type="submit" className="w-full" disabled={saving}>
          {saving ? 'Salvando...' : editingCard ? 'Salvar cartão' : 'Cadastrar cartão'}
        </Button>
      </form>
    </Modal>
  );
}
