param(
  [string]$ProjectRoot = "",
  [switch]$PullModel
)

$ErrorActionPreference = "Stop"

if (-not $ProjectRoot) {
  $ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
}

$envExample = Join-Path $ProjectRoot "backend\\.env.example"
$envLocal = Join-Path $ProjectRoot "backend\\.env.local"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw "Node.js is required but was not found in PATH."
}

if (-not (Get-Command ollama -ErrorAction SilentlyContinue)) {
  Write-Warning "Ollama was not found in PATH. Install it before using live local generation."
}

if (-not (Test-Path $envLocal)) {
  Copy-Item -Path $envExample -Destination $envLocal
  Write-Output "Created backend/.env.local from backend/.env.example"
}
else {
  Write-Output "backend/.env.local already exists. Leaving it unchanged."
}

if ($PullModel -and (Get-Command ollama -ErrorAction SilentlyContinue)) {
  $model = (Select-String -Path $envLocal -Pattern '^OLLAMA_MODEL=').Line.Split('=')[1]
  ollama pull $model
}

Write-Output "Local install complete. Next steps:"
Write-Output "1. Run npm install if you have not installed dependencies."
Write-Output "2. Open backend/.env.local and review retention/rate limit settings."
Write-Output "3. Start the app with npm run start:background or npm start."
Write-Output "4. Open http://localhost:3000 and create the first teacher account."
