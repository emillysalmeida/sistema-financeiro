import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  FileSpreadsheet,
  RefreshCw,
  Settings2,
  Upload,
} from 'lucide-react';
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
    institutions,
    accounts,
    creditCards,
    categories,
    transactions,
    categorizationRules,
    importTemplates,
    recurringIncomes,
    recurringExpenses,
    saveLearnedRule,
  } = useFaline();

  const activeAccounts = accounts.filter((a) => !a.isArchived);
  const activeCards = creditCards.filter((c) => !c.isArchived);

  const [docType, setDocType] = useState<'statement' | 'invoice'>('statement');
  const [targetType, setTargetType] = useState<'account' | 'card'>('account');
  const [targetId, setTargetId] = useState(activeAccounts[0]?.id ?? '');
  const [selectedInstitutionId, setSelectedInstitutionId] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState('');

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<StatementPreview | null>(null);
  const [rows, setRows] = useState<ParsedStatementRow[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showMapper, setShowMapper] = useState(false);
  const [templateName, setTemplateName] = useState('');

  const [mapping, setMapping] = useState<ColumnMapping>({
    dateColumn: '',
    descriptionColumn: '',
    amountColumn: '',
    creditColumn: '',
    debitColumn: '',
    typeColumn: '',
  });
  const [learnRulesMap, setLearnRulesMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (open) {
      if (targetType === 'account' && !targetId && activeAccounts[0]) {
        setTargetId(activeAccounts[0].id);
      } else if (targetType === 'card' && !targetId && activeCards[0]) {
        setTargetId(activeCards[0].id);
      }
    }
  }, [open, targetType, targetId, activeAccounts, activeCards]);

  const resetState = () => {
    setFile(null);
    setPreview(null);
    setRows([]);
    setError('');
    setShowMapper(false);
    setTemplateName('');
    setLearnRulesMap({});
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  const processFile = async (selectedFile: File, manualMapping?: ColumnMapping) => {
    if (!targetId) {
      setError(
        targetType === 'account'
          ? 'Cadastre ou selecione uma conta bancária antes de importar.'
          : 'Cadastre ou selecione um cartão de crédito antes de importar.',
      );
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await parseStatementFile({
        file: selectedFile,
        targetType,
        targetId,
        docType,
        existingTransactions: transactions,
        rules: categorizationRules,
        categories,
        institutions,
        recurringIncomes,
        recurringExpenses,
        manualMapping,
      });
      setPreview(res);
      setRows(res.rows);
      if (res.detectedInstitutionId && !selectedInstitutionId) {
        setSelectedInstitutionId(res.detectedInstitutionId);
      }
      if (res.rawColumns && res.rawColumns.length >= 2 && !manualMapping) {
        setMapping({
          dateColumn: res.rawColumns[0] ?? '',
          descriptionColumn: res.rawColumns[1] ?? '',
          amountColumn: res.rawColumns[2] ?? '',
          creditColumn: '',
          debitColumn: '',
          typeColumn: '',
        });
        if (res.rows.length === 0) {
          setShowMapper(true);
        }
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
    const tpl = importTemplates.find((t) => t.id === selectedTemplateId);
    const initialMap: ColumnMapping | undefined = tpl
      ? {
          dateColumn: tpl.dateColumn,
          descriptionColumn: tpl.descriptionColumn,
          amountColumn: tpl.amountColumn,
          creditColumn: tpl.creditColumn,
          debitColumn: tpl.debitColumn,
          typeColumn: tpl.typeColumn,
        }
      : undefined;
    await processFile(selected, initialMap);
  };

  const handleSaveTemplate = async () => {
    if (!templateName.trim() || !mapping.dateColumn || !mapping.descriptionColumn) return;
    const id = generateId();
    await db.importTemplates.add({
      id,
      name: templateName.trim(),
      institutionId: selectedInstitutionId || preview?.detectedInstitutionId,
      docType,
      dateColumn: mapping.dateColumn,
      descriptionColumn: mapping.descriptionColumn,
      amountColumn: mapping.amountColumn || undefined,
      creditColumn: mapping.creditColumn || undefined,
      debitColumn: mapping.debitColumn || undefined,
      typeColumn: mapping.typeColumn || undefined,
      createdAt: new Date().toISOString(),
    });
    setSelectedTemplateId(id);
    setTemplateName('');
  };

  const handleConfirmImport = async () => {
    if (!preview || !file || !targetId) return;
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
        docType,
        institutionId: selectedInstitutionId || preview.detectedInstitutionId,
        targetType,
        targetId,
        preview,
        transactionIds: newTxs.map((t) => t.id),
      });

      await db.transaction('rw', [db.transactions, db.importBatches], async () => {
        await db.transactions.bulkAdd(newTxs);
        await db.importBatches.add(batch);
      });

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
      <div className="space-y-3.5">
        <p className="text-xs leading-relaxed text-faline-taupe dark:text-zinc-400">
          Leitura 100% local no aparelho (Downloads, Documentos ou Arquivos). Suporta PDF com texto
          extraível, CSV, OFX, XLS e XLSX.
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">
              Tipo de documento
            </label>
            <select
              value={docType}
              onChange={(e) => {
                const nextDoc = e.target.value as 'statement' | 'invoice';
                setDocType(nextDoc);
                const nextTarget = nextDoc === 'invoice' ? 'card' : 'account';
                setTargetType(nextTarget);
                setTargetId(
                  nextTarget === 'account'
                    ? activeAccounts[0]?.id ?? ''
                    : activeCards[0]?.id ?? '',
                );
                setPreview(null);
              }}
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
            >
              <option value="statement">Extrato de conta</option>
              <option value="invoice">Fatura de cartão</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">
              {targetType === 'account' ? 'Conta de destino' : 'Cartão de destino'}
            </label>
            <select
              value={targetId}
              onChange={(e) => {
                setTargetId(e.target.value);
                setPreview(null);
              }}
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
            >
              {(targetType === 'account' ? activeAccounts : activeCards).length === 0 && (
                <option value="">Cadastre primeiro</option>
              )}
              {(targetType === 'account' ? activeAccounts : activeCards).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">
              Instituição (auto ou manual)
            </label>
            <select
              value={selectedInstitutionId}
              onChange={(e) => setSelectedInstitutionId(e.target.value)}
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
            >
              <option value="">Detectar automaticamente</option>
              {institutions.map((inst) => (
                <option key={inst.id} value={inst.id}>
                  {inst.customName || inst.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-faline-taupe">
              Modelo de colunas salvo
            </label>
            <select
              value={selectedTemplateId}
              onChange={(e) => {
                const id = e.target.value;
                setSelectedTemplateId(id);
                const tpl = importTemplates.find((t) => t.id === id);
                if (tpl && file) {
                  const nextMap: ColumnMapping = {
                    dateColumn: tpl.dateColumn,
                    descriptionColumn: tpl.descriptionColumn,
                    amountColumn: tpl.amountColumn,
                    creditColumn: tpl.creditColumn,
                    debitColumn: tpl.debitColumn,
                    typeColumn: tpl.typeColumn,
                  };
                  setMapping(nextMap);
                  processFile(file, nextMap);
                }
              }}
              className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-800"
            >
              <option value="">Padrão automático</option>
              {importTemplates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-faline-blue bg-faline-blue/10 p-4 text-center transition-colors hover:bg-faline-blue/15">
          <Upload className="h-6 w-6 text-faline-deep dark:text-faline-blue" />
          <span className="text-sm font-medium text-faline-deep dark:text-faline-blue">
            {file ? file.name : 'Selecionar arquivo (PDF, CSV, OFX, XLS, XLSX)'}
          </span>
          <input
            type="file"
            accept=".pdf,.csv,.ofx,.qfx,.xls,.xlsx,text/csv,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>

        {loading && (
          <div className="flex items-center justify-center gap-2 py-3 text-sm text-faline-deep">
            <RefreshCw className="h-4 w-4 animate-spin" />
            Processando arquivo localmente...
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl bg-status-danger/10 p-3 text-xs text-status-danger">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {preview && preview.warnings.length > 0 && (
          <div className="space-y-1 rounded-xl bg-status-warning/10 p-2.5 text-xs text-status-warning">
            {preview.warnings.map((w) => (
              <p key={w}>• {w}</p>
            ))}
          </div>
        )}

        {preview && preview.rawColumns && preview.rawColumns.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setShowMapper((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-faline-deep hover:underline dark:text-faline-blue"
            >
              <Settings2 className="h-3.5 w-3.5" />
              {showMapper ? 'Ocultar mapeamento de colunas' : 'Configurar colunas / salvar modelo'}
            </button>

            {showMapper && (
              <div className="mt-2 space-y-2.5 rounded-xl border border-border-soft bg-surface p-3 dark:border-zinc-700 dark:bg-zinc-800">
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <FileSpreadsheet className="h-4 w-4 text-faline-deep" />
                  Mapeamento personalizado de colunas
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-[11px] text-faline-taupe">Data *</label>
                    <select
                      value={mapping.dateColumn}
                      onChange={(e) => setMapping({ ...mapping, dateColumn: e.target.value })}
                      className="w-full rounded-lg border border-border-soft bg-faline-cream/40 px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      <option value="">Selecione</option>
                      {preview.rawColumns.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-faline-taupe">Descrição *</label>
                    <select
                      value={mapping.descriptionColumn}
                      onChange={(e) =>
                        setMapping({ ...mapping, descriptionColumn: e.target.value })
                      }
                      className="w-full rounded-lg border border-border-soft bg-faline-cream/40 px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      <option value="">Selecione</option>
                      {preview.rawColumns.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-faline-taupe">
                      Valor único (opc.)
                    </label>
                    <select
                      value={mapping.amountColumn ?? ''}
                      onChange={(e) => setMapping({ ...mapping, amountColumn: e.target.value })}
                      className="w-full rounded-lg border border-border-soft bg-faline-cream/40 px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      <option value="">Usar Crédito/Débito</option>
                      {preview.rawColumns.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-faline-taupe">
                      Coluna Crédito (opc.)
                    </label>
                    <select
                      value={mapping.creditColumn ?? ''}
                      onChange={(e) => setMapping({ ...mapping, creditColumn: e.target.value })}
                      className="w-full rounded-lg border border-border-soft bg-faline-cream/40 px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      <option value="">Nenhuma</option>
                      {preview.rawColumns.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-faline-taupe">
                      Coluna Débito (opc.)
                    </label>
                    <select
                      value={mapping.debitColumn ?? ''}
                      onChange={(e) => setMapping({ ...mapping, debitColumn: e.target.value })}
                      className="w-full rounded-lg border border-border-soft bg-faline-cream/40 px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      <option value="">Nenhuma</option>
                      {preview.rawColumns.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] text-faline-taupe">
                      Natureza C/D (opc.)
                    </label>
                    <select
                      value={mapping.typeColumn ?? ''}
                      onChange={(e) => setMapping({ ...mapping, typeColumn: e.target.value })}
                      className="w-full rounded-lg border border-border-soft bg-faline-cream/40 px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      <option value="">Nenhuma</option>
                      {preview.rawColumns.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    onClick={() => file && processFile(file, mapping)}
                    className="flex-1"
                  >
                    Aplicar mapeamento
                  </Button>
                </div>

                <div className="flex gap-2 border-t border-border-soft pt-2 dark:border-zinc-700">
                  <input
                    type="text"
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    placeholder="Salvar como modelo (ex: CSV Banco Inter)"
                    className="flex-1 rounded-lg border border-border-soft bg-faline-cream/40 px-2.5 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!templateName.trim()}
                    onClick={handleSaveTemplate}
                  >
                    <BookmarkPlus className="h-3.5 w-3.5" />
                    Salvar
                  </Button>
                </div>
              </div>
            )}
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
                <span className="text-faline-taupe">Duplicidades evitadas:</span>{' '}
                <strong className={preview.duplicateCount > 0 ? 'text-status-warning' : ''}>
                  {preview.duplicateCount}
                </strong>
              </div>
              <div>
                <span className="text-faline-taupe">Entradas/Estornos:</span>{' '}
                <strong className="text-status-success">
                  {formatCurrencyBRL(preview.totalIncomeCents)}
                </strong>
              </div>
              <div>
                <span className="text-faline-taupe">Saídas/Compras:</span>{' '}
                <strong className="text-status-danger">
                  {formatCurrencyBRL(preview.totalExpenseCents)}
                </strong>
              </div>
              {preview.reconciledRecurringCount > 0 && (
                <div className="col-span-2 text-[11px] text-faline-deep dark:text-faline-blue">
                  ✓ {preview.reconciledRecurringCount} lançamento(s) conciliado(s) com suas
                  recorrências cadastradas.
                </div>
              )}
            </div>

            <div className="max-h-60 space-y-2 overflow-y-auto pr-1">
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
                          {row.matchedRecurringId && ' • Recorrência conciliada'}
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
                      Criar regra futura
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
