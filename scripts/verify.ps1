param([switch]$WithUi)

$ErrorActionPreference = 'Stop'

function Invoke-Check {
    param([string]$Program)
    Write-Host "> $Program $args"
    & $Program @args
    if ($LASTEXITCODE -ne 0) {
        throw "$Program $args failed (exit $LASTEXITCODE)"
    }
}

# Build di folder sementara agar dist/ tetap utuh.
$build = Join-Path ([IO.Path]::GetTempPath()) ("jangkau-" + [guid]::NewGuid())
$previousUrl = $env:TEST_URL
$server = $null
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    Invoke-Check node scripts/validate-geojson.mjs
    Invoke-Check node scripts/validate-tj-data.mjs
    Invoke-Check python scripts/validate-walk-isochrones.py
    Invoke-Check python scripts/build-tj-isochrones.py validate --mode full
    Invoke-Check npm test
    Invoke-Check npm run build '--' --outDir $build

    if ($WithUi) {
        Invoke-Check python tests/hotspot_ui.py
        $env:TEST_URL = 'http://127.0.0.1:4173'
        $server = Start-Process node -PassThru -NoNewWindow -ArgumentList @(
            'node_modules/vite/bin/vite.js', 'preview', '--outDir', ('"' + $build + '"'),
            '--host', '127.0.0.1', '--port', '4173', '--strictPort'
        )
        for ($attempt = 0; $attempt -lt 40; $attempt++) {
            Start-Sleep -Milliseconds 500
            if ($server.HasExited) { throw 'Vite preview exited. Check port 4173.' }
            try {
                Invoke-WebRequest $env:TEST_URL -UseBasicParsing -TimeoutSec 2 | Out-Null
                break
            } catch {
                if ($attempt -eq 39) { throw }
            }
        }
        foreach ($suite in 'jutpi', 'walk', 'tj', 'patch', 'share') {
            Invoke-Check python "tests/${suite}_ui.py"
        }
    }
} finally {
    if ($server -and !$server.HasExited) { $server.Kill(); $server.WaitForExit() }
    $env:TEST_URL = $previousUrl
    Pop-Location
    if (Test-Path -LiteralPath $build) { Remove-Item -LiteralPath $build -Recurse -Force }
}
