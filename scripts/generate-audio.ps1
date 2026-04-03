param(
  [Parameter(Mandatory = $true)]
  [string]$OutputPath,

  [Parameter(Mandatory = $true)]
  [string]$Text,

  [string]$Voice = "",

  [int]$Rate = 0
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Speech

$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer

try {
  if ($Voice) {
    $synth.SelectVoice($Voice)
  }

  $synth.Rate = [Math]::Max(-10, [Math]::Min(10, $Rate))
  $synth.SetOutputToWaveFile($OutputPath)
  $synth.Speak($Text)
}
finally {
  if ($null -ne $synth) {
    $synth.Dispose()
  }
}
