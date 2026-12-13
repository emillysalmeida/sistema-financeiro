import type { FalineDatabase } from '../db/database';
import type { CategorizationRule, Category, Transaction } from '../types/finance';

const KEYWORD_DEFAULTS: Array<{ keywords: string[]; categoryId: string }> = [
  { keywords: ['ifood', 'rappi', 'uber eats', 'delivery', 'aiqfome', 'ze delivery'], categoryId: 'cat-delivery' },
  { keywords: ['supermercado', 'mercado', 'carrefour', 'assai', 'atacadao', 'pao de acucar', 'hortifruti', 'extra', 'guanabara', 'mundial'], categoryId: 'cat-supermercado' },
  { keywords: ['restaurante', 'padaria', 'lanchonete', 'cafe', 'starbucks', 'burger', 'pizza', 'churrascaria'], categoryId: 'cat-alimentacao' },
  { keywords: ['uber', '99app', '99pop', 'posto', 'shell', 'ipiranga', 'estacionamento', 'metro', 'bilhete unico', 'sem parar', 'veloe'], categoryId: 'cat-transporte' },
  { keywords: ['aluguel', 'condominio', 'quintoandar', 'imobiliaria'], categoryId: 'cat-moradia' },
  { keywords: ['enel', 'light', 'sabesp', 'copasa', 'cemig', 'sanepar', 'vivo', 'claro', 'tim', 'internet', 'energia', 'agua', 'gas'], categoryId: 'cat-contas' },
  { keywords: ['faculdade', 'universidade', 'curso', 'udemy', 'alura', 'livraria', 'escola', 'mensalidade escolar'], categoryId: 'cat-educacao' },
  { keywords: ['drogasil', 'raia', 'pague menos', 'panvel', 'farmacia', 'drogaria', 'ultrafarma'], categoryId: 'cat-farmacia' },
  { keywords: ['hospital', 'clinica', 'laboratorio', 'consulta', 'dentista', 'psicologo', 'unimed', 'amil', 'sulamerica'], categoryId: 'cat-saude' },
  { keywords: ['sephora', 'boticario', 'natura', 'salao', 'manicure', 'beleza', 'barbearia'], categoryId: 'cat-beleza' },
  { keywords: ['renner', 'cea', 'riachuelo', 'zara', 'shein', 'calcados', 'roupa', 'centauro'], categoryId: 'cat-vestuario' },
  { keywords: ['amazon', 'mercadolivre', 'mercado livre', 'shopee', 'magalu', 'magazine luiza', 'aliexpress'], categoryId: 'cat-compras-online' },
  { keywords: ['netflix', 'spotify', 'disney', 'hbo', 'max', 'prime video', 'apple.com/bill', 'icloud', 'youtube', 'chatgpt', 'canva'], categoryId: 'cat-assinaturas' },
  { keywords: ['cinema', 'ingresso', 'teatro', 'show', 'bar', 'lazer', 'parque'], categoryId: 'cat-lazer' },
  { keywords: ['petz', 'cobasi', 'petlove', 'veterinario', 'racao', 'pet'], categoryId: 'cat-pets' },
  { keywords: ['iof', 'tarifa', 'anuidade', 'imposto', 'darf', 'ipva', 'iptu'], categoryId: 'cat-impostos' },
  { keywords: ['salario', 'folha', 'pagamento salario', 'proventos', 'remuneracao'], categoryId: 'cat-salario' },
  { keywords: ['rendimento', 'juros sobre capital', 'dividendo', 'cdb', 'tesouro'], categoryId: 'cat-rendimentos' },
];

const AMBIGUOUS_TERMS = new Set([
  'pix',
  'pix enviado',
  'pix recebido',
  'compra',
  'compra cartao',
  'pagamento',
  'debito',
  'credito',
  'transferencia',
  'ted',
  'doc',
  'boleto',
  'saque',
]);

export function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isAmbiguousPattern(rawPattern: string): boolean {
  const norm = normalizeForMatch(rawPattern);
  if (norm.length < 3) return true;
  if (AMBIGUOUS_TERMS.has(norm)) return true;
  // Apenas números ou datas
  if (/^\d+$/.test(norm.replace(/\s/g, ''))) return true;
  return false;
}

