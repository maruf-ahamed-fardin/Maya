// Zero-lag local speaker verification ("Only My Voice"):
// Extracts a 68-dim acoustic speaker embedding (20 MFCC means, 20 MFCC stds, 20 Delta-MFCC RMS,
// 4 F0 pitch stats, 4 spectral timbre stats) from 16 kHz mono PCM in ~2-5 ms on CPU with zero native deps.
// StreamingVoiceGate checks the first ~640 ms while the user is still mid-sentence, then streams the rest
// live with 0 ms added end-of-utterance latency while dropping unrecognized background speakers.
import fs from 'node:fs';
import path from 'node:path';

export const VP_RATE = 16000;
export const VP_DIM = 68;
export const ENROLL_MIN_MS = 1800;
export const STRICTNESS = { relaxed: 0.58, balanced: 0.70, strict: 0.80 };

const FFT_SIZE = 512;
const FRAME_LEN = 400; // 25 ms @ 16 kHz
const HOP_LEN = 160;   // 10 ms @ 16 kHz
const NUM_MELS = 26;
const NUM_MFCC = 20;   // c1..c20 (skip c0 energy so mic distance / volume doesn't skew speaker identity)

// Precomputed Hann window, radix-2 FFT bit-reversal + twiddles, Mel filterbank, and DCT-II matrix.
const HANN = new Float64Array(FRAME_LEN);
for (let i = 0; i < FRAME_LEN; i++) HANN[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (FRAME_LEN - 1)));

const hzToMel = (hz) => 2595 * Math.log10(1 + hz / 700);
const melToHz = (mel) => 700 * (10 ** (mel / 2595) - 1);

const MEL_FILTERS = (() => {
  const fMin = 80, fMax = 7600, bins = FFT_SIZE / 2 + 1;
  const mMin = hzToMel(fMin), mMax = hzToMel(fMax);
  const pts = [];
  for (let i = 0; i < NUM_MELS + 2; i++) {
    const hz = melToHz(mMin + ((mMax - mMin) * i) / (NUM_MELS + 1));
    pts.push(Math.floor(((FFT_SIZE + 1) * hz) / VP_RATE));
  }
  const bank = [];
  for (let m = 1; m <= NUM_MELS; m++) {
    const left = pts[m - 1], center = pts[m], right = pts[m + 1];
    const w = [];
    for (let k = Math.max(0, left); k <= Math.min(bins - 1, right); k++) {
      let val = 0;
      if (k >= left && k <= center && center > left) val = (k - left) / (center - left);
      else if (k > center && k <= right && right > center) val = (right - k) / (right - center);
      if (val > 0) w.push([k, val]);
    }
    bank.push(w);
  }
  return bank;
})();

const DCT = (() => {
  const mat = [];
  const scale = Math.sqrt(2 / NUM_MELS);
  for (let c = 1; c <= NUM_MFCC; c++) {
    const row = new Float64Array(NUM_MELS);
    for (let m = 0; m < NUM_MELS; m++) row[m] = scale * Math.cos((Math.PI * c * (m + 0.5)) / NUM_MELS);
    mat.push(row);
  }
  return mat;
})();

// In-place radix-2 Cooley-Tukey FFT (N = power of 2).
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1, ang = (-2 * Math.PI) / len;
    const wRe = Math.cos(ang), wIm = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let curRe = 1, curIm = 0;
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j], uIm = im[i + j];
        const vRe = re[i + j + half] * curRe - im[i + j + half] * curIm;
        const vIm = re[i + j + half] * curIm + im[i + j + half] * curRe;
        re[i + j] = uRe + vRe;
        im[i + j] = uIm + vIm;
        re[i + j + half] = uRe - vRe;
        im[i + j + half] = uIm - vIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }
}

