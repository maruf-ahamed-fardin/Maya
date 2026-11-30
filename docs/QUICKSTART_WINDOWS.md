# Maya — Windows Quickstart (Free Google AI Studio Setup)

Maya is a hands-free desktop AI companion built directly on Ken Kai's `Roamies` & `gg-framework` (AGPL-3.0). It speaks and understands **Bangla (বাংলা), Banglish, and English** out of the box using a single **free Google AI Studio API key**.

---

## 1. Free Google AI Studio API Key (1 Key = Brain + Voice)

1. Go to [Google AI Studio](https://aistudio.google.com/apikey) and create a free API key.
2. Launch **Maya** and paste the key in Onboarding (or **Settings → Models → Google Gemini**).
3. Maya uses the same key for both:
   - **Brain:** `gemini-3.8-flash` (fast multimodal vision + tools + Bangla/Banglish/English fluency)
   - **Voice (TTS):** `gemini-3.8-flash-lite-tts` with warm voice `Sulafat`

> Want to pre-load recommended settings? Copy [`docs/settings.gemini.example.json`](settings.gemini.example.json) to `%USERPROFILE%\Maya\Data\settings.json`.
> Prefer 100% offline with Ollama / LM Studio? Copy [`docs/settings.local.example.json`](settings.local.example.json) instead.

---

## 2. Hands-Free Wake Word ("Maya" & "Hey Maya")

Maya runs local on-device Parakeet speech recognition (`%LOCALAPPDATA%\Maya\models`), so your microphone stays private until the wake word triggers.

Both wake styles work out of the box:
- **Standalone name:** `"Maya what's on my screen?"`, `"Maya, ajker weather kemon?"`
- **Greeting + name:** `"Hey Maya, open Chrome"`, `"Hi Maya, summarise this page"`, `"Okay Maya, kotha boli"`

### Live Hands-Free Conversation (Bangla / Banglish / English)
Start continuous conversation without repeating the wake word:
- English: `"Maya, let's chat"` / `"Hey Maya, live mode"`
- Banglish: `"Maya, kotha boli"` / `"Maya, golpo kori"`
- Bangla: `"মায়া, কথা বলি"` / `"আচ্ছা কথা বলি"`

End live mode anytime:
- English: `"Bye Maya"`, `"Stop listening"`, `"That's all"`, or press `Esc`
- Banglish: `"Accha bye Maya"`, `"Allah hafez"`, `"Thik ache thamo"`
- Bangla: `"বাই মায়া"`, `"আল্লাহ হাফেজ"`, `"থামো"`

---

## 3. Windows Keyboard Shortcuts

| Action | Default Windows Shortcut |
|---|---|
| Hold to Talk | Hold `Ctrl + Alt` |
| Summon Maya | `Ctrl + Shift + S` |
| Snap Screen for Maya | `Ctrl + Shift + A` |
| Reminders & Lists | `Ctrl + Shift + L` |

You can customize any shortcut from the Maya Panel (**Settings → Shortcuts**).

---

## 4. Second Brain (Personal Notes Folder)

Set `"secondBrain": "~/Notes"` (or your Obsidian vault path) in `%USERPROFILE%\Maya\Data\settings.json`. Maya automatically detects:
- `AGENTS.md` (or `CLAUDE.md`) — your personal instructions loaded into Maya's system prompt
- `_context/` (or `wiki/`) — living notes & decisions
- `_raw/` — **read-only** raw evidence (Maya can read & cite it, never overwrite it)
- `_research/` & `projects/` — active research & project folders
- `.agents/skills/` — custom reusable skills

---

## 5. Data & Privacy Locations on Windows

- **User data & settings:** `%USERPROFILE%\Maya\Data\` (secrets are stored in Windows Credential Manager)
- **Local voice model (Parakeet ONNX):** `%LOCALAPPDATA%\Maya\models\`
- **Skills:** `%USERPROFILE%\Maya\Skills\`
