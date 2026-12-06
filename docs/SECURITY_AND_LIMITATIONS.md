# Segurança, Privacidade e Limitações Conhecidas

## Arquitetura de Privacidade
- **Zero servidores financeiros:** Nenhum extrato, saldo, lançamento ou credencial sai do dispositivo.
- **Sem credenciais bancárias:** A Faline nunca solicita senhas ou tokens de bancos.
- **Sem rastreadores ou anúncios:** Zero telemetria, zero cookies de terceiros.
- **Service Worker seguro:** O cache da PWA armazena apenas os arquivos estáticos da interface (`js`, `css`, `html`, ícones), nunca backups ou dados descriptografados.

## Criptografia e Proteção de Acesso
- A senha do aplicativo é validada por derivação de chave (`PBKDF2` com `SHA-256`, 150.000 iterações, salt aleatório de 16 bytes) e verificação autenticada `AES-GCM` de 256 bits.
- A senha nunca é salva em texto puro no armazenamento local.
- Backups exportados (`.faline-backup`) são cifrados com `PBKDF2` + `AES-GCM` usando a senha informada na exportação.

## Limitações Técnicas e Riscos Residuais
1. **Persistência em PWA no Safari/iOS:** O sistema operacional pode remover dados locais de sites não utilizados por longos períodos ou sob pressão de armazenamento. **Mitigação:** Exportar backups criptografados periodicamente para o app Arquivos do iPhone.
2. **Notificações em segundo plano no iOS:** PWAs locais sem servidor de push não disparam notificações push com o app totalmente fechado. **Mitigação:** Central interna de alertas + exportação de vencimentos em formato `.ics` para o app Calendário do iOS.
3. **PDFs digitalizados (imagem):** O leitor local (`pdfjs-dist`) extrai texto nativo. PDFs compostos apenas por imagens não são convertidos via OCR para evitar bibliotecas pesadas ou APIs pagas; nesses casos, recomenda-se exportar CSV, OFX ou XLSX pelo aplicativo do banco.
4. **Limitação inerente de navegadores:** Enquanto o aplicativo está desbloqueado na sessão ativa, os dados em memória ficam acessíveis ao contexto da página; por isso, recomenda-se ativar a senha e o bloqueio automático por inatividade.
