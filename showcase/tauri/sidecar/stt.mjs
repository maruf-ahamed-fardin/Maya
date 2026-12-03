// Ultra-fast cloud speech-to-text for Push-to-Talk & Wake turns using Groq Whisper Large-v3-Turbo (~250 ms).
// Kept optional alongside local Parakeet so Bangla, Banglish, and mixed English turns transcribe accurately,
// while Live Call keeps streaming raw PCM directly to Gemini Live.

export const GROQ_STT_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
export const GROQ_STT_MODELS_URL = 'https://api.groq.com/openai/v1/models';
export const GROQ_STT_MODEL = 'whisper-large-v3-turbo';
export const GROQ_STT_KEY_URL = 'https://console.groq.com/keys';

export const STT_LANGS = [
  ['auto', 'Auto (Bangla + Banglish + English)'],
  ['bn', 'বাংলা · Bangla'],
  ['en', 'English'],
];

// Helps Whisper recognize Banglish + coding terms smoothly in auto or bn mode.
export const DEFAULT_STT_PROMPT = 'Bangla, Banglish, and English voice commands (e.g. eta fix koro, Bangla te bujhao, code check koro).';

/** Wraps raw signed 16-bit mono PCM bytes (or Float32Array samples) in a standard 44-byte RIFF/WAVE header. */
export function encodePcm16Wav(input, sampleRate = 16000) {
  let pcmBytes;
  if (input instanceof Float32Array) {
    pcmBytes = Buffer.allocUnsafe(input.length * 2);
    for (let i = 0; i < input.length; i++) {
      const clamped = Math.max(-1, Math.min(1, input[i]));
      pcmBytes.writeInt16LE(Math.round(clamped * 32767), i * 2);
    }
  } else {
    pcmBytes = Buffer.isBuffer(input) ? input : Buffer.from(input);
  }
  const header = Buffer.allocUnsafe(44);
  const byteRate = sampleRate * 2;
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcmBytes.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20);  // linear PCM
  header.writeUInt16LE(1, 22);  // mono
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(2, 32);  // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(pcmBytes.length, 40);
  return Buffer.concat([header, pcmBytes]);
}

/** Builds a FormData payload accepted by Groq's OpenAI-compatible audio transcriptions endpoint. */
export function buildGroqMultipart({ wav, model = GROQ_STT_MODEL, language = 'auto', prompt = DEFAULT_STT_PROMPT } = {}) {
  const form = new FormData();
  const bytes = Buffer.isBuffer(wav) ? wav : Buffer.from(wav);
  form.append('file', new Blob([bytes], { type: 'audio/wav' }), 'speech.wav');
  form.append('model', model);
  form.append('temperature', '0');
  form.append('response_format', 'json');
  if (language && language !== 'auto') form.append('language', language);
  if (prompt) form.append('prompt', prompt);
  return form;
}

/** Verifies a Groq API key quickly via /models; { ok, reason, status, message }. */
export async function checkGroqKey(apiKey, { fetchImpl = fetch, timeoutMs = 6000 } = {}) {
  if (!apiKey || typeof apiKey !== 'string') return { ok: false, reason: 'key', status: 0, message: 'Missing key' };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(GROQ_STT_MODELS_URL, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey.trim()}` },
      signal: ctl.signal,
    });
    if (res.ok) return { ok: true, status: res.status };
    if (res.status === 401 || res.status === 403) return { ok: false, reason: 'key', status: res.status, message: 'Invalid Groq API key' };
    return { ok: false, reason: 'server', status: res.status, message: `Groq returned HTTP ${res.status}` };
  } catch (e) {
    return { ok: false, reason: 'network', status: 0, message: String(e?.message ?? e) };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Transcribes WAV audio through Groq Whisper Large-v3-Turbo.
 * Never throws; returns `{ ok: true, text, ms }` or `{ ok: false, status, rateLimited, authError, error }`.
 */
export async function transcribeWithGroq({
  wav,
  apiKey,
  language = 'auto',
  prompt = DEFAULT_STT_PROMPT,
  model = GROQ_STT_MODEL,
  timeoutMs = 8000,
  fetchImpl = fetch,
} = {}) {
  if (!apiKey || typeof apiKey !== 'string') {
    return { ok: false, status: 0, rateLimited: false, authError: true, error: 'Missing Groq API key' };
  }
  const bytes = Buffer.isBuffer(wav) ? wav : wav ? Buffer.from(wav) : null;
  if (!bytes || bytes.length < 44) {
    return { ok: false, status: 0, rateLimited: false, authError: false, error: 'Empty audio buffer' };
  }
  const t0 = Date.now();
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const body = buildGroqMultipart({ wav: bytes, model, language, prompt });
    const res = await fetchImpl(GROQ_STT_URL, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey.trim()}` },
      body,
      signal: ctl.signal,
    });
    const raw = await res.text();
    let parsed = null;
    try { parsed = JSON.parse(raw); } catch {}
    if (!res.ok) {
      const msg = parsed?.error?.message || raw.slice(0, 200) || `HTTP ${res.status}`;
      return {
        ok: false,
        status: res.status,
        rateLimited: res.status === 429,
        authError: res.status === 401 || res.status === 403,
        error: msg,
        ms: Date.now() - t0,
      };
    }
    const text = String(parsed?.text ?? '').trim();
    return { ok: true, text, ms: Date.now() - t0 };
  } catch (e) {
    return {
      ok: false,
      status: 0,
      rateLimited: false,
      authError: false,
      error: e?.name === 'AbortError' ? 'Groq STT request timed out' : String(e?.message ?? e),
      ms: Date.now() - t0,
    };
  } finally {
    clearTimeout(timer);
  }
}
