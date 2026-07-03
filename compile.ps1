# Compile all .po files listed in config.json → .mo (+ domain-locale copies).
$ErrorActionPreference = 'Stop'
$here = $PSScriptRoot
$configPath = Join-Path $here 'config.json'
if (-not (Test-Path $configPath)) {
  Write-Error 'config.json missing. Run: powershell -File setup.ps1'
}
$cfg = Get-Content $configPath -Raw | ConvertFrom-Json
$langDir = Join-Path (Resolve-Path (Join-Path $here $cfg.projectRoot)) $cfg.languagesDir
$domain = $cfg.textDomain

foreach ($lang in $cfg.languages) {
  $po = Join-Path $langDir $lang.poFile
  if (-not $po) { $po = Join-Path $langDir "$($lang.locale).po" }
  if (-not (Test-Path $po)) {
    Write-Warning "Skip missing: $po"
    continue
  }
  $mo = Join-Path $langDir "$($lang.locale).mo"
  npx --yes po2mo $po $mo
  $domainMo = Join-Path $langDir "$domain-$($lang.locale).mo"
  Copy-Item $mo $domainMo -Force
  Write-Host "OK $($lang.locale).mo + $domain-$($lang.locale).mo"
}
