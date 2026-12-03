# Maya — 20-Step Build Plan (Based on Ken Kai's Roamies & gg-framework)

- **Branch:** `feat/maya-roamies`
- **Upstream Base:** `https://github.com/KenKaiii/Roamies.git` (AGPL-3.0)
- **Origin Repo:** `https://github.com/maruf-ahamed-fardin/Maya.git`
- **Core Requirements:**
  - App & Assistant Name: **Maya**
  - Wake Word: Both standalone **`"Maya ..."`** (at sentence start) AND **`"Hey Maya ..."` / `"Hi Maya ..."`**
  - Languages: **Bangla + English + Banglish** (fluent understanding & natural responses)
  - Default AI Provider: **Google AI Studio (Free Gemini API Key)** — supporting Gemini Live (speech-to-speech) & Classic Mode (Gemini Flash + local Parakeet STT + Gemini TTS)

---

## Live Progress Tracker

### Phase 1: Setup, Upstream Repo & Baseline (Steps 1–3)
- [~] **Step 1:** Windows Dev Environment & Toolchain Verify (Node v24.11.1, Git Bash, Rust 1.100.1 `msvc` + `gnu` installed; VS 2022 BuildTools is missing Windows 11 SDK due to prior canceled install — needed for local MSVC linking; GitHub Actions CI has full Windows SDK)
- [x] **Step 2:** Create `feat/maya-roamies` branch, connect `upstream` (`KenKaiii/Roamies`), and merge upstream base cleanly (`f8a8646`)
- [x] **Step 3:** Baseline Build & Test Verification (`sidecar` `npm ci` + all 70+ tests passing; fixed `skipallow.test.mjs` for native Windows PowerShell)

### Phase 2: Legal Compliance & Core App Identity (`Maya`) (Steps 4–7)
- [x] **Step 4:** AGPL-3.0 Compliance & Attribution (`LICENSE`, `README.md`, `PRIVACY.md`, `SECURITY.md`, `THIRD_PARTY_NOTICES.md`)
- [x] **Step 5:** Tauri Shell, App Name & Binary Rebrand (`tauri.conf.json`, `Cargo.toml`, `build.sh`, `src-tauri/src/`, `maya-node`, `maya-voice`, `maya-hands`)
- [x] **Step 6:** Dedicated Data Directory & Storage Namespace (`%USERPROFILE%\Maya\Data`, `datadir.mjs`, `store.mjs`, `secrets.mjs`, `mcp.mjs`, `sync.mjs`, `voicemodel.mjs`)
- [x] **Step 7:** Sidecar Internal Branding & OAuth Callback Pages (`rebrand.mjs`, `about.mjs`, `sidecar/package.json`, `MAYA_*` env vars, diagnostics logs)

### Phase 3: Maya Visual Look, Persona & UI (Steps 8–10)
- [x] **Step 8:** Custom Maya App Icons, Tray Icon & Trademark Cleanup (`scripts/generate-maya-icons.mjs`, 15 PNGs + multi-res `icon.ico`)
- [x] **Step 9:** Maya Glowing Orb & Desktop Overlay Theme (`Roamie.maya` orbital neural orb, `10-dither.js`, `desktop.html`, `host.js`)
- [x] **Step 10:** Maya Personality, Bangla/English/Banglish System Prompt, Greeting & UI Copy (`sidekick.mjs`, `gemini.mjs`, `lite.mjs`, `onboarding/`, `panel/`)

### Phase 4: "Maya" Wake Word & Voice-First Engine (Steps 11–14)
- [x] **Step 11:** Sidecar Default Wake Name (`Maya`), Voice-First Defaults (`wakeWord: true`, `replies: 'voice'`, `tts: 'gemini'`) & Bangla/Banglish Live Conversation (`wakename.mjs`, `live.mjs`)
- [x] **Step 12:** Windows/Linux Wake Engine Upgrade (`voice-win/src/wake.rs`, `main.rs`) — dual-trigger standalone `"Maya ..."` + `"Hey Maya / Hi Maya / Okay Maya"`, phonetic variants (`maiya`/`mya`), and anti-false-positive guards
- [x] **Step 13:** Live Mode Wake Integration & macOS `voice/main.swift` Wake Sync (`WakeWord` dual-trigger parity)
- [x] **Step 14:** Local Parakeet STT Model Path (`%LOCALAPPDATA%\Maya\models`) & Hands-Free Mic Silence Tuning (`WAKE_PAUSE = 0.55s`, `WAKE_COOLDOWN = 1.2s`)

