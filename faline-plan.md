# Projeto Faline — Plano Técnico, Arquitetura e Modelo de Dados

> **Slogan:** Faline — Sua vida financeira, no seu ritmo.

## 1. Objetivo e Premissas
Aplicativo PWA local-first de gestão financeira pessoal em Português do Brasil (`pt-BR`, `BRL` `R$ 1.234,56`, `DD/MM/AAAA`), mobile-first (prioridade iPhone/Safari + desktop responsivo), custo recorrente R$ 0,00, sem servidores ou APIs pagas, sem rastreadores/anúncios e com criptografia local via Web Crypto API.

## 2. Arquitetura Técnica

### 2.1 Stack Selecionada
- **UI & Framework:** React + TypeScript + Vite (compatível com hospedagem estática no GitHub Pages).
- **Estilização:** Tailwind CSS v4 (`@theme`, tokens semânticos, modo claro/escuro, `env(safe-area-inset-*)`).
- **Ícones & Gráficos:** `lucide-react` + `recharts` (carregamento sob demanda para manter bundle leve).
- **Armazenamento Local:** IndexedDB via `dexie` (schema versionado e migrações).
- **Criptografia:** Web Crypto API nativa (`PBKDF2` SHA-256 + `AES-GCM` 256-bit com salt e IV aleatórios).
- **Processamento de Arquivos (100% local):**
  - CSV: `papaparse`
  - XLS/XLSX: `xlsx` (SheetJS CE)
  - PDF com texto extraível: `pdfjs-dist`
  - OFX: parser local dedicado (SGML/XML)
- **PWA:** `vite-plugin-pwa` (Workbox `generateSW`, cache apenas de assets estáticos, nunca de dados financeiros descriptografados).
- **Testes:** `vitest` + `@testing-library/react` + `fake-indexeddb`.

### 2.2 Decisões Arquiteturais (ADRs Resumidos)
1. **Valores monetários em centavos inteiros (`number`):** Evita erros de ponto flutuante (`0.1 + 0.2 !== 0.3`). Toda formatação ocorre apenas na camada de apresentação (`formatCurrencyBRL`).
2. **Camada de Serviços Financeiros Centralizada (`src/services/`):** Cálculos de saldo, fluxo de caixa, consumo, "quanto realmente posso gastar", conciliação e Faline Insights ficam isolados de componentes React, garantindo consistência e testabilidade (TDD).
3. **Criptografia de Dados em Repouso:** Quando a usuária define uma senha, uma chave mestra é derivada via PBKDF2 (150.000 iterações) e usada para cifrar os registros sensíveis/backups com AES-GCM. A senha nunca é salva em texto puro; apenas um verificador criptográfico (`salt` + `hash`/token cifrado) é armazenado.
4. **Compatibilidade iOS/Safari & Android:** Uso de `viewport-fit=cover`, `16px` mínimo em inputs para evitar zoom automático no iOS, barra inferior fixa com `pb-[env(safe-area-inset-bottom)]` e arquitetura desacoplada de APIs de navegador para futuro empacotamento com Capacitor.

