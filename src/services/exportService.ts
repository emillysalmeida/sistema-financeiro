import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import type { Category, CreditCard, Debt, RecurringExpense, Transaction } from '../types/finance';
import { formatCurrencyBRL, formatDateBR, toISODate } from '../utils/formatters';
import { isCapacitorNative } from '../utils/platform';

function escapeCsvCell(value: string): string {
  const safe = value.replace(/"/g, '""');
  return `"${safe}"`;
}

export function exportTransactionsToCsv(
  transactions: Transaction[],
  categories: Category[],
): string {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const header = ['Data', 'Descrição', 'Tipo', 'Categoria', 'Subcategoria', 'Valor (BRL)', 'Status', 'Origem'];
  const rows = transactions.map((t) => [
    formatDateBR(t.date),
    t.description,
    t.type,
    catMap.get(t.categoryId) ?? 'Outros',
    t.subcategory ?? '',
    formatCurrencyBRL(t.amountCents),
    t.status,
    t.origin,
  ]);
  return [header, ...rows].map((row) => row.map(escapeCsvCell).join(';')).join('\n');
}

/**
 * Exporta ou compartilha um arquivo localmente.
 * No navegador/PWA utiliza download via Blob.
 * No Android (Capacitor) grava no diretório Cache isolado do app e abre a folha nativa do sistema
 * para salvar em Downloads, Documentos ou outro provedor sem exigir permissões amplas de armazenamento.
 */
export async function triggerFileDownload(
  content: string,
  fileName: string,
  mimeType: string,
): Promise<void> {
  if (isCapacitorNative()) {
    const result = await Filesystem.writeFile({
      path: fileName,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({
      title: fileName,
      text: 'Arquivo gerado localmente pela Faline',
      url: result.uri,
      dialogTitle: 'Salvar ou compartilhar arquivo',
    });
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Gera arquivo .ics compatível com Calendário do iPhone (iOS) e Google Agenda (Android).
 */
export function generateCalendarICS(params: {
  cards: CreditCard[];
  debts: Debt[];
  recurringExpenses: RecurringExpense[];
  referenceDate?: Date;
}): string {
  const now = params.referenceDate ?? new Date();
  const year = now.getFullYear();
  const month = now.getMonth();

  const toIcsDate = (d: Date): string => toISODate(d).replace(/-/g, '');
  const events: string[] = [];

  const pushEvent = (uid: string, title: string, day: number, description: string) => {
    const safeDay = Math.min(28, Math.max(1, day));
    let eventDate = new Date(year, month, safeDay);
    if (eventDate < now) {
      eventDate = new Date(year, month + 1, safeDay);
    }
    const dt = toIcsDate(eventDate);
    events.push(
      [
        'BEGIN:VEVENT',
        `UID:${uid}@faline.app`,
        `DTSTART;VALUE=DATE:${dt}`,
        `SUMMARY:${title}`,
        `DESCRIPTION:${description}`,
        'END:VEVENT',
      ].join('\r\n'),
    );
  };

  for (const card of params.cards.filter((c) => !c.isArchived)) {
    pushEvent(
      `card-due-${card.id}`,
      `Faline: Vencimento ${card.name}`,
      card.dueDay,
      `Lembrete de vencimento da fatura do ${card.name}.`,
    );
  }

  for (const debt of params.debts.filter((d) => d.status !== 'paid' && d.dueDay)) {
    pushEvent(
      `debt-due-${debt.id}`,
      `Faline: Parcela ${debt.name}`,
      debt.dueDay!,
      `Vencimento de compromisso (${debt.creditor}).`,
    );
  }

  for (const exp of params.recurringExpenses.filter((e) => e.isActive)) {
    pushEvent(
      `exp-due-${exp.id}`,
      `Faline: Conta ${exp.name}`,
      exp.dueDay,
      `Compromisso recorrente previsto na Faline.`,
    );
  }

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Faline//Gestao Financeira//PT-BR',
    'CALSCALE:GREGORIAN',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');
}
