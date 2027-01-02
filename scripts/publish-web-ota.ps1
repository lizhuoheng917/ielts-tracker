param(
    [Parameter(Mandatory = $true)]
    [string]$BundleVersion,
    [int]$MinNativeVersionCode = 0,
    [string[]]$ReleaseNotes = @(),
    [switch]$Urgent,
    [switch]$SkipWebBuild,
    [switch]$UseProxy,
    [string]$DownloadsProject = 'lexi-tracker-downloads',
    [string]$PublicDownloadsBaseUrl = 'https://tracker.zhuoheng.me/downloads',
    [switch]$SkipLiveVerify
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

if ($BundleVersion -notmatch '^[A-Za-z0-9._-]{1,64}$') {
    throw "Invalid BundleVersion '$BundleVersion'. Use only letters, digits, '.', '_', '-' (1..64 chars)."
}

$projectRoot = Split-Path -Parent $PSScriptRoot
$gradleFile = Join-Path $projectRoot 'android\app\build.gradle'
$distDir = Join-Path $projectRoot 'dist'
$cacheRoot = Join-Path $projectRoot 'dist-apk\downloads-cache'
$trackerCacheDir = Join-Path $cacheRoot 'tracker'

function Write-UnifiedHeadersAnd404 {
    param([string]$RootDir, [System.Text.Encoding]$Utf8NoBom)
    $headersContent = @(
        '/tracker/android-latest.json'
        '  Access-Control-Allow-Origin: *'
        '  Content-Type: application/json; charset=utf-8'
        '  Cache-Control: no-store, max-age=0'
        '  X-Content-Type-Options: nosniff'
        ''
        '/tracker/web-latest.json'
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
        ''
        '/tracker/*.zip'
        '  Access-Control-Allow-Origin: *'
        '  Content-Type: application/zip'
        '  Cache-Control: public, max-age=31536000, immutable'
        '  X-Content-Type-Options: nosniff'
    ) -join "`n"
    [System.IO.File]::WriteAllText((Join-Path $RootDir '_headers'), $headersContent + "`n", $Utf8NoBom)
    $notFoundHtml = "<!doctype html><meta charset=`"utf-8`"><title>404 Not Found</title><p>Asset not found.</p>`n"
    [System.IO.File]::WriteAllText((Join-Path $RootDir '404.html'), $notFoundHtml, $Utf8NoBom)
}

function Hydrate-ApkArtifacts {
    param([string]$TargetDir, [string]$ProjectName)
    $apkManifestPath = Join-Path $TargetDir 'android-latest.json'
    if (Test-Path $apkManifestPath) {
        try {
            $existing = Get-Content -Path $apkManifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
            if ($existing.versionName -and $existing.versionCode) {
                $apkName = "lexi-tracker-v$($existing.versionName)-$($existing.versionCode).apk"
                if ((Test-Path (Join-Path $TargetDir $apkName)) -and (Test-Path (Join-Path $TargetDir 'lexi-tracker-release.apk'))) {
                    return
                }
            }
        } catch { }
    }
    try {
        $originUrl = "https://$ProjectName.pages.dev/tracker/android-latest.json?t=$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())"
        $resp = Invoke-WebRequest -Uri $originUrl -UseBasicParsing -TimeoutSec 15
        if ($resp.StatusCode -eq 200 -and $resp.Content -notmatch '<html') {
            $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
            [System.IO.File]::WriteAllText($apkManifestPath, $resp.Content, $utf8NoBom)
            $manifestObj = $resp.Content | ConvertFrom-Json
            if ($manifestObj.versionName -and $manifestObj.versionCode) {
                $apkName = "lexi-tracker-v$($manifestObj.versionName)-$($manifestObj.versionCode).apk"
                $apkOut = Join-Path $TargetDir $apkName
                if (-not (Test-Path $apkOut)) {
                    Invoke-WebRequest -Uri "https://$ProjectName.pages.dev/tracker/$apkName" -OutFile $apkOut -UseBasicParsing -TimeoutSec 120
                }
                $latestOut = Join-Path $TargetDir 'lexi-tracker-release.apk'
                if (-not (Test-Path $latestOut)) {
                    Copy-Item -Path $apkOut -Destination $latestOut -Force
                }
            }
            Write-Host "Hydrated existing APK manifest + binary from live origin ($ProjectName)."
        }
    } catch {
        Write-Warning "Could not hydrate existing APK artifacts from live origin: $_"
    }
}

Push-Location $projectRoot
try {
    if ($MinNativeVersionCode -le 0) {
        $gradleContent = Get-Content -Path $gradleFile -Raw -Encoding UTF8
        $codeMatch = [regex]::Match($gradleContent, 'versionCode\s+(\d+)')
        if (-not $codeMatch.Success) { throw "Failed to parse versionCode from $gradleFile" }
        $MinNativeVersionCode = [int]$codeMatch.Groups[1].Value
    }

    if (-not $SkipWebBuild) {
        Write-Host '[1/4] Building web bundle (npm run build)...'
        npm run build
        if ($LASTEXITCODE -ne 0) { throw "npm run build failed with exit code $LASTEXITCODE" }
    } else {
        Write-Host '[1/4] Skipping web build (-SkipWebBuild).'
    }

    if (-not (Test-Path (Join-Path $distDir 'index.html'))) {
        throw "dist\index.html not found at $distDir"
    }

    New-Item -ItemType Directory -Force -Path $trackerCacheDir | Out-Null
    $zipName = "lexi-tracker-web-$BundleVersion.zip"
    $zipPath = Join-Path $trackerCacheDir $zipName

    # Remove older cached OTA zips except the new one.
    Get-ChildItem -Path $trackerCacheDir -Filter 'lexi-tracker-web-*.zip' -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -ne $zipName } |
        Remove-Item -Force -ErrorAction SilentlyContinue

    Write-Host "[2/4] Packaging dist\ into $zipName..."
    if (Test-Path $zipPath) { Remove-Item -Path $zipPath -Force }
    Compress-Archive -Path (Join-Path $distDir '*') -DestinationPath $zipPath -CompressionLevel Optimal -Force

    $zipSize = [int64](Get-Item $zipPath).Length
    $sha256 = (Get-FileHash -Path $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
    Write-Host "Prepared OTA zip ${zipName}: $([math]::Round($zipSize / 1MB, 2)) MB ($zipSize bytes), sha256=$sha256"

    $baseTrimmed = $PublicDownloadsBaseUrl.TrimEnd('/')
    $notesList = @($ReleaseNotes | Where-Object { $_ -and $_.Trim().Length -gt 0 } | ForEach-Object { $_.Trim() })
    $manifest = [ordered]@{
        bundleVersion        = $BundleVersion
        minNativeVersionCode = $MinNativeVersionCode
        zipUrl               = "$baseTrimmed/$zipName"
        sha256               = $sha256
        sizeBytes            = $zipSize
        urgent               = [bool]$Urgent
        releaseNotes         = $notesList
        publishedAt          = [DateTime]::UtcNow.ToString('o')
    }
    $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
    [System.IO.File]::WriteAllText((Join-Path $trackerCacheDir 'web-latest.json'), ($manifest | ConvertTo-Json -Depth 4), $utf8NoBom)

    Write-Host "[3/4] Preserving existing APK artifacts in '$DownloadsProject'..."
    Hydrate-ApkArtifacts -TargetDir $trackerCacheDir -ProjectName $DownloadsProject
    Write-UnifiedHeadersAnd404 -RootDir $cacheRoot -Utf8NoBom $utf8NoBom

    $prevHttp = $env:HTTP_PROXY
    $prevHttps = $env:HTTPS_PROXY
    try {
        if ($UseProxy) {
            $env:HTTP_PROXY = 'http://127.0.0.1:10808'
            $env:HTTPS_PROXY = 'http://127.0.0.1:10808'
        } else {
            Remove-Item Env:HTTP_PROXY,Env:HTTPS_PROXY -ErrorAction SilentlyContinue
        }
        Write-Host "[4/4] Deploying Web OTA bundle to Cloudflare Pages ($DownloadsProject / main)..."
        $deployed = $false
        Push-Location $cacheRoot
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
            Write-Host "Verifying live origin https://$DownloadsProject.pages.dev/tracker/web-latest.json..."
            Start-Sleep -Seconds 5
            $originManifestUrl = "https://$DownloadsProject.pages.dev/tracker/web-latest.json?t=$([DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds())"
            $originZipUrl = "https://$DownloadsProject.pages.dev/tracker/$zipName"
            $manifestResp = Invoke-WebRequest -Uri $originManifestUrl -UseBasicParsing -TimeoutSec 30
            $liveManifest = $manifestResp.Content | ConvertFrom-Json
            if ($liveManifest.bundleVersion -ne $BundleVersion -or $liveManifest.sha256 -ne $sha256) {
                throw "Live web manifest mismatch on $originManifestUrl"
            }
            $verifyTmpZip = Join-Path $projectRoot 'dist-apk\.verify-live-ota.zip'
            try {
                Invoke-WebRequest -Uri $originZipUrl -OutFile $verifyTmpZip -UseBasicParsing -TimeoutSec 60
                $liveLen = (Get-Item $verifyTmpZip).Length
                $liveSha = (Get-FileHash -Path $verifyTmpZip -Algorithm SHA256).Hash.ToLowerInvariant()
                if ($liveLen -ne $zipSize -or $liveSha -ne $sha256) {
                    throw "Live OTA zip integrity mismatch: size=$liveLen (expected $zipSize), sha256=$liveSha (expected $sha256)"
                }
                Write-Host "Live origin verified: web OTA $BundleVersion (minNative=$MinNativeVersionCode), size=$liveLen bytes, sha256=$liveSha"
            } finally {
                if (Test-Path $verifyTmpZip) { Remove-Item -Path $verifyTmpZip -Force }
            }
        }
    } finally {
        $env:HTTP_PROXY = $prevHttp
        $env:HTTPS_PROXY = $prevHttps
    }

    Write-Host "Web OTA published to $DownloadsProject (APK artifacts preserved)."
    Write-Host "Public manifest: $baseTrimmed/web-latest.json"
} finally {
    Pop-Location
}
