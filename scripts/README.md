# Scripts

Operational scripts for the local Windows build.

- `install-local.ps1`
  Creates `backend/.env.local` from the example file and checks local prerequisites.
- `start-background.ps1`
  Starts the app in the background and writes PID/log files to `backend/run`.
- `stop-background.ps1`
  Stops background processes started by the background launcher.
- `install-startup-task.ps1`
  Registers a Windows Scheduled Task that launches the background app at logon.
- `generate-audio.ps1`
  Generates local WAV output with Windows SAPI.
- `list-audio-voices.ps1`
  Lists installed Windows speech voices.
