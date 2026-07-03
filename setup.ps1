# KDR Translate — first-time setup (PowerShell)
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
Set-Location $Root

Write-Host "`n=== WP PO Translate setup ===`n" -ForegroundColor Cyan

# Node check
try {
  $nodeVer = node -v
  Write-Host "Node: $nodeVer"
} catch {
  Write-Error 'Node.js 18+ required. Install from https://nodejs.org'
}

# Config
$config = Join-Path $Root 'config.json'
$example = Join-Path $Root 'config.example.json'
if (-not (Test-Path $config)) {
  Copy-Item $example $config
  Write-Host "Created config.json from config.example.json"
} else {
  Write-Host "config.json already exists"
}

# Optional email for MyMemory quota
$cfg = Get-Content $config -Raw | ConvertFrom-Json
if (-not $cfg.translate.email) {
  $email = Read-Host 'MyMemory email for 50k words/day (Enter to skip)'
  if ($email) {
    $cfg.translate | Add-Member -NotePropertyName email -NotePropertyValue $email -Force
    $cfg.translate.email = $email
    ($cfg | ConvertTo-Json -Depth 10) | Set-Content $config -Encoding UTF8
    Write-Host "Saved email to config.json"
  }
}

# State dir
$stateDir = Join-Path $Root 'state'
if ($cfg.stateDir) { $stateDir = Join-Path $Root $cfg.stateDir }
if (-not (Test-Path $stateDir)) {
  New-Item -ItemType Directory -Path $stateDir | Out-Null
}

# Optional Google fallback package
Write-Host "`nInstalling optional Google Translate package..."
npm install @vitalets/google-translate-api --no-save 2>$null

# Optional: copy a local translation cache (site-specific — never commit to GitHub)
$legacyCatalog = Join-Path (Split-Path $Root -Parent) 'i18n-catalog.json'
$newCatalog = Join-Path $Root 'catalog.json'
if ((Test-Path $legacyCatalog) -and -not (Test-Path $newCatalog)) {
  $copy = Read-Host 'Copy legacy i18n-catalog.json to catalog.json? (y/N)'
  if ($copy -eq 'y') {
    Copy-Item $legacyCatalog $newCatalog
    Write-Host 'Copied catalog.json (gitignored — contains your site strings)'
  }
}

Write-Host "`n=== Setup complete ===`n" -ForegroundColor Green
Write-Host "Quick start:"
Write-Host "  node bin/audit.js"
Write-Host "  node bin/add-lang.js it it_IT --from=ru"
Write-Host "  node bin/import-catalog.js"
Write-Host "  node bin/seed-catalog.js it"
Write-Host "  node bin/fill.js es --fast"
Write-Host "  powershell -File compile.ps1"
Write-Host "  node bin/export.js"
Write-Host ""

node bin/audit.js
