# Privacy

Effective date: 30 November 2026

Maya is an open-source desktop app, a modified version of [Roamies](https://github.com/KenKaiii/Roamies) by Ken Kai, licensed under [AGPL-3.0](LICENSE). This page says, in plain words, what data Maya handles and where it goes.

## The short version

- The developer runs no servers and collects nothing from you.
- There is no analytics or telemetry.
- Data leaves your computer only to services you choose to use, listed below.

## What leaves your computer, and where it goes

**The AI provider you connect** (Google AI Studio / Gemini, Anthropic via Claude Code, OpenAI/ChatGPT, or a local/custom provider) receives:

- your messages and the conversation so far
- a "live state" block: the date and time, your time zone, the name or title of the app and window in front, and the facts and commitments Maya has saved in memory
- screenshots or window text, when Maya looks at your screen to answer

**Google (Gemini TTS)** or **Fish Audio**, whichever you pick as the voice, receives the text of each reply to speak it, only if spoken replies are on. It uses your own key for that service (for Gemini, the same free Google AI Studio key used for the AI also powers Maya's voice unless you save a separate one).

**GitHub** is used to download a skill when you ask Maya to install one (the link you gave, or the page it found for it).

**Hugging Face** is used once, on Windows and Linux, to download the local speech model (NVIDIA Parakeet).

**Wikipedia** is used to fetch photos for photo cards, and websites' `favicon.ico` is fetched for source cards.

**Websites** that you or the agent open or fetch (for example with its `web_fetch` tool) receive the usual request a browser would send.

**Search engines**: when the agent searches the web (`web_search`) on a model from Anthropic, Anthropic runs the search. On other providers (including Gemini), search queries go to DuckDuckGo and, if it doesn't answer, to Brave, Bing or Google.

**Connected apps and services (MCP servers)**: only the ones you ask Maya to connect, and only after you say yes. Maya never sends your conversation, memory or files to them on its own.

Each provider's own privacy policy applies to what is sent to it.

## Speech, microphone and screen

- **Windows and Linux:** speech is turned into text locally on your computer using NVIDIA Parakeet ONNX.
- **macOS:** speech is turned into text on your Mac by Apple's on-device recognizer.
- **Wake word ("Maya" / "Hey Maya"):** when enabled, the microphone listens locally on your device for `"Maya"` or `"Hey Maya"`. Audio is transcribed strictly on your machine — nothing is sent to any AI provider until the wake phrase is heard.
- **Memory sync (off by default):** if you choose a sync folder, Maya writes your reminders, commitments and remembered facts to `Maya Sync/<random id>.json`, encrypted with AES-256-GCM using a key derived from your passphrase (stored in Windows DPAPI, macOS Keychain, or Linux Secret Service).
- The screen is captured only when Maya answers something about your screen, or when you mark an area. On Windows, Maya excludes its own overlay from screenshots (`WDA_EXCLUDEFROMCAPTURE`).

## What's stored on your computer

Everything lives in one **Maya** folder in your home folder (`~/Maya`, on Windows `%USERPROFILE%\Maya`) and stays on your computer:

| File or folder       | What's in it |
| -------------------- | ------------ |
| `Data/settings.json` | your settings |
| `Data/memory.json`   | facts Maya learned and your commitments |
| `Data/sessions/`     | conversations (the newest 60 are kept) |
| `Data/logs/`         | activity logs (kept 7 days; typed text redacted to length) and app logs (`sidekick.log`, `sidekick-voice.log`) |
| `Data/usage.jsonl`   | token counts and timings only, never content |
| `Data/jobs.json`     | your scheduled jobs |
| `Data/mcp.json`      | your MCP connections (keys stay in the OS secret store) |
| `Data/models/`       | the speech model on Linux (on Windows: `%LOCALAPPDATA%\Maya\models`) |
| `Skills/`            | learned or installed skills (`SKILL.md`) |
| `Agents/`            | files created by background agents |

Your AI sign-ins are stored in `~/.gg/auth.json` (on Windows, `%USERPROFILE%\.gg\auth.json`), shared with GG Coder. Your Gemini voice key, Fish Audio key, and MCP connection keys are encrypted with Windows DPAPI, macOS Keychain, or Linux Secret Service.

**Save Diagnostics** writes one redacted `maya-diagnostics-….log` file to your Downloads folder only when you request it. Nothing is uploaded automatically.

## Questions

Open an issue at [github.com/maruf-ahamed-fardin/Maya/issues](https://github.com/maruf-ahamed-fardin/Maya/issues).
