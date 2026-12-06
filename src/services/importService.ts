import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type {
  CategorizationRule,
  Category,
  ImportBatch,
  Transaction,
  TransactionType,
} from '../types/finance';
import { generateId, parseMoneyToCents, toMonthKey } from '../utils/formatters';
import { normalizeForMatch, suggestCategory } from './categorizationService';

export type SupportedFormat = 'csv' | 'ofx' | 'xls' | 'xlsx' | 'pdf';

export interface ParsedStatementRow {
  tempId: string;
  date: string; // YYYY-MM-DD
  originalDescription: string;
  description: string;
  merchant?: string;
  amountCents: number; // sempre positivo
  type: TransactionType;
  categoryId: string;
  subcategory?: string;
  needsReview: boolean;
  externalId?: string;
  fingerprint: string;
  isDuplicate: boolean;
  duplicateReason?: string;
  isPotentialInternalTransfer: boolean;
  installmentNumber?: number;
  totalInstallments?: number;
  selected: boolean;
}

export interface StatementPreview {
  format: SupportedFormat;
  detectedInstitutionId?: string;
  rows: ParsedStatementRow[];
  periodStart?: string;
  periodEnd?: string;
  totalIncomeCents: number;
  totalExpenseCents: number;
  duplicateCount: number;
  transferCount: number;
  pendingReviewCount: number;
  warnings: string[];
  rawColumns?: string[];
  rawRecords?: Record<string, string>[];
}

export interface ColumnMapping {
  dateColumn: string;
  descriptionColumn: string;
  amountColumn: string;
  typeColumn?: string;
}

export function detectFileFormat(fileName: string): SupportedFormat | null {
  const ext = fileName.split('.').pop()?.toLowerCase();
  if (ext === 'csv') return 'csv';
  if (ext === 'ofx' || ext === 'qfx') return 'ofx';
  if (ext === 'xls') return 'xls';
  if (ext === 'xlsx') return 'xlsx';
  if (ext === 'pdf') return 'pdf';
  return null;
}

export function detectInstitutionFromContent(fileName: string, sampleText: string): string | undefined {
  const combined = `${fileName} ${sampleText}`.toLowerCase();
  if (combined.includes('nubank') || combined.includes('nu pagamentos') || combined.includes('roxinho')) {
    return 'inst-nubank';
  }
  if (combined.includes('mercado pago') || combined.includes('mercadopago') || combined.includes('meli')) {
    return 'inst-mercadopago';
  }
  if (combined.includes('itau') || combined.includes('itaú') || combined.includes('unibanco')) {
    return 'inst-itau';
  }
  return undefined;
}

export function parseBrazilianDateToISO(raw: string): string | null {
  const trimmed = raw.trim();
  // YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  // DD/MM/YYYY or DD-MM-YYYY
  const brMatch = /^(\d{2})[/\-.](\d{2})[/\-.](\d{4})/.exec(trimmed);
  if (brMatch) return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;

  // OFX YYYYMMDD
  const ofxMatch = /^(\d{4})(\d{2})(\d{2})/.exec(trimmed);
  if (ofxMatch) return `${ofxMatch[1]}-${ofxMatch[2]}-${ofxMatch[3]}`;

  return null;
}

export function extractInstallmentInfo(description: string): {
  installmentNumber?: number;
  totalInstallments?: number;
} {
  const match = /(?:parcela\s*)?(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})/i.exec(description);
  if (!match) return {};
  const num = Number(match[1]);
  const total = Number(match[2]);
  if (num >= 1 && total >= num && total <= 48) {
    return { installmentNumber: num, totalInstallments: total };
  }
  return {};
}

export function buildFingerprint(
  targetId: string,
  date: string,
  amountCents: number,
  description: string,
  occurrenceIndex: number,
): string {
  return `${targetId}|${date}|${amountCents}|${normalizeForMatch(description)}|#${occurrenceIndex}`;
}

function isLikelyInternalTransfer(description: string): boolean {
  const norm = normalizeForMatch(description);
  return (
    norm.includes('transferencia entre contas') ||
    norm.includes('transf entre contas') ||
    norm.includes('pix enviado') && norm.includes('mesma titularidade') ||
    norm.includes('resgate') && norm.includes('conta')
  );
}

