param(
  [string]$ProjectRoot = "",
  [string]$TaskName = "AI Lesson Builder"
)

$ErrorActionPreference = "Stop"

if (-not $ProjectRoot) {
  $ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
}

$scriptPath = Join-Path $ProjectRoot "scripts\\start-background.ps1"
$action = New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-ExecutionPolicy Bypass -File `"$scriptPath`""
$trigger = New-ScheduledTaskTrigger -AtLogOn

Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Description "Start AI Lesson Builder in the background at logon." -Force | Out-Null

Write-Output "Scheduled task '$TaskName' created."
