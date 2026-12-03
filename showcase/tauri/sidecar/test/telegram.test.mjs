import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { redact } from '../diagnostics.mjs';
import {
  TELEGRAM_API,
  createTelegramBridge,
  generatePairCode,
  searchBrainNotes,
  verifyTelegramToken,
} from '../telegram.mjs';

const VALID_TOKEN = '123456789:AAHdqTcvCH1vGWJxfSeofSAs0K5PALDsaw';

// 1. Token verification succeeds on valid response and never leaks token on 401.
{
  const ok = await verifyTelegramToken(VALID_TOKEN, {
    fetchImpl: async (url) => {
      assert.equal(url, `${TELEGRAM_API}/bot${VALID_TOKEN}/getMe`);
      return new Response(JSON.stringify({ ok: true, result: { id: 42, username: 'maya_test_bot' } }), { status: 200 });
    },
  });
  assert.deepEqual(ok, { ok: true, id: 42, username: 'maya_test_bot' });

  const bad = await verifyTelegramToken(VALID_TOKEN, {
    fetchImpl: async () => new Response(JSON.stringify({ ok: false, error_code: 401, description: 'Unauthorized' }), { status: 401 }),
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.authError, true);
  assert.ok(!bad.error.includes(VALID_TOKEN), 'token is never echoed in error message');
}

// 2. Unpaired bridge silently drops random chats and expired/wrong pairing codes, then locks on valid /pair CODE.
{
  let t = 1000;
  const sent = [];
  const paired = [];
  const code = generatePairCode();
  assert.match(code, /^[0-9A-F]{6}$/);

  const bridge = createTelegramBridge({
    token: VALID_TOKEN,
    pairCode: code,
    pairExpiresAt: t + 60_000,
    now: () => t,
    fetchImpl: async (url, init) => {
      sent.push({ url, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
    onPaired: (chatId, user) => paired.push({ chatId, user }),
  });

  // Non-/pair while unpaired -> dropped with 0 replies.
  assert.deepEqual(await bridge.handleUpdate({ message: { chat: { id: 111 }, text: '/status' } }), { accepted: false, reason: 'unpaired' });
  assert.deepEqual(await bridge.handleUpdate({ message: { chat: { id: 111 }, text: '/pair WRONG1' } }), { accepted: false, reason: 'unpaired' });
  assert.equal(sent.length, 0);

  // Valid /pair <CODE> pairs exclusively.
  const res = await bridge.handleUpdate({ message: { chat: { id: 999 }, from: { username: 'fardin' }, text: `/pair ${code.toLowerCase()}` } });
  assert.equal(res.accepted, true);
  assert.equal(res.action, 'paired');
  assert.deepEqual(paired, [{ chatId: '999', user: 'fardin' }]);
  assert.equal(bridge.getChatId(), '999');
  assert.equal(sent.length, 1);

  // Strict allowedChatId rejection for any other user.
  const stranger = await bridge.handleUpdate({ message: { chat: { id: 555 }, text: '/list' } });
  assert.deepEqual(stranger, { accepted: false, reason: 'unauthorized' });
  assert.equal(sent.length, 1, 'no message sent to unauthorized chat');
}

// 3. Expired pairing code is rejected.
{
  const bridge = createTelegramBridge({
    token: VALID_TOKEN,
    pairCode: 'ABCDEF',
    pairExpiresAt: 5000,
    now: () => 5001,
  });
  const res = await bridge.handleUpdate({ message: { chat: { id: 100 }, text: '/pair ABCDEF' } });
  assert.deepEqual(res, { accepted: false, reason: 'unpaired' });
}

// 4. Remote commands (/status, /list, /remind, /brain, /agents, /help) + rate limiting + Brain file search.
{
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'maya-tg-brain-'));
  await fs.writeFile(path.join(tmp, 'notes.md'), 'Maya v2.0 Roadmap: Phase E adds MCP presets and a private Telegram bot bridge.', 'utf8');
  const notes = await searchBrainNotes(tmp, 'telegram bridge');
  assert.equal(notes.length, 1);
  assert.equal(notes[0].file, 'notes.md');

  let t = 10_000;
  const sent = [];
  const added = [];
  const bridge = createTelegramBridge({
    token: VALID_TOKEN,
    allowedChatId: '777',
    maxPerMinute: 12,
    now: () => t,
    fetchImpl: async (url, init) => {
      sent.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    },
    handlers: {
      status: async () => 'Model: Gemini 3.1 Flash Lite · Ready',
      list: async () => '- Finish Phase E',
      remind: async (item) => { added.push(item); return `Saved reminder: ${item}`; },
      brain: async (q) => (await searchBrainNotes(tmp, q)).map((h) => `${h.file}: ${h.snippet}`).join('\n'),
      agents: async () => 'No agents active.',
    },
  });

  const upd = (text) => bridge.handleUpdate({ message: { chat: { id: 777 }, text } });
  assert.match((await upd('/help')).reply, /\/status/);
  assert.match((await upd('/status')).reply, /Flash Lite/);
  assert.match((await upd('/list')).reply, /Finish Phase E/);
  assert.match((await upd('/remind Buy milk')).reply, /Saved reminder: Buy milk/);
  assert.deepEqual(added, ['Buy milk']);
  assert.match((await upd('/brain roadmap')).reply, /notes\.md/);
  assert.match((await upd('/agents')).reply, /No agents active/);

  // Remaining 6 calls reach 12/min limit; 13th is rate-limited.
  for (let i = 0; i < 6; i++) {
    const ok = await upd('/status');
    assert.equal(ok.accepted, true);
  }
  const throttled = await upd('/status');
  assert.deepEqual(throttled, { accepted: false, reason: 'rate_limited' });

  await fs.rm(tmp, { recursive: true, force: true });
}

// 5. Diagnostics redaction scrubs Telegram bot URLs cleanly.
{
  const scrubbed = redact(`GET ${TELEGRAM_API}/bot${VALID_TOKEN}/getUpdates`);
  assert.equal(scrubbed, `GET ${TELEGRAM_API}/<token>/getUpdates`);
  assert.ok(!scrubbed.includes(VALID_TOKEN));
}

console.log('telegram tests: passed');
