# Security Policy

Maya reads your AI provider API keys and OAuth tokens from your machine (`~/.gg/auth.json` and the OS secret store) and runs a local agent that can take screenshots, read windows, and — only when explicitly enabled — click and type in apps, write files, and run commands.

## Reporting a Vulnerability

Please **do not open a public issue** for security vulnerabilities. Report privately through [GitHub Security Advisories](https://github.com/maruf-ahamed-fardin/Maya/security/advisories/new).

Include:

- what an attacker can do and what preconditions are needed
- steps to reproduce or a proof of concept
- affected version and operating system

## In Scope

- the agent sidecar and its tools (`safety.mjs`, file access, shell commands, screenshots, app control)
- the safety switches (`allowActions`, `skipAllow`, `_raw/` read-only enforcement, `HANDS_OFF` blocked apps)
- the Tauri shell and its IPC commands
- the Windows/Linux/macOS native helpers (`maya-voice`, `maya-hands`)
- memory, settings and session files in `~/Maya/Data/`

## Out of Scope

- an AI model performing an action you explicitly asked for or allowed in settings
- attacks requiring an already-compromised user account or machine
