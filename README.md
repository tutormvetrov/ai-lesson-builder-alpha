# AI Lesson Builder

Local teacher-facing lesson generator with:
- protected teacher sign-in
- local Ollama generation with fallback
- editable lesson drafts and audio preview
- SQLite history with automatic retention cleanup
- Windows background-start scripts for predictable boot

## Quick Start
1. Run `npm run install:local`
2. Start the app with `npm start` or `npm run start:background`
3. Open `http://localhost:3000`
4. On first run, create the first teacher account in the browser

## Local Ops
- `npm start`
  Runs the app in the foreground.
- `npm run start:background`
  Starts the app in the background and starts Ollama if needed.
- `npm run stop:background`
  Stops the background app processes started by the script.
- `npm run install:startup-task`
  Registers a Windows logon task so the app boots in the background automatically.

## Environment
Copy `backend/.env.example` to `backend/.env.local` and adjust values as needed.

Key settings:
- `LESSON_GENERATION_MODE`
- `OLLAMA_MODEL`
- `OLLAMA_TIMEOUT_MS`
- `OLLAMA_RETRY_COUNT`
- `RETENTION_DAYS`
- `AUTH_SESSION_DAYS`
- rate limit settings under `*_RATE_LIMIT_*`

## Privacy
The app is local-only by design.
- teacher accounts are stored in local SQLite
- lesson drafts are stored in local SQLite
- generated WAV files are stored in `backend/generated-audio`
- old lessons and audio are removed automatically based on `RETENTION_DAYS`

See [PRIVACY.md](/d:/Claude%20local%20sessions/Session%205/ai-lesson-builder/docs/PRIVACY.md).