## 3. Modelo de Dados (Dexie / IndexedDB v1)
Entidades principais com `id` (UUID v4), `createdAt`, `updatedAt`:
1. `profile`: nome, renda mensal líquida (centavos), dia do salário, flag de onboarding concluído, meta de economia mensal.
2. `settings`: tema (`light` | `dark` | `system`), ocultar valores, alertas de orçamento, lembretes, hash/salt de bloqueio, timeout de inatividade.
3. `institutions`: Itaú, Nubank, Mercado Pago + personalizadas (cor, ícone, produtos).
4. `accounts`: instituição, nome, tipo (`checking` | `savings` | `wallet` | `benefit`), saldo inicial (centavos), saldo informado, data atualização, `isArchived`, `isRestrictedBenefit`.
5. `creditCards`: instituição, nome, limite total, dia fechamento, dia vencimento, cor, `isArchived`.
6. `cardInvoices`: `cardId`, mês referência (`YYYY-MM`), data fechamento, data vencimento, valor previsto, valor pago, status (`open` | `closed` | `paid` | `partial` | `overdue`).
7. `installmentPlans`: `cardId`, descrição, valor total, total parcelas, valor parcela, data compra, categoria, `accountId` opcional.
8. `transactions`: tipo (`income` | `expense` | `transfer` | `card_purchase` | `invoice_payment` | `refund` | `reimbursement` | `yield` | `fee` | `debt_payment` | `balance_adjustment`), valor (centavos, positivo; sinal lógico definido pelo tipo), data (`YYYY-MM-DD`), descrição, descrição original, estabelecimento, `categoryId`, `subcategory`, `accountId`, `cardId`, `invoiceId`, `transferGroupId`, `installmentPlanId`, `installmentNumber`, `debtId`, `goalId`, `status` (`confirmed` | `pending_review` | `scheduled`), `recurrence`, `classification` (`essential` | `non_essential`, `fixed` | `variable`), `origin` (`manual` | `imported`), `importBatchId`, `externalId`, `fingerprint`, `notes`.
9. `transfers`: `fromAccountId`, `toAccountId`, `amount`, `feeAmount`, `date`, `status` (`confirmed` | `pending`), `debitTxId`, `creditTxId`.
10. `recurringIncomes`: nome, tipo (`salary` | `benefit` | `thirteenth` | `vacation` | `bonus` | `yield` | `reimbursement` | `extra`), valor previsto, dia recebimento, `accountId`, `isRestricted`, `isActive`.
11. `recurringExpenses`: nome, valor, dia vencimento, `categoryId`, `accountId`, `cardId`, `isEssential`, `isActive`.
12. `categories`: nome, ícone, cor, `isEssential`, `isFixed`, `isArchived`, `subcategories[]`, `excludeFromCutSuggestions`.
13. `categorizationRules`: padrão (estabelecimento/texto), `matchType` (`contains` | `exact`), `categoryId`, `subcategory`, `priority`, `learnedFromCorrection`, `hits`.
14. `debts`: nome, credor, instituição, valor original, valor atualizado, valor pago, taxa juros mensal opcional, total parcelas, valor parcela, dia vencimento, data prevista quitação, prioridade, status (`pending` | `in_progress` | `negotiated` | `overdue` | `paid`), `isPreExistingPaid`, observações.
15. `debtPayments`: `debtId`, `amount`, `principalAmount`, `interestAmount`, `date`, `transactionId`, `notes`.
16. `goals`: nome, valor alvo, valor acumulado, data início, prazo, contribuição mensal, prioridade, observações, `isCompleted`.
17. `goalContributions`: `goalId`, `type` (`deposit` | `withdraw`), `amount`, `date`, `accountId`, `notes`.
18. `budgets`: `month` (`YYYY-MM`), `categoryId`, `limitAmount`, alertas (`50, 75, 90, 100`).
19. `importBatches`: nome arquivo, formato, instituição, `accountId`/`cardId`, data importação, período início/fim, total registros, status, erros, `transactionIds[]`.
20. `insightsFeedback`: `insightKey`, status (`active` | `ignored` | `adopted` | `not_applicable`), `customReductionPct`, `updatedAt`.
21. `notifications`: tipo, título, mensagem, data, lida, `actionRoute`, `dueDate`.
22. `backupLogs`: data, tamanho, status.

## 4. Regras de Negócio Financeiras Obrigatórias
- **Transferência entre contas próprias:** Debita origem, credita destino, saldo consolidado inalterado, **não** entra como receita nem despesa.
- **Compra no cartão + Pagamento de fatura:** Consumo é contabilizado na compra (`card_purchase`). `invoice_payment` reduz o saldo bancário (fluxo de caixa) e quita a fatura, mas **não** soma como novo consumo.
- **Estorno (`refund`):** Reduz o consumo líquido da categoria/fatura sem inflar receita.
- **Aporte em Meta (`goalContributions`):** Dinheiro reservado continua pertencendo à usuária; **não** gera despesa, apenas reduz o "disponível livre para gastar".
- **Benefícios restritos:** Contas marcadas como benefício restrito (ex: VA/VR) não entram no saldo livre geral para pagar faturas/dívidas genéricas.
- **Prevenção de duplicidade na importação:** Comparação por `externalId`, lote e `fingerprint` (instituição + conta + data + valor + descrição normalizada), permitindo duas compras legítimas idênticas quando distinto por índice de ocorrência no mesmo extrato ou confirmação manual.

## 5. Riscos Técnicos e Mitigações
- **Evicção de IndexedDB no Safari iOS:** Mitigado com lembretes periódicos de backup criptografado exportável para o app Arquivos e aviso transparente nas configurações.
- **Limitação de Push em segundo plano no iOS PWA:** Mitigado com central interna de notificações + exportação de vencimentos para o Calendário via arquivo `.ics`.
- **PDFs digitalizados (imagem):** PDF.js extrai texto nativo; para PDFs sem camada de texto, exibir mensagem clara orientando CSV/OFX/XLSX sem inventar dados.
- **Performance em listas grandes e importação:** Paginação/filtragem eficiente e processamento assíncrono em chunks para não travar a UI.

## 6. Critérios de Aceitação e Plano de Testes
Todos os 18 cenários obrigatórios (Seção 32.1) e testes complementares (parsers CSV/OFX/XLSX/PDF, criptografia AES-GCM, backup/restauração, regras de categorização, insights, simuladores, responsividade) serão cobertos por suíte automatizada Vitest + verificação em build de produção.
