param(
    [ValidateSet("debug", "release")]
    [string]$Mode = "debug"
)

$ErrorActionPreference = "Stop"

Write-Host "=== Faline Android APK Builder ($Mode) ===" -ForegroundColor Cyan

# Verifica Java JDK
if (-not (Get-Command java -ErrorAction SilentlyContinue)) {
    Write-Error "Java JDK (JDK 21 recomendado) não encontrado no PATH. Instale o JDK 21 e configure JAVA_HOME antes de compilar o APK."
    exit 1
}

# Verifica Android SDK
$sdkPath = $env:ANDROID_HOME
if (-not $sdkPath) { $sdkPath = $env:ANDROID_SDK_ROOT }
if (-not $sdkPath -and (Test-Path "$env:LOCALAPPDATA\Android\Sdk")) {
    $sdkPath = "$env:LOCALAPPDATA\Android\Sdk"
    $env:ANDROID_HOME = $sdkPath
}
if (-not $sdkPath -or -not (Test-Path $sdkPath)) {
    Write-Error "Android SDK não encontrado. Instale o Android Studio (ou Android Command-Line Tools) e defina ANDROID_HOME."
    exit 1
}

Write-Host "1/4 Gerando build web local da Faline..." -ForegroundColor Yellow
npm run build

Write-Host "2/4 Sincronizando assets offline com Capacitor Android..." -ForegroundColor Yellow
npx cap sync android

Push-Location android
try {
    if ($Mode -eq "release") {
        if (-not (Test-Path "keystore.properties")) {
            Write-Error "Arquivo android/keystore.properties não encontrado. Crie sua chave com keytool e configure android/keystore.properties antes de gerar o APK assinado."
            exit 1
        }
        Write-Host "3/4 Compilando APK Release assinado..." -ForegroundColor Yellow
        .\gradlew.bat assembleRelease
        $builtApk = "app\build\outputs\apk\release\app-release.apk"
    } else {
        Write-Host "3/4 Compilando APK Debug para testes..." -ForegroundColor Yellow
        .\gradlew.bat assembleDebug
        $builtApk = "app\build\outputs\apk\debug\app-debug.apk"
    }

    if (-not (Test-Path $builtApk)) {
        Write-Error "O APK esperado não foi encontrado em android\$builtApk."
        exit 1
    }

    Pop-Location
    New-Item -ItemType Directory -Force -Path "release" | Out-Null
    $destName = if ($Mode -eq "release") { "release\Faline-Android-v1.0.0.apk" } else { "release\Faline-Android-v1.0.0-debug.apk" }
    Copy-Item "android\$builtApk" $destName -Force
    $fullDest = (Resolve-Path $destName).Path
    Write-Host "4/4 APK gerado com sucesso em: $fullDest" -ForegroundColor Green
} finally {
    if ((Get-Location).Path -like "*\android") { Pop-Location }
}