### Phase 5: Power Features, Second Brain & Safety (Steps 15–17)
- [x] **Step 15:** Second Brain / Personal Notes Folder Integration (`secondbrain.mjs`, `AGENTS.md`, `_context/`, read-only `_raw/`, `.agents/skills/`, wired into `tools.mjs` & `sidekick.mjs`)
- [x] **Step 16:** Security & Safety Guardrails Audit (`safety.mjs` protecting `Maya/Data`, `Maya/Skills`, `secrets.json`, read-only `_raw/`, `HANDS_OFF` apps)
- [x] **Step 17:** Free Google AI Studio Starter Configs (`docs/settings.gemini.example.json`, `docs/settings.local.example.json`, `docs/QUICKSTART_WINDOWS.md` + validation test)

### Phase 6: Testing, Windows Build & Release (Steps 18–20)
- [x] **Step 18:** Full Automated Test Suite — **All 76+ JS sidecar tests (`npm test`), `esbuild` + `rebrand.mjs` bundle, Rust `wake.rs` (40+ `"Maya"`/`"Hey Maya"`/false-positive tests), `hands-win/src/logic.rs` tests, `maya-hands` `cargo check --tests --locked`, and all 3 `Cargo.lock` `--locked` checks PASSED**
- [x] **Step 19:** Full Release Build via GitHub Actions — CI #14/#15/#16 green on Windows, macOS and Linux; Release #12 built and uploaded `Maya_0.1.0_x64-setup.exe` (50.3 MB, installer smoke test passed), `Maya_0.1.0_amd64.AppImage`, `.deb` and `.rpm` to the `Maya v0.1.0` draft. macOS `.dmg` needs one more Release run on `main` (unsigned-notarization fix `255561b` landed after Release #12 started).
- [x] **Step 20:** Installer Scripts (`get.ps1`, `get.sh`), GitHub Actions CI/Release Workflows (`.github/workflows/ci.yml`, `release.yml`, inline script check 2/2 OK) & Upstream Sync Guide (`docs/UPSTREAM_SYNC.md`)

### Phase 7: Free 3-Level Voice Latency Optimization (Sub-Second Voice + Zero Quota Burn)
- [x] **Level 1 (Defaults & Live Config):** Default model set to `gemini-3.1-flash-lite` with `efforts.default = 'off'`, `geminiModel = 'gemini-3.8-flash-lite-tts'`, female voice `Sulafat`, `liveVoice: true`, `liveFast: true`, and system default mic (`mic: ""`) in live settings (`docs/settings.gemini.example.json`, `sidekick.mjs`).
- [x] **Level 2 (Voice Pipeline & Quota Protection):** Disabled Gemini background 34-beat synthesis (`warmDelay: -1` in `speaker.mjs`) while preserving cached `beatStore` loads; added Bangla danda (`।`) sentence streaming in `speech.mjs`; tightened silence/tail/wake timings in `voice-win/src/main.rs` (`PAUSE_ENDS = 0.85`, `TAIL = 0.15`, `READ_EVERY = 0.5`, `STALE_ENDS = 2.8`, `WAKE_PAUSE = 0.42`, `WAKE_COOLDOWN = 0.8`) and `voice/main.swift` (`pauseEnds = 0.85`, `wakePause = 0.8`, `tail = 0.15`).
- [x] **Level 3 (Instant Gemini Live WebSocket Voice):** Added `geminilive.mjs` (`GeminiLiveClient` over `BidiGenerateContent`, `gemini-2.5-flash-native-audio-preview-12-2025` / `gemini-3.8-live` fallback, pre-warmed socket, binary/text frame decoding, odd-byte PCM alignment, conservative `needsDesktopTool` routing) wired into `sidekick.mjs` and `panel/panel.js` (`Instant voice (Gemini Live)` toggle) with `test/geminilive.test.mjs`.
- [x] **Verification:** Full `npm test` (77+ test files), `./bundle.sh` (`dist/sidekick.mjs` & `dist/agentrun.mjs` syntax-checked), local Rust `wake.rs` + `logic.rs` tests, and `hands-win` `cargo check` all passed.

