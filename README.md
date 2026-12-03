<div align="center">

<img src="showcase/tauri/src-tauri/icons/128x128@2x.png" width="120" alt="Maya logo">

# Maya

**Your Voice-First AI Desktop Companion — Just Say `"Maya"`.**

A native desktop AI assistant with full-duplex live voice calls, real-time screen share & on-screen visual annotations, desktop automation, Bangla/Banglish/English fluency, 1-command routines, and a private Telegram remote — powered by your free Google AI Studio key (or Claude, ChatGPT, Groq, and local Ollama models).

<p>
  <a href="https://github.com/maruf-ahamed-fardin/Maya/actions/workflows/ci.yml">
    <img alt="CI Status" src="https://github.com/maruf-ahamed-fardin/Maya/actions/workflows/ci.yml/badge.svg">
  </a>
  <a href="https://github.com/maruf-ahamed-fardin/Maya/releases/latest">
    <img alt="Latest Release" src="https://img.shields.io/github/v/release/maruf-ahamed-fardin/Maya?style=flat-square&color=1f883d&label=Download">
  </a>
  <img alt="Platforms" src="https://img.shields.io/badge/Platforms-Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-2563eb?style=flat-square">
  <img alt="Languages" src="https://img.shields.io/badge/Languages-Bangla%20%C2%B7%20Banglish%20%C2%B7%20English-0ea5e9?style=flat-square">
  <a href="LICENSE">
    <img alt="License" src="https://img.shields.io/badge/License-AGPL--3.0-0969da?style=flat-square">
  </a>
</p>

<p>
  <a href="#download--install"><strong>Download</strong></a> ·
  <a href="#key-capabilities"><strong>Features</strong></a> ·
  <a href="#shortcuts--voice-commands"><strong>Shortcuts</strong></a> ·
  <a href="#architecture"><strong>Architecture</strong></a> ·
  <a href="#build-from-source"><strong>Build from Source</strong></a> ·
  <a href="#security--privacy"><strong>Security</strong></a>
</p>

</div>

---

## Download & Install

<p align="center">
  <a href="https://github.com/maruf-ahamed-fardin/Maya/releases/latest">
    <img alt="Download Latest Release" src="https://img.shields.io/badge/%E2%AC%87%EF%B8%8F%20Download%20Maya%20Latest%20Release-GitHub%20Releases-1f883d?style=for-the-badge">
  </a>
</p>

