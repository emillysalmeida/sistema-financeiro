import { LocalNotifications } from '@capacitor/local-notifications';
import type {
  CreditCard,
  Debt,
  NotificationPreferences,
  RecurringExpense,
  RecurringIncome,
} from '../types/finance';
import { isAndroidNative } from '../utils/platform';

export async function requestAndroidNotificationPermission(): Promise<boolean> {
  if (!isAndroidNative()) return false;
  try {
    const current = await LocalNotifications.checkPermissions();
    if (current.display === 'granted') return true;
    const requested = await LocalNotifications.requestPermissions();
    return requested.display === 'granted';
  } catch {
    return false;
  }
}

/**
 * Agenda lembretes locais no Android sem depender de servidores externos e SEM expor valores
 * monetários na tela bloqueada (privacidade por padrão).
 */
export async function syncAndroidLocalReminders(params: {
  prefs?: NotificationPreferences;
  cards: CreditCard[];
  debts: Debt[];
  recurringExpenses: RecurringExpense[];
  recurringIncomes: RecurringIncome[];
  lastBackupAt?: string;
  backupReminderDays: number;
}): Promise<number> {
  if (!isAndroidNative() || !params.prefs?.localAndroidEnabled) {
    return 0;
  }

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') return 0;

    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications });
    }

    const now = new Date();
    const notifications: Array<{
      id: number;
      title: string;
      body: string;
      schedule: { at: Date };
    }> = [];
    let nextId = 1001;

    const buildNextOccurrenceDate = (day: number, hour = 9): Date => {
      const safeDay = Math.min(28, Math.max(1, day));
      let target = new Date(now.getFullYear(), now.getMonth(), safeDay, hour, 0, 0);
      if (target.getTime() <= now.getTime() + 60_000) {
        target = new Date(now.getFullYear(), now.getMonth() + 1, safeDay, hour, 0, 0);
      }
      return target;
    };

    if (params.prefs.invoices) {
      for (const card of params.cards.filter((c) => !c.isArchived)) {
        notifications.push({
          id: nextId++,
          title: 'Faline — Lembrete de fatura',
          body: `O vencimento de "${card.name}" está próximo. Abra a Faline para conferir.`,
          schedule: { at: buildNextOccurrenceDate(Math.max(1, card.dueDay - 1)) },
        });
      }
    }

    if (params.prefs.bills) {
      for (const exp of params.recurringExpenses.filter((e) => e.isActive)) {
        notifications.push({
          id: nextId++,
          title: 'Faline — Compromisso recorrente',
          body: `Lembrete de vencimento: "${exp.name}".`,
          schedule: { at: buildNextOccurrenceDate(exp.dueDay) },
        });
      }
    }

    if (params.prefs.debts) {
      for (const debt of params.debts.filter((d) => d.status !== 'paid' && d.dueDay)) {
        notifications.push({
          id: nextId++,
          title: 'Faline — Parcela de acordo/dívida',
          body: `Lembrete de vencimento referente a "${debt.name}".`,
          schedule: { at: buildNextOccurrenceDate(debt.dueDay!) },
        });
      }
    }

    if (params.prefs.incomes) {
      for (const inc of params.recurringIncomes.filter((i) => i.isActive)) {
        notifications.push({
          id: nextId++,
          title: 'Faline — Recebimento previsto',
          body: `Data prevista para "${inc.name}". Confirme na Faline quando receber.`,
          schedule: { at: buildNextOccurrenceDate(inc.expectedDay) },
        });
      }
    }

    if (params.prefs.backups && params.backupReminderDays > 0) {
      const backupDate = new Date(
        now.getTime() + params.backupReminderDays * 24 * 60 * 60 * 1000,
      );
      backupDate.setHours(10, 0, 0, 0);
      notifications.push({
        id: nextId++,
        title: 'Faline — Proteja seus dados',
        body: 'Que tal exportar um backup criptografado atualizado no seu aparelho?',
        schedule: { at: backupDate },
      });
    }

    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications: notifications.slice(0, 40) });
    }
    return notifications.length;
  } catch {
    return 0;
  }
}
