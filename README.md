<div align="center">

<img src="showcase/tauri/src-tauri/icons/128x128@2x.png" width="128" alt="Maya icon">

<h1>Maya</h1>

<p><strong>Talk to your computer — just say "Maya".</strong></p>

<p>A voice-first AI desktop companion that sees your screen, draws to explain, clicks & controls apps, connects to your second brain, and speaks Bangla, English & Banglish — powered by your free Google AI Studio key (or Claude, ChatGPT & local models).</p>

<p>
<img alt="Platforms" src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-desktop-1f883d?style=flat-square">
<img alt="Models" src="https://img.shields.io/badge/Gemini%20(Free)%20%C2%B7%20Claude%20%C2%B7%20ChatGPT%20%C2%B7%20Local-models-8b5cf6?style=flat-square">
<img alt="Languages" src="https://img.shields.io/badge/Bangla%20%C2%B7%20English%20%C2%B7%20Banglish-bilingual-0ea5e9?style=flat-square">
<img alt="License" src="https://img.shields.io/badge/License-AGPL--3.0-0969da?style=flat-square">
</p>

</div>

## What Maya Does

- **Just say "Maya":** Say `"Maya, open Chrome"` or `"Hey Maya, what's on my screen?"` to wake Maya hands-free and start a live voice conversation (or hold `Ctrl+Alt` to talk, tap `Ctrl+Shift` to type).
- **Bangla, English & Banglish:** Understands and replies naturally in Bangla (বাংলা), Banglish, and English.
- **Free Google AI Studio Ready:** Uses one free [Google AI Studio API key](https://aistudio.google.com/apikey) for both the AI brain (Gemini Flash) and spoken voice replies (Gemini TTS). Also supports Claude, ChatGPT, Ollama, LM Studio, Fish Audio, and VoiceStudio.
- **Sees & Draws on Your Screen:** Rings exact buttons to click, walks you through apps step-by-step, and sketches diagrams, graphs, timelines, math, maps, and 3D models right on your desktop.
- **Controls Apps & Tools Safely:** Opens apps, reads windows via Windows UI Automation & OCR, writes files, runs commands, connects MCP servers, schedules jobs, and spawns background subagents — all guarded by strict safety rules (`allowActions: false` by default).
- **Second Brain Memory:** Connect your local notes folder (`AGENTS.md`, `_context/`, read-only `_raw/`, `_research/`, `.agents/skills/`) so Maya remembers your personal context and rules.

## Shortcuts (Windows)

| Action | Shortcut |
| ------ | -------- |
| Wake hands-free | Say `"Maya ..."` or `"Hey Maya ..."` |
| Push-to-talk / Hands-free tap | `Ctrl + Alt` |
| Type to Maya | Tap `Ctrl + Shift` |
| Show / Hide Maya | `Ctrl + Shift + S` |
| Ask about a screen area | `Ctrl + Shift + A` |
| Show reminders list | `Ctrl + Shift + L` |
| Stop reply / End live conversation | `Esc` |

## Build from Source

Requires Rust, Node.js 22+, and [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) (on Windows, run `./build.sh` in Git Bash):

```bash
git clone https://github.com/maruf-ahamed-fardin/Maya.git
cd Maya/showcase/tauri
(cd sidecar && npm ci && npm test)
./build.sh dev    # debug build
./build.sh        # release installer
```

## Starter Configs

Copy [docs/settings.gemini.example.json](docs/settings.gemini.example.json) into `%USERPROFILE%\Maya\Data\settings.json` (or `~/Maya/Data/settings.json`) and add your free Gemini key in Maya's Model settings.

## Safety & Privacy

- `allowActions: false` by default — Maya asks before modifying files, running mutating commands, or clicking destructive buttons (delete, pay, send, sign out).
- Secrets (`.ssh`, `.env`, cookies, keychains), `~/Maya/Data`, `~/Maya/Skills`, and your second brain's `_raw/` folder are strictly protected.
- Zero telemetry — your data goes only to the AI provider you choose ([PRIVACY.md](PRIVACY.md)).

---

## Credits & AGPL-3.0 Attribution

- **Based on:** [Roamies](https://github.com/KenKaiii/Roamies) by **Ken Kai**
- **Agent Framework:** [gg-framework](https://github.com/KenKaiii/gg-framework) (`@kenkaiiii/gg-agent`, `gg-ai`, `gg-core`, `ggcoder`) by **Ken Kai**
- **Modified by:** Maruf Ahamed Fardin, 2026-11-30 — rebranded to **Maya**, added standalone `"Maya"` & `"Hey Maya"` dual wake-word trigger, Bangla/English/Banglish bilingual support, free Google AI Studio Gemini defaults, Maya theme & persona, and Second Brain integration.
- **License:** [GNU AGPL-3.0](LICENSE) — all modifications remain open-source under AGPL-3.0.
- **Third-Party Licenses:** [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
