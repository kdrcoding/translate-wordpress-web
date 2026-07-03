# Optional cleanup — removes regeneratable temp files (safe after a successful fill).
$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$cfg = Get-Content (Join-Path $Root 'config.json') -Raw | ConvertFrom-Json
$stateDir = Join-Path $Root 'state'
if ($cfg.stateDir) { $stateDir = Join-Path $Root $cfg.stateDir }

$patterns = @(
  (Join-Path $stateDir 'progress-*.json'),
  (Join-Path $stateDir 'failed-*.json'),
  (Join-Path $stateDir 'untranslated-*.json'),
  (Join-Path $stateDir 'missing-msgids.json'),
  (Join-Path (Split-Path $Root -Parent) 'fill-*.log'),
  (Join-Path (Split-Path $Root -Parent) 'fill-progress-*.json'),
  (Join-Path (Split-Path $Root -Parent) 'fill-failed-*.json'),
  (Join-Path (Split-Path $Root -Parent) 'untranslated-*.json')
)

Write-Host "Removing regeneratable translation temp files...`n"
foreach ($pat in $patterns) {
  Get-Item $pat -ErrorAction SilentlyContinue | ForEach-Object {
    Remove-Item $_.FullName -Force
    Write-Host "  deleted $($_.Name)"
  }
}
Write-Host "`nKept: languages/*.po, languages/*.mo, catalog.json, config.json"
