// Native Gemini Live API WebSocket client (BidiGenerateContent) for sub-second voice replies
// using the user's existing free Google AI Studio key. Only handles conversational voice turns
// that don't need desktop/web/memory/drawing tools; tool turns fall back seamlessly to the Agent.
import { wantsAgent } from './agents.mjs';
import { GEMINI_DEFAULT_VOICE } from './gemini.mjs';
import { jobKinds } from './route.mjs';

export const GEMINI_LIVE_WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';
export const GEMINI_LIVE_MODELS = ['gemini-2.5-flash-native-audio-preview-12-2025', 'gemini-3.8-live'];
export const GEMINI_LIVE_RATE = 24000;

/** Disable default internal thinking on Gemini Live models so spoken turns stream with lowest TTFT. */
export function liveThinkingConfig(model) {
  const id = String(model ?? '').replace(/^models\//, '');
  if (/^gemini-(?:[3-9]|[1-9]\d)(?:\.|-|$)/.test(id)) return { thinkingLevel: 'MINIMAL' };
  return { thinkingBudget: 0 };
}

const isThinkingReject = (err) => /thinking|unknown name|invalid argument|unsupported|closed before setup/i.test(String(err?.message ?? ''));

export function buildLiveSetup({ model, voice = GEMINI_DEFAULT_VOICE, systemInstruction = '', disableThinking = true }) {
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
        ...(disableThinking ? { thinkingConfig: liveThinkingConfig(model) } : {}),
      },
      outputAudioTranscription: {},
      ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
    },
  };
}

