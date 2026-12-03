import assert from 'node:assert/strict';
import {
  DESKTOP_TASK_TOOL,
  GEMINI_LIVE_MODELS,
  GEMINI_LIVE_RATE,
  GEMINI_LIVE_WS,
  GeminiLiveCall,
  GeminiLiveClient,
  buildLiveCallSetup,
  buildLiveSetup,
  canUseFastLive,
  liveSystemPrompt,
  liveThinkingConfig,
  needsDesktopTool,
  wantsCallEnd,
} from '../geminilive.mjs';

const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const b64 = (bytes) => Buffer.from(bytes).toString('base64');

// 1. Setup payload structure matches BidiGenerateContentSetup with AUDIO modality, voice & outputAudioTranscription.
{
  const s = buildLiveSetup({ model: 'gemini-2.5-flash-native-audio-preview-12-2025', voice: 'Sulafat', systemInstruction: 'Be concise.' });
  assert.equal(s.setup.model, 'models/gemini-2.5-flash-native-audio-preview-12-2025');
  assert.deepEqual(s.setup.generationConfig.responseModalities, ['AUDIO']);
  assert.equal(s.setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Sulafat');
  assert.deepEqual(s.setup.generationConfig.thinkingConfig, { thinkingBudget: 0 });
  assert.deepEqual(s.setup.outputAudioTranscription, {});
  assert.deepEqual(s.setup.systemInstruction, { parts: [{ text: 'Be concise.' }] });
  const s2 = buildLiveSetup({ model: 'models/gemini-3.8-live', voice: 'Aoede' });
  assert.equal(s2.setup.model, 'models/gemini-3.8-live');
  assert.deepEqual(s2.setup.generationConfig.thinkingConfig, { thinkingLevel: 'MINIMAL' });
  assert.equal('systemInstruction' in s2.setup, false);
  const s3 = buildLiveSetup({ model: 'gemini-2.5-flash-native-audio-preview-12-2025', disableThinking: false });
  assert.equal('thinkingConfig' in s3.setup.generationConfig, false);
  assert.deepEqual(liveThinkingConfig('gemini-2.5-flash-native-audio-preview-12-2025'), { thinkingBudget: 0 });
  assert.deepEqual(liveThinkingConfig('gemini-3.8-live'), { thinkingLevel: 'MINIMAL' });
}

// 2. Desktop tool router: pure conversation stays on fast path; desktop/web/memory/Bangla tool asks route to Agent.
for (const msg of ['Hi Maya, kemon acho?', 'Tell me a quick joke', 'আমি একটু মন খারাপ করে আছি', 'What is photosynthesis?']) {
  assert.equal(needsDesktopTool(msg), false, `conversational: ${msg}`);
}
for (const msg of [
  'Open Chrome for me',
  'Search the web for weather in Dhaka',
  'Remind me to call mom at 6',
  'Remember that my exam is Friday',
  'Draw a flowchart of HTTP',
  'Take a screenshot of my window',
  'Run npm test in terminal',
  'Chrome kholo',
  'Amar screen e ki ache dekho',
  'আমাকে একটা রিমাইন্ডার দাও',
  'ইউটিউব খোলো',
  'আমার স্ক্রিন দেখো',
]) {
  assert.equal(needsDesktopTool(msg), true, `needs tool: ${msg}`);
}

// 3. canUseFastLive gating checks all safety and config constraints.
{
  const base = {
    text: 'Hey Maya, how is my day looking?',
    byVoice: true,
    config: { provider: 'gemini', liveFast: true },
    ttsId: 'gemini',
    voiceOn: true,
    hasKey: true,
    wantsAgentFn: () => false,
    jobKindsFn: () => [],
  };
  assert.equal(canUseFastLive(base), true);
  assert.equal(canUseFastLive({ ...base, byVoice: false }), false, 'typed requests keep normal path');
  assert.equal(canUseFastLive({ ...base, config: { provider: 'gemini', liveFast: false } }), false, 'toggle disables it');
  assert.equal(canUseFastLive({ ...base, config: { provider: 'anthropic', liveFast: true } }), false, 'only Gemini provider');
  assert.equal(canUseFastLive({ ...base, ttsId: 'fish' }), false, 'only Gemini TTS');
  assert.equal(canUseFastLive({ ...base, image: { data: '...' } }), false, 'screen snaps need Agent');
  assert.equal(canUseFastLive({ ...base, text: 'Open Notepad please' }), false, 'tool requests need Agent');
  assert.equal(canUseFastLive({ ...base, wantsAgentFn: () => true }), false, 'background agent requests need Agent');
  assert.equal(canUseFastLive({ ...base, jobKindsFn: () => ['code'] }), false, 'heavy job requests need Agent');
}

// 4. liveSystemPrompt builds concise spoken prompt, appends goodbye hint on ending, and instructs Live Call to use run_desktop_task for vision/tasks.
{
  const p = liveSystemPrompt({ name: 'Maya', style: 'warm', userName: 'Fardin', live: { on: true, ending: true }, facts: ['Likes tea', 'Studies CSE'] });
  assert.match(p, /You are Maya/);
  assert.match(p, /Fardin/);
  assert.match(p, /Likes tea; Studies CSE/);
  assert.match(p, /warm goodbye only/);
  assert.doesNotMatch(p, /run_desktop_task/);
  const pCall = liveSystemPrompt({ name: 'Maya', userName: 'Fardin', includeTools: true });
  assert.match(pCall, /CAN see the user screen/);
  assert.match(pCall, /run_desktop_task/);
  const pScreen = liveSystemPrompt({ name: 'Maya', userName: 'Fardin', includeTools: true, screenShare: true });
  assert.match(pScreen, /incoming video frames/);
  assert.match(DESKTOP_TASK_TOOL.functionDeclarations[0].description, /screenshot|screen/i);
}

// Fake WebSocket harness for GeminiLiveClient tests.
function makeHarness() {
  const sockets = [];
  class FakeWS {
    constructor(url) {
      this.url = url;
      this.sent = [];
      this.closed = false;
      this.index = sockets.length;
      sockets.push(this);
    }
    send(data) { this.sent.push(JSON.parse(data)); }
    close() {
      if (this.closed) return;
      this.closed = true;
      this.onclose?.({});
    }
    serverOpen() { this.onopen?.(); }
    serverJson(obj) { this.onmessage?.({ data: JSON.stringify(obj) }); }
    serverBufferJson(obj) { this.onmessage?.({ data: Buffer.from(JSON.stringify(obj), 'utf8') }); }
    serverArrayBufferJson(obj) {
      const buf = Buffer.from(JSON.stringify(obj), 'utf8');
      this.onmessage?.({ data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) });
    }
  }
  return { FakeWS, sockets };
}

