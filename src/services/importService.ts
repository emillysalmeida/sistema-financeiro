import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type {
  CategorizationRule,
  Category,
  ImportBatch,
  Institution,
  RecurringExpense,
  RecurringIncome,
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
  matchedRecurringId?: string;
  installmentNumber?: number;
  totalInstallments?: number;
  selected: boolean;
}

export interface StatementPreview {
  format: SupportedFormat;
  docType: 'statement' | 'invoice';
  detectedInstitutionId?: string;
  rows: ParsedStatementRow[];
  periodStart?: string;
  periodEnd?: string;
  totalIncomeCents: number;
  totalExpenseCents: number;
  duplicateCount: number;
  transferCount: number;
  pendingReviewCount: number;
  reconciledRecurringCount: number;
  warnings: string[];
  rawColumns?: string[];
  rawRecords?: Record<string, string>[];
}

export interface ColumnMapping {
  dateColumn: string;
  descriptionColumn: string;
  amountColumn?: string;
  creditColumn?: string;
  debitColumn?: string;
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

const BANK_DETECTION_HINTS: Array<{ keywords: string[]; id: string }> = [
  { keywords: ['nubank', 'nu pagamentos', 'roxinho'], id: 'inst-nubank' },
  { keywords: ['mercado pago', 'mercadopago', 'meli'], id: 'inst-mercadopago' },
  { keywords: ['itau', 'unibanco'], id: 'inst-itau' },
  { keywords: ['banco do brasil', 'bb s a'], id: 'inst-bb' },
  { keywords: ['bradesco'], id: 'inst-bradesco' },
  { keywords: ['btg pactual', 'banco btg'], id: 'inst-btg' },
  { keywords: ['c6 bank', 'banco c6'], id: 'inst-c6' },
  { keywords: ['caixa economica', 'cef'], id: 'inst-caixa' },
  { keywords: ['banco inter', 'intermedium'], id: 'inst-inter' },
  { keywords: ['banco neon', 'neon pagamentos'], id: 'inst-neon' },
  { keywords: ['pagbank', 'pagseguro'], id: 'inst-pagbank' },
  { keywords: ['picpay'], id: 'inst-picpay' },
  { keywords: ['santander'], id: 'inst-santander' },
  { keywords: ['sicredi'], id: 'inst-sicredi' },
  { keywords: ['sicoob'], id: 'inst-sicoob' },
];

export function detectInstitutionFromContent(
  fileName: string,
  sampleText: string,
  customInstitutions?: Institution[],
): string | undefined {
  const combined = normalizeForMatch(`${fileName} ${sampleText}`);

  // Verifica instituições personalizadas da instalação primeiro
  if (customInstitutions) {
    for (const inst of customInstitutions) {
      if (inst.isCustom || inst.customName) {
        const label = normalizeForMatch(inst.customName || inst.name);
        if (label.length >= 3 && combined.includes(label)) {
          return inst.id;
        }
      }
    }
  }

  for (const hint of BANK_DETECTION_HINTS) {
    if (hint.keywords.some((kw) => combined.includes(kw))) {
      return hint.id;
    }
  }
  return undefined;
}

export function parseBrazilianDateToISO(raw: string): string | null {
  const trimmed = raw.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  const brMatch = /^(\d{2})[/\-.](\d{2})[/\-.](\d{4})/.exec(trimmed);
  if (brMatch) return `${brMatch[3]}-${brMatch[2]}-${brMatch[1]}`;

  const brShortYear = /^(\d{2})[/\-.](\d{2})[/\-.](\d{2})$/.exec(trimmed);
  if (brShortYear) return `20${brShortYear[3]}-${brShortYear[2]}-${brShortYear[1]}`;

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
    (norm.includes('pix enviado') && norm.includes('mesma titularidade')) ||
    (norm.includes('resgate') && norm.includes('conta'))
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

  const findCol = (candidates: string[], excludeCols: Array<string | undefined> = []): string | undefined => {
    for (const candidate of candidates) {
      const found = columns.find(
        (col) => !excludeCols.includes(col) && normalizeForMatch(col).includes(candidate),
      );
      if (found) return found;
    }
    return undefined;
  };

  const dateCol = mapping?.dateColumn || findCol(['data', 'date', 'dt', 'lancamento']);
  const descCol =
    mapping?.descriptionColumn ||
    findCol(['descricao', 'historico', 'estabelecimento', 'title', 'memo', 'lancamento'], [dateCol]);
  const amountCol =
    mapping?.amountColumn || findCol(['valor', 'amount', 'quantia', 'value'], [dateCol, descCol]);
  const creditCol =
    mapping?.creditColumn ||
    (!amountCol ? findCol(['credito', 'entrada', 'credit'], [dateCol, descCol]) : undefined);
  const debitCol =
    mapping?.debitColumn ||
    (!amountCol ? findCol(['debito', 'saida', 'debit'], [dateCol, descCol]) : undefined);
  const typeCol =
    mapping?.typeColumn || findCol(['tipo', 'type', 'natureza'], [dateCol, descCol]);
  const idCol = findCol(['identificador', 'fitid', 'codigo', 'id'], [dateCol, descCol]);

  const hasSeparateCreditDebit = Boolean(creditCol || debitCol);
  if (!dateCol || !descCol || (!amountCol && !hasSeparateCreditDebit)) {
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
    if (!rawDate || !rawDesc) continue;

    const date = parseBrazilianDateToISO(rawDate);
    if (!date) continue;

    let amountCents = 0;
    let isCredit = false;

    if (mapping?.creditColumn || mapping?.debitColumn || (!amountCol && hasSeparateCreditDebit)) {
      const cVal = creditCol ? Math.abs(parseMoneyToCents(String(row[creditCol] ?? ''))) : 0;
      const dVal = debitCol ? Math.abs(parseMoneyToCents(String(row[debitCol] ?? ''))) : 0;
      if (cVal > 0) {
        amountCents = cVal;
        isCredit = true;
      } else if (dVal > 0) {
        amountCents = dVal;
        isCredit = false;
      }
    } else if (amountCol) {
      const rawAmount = String(row[amountCol] ?? '').trim();
      if (!rawAmount) continue;
      const signedCents = parseMoneyToCents(rawAmount);
      if (signedCents === 0) continue;
      amountCents = Math.abs(signedCents);
      const typeVal = typeCol ? normalizeForMatch(String(row[typeCol] ?? '')) : '';
      isCredit =
        typeVal.includes('entrada') ||
        typeVal.includes('credito') ||
        typeVal.includes('receita') ||
        typeVal === 'c' ||
        (typeVal === '' && signedCents > 0);
    }

    if (amountCents === 0) continue;

    entries.push({
      date,
      description: rawDesc,
      amountCents,
      isCredit,
      externalId: idCol ? String(row[idCol] ?? '').trim() || undefined : undefined,
    });
  }

  return { entries, columns };
}

function findMatchingRecurringId(
  description: string,
  amountCents: number,
  isCredit: boolean,
  recurringIncomes: RecurringIncome[] = [],
  recurringExpenses: RecurringExpense[] = [],
): string | undefined {
  const normDesc = normalizeForMatch(description);
  if (!normDesc) return undefined;

  if (isCredit) {
    const match = recurringIncomes.find((inc) => {
      if (!inc.isActive) return false;
      const incName = normalizeForMatch(inc.name);
      const nameMatches = incName.length >= 3 && (normDesc.includes(incName) || incName.includes(normDesc));
      const amountClose = Math.abs(inc.amountCents - amountCents) <= Math.max(500, inc.amountCents * 0.05);
      return nameMatches && amountClose;
    });
    return match?.id;
  }

  const expMatch = recurringExpenses.find((exp) => {
    if (!exp.isActive) return false;
    const expName = normalizeForMatch(exp.name);
    const nameMatches = expName.length >= 3 && (normDesc.includes(expName) || expName.includes(normDesc));
    const amountClose = Math.abs(exp.amountCents - amountCents) <= Math.max(500, exp.amountCents * 0.1);
    return nameMatches && amountClose;
  });
  return expMatch?.id;
}

export async function parseStatementFile(params: {
  file: File;
  targetType: 'account' | 'card';
  targetId: string;
  docType?: 'statement' | 'invoice';
  existingTransactions: Transaction[];
  rules: CategorizationRule[];
  categories: Category[];
  institutions?: Institution[];
  recurringIncomes?: RecurringIncome[];
  recurringExpenses?: RecurringExpense[];
  manualMapping?: ColumnMapping;
}): Promise<StatementPreview> {
  const format = detectFileFormat(params.file.name);
  if (!format) {
    throw new Error('Formato de arquivo não suportado. Use PDF, CSV, OFX, XLS ou XLSX.');
  }

  const docType = params.docType ?? (params.targetType === 'card' ? 'invoice' : 'statement');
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
      warnings.push('Não foi possível identificar automaticamente as colunas. Configure o mapeamento abaixo.');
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
      warnings.push('Configure as colunas de Data, Descrição e Valor (ou Crédito/Débito) para interpretar esta planilha.');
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
        'O texto foi extraído do PDF, mas o layout deste banco difere do padrão tabular reconhecido. Recomendamos exportar em CSV ou OFX.',
      );
    }
  }

  const detectedInstitutionId = detectInstitutionFromContent(
    params.file.name,
    sampleText,
    params.institutions,
  );

  const existingExternalIds = new Set(
    params.existingTransactions.map((t) => t.externalId).filter(Boolean) as string[],
  );
  const existingFingerprints = new Set(
    params.existingTransactions.map((t) => t.fingerprint).filter(Boolean) as string[],
  );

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
    if (params.targetType === 'card' || docType === 'invoice') {
      // Em faturas CSV (ex: Nubank), valores positivos costumam ser compras e valores negativos estornos/pagamentos,
      // mas respeitamos o sinal normalizado ou se for compra explícita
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
      txType === 'income' ? 'income' : 'expense',
    );
    const installmentInfo = extractInstallmentInfo(entry.description);

    const matchedRecurringId = findMatchingRecurringId(
      entry.description,
      entry.amountCents,
      txType === 'income',
      params.recurringIncomes,
      params.recurringExpenses,
    );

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
      matchedRecurringId,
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
    docType,
    detectedInstitutionId,
    rows,
    periodStart: dates[0],
    periodEnd: dates[dates.length - 1],
    totalIncomeCents,
    totalExpenseCents,
    duplicateCount: rows.filter((r) => r.isDuplicate).length,
    transferCount: rows.filter((r) => r.isPotentialInternalTransfer).length,
    pendingReviewCount: rows.filter((r) => r.needsReview).length,
    reconciledRecurringCount: rows.filter((r) => Boolean(r.matchedRecurringId)).length,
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
      recurringSourceId: r.matchedRecurringId,
      recurrenceClass: r.matchedRecurringId ? 'recurring' : 'occasional',
      status: r.needsReview ? 'pending_review' : 'confirmed',
      recurrence: r.matchedRecurringId ? 'monthly' : 'none',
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
  docType?: 'statement' | 'invoice';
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
    docType: params.docType ?? params.preview.docType,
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