// ASCII keywords use word boundaries; Bengali script keywords cannot rely on JS \b.
const ASCII_TOOL_RE = /\b(?:open|launch|close|quit|click|type|scroll|screenshot|screen|window|tab|files?|folders?|directory|directories|desktop|downloads|notes?|second brain|remind|reminders?|alarm|timer|calendar|schedule|routine|e?mails?|weather|news|prices?|scores?|search|google|look up|browse|website|url|draw|diagram|charts?|graphs?|map|quiz|test me|remember|forget|memory|skills?|connections?|mcp|focus|distractions?|volume|mute|copy|paste|clipboard|code|script|terminal|command|run|execute|git|npm|python|switch to|what time|what date|today'?s date|khulo|kholo|bondho|lekho|likho|khuje|mone rakho|dekho|dekhte|koro|kore|chalu|kaj)\b|https?:\/\/|change your (?:look|voice|model)/i;
const BANGLA_TOOL_RE = /(?:ভুলে যাও|খোলো|বন্ধ করো|রিমাইন্ডার|সার্চ|সময় কত|কয়টা বাজে|তারিখ কত|স্ক্রিন|দেখো|দেখতে|করো|চালু|কাজ)/;

// Spoken phrases that immediately end an active Live Call (English, Banglish, and Bangla).
const ASCII_CALL_END_RE = /\b(?:end(?: the)?(?: live)? call|stop(?: the)?(?: live)? call|close(?: the)?(?: live)? call|cut(?: the)? call|hang up|disconnect(?: the)? call|call (?:bondho|off|shesh|ses|kato|kete dao)|live (?:bondho|off)|bondho koro)\b/i;
const BANGLA_CALL_END_RE = /(?:কল বন্ধ|কল শেষ|কল কাটো|কল কেটে দাও|লাইভ বন্ধ|কল অফ)/;

/** True when the user's Live Call speech explicitly asks to end/hang up the call. */
export function wantsCallEnd(text) {
  const s = String(text ?? '').trim();
  if (!s) return false;
  return ASCII_CALL_END_RE.test(s) || BANGLA_CALL_END_RE.test(s);
}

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
export function liveSystemPrompt({ name = 'Maya', style = '', userName = '', live = null, facts = [], includeTools = false, screenShare = false } = {}) {
  const lines = [
    `You are ${name}, a desktop AI companion speaking out loud in real-time voice.`,
    style ? `Personality: ${style}` : '',
    userName ? `The user's name is ${userName}.` : '',
    'Reply naturally like a smart, warm human friend in 1 to 2 concise spoken sentences unless they explicitly ask for more detail.',
    'Match the user language naturally (Bangla, Banglish, or English).',
    'Never output markdown, bullet lists, asterisks, URLs, file paths, or bracketed stage directions.',
    screenShare
      ? 'Live screen sharing is ON: incoming video frames show the user current screen in real time — read them directly for visual questions before speaking! Only call run_desktop_task when you need to click, type, scroll, open apps/URLs, edit files, run commands, or draw.'
      : includeTools
        ? 'You CAN see the user screen (either directly if live screen-share video frames arrive, or via run_desktop_task), inspect open windows, click or type in apps, open websites or apps, edit files, run commands, search the web, manage reminders, and draw on screen. Whenever the user asks what is on their screen or commands any computer task, NEVER say you cannot see the screen or cannot perform tasks — answer from live video frames if visible, otherwise IMMEDIATELY call run_desktop_task with their exact request.'
        : '',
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
    this.thinkingOff = new Map(); // model -> false if server rejected thinkingConfig in setup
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
    const wantNoThink = this.thinkingOff.get(model) !== false;
    try {
      return await this._connectOnce({ key, voice, system, modelIndex, disableThinking: wantNoThink });
    } catch (err) {
      if (!wantNoThink || !isThinkingReject(err)) throw err;
      this.log('live_fast_thinking_fallback', { model, message: err.message });
      const conn = await this._connectOnce({ key, voice, system, modelIndex, disableThinking: false });
      this.thinkingOff.set(model, false);
      return conn;
    }
  }

  async _connectOnce({ key, voice, system, modelIndex, disableThinking = true }) {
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
          ws.send(JSON.stringify(buildLiveSetup({ model, voice, systemInstruction: system, disableThinking })));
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

export const DESKTOP_TASK_TOOL = {
  functionDeclarations: [
    {
      name: 'run_desktop_task',
      description: 'See and read the user screen (take a screenshot or inspect open windows), click or type inside apps, open apps/websites/files, read/write files, run terminal commands, search the web, manage reminders/memory, or draw on screen via Maya Agent. ALWAYS call this when the user asks what is on their screen or commands any computer task.',
      parameters: {
        type: 'OBJECT',
        properties: {
          request: { type: 'STRING', description: 'Exact user question about their screen or computer task to execute with desktop/vision/web tools' },
        },
        required: ['request'],
      },
    },
  ],
};

/** Setup payload for true bidirectional Audio-to-Audio Gemini Live Call sessions. */
export function buildLiveCallSetup({ model, voice = GEMINI_DEFAULT_VOICE, systemInstruction = '', includeTools = true, disableThinking = true } = {}) {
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
        ...(disableThinking ? { thinkingConfig: liveThinkingConfig(model) } : {}),
      },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      realtimeInputConfig: {
        automaticActivityDetection: {
          disabled: false,
          startOfSpeechSensitivity: 'START_SENSITIVITY_HIGH',
          endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH',
          prefixPaddingMs: 60,
          silenceDurationMs: 200,
        },
        activityHandling: 'START_OF_ACTIVITY_INTERRUPTS',
      },
      ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
      ...(includeTools ? { tools: [DESKTOP_TASK_TOOL] } : {}),
    },
  };
}

/**
 * Full-duplex Audio-to-Audio Gemini Live Call session over BidiGenerateContent.
 * Streams 16 kHz mono PCM microphone chunks directly in and plays 24 kHz mono PCM audio back with instant barge-in.
 */
export class GeminiLiveCall {
  constructor({ WebSocketImpl = globalThis.WebSocket, models = GEMINI_LIVE_MODELS, openTimeout = 6000, log = () => {} } = {}) {
    Object.assign(this, { WebSocketImpl, models, openTimeout, log });
    this.ws = null;
    this._ready = false;
    this._active = false;
    this._model = null;
    this._odd = null;
    this._timer = null;
    this._pendingAudio = [];
    this.preferredModelIndex = 0;
    this.thinkingOff = new Map();
  }

