param(
    [string[]]$ReleaseNotes = @(),
    [switch]$ForceUpdate,
    [int]$MinSupportedVersionCode = 0,
    [switch]$BuildApk,
    [switch]$UseProxy,
    [string]$DownloadsProject = 'lexi-tracker-downloads',
    [string]$PublicDownloadsBaseUrl = 'https://tracker.zhuoheng.me/downloads',
    [switch]$SkipLiveVerify
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$projectRoot = Split-Path -Parent $PSScriptRoot
$gradleFile = Join-Path $projectRoot 'android\app\build.gradle'
$apkPath = Join-Path $projectRoot 'dist-apk\lexi-tracker-release.apk'
$stagingRoot = Join-Path $projectRoot 'dist-apk\downloads-staging'
$trackerStagingDir = Join-Path $stagingRoot 'tracker'

Push-Location $projectRoot
try {
    if ($BuildApk) {
        Write-Host '[1/4] Building signed Release APK...'
        $buildArgs = @{ Release = $true }
        if ($UseProxy) { $buildArgs.UseProxy = $true }
        & (Join-Path $PSScriptRoot 'build-android-local.ps1') @buildArgs
        if ($LASTEXITCODE -ne 0) { throw "build-android-local.ps1 failed with exit code $LASTEXITCODE" }
    }

    if (-not (Test-Path $apkPath)) {
        throw "Signed Release APK not found at $apkPath. Run with -BuildApk or run scripts\build-android-local.ps1 -Release first."
    }

    $gradleContent = Get-Content -Path $gradleFile -Raw -Encoding UTF8
    $codeMatch = [regex]::Match($gradleContent, 'versionCode\s+(\d+)')
    $nameMatch = [regex]::Match($gradleContent, 'versionName\s+"([^"]+)"')
    if (-not $codeMatch.Success -or -not $nameMatch.Success) {
        throw "Failed to parse versionCode/versionName from $gradleFile"
    }
    $versionCode = [int]$codeMatch.Groups[1].Value
    $versionName = $nameMatch.Groups[1].Value

    $apkInfo = Get-Item $apkPath
    $sha256 = (Get-FileHash -Path $apkPath -Algorithm SHA256).Hash.ToLowerInvariant()
    $sizeBytes = [int64]$apkInfo.Length
    Write-Host "Prepared Release APK v$versionName (code $versionCode): $([math]::Round($sizeBytes / 1MB, 2)) MB, sha256=$sha256"

    Write-Host '[2/4] Verifying APK signature...'
    $buildToolsRoot = 'D:\Android\Sdk\build-tools'
    if (Test-Path $buildToolsRoot) {
        $apksigner = Get-ChildItem -Path $buildToolsRoot -Directory | Sort-Object Name -Descending | ForEach-Object {
            Join-Path $_.FullName 'apksigner.bat'
        } | Where-Object { Test-Path $_ } | Select-Object -First 1
        if ($apksigner) {
            $prevJavaHome = $env:JAVA_HOME
            try {
                if (Test-Path 'D:\Android\jdk-21') { $env:JAVA_HOME = 'D:\Android\jdk-21' }
                & $apksigner verify --print-certs $apkPath
                if ($LASTEXITCODE -ne 0) { throw "apksigner verification failed for $apkPath" }
            } finally {
                $env:JAVA_HOME = $prevJavaHome
            }
        }
    }

    Write-Host "[3/4] Staging static download artifacts into isolated project '$DownloadsProject'..."
    if (Test-Path $stagingRoot) {
        Remove-Item -Path $stagingRoot -Recurse -Force
    }
    New-Item -ItemType Directory -Force -Path $trackerStagingDir | Out-Null

    try {
        $versionedApkName = "lexi-tracker-v$versionName-$versionCode.apk"
        Copy-Item -Path $apkPath -Destination (Join-Path $trackerStagingDir $versionedApkName) -Force
        Copy-Item -Path $apkPath -Destination (Join-Path $trackerStagingDir 'lexi-tracker-release.apk') -Force

        $baseTrimmed = $PublicDownloadsBaseUrl.TrimEnd('/')
        $notesList = @($ReleaseNotes | Where-Object { $_ -and $_.Trim().Length -gt 0 } | ForEach-Object { $_.Trim() })
        $manifest = [ordered]@{
            versionCode  = $versionCode
            versionName  = $versionName
            apkUrl       = "$baseTrimmed/$versionedApkName"
            sha256       = $sha256
            sizeBytes    = $sizeBytes
            releaseNotes = $notesList
            publishedAt  = [DateTime]::UtcNow.ToString('o')
        }
        if ($ForceUpdate) {
            $manifest.forceUpdate = $true
        }
        if ($MinSupportedVersionCode -gt 0) {
            $manifest.minSupportedVersionCode = $MinSupportedVersionCode
        }
        $manifestJson = $manifest | ConvertTo-Json -Depth 4
        $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
        [System.IO.File]::WriteAllText((Join-Path $trackerStagingDir 'android-latest.json'), $manifestJson, $utf8NoBom)

        $headersContent = @(
            '/tracker/android-latest.json'
            '  Access-Control-Allow-Origin: *'
            '  Content-Type: application/json; charset=utf-8'
            '  Cache-Control: no-store, max-age=0'
            '  X-Content-Type-Options: nosniff'
            ''
            '/tracker/lexi-tracker-release.apk'
            '  Access-Control-Allow-Origin: *'
            '  Content-Type: application/vnd.android.package-archive'
            '  Cache-Control: public, max-age=3600'
            '  X-Content-Type-Options: nosniff'
            ''
            '/tracker/*.apk'
            '  Access-Control-Allow-Origin: *'
            '  Content-Type: application/vnd.android.package-archive'
            '  Cache-Control: public, max-age=31536000, immutable'
            '  X-Content-Type-Options: nosniff'
        ) -join "`n"
        [System.IO.File]::WriteAllText((Join-Path $stagingRoot '_headers'), $headersContent + "`n", $utf8NoBom)

        # Providing a real 404.html disables Cloudflare Pages SPA fallback so missing assets return HTTP 404.
        $notFoundHtml = "<!doctype html><meta charset=`"utf-8`"><title>404 Not Found</title><p>Asset not found.</p>`n"
        [System.IO.File]::WriteAllText((Join-Path $stagingRoot '404.html'), $notFoundHtml, $utf8NoBom)

        $prevHttp = $env:HTTP_PROXY
        $prevHttps = $env:HTTPS_PROXY
        try {
            if ($UseProxy) {
                $env:HTTP_PROXY = 'http://127.0.0.1:10808'
                $env:HTTPS_PROXY = 'http://127.0.0.1:10808'
            }
            Write-Host "[4/4] Deploying isolated downloads bucket to Cloudflare Pages ($DownloadsProject / main)..."
            $deployed = $false
            Push-Location $stagingRoot
            try {
                for ($attempt = 1; $attempt -le 3; $attempt++) {
                    if ($attempt -gt 1) {
                        Write-Host "Retrying Cloudflare Pages upload (attempt $attempt/3)..."
                        Start-Sleep -Seconds 3
                    }
                    npx wrangler pages deploy . --project-name=$DownloadsProject --branch=main --commit-dirty=true
                    if ($LASTEXITCODE -eq 0) {
                        $deployed = $true
                        break
                    }
                }
            } finally {
                Pop-Location
            }
            if (-not $deployed) { throw "wrangler pages deploy ($DownloadsProject) failed after 3 attempts" }

            if (-not $SkipLiveVerify) {
                Write-Host "Verifying live origin https://$DownloadsProject.pages.dev/tracker/..."
                Start-Sleep -Seconds 5
                $originManifestUrl = "https://$DownloadsProject.pages.dev/tracker/android-latest.json?t=$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())"
                $originApkUrl = "https://$DownloadsProject.pages.dev/tracker/$versionedApkName"

                $manifestResp = $null
                for ($vAttempt = 1; $vAttempt -le 3; $vAttempt++) {
                    try {
                        $manifestResp = Invoke-WebRequest -Uri $originManifestUrl -UseBasicParsing -TimeoutSec 30
                        break
                    } catch {
                        if ($vAttempt -eq 3) { throw }
                        Write-Host "Waiting for edge propagation (attempt $vAttempt/3)..."
                        Start-Sleep -Seconds 5
                    }
                }
                $liveManifest = $manifestResp.Content | ConvertFrom-Json
                if ([int]$liveManifest.versionCode -ne $versionCode -or $liveManifest.versionName -ne $versionName -or $liveManifest.sha256 -ne $sha256) {
                    throw "Live manifest mismatch on $originManifestUrl"
                }

                $verifyTmpApk = Join-Path $projectRoot 'dist-apk\.verify-live-download.apk'
                try {
                    Invoke-WebRequest -Uri $originApkUrl -OutFile $verifyTmpApk -UseBasicParsing -TimeoutSec 120
                    $liveSize = (Get-Item $verifyTmpApk).Length
                    $liveSha = (Get-FileHash -Path $verifyTmpApk -Algorithm SHA256).Hash.ToLowerInvariant()
                    if ($liveSize -ne $sizeBytes -or $liveSha -ne $sha256) {
                        throw "Live APK integrity mismatch: size=$liveSize (expected $sizeBytes), sha256=$liveSha (expected $sha256)"
                    }
                    Write-Host "Live origin verified: v$versionName (code $versionCode), size=$liveSize bytes, sha256=$liveSha"
                } finally {
                    if (Test-Path $verifyTmpApk) { Remove-Item -Path $verifyTmpApk -Force }
                }
            }
        } finally {
            $env:HTTP_PROXY = $prevHttp
            $env:HTTPS_PROXY = $prevHttps
        }
    } finally {
        if (Test-Path $stagingRoot) {
            Remove-Item -Path $stagingRoot -Recurse -Force
            Write-Host 'Cleaned up temporary dist-apk\downloads-staging directory.'
        }
    }

    Write-Host "Android update published independently to $DownloadsProject (never overwritten by ielts-tracker Git deploys)."
    Write-Host "Origin manifest: https://$DownloadsProject.pages.dev/tracker/android-latest.json"
    Write-Host "Public manifest: $baseTrimmed/android-latest.json"
} finally {
    Pop-Location
}
