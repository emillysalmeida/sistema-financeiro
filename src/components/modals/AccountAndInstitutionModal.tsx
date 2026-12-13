import React, { useEffect, useMemo, useState } from 'react';
import { Building2, Plus, Search } from 'lucide-react';
import { db } from '../../db/database';
import { useFaline } from '../../context/FalineContext';
import type { AccountType, BankAccount } from '../../types/finance';
import { generateId, parseMoneyToCents, toISODate } from '../../utils/formatters';
import { Button, Modal } from '../ui/Primitives';

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Conta corrente',
  digital: 'Conta digital',
  savings: 'Conta poupança',
  payment: 'Conta de pagamento',
  wallet: 'Carteira digital',
  cash: 'Dinheiro em espécie',
  investment: 'Conta de investimentos',
  benefit: 'Benefício / Vale restrito',
  other: 'Outros',
};

export function AccountAndInstitutionModal({
  open,
  onClose,
  editingAccount,
}: {
  open: boolean;
  onClose: () => void;
  editingAccount?: BankAccount | null;
}) {
  const { institutions } = useFaline();

  const [instSearch, setInstSearch] = useState('');
  const [institutionId, setInstitutionId] = useState(institutions[0]?.id ?? 'inst-itau');
  const [creatingCustomInst, setCreatingCustomInst] = useState(false);
  const [customInstName, setCustomInstName] = useState('');
  const [customInstShort, setCustomInstShort] = useState('');
  const [customInstColor, setCustomInstColor] = useState('#426B89');

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('checking');
  const [initialBalance, setInitialBalance] = useState('');
  const [reportedBalance, setReportedBalance] = useState('');
  const [balanceDate, setBalanceDate] = useState(toISODate());
  const [includeInConsolidated, setIncludeInConsolidated] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editingAccount) {
      setInstitutionId(editingAccount.institutionId);
      setName(editingAccount.name);
      setType(editingAccount.type);
      setInitialBalance((editingAccount.initialBalanceCents / 100).toFixed(2).replace('.', ','));
      setReportedBalance(
        editingAccount.reportedBalanceCents !== undefined
          ? (editingAccount.reportedBalanceCents / 100).toFixed(2).replace('.', ',')
          : '',
      );
      setBalanceDate(editingAccount.balanceDate ?? editingAccount.lastUpdatedAt.slice(0, 10));
      setIncludeInConsolidated(
        editingAccount.includeInConsolidatedBalance ?? !editingAccount.isRestrictedBenefit,
      );
      setNotes(editingAccount.notes ?? '');
      setCreatingCustomInst(false);
    } else {
      setName('');
      setType('checking');
      setInitialBalance('');
      setReportedBalance('');
      setBalanceDate(toISODate());
      setIncludeInConsolidated(true);
      setNotes('');
      setCreatingCustomInst(false);
      if (institutions.length > 0 && !institutionId) {
        setInstitutionId(institutions[0].id);
      }
    }
  }, [editingAccount, open, institutions, institutionId]);

  const filteredInstitutions = useMemo(() => {
    const q = instSearch.trim().toLowerCase();
    if (!q) return institutions;
    return institutions.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        (i.customName && i.customName.toLowerCase().includes(q)) ||
        i.shortName.toLowerCase().includes(q),
    );
  }, [institutions, instSearch]);

  const handleSaveCustomInstitution = async () => {
    const cleanName = customInstName.trim();
    if (!cleanName) return;
    const id = `inst-${generateId().slice(0, 8)}`;
    await db.institutions.add({
      id,
      name: cleanName,
      customName: cleanName,
      shortName: (customInstShort.trim() || cleanName.slice(0, 3)).toUpperCase(),
      color: customInstColor,
      icon: 'Building2',
      supportsAccount: true,
      supportsCard: true,
      isDefault: false,
      isCustom: true,
      createdAt: new Date().toISOString(),
    });
    setInstitutionId(id);
    setCreatingCustomInst(false);
    setCustomInstName('');
    setCustomInstShort('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const inst = institutions.find((i) => i.id === institutionId);
    const finalName = name.trim() || (inst ? `Conta ${inst.customName || inst.name}` : 'Minha Conta');
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const isBenefit = type === 'benefit';
      const payload: BankAccount = {
        id: editingAccount?.id ?? generateId(),
        institutionId,
        name: finalName,
        type,
        initialBalanceCents: parseMoneyToCents(initialBalance),
        balanceDate,
        reportedBalanceCents: reportedBalance.trim()
          ? parseMoneyToCents(reportedBalance)
          : undefined,
        lastUpdatedAt: now,
        isRestrictedBenefit: isBenefit || !includeInConsolidated,
        includeInConsolidatedBalance: isBenefit ? false : includeInConsolidated,
        notes: notes.trim() || undefined,
        isArchived: editingAccount?.isArchived ?? false,
        createdAt: editingAccount?.createdAt ?? now,
      };
      await db.accounts.put(payload);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingAccount ? 'Editar conta bancária' : 'Cadastrar conta bancária'}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {/* Seleção ou criação de instituição */}
        {!creatingCustomInst ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-medium text-faline-taupe">
                Instituição financeira
              </label>
              <button
                type="button"
                onClick={() => setCreatingCustomInst(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-faline-deep hover:underline dark:text-faline-blue"
              >
                <Plus className="h-3.5 w-3.5" />
                Outra instituição
              </button>
            </div>

            <div className="relative">
              <Search className="absolute top-2.5 left-3 h-4 w-4 text-faline-taupe" />
              <input
                type="text"
                value={instSearch}
                onChange={(e) => setInstSearch(e.target.value)}
                placeholder="Pesquisar banco ou carteira..."
                className="w-full rounded-xl border border-border-soft bg-faline-cream/40 py-2 pr-3 pl-9 text-sm outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>

            <select
              aria-label="Selecionar instituição"
              value={institutionId}
              onChange={(e) => setInstitutionId(e.target.value)}
              className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
            >
              {filteredInstitutions.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.customName || inst.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div className="space-y-2.5 rounded-2xl border border-faline-blue/40 bg-faline-blue/10 p-3.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-faline-deep dark:text-faline-blue">
                <Building2 className="h-4 w-4" />
                Nova instituição personalizada
              </span>
              <button
                type="button"
                onClick={() => setCreatingCustomInst(false)}
                className="text-xs text-faline-taupe hover:underline"
              >
                Cancelar
              </button>
            </div>
            <input
              type="text"
              value={customInstName}
              onChange={(e) => setCustomInstName(e.target.value)}
              placeholder="Nome do banco, cooperativa ou corretora"
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                maxLength={5}
                value={customInstShort}
                onChange={(e) => setCustomInstShort(e.target.value)}
                placeholder="Sigla (ex: XP)"
                className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
              <div className="flex items-center gap-2">
                <label className="text-xs text-faline-taupe">Cor:</label>
                <input
                  type="color"
                  value={customInstColor}
                  onChange={(e) => setCustomInstColor(e.target.value)}
                  className="h-9 w-14 cursor-pointer rounded-lg border border-border-soft"
                />
              </div>
            </div>
            <Button
              size="sm"
              onClick={handleSaveCustomInstitution}
              disabled={!customInstName.trim()}
              className="w-full"
            >
              Adicionar instituição à lista
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">
              Nome personalizado da conta
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Itaú Principal, Reserva..."
              className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">Tipo de conta</label>
            <select
              value={type}
              onChange={(e) => {
                const nextType = e.target.value as AccountType;
                setType(nextType);
                if (nextType === 'benefit') setIncludeInConsolidated(false);
              }}
              className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
            >
              {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">
              Saldo inicial (R$)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={initialBalance}
              onChange={(e) => setInitialBalance(e.target.value)}
              placeholder="0,00"
              className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">
              Data de referência
            </label>
            <input
              type="date"
              value={balanceDate}
              onChange={(e) => setBalanceDate(e.target.value)}
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-faline-taupe">
            Saldo informado no banco para conciliação (opcional)
          </label>
          <input
            type="text"
            inputMode="decimal"
            value={reportedBalance}
            onChange={(e) => setReportedBalance(e.target.value)}
            placeholder="Deixe vazio se não quiser comparar divergência"
            className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-faline-taupe">Observações</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Opcional (ex: conta salário, uso doméstico...)"
            className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-faline-taupe">
          <input
            type="checkbox"
            checked={includeInConsolidated}
            disabled={type === 'benefit'}
            onChange={(e) => setIncludeInConsolidated(e.target.checked)}
            className="h-4 w-4 accent-faline-deep"
          />
          Incluir no saldo disponível consolidado ("Quanto realmente posso gastar?")
        </label>

        <Button type="submit" className="w-full" disabled={saving}>
          {saving ? 'Salvando...' : editingAccount ? 'Salvar alterações' : 'Criar conta'}
        </Button>
      </form>
    </Modal>
  );
}