export function parseOFXContent(ofxText: string): Array<{
  date: string;
  description: string;
  amountCents: number;
  externalId?: string;
  isCredit: boolean;
}> {
  const transactions: Array<{
    date: string;
    description: string;
    amountCents: number;
    externalId?: string;
    isCredit: boolean;
  }> = [];

  const blocks = ofxText.split(/<STMTTRN>/i).slice(1);
  for (const block of blocks) {
    const endIdx = block.search(/<\/STMTTRN>/i);
    const content = endIdx >= 0 ? block.slice(0, endIdx) : block;

    const getTag = (tag: string): string => {
      const regex = new RegExp(`<${tag}>([^<\\r\\n]+)`, 'i');
      const m = regex.exec(content);
      return m ? m[1].trim() : '';
    };

    const rawDate = getTag('DTPOSTED');
    const rawAmount = getTag('TRNAMT');
    const memo = getTag('MEMO') || getTag('NAME') || 'Movimentação OFX';
    const fitid = getTag('FITID') || undefined;
    const trnType = getTag('TRNTYPE').toUpperCase();

    const date = parseBrazilianDateToISO(rawDate);
    if (!date || !rawAmount) continue;

    const signedCents = parseMoneyToCents(rawAmount);
    if (signedCents === 0) continue;

    const isCredit = signedCents > 0 || trnType === 'CREDIT' || trnType === 'DEP';
    transactions.push({
      date,
      description: memo,
      amountCents: Math.abs(signedCents),
      externalId: fitid,
      isCredit,
    });
  }

  return transactions;
}

async function extractTextFromPDF(buffer: ArrayBuffer): Promise<string> {
  const pdfjs = await import('pdfjs-dist');
  // Configura worker local empacotado pelo Vite quando disponível
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url,
    ).toString();
  }
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(buffer) });
  const pdf = await loadingTask.promise;
  const pages: string[] = [];
  for (let i = 1; i <= pdf.numPages; i += 1) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const strings = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .filter(Boolean);
    pages.push(strings.join(' '));
  }
  return pages.join('\n');
}

function parseLinesFromPDFText(text: string): Array<{
  date: string;
  description: string;
  amountCents: number;
  isCredit: boolean;
}> {
  const results: Array<{
    date: string;
    description: string;
    amountCents: number;
    isCredit: boolean;
  }> = [];

  // Padrão brasileiro comum em extratos/faturas: DD/MM/AAAA Descrição Valor
  const lineRegex = /(\d{2}\/\d{2}\/\d{4})\s+(.+?)\s+(-?\s*(?:R\$\s*)?\d{1,3}(?:\.\d{3})*,\d{2})/g;
  let match: RegExpExecArray | null;
  while ((match = lineRegex.exec(text)) !== null) {
    const date = parseBrazilianDateToISO(match[1]);
    const description = match[2].trim();
    const rawAmount = match[3].replace(/\s+/g, '');
    const signedCents = parseMoneyToCents(rawAmount);
    if (!date || signedCents === 0) continue;
    results.push({
      date,
      description,
      amountCents: Math.abs(signedCents),
      isCredit: signedCents > 0 && !description.toLowerCase().includes('compra'),
    });
  }
  return results;
}

function normalizeTabularRecords(
  records: Record<string, string>[],
  mapping?: ColumnMapping,
): {
  entries: Array<{ date: string; description: string; amountCents: number; isCredit: boolean; externalId?: string }>;
  columns: string[];
} {
  if (records.length === 0) return { entries: [], columns: [] };
  const columns = Object.keys(records[0]);

  const findCol = (candidates: string[]): string | undefined =>
    columns.find((col) => candidates.some((c) => normalizeForMatch(col).includes(c)));

  const dateCol = mapping?.dateColumn || findCol(['data', 'date', 'dt', 'lancamento']);
  const descCol = mapping?.descriptionColumn || findCol(['descricao', 'historico', 'estabelecimento', 'title', 'memo', 'lancamento']);
  const amountCol = mapping?.amountColumn || findCol(['valor', 'amount', 'quantia', 'value']);
  const typeCol = mapping?.typeColumn || findCol(['tipo', 'type', 'natureza']);
  const idCol = findCol(['identificador', 'id', 'fitid', 'codigo']);

  if (!dateCol || !descCol || !amountCol) {
    return { entries: [], columns };
  }

  const entries: Array<{
    date: string;
    description: string;
    amountCents: number;
    isCredit: boolean;
    externalId?: string;
  }> = [];

  for (const row of records) {
    const rawDate = String(row[dateCol] ?? '').trim();
    const rawDesc = String(row[descCol] ?? '').trim();
    const rawAmount = String(row[amountCol] ?? '').trim();
    if (!rawDate || !rawDesc || !rawAmount) continue;

    const date = parseBrazilianDateToISO(rawDate);
    const signedCents = parseMoneyToCents(rawAmount);
    if (!date || signedCents === 0) continue;

    const typeVal = typeCol ? normalizeForMatch(String(row[typeCol] ?? '')) : '';
    const isCredit =
      typeVal.includes('entrada') ||
      typeVal.includes('credito') ||
      typeVal.includes('receita') ||
      (typeVal === '' && signedCents > 0);

    entries.push({
      date,
      description: rawDesc,
      amountCents: Math.abs(signedCents),
      isCredit,
      externalId: idCol ? String(row[idCol] ?? '').trim() || undefined : undefined,
    });
  }

  return { entries, columns };
}

