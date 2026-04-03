param(
  [string]$ProjectRoot = "",
  [int]$Port = 3000
)

$ErrorActionPreference = "Stop"

if (-not $ProjectRoot) {
  $ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
}

$runRoot = Join-Path $ProjectRoot "backend\\run"
$appOutLog = Join-Path $runRoot "app.out.log"
$appErrLog = Join-Path $runRoot "app.err.log"
$ollamaOutLog = Join-Path $runRoot "ollama.out.log"
$ollamaErrLog = Join-Path $runRoot "ollama.err.log"
$appPidFile = Join-Path $runRoot "app.pid"
$ollamaPidFile = Join-Path $runRoot "ollama.pid"

New-Item -ItemType Directory -Force -Path $runRoot | Out-Null

$env:PORT = [string]$Port

if (-not (Get-NetTCPConnection -LocalPort 11434 -State Listen -ErrorAction SilentlyContinue)) {
  $ollamaCommand = Get-Command ollama -ErrorAction SilentlyContinue

  if ($ollamaCommand) {
    $ollamaProcess = Start-Process -FilePath $ollamaCommand.Source -ArgumentList "serve" -WorkingDirectory $ProjectRoot -RedirectStandardOutput $ollamaOutLog -RedirectStandardError $ollamaErrLog -PassThru -WindowStyle Hidden
    $ollamaProcess.Id | Set-Content -Path $ollamaPidFile
    Start-Sleep -Seconds 3
  }
}

if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
  Write-Output "AI Lesson Builder is already listening on port $Port."
  exit 0
}

$appProcess = Start-Process -FilePath "node" -ArgumentList "backend/src/server.ts" -WorkingDirectory $ProjectRoot -RedirectStandardOutput $appOutLog -RedirectStandardError $appErrLog -PassThru -WindowStyle Hidden
$appProcess.Id | Set-Content -Path $appPidFile

Write-Output "Background app started on http://localhost:$Port"
