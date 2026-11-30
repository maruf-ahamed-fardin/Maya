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

---

## Commit Log & Notes
- Initial branch `feat/maya-roamies` created from `main` (`5a411c2`).
- Every completed step updates this file and creates an atomic git commit.
