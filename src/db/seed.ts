import type { FalineDatabase } from './database';
import type {
  AppSettings,
  Category,
  DashboardWidgetConfig,
  Institution,
  NotificationPreferences,
  UserProfile,
} from '../types/finance';

export const DEFAULT_DASHBOARD_WIDGETS: DashboardWidgetConfig[] = [
  { id: 'consolidated_balance', visible: true },
  { id: 'safe_to_spend', visible: true },
  { id: 'income_expense', visible: true },
  { id: 'account_balances', visible: true },
  { id: 'upcoming_dues', visible: true },
  { id: 'invoices', visible: true },
  { id: 'debts', visible: true },
  { id: 'goals', visible: true },
  { id: 'budgets', visible: true },
  { id: 'insights', visible: true },
  { id: 'category_chart', visible: true },
  { id: 'evolution_chart', visible: true },
];

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  bills: true,
  invoices: true,
  installments: true,
  debts: true,
  incomes: true,
  goals: true,
  budgets: true,
  backups: true,
  monthlyClosing: true,
  localAndroidEnabled: false,
};

// Catálogo inicial sugerido de 16 instituições brasileiras (não cria contas automaticamente!)
export const DEFAULT_INSTITUTIONS: Institution[] = [
  { id: 'inst-bb', name: 'Banco do Brasil', shortName: 'BB', color: '#F9D300', icon: 'Landmark', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'inst-bradesco', name: 'Bradesco', shortName: 'BRA', color: '#CC092F', icon: 'Landmark', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'inst-btg', name: 'BTG Pactual', shortName: 'BTG', color: '#0A1F44', icon: 'Landmark', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'inst-c6', name: 'C6 Bank', shortName: 'C6', color: '#242424', icon: 'CreditCard', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'inst-caixa', name: 'Caixa Econômica Federal', shortName: 'CEF', color: '#005CA9', icon: 'Landmark', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'inst-inter', name: 'Inter', shortName: 'INT', color: '#FF7A00', icon: 'Smartphone', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'inst-itau', name: 'Itaú', shortName: 'Itaú', color: '#EC7000', icon: 'Landmark', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'inst-mercadopago', name: 'Mercado Pago', shortName: 'MP', color: '#009EE3', icon: 'Wallet', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'inst-neon', name: 'Neon', shortName: 'NEO', color: '#00A5F0', icon: 'Smartphone', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'inst-nubank', name: 'Nubank', shortName: 'Nu', color: '#820AD1', icon: 'CreditCard', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'inst-pagbank', name: 'PagBank', shortName: 'PAG', color: '#00A868', icon: 'Wallet', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'inst-picpay', name: 'PicPay', shortName: 'PIC', color: '#11C76F', icon: 'Wallet', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'inst-santander', name: 'Santander', shortName: 'SAN', color: '#EC0000', icon: 'Landmark', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'inst-sicredi', name: 'Sicredi', shortName: 'SIC', color: '#3FA110', icon: 'Landmark', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'inst-sicoob', name: 'Sicoob', shortName: 'SCB', color: '#003641', icon: 'Landmark', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
  { id: 'inst-outros', name: 'Outras instituições', shortName: 'OUT', color: '#426B89', icon: 'Building2', supportsAccount: true, supportsCard: true, isDefault: true, createdAt: '2026-01-01T00:00:00.000Z' },
];

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-alimentacao', name: 'Alimentação', kind: 'expense', icon: 'Utensils', color: '#426B89', isEssential: true, isFixed: false, sortOrder: 1, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['Restaurantes', 'Lanches'] },
  { id: 'cat-assinaturas', name: 'Assinaturas', kind: 'expense', icon: 'Repeat', color: '#426B89', isEssential: false, isFixed: true, isRecurringDefault: true, sortOrder: 2, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['Streaming', 'Apps'] },
  { id: 'cat-beleza', name: 'Beleza e autocuidado', kind: 'expense', icon: 'Sparkles', color: '#91BBD4', isEssential: false, isFixed: false, sortOrder: 3, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['Cosméticos', 'Salão'] },
  { id: 'cat-compras-online', name: 'Compras', kind: 'expense', icon: 'Package', color: '#426B89', isEssential: false, isFixed: false, sortOrder: 4, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['Compras online', 'Casa'] },
  { id: 'cat-contas', name: 'Contas domésticas', kind: 'expense', icon: 'Zap', color: '#9C8877', isEssential: true, isFixed: true, isRecurringDefault: true, sortOrder: 5, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Energia', 'Água', 'Internet'] },
  { id: 'cat-delivery', name: 'Delivery', kind: 'expense', icon: 'Bike', color: '#C28228', isEssential: false, isFixed: false, sortOrder: 6, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['iFood', 'Rappi'] },
  { id: 'cat-dividas', name: 'Dívidas', kind: 'expense', icon: 'FileText', color: '#B84A4A', isEssential: true, isFixed: true, sortOrder: 7, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Parcela', 'Acordo'] },
  { id: 'cat-educacao', name: 'Educação', kind: 'expense', icon: 'GraduationCap', color: '#426B89', isEssential: true, isFixed: true, sortOrder: 8, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Mensalidade', 'Livros', 'Cursos'] },
  { id: 'cat-farmacia', name: 'Farmácia', kind: 'expense', icon: 'Pill', color: '#4B8B72', isEssential: true, isFixed: false, sortOrder: 9, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Medicamentos'] },
  { id: 'cat-impostos', name: 'Impostos e tarifas', kind: 'expense', icon: 'Landmark', color: '#7A6B5D', isEssential: true, isFixed: false, sortOrder: 10, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['Tarifa bancária', 'IOF'] },
  { id: 'cat-lazer', name: 'Lazer', kind: 'expense', icon: 'Film', color: '#5889A8', isEssential: false, isFixed: false, sortOrder: 11, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['Cinema', 'Passeios'] },
  { id: 'cat-moradia', name: 'Moradia', kind: 'expense', icon: 'Home', color: '#6E5A4F', isEssential: true, isFixed: true, isRecurringDefault: true, sortOrder: 12, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Aluguel', 'Condomínio'] },
  { id: 'cat-pets', name: 'Pets', kind: 'expense', icon: 'PawPrint', color: '#9C8877', isEssential: true, isFixed: false, sortOrder: 13, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Ração', 'Veterinário'] },
  { id: 'cat-presentes', name: 'Presentes', kind: 'expense', icon: 'Gift', color: '#7D9EB5', isEssential: false, isFixed: false, sortOrder: 14, isArchived: false, excludeFromCutSuggestions: false, subcategories: [] },
  { id: 'cat-saude', name: 'Saúde', kind: 'expense', icon: 'HeartPulse', color: '#2E7D5B', isEssential: true, isFixed: false, sortOrder: 15, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Consultas', 'Exames'] },
  { id: 'cat-supermercado', name: 'Supermercado', kind: 'expense', icon: 'ShoppingCart', color: '#2E7D5B', isEssential: true, isFixed: false, sortOrder: 16, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Feira', 'Mercado'] },
  { id: 'cat-tecnologia', name: 'Tecnologia', kind: 'expense', icon: 'Laptop', color: '#4E6B80', isEssential: false, isFixed: false, sortOrder: 17, isArchived: false, excludeFromCutSuggestions: false, subcategories: [] },
  { id: 'cat-transporte', name: 'Transporte', kind: 'expense', icon: 'Car', color: '#5E7C94', isEssential: true, isFixed: false, sortOrder: 18, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['Aplicativo', 'Combustível', 'Transporte público'] },
  { id: 'cat-vestuario', name: 'Vestuário', kind: 'expense', icon: 'Shirt', color: '#8A7665', isEssential: false, isFixed: false, sortOrder: 19, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['Roupas', 'Calçados'] },
  { id: 'cat-viagens', name: 'Viagens', kind: 'expense', icon: 'Plane', color: '#426B89', isEssential: false, isFixed: false, sortOrder: 20, isArchived: false, excludeFromCutSuggestions: false, subcategories: [] },
  { id: 'cat-outros', name: 'Outros', kind: 'expense', icon: 'CircleDot', color: '#9C8877', isEssential: false, isFixed: false, sortOrder: 21, isArchived: false, excludeFromCutSuggestions: false, subcategories: [] },
  // Receitas
  { id: 'cat-salario', name: 'Salário', kind: 'income', icon: 'Wallet', color: '#2E7D5B', isEssential: true, isFixed: true, isRecurringDefault: true, sortOrder: 101, isArchived: false, excludeFromCutSuggestions: true, subcategories: [] },
  { id: 'cat-beneficios', name: 'Benefícios', kind: 'income', icon: 'CreditCard', color: '#426B89', isEssential: true, isFixed: true, isRecurringDefault: true, sortOrder: 102, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Vale Alimentação', 'Vale Refeição'] },
  { id: 'cat-rendimentos', name: 'Rendimentos', kind: 'income', icon: 'TrendingUp', color: '#2E7D5B', isEssential: false, isFixed: false, sortOrder: 103, isArchived: false, excludeFromCutSuggestions: true, subcategories: [] },
  { id: 'cat-reembolsos', name: 'Reembolsos', kind: 'income', icon: 'RotateCcw', color: '#426B89', isEssential: false, isFixed: false, sortOrder: 104, isArchived: false, excludeFromCutSuggestions: true, subcategories: [] },
  { id: 'cat-outras-receitas', name: 'Outras receitas', kind: 'income', icon: 'PlusCircle', color: '#426B89', isEssential: false, isFixed: false, sortOrder: 105, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['13º salário', 'Férias', 'Bonificações', 'Freelance'] },
];

export async function ensureDatabaseSeeded(database: FalineDatabase): Promise<void> {
  const now = new Date().toISOString();

  const existingProfile = await database.profile.get('default');
  if (!existingProfile) {
    const profile: UserProfile = {
      id: 'default',
      name: '',
      monthlyNetIncomeCents: 0,
      salaryDay: 5,
      monthlySavingsGoalCents: 0,
      onboardingCompleted: false,
      createdAt: now,
      updatedAt: now,
    };
    await database.profile.put(profile);
  }

  const existingSettings = await database.settings.get('default');
  if (!existingSettings) {
    const settings: AppSettings = {
      id: 'default',
      theme: 'light',
      hideValues: false,
      budgetAlertThresholds: [50, 75, 90, 100],
      inactivityLockMinutes: 5,
      backupReminderDays: 14,
      encryptionEnabled: false,
      dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
      notificationPrefs: DEFAULT_NOTIFICATION_PREFS,
      updatedAt: now,
    };
    await database.settings.put(settings);
  } else if (!existingSettings.dashboardWidgets || !existingSettings.notificationPrefs) {
    await database.settings.update('default', {
      dashboardWidgets: existingSettings.dashboardWidgets ?? DEFAULT_DASHBOARD_WIDGETS,
      notificationPrefs: existingSettings.notificationPrefs ?? DEFAULT_NOTIFICATION_PREFS,
    });
  }

  // Garante o catálogo de instituições sugeridas sem sobrescrever edições existentes
  const existingInstIds = new Set((await database.institutions.toArray()).map((i) => i.id));
  const missingInsts = DEFAULT_INSTITUTIONS.filter((i) => !existingInstIds.has(i.id));
  if (missingInsts.length > 0) {
    await database.institutions.bulkPut(missingInsts);
  }

  // Categorias iniciais apenas como sugestão quando o banco estiver sem categorias
  const catCount = await database.categories.count();
  if (catCount === 0) {
    await database.categories.bulkPut(DEFAULT_CATEGORIES);
  }

  // Novas instalações iniciam SEM contas ou cartões pré-criados (Seções 6 e 7).
  // Instalações existentes mantêm integralmente todas as suas contas e cartões já gravados.
}