// 5. prewarm + ask reuses warm socket, decodes binary frames, carries odd PCM bytes, keeps socket warm across turns.
{
  const { FakeWS, sockets } = makeHarness();
  const client = new GeminiLiveClient({ WebSocketImpl: FakeWS, models: ['m1', 'm2'] });

  const pw = client.prewarm({ key: 'AIza-free', voice: 'Sulafat', system: 'Short.' });
  assert.equal(sockets.length, 1);
  assert.equal(sockets[0].url, `${GEMINI_LIVE_WS}?key=AIza-free`);
  sockets[0].serverOpen();
  assert.equal(sockets[0].sent[0].setup.model, 'models/m1');
  assert.equal(sockets[0].sent[0].setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Sulafat');
  sockets[0].serverBufferJson({ setupComplete: {} });
  assert.equal(await pw, true);

  // Turn 1 reuses warm socket[0], streams odd-byte PCM chunks & custom rate & ArrayBuffer transcript.
  const gotAudio = [], gotText = [];
  const t1 = client.ask({
    key: 'AIza-free', voice: 'Sulafat', system: 'Short.', text: 'Hi Maya!',
    onAudio: (pcm, rate) => gotAudio.push({ bytes: [...pcm], rate }),
    onText: (d) => gotText.push(d),
  });
  await tick();
  assert.equal(sockets.length, 1, 'warm socket reused without opening a second socket');
  assert.deepEqual(sockets[0].sent[1], {
    clientContent: { turns: [{ role: 'user', parts: [{ text: 'Hi Maya!' }] }], turnComplete: true },
  });
  sockets[0].serverArrayBufferJson({
    serverContent: {
      outputTranscription: { text: 'Hey ' },
      modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: b64([1, 2, 3]) } }] },
    },
  });
  sockets[0].serverJson({
    serverContent: {
      outputTranscription: { text: 'there!' },
      modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm', data: b64([4, 5, 6]) } }] },
      turnComplete: true,
    },
  });
  const res1 = await t1;
  assert.equal(res1.ok, true);
  assert.equal(res1.heard, true);
  assert.equal(res1.text, 'Hey there!');
  assert.equal(res1.model, 'm1');
  assert.deepEqual(gotAudio, [{ bytes: [1, 2], rate: 24000 }, { bytes: [3, 4, 5, 6], rate: GEMINI_LIVE_RATE }]);
  assert.deepEqual(gotText, ['Hey ', 'there!']);

  // Turn 2 also reuses warm socket[0].
  const t2 = client.ask({ key: 'AIza-free', voice: 'Sulafat', system: 'Short.', text: 'Next?' });
  await tick();
  assert.equal(sockets.length, 1, 'still warm after Turn 1');
  sockets[0].serverJson({ serverContent: { outputTranscription: { text: 'Yes!' }, turnComplete: true } });
  const res2 = await t2;
  assert.equal(res2.ok, true);
  assert.equal(res2.text, 'Yes!');

  // Changing voice closes old socket and opens a new one.
  const t3 = client.ask({ key: 'AIza-free', voice: 'Aoede', system: 'Short.', text: 'New voice' });
  await tick();
  assert.equal(sockets[0].closed, true);
  assert.equal(sockets.length, 2);
  sockets[1].serverOpen();
  sockets[1].serverJson({ setupComplete: {} });
  await tick();
  assert.equal(sockets[1].sent[0].setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Aoede');
  sockets[1].serverJson({ serverContent: { outputTranscription: { text: 'Hi!' }, turnComplete: true } });
  assert.equal((await t3).ok, true);
  client.reset();
}

