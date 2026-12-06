import type { CategorizationRule, Category } from '../types/finance';

const KEYWORD_DEFAULTS: Array<{ keywords: string[]; categoryId: string }> = [
  { keywords: ['ifood', 'rappi', 'uber eats', 'delivery', 'aiqfome'], categoryId: 'cat-delivery' },
  { keywords: ['supermercado', 'mercado', 'carrefour', 'assai', 'atacadao', 'pao de acucar', 'hortifruti', 'extra'], categoryId: 'cat-supermercado' },
  { keywords: ['restaurante', 'padaria', 'lanchonete', 'cafe', 'starbucks', 'burger', 'pizza'], categoryId: 'cat-alimentacao' },
  { keywords: ['uber', '99app', '99pop', 'posto', 'shell', 'ipiranga', 'estacionamento', 'metro', 'bilhete unico', 'sem parar'], categoryId: 'cat-transporte' },
  { keywords: ['aluguel', 'condominio', 'quintoandar', 'imobiliaria'], categoryId: 'cat-moradia' },
  { keywords: ['enel', 'light', 'sabesp', 'copasa', 'vivo', 'claro', 'tim', 'internet', 'energia', 'agua', 'gas'], categoryId: 'cat-contas' },
  { keywords: ['faculdade', 'universidade', 'curso', 'udemy', 'alura', 'livraria', 'escola'], categoryId: 'cat-educacao' },
  { keywords: ['drogasil', 'raia', 'pague menos', 'panvel', 'farmacia', 'drogaria'], categoryId: 'cat-farmacia' },
  { keywords: ['hospital', 'clinica', 'laboratorio', 'consulta', 'dentista', 'psicologo', 'unimed'], categoryId: 'cat-saude' },
  { keywords: ['sephora', 'boticario', 'natura', 'salao', 'manicure', 'beleza'], categoryId: 'cat-beleza' },
  { keywords: ['renner', 'cea', 'riachuelo', 'zara', 'shein', 'calcados', 'roupa'], categoryId: 'cat-vestuario' },
  { keywords: ['amazon', 'mercadolivre', 'mercado livre', 'shopee', 'magalu', 'magazine luiza'], categoryId: 'cat-compras-online' },
  { keywords: ['netflix', 'spotify', 'disney', 'hbo', 'max', 'prime video', 'apple.com/bill', 'icloud', 'youtube'], categoryId: 'cat-assinaturas' },
  { keywords: ['cinema', 'ingresso', 'teatro', 'show', 'bar', 'lazer'], categoryId: 'cat-lazer' },
  { keywords: ['petz', 'cobasi', 'petlove', 'veterinario', 'racao', 'pet'], categoryId: 'cat-pets' },
  { keywords: ['iof', 'tarifa', 'anuidade', 'imposto', 'darf', 'ipva', 'iptu'], categoryId: 'cat-impostos' },
  { keywords: ['salario', 'folha', 'pagamento salario', 'proventos'], categoryId: 'cat-salario' },
  { keywords: ['rendimento', 'juros sobre capital', 'dividendo', 'cdb'], categoryId: 'cat-rendimentos' },
];

export function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface CategorizationResult {
  categoryId: string;
  subcategory?: string;
  confidence: 'learned' | 'keyword' | 'fallback';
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
  const activeCatIds = new Set(categories.filter((c) => !c.isArchived).map((c) => c.id));

  // 1. Regras aprendidas e personalizadas pela usuária (maior prioridade)
  const sortedRules = [...rules].sort((a, b) => b.priority - a.priority || b.hits - a.hits);
  for (const rule of sortedRules) {
    if (!activeCatIds.has(rule.categoryId)) continue;
    const pattern = normalizeForMatch(rule.pattern);
    if (!pattern) continue;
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

  // 2. Regras locais por palavras-chave brasileiras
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

  // 3. Fallback: permanece pendente de revisão se não houver confiança
  return {
    categoryId: kind === 'income' ? 'cat-outras-receitas' : 'cat-outros',
    confidence: 'fallback',
    needsReview: true,
  };
}
