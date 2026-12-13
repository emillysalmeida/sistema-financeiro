import { describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { FalineDatabase } from '../db/database';
import { DEFAULT_CATEGORIES, ensureDatabaseSeeded } from '../db/seed';
import {
  findSimilarTransactions,
  isAmbiguousPattern,
  replaceAndArchiveOrMergeCategory,
  suggestCategory,
} from '../services/categorizationService';
import {
  calculateAccountSummary,
  calculateConsolidatedBalance,
  calculateSafeToSpend,
} from '../services/financeEngine';
import { parseStatementFile } from '../services/importService';
import { answerFalineQuestion, generateInsightsAndAlerts } from '../services/insightsService';
import {
  decryptBackupWithPassword,
  encryptBackupWithPassword,
} from '../services/cryptoService';
import { validateBackupSnapshot } from '../services/backupService';
import type {
  BankAccount,
  CategorizationRule,
  Institution,
  RecurringExpense,
  RecurringIncome,
  Transaction,
} from '../types/finance';
import { toMonthKey } from '../utils/formatters';

function makeCsvFile(name: string, content: string): File {
  const file = new File([content], name, { type: 'text/csv' });
  Object.defineProperty(file, 'text', {
    value: async () => content,
  });
  return file;
}

describe('Evolução Faline v2: Personalização, Migração e Novas Regras', () => {
  it('inicia nova instalação vazia (sem contas impostas) e com catálogo de 16 instituições sugeridas', async () => {
    const freshDb = new FalineDatabase('faline_v2_fresh_install_test');
    await ensureDatabaseSeeded(freshDb);

    const institutions = await freshDb.institutions.toArray();
    const accounts = await freshDb.accounts.toArray();
    const cards = await freshDb.creditCards.toArray();
    const profile = await freshDb.profile.get('default');

    expect(institutions.length).toBeGreaterThanOrEqual(16);
    expect(accounts).toHaveLength(0);
    expect(cards).toHaveLength(0);
    expect(profile?.onboardingCompleted).toBe(false);

    await freshDb.delete();
  });

  it('migra instalação existente da v1 para a v2 preservando contas, movimentações e onboarding concluído', async () => {
    const dbName = 'faline_v1_to_v2_migration_test';
    // Simula banco v1 existente
    const legacyDb = new Dexie(dbName);
    legacyDb.version(1).stores({
      profile: 'id',
      settings: 'id',
      institutions: 'id, name',
      accounts: 'id, institutionId, isArchived',
      creditCards: 'id, institutionId, isArchived',
      transactions: 'id, type, date, categoryId, accountId',
      categories: 'id, kind, name, isArchived',
      categorizationRules: 'id, categoryId, priority',
    });
    await legacyDb.open();
    await legacyDb.table('profile').put({
      id: 'default',
      name: 'Usuária Existente',
      monthlyNetIncomeCents: 450_000,
      salaryDay: 5,
      monthlySavingsGoalCents: 50_000,
      onboardingCompleted: true,
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    });
    await legacyDb.table('accounts').put({
      id: 'acc-itau',
      institutionId: 'inst-itau',
      name: 'Conta Itaú',
      type: 'checking',
      initialBalanceCents: 125_000,
      lastUpdatedAt: '2026-01-01T00:00:00Z',
      isRestrictedBenefit: false,
      isArchived: false,
      createdAt: '2026-01-01T00:00:00Z',
    });
    await legacyDb.table('categorizationRules').put({
      id: 'r-legacy',
      pattern: 'petshop',
      matchType: 'contains',
      categoryId: 'cat-pets',
      priority: 10,
      learnedFromCorrection: true,
      hits: 2,
      createdAt: '2026-01-01',
    });
    legacyDb.close();

    // Abre com FalineDatabase v2
    const upgradedDb = new FalineDatabase(dbName);
    await upgradedDb.open();
    await ensureDatabaseSeeded(upgradedDb);

    const profile = await upgradedDb.profile.get('default');
    const acc = await upgradedDb.accounts.get('acc-itau');
    const rule = await upgradedDb.categorizationRules.get('r-legacy');
    const instCount = await upgradedDb.institutions.count();

    expect(profile?.onboardingCompleted).toBe(true);
    expect(profile?.name).toBe('Usuária Existente');
    expect(acc?.initialBalanceCents).toBe(125_000);
    expect(acc?.includeInConsolidatedBalance).toBe(true);
    expect(rule?.isActive).toBe(true);
    expect(instCount).toBeGreaterThanOrEqual(16);

    await upgradedDb.delete();
  });

  it('permite múltiplas contas da mesma instituição, controle de inclusão no saldo consolidado e divergência', () => {
    const itauMain: BankAccount = {
      id: 'acc-itau-1',
      institutionId: 'inst-itau',
      name: 'Itaú Corrente',
      type: 'checking',
      initialBalanceCents: 200_000,
      reportedBalanceCents: 195_000,
      includeInConsolidatedBalance: true,
      isRestrictedBenefit: false,
      isArchived: false,
      lastUpdatedAt: '2026-04-01',
      createdAt: '2026-04-01',
    };
    const itauReserve: BankAccount = {
      id: 'acc-itau-2',
      institutionId: 'inst-itau',
      name: 'Itaú Investimentos',
      type: 'investment',
      initialBalanceCents: 500_000,
      includeInConsolidatedBalance: false,
      isRestrictedBenefit: false,
      isArchived: false,
      lastUpdatedAt: '2026-04-01',
      createdAt: '2026-04-01',
    };

    const sum1 = calculateAccountSummary(itauMain, [], []);
    expect(sum1.divergenceCents).toBe(-5_000);

    const availableConsolidated = calculateConsolidatedBalance(
      [itauMain, itauReserve],
      [],
      [],
      false,
    );
    const totalWithExcluded = calculateConsolidatedBalance(
      [itauMain, itauReserve],
      [],
      [],
      true,
    );

    expect(availableConsolidated).toBe(200_000);
    expect(totalWithExcluded).toBe(700_000);
  });

  it('mescla categorias preservando 100% das movimentações históricas e somando orçamentos do mês', async () => {
    const testDb = new FalineDatabase('faline_merge_cat_test');
    await ensureDatabaseSeeded(testDb);

    await testDb.categories.put({
      id: 'cat-dup',
      name: 'Supermercados Bairro',
      kind: 'expense',
      icon: 'Tag',
      color: '#2E7D5B',
      isEssential: true,
      isFixed: false,
      isArchived: false,
      excludeFromCutSuggestions: true,
      subcategories: ['Quitanda'],
    });

    await testDb.transactions.add({
      id: 'tx-merge-1',
      type: 'expense',
      amountCents: 12_000,
      date: '2026-04-10',
      description: 'Quitanda da Esquina',
      categoryId: 'cat-dup',
      status: 'confirmed',
      recurrence: 'none',
      origin: 'manual',
      createdAt: '2026-04-10',
      updatedAt: '2026-04-10',
    });

    await testDb.budgets.bulkAdd([
      {
        id: 'b1',
        month: '2026-04',
        categoryId: 'cat-supermercado',
        limitCents: 80_000,
        alertAt50: true,
        alertAt75: true,
        alertAt90: true,
        alertAt100: true,
        updatedAt: '2026-04-01',
      },
      {
        id: 'b2',
        month: '2026-04',
        categoryId: 'cat-dup',
        limitCents: 20_000,
        alertAt50: true,
        alertAt75: true,
        alertAt90: true,
        alertAt100: true,
        updatedAt: '2026-04-01',
      },
    ]);

    const res = await replaceAndArchiveOrMergeCategory({
      database: testDb,
      sourceCategoryId: 'cat-dup',
      replacementCategoryId: 'cat-supermercado',
      deleteSourceAfterMerge: true,
    });

    expect(res.updatedTransactions).toBe(1);
    const updatedTx = await testDb.transactions.get('tx-merge-1');
    const targetCat = await testDb.categories.get('cat-supermercado');
    const deletedCat = await testDb.categories.get('cat-dup');
    const mergedBudget = await testDb.budgets
      .where('[month+categoryId]')
      .equals(['2026-04', 'cat-supermercado'])
      .first();

    expect(updatedTx?.categoryId).toBe('cat-supermercado');
    expect(targetCat?.subcategories).toContain('Quitanda');
    expect(deletedCat).toBeUndefined();
    expect(mergedBudget?.limitCents).toBe(100_000);

    await testDb.delete();
  });

  it('evita aplicar regras ambíguas automaticamente, respeita regras desativadas e encontra semelhantes', () => {
    expect(isAmbiguousPattern('PIX')).toBe(true);
    expect(isAmbiguousPattern('Clinica Vida')).toBe(false);

    const rules: CategorizationRule[] = [
      {
        id: 'r-amb',
        pattern: 'pix',
        matchType: 'contains',
        categoryId: 'cat-lazer',
        priority: 20,
        learnedFromCorrection: true,
        isActive: true,
        hits: 5,
        createdAt: '2026-04-01',
      },
      {
        id: 'r-disabled',
        pattern: 'academia smart',
        matchType: 'contains',
        categoryId: 'cat-saude',
        priority: 15,
        learnedFromCorrection: true,
        isActive: false,
        hits: 2,
        createdAt: '2026-04-01',
      },
    ];

    const ambRes = suggestCategory('PIX ENVIADO JOAO', undefined, rules, DEFAULT_CATEGORIES);
    expect(ambRes.needsReview).toBe(true);

    const disabledRes = suggestCategory('ACADEMIA SMART 01', undefined, rules, DEFAULT_CATEGORIES);
    expect(disabledRes.confidence).not.toBe('learned');

    const txs: Transaction[] = [
      {
        id: '1',
        type: 'card_purchase',
        amountCents: 5_000,
        date: '2026-03-10',
        description: 'PADARIA ESTRELA 1/2',
        categoryId: 'cat-outros',
        status: 'pending_review',
        recurrence: 'none',
        origin: 'imported',
        createdAt: '2026-03-10',
        updatedAt: '2026-03-10',
      },
      {
        id: '2',
        type: 'card_purchase',
        amountCents: 5_000,
        date: '2026-04-10',
        description: 'PADARIA ESTRELA 2/2',
        categoryId: 'cat-outros',
        status: 'pending_review',
        recurrence: 'none',
        origin: 'imported',
        createdAt: '2026-04-10',
        updatedAt: '2026-04-10',
      },
    ];
    const similar = findSimilarTransactions('PADARIA ESTRELA 1/2', undefined, txs, '1');
    expect(similar).toHaveLength(1);
    expect(similar[0].id).toBe('2');
  });

  it('importador genérico suporta colunas separadas de Crédito e Débito e concilia recorrências', async () => {
    const csv = [
      'Data Lançamento,Histórico,Crédito,Débito',
      '05/04/2026,Salário Empresa,4200.00,',
      '10/04/2026,Aluguel Apartamento,,1500.00',
    ].join('\n');

    const recIncomes: RecurringIncome[] = [
      {
        id: 'rec-inc-1',
        name: 'Salário Empresa',
        incomeType: 'salary',
        amountCents: 420_000,
        expectedDay: 5,
        isRestricted: false,
        isActive: true,
        createdAt: '2026-01-01',
      },
    ];
    const recExpenses: RecurringExpense[] = [
      {
        id: 'rec-exp-1',
        name: 'Aluguel Apartamento',
        amountCents: 150_000,
        dueDay: 10,
        categoryId: 'cat-moradia',
        isEssential: true,
        isActive: true,
        createdAt: '2026-01-01',
      },
    ];

    const file = makeCsvFile('extrato-banco-inter.csv', csv);
    const preview = await parseStatementFile({
      file,
      targetType: 'account',
      targetId: 'acc-inter',
      existingTransactions: [],
      rules: [],
      categories: DEFAULT_CATEGORIES,
      recurringIncomes: recIncomes,
      recurringExpenses: recExpenses,
    });

    expect(preview.detectedInstitutionId).toBe('inst-inter');
    expect(preview.rows).toHaveLength(2);
    expect(preview.rows[0].type).toBe('income');
    expect(preview.rows[0].amountCents).toBe(420_000);
    expect(preview.rows[1].type).toBe('expense');
    expect(preview.rows[1].amountCents).toBe(150_000);
    expect(preview.reconciledRecurringCount).toBe(2);
  });

  it('não desconta duas vezes compromisso recorrente já pago no cálculo de saldo livre', () => {
    const month = toMonthKey(new Date('2026-04-12T12:00:00'));
    const acc: BankAccount = {
      id: 'acc-1',
      institutionId: 'inst-c6',
      name: 'Conta C6',
      type: 'digital',
      initialBalanceCents: 300_000,
      includeInConsolidatedBalance: true,
      isRestrictedBenefit: false,
      isArchived: false,
      lastUpdatedAt: '2026-04-01',
      createdAt: '2026-04-01',
    };
    const recExp: RecurringExpense = {
      id: 'rec-net',
      name: 'Internet Fibra',
      amountCents: 12_000,
      dueDay: 10,
      categoryId: 'cat-contas',
      isEssential: true,
      isActive: true,
      createdAt: '2026-01-01',
    };
    const paidTx: Transaction = {
      id: 'tx-net',
      type: 'expense',
      amountCents: 12_000,
      date: `${month}-10`,
      description: 'Internet Fibra',
      categoryId: 'cat-contas',
      accountId: 'acc-1',
      recurringSourceId: 'rec-net',
      status: 'confirmed',
      recurrence: 'monthly',
      origin: 'manual',
      createdAt: `${month}-10`,
      updatedAt: `${month}-10`,
    };

    const safe = calculateSafeToSpend({
      accounts: [acc],
      transactions: [paidTx],
      transfers: [],
      cards: [],
      invoices: [],
      debts: [],
      goals: [],
      recurringIncomes: [],
      recurringExpenses: [recExp],
      referenceDate: new Date('2026-04-12T12:00:00'),
    });

    expect(safe.liquidBalanceCents).toBe(288_000); // 3000 - 120 já pago
    expect(safe.committedBillsCents).toBe(0); // Não desconta 120 novamente!
    expect(safe.estimatedFreeCents).toBe(288_000);
  });

  it('Faline Insights responde sobre instituições personalizadas e detecta cobranças duplicadas', () => {
    const currentMonth = toMonthKey(new Date());
    const date = `${currentMonth}-14`;
    const customInst: Institution = {
      id: 'inst-coop',
      name: 'Cooperativa Alfa',
      customName: 'Cooperativa Alfa',
      shortName: 'ALF',
      color: '#2E7D5B',
      supportsAccount: true,
      supportsCard: true,
      isDefault: false,
      isCustom: true,
      createdAt: date,
    };
    const acc: BankAccount = {
      id: 'acc-coop',
      institutionId: 'inst-coop',
      name: 'Conta Alfa',
      type: 'checking',
      initialBalanceCents: 175_000,
      includeInConsolidatedBalance: true,
      isRestrictedBenefit: false,
      isArchived: false,
      lastUpdatedAt: date,
      createdAt: date,
    };
    const dupTxs: Transaction[] = [
      {
        id: 'd1',
        type: 'card_purchase',
        amountCents: 3_990,
        date,
        description: 'STREAMING PLUS',
        categoryId: 'cat-assinaturas',
        status: 'confirmed',
        recurrence: 'none',
        origin: 'imported',
        createdAt: date,
        updatedAt: date,
      },
      {
        id: 'd2',
        type: 'card_purchase',
        amountCents: 3_990,
        date,
        description: 'STREAMING PLUS',
        categoryId: 'cat-assinaturas',
        status: 'confirmed',
        recurrence: 'none',
        origin: 'imported',
        createdAt: date,
        updatedAt: date,
      },
    ];

    const insights = generateInsightsAndAlerts({
      transactions: dupTxs,
      accounts: [acc],
      institutions: [customInst],
      transfers: [],
      cards: [],
      invoices: [],
      categories: DEFAULT_CATEGORIES,
      debts: [],
      budgets: [],
      feedbacks: [],
      currentMonth,
    });
    expect(insights.potentialDuplicateCharges).toHaveLength(1);

    const answer = answerFalineQuestion('Quanto tenho na Cooperativa Alfa?', {
      transactions: dupTxs,
      accounts: [acc],
      institutions: [customInst],
      transfers: [],
      cards: [],
      invoices: [],
      categories: DEFAULT_CATEGORIES,
      debts: [],
      safeToSpendCents: 175_000,
      recommendations: [],
      detectedSubscriptions: [],
    });
    expect(answer).toContain('1.750,00');
  });

  it('mantém compatibilidade de validação entre backups schemaVersion 1 (iPhone PWA) e schemaVersion 2 (Android/PWA)', async () => {
    const v1Payload = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-03-10T00:00:00Z',
      data: { accounts: [], transactions: [], categories: [] },
    });
    const v2Payload = JSON.stringify({
      schemaVersion: 2,
      exportedAt: '2026-04-10T00:00:00Z',
      data: { accounts: [], transactions: [], categories: [], importTemplates: [] },
    });

    const env1 = await encryptBackupWithPassword(v1Payload, 'Senha@123');
    const env2 = await encryptBackupWithPassword(v2Payload, 'Senha@123');

    const dec1 = validateBackupSnapshot(JSON.parse(await decryptBackupWithPassword(env1, 'Senha@123')));
    const dec2 = validateBackupSnapshot(JSON.parse(await decryptBackupWithPassword(env2, 'Senha@123')));

    expect(dec1.schemaVersion).toBe(1);
    expect(dec2.schemaVersion).toBe(2);
  });
});