### Phase 8: Full-Duplex Audio-to-Audio Live Call, Non-Robotic Voice & Zero-Lag Voiceprint Lock
- [x] **Natural 24kHz Voice & Hidden 22s Thinking Fix:** Restored `GEMINI_PITCH = 1.0` (true native 24 kHz) and warm conversational pace in `gemini.mjs`; added `geminiNoThinkOptions` in `effort.mjs` (`thinkingLevel: 'MINIMAL'` on Gemini 3.x / `thinkingBudget: 0` on 2.5) passed via `providerOptions` in `sidekick.mjs`.
- [x] **Early-Window Local Voiceprint Engine (`voiceprint.mjs`):** Zero-dependency 68-dim zero-centered MFCC + Delta + F0 pitch + spectral speaker embedding (~3 ms CPU) with `StreamingVoiceGate` (verifies first ~640 ms mid-sentence, flushes live with ~0 ms end-of-utterance delay, drops unrecognized speakers) + `enrollVoiceprint` + `test/voiceprint.test.mjs`.
- [x] **Audio-to-Audio `GeminiLiveCall` (`geminilive.mjs`):** Full-duplex 16 kHz PCM in → 24 kHz PCM out over `BidiGenerateContent` with fast VAD (`silenceDurationMs: 450`), instant barge-in (`START_OF_ACTIVITY_INTERRUPTS`), input/output transcriptions, and `run_desktop_task` tool handoff back to Maya Agent.
- [x] **`Ctrl+Alt` ON/OFF Call Toggle & Raw PCM Streaming:** Added `Phase::Call`, `call_toggle_mode`, `call_mode`, and 80 ms 16 kHz `call_pcm` streaming to `voice-win/src/main.rs`, macOS `voice/main.swift`, `src-tauri/src/voice.rs`, and `src-tauri/src/main.rs`.
- [x] **Overlay Pill, Tray Menu & Settings UI:** Added clickable floating `LIVE CALL` pill with voiceprint match/ignore badge (`host.js`), tray & Home `Live Call` toggle, `Tap Ctrl+Alt for Live Call`, Bluetooth HFP mic warning, and 8s `Enroll my voice` + strictness controls (`panel.js`, `sidekick.mjs`).
- [x] **Verification:** All 78 sidecar test files (`npm test`), `esbuild` + `rebrand.mjs` bundle (`node --check`), and local Rust `wake.rs` + `logic.rs` tests passed.

### Phase 9: Sub-Second Live Call Latency, Screen Vision/Tasks, Voice Hang-Up & `Ctrl+Shift+X` Close
- [x] **Gemini Live Zero-Thinking, 40ms Streaming & 200ms VAD (`geminilive.mjs`, `voice-win`, `voice/main.swift`, `voice-out.js`, `sidekick.mjs`):** Added `liveThinkingConfig(model)` (`thinkingBudget: 0` on Gemini 2.5 Live / `thinkingLevel: 'MINIMAL'` on 3.x) with automatic safe retry fallback, tightened Live Call VAD to `prefixPaddingMs: 60`, `silenceDurationMs: 200`, cut Live Call PCM chunking to 40 ms (`640` samples), cut Live audio output cushion to 40 ms (`LIVE_LEAD`), tightened push-to-talk/wake timings (`PAUSE_ENDS: 0.65s`, `TAIL: 0.10s`, `READ_EVERY: 0.35s`, `WAKE_PAUSE: 0.35s`), and added automatic Bluetooth HFP default-mic bypass (`is_bt_hfp` in `audio.rs`) so headphones stay at zero-switch Stereo A2DP latency.
- [x] **Live Call Screen Vision & Desktop Task Handoff (`geminilive.mjs`, `sidekick.mjs`, `tools.mjs`):** Updated `liveSystemPrompt(includeTools: true)` and `DESKTOP_TASK_TOOL` so Live Call always invokes `run_desktop_task` for screen vision/tasks without interrupting Live Call audio; added Bangla/Banglish screen/task routing keywords; added Windows app display-name resolution (`resolveWinApp` in `tools.mjs`, fixing `"Google Chrome"` → `chrome`, `"VS Code"` → `code`, etc.).
- [x] **Pure Toggle `Ctrl+Alt`, Voice Hang-Up & Global `Ctrl+Shift+X` Close (`voice.rs`, `main.rs`, `voice-win/src/main.rs`, `voice/main.swift`, `geminilive.mjs`, `sidekick.mjs`, `host.js`, `panel.js`):** Stopped `call_toggle_mode` from falling into Hold-to-Talk (`Phase::Holding`) on casual >250 ms presses (plus silent-hold fallback in `sidekick.mjs` for older helpers); added instant voice hang-up (`wantsCallEnd`: `"end call"`, `"hang up"`, `"call bondho koro"`, `"কল বন্ধ করো"`); registered global `Ctrl+Shift+X` (`call_close`) while Live Call is active; and allowed clean single-event `Ctrl+Alt` ON/OFF toggle without double-toggling or mic thrashing.

