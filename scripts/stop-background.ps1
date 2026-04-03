param(
  [string]$ProjectRoot = ""
)

$ErrorActionPreference = "Stop"

if (-not $ProjectRoot) {
  $ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
}

$runRoot = Join-Path $ProjectRoot "backend\\run"
$appPidFile = Join-Path $runRoot "app.pid"
$ollamaPidFile = Join-Path $runRoot "ollama.pid"

foreach ($pidFile in @($appPidFile, $ollamaPidFile)) {
  if (-not (Test-Path $pidFile)) {
    continue
  }

  $pidValue = Get-Content -Path $pidFile -ErrorAction SilentlyContinue

  if ($pidValue) {
    try {
      Stop-Process -Id ([int]$pidValue) -Force -ErrorAction Stop
    }
    catch {
    }
  }

  Remove-Item -Path $pidFile -Force -ErrorAction SilentlyContinue
}

Write-Output "Background app processes stopped."
