param()

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Speech

$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer

try {
  $voices = $synth.GetInstalledVoices() | ForEach-Object {
    $info = $_.VoiceInfo
    [PSCustomObject]@{
      id = $info.Name
      name = $info.Name
    }
  }

  $voices | ConvertTo-Json -Depth 3
}
finally {
  if ($null -ne $synth) {
    $synth.Dispose()
  }
}