export async function parseStatementFile(params: {
  file: File;
  targetType: 'account' | 'card';
  targetId: string;
  existingTransactions: Transaction[];
  rules: CategorizationRule[];
  categories: Category[];
  manualMapping?: ColumnMapping;
}): Promise<StatementPreview> {
  const format = detectFileFormat(params.file.name);
  if (!format) {
    throw new Error('Formato de arquivo não suportado. Use PDF, CSV, OFX, XLS ou XLSX.');
  }

  const warnings: string[] = [];
  let rawEntries: Array<{
    date: string;
    description: string;
    amountCents: number;
    isCredit: boolean;
    externalId?: string;
  }> = [];
  let rawColumns: string[] | undefined;
  let rawRecords: Record<string, string>[] | undefined;
  let sampleText = '';

  if (format === 'ofx') {
    const text = await params.file.text();
    sampleText = text.slice(0, 1500);
    rawEntries = parseOFXContent(text);
    if (rawEntries.length === 0) {
      warnings.push('Nenhuma movimentação válida encontrada no arquivo OFX.');
    }
  } else if (format === 'csv') {
    const text = await params.file.text();
    sampleText = text.slice(0, 1500);
    const parsed = Papa.parse<Record<string, string>>(text, {
      header: true,
      skipEmptyLines: true,
    });
    rawRecords = parsed.data;
    const normalized = normalizeTabularRecords(parsed.data, params.manualMapping);
    rawColumns = normalized.columns;
    rawEntries = normalized.entries;
    if (rawEntries.length === 0 && rawColumns.length > 0) {
      warnings.push('Não foi possível identificar automaticamente as colunas. Mapeie manualmente abaixo.');
    }
  } else if (format === 'xls' || format === 'xlsx') {
    const buffer = await params.file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet) {
      throw new Error('Planilha vazia.');
    }
    const sheet = workbook.Sheets[firstSheet];
    const records = XLSX.utils.sheet_to_json<Record<string, string>>(sheet, { raw: false });
    rawRecords = records;
    sampleText = JSON.stringify(records.slice(0, 5));
    const normalized = normalizeTabularRecords(records, params.manualMapping);
    rawColumns = normalized.columns;
    rawEntries = normalized.entries;
    if (rawEntries.length === 0 && rawColumns.length > 0) {
      warnings.push('Mapeie as colunas de Data, Descrição e Valor para interpretar esta planilha.');
    }
  } else if (format === 'pdf') {
    const buffer = await params.file.arrayBuffer();
    const pdfText = await extractTextFromPDF(buffer);
    sampleText = pdfText.slice(0, 1500);
    if (pdfText.trim().length < 20) {
      throw new Error(
        'Este PDF parece ser uma imagem digitalizada sem texto extraível. Para sua privacidade e precisão, exporte o extrato em CSV, OFX ou XLSX pelo aplicativo do seu banco.',
      );
    }
    rawEntries = parseLinesFromPDFText(pdfText);
    if (rawEntries.length === 0) {
      warnings.push(
        'O texto foi extraído do PDF, mas não seguiu um padrão tabular reconhecido. Recomendamos exportar em CSV ou OFX.',
      );
    }
  }

  const detectedInstitutionId = detectInstitutionFromContent(params.file.name, sampleText);

  const existingExternalIds = new Set(
    params.existingTransactions.map((t) => t.externalId).filter(Boolean) as string[],
  );
  const existingFingerprints = new Set(
    params.existingTransactions.map((t) => t.fingerprint).filter(Boolean) as string[],
  );

  // Conta ocorrências no próprio lote para distinguir duas compras legítimas idênticas na mesma data e valor
  const batchOccurrenceCounter = new Map<string, number>();

  const rows: ParsedStatementRow[] = rawEntries.map((entry) => {
    const baseKey = `${params.targetId}|${entry.date}|${entry.amountCents}|${normalizeForMatch(entry.description)}`;
    const occIdx = (batchOccurrenceCounter.get(baseKey) ?? 0) + 1;
    batchOccurrenceCounter.set(baseKey, occIdx);

    const fingerprint = buildFingerprint(
      params.targetId,
      entry.date,
      entry.amountCents,
      entry.description,
      occIdx,
    );

    const isDupByExternalId = Boolean(entry.externalId && existingExternalIds.has(entry.externalId));
    const isDupByFingerprint = existingFingerprints.has(fingerprint);
    const isDuplicate = isDupByExternalId || isDupByFingerprint;

    let txType: TransactionType;
    if (params.targetType === 'card') {
      txType = entry.isCredit ? 'refund' : 'card_purchase';
    } else {
      txType = entry.isCredit ? 'income' : 'expense';
    }

    const isPotentialTransfer = isLikelyInternalTransfer(entry.description);
    if (isPotentialTransfer) {
      txType = 'transfer';
    }

    const catSuggestion = suggestCategory(
      entry.description,
      undefined,
      params.rules,
      params.categories,
      entry.isCredit ? 'income' : 'expense',
    );
    const installmentInfo = extractInstallmentInfo(entry.description);

    return {
      tempId: generateId(),
      date: entry.date,
      originalDescription: entry.description,
      description: entry.description,
      amountCents: entry.amountCents,
      type: txType,
      categoryId: catSuggestion.categoryId,
      subcategory: catSuggestion.subcategory,
      needsReview: catSuggestion.needsReview || isDuplicate,
      externalId: entry.externalId,
      fingerprint,
      isDuplicate,
      duplicateReason: isDupByExternalId
        ? 'Identificador bancário já importado'
        : isDupByFingerprint
          ? 'Movimentação idêntica já registrada neste período'
          : undefined,
      isPotentialInternalTransfer: isPotentialTransfer,
      installmentNumber: installmentInfo.installmentNumber,
      totalInstallments: installmentInfo.totalInstallments,
      selected: !isDuplicate,
    };
  });

  const dates = rows.map((r) => r.date).sort();
  const totalIncomeCents = rows
    .filter((r) => r.selected && (r.type === 'income' || r.type === 'refund'))
    .reduce((s, r) => s + r.amountCents, 0);
  const totalExpenseCents = rows
    .filter((r) => r.selected && (r.type === 'expense' || r.type === 'card_purchase'))
    .reduce((s, r) => s + r.amountCents, 0);

  return {
    format,
    detectedInstitutionId,
    rows,
    periodStart: dates[0],
    periodEnd: dates[dates.length - 1],
    totalIncomeCents,
    totalExpenseCents,
    duplicateCount: rows.filter((r) => r.isDuplicate).length,
    transferCount: rows.filter((r) => r.isPotentialInternalTransfer).length,
    pendingReviewCount: rows.filter((r) => r.needsReview).length,
    warnings,
    rawColumns,
    rawRecords,
  };
}