  get active() { return this._active; }
  get ready() { return this._ready; }
  get model() { return this._model; }

  async start({
    key,
    voice = GEMINI_DEFAULT_VOICE,
    system = '',
    includeTools = true,
    onReady = null,
    onAudio = null,
    onInputText = null,
    onOutputText = null,
    onInterrupted = null,
    onTurnComplete = null,
    onToolCall = null,
    onError = null,
    onClose = null,
  } = {}) {
    this.stop();
    if (!key || !this.WebSocketImpl) {
      const err = new Error(!key ? 'Missing Gemini API key' : 'WebSocket unavailable');
      onError?.(err);
      return { ok: false, error: err };
    }

    this._active = true;
    const startIdx = this.preferredModelIndex;
    const indices = [startIdx, ...this.models.map((_, i) => i).filter((i) => i !== startIdx)];

    for (let attempt = 0; attempt < indices.length; attempt++) {
      if (!this._active) return { ok: false, aborted: true };
      const idx = indices[attempt];
      const model = this.models[idx];
      const wantNoThink = this.thinkingOff.get(model) !== false;
      let ok = await this._connectOne({
        key, model, modelIndex: idx, voice, system, includeTools, disableThinking: wantNoThink,
        onReady, onAudio, onInputText, onOutputText, onInterrupted, onTurnComplete, onToolCall, onError, onClose,
      });
      if (!ok.ok && this._active && wantNoThink && isThinkingReject(ok.error)) {
        this.log('live_call_thinking_fallback', { model, message: ok.error?.message });
        ok = await this._connectOne({
          key, model, modelIndex: idx, voice, system, includeTools, disableThinking: false,
          onReady, onAudio, onInputText, onOutputText, onInterrupted, onTurnComplete, onToolCall, onError, onClose,
        });
        if (ok.ok) this.thinkingOff.set(model, false);
      }
      if (ok.ok) return ok;
      if (!this._active) return { ok: false, aborted: true };
      this.log('live_call_connect_error', { model, message: ok.error?.message });
      if (attempt === indices.length - 1) {
        this._active = false;
        onError?.(ok.error);
        return ok;
      }
    }
    this._active = false;
    return { ok: false, error: new Error('No Gemini Live model available') };
  }

