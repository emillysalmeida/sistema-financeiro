# Faline — Plano Técnico de Evolução e Versão Android

## 1. Visão Geral e Premissas Inegociáveis
- **Base única de código:** React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Dexie (IndexedDB) + Web Crypto API + Capacitor (Android).
- **Preservação da PWA iPhone:** Mesmo endereço GitHub Pages (`/sistema-financeiro/`), mesmo banco IndexedDB (`faline_finance_db`), mesma derivação `PBKDF2-SHA256` + `AES-GCM` 256-bit e compatibilidade total com arquivos `.faline-backup`.
- **Independência entre instalações:** Novas instalações (web, iPhone ou APK Android) iniciam completamente vazias, sem contas ou saldos pré-cadastrados da usuária original. Instalações existentes migram automaticamente da v1 para a v2 preservando 100% dos registros e sem repetir o onboarding.
- **Custo recorrente R$ 0,00:** Processamento 100% local e offline desde a primeira abertura.

## 2. Evolução do Modelo de Dados e Migração Segura (Dexie v1 → v2)
- **Versão 2 do `FalineDatabase` (`faline_finance_db`):**
  - Mantém todas as tabelas v1 intactas e adiciona `importTemplates` (`id, name, institutionId, docType`).
  - Novos campos opcionais retrocompatíveis:
    - `Institution`: `customName`, `icon`, `isCustom`.
    - `BankAccount`: `type` expandido (`checking`, `savings`, `digital`, `payment`, `wallet`, `cash`, `investment`, `benefit`, `other`), `balanceDate`, `includeInConsolidatedBalance`, `notes`.
    - `CreditCard`: `linkedAccountId`, `brand`, `notes`.
    - `Category`: `sortOrder`, `isRecurringDefault`.
    - `CategorizationRule`: `isActive`.
    - `Transaction`: `recurrenceClass` (`recurring` | `occasional`), `recurringSourceId`.
    - `RecurringIncome` / `RecurringExpense`: `frequency`, `startDate`, `endDate`, `adjustmentNotes`, `skippedMonths`.
    - `AppSettings`: `dashboardWidgets` (ordem e visibilidade dos cards), `notificationPrefs`.
  - **Lógica de `upgrade(tx)` v1 → v2:**
    - Preenche `includeInConsolidatedBalance = !acc.isRestrictedBenefit` nas contas existentes.
    - Preenche `isActive = true` nas regras de categorização existentes.
    - Adiciona o catálogo completo de 16 instituições brasileiras sugeridas sem criar contas indesejadas e sem sobrescrever instituições já existentes.
    - Mantém `onboardingCompleted: true` para quem já concluiu o onboarding na v1.

## 3. Adaptações de Plataforma (Web/iPhone PWA vs. Android APK via Capacitor)
- **Service Worker condicional:** Ativo apenas na web/PWA (`!isCapacitorNative()`), evitando conflitos de cache com os assets locais empacotados no Android WebView.
- **Navegação Android:** Listener do botão físico/gesto Voltar (`@capacitor/app`) para fechar modais abertos ou retornar à aba Início antes de minimizar/sair.
- **Importação e Exportação Android:**
  - Seleção de documentos via Storage Access Framework padrão (`<input type="file">`), sem permissões invasivas de leitura ampla do armazenamento.
  - Exportação de `.faline-backup`, `.csv` e `.ics` usando `@capacitor/filesystem` (diretório `Cache`) + `@capacitor/share` no Android nativo, e download padrão no navegador.
- **Notificações Locais Android:** `@capacitor/local-notifications` opcional mediante permissão explícita, sem expor valores monetários sensíveis no texto da notificação na tela bloqueada.
- **Segurança no AndroidManifest:** `android:allowBackup="false"` e ausência de permissões desnecessárias (sem câmera, contatos, microfone ou localização).

## 4. Critérios de Aceitação e Testes
1. Migração v1 → v2 preserva contas, cartões, movimentações, dívidas, metas e status de onboarding.
2. Nova instalação inicia sem contas bancárias ou cartões pré-criados, oferecendo o catálogo de 16 instituições como sugestão.
3. Cadastro de múltiplas contas e múltiplos cartões da mesma instituição funciona sem conflitos de ID.
4. Criação, edição, subcategorias, arquivamento com substituição, mesclagem de categorias e criação inline funcionam atualizando gráficos e Insights.
5. Recategorização oferece: alterar apenas esta, alterar semelhantes existentes e criar regra futura, além de gestão de regras e área de revisão.
6. Dashboard personalizável permite ocultar/exibir, reordenar e restaurar widgets, além de filtrar por instituição, conta, cartão e período.
7. Receitas e despesas recorrentes suportam marcação de pagamento, conciliação e edição de ocorrência única / futuras / série completa.
8. `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` e `npx cap sync android` executam sem erros.
