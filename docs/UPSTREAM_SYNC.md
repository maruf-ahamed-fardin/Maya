# Syncing Maya with Upstream `KenKaiii/Roamies`

Maya is built directly on top of [`KenKaiii/Roamies`](https://github.com/KenKaiii/Roamies) (AGPL-3.0) while keeping internal JS namespaces (`window.Roamie`, `showcase/roamies/`) intact so future upstream upgrades stay smooth.

---

## 1. Pull Latest Upstream Commits

```bash
git remote -v
# origin   https://github.com/maruf-ahamed-fardin/Maya.git
# upstream https://github.com/KenKaiii/Roamies.git

git fetch upstream
git checkout -b sync/roamies-upstream
git merge upstream/main
```

---

## 2. Conflict Resolution Cheat Sheet

| Area | Files | What to Keep |
|---|---|---|
| **App Identity & Legal** | `README.md`, `PRIVACY.md`, `SECURITY.md`, `THIRD_PARTY_NOTICES.md`, `tauri.conf.json`, `Cargo.toml` | Keep Maya identity (`com.fardin.maya`, `maya-*` binaries) + AGPL-3.0 notices; merge any new third-party notices (always keep `Readex Pro`). |
| **Data Namespace (`~/Maya`)** | `datadir.mjs`, `store.mjs`, `secrets.mjs`, `mcp.mjs`, `sync.mjs`, `voicemodel.mjs` | Keep `Maya` / `MAYA_DATA_DIR` paths while pulling upstream bugfixes. |
| **Icons & Neural Orb** | `src-tauri/icons/*`, `scripts/generate-maya-icons.mjs`, `showcase/roamies/jarvis.js` (`Roamie.maya`), `10-dither.js` | Keep `Roamie.maya` orb & Maya icons as default. |
| **Persona & Bilingual Prompt** | `sidekick.mjs`, `gemini.mjs`, `lite.mjs`, `onboarding/`, `panel/` | Keep `maya` default look, Bangla/Banglish/English instructions, Gemini Flash + Gemini TTS defaults, and `secondBrain` config. |
| **Dual-Trigger Wake Word** | `wakename.mjs`, `live.mjs`, `voice-win/src/wake.rs`, `voice-win/src/main.rs`, `voice/main.swift` | Keep standalone `"Maya ..."` + `"Hey/Hi/Okay Maya ..."` dual triggers, Bangla/Banglish live triggers/goodbyes, and `WAKE_PAUSE = 0.55` / `WAKE_COOLDOWN = 1.2`. |
| **Second Brain & Safety** | `secondbrain.mjs`, `tools.mjs`, `safety.mjs` | Keep `fileDir` / `readOnly` `_raw/` wiring and `Maya/Data` + `Maya/Skills` write protection. |
| **OAuth Callback Rebrand** | `rebrand.mjs`, `bundle.sh` | If `@kenkaiiii/gg-ai` changes its callback HTML text, update `REBRAND` in `rebrand.mjs`. |

---

## 3. Verify After Merging

```bash
# 1. Reinstall sidecar deps if package-lock.json changed
npm --prefix showcase/tauri/sidecar ci

# 2. Run all sidecar unit & integration tests (75+ suites)
npm --prefix showcase/tauri/sidecar test

# 3. Validate workflow inline scripts
node .github/scripts/check-inline-node.mjs

# 4. Run Rust tests (requires Rust toolchain)
cargo test --locked --manifest-path showcase/tauri/src-tauri/Cargo.toml
cargo test --locked --manifest-path showcase/tauri/src-tauri/voice-win/Cargo.toml
cargo test --locked --manifest-path showcase/tauri/src-tauri/hands-win/Cargo.toml

# 5. Bundle & build release
cd showcase/tauri && ./build.sh release
```
