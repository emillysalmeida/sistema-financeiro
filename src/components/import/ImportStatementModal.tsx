import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, RefreshCw, Upload } from 'lucide-react';
import { db } from '../../db/database';
import { useFaline } from '../../context/FalineContext';
import {
  buildTransactionsFromPreview,
  createImportBatchRecord,
  parseStatementFile,
  type ColumnMapping,
  type ParsedStatementRow,
  type StatementPreview,
} from '../../services/importService';
import { formatCurrencyBRL, formatDateBR, generateId } from '../../utils/formatters';
import { Button, Modal } from '../ui/Primitives';

export function ImportStatementModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const {
    accounts,
    creditCards,
    categories,
    transactions,
    categorizationRules,
    saveLearnedRule,
  } = useFaline();

  const [targetType, setTargetType] = useState<'account' | 'card'>('account');
  const [targetId, setTargetId] = useState(accounts[0]?.id ?? 'acc-itau');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<StatementPreview | null>(null);
  const [rows, setRows] = useState<ParsedStatementRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [mapping, setMapping] = useState<ColumnMapping>({
    dateColumn: '',
    descriptionColumn: '',
    amountColumn: '',
  });
  const [learnRulesMap, setLearnRulesMap] = useState<Record<string, boolean>>({});

  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const activeCards = creditCards.filter((c) => !c.isArchived);

  const resetState = () => {
    setFile(null);
    setPreview(null);
    setRows([]);
    setError('');
    setLearnRulesMap({});
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const processFile = async (selectedFile: File, manualMapping?: ColumnMapping) => {
    setLoading(true);
    setError('');
    try {
      const res = await parseStatementFile({
        file: selectedFile,
        targetType,
        targetId,
        existingTransactions: transactions,
        rules: categorizationRules,
        categories,
        manualMapping,
      });
      setPreview(res);
      setRows(res.rows);
      if (res.rawColumns && res.rawColumns.length >= 3 && !manualMapping) {
        setMapping({
          dateColumn: res.rawColumns[0] ?? '',
          descriptionColumn: res.rawColumns[1] ?? '',
          amountColumn: res.rawColumns[2] ?? '',
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar arquivo.');
      setPreview(null);
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    setFile(selected);
    await processFile(selected);
  };

  const handleConfirmImport = async () => {
    if (!preview || !file) return;
    const selectedRows = rows.filter((r) => r.selected);
    if (selectedRows.length === 0) {
      setError('Selecione pelo menos uma movimentação para importar.');
      return;
    }
    setLoading(true);
    try {
      const batchId = generateId();
      const newTxs = buildTransactionsFromPreview({
        rows,
        targetType,
        targetId,
        batchId,
      });
      const batch = createImportBatchRecord({
        batchId,
        fileName: file.name,
        format: preview.format,
        institutionId: preview.detectedInstitutionId,
        targetType,
        targetId,
        preview,
        transactionIds: newTxs.map((t) => t.id),
      });

      await db.transaction('rw', [db.transactions, db.importBatches], async () => {
        await db.transactions.bulkAdd(newTxs);
        await db.importBatches.add(batch);
      });

      // Salva regras aprendidas marcadas pela usuária
      for (const r of selectedRows) {
        if (learnRulesMap[r.tempId]) {
          await saveLearnedRule(r.description, r.categoryId, r.subcategory);
        }
      }

      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao salvar movimentações.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal open={open} onClose={handleClose} title="Importar extrato ou fatura">
      <div className="space-y-4">
        <p className="text-xs leading-relaxed text-faline-taupe dark:text-zinc-400">
          Processamento 100% local no seu aparelho. Suporta PDF com texto extraível, CSV, OFX, XLS e
          XLSX.
        </p>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">Destino</label>
            <select
              value={targetType}
              onChange={(e) => {
                const nextType = e.target.value as 'account' | 'card';
                setTargetType(nextType);
                setTargetId(
                  nextType === 'account'
                    ? activeAccounts[0]?.id ?? ''
                    : activeCards[0]?.id ?? '',
                );
                setPreview(null);
              }}
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            >
              <option value="account">Conta bancária</option>
              <option value="card">Cartão de crédito</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">
              {targetType === 'account' ? 'Conta' : 'Cartão'}
            </label>
            <select
              value={targetId}
              onChange={(e) => {
                setTargetId(e.target.value);
                setPreview(null);
              }}
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
            >
              {(targetType === 'account' ? activeAccounts : activeCards).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-faline-blue bg-faline-blue/10 p-5 text-center transition-colors hover:bg-faline-blue/15">
          <Upload className="h-6 w-6 text-faline-deep dark:text-faline-blue" />
          <span className="text-sm font-medium text-faline-deep dark:text-faline-blue">
            {file ? file.name : 'Selecionar arquivo (PDF, CSV, OFX, XLS, XLSX)'}
          </span>
          <input
            type="file"
            accept=".pdf,.csv,.ofx,.qfx,.xls,.xlsx"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>

        {loading && (
          <div className="flex items-center justify-center gap-2 py-4 text-sm text-faline-deep">
            <RefreshCw className="h-4 w-4 animate-spin" />
            Analisando movimentações localmente...
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl bg-status-danger/10 p-3 text-xs text-status-danger">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {preview && preview.rawColumns && preview.rawColumns.length > 0 && rows.length === 0 && (
          <div className="space-y-3 rounded-xl border border-border-soft bg-surface p-3 dark:border-zinc-700 dark:bg-zinc-800">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <FileSpreadsheet className="h-4 w-4 text-faline-deep" />
              Mapeamento manual de colunas
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['dateColumn', 'descriptionColumn', 'amountColumn'] as const).map((field) => (
                <div key={field}>
                  <label className="mb-1 block text-[11px] text-faline-taupe">
                    {field === 'dateColumn'
                      ? 'Data'
                      : field === 'descriptionColumn'
                        ? 'Descrição'
                        : 'Valor'}
                  </label>
                  <select
                    value={mapping[field]}
                    onChange={(e) => setMapping({ ...mapping, [field]: e.target.value })}
                    className="w-full rounded-lg border border-border-soft bg-faline-cream/40 px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                  >
                    {preview.rawColumns?.map((col) => (
                      <option key={col} value={col}>
                        {col}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <Button
              size="sm"
              onClick={() => file && processFile(file, mapping)}
              className="w-full"
            >
              Aplicar mapeamento
            </Button>
          </div>
        )}

        {preview && rows.length > 0 && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface p-3 text-xs dark:bg-zinc-800">
              <div>
                <span className="text-faline-taupe">Registros:</span>{' '}
                <strong>{rows.length}</strong>
              </div>
              <div>
                <span className="text-faline-taupe">Possíveis duplicidades:</span>{' '}
                <strong className={preview.duplicateCount > 0 ? 'text-status-warning' : ''}>
                  {preview.duplicateCount}
                </strong>
              </div>
              <div>
                <span className="text-faline-taupe">Entradas:</span>{' '}
                <strong className="text-status-success">
                  {formatCurrencyBRL(preview.totalIncomeCents)}
                </strong>
              </div>
              <div>
                <span className="text-faline-taupe">Saídas:</span>{' '}
                <strong className="text-status-danger">
                  {formatCurrencyBRL(preview.totalExpenseCents)}
                </strong>
              </div>
            </div>

            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {rows.map((row) => (
                <div
                  key={row.tempId}
                  className={`rounded-xl border p-2.5 text-xs ${
                    row.isDuplicate
                      ? 'border-status-warning/50 bg-status-warning/5'
                      : 'border-border-soft bg-surface dark:border-zinc-700 dark:bg-zinc-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex items-start gap-2">
                      <input
                        type="checkbox"
                        checked={row.selected}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r) =>
                              r.tempId === row.tempId ? { ...r, selected: e.target.checked } : r,
                            ),
                          )
                        }
                        className="mt-1 h-4 w-4 accent-faline-deep"
                      />
                      <div>
                        <p className="font-medium text-faline-coffee dark:text-faline-cream">
                          {row.description}
                        </p>
                        <p className="text-[11px] text-faline-taupe">
                          {formatDateBR(row.date)}
                          {row.isDuplicate && ` • ⚠️ ${row.duplicateReason}`}
                          {row.isPotentialInternalTransfer && ' • Transferência interna'}
                        </p>
                      </div>
                    </label>
                    <span
                      className={`shrink-0 font-semibold ${
                        row.type === 'income' || row.type === 'refund'
                          ? 'text-status-success'
                          : 'text-faline-coffee dark:text-faline-cream'
                      }`}
                    >
                      {formatCurrencyBRL(row.amountCents)}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <select
                      value={row.categoryId}
                      onChange={(e) => {
                        const nextCat = e.target.value;
                        setRows((prev) =>
                          prev.map((r) =>
                            r.tempId === row.tempId
                              ? { ...r, categoryId: nextCat, needsReview: false }
                              : r,
                          ),
                        );
                      }}
                      className="rounded-lg border border-border-soft bg-faline-cream/50 px-2 py-1 text-[11px] dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      {categories
                        .filter((c) => !c.isArchived)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                    <label className="flex items-center gap-1 text-[11px] text-faline-taupe">
                      <input
                        type="checkbox"
                        checked={Boolean(learnRulesMap[row.tempId])}
                        onChange={(e) =>
                          setLearnRulesMap((prev) => ({
                            ...prev,
                            [row.tempId]: e.target.checked,
                          }))
                        }
                      />
                      Memorizar regra
                    </label>
                  </div>
                </div>
              ))}
            </div>

            <Button onClick={handleConfirmImport} disabled={loading} className="w-full">
              <CheckCircle2 className="h-4 w-4" />
              Confirmar importação ({rows.filter((r) => r.selected).length} itens)
            </Button>
          </div>
        )}
      </div>
    </Modal>
  );
}