export interface CategorizationResult {
  categoryId: string;
  subcategory?: string;
  confidence: 'learned' | 'custom_category' | 'keyword' | 'fallback';
  needsReview: boolean;
}

export function suggestCategory(
  description: string,
  merchant: string | undefined,
  rules: CategorizationRule[],
  categories: Category[],
  kind: 'expense' | 'income' = 'expense',
): CategorizationResult {
  const target = normalizeForMatch(`${merchant ?? ''} ${description}`);
  const activeCategories = categories.filter((c) => !c.isArchived);
  const activeCatIds = new Set(activeCategories.map((c) => c.id));

  const fallbackExpense =
    activeCategories.find((c) => c.id === 'cat-outros' && c.kind === 'expense')?.id ??
    activeCategories.find((c) => c.kind === 'expense')?.id ??
    'cat-outros';
  const fallbackIncome =
    activeCategories.find((c) => c.id === 'cat-outras-receitas' && c.kind === 'income')?.id ??
    activeCategories.find((c) => c.kind === 'income')?.id ??
    'cat-outras-receitas';

  // Se a descrição inteira for ambígua (ex: "PIX ENVIADO"), força revisão manual
  if (!target || AMBIGUOUS_TERMS.has(target)) {
    return {
      categoryId: kind === 'income' ? fallbackIncome : fallbackExpense,
      confidence: 'fallback',
      needsReview: true,
    };
  }

  // 1. Regras aprendidas e personalizadas ativas (maior prioridade, ignorando padrões ambíguos em match parcial)
  const sortedRules = [...rules]
    .filter((r) => r.isActive !== false)
    .sort((a, b) => b.priority - a.priority || b.hits - a.hits);

  for (const rule of sortedRules) {
    if (!activeCatIds.has(rule.categoryId)) continue;
    const pattern = normalizeForMatch(rule.pattern);
    if (!pattern) continue;
    if (rule.matchType === 'contains' && isAmbiguousPattern(pattern)) continue;

    const matched = rule.matchType === 'exact' ? target === pattern : target.includes(pattern);
    if (matched) {
      return {
        categoryId: rule.categoryId,
        subcategory: rule.subcategory,
        confidence: 'learned',
        needsReview: false,
      };
    }
  }

  // 2. Correspondência direta com nomes de categorias ou subcategorias personalizadas da instalação
  const kindCategories = activeCategories.filter((c) => c.kind === kind);
  for (const cat of kindCategories) {
    for (const sub of cat.subcategories) {
      const normSub = normalizeForMatch(sub);
      if (normSub.length >= 4 && target.includes(normSub)) {
        return {
          categoryId: cat.id,
          subcategory: sub,
          confidence: 'custom_category',
          needsReview: false,
        };
      }
    }
    const normCat = normalizeForMatch(cat.name);
    if (normCat.length >= 4 && normCat !== 'outros' && normCat !== 'compras' && target.includes(normCat)) {
      return {
        categoryId: cat.id,
        confidence: 'custom_category',
        needsReview: false,
      };
    }
  }

  // 3. Regras locais por palavras-chave brasileiras
  for (const entry of KEYWORD_DEFAULTS) {
    if (!activeCatIds.has(entry.categoryId)) continue;
    if (entry.keywords.some((kw) => target.includes(kw))) {
      return {
        categoryId: entry.categoryId,
        confidence: 'keyword',
        needsReview: false,
      };
    }
  }

  // 4. Fallback: permanece pendente de revisão se não houver classificação confiável
  return {
    categoryId: kind === 'income' ? fallbackIncome : fallbackExpense,
    confidence: 'fallback',
    needsReview: true,
  };
}

/**
 * Extrai um radical limpo para buscar movimentações semelhantes (remove números de parcelas e datas).
 */
