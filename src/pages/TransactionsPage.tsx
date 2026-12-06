import React, { useMemo, useState } from 'react';
import {
  Archive,
  Download,
  Landmark,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { db } from '../db/database';
import { useFaline } from '../context/FalineContext';
import { calculateAccountSummary } from '../services/financeEngine';
import { exportTransactionsToCsv, triggerFileDownload } from '../services/exportService';
import type { TransactionType } from '../types/finance';
import { formatDateBR, generateId, parseMoneyToCents } from '../utils/formatters';
import { Button, Card, CurrencyText, EmptyState, Modal } from '../components/ui/Primitives';

const TYPE_LABELS: Record<TransactionType, string> = {
  income: 'Receita',
  expense: 'Despesa',
  transfer: 'Transferência',
  card_purchase: 'Cartão',
  invoice_payment: 'Pgto. Fatura',
  refund: 'Estorno',
  reimbursement: 'Reembolso',
  yield: 'Rendimento',
  fee: 'Tarifa',
  debt_payment: 'Pgto. Dívida',
  balance_adjustment: 'Ajuste',
};

export function TransactionsPage({
  onOpenImport,
  onOpenQuickAction,
}: {
  onOpenImport: () => void;
  onOpenQuickAction: () => void;
}) {
  const {
    transactions,
    accounts,
    transfers,
    creditCards,
    categories,
    institutions,
    importBatches,
    saveLearnedRule,
    revertImportBatch,
  } = useFaline();

  const [subTab, setSubTab] = useState<'list' | 'accounts' | 'imports'>('list');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [onlyPending, setOnlyPending] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modal nova conta
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const [newAccName, setNewAccName] = useState('');
  const [newAccInst, setNewAccInst] = useState(institutions[0]?.id ?? 'inst-itau');
  const [newAccBalance, setNewAccBalance] = useState('');
  const [newAccRestricted, setNewAccRestricted] = useState(false);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (onlyPending && t.status !== 'pending_review') return false;
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (catFilter !== 'all' && t.categoryId !== catFilter) return false;
      if (q && !t.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [transactions, search, typeFilter, catFilter, onlyPending]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Excluir ${selectedIds.length} movimentações selecionadas?`)) return;
    await db.transactions.bulkDelete(selectedIds);
    setSelectedIds([]);
  };

  const handleDeleteOne = async (id: string) => {
    if (!window.confirm('Excluir esta movimentação?')) return;
    await db.transactions.delete(id);
  };

  const handleRecategorize = async (txId: string, description: string, newCatId: string) => {
    await db.transactions.update(txId, {
      categoryId: newCatId,
      status: 'confirmed',
      updatedAt: new Date().toISOString(),
    });
    if (window.confirm(`Deseja memorizar "${description}" como esta categoria para futuras compras?`)) {
      await saveLearnedRule(description, newCatId);
    }
  };

  const handleExportCsv = () => {
    const csv = exportTransactionsToCsv(filtered, categories);
    triggerFileDownload(csv, 'faline-movimentacoes.csv', 'text/csv;charset=utf-8;');
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccName.trim()) return;
    const now = new Date().toISOString();
    await db.accounts.add({
      id: generateId(),
      institutionId: newAccInst,
      name: newAccName.trim(),
      type: newAccRestricted ? 'benefit' : 'checking',
      initialBalanceCents: parseMoneyToCents(newAccBalance),
      lastUpdatedAt: now,
      isRestrictedBenefit: newAccRestricted,
      isArchived: false,
      createdAt: now,
    });
    setNewAccName('');
    setNewAccBalance('');
    setNewAccRestricted(false);
    setAccountModalOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Movimentações</h1>
        <div className="flex gap-2">
          <Button variant="secondary" size="sm" onClick={onOpenImport}>
            <Upload className="h-4 w-4" />
            Importar
          </Button>
          <Button size="sm" onClick={onOpenQuickAction}>
            <Plus className="h-4 w-4" />
            Novo
          </Button>
        </div>
      </div>

      {/* Sub-navegação */}
      <div className="flex gap-1.5 rounded-xl bg-surface-muted p-1 dark:bg-zinc-900">
        {[
          { id: 'list', label: 'Extrato' },
          { id: 'accounts', label: 'Contas Bancárias' },
          { id: 'imports', label: `Importações (${importBatches.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id as 'list' | 'accounts' | 'imports')}
            className={`flex-1 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
              subTab === tab.id
                ? 'bg-surface text-faline-deep shadow-xs dark:bg-zinc-800 dark:text-faline-blue'
                : 'text-faline-taupe hover:text-faline-coffee dark:text-zinc-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subTab === 'list' && (
        <>
          <Card className="space-y-3 p-3.5">
            <div className="relative">
              <Search className="absolute top-3 left-3 h-4 w-4 text-faline-taupe" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por descrição..."
                className="w-full rounded-xl border border-border-soft bg-faline-cream/40 py-2 pr-3 pl-9 text-sm outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="rounded-xl border border-border-soft bg-surface px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              >
                <option value="all">Todos os tipos</option>
                {Object.entries(TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>

              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                className="rounded-xl border border-border-soft bg-surface px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-800"
              >
                <option value="all">Todas categorias</option>
                {categories
                  .filter((c) => !c.isArchived)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </select>

              <label className="flex items-center gap-1.5 text-xs text-faline-taupe">
                <input
                  type="checkbox"
                  checked={onlyPending}
                  onChange={(e) => setOnlyPending(e.target.checked)}
                />
                Pendentes de revisão
              </label>

              <Button
                variant="ghost"
                size="sm"
                onClick={handleExportCsv}
                className="ml-auto"
                disabled={filtered.length === 0}
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </Button>
            </div>

            {selectedIds.length > 0 && (
              <div className="flex items-center justify-between rounded-xl bg-faline-blue/15 px-3 py-2 text-xs">
                <span>{selectedIds.length} selecionadas</span>
                <Button variant="danger" size="sm" onClick={handleBulkDelete}>
                  <Trash2 className="h-3.5 w-3.5" />
                  Excluir selecionadas
                </Button>
              </div>
            )}
          </Card>

          {filtered.length === 0 ? (
            <EmptyState
              icon={<Search className="h-6 w-6" />}
              title="Nenhuma movimentação encontrada"
              description="Ajuste os filtros ou registre um novo lançamento."
            />
          ) : (
            <div className="space-y-2">
              {filtered.map((tx) => {
                const cat = catMap.get(tx.categoryId);
                const acc = accounts.find((a) => a.id === tx.accountId);
                const card = creditCards.find((c) => c.id === tx.cardId);
                const isPositive =
                  tx.type === 'income' ||
                  tx.type === 'refund' ||
                  tx.type === 'reimbursement' ||
                  tx.type === 'yield';

                return (
                  <Card key={tx.id} className="p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(tx.id)}
                          onChange={() => toggleSelect(tx.id)}
                          aria-label={`Selecionar ${tx.description}`}
                          className="mt-1 h-4 w-4 accent-faline-deep"
                        />
                        <div>
                          <p className="text-sm font-medium">{tx.description}</p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-faline-taupe">
                            <span>{formatDateBR(tx.date)}</span>
                            <span>•</span>
                            <span>{TYPE_LABELS[tx.type]}</span>
                            {(acc || card) && (
                              <>
                                <span>•</span>
                                <span>{acc?.name ?? card?.name}</span>
                              </>
                            )}
                            {tx.status === 'pending_review' && (
                              <span className="rounded-full bg-status-warning/15 px-2 py-0.5 text-[10px] font-medium text-status-warning">
                                Revisar
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <CurrencyText
                          cents={isPositive ? tx.amountCents : -tx.amountCents}
                          showSign
                          className={`text-sm font-semibold ${
                            isPositive
                              ? 'text-status-success'
                              : tx.type === 'transfer'
                                ? 'text-faline-deep dark:text-faline-blue'
                                : ''
                          }`}
                        />
                        <div className="mt-1 flex items-center justify-end gap-1">
                          <select
                            aria-label="Categoria"
                            value={tx.categoryId}
                            onChange={(e) =>
                              handleRecategorize(tx.id, tx.description, e.target.value)
                            }
                            className="rounded-lg border border-border-soft bg-faline-cream/50 px-1.5 py-0.5 text-[11px] dark:border-zinc-700 dark:bg-zinc-800"
                          >
                            {categories
                              .filter((c) => !c.isArchived)
                              .map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => handleDeleteOne(tx.id)}
                            aria-label="Excluir movimentação"
                            className="p-1 text-faline-taupe hover:text-status-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {cat && (
                          <span className="sr-only">{cat.name}</span>
                        )}
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {subTab === 'accounts' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setAccountModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Nova conta
            </Button>
          </div>
          {accounts.map((acc) => {
            const sum = calculateAccountSummary(acc, transactions, transfers);
            return (
              <Card key={acc.id} className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-faline-blue/20 text-faline-deep dark:text-faline-blue">
                      <Landmark className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold">
                        {acc.name} {acc.isArchived && '(Arquivada)'}
                      </p>
                      <p className="text-[11px] text-faline-taupe">
                        Saldo inicial: <CurrencyText cents={acc.initialBalanceCents} />
                      </p>
                    </div>
                  </div>
                  <CurrencyText cents={sum.currentBalanceCents} className="text-base font-bold" />
                </div>

                <div className="flex items-center justify-between border-t border-border-soft pt-2 text-xs text-faline-taupe dark:border-zinc-800">
                  <span>
                    Entradas: <CurrencyText cents={sum.inflowsCents} className="text-status-success" />{' '}
                    • Saídas: <CurrencyText cents={sum.outflowsCents} className="text-status-danger" />
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      db.accounts.update(acc.id, { isArchived: !acc.isArchived })
                    }
                    className="inline-flex items-center gap-1 text-faline-deep hover:underline dark:text-faline-blue"
                  >
                    <Archive className="h-3.5 w-3.5" />
                    {acc.isArchived ? 'Reativar' : 'Arquivar'}
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {subTab === 'imports' && (
        <div className="space-y-3">
          {importBatches.length === 0 ? (
            <EmptyState
              icon={<Upload className="h-6 w-6" />}
              title="Nenhuma importação realizada"
              description="Importe extratos PDF, CSV, OFX ou Excel para agilizar seus lançamentos."
              action={
                <Button onClick={onOpenImport}>
                  <Upload className="h-4 w-4" />
                  Importar primeiro arquivo
                </Button>
              }
            />
          ) : (
            importBatches.map((batch) => (
              <Card key={batch.id} className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">{batch.fileName}</p>
                  <p className="text-xs text-faline-taupe">
                    {formatDateBR(batch.importedAt.slice(0, 10))} • {batch.recordCount} registros •{' '}
                    {batch.status === 'reverted' ? 'Desfeita' : 'Concluída'}
                  </p>
                </div>
                {batch.status !== 'reverted' && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      if (
                        window.confirm(
                          'Desfazer esta importação removerá as movimentações deste lote. Continuar?',
                        )
                      ) {
                        revertImportBatch(batch.id);
                      }
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Desfazer
                  </Button>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      <Modal
        open={accountModalOpen}
        onClose={() => setAccountModalOpen(false)}
        title="Nova conta bancária"
      >
        <form onSubmit={handleCreateAccount} className="space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">Nome da conta</label>
            <input
              type="text"
              required
              value={newAccName}
              onChange={(e) => setNewAccName(e.target.value)}
              placeholder="Ex: Conta Poupança, Vale Alimentação..."
              className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">Instituição</label>
            <select
              value={newAccInst}
              onChange={(e) => setNewAccInst(e.target.value)}
              className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
            >
              {institutions.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">
              Saldo inicial (R$)
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={newAccBalance}
              onChange={(e) => setNewAccBalance(e.target.value)}
              placeholder="0,00"
              className="w-full rounded-xl border border-border-soft bg-surface px-3.5 py-2.5 dark:border-zinc-700 dark:bg-zinc-800"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-faline-taupe">
            <input
              type="checkbox"
              checked={newAccRestricted}
              onChange={(e) => setNewAccRestricted(e.target.checked)}
            />
            Benefício de uso restrito (não compõe saldo livre geral)
          </label>
          <Button type="submit" className="w-full">
            Salvar conta
          </Button>
        </form>
      </Modal>
    </div>
  );
}
