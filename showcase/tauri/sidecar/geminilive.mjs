// Native Gemini Live API WebSocket client (BidiGenerateContent) for sub-second voice replies
// using the user's existing free Google AI Studio key. Only handles conversational voice turns
// that don't need desktop/web/memory/drawing tools; tool turns fall back seamlessly to the Agent.
import { wantsAgent } from './agents.mjs';
import { GEMINI_DEFAULT_VOICE } from './gemini.mjs';
import { jobKinds } from './route.mjs';

export const GEMINI_LIVE_WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
export const GEMINI_LIVE_MODELS = ['gemini-2.5-flash-native-audio-preview-12-2025', 'gemini-3.8-live'];
export const GEMINI_LIVE_RATE = 24000;

export function buildLiveSetup({ model, voice = GEMINI_DEFAULT_VOICE, systemInstruction = '' }) {
  const fullModel = String(model).startsWith('models/') ? String(model) : `models/${model}`;
  return {
    setup: {
      model: fullModel,
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voice || GEMINI_DEFAULT_VOICE },
          },
        },
      },
      outputAudioTranscription: {},
      ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
    },
  };
}

// ASCII keywords use word boundaries; Bengali script keywords cannot rely on JS \b.
const ASCII_TOOL_RE = /\b(?:open|launch|close|quit|click|type|scroll|screenshot|screen|window|tab|files?|folders?|directory|directories|desktop|downloads|notes?|second brain|remind|reminders?|alarm|timer|calendar|schedule|routine|e?mails?|weather|news|prices?|scores?|search|google|look up|browse|website|url|draw|diagram|charts?|graphs?|map|quiz|test me|remember|forget|memory|skills?|connections?|mcp|focus|distractions?|volume|mute|copy|paste|clipboard|code|script|terminal|command|run|execute|git|npm|python|switch to|what time|what date|today'?s date|khulo|kholo|bondho|lekho|likho|khuje|mone rakho)\b|https?:\/\/|change your (?:look|voice|model)/i;
const BANGLA_TOOL_RE = /(?:ভুলে যাও|খোলো|বন্ধ করো|রিমাইন্ডার|সার্চ|সময় কত|কয়টা বাজে|তারিখ কত)/;

/** True when the request likely needs Maya's desktop, web, memory, drawing, file, or settings tools. */
export function needsDesktopTool(text) {
  const s = String(text ?? '').trim();
  if (!s) return false;
  return ASCII_TOOL_RE.test(s) || BANGLA_TOOL_RE.test(s);
}

/** True only for clean, tool-free Gemini voice turns eligible for native Live WebSocket fast path. */
export function canUseFastLive({
  text,
  image = null,
  news = null,
  intro = null,
  byVoice = false,
  config = {},
  ttsId = 'gemini',
  voiceOn = false,
  hasKey = false,
  routed = null,
  wantsAgentFn = wantsAgent,
  jobKindsFn = jobKinds,
} = {}) {
  const raw = String(text ?? '').trim();
  if (!byVoice || config?.liveFast === false) return false;
  if (config?.provider !== 'gemini' || ttsId !== 'gemini' || !voiceOn || !hasKey) return false;
  if (image || news || intro || routed || !raw || raw.startsWith('(')) return false;
  if (wantsAgentFn(raw) || jobKindsFn(raw).length > 0 || needsDesktopTool(raw)) return false;
  return true;
}

/** Concise spoken companion system prompt for Gemini Live API sessions. */
export function liveSystemPrompt({ name = 'Maya', style = '', userName = '', live = null, facts = [] } = {}) {
  const lines = [
    `You are ${name}, a desktop AI companion speaking out loud in real-time voice.`,
    style ? `Personality: ${style}` : '',
    userName ? `The user's name is ${userName}.` : '',
    'Reply naturally like a smart, warm human friend in 1 to 2 concise spoken sentences unless they explicitly ask for more detail.',
    'Match the user language naturally (Bangla, Banglish, or English).',
    'Never output markdown, bullet lists, asterisks, URLs, file paths, or bracketed stage directions.',
  ].filter(Boolean);
  const topFacts = (Array.isArray(facts) ? facts : []).filter(Boolean).slice(-6);
  if (topFacts.length) lines.push(`Context you remember about the user: ${topFacts.join('; ')}.`);
  if (live?.ending) lines.push('The user just said goodbye: reply with one brief, warm goodbye only.');
  return lines.join(' ');
}

// Node 24 WebSocket frames from Gemini Live may arrive as string, Buffer, ArrayBuffer, typed view, or Blob.
async function decodeFrame(data) {
  if (typeof data === 'string') return data;
  if (typeof Buffer !== 'undefined' && Buffer.isBuffer(data)) return data.toString('utf8');
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString('utf8');
  if (ArrayBuffer.isView(data)) return Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString('utf8');
  if (typeof data?.text === 'function') return await data.text();
  return '';
}

function parsePcmRate(mimeType) {
  const m = /rate=(\d+)/i.exec(String(mimeType ?? ''));
  return m ? Number(m[1]) || GEMINI_LIVE_RATE : GEMINI_LIVE_RATE;
}

/**
 * Persistent warm Gemini Live API WebSocket client.
 * Pre-warms while the user is speaking so conversational voice replies stream PCM audio back in ~0.5-1s.
 */
export class GeminiLiveClient {
  constructor({
    WebSocketImpl = globalThis.WebSocket,
    models = GEMINI_LIVE_MODELS,
    openTimeout = 5000,
    firstAudioTimeout = 5500,
    turnTimeout = 20_000,
    idleMs = 4 * 60_000,
    log = () => {},
  } = {}) {
    Object.assign(this, { WebSocketImpl, models, openTimeout, firstAudioTimeout, turnTimeout, idleMs, log });
    this.preferredModelIndex = 0;
    this.conn = null; // { ws, key, voice, system, model, modelIndex, ready, setupPromise, idleTimer, active }
  }

  _matches(conn, { key, voice, system }) {
    return !!conn && conn.key === key && conn.voice === voice && conn.system === system;
  }

  _clearIdle(conn) {
    if (conn?.idleTimer) { clearTimeout(conn.idleTimer); conn.idleTimer = null; }
  }

  _armIdle(conn) {
    this._clearIdle(conn);
    if (!conn || this.idleMs <= 0) return;
    conn.idleTimer = setTimeout(() => {
      if (this.conn === conn && !conn.active) this.reset();
    }, this.idleMs);
    conn.idleTimer.unref?.();
  }

  _closeConn(conn) {
    if (!conn) return;
    this._clearIdle(conn);
    if (this.conn === conn) this.conn = null;
    try {
      conn.ws.onopen = null;
      conn.ws.onmessage = null;
      conn.ws.onerror = null;
      conn.ws.onclose = null;
      conn.ws.close?.();
    } catch { /* already closed */ }
  }

  reset() {
    if (this.conn?.active) this.conn.active.finish({ ok: false, aborted: true, heard: this.conn.active.heard });
    this._closeConn(this.conn);
  }

  async _connect({ key, voice, system, modelIndex }) {
    const model = this.models[modelIndex];
    if (!model) throw new Error('No Gemini Live model available');
    if (this.conn) this._closeConn(this.conn);

    const url = `${GEMINI_LIVE_WS}?key=${encodeURIComponent(key)}`;
    const ws = new this.WebSocketImpl(url);
    const conn = { ws, key, voice, system, model, modelIndex, ready: false, odd: null, idleTimer: null, active: null, setupPromise: null };
    this.conn = conn;

    conn.setupPromise = new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        this._closeConn(conn);
        reject(new Error(`Gemini Live setup timeout (${model})`));
      }, this.openTimeout);
      timer.unref?.();

      const failSetup = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this._closeConn(conn);
        reject(err instanceof Error ? err : new Error(String(err ?? 'Gemini Live closed before setup')));
      };

      ws.onopen = () => {
        if (settled || this.conn !== conn) return;
        try {
          ws.send(JSON.stringify(buildLiveSetup({ model, voice, systemInstruction: system })));
        } catch (err) {
          failSetup(err);
        }
      };

      ws.onmessage = async (ev) => {
        let raw;
        try { raw = await decodeFrame(ev?.data ?? ev); } catch { return; }
        if (!raw) return;
        let msg;
        try { msg = JSON.parse(raw); } catch { return; }

        if (msg.error) {
          const err = new Error(msg.error.message || 'Gemini Live error');
          if (!settled) return failSetup(err);
          conn.active?.onProtocolError(err);
          return;
        }

        if (!settled && ('setupComplete' in msg)) {
          settled = true;
          clearTimeout(timer);
          conn.ready = true;
          this.preferredModelIndex = modelIndex;
          this._armIdle(conn);
          resolve(conn);
          return;
        }

        conn.active?.onMessage(msg, conn);
      };

      ws.onerror = () => {
        const err = new Error(`Gemini Live connection error (${model})`);
        if (!settled) failSetup(err);
        else conn.active?.onSocketEnd(err);
      };

      ws.onclose = () => {
        if (!settled) failSetup(new Error(`Gemini Live closed before setup (${model})`));
        else {
          const active = conn.active;
          this._closeConn(conn);
          active?.onSocketEnd(new Error(`Gemini Live connection closed (${model})`));
        }
      };
    });

    return conn.setupPromise;
  }

  /** Pre-open and setup a warm Live WebSocket silently in the background while the user speaks. */
  async prewarm({ key, voice = GEMINI_DEFAULT_VOICE, system = '' } = {}) {
    if (!key || !this.WebSocketImpl) return false;
    if (this._matches(this.conn, { key, voice, system })) {
      if (this.conn.ready) { this._armIdle(this.conn); return true; }
      try { await this.conn.setupPromise; return true; } catch { return false; }
    }
    try {
      await this._connect({ key, voice, system, modelIndex: this.preferredModelIndex });
      return true;
    } catch (e) {
      this.log('live_fast_prewarm_error', { message: e.message });
      return false;
    }
  }

  /** Send one user text turn over Gemini Live and stream 24kHz PCM audio + output transcription. */
  async ask({ key, voice = GEMINI_DEFAULT_VOICE, system = '', text, signal = null, onAudio = null, onText = null } = {}) {
    if (!key) return { ok: false, heard: false, error: new Error('Missing Gemini API key') };
    if (!this.WebSocketImpl) return { ok: false, heard: false, error: new Error('WebSocket unavailable') };
    if (signal?.aborted) return { ok: false, aborted: true, heard: false };

    const t0 = Date.now();
    const startIdx = this.preferredModelIndex;
    const indices = [startIdx, ...this.models.map((_, i) => i).filter((i) => i !== startIdx)];

    for (let attempt = 0; attempt < indices.length; attempt++) {
      if (signal?.aborted) return { ok: false, aborted: true, heard: false };
      const idx = indices[attempt];
      let conn = null;

      try {
        if (attempt === 0 && this._matches(this.conn, { key, voice, system })) {
          conn = this.conn.ready ? this.conn : await this.conn.setupPromise;
        } else {
          conn = await this._connect({ key, voice, system, modelIndex: idx });
        }
      } catch (err) {
        this.log('live_fast_connect_error', { model: this.models[idx], message: err.message });
        if (attempt === indices.length - 1) return { ok: false, heard: false, error: err };
        continue;
      }

      if (signal?.aborted) { this.reset(); return { ok: false, aborted: true, heard: false }; }
      const turnRes = await this._runTurn(conn, { text, signal, onAudio, onText, t0 });
      if (turnRes.ok || turnRes.aborted || turnRes.heard) return turnRes;
      // Pre-audio failure: try the next candidate model if one exists, otherwise return failure for Agent fallback.
      if (attempt === indices.length - 1) return turnRes;
    }

    return { ok: false, heard: false, error: new Error('Gemini Live exhausted candidate models') };
  }

  _runTurn(conn, { text, signal, onAudio, onText, t0 }) {
    this._clearIdle(conn);
    conn.odd = null;

    return new Promise((resolve) => {
      let done = false, heard = false, transcript = '', firstAudioMs = null;

      const whole = (b) => {
        if (conn.odd != null) { b = Buffer.concat([Buffer.from([conn.odd]), b]); conn.odd = null; }
        if (b.length % 2) { conn.odd = b[b.length - 1]; b = b.subarray(0, b.length - 1); }
        return b;
      };

      const onAbort = () => {
        finish({ ok: false, aborted: true, heard });
        this._closeConn(conn);
      };

      let firstTimer = null, turnTimer = null;
      const cleanup = () => {
        clearTimeout(firstTimer);
        clearTimeout(turnTimer);
        signal?.removeEventListener('abort', onAbort);
        if (conn.active === handler) conn.active = null;
      };

      const finish = (res) => {
        if (done) return;
        done = true;
        cleanup();
        if (res.ok && this.conn === conn) this._armIdle(conn);
        resolve({ ...res, totalMs: Date.now() - t0 });
      };

      const handler = {
        get heard() { return heard; },
        finish,
        onMessage: (msg) => {
          const sc = msg.serverContent;
          if (!sc) return;
          if (sc.outputTranscription?.text) {
            const delta = sc.outputTranscription.text;
            transcript += delta;
            onText?.(delta);
          }
          const parts = sc.modelTurn?.parts;
          if (Array.isArray(parts)) {
            for (const part of parts) {
              const inline = part?.inlineData;
              if (!inline?.data || !/^audio\/pcm/i.test(String(inline.mimeType ?? ''))) continue;
              const pcm = whole(Buffer.from(inline.data, 'base64'));
              if (!pcm.length) continue;
              if (!heard) {
                heard = true;
                firstAudioMs = Date.now() - t0;
                clearTimeout(firstTimer);
              }
              onAudio?.(pcm, parsePcmRate(inline.mimeType));
            }
          }
          if (sc.turnComplete) {
            finish({ ok: true, text: transcript.trim(), heard, model: conn.model, firstAudioMs });
          }
        },
        onProtocolError: (err) => {
          this._closeConn(conn);
          if (heard) finish({ ok: true, text: transcript.trim(), heard: true, partial: true, model: conn.model, firstAudioMs });
          else finish({ ok: false, heard: false, error: err });
        },
        onSocketEnd: (err) => {
          if (heard) finish({ ok: true, text: transcript.trim(), heard: true, partial: true, model: conn.model, firstAudioMs });
          else finish({ ok: false, heard: false, error: err });
        },
      };

      conn.active = handler;
      signal?.addEventListener('abort', onAbort, { once: true });

      firstTimer = setTimeout(() => {
        this._closeConn(conn);
        finish({ ok: false, heard: false, error: new Error('Gemini Live first-audio timeout') });
      }, this.firstAudioTimeout);
      firstTimer.unref?.();

      turnTimer = setTimeout(() => {
        this._closeConn(conn);
        if (heard) finish({ ok: true, text: transcript.trim(), heard: true, partial: true, model: conn.model, firstAudioMs });
        else finish({ ok: false, heard: false, error: new Error('Gemini Live turn timeout') });
      }, this.turnTimeout);
      turnTimer.unref?.();

      try {
        conn.ws.send(JSON.stringify({
          clientContent: {
            turns: [{ role: 'user', parts: [{ text: String(text) }] }],
            turnComplete: true,
          },
        }));
      } catch (err) {
        this._closeConn(conn);
        finish({ ok: false, heard: false, error: err });
      }
    });
  }
}