/** Convert 16-bit LE mono PCM Buffer/Uint8Array/Int16Array or Float32Array to Float32Array in [-1, 1]. */
export function pcmToFloat32(pcm) {
  if (!pcm) return new Float32Array(0);
  if (pcm instanceof Float32Array) return pcm;
  if (pcm instanceof Int16Array) {
    const f = new Float32Array(pcm.length);
    for (let i = 0; i < pcm.length; i++) f[i] = pcm[i] / 32768;
    return f;
  }
  const bytes = pcm instanceof Uint8Array ? pcm : Buffer.from(pcm);
  const n = bytes.byteLength >> 1;
  const f = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let v = bytes[2 * i] | (bytes[2 * i + 1] << 8);
    if (v > 32767) v -= 65536;
    f[i] = v / 32768;
  }
  return f;
}

/** RMS amplitude (0..1) of a 16-bit PCM chunk or Float32Array. */
export function pcmRms(pcm) {
  const s = pcmToFloat32(pcm);
  if (!s.length) return 0;
  let sum = 0;
  for (let i = 0; i < s.length; i++) sum += s[i] * s[i];
  return Math.sqrt(sum / s.length);
}

function estimateF0(frame, rate) {
  // Autocorrelation over 70 Hz .. 420 Hz (lag 38 .. 228 @ 16 kHz).
  const minLag = Math.max(20, Math.floor(rate / 420));
  const maxLag = Math.min(frame.length - 1, Math.floor(rate / 70));
  let energy = 0;
  for (let i = 0; i < frame.length; i++) energy += frame[i] * frame[i];
  if (energy < 1e-6) return 0;

  let bestLag = 0, bestCorr = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0, e1 = 0, e2 = 0;
    const len = frame.length - lag;
    for (let i = 0; i < len; i++) {
      const a = frame[i], b = frame[i + lag];
      sum += a * b; e1 += a * a; e2 += b * b;
    }
    const corr = e1 > 1e-8 && e2 > 1e-8 ? sum / Math.sqrt(e1 * e2) : 0;
    if (corr > bestCorr) { bestCorr = corr; bestLag = lag; }
  }
  return bestCorr >= 0.45 && bestLag > 0 ? rate / bestLag : 0;
}

function normalize(vec) {
  let norm = 0;
  for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm);
  if (norm < 1e-12) return null;
  const out = new Array(vec.length);
  for (let i = 0; i < vec.length; i++) out[i] = vec[i] / norm;
  return out;
}

/** Cosine similarity between two equal-length speaker embeddings (-1..1). */
export function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length || !a.length) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na * nb);
  return denom > 1e-12 ? dot / denom : 0;
}

/**
 * Extract a 68-dim L2-normalized acoustic speaker embedding from 16 kHz mono PCM.
 * Returns { vector: number[68], voicedMs: number } or null if too little speech was present.
 */
