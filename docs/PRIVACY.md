# Privacy And Retention

## Local Storage
- Teacher accounts are stored in the local SQLite database.
- Lesson drafts and history are stored in the local SQLite database.
- Generated audio files are stored in `backend/generated-audio`.

## Retention
- The retention window is controlled by `RETENTION_DAYS`.
- On startup, the app removes lesson history entries older than the retention window.
- When old history entries are removed, linked generated audio files are removed too.

## Access
- Protected API routes require a teacher session.
- Sessions are stored in local SQLite and issued via an `HttpOnly` cookie.
- The default UI exposes first-run account bootstrap in the browser.

## Scope
- This is a local single-install deployment model.
- Data is intended to stay on the teacher's machine unless the machine itself is shared or backed up elsewhere.