export function buildTransactionsFromPreview(params: {
  rows: ParsedStatementRow[];
  targetType: 'account' | 'card';
  targetId: string;
  batchId: string;
}): Transaction[] {
  const now = new Date().toISOString();
  return params.rows
    .filter((r) => r.selected)
    .map((r) => ({
      id: generateId(),
      type: r.type,
      amountCents: r.amountCents,
      date: r.date,
      description: r.description,
      originalDescription: r.originalDescription,
      merchant: r.merchant,
      categoryId: r.categoryId,
      subcategory: r.subcategory,
      accountId: params.targetType === 'account' ? params.targetId : undefined,
      cardId: params.targetType === 'card' ? params.targetId : undefined,
      invoiceMonth: params.targetType === 'card' ? toMonthKey(r.date) : undefined,
      installmentNumber: r.installmentNumber,
      totalInstallments: r.totalInstallments,
      status: r.needsReview ? 'pending_review' : 'confirmed',
      recurrence: 'none',
      origin: 'imported',
      importBatchId: params.batchId,
      externalId: r.externalId,
      fingerprint: r.fingerprint,
      createdAt: now,
      updatedAt: now,
    }));
}

export function createImportBatchRecord(params: {
  batchId: string;
  fileName: string;
  format: SupportedFormat;
  institutionId?: string;
  targetType: 'account' | 'card';
  targetId: string;
  preview: StatementPreview;
  transactionIds: string[];
}): ImportBatch {
  return {
    id: params.batchId,
    fileName: params.fileName,
    format: params.format,
    institutionId: params.institutionId,
    targetAccountId: params.targetType === 'account' ? params.targetId : undefined,
    targetCardId: params.targetType === 'card' ? params.targetId : undefined,
    importedAt: new Date().toISOString(),
    periodStart: params.preview.periodStart,
    periodEnd: params.preview.periodEnd,
    recordCount: params.transactionIds.length,
    status: 'completed',
    errors: params.preview.warnings,
    transactionIds: params.transactionIds,
  };
}