export function extractVoiceprint(pcm, rate = VP_RATE) {
  const samples = pcmToFloat32(pcm);
  if (samples.length < FRAME_LEN * 2) return null;

  const numFrames = Math.floor((samples.length - FRAME_LEN) / HOP_LEN) + 1;
  const frameRms = new Float64Array(numFrames);
  for (let f = 0; f < numFrames; f++) {
    const start = f * HOP_LEN;
    let sum = 0;
    for (let i = 0; i < FRAME_LEN; i++) { const v = samples[start + i]; sum += v * v; }
    frameRms[f] = Math.sqrt(sum / FRAME_LEN);
  }
  const sorted = Float64Array.from(frameRms).sort();
  const p50 = sorted[Math.floor(sorted.length * 0.5)] || 0;
  const gate = Math.max(0.012, p50 * 0.45);

  const mfccFrames = [];
  const f0s = [];
  const centroids = [];
  const rolloffs = [];
  const hiLow = [];

  const re = new Float64Array(FFT_SIZE);
  const im = new Float64Array(FFT_SIZE);
  const rawFrame = new Float64Array(FRAME_LEN);
  const power = new Float64Array(FFT_SIZE / 2 + 1);
  const logMel = new Float64Array(NUM_MELS);

  for (let f = 0; f < numFrames; f++) {
    if (frameRms[f] < gate) continue;
    const start = f * HOP_LEN;
    re.fill(0); im.fill(0);
    let prev = start > 0 ? samples[start - 1] : 0;
    for (let i = 0; i < FRAME_LEN; i++) {
      const cur = samples[start + i];
      rawFrame[i] = cur;
      re[i] = (cur - 0.97 * prev) * HANN[i];
      prev = cur;
    }
    fft(re, im);

    let totalPow = 0, weightedBin = 0, lowPow = 0, highPow = 0;
    const bins = FFT_SIZE / 2 + 1;
    const splitBin = Math.floor((1500 * FFT_SIZE) / rate);
    for (let k = 0; k < bins; k++) {
      const p = re[k] * re[k] + im[k] * im[k];
      power[k] = p;
      totalPow += p;
      weightedBin += k * p;
      if (k <= splitBin) lowPow += p; else highPow += p;
    }
    if (totalPow <= 1e-12) continue;

    centroids.push(weightedBin / (totalPow * bins));
    let acc = 0, roll = bins - 1;
    const target = totalPow * 0.85;
    for (let k = 0; k < bins; k++) { acc += power[k]; if (acc >= target) { roll = k; break; } }
    rolloffs.push(roll / bins);
    hiLow.push(Math.log((highPow + 1e-9) / (lowPow + 1e-9)));

    for (let m = 0; m < NUM_MELS; m++) {
      let e = 0;
      for (const [k, w] of MEL_FILTERS[m]) e += power[k] * w;
      logMel[m] = Math.log(e + 1e-9);
    }
    const mfcc = new Float64Array(NUM_MFCC);
    for (let c = 0; c < NUM_MFCC; c++) {
      let s = 0;
      const row = DCT[c];
      for (let m = 0; m < NUM_MELS; m++) s += row[m] * logMel[m];
      mfcc[c] = s;
    }
    mfccFrames.push(mfcc);

    const f0 = estimateF0(rawFrame, rate);
    if (f0 > 0) f0s.push(f0);
  }

  const n = mfccFrames.length;
  if (n < 12) return null; // < 120 ms of voiced speech

  const vec = new Float64Array(VP_DIM);
  // 0..19: MFCC means (vocal-tract timbre; naturally signed around 0),
  // 20..39: centered MFCC stds, 40..59: centered Delta-MFCC RMS so cosine isn't biased by all-positive orthant.
  for (let c = 0; c < NUM_MFCC; c++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += mfccFrames[i][c];
    const mean = sum / n;
    let varSum = 0, dSum = 0;
    for (let i = 0; i < n; i++) {
      const diff = mfccFrames[i][c] - mean;
      varSum += diff * diff;
      if (i > 0) { const d = mfccFrames[i][c] - mfccFrames[i - 1][c]; dSum += d * d; }
    }
    vec[c] = mean / 8;
    vec[20 + c] = (Math.sqrt(varSum / n) - 2.0) / 5;
    vec[40 + c] = (Math.sqrt(dSum / Math.max(1, n - 1)) - 1.5) / 5;
  }

  // 60..63: Zero-centered F0 pitch stats (centered at 175 Hz so lower vs higher voices point opposite directions).
  if (f0s.length >= 3) {
    f0s.sort((a, b) => a - b);
    const fMean = f0s.reduce((a, b) => a + b, 0) / f0s.length;
    const fStd = Math.sqrt(f0s.reduce((a, b) => a + (b - fMean) ** 2, 0) / f0s.length);
    const p25 = f0s[Math.floor(f0s.length * 0.25)];
    const p75 = f0s[Math.floor(f0s.length * 0.75)];
    vec[60] = ((fMean - 175) / 55) * 1.8;
    vec[61] = ((fStd - 22) / 30) * 0.8;
    vec[62] = ((p25 - 160) / 55) * 1.4;
    vec[63] = ((p75 - 190) / 55) * 1.4;
  }

  // 64..67: Zero-centered spectral brightness & formant tilt stats.
  const meanOf = (arr) => arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length);
  const cMean = meanOf(centroids);
  const cStd = Math.sqrt(centroids.reduce((a, b) => a + (b - cMean) ** 2, 0) / Math.max(1, centroids.length));
  vec[64] = (cMean - 0.18) * 6.0;
  vec[65] = (cStd - 0.06) * 5.0;
  vec[66] = (meanOf(rolloffs) - 0.35) * 4.0;
  vec[67] = Math.max(-2, Math.min(2, meanOf(hiLow) * 0.8));

  const unit = normalize(vec);
  if (!unit) return null;
  return { vector: unit, voicedMs: Math.round((n * HOP_LEN * 1000) / rate) };
}

