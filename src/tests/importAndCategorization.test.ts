import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '../db/seed';
import { suggestCategory } from '../services/categorizationService';
import {
  buildTransactionsFromPreview,
  parseOFXContent,
  parseStatementFile,
} from '../services/importService';
import type { CategorizationRule } from '../types/finance';

function makeCsvFile(name: string, content: string): File {
  const file = new File([content], name, { type: 'text/csv' });
  Object.defineProperty(file, 'text', {
    value: async () => content,
  });
  return file;
}

describe('Importação de Extratos e Categorização Inteligente', () => {
  it('importa CSV e impede duplicidades na reimportação do mesmo arquivo', async () => {
    const csv = [
      'Data,Descrição,Valor',
      '10/03/2026,iFood Restaurante,-45.90',
      '11/03/2026,Salário Mensal,3500.00',
    ].join('\n');

    const file1 = makeCsvFile('extrato-nubank.csv', csv);
    const preview1 = await parseStatementFile({
      file: file1,
      targetType: 'account',
      targetId: 'acc-nubank',
      existingTransactions: [],
      rules: [],
      categories: DEFAULT_CATEGORIES,
    });

    expect(preview1.rows).toHaveLength(2);
    expect(preview1.detectedInstitutionId).toBe('inst-nubank');
    expect(preview1.rows[0].categoryId).toBe('cat-delivery');
    expect(preview1.rows[1].type).toBe('income');

    const savedTxs = buildTransactionsFromPreview({
      rows: preview1.rows,
      targetType: 'account',
      targetId: 'acc-nubank',
      batchId: 'batch-1',
    });

    // Reimportação do mesmo arquivo
    const file2 = makeCsvFile('extrato-nubank.csv', csv);
    const preview2 = await parseStatementFile({
      file: file2,
      targetType: 'account',
      targetId: 'acc-nubank',
      existingTransactions: savedTxs,
      rules: [],
      categories: DEFAULT_CATEGORIES,
    });

    expect(preview2.duplicateCount).toBe(2);
    expect(preview2.rows.every((r) => r.isDuplicate && !r.selected)).toBe(true);
  });

  it('NÃO elimina duas compras legítimas com mesma data e mesmo valor no mesmo extrato', async () => {
    const csv = [
      'Data,Descrição,Valor',
      '12/03/2026,Cafeteria Central,-18.00',
      '12/03/2026,Cafeteria Central,-18.00',
    ].join('\n');

    const file = makeCsvFile('extrato.csv', csv);
    const preview = await parseStatementFile({
      file,
      targetType: 'account',
      targetId: 'acc-itau',
      existingTransactions: [],
      rules: [],
      categories: DEFAULT_CATEGORIES,
    });

    expect(preview.rows).toHaveLength(2);
    expect(preview.duplicateCount).toBe(0);
    expect(preview.rows[0].fingerprint).not.toBe(preview.rows[1].fingerprint);
    expect(preview.rows.every((r) => r.selected)).toBe(true);
  });

  it('interpreta arquivo OFX localmente com FITID', () => {
    const ofx = `
      <OFX>
        <BANKTRANLIST>
          <STMTTRN>
            <TRNTYPE>DEBIT
            <DTPOSTED>20260315
            <TRNAMT>-89.50
            <FITID>20260315001
            <MEMO>DROGASIL 123
          </STMTTRN>
        </BANKTRANLIST>
      </OFX>
    `;
    const parsed = parseOFXContent(ofx);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].date).toBe('2026-03-15');
    expect(parsed[0].amountCents).toBe(8950);
    expect(parsed[0].externalId).toBe('20260315001');
  });

  it('rejeita formato de arquivo inválido sem registrar dados', async () => {
    const badFile = new File(['conteudo'], 'arquivo.txt', { type: 'text/plain' });
    await expect(
      parseStatementFile({
        file: badFile,
        targetType: 'account',
        targetId: 'acc-itau',
        existingTransactions: [],
        rules: [],
        categories: DEFAULT_CATEGORIES,
      }),
    ).rejects.toThrow();
  });

  it('aplica regra aprendida pela usuária com prioridade sobre padrão genérico', () => {
    const learnedRules: CategorizationRule[] = [
      {
        id: 'rule-1',
        pattern: 'bicho feliz',
        matchType: 'contains',
        categoryId: 'cat-pets',
        priority: 10,
        learnedFromCorrection: true,
        hits: 1,
        createdAt: '2026-03-01',
      },
    ];
    const res = suggestCategory('BICHO FELIZ LTDA', undefined, learnedRules, DEFAULT_CATEGORIES);
    expect(res.categoryId).toBe('cat-pets');
    expect(res.confidence).toBe('learned');
  });
});
