# Faline — Gestão Financeira Pessoal Inteligente

> **Slogan:** Faline — Sua vida financeira, no seu ritmo.

Aplicativo Progressive Web App (PWA) **100% local-first, privado e gratuito** (custo mensal R$ 0,00) para organização financeira pessoal em Português do Brasil (`BRL`, `R$ 1.234,56`, `DD/MM/AAAA`), com foco em controle de despesas, cartões de crédito, quitação de dívidas, metas, importação inteligente de extratos e assistente financeira local.

## Principais Funcionalidades
- **Visão Geral (Dashboard):** Saldo consolidado, saldos por instituição (Itaú, Nubank, Mercado Pago e personalizadas), receitas vs. consumo, gráficos interativos, botão de ocultar valores e cálculo transparente de **"Quanto realmente posso gastar?"** com memória de cálculo.
- **Importação Inteligente de Extratos:** Leitura 100% local de arquivos **PDF** (com texto extraível), **CSV**, **OFX**, **XLS** e **XLSX**, com prévia interativa, detecção de duplicidades sem eliminar compras legítimas idênticas, mapeamento manual de colunas e histórico com opção de desfazer.
- **Cartões, Faturas e Parcelamentos:** Controle de limite, faturas atual/futura, estornos, parcelamentos e pagamento de fatura sem duplicar o consumo.
- **Dívidas, Metas e Orçamento:** Acompanhamento de dívidas (incluindo dívidas quitadas anteriormente), simulador de quitação, metas com aportes/retiradas sem gerar despesa fictícia e orçamentos mensais.
- **Faline Insights:** Motor local baseado em regras e estatísticas (sem APIs externas pagas), assistente conversacional em tom acolhedor e simuladores de compra e economia.
- **Segurança e Backup Criptografado:** Proteção de acesso via Web Crypto API (`PBKDF2` SHA-256 + `AES-GCM` 256-bit), bloqueio por inatividade e exportação/restauração de backup `.faline-backup` criptografado.

## Execução Local
```bash
npm install
npm run dev
```

## Testes e Validação
```bash
npm test        # Suíte automatizada (Vitest + fake-indexeddb)
npm run lint    # ESLint
npm run typecheck
npm run build   # Build de produção + geração da PWA
```

## Publicação Estática (GitHub Pages)
1. Execute `npm run build` (ou utilize o workflow em `.github/workflows/deploy-pages.yml`).
2. Publique o conteúdo da pasta `dist/` no GitHub Pages com HTTPS ativado.
3. O projeto usa `base: './'` no Vite para funcionar em subdiretórios do GitHub Pages.

## Instalação no iPhone (PWA)
1. Acesse o endereço publicado pelo navegador **Safari** no iPhone.
2. Toque no botão **Compartilhar** (quadrado com seta para cima).
3. Selecione **Adicionar à Tela de Início** e confirme em **Adicionar**.

## Documentação Adicional
- [Plano Técnico e Modelo de Dados](./faline-plan.md)
- [Segurança, Privacidade e Limitações Conhecidas](./docs/SECURITY_AND_LIMITATIONS.md)
