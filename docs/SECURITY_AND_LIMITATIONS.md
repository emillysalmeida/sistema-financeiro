# Segurança, Privacidade e Limitações Conhecidas

## Arquitetura de Privacidade e Independência de Dados
- **Zero servidores financeiros e zero nuvem:** Nenhum extrato, saldo, lançamento, categoria ou credencial sai do dispositivo.
- **Independência total entre instalações:** Cada instalação (seja PWA no iPhone, navegador desktop ou APK no Android de outra pessoa) possui seu próprio banco IndexedDB local isolado e inicia completamente vazia. Dados da desenvolvedora ou de outra instalação jamais são incluídos no código ou no APK.
- **Sem credenciais bancárias ou de cartões:** A Faline nunca solicita senhas bancárias, tokens, número completo de cartão ou código CVV.
- **Sem rastreadores ou anúncios:** Zero telemetria, zero publicidade, zero SDKs de analytics.

## Endurecimento de Segurança no Android e na PWA
- **Criptografia Web Crypto API:** A proteção por senha utiliza derivação `PBKDF2` (`SHA-256`, 150.000 iterações, salt aleatório de 16 bytes) e cifragem autenticada `AES-GCM` de 256 bits, totalmente compatível com Safari iOS e Android System WebView moderno.
- **Backup automático do Android desativado:** Em `android/app/src/main/AndroidManifest.xml`, `android:allowBackup="false"` e `android:fullBackupContent="false"` impedem que o sistema operacional envie cópias não autorizadas do armazenamento interno do aplicativo para nuvens externas.
- **Tráfego em texto claro bloqueado:** `android:usesCleartextTraffic="false"` ativo no manifesto Android.
- **Permissões mínimas:** O APK não solicita acesso a câmera, microfone, localização, contatos nem leitura ampla de armazenamento (`READ_EXTERNAL_STORAGE`). A importação usa o seletor seguro de documentos do sistema (Storage Access Framework) e a exportação usa o diretório temporário isolado com folha nativa de salvamento/compartilhamento.
- **Service Worker isolado por plataforma:** Ativo apenas na versão Web/PWA (armazenando somente assets estáticos da interface, nunca dados financeiros) e desativado automaticamente dentro do Capacitor Android para evitar conflitos com os assets locais empacotados no APK.
- **Privacidade nas notificações locais Android:** Os lembretes locais opcionais (`@capacitor/local-notifications`) nunca exibem valores monetários na tela bloqueada.

## Limitações Técnicas e Riscos Residuais
1. **Exclusão ao desinstalar / evicção de armazenamento:**
   - No Android, desinstalar o aplicativo apaga os dados locais do aplicativo.
   - No Safari/iOS (PWA), o sistema pode remover dados locais sob falta crítica de espaço ou longa inatividade.
   - **Mitigação:** Exportar backups criptografados (`.faline-backup`) periodicamente. O formato é compatível entre Android e iPhone.
2. **Economia de bateria e notificações locais:**
   - No Android, modos agressivos de economia de bateria de alguns fabricantes podem atrasar notificações locais agendadas com o app fechado.
   - Na PWA do iPhone sem servidor push, lembretes com o app fechado continuam atendidos via exportação `.ICS` para o app Calendário nativo.
3. **PDFs digitalizados como imagem:**
   - O parser local (`pdfjs-dist`) extrai texto selecionável nativo. PDFs escaneados sem camada de texto não utilizam OCR externo pago; nesses casos, o aplicativo orienta claramente o uso de CSV, OFX ou XLSX.
4. **Sessão desbloqueada em memória:**
   - Enquanto o aplicativo está aberto e desbloqueado, os dados permanecem acessíveis na memória da sessão ativa; recomenda-se ativar a senha local e o bloqueio automático por inatividade.
