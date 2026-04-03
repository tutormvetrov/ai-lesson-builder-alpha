# AGENTS.md

Project overview
This repository is an AI lesson builder for EdTech use. The goal is to generate structured lessons, exercises, and high-quality audio from user inputs such as topic, level, and learning objective.

General rules
- Read relevant files before making changes.
- Prefer small, focused changes over broad rewrites.
- Keep the architecture modular and easy to extend.
- Preserve clarity over cleverness.
- Add or update tests for important logic changes.
- Call out assumptions and risks explicitly.

Working style
- For non-trivial tasks, make a short plan before coding.
- Separate frontend concerns from backend concerns.
- Keep generation logic, TTS logic, and UI logic distinct.
- Prefer reusable content templates and typed contracts.
- When touching API contracts, update shared types or schemas.

Product focus
- This is an EdTech product for lesson creation.
- Prioritize teacher usefulness over flashy UI.
- Prefer workflows that save teacher time.
- Audio generation should sound natural and be easy to preview.