/**
 * Enroll a robust speaker voiceprint from one or more 16 kHz PCM buffers (target ~6-10s speech).
 * Averages overlapping sub-windows for stability across speaking tempos.
 */
export function enrollVoiceprint(pcmChunks, { rate = VP_RATE, minVoicedMs = ENROLL_MIN_MS } = {}) {
  const bufs = (Array.isArray(pcmChunks) ? pcmChunks : [pcmChunks]).filter(Boolean).map((c) => (Buffer.isBuffer(c) ? c : Buffer.from(c)));
  const all = Buffer.concat(bufs);
  const full = extractVoiceprint(all, rate);
  if (!full || full.voicedMs < minVoicedMs) {
    return { ok: false, reason: 'too_short', voicedMs: full?.voicedMs ?? 0, minVoicedMs };
  }

  const samples = pcmToFloat32(all);
  const winSamples = Math.floor(rate * 1.8);
  const stepSamples = Math.floor(rate * 1.0);
  const subVecs = [full.vector];
  for (let off = 0; off + winSamples <= samples.length && subVecs.length < 6; off += stepSamples) {
    const sub = extractVoiceprint(samples.subarray(off, off + winSamples), rate);
    if (sub && sub.voicedMs >= 500) subVecs.push(sub.vector);
  }

  const avg = new Float64Array(VP_DIM);
  for (const v of subVecs) for (let i = 0; i < VP_DIM; i++) avg[i] += v[i];
  const vector = normalize(avg);
  const sims = subVecs.map((v) => cosineSimilarity(v, vector));
  const consistency = Math.round((sims.reduce((a, b) => a + b, 0) / sims.length) * 1000) / 1000;

  return {
    ok: true,
    profile: {
      version: 1,
      rate,
      dim: VP_DIM,
      vector,
      samples: subVecs.length,
      voicedMs: full.voicedMs,
      consistency,
      createdAt: new Date().toISOString(),
    },
  };
}

/**
 * Early-window streaming voiceprint gate for live call PCM chunks (~80 ms each).
 * Verifies the first ~640 ms while the user is still speaking, then streams the rest live with 0 ms added lag.
 */
export class StreamingVoiceGate {
  constructor({
    profile = null,
    enabled = false,
    strictness = 'balanced',
    rate = VP_RATE,
    speechRms = 0.012,
    earlyWindowMs = 640,
    minShortMs = 240,
    silenceEndMs = 450,
    preRollChunks = 2,
    recentlyAskedMs = 5000,
    now = () => Date.now(),
    extractFn = extractVoiceprint,
    onForward = () => {},
    onStatus = () => {},
  } = {}) {
    Object.assign(this, {
      profile, enabled: !!enabled, strictness, rate, speechRms, earlyWindowMs, minShortMs,
      silenceEndMs, preRollChunks, recentlyAskedMs, now, extractFn, onForward, onStatus,
    });
    this.state = 'idle'; // idle -> checking -> open | blocked
    this.preRoll = [];
    this.buffered = [];
    this.bufferedMs = 0;
    this.voicedMs = 0;
    this.silenceMs = 0;
    this.assistantEndedAt = 0;
  }

  get active() {
    return this.enabled && Array.isArray(this.profile?.vector) && this.profile.vector.length === VP_DIM;
  }

  get threshold() {
    return STRICTNESS[this.strictness] ?? STRICTNESS.balanced;
  }

  setProfile(profile) { this.profile = profile; this.reset(); }
  setEnabled(on) { this.enabled = !!on; this.reset(); }
  setStrictness(level) { if (Object.hasOwn(STRICTNESS, level)) this.strictness = level; }
  noteAssistantFinished() { this.assistantEndedAt = this.now(); }

