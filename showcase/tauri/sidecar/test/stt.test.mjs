import assert from 'node:assert/strict';
import {
  DEFAULT_STT_PROMPT,
  GROQ_STT_MODEL,
  GROQ_STT_MODELS_URL,
  GROQ_STT_URL,
  buildGroqMultipart,
  checkGroqKey,
  encodePcm16Wav,
  transcribeWithGroq,
} from '../stt.mjs';

// 1. WAV encoding produces standard 44-byte RIFF/WAVE header + exact PCM payload size.
{
  const pcm = new Float32Array([0, 0.5, -0.5, 1.0, -1.0]);
  const wav = encodePcm16Wav(pcm, 16000);
  assert.equal(wav.length, 44 + pcm.length * 2, 'header + 16-bit mono samples');
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE');
  assert.equal(wav.toString('ascii', 12, 16), 'fmt ');
  assert.equal(wav.readUInt16LE(20), 1, 'PCM format = 1');
  assert.equal(wav.readUInt16LE(22), 1, 'channels = 1');
  assert.equal(wav.readUInt32LE(24), 16000, 'sampleRate = 16000');
  assert.equal(wav.readUInt16LE(34), 16, 'bitsPerSample = 16');
  assert.equal(wav.toString('ascii', 36, 40), 'data');
  assert.equal(wav.readUInt32LE(40), pcm.length * 2, 'data byte size');
  assert.equal(wav.readInt16LE(44), 0);
  assert.equal(wav.readInt16LE(44 + 6), 32767);
  assert.equal(wav.readInt16LE(44 + 8), -32767);
}

// 2. Multipart payload includes whisper-large-v3-turbo, optional language, and Banglish hint prompt.
{
  const wav = encodePcm16Wav(Buffer.alloc(320));
  const formBn = buildGroqMultipart({ wav, language: 'bn' });
  assert.equal(formBn.get('model'), GROQ_STT_MODEL);
  assert.equal(formBn.get('language'), 'bn');
  assert.equal(formBn.get('prompt'), DEFAULT_STT_PROMPT);
  assert.equal(formBn.get('temperature'), '0');
  assert.ok(formBn.get('file'), 'WAV file part attached');

  const formAuto = buildGroqMultipart({ wav, language: 'auto' });
  assert.equal(formAuto.get('language'), null, 'auto mode omits fixed language so Groq auto-detects Bangla/Banglish/English');
}

// 3. transcribeWithGroq hits Groq URL with Bearer header and returns transcribed text cleanly.
{
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ text: 'eta bangla te bujhao please' }), { status: 200 });
  };
  const wav = encodePcm16Wav(Buffer.alloc(320));
  const r = await transcribeWithGroq({ wav, apiKey: 'gsk_test_123456', language: 'auto', fetchImpl: fakeFetch });
  assert.equal(r.ok, true);
  assert.equal(r.text, 'eta bangla te bujhao please');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, GROQ_STT_URL);
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer gsk_test_123456');
}

// 4. Graceful non-throwing failure modes (429 rate limit, 401 bad key, network error, empty buffer).
{
  const wav = encodePcm16Wav(Buffer.alloc(320));
  const rateLimit = await transcribeWithGroq({
    wav,
    apiKey: 'gsk_test',
    fetchImpl: async () => new Response(JSON.stringify({ error: { message: 'Rate limit reached' } }), { status: 429 }),
  });
  assert.deepEqual({ ok: rateLimit.ok, status: rateLimit.status, rateLimited: rateLimit.rateLimited }, { ok: false, status: 429, rateLimited: true });

  const badAuth = await checkGroqKey('gsk_bad', {
    fetchImpl: async (url) => {
      assert.equal(url, GROQ_STT_MODELS_URL);
      return new Response('{}', { status: 401 });
    },
  });
  assert.equal(badAuth.ok, false);
  assert.equal(badAuth.reason, 'key');

  const offline = await transcribeWithGroq({
    wav,
    apiKey: 'gsk_test',
    fetchImpl: async () => { throw new Error('ECONNRESET'); },
  });
  assert.equal(offline.ok, false);
  assert.match(offline.error, /ECONNRESET/);

  const tiny = await transcribeWithGroq({ wav: Buffer.alloc(10), apiKey: 'gsk_test' });
  assert.equal(tiny.ok, false);
}

console.log('stt tests: passed');
