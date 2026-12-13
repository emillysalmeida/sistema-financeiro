import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Download,
  Landmark,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { db } from '../db/database';
import { useFaline } from '../context/FalineContext';
import {
  extractSimilarityPattern,
  findSimilarTransactions,
  isAmbiguousPattern,
} from '../services/categorizationService';
import { calculateAccountSummary } from '../services/financeEngine';
import { exportTransactionsToCsv, triggerFileDownload } from '../services/exportService';
import type { BankAccount, Transaction, TransactionType } from '../types/finance';
import { formatDateBR } from '../utils/formatters';
import { ACCOUNT_TYPE_LABELS } from '../components/modals/AccountAndInstitutionModal';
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
  onOpenAccountModal,
  onOpenCategoriesModal,
}: {
  onOpenImport: () => void;
  onOpenQuickAction: () => void;
  onOpenAccountModal: (editing?: BankAccount | null) => void;
  onOpenCategoriesModal: () => void;
}) {
  const {
    transactions,
    accounts,
    institutions,
    transfers,
    creditCards,
    categories,
    importBatches,
    saveLearnedRule,
    revertImportBatch,
  } = useFaline();

  const [subTab, setSubTab] = useState<'list' | 'review' | 'accounts' | 'imports'>('list');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchCategoryId, setBatchCategoryId] = useState('');

  // Modal de recategorização inteligente (Seção 11)
  const [recatDialog, setRecatDialog] = useState<{
    tx: Transaction;
    newCategoryId: string;
    similarIds: string[];
    suggestedPattern: string;
  } | null>(null);
  const [applyToSimilar, setApplyToSimilar] = useState(true);
  const [createFutureRule, setCreateFutureRule] = useState(true);
  const [rulePatternInput, setRulePatternInput] = useState('');

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const pendingReviewTxs = useMemo(
    () => transactions.filter((t) => t.status === 'pending_review'),
    [transactions],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const source = subTab === 'review' ? pendingReviewTxs : transactions;
    return source.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (catFilter !== 'all' && t.categoryId !== catFilter) return false;
      if (accountFilter !== 'all' && t.accountId !== accountFilter) return false;
      if (
        q &&
        !t.description.toLowerCase().includes(q) &&
        !(t.originalDescription && t.originalDescription.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [transactions, pendingReviewTxs, subTab, search, typeFilter, catFilter, accountFilter]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!window.confirm(`Excluir ${selectedIds.length} movimentações selecionadas?`)) return;
    await db.transactions.bulkDelete(selectedIds);
    setSelectedIds([]);
  };

  const handleBulkRecategorize = async () => {
    if (selectedIds.length === 0 || !batchCategoryId) return;
    const now = new Date().toISOString();
    await db.transactions
      .where('id')
      .anyOf(selectedIds)
      .modify({ categoryId: batchCategoryId, status: 'confirmed', updatedAt: now });
    setSelectedIds([]);
    setBatchCategoryId('');
  };

  const handleDeleteOne = async (id: string) => {
    if (!window.confirm('Excluir esta movimentação?')) return;
    await db.transactions.delete(id);
  };

  const initiateSmartRecategorize = (tx: Transaction, newCatId: string) => {
    const similar = findSimilarTransactions(tx.description, tx.merchant, transactions, tx.id);
    const pattern = extractSimilarityPattern(tx.description, tx.merchant) || tx.description;
    const ambiguous = isAmbiguousPattern(pattern);
    setRecatDialog({
      tx,
      newCategoryId: newCatId,
      similarIds: similar.map((s) => s.id),
      suggestedPattern: pattern,
    });
    setApplyToSimilar(similar.length > 0 && !ambiguous);
    setCreateFutureRule(!ambiguous);
    setRulePatternInput(pattern);
  };

  const confirmSmartRecategorize = async () => {
    if (!recatDialog) return;
    const now = new Date().toISOString();
    const idsToUpdate = [
      recatDialog.tx.id,
      ...(applyToSimilar ? recatDialog.similarIds : []),
    ];

    await db.transactions
      .where('id')
      .anyOf(idsToUpdate)
      .modify({
        categoryId: recatDialog.newCategoryId,
        status: 'confirmed',
        updatedAt: now,
      });

    if (createFutureRule && rulePatternInput.trim() && !isAmbiguousPattern(rulePatternInput)) {
      await saveLearnedRule(rulePatternInput.trim(), recatDialog.newCategoryId);
    }
    setRecatDialog(null);
  };

  const handleConfirmReviewStatus = async (txId: string) => {
    await db.transactions.update(txId, {
      status: 'confirmed',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleExportCsv = async () => {
    const csv = exportTransactionsToCsv(filtered, categories);
    await triggerFileDownload(csv, 'faline-movimentacoes.csv', 'text/csv;charset=utf-8;');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Movimentações</h1>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" onClick={onOpenCategoriesModal}>
            <Tag className="h-4 w-4" />
            Categorias
          </Button>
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
      <div className="flex gap-1 overflow-x-auto rounded-xl bg-surface-muted p-1 dark:bg-zinc-900">
        {[
          { id: 'list', label: 'Extrato' },
          { id: 'review', label: `Revisão (${pendingReviewTxs.length})` },
          { id: 'accounts', label: `Contas (${accounts.filter((a) => !a.isArchived).length})` },
          { id: 'imports', label: `Lotes (${importBatches.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id as 'list' | 'review' | 'accounts' | 'imports')}
            className={`shrink-0 flex-1 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
              subTab === tab.id
                ? 'bg-surface text-faline-deep shadow-xs dark:bg-zinc-800 dark:text-faline-blue'
                : 'text-faline-taupe hover:text-faline-coffee dark:text-zinc-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {(subTab === 'list' || subTab === 'review') && (
        <>
          {subTab === 'review' && (
            <div className="flex items-start gap-2 rounded-2xl bg-faline-blue/15 p-3 text-xs text-faline-deep dark:text-faline-blue">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Área de revisão: aqui ficam lançamentos cuja categoria era incerta ou ambígua.
                Confirme ou ajuste a categoria para ensinar a Faline.
              </span>
            </div>
          )}

          <Card className="space-y-3 p-3.5">
            <div className="relative">
              <Search className="absolute top-3 left-3 h-4 w-4 text-faline-taupe" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por descrição ou estabelecimento..."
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

              {accounts.length > 0 && (
                <select
                  value={accountFilter}
                  onChange={(e) => setAccountFilter(e.target.value)}
                  className="rounded-xl border border-border-soft bg-surface px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-800"
                >
                  <option value="all">Todas as contas</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              )}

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
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-faline-blue/15 px-3 py-2 text-xs">
                <span className="font-medium">{selectedIds.length} selecionada(s)</span>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={batchCategoryId}
                    onChange={(e) => setBatchCategoryId(e.target.value)}
                    className="rounded-lg border border-border-soft bg-surface px-2 py-1 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                  >
                    <option value="">Recategorizar em lote...</option>
                    {categories
                      .filter((c) => !c.isArchived)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                  {batchCategoryId && (
                    <Button size="sm" onClick={handleBulkRecategorize}>
                      Aplicar
                    </Button>
                  )}
                  <Button variant="danger" size="sm" onClick={handleBulkDelete}>
                    <Trash2 className="h-3.5 w-3.5" />
                    Excluir
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {filtered.length === 0 ? (
            <EmptyState
              icon={
                subTab === 'review' ? (
                  <CheckCircle2 className="h-6 w-6" />
                ) : (
                  <Search className="h-6 w-6" />
                )
              }
              title={
                subTab === 'review'
                  ? 'Tudo revisado por aqui!'
                  : 'Nenhuma movimentação encontrada'
              }
              description={
                subTab === 'review'
                  ? 'Não há lançamentos pendentes de confirmação de categoria.'
                  : 'Ajuste os filtros ou registre um novo lançamento.'
              }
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
                            {tx.subcategory && (
                              <>
                                <span>•</span>
                                <span>{tx.subcategory}</span>
                              </>
                            )}
                            {tx.essentiality === 'essential' && (
                              <span className="rounded-full bg-faline-beige/40 px-1.5 py-0.5 text-[10px]">
                                Essencial
                              </span>
                            )}
                            {tx.status === 'pending_review' && (
                              <button
                                type="button"
                                onClick={() => handleConfirmReviewStatus(tx.id)}
                                className="rounded-full bg-status-warning/15 px-2 py-0.5 text-[10px] font-medium text-status-warning hover:underline"
                              >
                                Confirmar revisão ✓
                              </button>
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
                            onChange={(e) => initiateSmartRecategorize(tx, e.target.value)}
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
                        {cat && <span className="sr-only">{cat.name}</span>}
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
          <div className="flex items-center justify-between">
            <p className="text-xs text-faline-taupe">
              Cadastre quantas contas desejar, inclusive múltiplas contas da mesma instituição.
            </p>
            <Button size="sm" onClick={() => onOpenAccountModal(null)}>
              <Plus className="h-4 w-4" />
              Nova conta
            </Button>
          </div>

          {accounts.length === 0 ? (
            <EmptyState
              icon={<Landmark className="h-6 w-6" />}
              title="Nenhuma conta cadastrada"
              description="Escolha seus bancos no catálogo brasileiro ou crie uma instituição personalizada."
              action={
                <Button onClick={() => onOpenAccountModal(null)}>
                  <Plus className="h-4 w-4" />
                  Cadastrar primeira conta
                </Button>
              }
            />
          ) : (
            accounts.map((acc) => {
              const sum = calculateAccountSummary(acc, transactions, transfers);
              const inst = institutions.find((i) => i.id === acc.institutionId);
              return (
                <Card key={acc.id} className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="flex h-9 w-9 items-center justify-center rounded-xl text-xs font-bold text-white"
                        style={{ backgroundColor: inst?.color ?? '#426B89' }}
                      >
                        {inst?.shortName ?? 'CON'}
                      </div>
                      <div>
                        <p className="text-sm font-semibold">
                          {acc.name} {acc.isArchived && '(Arquivada)'}
                        </p>
                        <p className="text-[11px] text-faline-taupe">
                          {inst?.customName || inst?.name} • {ACCOUNT_TYPE_LABELS[acc.type]}
                          {acc.includeInConsolidatedBalance === false
                            ? ' • Fora do saldo livre'
                            : ''}
                        </p>
                      </div>
                    </div>
                    <CurrencyText cents={sum.currentBalanceCents} className="text-base font-bold" />
                  </div>

                  {sum.divergenceCents !== undefined && sum.divergenceCents !== 0 && (
                    <p className="rounded-lg bg-status-warning/10 px-2.5 py-1 text-[11px] text-status-warning">
                      Divergência de conciliação em relação ao saldo informado:{' '}
                      <CurrencyText cents={sum.divergenceCents} showSign />
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-soft pt-2 text-xs text-faline-taupe dark:border-zinc-800">
                    <span>
                      Entradas:{' '}
                      <CurrencyText cents={sum.inflowsCents} className="text-status-success" /> •
                      Saídas:{' '}
                      <CurrencyText cents={sum.outflowsCents} className="text-status-danger" />
                    </span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setAccountFilter(acc.id);
                          setSubTab('list');
                        }}
                        className="text-faline-deep hover:underline dark:text-faline-blue"
                      >
                        Ver extrato
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAccountModal(acc)}
                        className="inline-flex items-center gap-1 text-faline-deep hover:underline dark:text-faline-blue"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          db.accounts.update(acc.id, { isArchived: !acc.isArchived })
                        }
                        className="inline-flex items-center gap-1 text-faline-taupe hover:underline"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        {acc.isArchived ? 'Reativar' : 'Arquivar'}
                      </button>
                    </div>
                  </div>
                </Card>
              );
            })
          )}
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

      {/* Modal de Aprendizado Inteligente de Categorização (Seção 11) */}
      <Modal
        open={Boolean(recatDialog)}
        onClose={() => setRecatDialog(null)}
        title="Como aplicar esta categoria?"
      >
        {recatDialog && (
          <div className="space-y-3.5 text-xs">
            <p className="text-faline-taupe dark:text-zinc-300">
              Você classificou <strong>"{recatDialog.tx.description}"</strong> como{' '}
              <strong>{catMap.get(recatDialog.newCategoryId)?.name}</strong>.
            </p>

            <div className="space-y-2.5 rounded-2xl border border-border-soft bg-surface p-3.5 dark:border-zinc-700 dark:bg-zinc-800">
              <label className="flex items-center gap-2 font-medium">
                <input type="checkbox" checked disabled className="h-4 w-4 accent-faline-deep" />
                Alterar esta movimentação
              </label>

              {recatDialog.similarIds.length > 0 && (
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={applyToSimilar}
                    onChange={(e) => setApplyToSimilar(e.target.checked)}
                    className="h-4 w-4 accent-faline-deep"
                  />
                  Alterar também {recatDialog.similarIds.length} movimentação(ões) semelhante(s) já
                  existente(s)
                </label>
              )}

              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={createFutureRule}
                  onChange={(e) => setCreateFutureRule(e.target.checked)}
                  className="h-4 w-4 accent-faline-deep"
                />
                Criar regra para movimentações futuras
              </label>

              {createFutureRule && (
                <div className="pl-6">
                  <label className="mb-1 block text-[11px] text-faline-taupe">
                    Texto identificador da regra:
                  </label>
                  <input
                    type="text"
                    value={rulePatternInput}
                    onChange={(e) => setRulePatternInput(e.target.value)}
                    className="w-full rounded-lg border border-border-soft bg-faline-cream/40 px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                  />
                  {isAmbiguousPattern(rulePatternInput) && (
                    <p className="mt-1 text-[11px] text-status-warning">
                      Este termo é muito genérico (ex: PIX/Compra) e não será aplicado
                      automaticamente sem revisão.
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => setRecatDialog(null)} className="flex-1">
                Cancelar
              </Button>
              <Button onClick={confirmSmartRecategorize} className="flex-1">
                Confirmar
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