  _connectOne(opts) {
    const {
      key, model, modelIndex, voice, system, includeTools, disableThinking = true,
      onReady, onAudio, onInputText, onOutputText, onInterrupted, onTurnComplete, onToolCall, onError, onClose,
    } = opts;
    return new Promise((resolve) => {
      let settled = false;
      this._ready = false;
      this._odd = null;
      this._pendingAudio = [];

      const ws = new this.WebSocketImpl(`${GEMINI_LIVE_WS}?key=${encodeURIComponent(key)}`);
      this.ws = ws;
      this._model = model;

      const whole = (b) => {
        if (this._odd != null) { b = Buffer.concat([Buffer.from([this._odd]), b]); this._odd = null; }
        if (b.length % 2) { this._odd = b[b.length - 1]; b = b.subarray(0, b.length - 1); }
        return b;
      };

      const failBeforeReady = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(this._timer); this._timer = null;
        if (this.ws === ws) this._teardownWs();
        resolve({ ok: false, error: err instanceof Error ? err : new Error(String(err ?? 'Live Call failed')) });
      };

      this._timer = setTimeout(() => failBeforeReady(new Error(`Gemini Live Call setup timeout (${model})`)), this.openTimeout);
      this._timer.unref?.();

      ws.onopen = () => {
        if (settled || this.ws !== ws) return;
        try {
          ws.send(JSON.stringify(buildLiveCallSetup({ model, voice, systemInstruction: system, includeTools, disableThinking })));
        } catch (err) {
          failBeforeReady(err);
        }
      };

      ws.onmessage = async (ev) => {
        if (this.ws !== ws) return;
        let raw;
        try { raw = await decodeFrame(ev?.data ?? ev); } catch { return; }
        if (!raw) return;
        let msg;
        try { msg = JSON.parse(raw); } catch { return; }

        if (msg.error) {
          const err = new Error(msg.error.message || 'Gemini Live Call error');
          if (!settled) return failBeforeReady(err);
          onError?.(err);
          this.stop();
          return;
        }

        if (!settled && ('setupComplete' in msg)) {
          settled = true;
          clearTimeout(this._timer); this._timer = null;
          this._ready = true;
          this.preferredModelIndex = modelIndex;
          for (const frame of this._pendingAudio.splice(0)) this.sendAudio(frame.b64, frame.rate);
          onReady?.({ model });
          resolve({ ok: true, model });
          return;
        }

        if (Array.isArray(msg.toolCall?.functionCalls)) {
          for (const fc of msg.toolCall.functionCalls) onToolCall?.(fc);
        }

        const sc = msg.serverContent;
        if (!sc) return;
        if (sc.interrupted) {
          this._odd = null;
          onInterrupted?.();
        }
        if (sc.inputTranscription?.text) onInputText?.(sc.inputTranscription.text);
        if (sc.outputTranscription?.text) onOutputText?.(sc.outputTranscription.text);
        const parts = sc.modelTurn?.parts;
        if (Array.isArray(parts)) {
          for (const part of parts) {
            const inline = part?.inlineData;
            if (!inline?.data || !/^audio\/pcm/i.test(String(inline.mimeType ?? ''))) continue;
            const pcm = whole(Buffer.from(inline.data, 'base64'));
            if (pcm.length) onAudio?.(pcm, parsePcmRate(inline.mimeType));
          }
        }
        if (sc.turnComplete) onTurnComplete?.();
      };

      ws.onerror = () => {
        const err = new Error(`Gemini Live Call connection error (${model})`);
        if (!settled) failBeforeReady(err);
        else { onError?.(err); this.stop(); }
      };

      ws.onclose = () => {
        if (!settled) failBeforeReady(new Error(`Gemini Live Call closed before setup (${model})`));
        else if (this.ws === ws) {
          this._teardownWs();
          this._active = false;
          onClose?.();
        }
      };
    });
  }

  sendAudio(pcmBase64, rate = 16000) {
    if (!this._active || !pcmBase64) return false;
    if (!this._ready || !this.ws) {
      // Buffer up to ~1s of speech while setup handshake finishes so the very first word isn't lost.
      if (this._pendingAudio.length < 14) this._pendingAudio.push({ b64: pcmBase64, rate });
      return true;
    }
    try {
      this.ws.send(JSON.stringify({
        realtimeInput: {
          audio: { mimeType: `audio/pcm;rate=${rate}`, data: pcmBase64 },
        },
      }));
      return true;
    } catch {
      return false;
    }
  }

  /** Stream a live compressed JPEG screen frame over Gemini Live WebSocket (`realtimeInput.video`). */
  sendVideoFrame(jpegBase64, mimeType = 'image/jpeg') {
    if (!this._active || !this._ready || !this.ws || !jpegBase64) return false;
    try {
      this.ws.send(JSON.stringify({
        realtimeInput: {
          video: { mimeType, data: jpegBase64 },
        },
      }));
      return true;
    } catch {
      return false;
    }
  }

  sendToolResponse(functionResponses) {
    if (!this._active || !this._ready || !this.ws || !Array.isArray(functionResponses)) return false;
    try {
      this.ws.send(JSON.stringify({ toolResponse: { functionResponses } }));
      return true;
    } catch {
      return false;
    }
  }

  _teardownWs() {
    clearTimeout(this._timer); this._timer = null;
    this._ready = false;
    this._odd = null;
    this._pendingAudio = [];
    const ws = this.ws;
    this.ws = null;
    if (!ws) return;
    try {
      ws.onopen = null; ws.onmessage = null; ws.onerror = null; ws.onclose = null;
      ws.close?.();
    } catch { /* already closed */ }
  }

  stop() {
    this._active = false;
    this._teardownWs();
  }
}