export function extractSimilarityPattern(description: string, merchant?: string): string {
  const base = (merchant && merchant.trim()) || description;
  const withoutInstallments = base
    .replace(/(?:parcela\s*)?\d{1,2}\s*(?:\/|de)\s*\d{1,2}/gi, '')
    .replace(/\b\d{2}\/\d{2}(?:\/\d{2,4})?\b/g, '')
    .replace(/\d{4,}/g, '')
    .trim();
  return normalizeForMatch(withoutInstallments);
}

export function findSimilarTransactions(
  referenceDescription: string,
  referenceMerchant: string | undefined,
  allTransactions: Transaction[],
  excludeTxId?: string,
): Transaction[] {
  const pattern = extractSimilarityPattern(referenceDescription, referenceMerchant);
  if (!pattern || isAmbiguousPattern(pattern)) return [];

  return allTransactions.filter((tx) => {
    if (excludeTxId && tx.id === excludeTxId) return false;
    const candidate = extractSimilarityPattern(tx.description, tx.merchant);
    return candidate === pattern || (pattern.length >= 5 && candidate.includes(pattern));
  });
}

/**
 * Mescla ou arquiva uma categoria transferindo com segurança todas as referências históricas
 * para uma categoria substituta, sem excluir nenhuma movimentação.
 */
export async function replaceAndArchiveOrMergeCategory(params: {
  database: FalineDatabase;
  sourceCategoryId: string;
  replacementCategoryId: string;
  deleteSourceAfterMerge: boolean;
}): Promise<{ updatedTransactions: number }> {
  const { database, sourceCategoryId, replacementCategoryId, deleteSourceAfterMerge } = params;
  if (sourceCategoryId === replacementCategoryId) {
    throw new Error('Escolha uma categoria substituta diferente da original.');
  }

  let updatedTransactions = 0;
  const now = new Date().toISOString();

  await database.transaction(
    'rw',
    [
      database.categories,
      database.transactions,
      database.budgets,
      database.recurringExpenses,
      database.recurringIncomes,
      database.installmentPlans,
      database.categorizationRules,
    ],
    async () => {
      const sourceCat = await database.categories.get(sourceCategoryId);
      const targetCat = await database.categories.get(replacementCategoryId);
      if (!sourceCat || !targetCat) {
        throw new Error('Categoria não encontrada.');
      }

      // Mescla subcategorias sem duplicar
      const mergedSubs = Array.from(
        new Set([...targetCat.subcategories, ...sourceCat.subcategories]),
      );
      await database.categories.update(replacementCategoryId, {
        subcategories: mergedSubs,
      });

      updatedTransactions = await database.transactions
        .where('categoryId')
        .equals(sourceCategoryId)
        .modify({ categoryId: replacementCategoryId, updatedAt: now });

      await database.recurringExpenses
        .where('categoryId')
        .equals(sourceCategoryId)
        .modify({ categoryId: replacementCategoryId });

      await database.recurringIncomes
        .filter((r) => r.categoryId === sourceCategoryId)
        .modify({ categoryId: replacementCategoryId });

      await database.installmentPlans
        .filter((p) => p.categoryId === sourceCategoryId)
        .modify({ categoryId: replacementCategoryId });

      await database.categorizationRules
        .where('categoryId')
        .equals(sourceCategoryId)
        .modify({ categoryId: replacementCategoryId });

      // Transfere ou soma orçamentos do mesmo mês
      const sourceBudgets = await database.budgets
        .where('categoryId')
        .equals(sourceCategoryId)
        .toArray();
      for (const b of sourceBudgets) {
        const existingTargetBudget = await database.budgets
          .where('[month+categoryId]')
          .equals([b.month, replacementCategoryId])
          .first();
        if (existingTargetBudget) {
          await database.budgets.update(existingTargetBudget.id, {
            limitCents: existingTargetBudget.limitCents + b.limitCents,
            updatedAt: now,
          });
          await database.budgets.delete(b.id);
        } else {
          await database.budgets.update(b.id, {
            categoryId: replacementCategoryId,
            updatedAt: now,
          });
        }
      }

      if (deleteSourceAfterMerge) {
        await database.categories.delete(sourceCategoryId);
      } else {
        await database.categories.update(sourceCategoryId, { isArchived: true });
      }
    },
  );

  return { updatedTransactions };
}
