import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  STRICTNESS,
  StreamingVoiceGate,
  VP_DIM,
  VP_RATE,
  cosineSimilarity,
  deleteVoiceprint,
  enrollVoiceprint,
  extractVoiceprint,
  loadVoiceprint,
  saveVoiceprint,
} from '../voiceprint.mjs';

// Synthesize distinct voiced speech-like signals (fundamental F0 + harmonic formant resonances + natural vibrato).
function synthVoice({ seconds = 1.5, f0 = 125, formants = [500, 1450, 2600], amp = 0.25, rate = VP_RATE }) {
  const n = Math.floor(seconds * rate);
  const buf = Buffer.alloc(n * 2);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const pitch = f0 * (1 + 0.03 * Math.sin(2 * Math.PI * 4.5 * t));
    phase += (2 * Math.PI * pitch) / rate;
    // Voiced glottal pulse harmonics shaped by 3 formant resonances.
    let s = 0;
    for (let h = 1; h <= 22; h++) {
      const freq = pitch * h;
      if (freq > 7200) break;
      let gain = 1 / (h ** 0.8);
      for (const fm of formants) {
        const d = (freq - fm) / 260;
        gain += 1.4 / (1 + d * d);
      }
      s += Math.sin(phase * h) * gain;
    }
    // Natural syllable envelope so deltas and stats are realistic.
    const env = 0.65 + 0.35 * Math.sin(2 * Math.PI * 3.2 * t);
    const v = Math.max(-1, Math.min(1, (s / 24) * amp * env));
    buf.writeInt16LE(Math.round(v * 32767), i * 2);
  }
  return buf;
}

function silence(seconds = 0.5, rate = VP_RATE) {
  return Buffer.alloc(Math.floor(seconds * rate) * 2);
}

// 1. Acoustic speaker embeddings separate same speaker vs different speaker cleanly & fast.
{
  const userA1 = synthVoice({ seconds: 3.5, f0: 122, formants: [480, 1380, 2480], amp: 0.26 });
  const userA2 = synthVoice({ seconds: 1.0, f0: 126, formants: [495, 1410, 2520], amp: 0.14 }); // quieter, slight pitch shift
  const otherB = synthVoice({ seconds: 1.0, f0: 245, formants: [760, 2150, 3200], amp: 0.25 }); // different speaker

  const t0 = Date.now();
  const enrolled = enrollVoiceprint([userA1]);
  const elapsed = Date.now() - t0;
  assert.equal(enrolled.ok, true);
  assert.equal(enrolled.profile.vector.length, VP_DIM);
  assert.ok(enrolled.profile.consistency > 0.9, `high self-consistency (${enrolled.profile.consistency})`);
  assert.ok(elapsed < 1500, `fast enrollment (${elapsed}ms)`);

  const eSame = extractVoiceprint(userA2);
  const eOther = extractVoiceprint(otherB);
  assert.ok(eSame && eOther);
  const simSame = cosineSimilarity(eSame.vector, enrolled.profile.vector);
  const simOther = cosineSimilarity(eOther.vector, enrolled.profile.vector);
  assert.ok(simSame > STRICTNESS.balanced, `same speaker matches (${simSame.toFixed(3)})`);
  assert.ok(simOther < STRICTNESS.balanced, `other speaker rejected (${simOther.toFixed(3)})`);
  assert.ok(simSame - simOther > 0.2, `clear separation (${simSame.toFixed(3)} vs ${simOther.toFixed(3)})`);

  // Silence returns null and too-short clips fail enrollment cleanly.
  assert.equal(extractVoiceprint(silence(1.0)), null);
  assert.equal(enrollVoiceprint([silence(3.0)]).ok, false);
}

// 2. Persistence: save, load, delete cleanly.
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maya-vp-'));
  const file = path.join(dir, 'voiceprint.json');
  const enrolled = enrollVoiceprint([synthVoice({ seconds: 3.0 })]);
  assert.equal(enrolled.ok, true);
  saveVoiceprint(file, enrolled.profile);
  const loaded = loadVoiceprint(file);
  assert.deepEqual(loaded, enrolled.profile);
  deleteVoiceprint(file);
  assert.equal(loadVoiceprint(file), null);
  fs.rmSync(dir, { recursive: true, force: true });
}

// 3. StreamingVoiceGate: early-window verification flushes matched speaker mid-sentence and drops other speaker.
{
  const userA = synthVoice({ seconds: 3.5, f0: 122, formants: [480, 1380, 2480] });
  const enrolled = enrollVoiceprint([userA]).profile;
  const forwarded = [], statuses = [];
  const gate = new StreamingVoiceGate({
    profile: enrolled,
    enabled: true,
    strictness: 'balanced',
    earlyWindowMs: 640,
    silenceEndMs: 320,
    onForward: (buf) => forwarded.push(buf),
    onStatus: (st) => statuses.push(st),
  });

  const chunkBytes = Math.floor(VP_RATE * 0.08) * 2; // 80 ms chunks
  const sliceChunks = (buf) => {
    const out = [];
    for (let i = 0; i + chunkBytes <= buf.length; i += chunkBytes) out.push(buf.subarray(i, i + chunkBytes));
    return out;
  };

  // Push pre-roll silence, then 1.2s of enrolled user A -> matches at ~640ms and streams rest with 0 delay!
  for (const c of sliceChunks(silence(0.24))) gate.push(c);
  assert.equal(forwarded.length, 0, 'silence is not forwarded while idle');
  const aChunks = sliceChunks(synthVoice({ seconds: 1.2, f0: 125, formants: [490, 1400, 2500] }));
  for (let i = 0; i < 7; i++) gate.push(aChunks[i]);
  assert.equal(forwarded.length, 0, 'buffers during early 640ms window');
  gate.push(aChunks[7]); // 8th chunk = 640ms -> triggers match + immediate flush!
  assert.ok(forwarded.length >= 8, `matched audio flushed immediately (${forwarded.length} chunks)`);
  assert.equal(statuses.at(-1).state, 'matched');
  const countAfterMatch = forwarded.length;
  gate.push(aChunks[8]); // subsequent chunks forward immediately (0ms extra lag)
  assert.equal(forwarded.length, countAfterMatch + 1, 'live pass-through after match');

  // Return to idle after silence, then feed different speaker B -> blocked, 0 chunks forwarded!
  for (const c of sliceChunks(silence(0.48))) gate.push(c);
  const beforeOther = forwarded.length;
  const bChunks = sliceChunks(synthVoice({ seconds: 1.2, f0: 255, formants: [780, 2200, 3250] }));
  for (const c of bChunks) gate.push(c);
  assert.equal(forwarded.length, beforeOther, 'unrecognized speaker audio is completely dropped');
  assert.equal(statuses.at(-1).state, 'blocked');

  // When disabled, passes everything through immediately with 0ms buffering.
  gate.setEnabled(false);
  gate.push(bChunks[0]);
  assert.equal(forwarded.length, beforeOther + 1, 'bypassed when disabled');
}

console.log('voiceprint tests: passed');