// 6. Automatic fallback from models[0] to models[1] when models[0] fails before setupComplete; pre-audio total failure returns ok:false.
{
  const { FakeWS, sockets } = makeHarness();
  const client = new GeminiLiveClient({ WebSocketImpl: FakeWS, models: GEMINI_LIVE_MODELS });
  const ask = client.ask({ key: 'k', voice: 'Sulafat', system: 'S', text: 'Hello' });
  await tick();
  assert.equal(sockets.length, 1);
  sockets[0].serverOpen();
  sockets[0].serverJson({ error: { message: 'model not found' } });
  await tick();
  assert.equal(sockets.length, 2, 'falls back to second model');
  assert.equal(sockets[1].url.includes('BidiGenerateContent'), true);
  sockets[1].serverOpen();
  assert.equal(sockets[1].sent[0].setup.model, `models/${GEMINI_LIVE_MODELS[1]}`);
  sockets[1].serverJson({ setupComplete: {} });
  await tick();
  sockets[1].serverJson({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm', data: b64([9, 8]) } }] }, turnComplete: true } });
  const res = await ask;
  assert.equal(res.ok, true);
  assert.equal(res.model, GEMINI_LIVE_MODELS[1]);
  client.reset();

  // Total pre-audio failure returns ok:false so caller can fall back to Agent.
  const h2 = makeHarness();
  const failing = new GeminiLiveClient({ WebSocketImpl: h2.FakeWS, models: ['bad1', 'bad2'] });
  const pFail = failing.ask({ key: 'k', voice: 'Sulafat', system: 'S', text: 'Hello' });
  await tick();
  h2.sockets[0].onerror?.();
  await tick();
  h2.sockets[1].onerror?.();
  const rFail = await pFail;
  assert.equal(rFail.ok, false);
  assert.equal(rFail.heard, false);
}

// 7. AbortSignal cancels immediately and closes the socket.
{
  const { FakeWS, sockets } = makeHarness();
  const client = new GeminiLiveClient({ WebSocketImpl: FakeWS, models: ['m1'] });
  const ctl = new AbortController();
  const p = client.ask({ key: 'k', voice: 'Sulafat', system: 'S', text: 'Cancel me', signal: ctl.signal });
  await tick();
  sockets[0].serverOpen();
  sockets[0].serverJson({ setupComplete: {} });
  await tick();
  ctl.abort();
  const r = await p;
  assert.equal(r.ok, false);
  assert.equal(r.aborted, true);
  assert.equal(sockets[0].closed, true);
}

// 8. Audio-to-Audio GeminiLiveCall: VAD + barge-in + realtimeInput + transcriptions + desktop tool bridge + fallback.
{
  const setup = buildLiveCallSetup({ model: 'gemini-2.5-flash-native-audio-preview-12-2025', voice: 'Sulafat', systemInstruction: 'Natural.' });
  assert.deepEqual(setup.setup.generationConfig.thinkingConfig, { thinkingBudget: 0 });
  assert.deepEqual(setup.setup.inputAudioTranscription, {});
  assert.deepEqual(setup.setup.outputAudioTranscription, {});
  assert.equal(setup.setup.realtimeInputConfig.activityHandling, 'START_OF_ACTIVITY_INTERRUPTS');
  assert.equal(setup.setup.realtimeInputConfig.automaticActivityDetection.prefixPaddingMs, 60);
  assert.equal(setup.setup.realtimeInputConfig.automaticActivityDetection.silenceDurationMs, 200);
  assert.deepEqual(setup.setup.tools, [DESKTOP_TASK_TOOL]);

  const { FakeWS, sockets } = makeHarness();
  const call = new GeminiLiveCall({ WebSocketImpl: FakeWS, models: ['m1', 'm2'] });
  const events = { ready: 0, audio: [], inText: [], outText: [], interrupted: 0, turns: 0, tools: [] };

  const startP = call.start({
    key: 'AIza-live',
    voice: 'Sulafat',
    system: 'Natural.',
    onReady: () => events.ready++,
    onAudio: (pcm, rate) => events.audio.push({ bytes: [...pcm], rate }),
    onInputText: (t) => events.inText.push(t),
    onOutputText: (t) => events.outText.push(t),
    onInterrupted: () => events.interrupted++,
    onTurnComplete: () => events.turns++,
    onToolCall: (fc) => events.tools.push(fc),
  });
  await tick();
  // First model fails -> falls back automatically to m2!
  sockets[0].serverOpen();
  sockets[0].serverJson({ error: { message: 'unavailable' } });
  await tick();
  assert.equal(sockets.length, 2);
  // Queue one audio chunk before setupComplete: flushed as soon as setupComplete arrives.
  call.sendAudio(b64([10, 20]), 16000);
  sockets[1].serverOpen();
  sockets[1].serverBufferJson({ setupComplete: {} });
  const started = await startP;
  assert.equal(started.ok, true);
  assert.equal(started.model, 'm2');
  assert.equal(events.ready, 1);
  assert.deepEqual(sockets[1].sent[1], {
    realtimeInput: { audio: { mimeType: 'audio/pcm;rate=16000', data: b64([10, 20]) } },
  });

  // Live audio in, transcriptions, native 24kHz PCM out (odd-byte aligned), barge-in, tool call, turnComplete.
  call.sendAudio(b64([30, 40]), 16000);
  assert.equal(sockets[1].sent.length, 3);
  sockets[1].serverJson({
    serverContent: {
      inputTranscription: { text: 'Maya, chrome kholo' },
      outputTranscription: { text: 'Opening Chrome.' },
      modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: b64([1, 2, 3]) } }] },
    },
  });
  sockets[1].serverJson({
    serverContent: {
      modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: b64([4, 5, 6]) } }] },
      turnComplete: true,
    },
  });
  sockets[1].serverJson({ serverContent: { interrupted: true } });
  sockets[1].serverJson({ toolCall: { functionCalls: [{ id: 'tc1', name: 'run_desktop_task', args: { request: 'Open Chrome' } }] } });
  await tick();
  assert.deepEqual(events.inText, ['Maya, chrome kholo']);
  assert.deepEqual(events.outText, ['Opening Chrome.']);
  assert.deepEqual(events.audio, [{ bytes: [1, 2], rate: 24000 }, { bytes: [3, 4, 5, 6], rate: 24000 }]);
  assert.equal(events.turns, 1);
  assert.equal(events.interrupted, 1);
  assert.equal(events.tools.length, 1);
  assert.equal(events.tools[0].id, 'tc1');

  assert.equal(call.sendToolResponse([{ id: 'tc1', name: 'run_desktop_task', response: { result: 'Opened Chrome.' } }]), true);
  assert.deepEqual(sockets[1].sent.at(-1), {
    toolResponse: { functionResponses: [{ id: 'tc1', name: 'run_desktop_task', response: { result: 'Opened Chrome.' } }] },
  });

  // Live video screen-share frame streaming via realtimeInput.video.
  assert.equal(call.sendVideoFrame(b64([255, 216, 255])), true);
  assert.deepEqual(sockets[1].sent.at(-1), {
    realtimeInput: { video: { mimeType: 'image/jpeg', data: b64([255, 216, 255]) } },
  });
  assert.equal(call.sendVideoFrame(''), false);

  call.stop();
  assert.equal(call.active, false);
  assert.equal(call.sendVideoFrame(b64([1, 2])), false);
  assert.equal(sockets[1].closed, true);
}

