# Faline — Gestão Financeira Pessoal Inteligente

> **Slogan:** Faline — Sua vida financeira, no seu ritmo.

Aplicativo **100% local-first, privado e gratuito** (custo mensal obrigatório de **R$ 0,00**) em Português do Brasil (`BRL`, `R$ 1.234,56`, `DD/MM/AAAA`), desenvolvido a partir de uma **única base de código** para:
- **iPhone e Navegadores (PWA):** hospedada gratuitamente no GitHub Pages (`https://emillysalmeida.github.io/sistema-financeiro/`).
- **Android (APK nativo via Capacitor):** empacotado localmente (`com.faline.finance`), funcionando 100% offline desde a primeira abertura.

Cada instalação (em qualquer aparelho ou pessoa) possui **armazenamento local completamente independente e isolado**, iniciando vazia e sem compartilhamento de dados financeiros.

---

## Principais Funcionalidades

- **Personalização Completa por Instalação:**
  - Onboarding acolhedor, sem bancos impostos e sem saldos fictícios.
  - Catálogo sugerido com **16 instituições brasileiras** (Banco do Brasil, Bradesco, BTG Pactual, C6 Bank, Caixa, Inter, Itaú, Mercado Pago, Neon, Nubank, PagBank, PicPay, Santander, Sicredi, Sicoob, Outras) + criação de instituições personalizadas.
  - Múltiplas contas e múltiplos cartões por instituição, 9 tipos de conta, conciliação de divergências e controle individual de inclusão no saldo consolidado.
- **Categorias, Subcategorias e Aprendizado Inteligente:**
  - Criação, edição, cores, ícones, subcategorias, reordenação, arquivamento com substituição segura e **mesclagem de categorias** sem perder histórico.
  - Criação inline de categoria diretamente dentro do lançamento rápido.
  - Classificações independentes para despesas (Essencial/Não essencial, Fixa/Variável, Recorrente/Eventual).
  - Área dedicada de **Revisão**, recategorização em lote, proteção contra regras ambíguas e gerenciamento completo de regras aprendidas.
- **Dashboard Personalizável:**
  - Escolha quais indicadores exibir, oculte ou reordene os 12 cards e restaure o layout padrão a qualquer momento.
  - Filtros por período, **instituição**, conta bancária e cartão de crédito, além de ocultação instantânea de valores (`R$ •••••`).
- **Importação Inteligente de Extratos e Faturas:**
  - Processamento 100% local de **PDF** (com texto extraível), **CSV**, **OFX**, **XLS** e **XLSX**.
  - Mapeamento personalizado de colunas (valor único ou colunas separadas de Crédito e Débito), salvamento de **modelos de importação** reutilizáveis, conciliação automática com recorrências, prevenção de duplicidades e opção de desfazer lotes.
- **Planejamento, Recorrências e Calendário Financeiro:**
  - Receitas e despesas recorrentes com marcação rápida de pagamento e edição por escopo (apenas esta ocorrência, atual e futuras ou toda a série).
  - Calendário com visão mensal, semanal (7 dias), lista de atrasados/próximos/pagos e exportação `.ICS`.
  - Cartões (sem duplicar consumo no pagamento de fatura), dívidas com simulador de quitação, metas, orçamentos e indicador transparente **"Quanto realmente posso gastar?"** com memória de cálculo.
- **Faline Insights:**
  - Motor financeiro local de alertas, detecção de assinaturas e possíveis cobranças repetidas, oportunidades de economia (protegendo despesas essenciais), assistente conversacional adaptada aos seus bancos/categorias personalizadas e simuladores.
- **Segurança e Backup Criptografado Multiplataforma:**
  - Proteção por senha com `PBKDF2` (`SHA-256`, 150.000 iterações) + `AES-GCM` 256-bit via Web Crypto API e bloqueio automático por inatividade.
  - Formato `.faline-backup` criptografado e compatível entre Android (APK) e iPhone (PWA).

---

## Stack e Pré-requisitos

- **Stack:** React 19, TypeScript 5.7, Vite 6, Tailwind CSS v4, Dexie.js 4 (IndexedDB v2 com migração automática), Capacitor 9 (`@capacitor/android`), Recharts, Lucide Icons, PapaParse, SheetJS CE, PDF.js, `vite-plugin-pwa`, Vitest.
- **Pré-requisitos Web/PWA:** Node.js 20+ (recomendado 22+) e npm 10+.
- **Pré-requisitos adicionais para compilar o APK Android no Windows:** Java JDK 21 e Android SDK (via Android Studio ou Command-Line Tools) — veja o passo a passo completo em [docs/ANDROID_GUIDE.md](./docs/ANDROID_GUIDE.md).

---

## Execução e Validação Local

```bash
npm install          # Instala dependências
npm run dev          # Servidor de desenvolvimento Vite
npm test             # Executa as 5 suítes automatizadas (Vitest + fake-indexeddb)
npm run lint         # Validação estática ESLint
npm run typecheck    # Verificação estrita de tipos TypeScript
npm run build        # Build de produção em dist/ + geração da PWA
npx cap sync android # Sincroniza dist/ e plugins com o projeto Android nativo
```

---

## Instalação e Atualização

### No iPhone (PWA via Safari)
1. Acesse `https://emillysalmeida.github.io/sistema-financeiro/` pelo **Safari**.
2. Toque em **Compartilhar** (quadrado com seta para cima) → **Adicionar à Tela de Início** → **Adicionar**.
3. Atualizações publicadas na branch `main` são entregues pelo GitHub Pages preservando o banco local `faline_finance_db` e executando migrações automaticamente.

### No Android (APK via Capacitor)
Consulte o guia completo em [docs/ANDROID_GUIDE.md](./docs/ANDROID_GUIDE.md) para compilar e assinar:
```powershell
npm run android:debug    # Gera release\Faline-Android-v1.0.0-debug.apk para testes
npm run android:release  # Gera release\Faline-Android-v1.0.0.apk assinado
```
- Para instalar, transfira `Faline-Android-v1.0.0.apk` para o celular Android e abra-o pelo gerenciador de arquivos.
- Para atualizar no futuro sem perder dados locais, mantenha o mesmo `applicationId` (`com.faline.finance`), assine com a mesma chave `.jks` e incremente `versionCode` em `android/app/build.gradle`.

---

## Backup e Recuperação de Dados

Como os dados da Faline ficam exclusivamente no dispositivo (sem nuvem externa):
- Desinstalar o APK no Android ou limpar os dados do Safari no iPhone remove o banco local.
- Acesse **Perfil → Backup criptografado (.faline-backup)** periodicamente e antes de trocar de aparelho para exportar seus dados protegidos por senha.

## Documentação Técnica Complementar
- [Guia Completo de Build, Assinatura, Instalação e Atualização Android](./docs/ANDROID_GUIDE.md)
- [Plano Técnico de Evolução e Migração v2](./docs/ANDROID_AND_EVOLUTION_PLAN.md)
- [Segurança, Privacidade e Limitações Conhecidas](./docs/SECURITY_AND_LIMITATIONS.md)
- [Arquitetura Original da Faline](./faline-plan.md)