  reset() {
    this.state = 'idle';
    this.preRoll = [];
    this.buffered = [];
    this.bufferedMs = 0;
    this.voicedMs = 0;
    this.silenceMs = 0;
  }

  _chunkMs(buf) {
    return ((buf.byteLength >> 1) * 1000) / this.rate;
  }

  _verify(chunks, shortMode = false) {
    const res = this.extractFn(Buffer.concat(chunks), this.rate);
    if (!res?.vector) return { ok: false, score: 0 };
    const score = cosineSimilarity(res.vector, this.profile.vector);
    const recent = this.now() - this.assistantEndedAt <= this.recentlyAskedMs;
    const slack = shortMode ? (recent ? 0.08 : 0.04) : 0;
    return { ok: score >= this.threshold - slack, score: Math.round(score * 1000) / 1000 };
  }

  push(pcm, rms = null) {
    const buf = Buffer.isBuffer(pcm) ? pcm : Buffer.from(pcm);
    if (!buf.length) return;
    if (!this.active) { this.onForward(buf); return; }

    const ms = this._chunkMs(buf);
    const level = rms == null ? pcmRms(buf) : rms;
    const speaking = level >= this.speechRms;

    if (this.state === 'idle') {
      if (!speaking) {
        this.preRoll.push(buf);
        if (this.preRoll.length > this.preRollChunks) this.preRoll.shift();
        return;
      }
      this.state = 'checking';
      this.buffered = [...this.preRoll, buf];
      this.preRoll = [];
      this.bufferedMs = this.buffered.reduce((a, b) => a + this._chunkMs(b), 0);
      this.voicedMs = ms;
      this.silenceMs = 0;
      return;
    }

    if (this.state === 'checking') {
      this.buffered.push(buf);
      this.bufferedMs += ms;
      if (speaking) { this.voicedMs += ms; this.silenceMs = 0; }
      else this.silenceMs += ms;

      if (this.voicedMs >= this.earlyWindowMs) {
        const v = this._verify(this.buffered, false);
        const flushed = this.buffered;
        this.buffered = []; this.bufferedMs = 0;
        if (v.ok) {
          this.state = 'open';
          this.silenceMs = 0;
          this.onStatus({ state: 'matched', score: v.score });
          for (const c of flushed) this.onForward(c);
        } else {
          this.state = 'blocked';
          this.onStatus({ state: 'blocked', score: v.score });
        }
        return;
      }

      if (this.silenceMs >= this.silenceEndMs) {
        const flushed = this.buffered;
        const voiced = this.voicedMs;
        this.reset();
        if (voiced >= this.minShortMs) {
          const v = this._verify(flushed, true);
          if (v.ok) {
            this.onStatus({ state: 'matched', score: v.score, short: true });
            for (const c of flushed) this.onForward(c);
          } else {
            this.onStatus({ state: 'blocked', score: v.score, short: true });
          }
        }
      }
      return;
    }

    if (this.state === 'open') {
      this.onForward(buf);
      if (speaking) this.silenceMs = 0;
      else {
        this.silenceMs += ms;
        if (this.silenceMs >= this.silenceEndMs) this.reset();
      }
      return;
    }

    // blocked: silently drop unrecognized speaker audio until silence returns.
    if (speaking) this.silenceMs = 0;
    else {
      this.silenceMs += ms;
      if (this.silenceMs >= this.silenceEndMs) this.reset();
    }
  }
}

export function loadVoiceprint(filePath) {
  try {
    const d = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (d && d.version === 1 && Array.isArray(d.vector) && d.vector.length === VP_DIM) return d;
  } catch { /* missing or unreadable */ }
  return null;
}

export function saveVoiceprint(filePath, profile) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(filePath, JSON.stringify(profile, null, 2) + '\n', { mode: 0o600 });
}

export function deleteVoiceprint(filePath) {
  try { fs.rmSync(filePath, { force: true }); } catch { /* ignore */ }
}