// 9. Automatic thinkingConfig fallback if a Live model rejects thinkingConfig during setup.
{
  const { FakeWS, sockets } = makeHarness();
  const call = new GeminiLiveCall({ WebSocketImpl: FakeWS, models: ['gemini-2.5-flash-native-audio-preview-12-2025'] });
  const p = call.start({ key: 'AIza-test', voice: 'Sulafat' });
  await tick();
  assert.equal(sockets.length, 1);
  sockets[0].serverOpen();
  assert.deepEqual(sockets[0].sent[0].setup.generationConfig.thinkingConfig, { thinkingBudget: 0 });
  sockets[0].serverJson({ error: { message: 'Unknown name "thinkingConfig" in generationConfig' } });
  await tick();
  assert.equal(sockets.length, 2, 'retries same model without thinkingConfig');
  sockets[1].serverOpen();
  assert.equal('thinkingConfig' in sockets[1].sent[0].setup.generationConfig, false);
  sockets[1].serverJson({ setupComplete: {} });
  const r = await p;
  assert.equal(r.ok, true);
  call.stop();
}

// 10. Voice hang-up detection (English, Banglish, and Bangla) ends Live Call cleanly without false positives.
for (const phrase of ['End call', 'please end the live call', 'hang up now', 'call bondho koro', 'call kete dao', 'কল বন্ধ করো', 'কল কেটে দাও']) {
  assert.equal(wantsCallEnd(phrase), true, `should end call: ${phrase}`);
}
for (const phrase of ['Hi Maya kemon acho?', 'Call mom at 6', 'Open Chrome for me', 'Amar screen dekho']) {
  assert.equal(wantsCallEnd(phrase), false, `should NOT end call: ${phrase}`);
}

console.log('geminilive tests: passed');
