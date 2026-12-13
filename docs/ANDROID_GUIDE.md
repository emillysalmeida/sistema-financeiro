# Guia Completo — Faline Android (APK, Assinatura, Instalação e Atualização)

A pasta `android/` já está criada, configurada com o Capacitor (`com.faline.finance`, versão `1.0.0`, `versionCode 1`), ícones adaptativos, tela de inicialização da Faline e endurecimento de segurança (`android:allowBackup="false"`).

---

## 1. Ferramentas Necessárias no Windows para Compilar o APK

Para executar o Gradle (`gradlew.bat`) e gerar o arquivo `.apk` na sua máquina Windows, instale:

1. **Java JDK 21 (LTS):**
   - Baixe o instalador `.msi` do **Eclipse Temurin JDK 21 (x64)** em `https://adoptium.net/` (marque a opção *Set JAVA_HOME variable* durante a instalação).
   - Ou instale via Winget no PowerShell:
     ```powershell
     winget install EclipseAdoptium.Temurin.21.JDK
     ```
2. **Android Studio (inclui Android SDK, Platform-Tools e Build-Tools):**
   - Baixe gratuitamente em `https://developer.android.com/studio` (ou via `winget install Google.AndroidStudio`).
   - Abra o Android Studio uma vez para concluir o assistente padrão do **Android SDK** (ele instala o SDK em `%LOCALAPPDATA%\Android\Sdk`).
3. **Variáveis de ambiente (confira no PowerShell):**
   - `ANDROID_HOME` apontando para `C:\Users\<SeuUsuario>\AppData\Local\Android\Sdk`
   - Reabra o terminal após instalar o JDK 21 e o Android SDK e confirme com `java -version`.

---

## 2. Gerando o APK de Teste (Debug)

Com o JDK 21 e o Android SDK instalados, execute na raiz do projeto:

```powershell
npm run android:debug
```

*(Ou manualmente: `npm run build`, `npx cap sync android`, `cd android`, `.\gradlew.bat assembleDebug`).*

O script validará o ambiente, sincronizará os recursos offline em `dist/` e copiará o APK para:
- `release\Faline-Android-v1.0.0-debug.apk`

---

## 3. Criando sua Chave Privada e Gerando o APK de Release Assinado

Para instalar diretamente em celulares Android de uso real e permitir **atualizações futuras sobre a versão anterior sem perder dados**, você deve assinar o APK com uma chave própria:

### Passo 3.1 — Gerar o Keystore (apenas uma única vez)
Execute no PowerShell dentro da pasta `android\`:

```powershell
cd android
keytool -genkeypair -v -keystore faline-release-key.jks -alias faline -keyalg RSA -keysize 2048 -validity 10000
cd ..
```
- O `keytool` solicitará que **você mesma defina uma senha** e informações básicas.
- **Guarde o arquivo `faline-release-key.jks` e a senha em local seguro** (por exemplo, um gerenciador de senhas pessoal + cópia offline). Se você perder essa chave, não conseguirá assinar futuras atualizações compatíveis com a mesma instalação.
- O `.gitignore` já impede que arquivos `.jks`, `.keystore` e `keystore.properties` sejam enviados ao GitHub.

### Passo 3.2 — Configurar `android/keystore.properties`
Copie o modelo `android\keystore.properties.example` para `android\keystore.properties` e preencha com a senha definida por você:

```properties
storeFile=faline-release-key.jks
storePassword=SUA_SENHA_DEFINIDA
keyAlias=faline
keyPassword=SUA_SENHA_DEFINIDA
```

### Passo 3.3 — Compilar `Faline-Android-v1.0.0.apk`
Na raiz do projeto, execute:

```powershell
npm run android:release
```

O APK final assinado será disponibilizado em:
- `release\Faline-Android-v1.0.0.apk`

---

## 4. Como Instalar no Celular Android

1. Envie o arquivo `Faline-Android-v1.0.0.apk` para o celular Android (cabo USB, Google Drive pessoal, Bluetooth, etc.).
2. No celular, abra o app **Arquivos / Meus Arquivos** e toque em `Faline-Android-v1.0.0.apk`.
3. Caso solicitado na primeira vez, autorize *"Instalar apps desconhecidos"* para o gerenciador de arquivos e confirme em **Instalar**.
4. Ao abrir, a instalação iniciará 100% vazia, privada e funcionando totalmente offline.

---

## 5. Como Gerar e Distribuir Atualizações Futuras (Sem Apagar Dados)

Para lançar uma versão `1.1.0` no futuro:

1. Faça as melhorias no código compartilhado (`src/`).
2. Abra `android/app/build.gradle` e atualize:
   - `versionCode 2` *(sempre incremente +1 inteiro a cada novo APK distribuído)*
   - `versionName "1.1.0"`
   - **Nunca altere** `applicationId "com.faline.finance"` e utilize **sempre o mesmo `faline-release-key.jks`**.
3. Execute `npm run android:release`.
4. No celular Android, basta abrir o novo APK: o Android atualizará a Faline **por cima da versão atual**, preservando integralmente o banco local IndexedDB e executando eventuais migrações Dexie automaticamente!
5. Como boa prática, oriente sempre exportar um backup `.faline-backup` antes de grandes atualizações.
