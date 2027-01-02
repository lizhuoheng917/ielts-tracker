param(
    [switch]$Release,
    [switch]$Install,
    [switch]$SkipWebBuild,
    [switch]$UseProxy
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$stopwatch = [System.Diagnostics.Stopwatch]::StartNew()

$projectRoot = Split-Path -Parent $PSScriptRoot
$androidDir = Join-Path $projectRoot 'android'
$apkOutDir = Join-Path $projectRoot 'dist-apk'
if ($Release) {
    $gradleTask = 'assembleRelease'
    $apkSource = Join-Path $androidDir 'app\build\outputs\apk\release\app-release.apk'
    $apkDest = Join-Path $apkOutDir 'lexi-tracker-release.apk'
    $buildLabel = 'Release APK'
} else {
    $gradleTask = 'assembleDebug'
    $apkSource = Join-Path $androidDir 'app\build\outputs\apk\debug\app-debug.apk'
    $apkDest = Join-Path $apkOutDir 'lexi-tracker-debug.apk'
    $buildLabel = 'Debug APK'
}

if (-not $env:JAVA_HOME -or -not (Test-Path (Join-Path $env:JAVA_HOME 'bin\java.exe'))) {
    $env:JAVA_HOME = 'D:\Android\jdk-21'
}
$env:ANDROID_HOME = 'D:\Android\Sdk'
$env:ANDROID_SDK_ROOT = 'D:\Android\Sdk'
$env:GRADLE_USER_HOME = 'D:\Android\gradle-home'
$env:Path = "$($env:JAVA_HOME)\bin;D:\Android\Sdk\platform-tools;$env:Path"

if (-not (Test-Path (Join-Path $env:JAVA_HOME 'bin\java.exe'))) {
    throw "JDK 21 not found at $($env:JAVA_HOME)\bin\java.exe"
}
if (-not (Test-Path 'D:\Android\Sdk\platforms\android-35\android.jar')) {
    throw "Android SDK platform 35 not found at D:\Android\Sdk\platforms\android-35\android.jar"
}
if (-not (Test-Path $env:GRADLE_USER_HOME)) {
    New-Item -ItemType Directory -Force -Path $env:GRADLE_USER_HOME | Out-Null
}

Push-Location $projectRoot
try {
    if (-not $SkipWebBuild) {
        Write-Host '[1/3] Building web bundle (npm run build)...'
        npm run build
        if ($LASTEXITCODE -ne 0) { throw "npm run build failed with exit code $LASTEXITCODE" }

        Write-Host '[2/3] Syncing Capacitor Android...'
        npx cap sync android
        if ($LASTEXITCODE -ne 0) { throw "npx cap sync android failed with exit code $LASTEXITCODE" }
    } else {
        Write-Host '[1-2/3] Skipping web build (-SkipWebBuild).'
    }

    Write-Host "[3/3] Compiling $buildLabel with Gradle (JDK 21, cache on D:\Android\gradle-home)..."
    Push-Location $androidDir
    try {
        $gradleArgs = @($gradleTask, '-Pandroid.overridePathCheck=true')
        $prevGradleOpts = $env:GRADLE_OPTS
        $prevKsPath = $env:ANDROID_KEYSTORE_PATH
        $prevKsPass = $env:ANDROID_KEYSTORE_PASSWORD
        $prevKeyAlias = $env:ANDROID_KEY_ALIAS
        $prevKeyPass = $env:ANDROID_KEY_PASSWORD
        if ($Release) {
            $signingPropsFile = 'D:\Android\keystore\lexi-tracker-signing.properties'
            if ((-not $env:ANDROID_KEYSTORE_PATH) -and (Test-Path $signingPropsFile)) {
                $signingMap = @{}
                foreach ($line in (Get-Content -Path $signingPropsFile -Encoding UTF8)) {
                    $clean = $line.TrimStart([char]0xFEFF).Trim()
                    if (-not $clean -or $clean.StartsWith('#')) { continue }
                    $idx = $clean.IndexOf('=')
                    if ($idx -gt 0) {
                        $signingMap[$clean.Substring(0, $idx).Trim()] = $clean.Substring($idx + 1).Trim()
                    }
                }
                $env:ANDROID_KEYSTORE_PATH = $signingMap['storeFile']
                $env:ANDROID_KEYSTORE_PASSWORD = $signingMap['storePassword']
                $env:ANDROID_KEY_ALIAS = $signingMap['keyAlias']
                $env:ANDROID_KEY_PASSWORD = $signingMap['keyPassword']
            }
            if (-not $env:ANDROID_KEYSTORE_PATH -or -not (Test-Path $env:ANDROID_KEYSTORE_PATH)) {
                throw "Release keystore not found. Set ANDROID_KEYSTORE_* env vars or create D:\Android\keystore\lexi-tracker-signing.properties."
            }
            if (-not $env:ANDROID_KEYSTORE_PASSWORD -or -not $env:ANDROID_KEY_ALIAS -or -not $env:ANDROID_KEY_PASSWORD) {
                throw 'Missing one or more Release signing values (storePassword/keyAlias/keyPassword).'
            }
        }
        if ($UseProxy) {
            $proxyFlags = @(
                '-Dhttp.proxyHost=127.0.0.1',
                '-Dhttp.proxyPort=10808',
                '-Dhttps.proxyHost=127.0.0.1',
                '-Dhttps.proxyPort=10808'
            )
            $gradleArgs += $proxyFlags
            $env:GRADLE_OPTS = ($prevGradleOpts, ($proxyFlags -join ' ') | Where-Object { $_ }) -join ' '
        }
        try {
            & '.\gradlew.bat' @gradleArgs
            if ($LASTEXITCODE -ne 0) { throw "gradlew $gradleTask failed with exit code $LASTEXITCODE" }
        } finally {
            $env:GRADLE_OPTS = $prevGradleOpts
            $env:ANDROID_KEYSTORE_PATH = $prevKsPath
            $env:ANDROID_KEYSTORE_PASSWORD = $prevKsPass
            $env:ANDROID_KEY_ALIAS = $prevKeyAlias
            $env:ANDROID_KEY_PASSWORD = $prevKeyPass
        }
    } finally {
        Pop-Location
    }

    if (-not (Test-Path $apkSource)) {
        throw "Expected APK not found at $apkSource"
    }
    if (-not (Test-Path $apkOutDir)) {
        New-Item -ItemType Directory -Force -Path $apkOutDir | Out-Null
    }
    Copy-Item -Path $apkSource -Destination $apkDest -Force

    $apkInfo = Get-Item $apkDest
    $sizeMB = [math]::Round($apkInfo.Length / 1MB, 2)
    $elapsedSec = [math]::Round($stopwatch.Elapsed.TotalSeconds, 1)
    Write-Host "APK ready: $apkDest ($sizeMB MB) in ${elapsedSec}s"

    if ($Release) {
        $apksigner = 'D:\Android\Sdk\build-tools\35.0.0\apksigner.bat'
        if (Test-Path $apksigner) {
            Write-Host 'Verifying Release APK signature...'
            & $apksigner verify --verbose --print-certs $apkDest
            if ($LASTEXITCODE -ne 0) { throw "apksigner verification failed with exit code $LASTEXITCODE" }
        }
    }

    if ($Install) {
        Write-Host 'Checking connected adb devices...'
        $deviceLines = adb devices | Select-Object -Skip 1 | Where-Object { $_ -match '\sdevice$' }
        if (-not $deviceLines) {
            throw 'No online Android device/emulator detected via adb.'
        }
        $serial = ($deviceLines | Select-Object -First 1) -split '\s+' | Select-Object -First 1
        Write-Host "Installing APK onto $serial..."
        adb -s $serial install -r $apkDest
        if ($LASTEXITCODE -ne 0) { throw "adb install failed with exit code $LASTEXITCODE" }

        Write-Host "Launching me.zhuoheng.lexi.tracker/.MainActivity on $serial..."
        adb -s $serial shell am start -n 'me.zhuoheng.lexi.tracker/.MainActivity'
        if ($LASTEXITCODE -ne 0) { throw "adb am start failed with exit code $LASTEXITCODE" }
        Write-Host "Installed and launched on $serial (total ${elapsedSec}s)."
    }
} finally {
    Pop-Location
    $stopwatch.Stop()
}
