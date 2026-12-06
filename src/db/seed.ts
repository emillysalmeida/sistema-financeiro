import type { FalineDatabase } from './database';
import type {
  AppSettings,
  BankAccount,
  Category,
  CreditCard,
  Institution,
  UserProfile,
} from '../types/finance';

export const DEFAULT_INSTITUTIONS: Institution[] = [
  {
    id: 'inst-itau',
    name: 'Itaú',
    shortName: 'Itaú',
    color: '#EC7000',
    supportsAccount: true,
    supportsCard: false,
    isDefault: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'inst-nubank',
    name: 'Nubank',
    shortName: 'Nu',
    color: '#820AD1',
    supportsAccount: true,
    supportsCard: true,
    isDefault: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'inst-mercadopago',
    name: 'Mercado Pago',
    shortName: 'MP',
    color: '#009EE3',
    supportsAccount: true,
    supportsCard: true,
    isDefault: true,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'cat-alimentacao', name: 'Alimentação', kind: 'expense', icon: 'Utensils', color: '#426B89', isEssential: true, isFixed: false, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['Restaurantes', 'Lanches'] },
  { id: 'cat-supermercado', name: 'Supermercado', kind: 'expense', icon: 'ShoppingCart', color: '#2E7D5B', isEssential: true, isFixed: false, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Feira', 'Mercado'] },
  { id: 'cat-delivery', name: 'Delivery', kind: 'expense', icon: 'Bike', color: '#C28228', isEssential: false, isFixed: false, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['iFood', 'Rappi'] },
  { id: 'cat-transporte', name: 'Transporte', kind: 'expense', icon: 'Car', color: '#5E7C94', isEssential: true, isFixed: false, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['Aplicativo', 'Combustível', 'Transporte público'] },
  { id: 'cat-moradia', name: 'Moradia', kind: 'expense', icon: 'Home', color: '#6E5A4F', isEssential: true, isFixed: true, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Aluguel', 'Condomínio'] },
  { id: 'cat-contas', name: 'Contas domésticas', kind: 'expense', icon: 'Zap', color: '#9C8877', isEssential: true, isFixed: true, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Energia', 'Água', 'Internet'] },
  { id: 'cat-educacao', name: 'Educação e faculdade', kind: 'expense', icon: 'GraduationCap', color: '#426B89', isEssential: true, isFixed: true, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Mensalidade', 'Livros', 'Cursos'] },
  { id: 'cat-saude', name: 'Saúde', kind: 'expense', icon: 'HeartPulse', color: '#2E7D5B', isEssential: true, isFixed: false, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Consultas', 'Exames'] },
  { id: 'cat-farmacia', name: 'Farmácia', kind: 'expense', icon: 'Pill', color: '#4B8B72', isEssential: true, isFixed: false, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Medicamentos'] },
  { id: 'cat-beleza', name: 'Beleza e autocuidado', kind: 'expense', icon: 'Sparkles', color: '#91BBD4', isEssential: false, isFixed: false, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['Cosméticos', 'Salão'] },
  { id: 'cat-vestuario', name: 'Vestuário', kind: 'expense', icon: 'Shirt', color: '#8A7665', isEssential: false, isFixed: false, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['Roupas', 'Calçados'] },
  { id: 'cat-compras-online', name: 'Compras online', kind: 'expense', icon: 'Package', color: '#426B89', isEssential: false, isFixed: false, isArchived: false, excludeFromCutSuggestions: false, subcategories: [] },
  { id: 'cat-lazer', name: 'Lazer', kind: 'expense', icon: 'Film', color: '#5889A8', isEssential: false, isFixed: false, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['Cinema', 'Passeios'] },
  { id: 'cat-assinaturas', name: 'Assinaturas', kind: 'expense', icon: 'Repeat', color: '#426B89', isEssential: false, isFixed: true, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['Streaming', 'Apps'] },
  { id: 'cat-tecnologia', name: 'Tecnologia', kind: 'expense', icon: 'Laptop', color: '#4E6B80', isEssential: false, isFixed: false, isArchived: false, excludeFromCutSuggestions: false, subcategories: [] },
  { id: 'cat-pets', name: 'Pets', kind: 'expense', icon: 'PawPrint', color: '#9C8877', isEssential: true, isFixed: false, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Ração', 'Veterinário'] },
  { id: 'cat-presentes', name: 'Presentes', kind: 'expense', icon: 'Gift', color: '#7D9EB5', isEssential: false, isFixed: false, isArchived: false, excludeFromCutSuggestions: false, subcategories: [] },
  { id: 'cat-viagens', name: 'Viagens', kind: 'expense', icon: 'Plane', color: '#426B89', isEssential: false, isFixed: false, isArchived: false, excludeFromCutSuggestions: false, subcategories: [] },
  { id: 'cat-dividas', name: 'Dívidas', kind: 'expense', icon: 'FileText', color: '#B84A4A', isEssential: true, isFixed: true, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['Parcela', 'Acordo'] },
  { id: 'cat-impostos', name: 'Impostos e tarifas', kind: 'expense', icon: 'Landmark', color: '#7A6B5D', isEssential: true, isFixed: false, isArchived: false, excludeFromCutSuggestions: false, subcategories: ['Tarifa bancária', 'IOF'] },
  { id: 'cat-outros', name: 'Outros', kind: 'expense', icon: 'CircleDot', color: '#9C8877', isEssential: false, isFixed: false, isArchived: false, excludeFromCutSuggestions: false, subcategories: [] },
  // Receitas
  { id: 'cat-salario', name: 'Salário', kind: 'income', icon: 'Wallet', color: '#2E7D5B', isEssential: true, isFixed: true, isArchived: false, excludeFromCutSuggestions: true, subcategories: [] },
  { id: 'cat-beneficios', name: 'Benefícios', kind: 'income', icon: 'CreditCard', color: '#426B89', isEssential: true, isFixed: true, isArchived: false, excludeFromCutSuggestions: true, subcategories: [] },
  { id: 'cat-rendimentos', name: 'Rendimentos', kind: 'income', icon: 'TrendingUp', color: '#2E7D5B', isEssential: false, isFixed: false, isArchived: false, excludeFromCutSuggestions: true, subcategories: [] },
  { id: 'cat-reembolsos', name: 'Reembolsos', kind: 'income', icon: 'RotateCcw', color: '#426B89', isEssential: false, isFixed: false, isArchived: false, excludeFromCutSuggestions: true, subcategories: [] },
  { id: 'cat-outras-receitas', name: 'Outras receitas', kind: 'income', icon: 'PlusCircle', color: '#426B89', isEssential: false, isFixed: false, isArchived: false, excludeFromCutSuggestions: true, subcategories: ['13º salário', 'Férias', 'Bonificações'] },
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
      updatedAt: now,
    };
    await database.settings.put(settings);
  }

  const instCount = await database.institutions.count();
  if (instCount === 0) {
    await database.institutions.bulkPut(DEFAULT_INSTITUTIONS);
  }

  const catCount = await database.categories.count();
  if (catCount === 0) {
    await database.categories.bulkPut(DEFAULT_CATEGORIES);
  }

  // Contas iniciais zeradas conforme Seção 10 (sem saldos fictícios)
  const accCount = await database.accounts.count();
  if (accCount === 0) {
    const initialAccounts: BankAccount[] = [
      {
        id: 'acc-itau',
        institutionId: 'inst-itau',
        name: 'Conta Itaú',
        type: 'checking',
        initialBalanceCents: 0,
        lastUpdatedAt: now,
        isRestrictedBenefit: false,
        isArchived: false,
        createdAt: now,
      },
      {
        id: 'acc-nubank',
        institutionId: 'inst-nubank',
        name: 'Conta Nubank',
        type: 'checking',
        initialBalanceCents: 0,
        lastUpdatedAt: now,
        isRestrictedBenefit: false,
        isArchived: false,
        createdAt: now,
      },
      {
        id: 'acc-mercadopago',
        institutionId: 'inst-mercadopago',
        name: 'Conta Mercado Pago',
        type: 'checking',
        initialBalanceCents: 0,
        lastUpdatedAt: now,
        isRestrictedBenefit: false,
        isArchived: false,
        createdAt: now,
      },
    ];
    await database.accounts.bulkPut(initialAccounts);
  }

  // Cartões iniciais zerados conforme Seção 16
  const cardCount = await database.creditCards.count();
  if (cardCount === 0) {
    const initialCards: CreditCard[] = [
      {
        id: 'card-nubank',
        institutionId: 'inst-nubank',
        name: 'Cartão Nubank',
        limitCents: 0,
        closingDay: 1,
        dueDay: 8,
        color: '#820AD1',
        isArchived: false,
        createdAt: now,
      },
      {
        id: 'card-mercadopago',
        institutionId: 'inst-mercadopago',
        name: 'Cartão Mercado Pago',
        limitCents: 0,
        closingDay: 5,
        dueDay: 12,
        color: '#009EE3',
        isArchived: false,
        createdAt: now,
      },
    ];
    await database.creditCards.bulkPut(initialCards);
  }
}