- [x] **Live Call Pill Hide & 10s Task Speedup (`host.js`, `test/hostclick.test.mjs`, `sidekick.mjs`):** Fixed CSS inline `display: 'inline-flex'` overriding `[hidden]` so the top `● LIVE CALL` pill hides cleanly on `Ctrl+Shift+X` / `Ctrl+Alt` / voice hang-up; added live-task fast-execution directive in `sidekick.mjs` so Live Call `run_desktop_task` turns skip unrequested `draw` retry loops and `where` checks (cutting ~10.3s tasks to ~1.5–3s).

---

### Maya v2.0 — 5-Phase Feature Roadmap (Planned)

#### Phase A: Foundation — 1-Click Auto-Updater & Free-Tier Quota Shield (~1.5–2h)
- [x] **A1. 1-Click Signed Auto-Updater:** Generate official Tauri signing keypair (private key stored ONLY in GitHub Secret `TAURI_SIGNING_PRIVATE_KEY`), enable `createUpdaterArtifacts: true`, set `pubkey` + `endpoints` (GitHub Releases + `updates` branch fallback) in `tauri.conf.json`, bump app to `0.1.1`, and configure `release.yml` to auto-publish on `v*` tag pushes.
- [x] **A2. Free-Tier Gemini Quota Shield:** Fix per-model `429 RESOURCE_EXHAUSTED` tracking in `limits.mjs` & `sidekick.mjs` (ban only the limited model, not the entire `gemini` provider), add automatic same-provider free Gemini rotation (`gemini-3.1-flash-lite` → `gemini-2.5-flash-lite` → `gemini-2.5-flash` → `gemini-3.8-flash`) + optional cross-provider backup (Groq/OpenRouter/Ollama) and always-visible limit status in Settings.

#### Phase B: True Jarvis Live Call — Real-Time Screen Share & Live UI (~2.5–3h)
- [x] **B1. Native Live Screen Share (`realtimeInput.video`):** Add an Eye/Share toggle on the `● LIVE CALL` pill that streams lightweight compressed JPEG frames of the active window directly over Gemini Live WebSocket (~1 fps or on speech onset) for sub-second visual answers without waiting for a separate Agent round-trip.
- [x] **B2. Live Call Polish UI:** Add Mute Mic button on the floating pill, optional toggleable mini live-caption bubble (for code/URLs/commands), and real-time audio-reactive pulse/glow on the Maya neural sphere.

#### Phase C: Bangla Mastery & Instant Daily Speed (~1.5–2h)
- [ ] **C1. Free Groq Whisper Large-v3-Turbo STT (Optional):** Add optional ultra-fast (~250 ms) cloud STT for Push-to-Talk & Wake Word turns so Bangla & Banglish transcription outside Live Call is 100% accurate.
- [ ] **C2. Smart Selection Helper:** Global shortcut / voice trigger that reads currently selected text/error from clipboard without taking a full screenshot (*"eta fix koro / Bangla te bujhao / translate koro"*).

#### Phase D: Personal OS Automation (~2h)
- [ ] **D1. 1-Command Routines / Modes:** User-configurable routines in `Maya/Data/routines.json` (*"Coding mode"*, *"Study mode"*, *"Morning brief"*) that chain app launches, Focus timer blocks, and briefing actions in one spoken phrase.
- [ ] **D2. Interactive Coding / Study Tutor Mode:** Socratic mode using Maya's `draw` annotations to circle exact bug lines or problem areas on screen and give progressive hints instead of dumping full answers.

#### Phase E: Connected Ecosystem & Mobile Remote (~3–4h)
- [ ] **E1. 1-Click MCP Presets:** Pre-wired Settings cards for Gmail, Google Calendar, GitHub, and Notion/Obsidian over Maya's existing MCP runtime.
- [ ] **E2. Free Private Telegram Bot Bridge:** Optional local long-polling Telegram bot inside `sidekick.mjs` locked strictly to the user's `allowedChatId` for remote reminders, Second Brain lookups, and background agent checks from phone.

---

## Commit Log & Notes
- Initial branch `feat/maya-roamies` created from `main` (`5a411c2`).
- Every completed step updates this file and creates an atomic git commit.