> Prefer a specific build or draft pre-release? Browse all versions on [GitHub Releases](https://github.com/maruf-ahamed-fardin/Maya/releases).

### Desktop Installers

| Operating System | Recommended File | Notes | Download |
| :--- | :--- | :--- | :--- |
| **Windows 10 / 11 (x64)** | `Maya_<version>_x64-setup.exe` | NSIS installer + Win32 / UIA / OCR hands | [Latest Release](https://github.com/maruf-ahamed-fardin/Maya/releases/latest) |
| **macOS (Apple Silicon & Intel)** | `Maya_<version>_aarch64.dmg` / `Maya_<version>_x64.dmg` | Native Swift voice & Accessibility helpers | [Latest Release](https://github.com/maruf-ahamed-fardin/Maya/releases/latest) |
| **Linux (Beta, x86_64)** | `.AppImage` / `.deb` / `.rpm` | Built for Ubuntu 24.04+ (`glibc 2.38+`), Hyprland & X11 | [Latest Release](https://github.com/maruf-ahamed-fardin/Maya/releases/latest) |

### One-Line Terminal Installers

**Windows (PowerShell):**

```powershell
irm https://raw.githubusercontent.com/maruf-ahamed-fardin/Maya/main/get.ps1 | iex
```

**macOS & Linux (Bash):**

```bash
curl -fsSL https://raw.githubusercontent.com/maruf-ahamed-fardin/Maya/main/get.sh | bash
```

### 30-Second Free Setup

1. Install and open **Maya** (`Maya` launches to the system tray / menu bar with zero paid subscription required).
2. Create a free API key at [Google AI Studio](https://aistudio.google.com/apikey) and paste it in **Settings → Model**.
3. Press **`Ctrl + Alt`** once to start a full-duplex **Live Call** (or say `"Maya ..."` / `"Hey Maya ..."` hands-free).
4. **1-Click Signed Auto-Updates:** Full releases update in-place directly from Maya's tray menu via **Install Update and Restart**.
5. **Instant Live Updates (No `.exe` Download):** UI (`panel/`, `roamies/`, `onboarding/`) and AI sidecar updates sync in seconds without downloading or reinstalling the full `.exe`:
   - From local repo: `.\scripts\update-live.ps1`
   - From GitHub (lightweight live bundle, no `.exe`): `.\scripts\update-live.ps1 -Remote`

---

## Key Capabilities

### True Jarvis Live Call & Real-Time Screen Vision

- **Full-Duplex Audio-to-Audio Live Call:** Single-press `Ctrl + Alt` toggles Gemini Live WebSocket calls (`BidiGenerateContent`) with `40 ms` PCM capture chunks, `200 ms` end-of-speech VAD, instant barge-in interruption, and automatic Bluetooth HFP bypass so wireless earbuds stay on crisp Stereo A2DP without call-mode lag.
- **Native Live Screen Share (`realtimeInput.video`):** Toggle **Share** on the floating `● LIVE CALL` pill to stream compressed active-screen JPEG frames (`768px`, ~1.2 s interval + instant speech-onset capture) directly into Gemini Live for sub-second visual Q&A, while desktop clicks/typing/drawing hand off cleanly to `run_desktop_task`.
- **Live Call Controls & Neural Sphere UI:** Floating call pill includes **Mute**, **Share**, toggleable **Live Captions** (`#maya-call-captions`), global **`Ctrl + Shift + X`** close, voice hang-up (`"end call"` / `"call bondho koro"`), and real-time audio-reactive pulse on Maya's orbital sphere.
- **Early-Window Local Voiceprint Lock:** Zero-dependency 68-dim MFCC + F0 pitch speaker verification (~3 ms local CPU) enrolls your voice in 8 seconds and ignores background voices during Live Call.

### Bangla, Banglish & English Mastery

- **Multilingual Understanding & Speech:** Speaks and understands natural **Bangla (বাংলা)**, **Banglish**, and **English** across voice and text with native Bangla danda (`।`) sentence streaming.
- **Dual Wake-Word Engine:** Responds hands-free to standalone `"Maya ..."` at sentence start as well as `"Hey Maya ..."` / `"Hi Maya ..."`.
- **Optional Groq Whisper Large-v3-Turbo STT (~250 ms):** Plug in a free Groq API key under **Listening → Speech-to-Text** for highly accurate Bangla & Banglish Push-to-Talk and Wake-word transcription, with automatic fallback to local **NVIDIA Parakeet TDT** offline.

### Instant Daily Productivity & Personal OS Automation

- **Smart Selection Helper (`Ctrl + Shift + E`):** Highlight any error, code snippet, or paragraph in any app and trigger Maya — copies and restores your clipboard cleanly with zero screenshot overhead (`"eta fix koro"`, `"Bangla te bujhao"`, `"translate"`).
- **1-Command Routines (`Maya/Data/routines.json`):** Built-in **Coding Mode**, **Study Mode**, and **Morning Brief** plus user-customizable multi-step modes (app launches, URLs, Focus timer blocks, Tutor toggle), every launch target checked by `safety.mjs`.
- **Interactive Coding & Study Tutor Mode:** Toggle Socratic Tutor Mode (or say `"hint dao"` / `"direct answer diyo na"`) — Maya circles exact bug lines or formulas on screen with `draw` (`ring`, `frame`, `label`, `point`) and guides you with progressive hints instead of dumping full solutions.
- **Free-Tier Gemini Quota Shield:** Per-model `429` tracking prevents banning the entire provider on single-model RPM hits, automatically rotating across free Gemini tiers (`gemini-3.1-flash-lite` → `gemini-2.5-flash-lite` → `gemini-2.5-flash` → `gemini-3.8-flash`) plus optional Groq / OpenRouter / Ollama backups.

### Connected Ecosystem, Second Brain & Mobile Remote

- **1-Click MCP Presets:** Pre-wired guided setup cards under **Abilities → Connections** for **GitHub**, **Notion**, **Gmail**, **Google Calendar**, and **Obsidian / Notes** with encrypted credential storage.
- **Free Private Telegram Bot Bridge:** Zero-hosting-cost local long-polling Telegram bot locked exclusively to your paired chat ID (`/pair <CODE>` 10-minute handshake, rate-limited at 12 req/min, read-only & reminder safe commands: `/status`, `/list`, `/remind`, `/brain`, `/agents`).
- **Second Brain Memory & On-Screen Canvas:** Connects a local Markdown/Obsidian vault (`AGENTS.md`, `_context/`, read-only `_raw/`, `.agents/skills/`) and renders live diagrams, charts, math breakdowns, timelines, maps, and interactive quizzes right over your desktop.

---

## Shortcuts & Voice Commands

| Action | Windows | macOS / Linux |
| :--- | :--- | :--- |
| Wake Maya hands-free | Say `"Maya ..."` or `"Hey Maya ..."` | Say `"Maya ..."` or `"Hey Maya ..."` |
| Live Call ON / OFF *(or Hold-to-Talk)* | `Ctrl + Alt` | `Control + Option` (`⌃⌥`) |
| End active Live Call globally | `Ctrl + Shift + X` or `"end call"` / `"call bondho koro"` | `Ctrl + Shift + X` or `"end call"` |
| Smart Selection Helper *(selected text/code)* | `Ctrl + Shift + E` | `Control + Option + E` |
| Type to Maya beside cursor | Tap `Ctrl + Shift` | Tap `Option + Command` (`⌥⌘`) |
| Ask about a screen area | `Ctrl + Shift + A` | `Control + Option + A` |
| Show / Hide Maya overlay | `Ctrl + Shift + S` | `Control + Option + S` |
| Open reminders & tasks list | `Ctrl + Shift + L` | `Control + Option + L` |
| Stop active reply / Hide overlay | `Esc` | `Esc` |

---

## Architecture

```mermaid
flowchart LR
    User["Voice · Screen · Hotkeys · Telegram"] --> Shell["Tauri 2 Rust Shell (src-tauri)"]
    Shell --> Voice["Voice Helper (maya-voice: Parakeet + 40ms PCM + Ink)"]
    Shell --> Hands["Hands Helper (maya-hands: Win32/UIA/OCR · Swift · Hyprland)"]
    Shell --> Sidecar["Node.js Agent Sidecar (sidekick.mjs)"]
    Sidecar --> Cloud["Gemini Live · Gemini Flash · Groq STT · MCP · Telegram Bot"]
    Sidecar --> Safety["safety.mjs + secrets.mjs (DPAPI / Keychain / Keyring)"]
    Sidecar --> UI["Desktop Overlay (roamies/) & Settings Panel (panel/)"]
```

### Repository Layout

| Path | Purpose |
| :--- | :--- |
| `showcase/tauri/src-tauri/` | Tauri 2 Rust shell, global hotkeys, updater, Windows voice/hands helpers, macOS Swift & Linux Hyprland helpers |
| `showcase/tauri/sidecar/` | Node 22 AI agent runtime (`sidekick.mjs`), Gemini Live (`geminilive.mjs`), Groq STT (`stt.mjs`), routines (`routines.mjs`), MCP (`mcp.mjs`), Telegram (`telegram.mjs`), safety & tests |
| `showcase/roamies/` | Transparent desktop overlay, Maya orbital neural sphere (`jarvis.js`, `agent.js`), live drawings (`ink.js`), Live Call HUD & captions (`host.js`) |
| `showcase/panel/` | Desktop settings panel UI (`panel.js`, `panel.css`) |
| `docs/` | Windows quickstart (`QUICKSTART_WINDOWS.md`), upstream sync guide, and starter settings templates |

---

## Build from Source

Requires **Node.js 22+**, **Rust toolchain**, and [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) (on Windows, run `./build.sh` inside Git Bash with Visual Studio Build Tools + Windows SDK installed):

```bash
git clone https://github.com/maruf-ahamed-fardin/Maya.git
cd Maya/showcase/tauri
(cd sidecar && npm ci && npm test)
./build.sh dev    # debug build + bundled sidecar
./build.sh        # release installer bundle
```

### Starter Configs & Docs

- Quick Windows Setup: [docs/QUICKSTART_WINDOWS.md](docs/QUICKSTART_WINDOWS.md)
- Free Gemini Starter Config: [docs/settings.gemini.example.json](docs/settings.gemini.example.json) (copy into `%USERPROFILE%\Maya\Data\settings.json` or `~/Maya/Data/settings.json`)
- Local Model Starter Config: [docs/settings.local.example.json](docs/settings.local.example.json)
- Development Roadmap & Upstream Sync: [plan.md](plan.md) · [docs/UPSTREAM_SYNC.md](docs/UPSTREAM_SYNC.md)

---

## Security & Privacy

- **Read-Only by Default:** `allowActions: false` out of the box — Maya asks permission before editing files, running shell commands, connecting MCP servers, or triggering destructive actions (`delete`, `send`, `pay`).
- **Central Safety Enforcement:** Every file/URL/command/routine/MCP action is checked in `safety.mjs`, plus `HANDS_OFF` app blocks in native helpers prevent typing or clicking inside terminals, password managers, or sensitive system tools.
- **OS-Encrypted Secrets & Log Redaction:** API keys, Groq keys, MCP tokens, sync passphrases, and Telegram bot tokens live exclusively in Windows DPAPI, macOS Keychain, or Linux keyring (`secrets.mjs`) and are scrubbed automatically by `diagnostics.mjs`.
- **Private Remote Boundary:** Telegram remote polling ignores all unauthenticated chats, enforces single-chat `/pair` locking + rate limiting, and never executes OS commands remotely.
- **Zero Telemetry:** Conversations and context go only to the AI provider or local server you configure ([PRIVACY.md](PRIVACY.md) · [SECURITY.md](SECURITY.md)).

---

## Credits & AGPL-3.0 Attribution

- **Based on:** [Roamies](https://github.com/KenKaiii/Roamies) by **Ken Kai**
- **Agent Framework:** [gg-framework](https://github.com/KenKaiii/gg-framework) (`@kenkaiiii/gg-agent`, `gg-ai`, `gg-core`, `ggcoder`) by **Ken Kai**
- **Modified by:** **Maruf Ahamed Fardin** (2026-11-30 – 2026-12-03) — rebranded to **Maya**, added standalone `"Maya"` & `"Hey Maya"` dual wake-word engine, Bangla/English/Banglish bilingual voice & prompt pipelines, full-duplex Live Call with screen share & MFCC voiceprint lock, Groq Whisper STT, Smart Selection Helper, Quota Shield, 1-command routines, Socratic Tutor Mode, 1-click MCP presets, signed auto-updater, Second Brain integration, and private Telegram bot bridge.
- **License:** [GNU AGPL-3.0](LICENSE) — all modifications remain open-source under AGPL-3.0.
- **Third-Party Licenses:** [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
