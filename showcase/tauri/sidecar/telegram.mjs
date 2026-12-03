// Free private Telegram Bot API long-poller: zero hosting cost, strictly gated by paired allowedChatId.
// Never executes arbitrary OS commands or writes arbitrary files; read-only queries + safe reminders only.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export const TELEGRAM_API = 'https://api.telegram.org';
export const PAIR_TTL_MS = 10 * 60_000;

/** Returns 6 uppercase hex characters for single-use Telegram pairing. */
export function generatePairCode() {
  return randomBytes(3).toString('hex').toUpperCase();
}

function safeCodeEqual(a, b) {
  const x = Buffer.from(String(a ?? '').trim().toUpperCase(), 'utf8');
  const y = Buffer.from(String(b ?? '').trim().toUpperCase(), 'utf8');
  if (!x.length || x.length !== y.length) return false;
  return timingSafeEqual(x, y);
}

/** Verifies a Telegram bot token via getMe without throwing or leaking the token in errors. */
export async function verifyTelegramToken(token, { fetchImpl = fetch, timeoutMs = 6000 } = {}) {
  const clean = String(token ?? '').trim();
  if (!/^\d{6,14}:[A-Za-z0-9_-]{25,}$/.test(clean)) {
    return { ok: false, authError: true, error: 'Token format looks wrong (expected 123456:ABC…).' };
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${TELEGRAM_API}/bot${clean}/getMe`, { signal: ctl.signal });
    const data = await res.json().catch(() => null);
    if (res.status === 401 || res.status === 403 || data?.error_code === 401) {
      return { ok: false, authError: true, error: 'Telegram rejected this bot token.' };
    }
    if (!res.ok || !data?.ok || !data?.result) {
      return { ok: false, authError: false, error: data?.description || `Telegram HTTP ${res.status}` };
    }
    return {
      ok: true,
      id: data.result.id,
      username: String(data.result.username || data.result.first_name || 'maya_bot'),
    };
  } catch (e) {
    const msg = e?.name === 'AbortError' ? 'Telegram check timed out.' : 'Could not reach Telegram API.';
    return { ok: false, authError: false, error: msg };
  } finally {
    clearTimeout(timer);
  }
}

/** Safely searches markdown/txt notes inside rootDir without following external trees or throwing. */
export async function searchBrainNotes(rootDir, query, { maxFiles = 120, maxMatches = 5 } = {}) {
  if (!rootDir || !String(query ?? '').trim()) return [];
  const terms = String(query).toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const hits = [];
  let seenFiles = 0;

  async function walk(dir, depth) {
    if (depth > 4 || seenFiles >= maxFiles || hits.length >= maxMatches) return;
    let entries;
    try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
    for (const ent of entries) {
      if (seenFiles >= maxFiles || hits.length >= maxMatches) break;
      if (ent.name === '.git' || ent.name === 'node_modules') continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        await walk(full, depth + 1);
      } else if (/\.(md|txt)$/i.test(ent.name)) {
        seenFiles++;
        let text;
        try { text = await fs.readFile(full, 'utf8'); } catch { continue; }
        const lower = text.toLowerCase();
        if (!terms.every((t) => lower.includes(t))) continue;
        const firstTerm = terms[0];
        const idx = lower.indexOf(firstTerm);
        const start = Math.max(0, idx - 60);
        const snippet = text.slice(start, start + 220).replace(/\s+/g, ' ').trim();
        hits.push({ file: path.relative(rootDir, full) || ent.name, snippet });
      }
    }
  }

  await walk(rootDir, 0);
  return hits;
}

/** Creates a local long-polling Telegram bot bridge locked strictly to one paired allowedChatId. */
export function createTelegramBridge({
  token,
  allowedChatId = '',
  pairCode = '',
  pairExpiresAt = 0,
  handlers = {},
  fetchImpl = fetch,
  now = () => Date.now(),
  maxPerMinute = 12,
  pollTimeoutSec = 25,
  log = () => {},
  onPaired = () => {},
  onError = () => {},
} = {}) {
  const cleanToken = String(token ?? '').trim();
  let offset = 0;
  let active = false;
  let abortCtl = null;
  let chatId = String(allowedChatId ?? '').trim();
  let code = String(pairCode ?? '').trim();
  let codeExp = Number(pairExpiresAt) || 0;
  let hits = [];
  let rateNoticeAt = 0;
  let backoffMs = 2000;

  async function sendMessage(targetChatId, text) {
    if (!cleanToken || !targetChatId || !text) return false;
    try {
      const res = await fetchImpl(`${TELEGRAM_API}/bot${cleanToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: targetChatId, text: String(text).slice(0, 3900) }),
      });
      return !!res?.ok;
    } catch (e) {
      log('telegram_send_error', { code: e?.code ?? 'err' });
      return false;
    }
  }

  async function handleUpdate(update) {
    const msg = update?.message;
    const rawChat = msg?.chat?.id;
    const rawText = msg?.text;
    if (rawChat == null || typeof rawText !== 'string') {
      return { accepted: false, reason: 'ignored' };
    }
    const fromChat = String(rawChat).trim();
    const text = rawText.trim();
    if (!text) return { accepted: false, reason: 'ignored' };

    if (!chatId) {
      const m = text.match(/^\/pair(?:@\w+)?\s+([A-Za-z0-9]{4,16})$/i);
      if (!m || !code || now() > codeExp || !safeCodeEqual(m[1], code)) {
        return { accepted: false, reason: 'unpaired' };
      }
      chatId = fromChat;
      code = '';
      codeExp = 0;
      const username = String(msg.from?.username || msg.from?.first_name || '');
      await onPaired(fromChat, username);
      const reply = 'Paired! Your Telegram chat is now linked exclusively to your Maya assistant. Send /help for commands.';
      await sendMessage(fromChat, reply);
      return { accepted: true, action: 'paired', chatId: fromChat, reply };
    }

    if (fromChat !== chatId) {
      log('telegram_unauthorized', { blocked: true });
      return { accepted: false, reason: 'unauthorized' };
    }

    const t = now();
    hits = hits.filter((ts) => t - ts < 60_000);
    if (hits.length >= maxPerMinute) {
      if (t - rateNoticeAt >= 30_000) {
        rateNoticeAt = t;
        await sendMessage(fromChat, 'Rate limit reached — please wait a minute before sending more commands.');
      }
      return { accepted: false, reason: 'rate_limited' };
    }
    hits.push(t);

    let action = 'brain';
    let reply = '';
    const cmdMatch = text.match(/^\/([a-z0-9_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/i);
    const cmd = cmdMatch ? cmdMatch[1].toLowerCase() : null;
    const arg = cmdMatch ? String(cmdMatch[2] ?? '').trim() : text;

    if (cmd === 'help' || cmd === 'start') {
      action = 'help';
      reply = [
        'Maya Remote Commands:',
        '/status — PC status, active model & focus block',
        '/list — Open reminders & commitments',
        '/remind <text> — Add a reminder',
        '/brain <query> — Search saved facts & Second Brain notes',
        '/agents — Background agents status',
      ].join('\n');
    } else if (cmd === 'status') {
      action = 'status';
      reply = (await handlers.status?.()) || 'Maya is online.';
    } else if (cmd === 'list' || cmd === 'reminders') {
      action = 'list';
      reply = (await handlers.list?.()) || 'No open reminders.';
    } else if (cmd === 'remind') {
      action = 'remind';
      reply = arg ? ((await handlers.remind?.(arg)) || `Added reminder: ${arg}`) : 'Usage: /remind <what to remember>';
    } else if (cmd === 'brain' || cmd === 'search') {
      action = 'brain';
      reply = arg ? ((await handlers.brain?.(arg)) || 'No matching notes or memories found.') : 'Usage: /brain <search query>';
    } else if (cmd === 'agents') {
      action = 'agents';
      reply = (await handlers.agents?.()) || 'No background agents running.';
    } else if (cmd) {
      action = 'unknown';
      reply = 'Unknown command. Send /help to see supported commands.';
    } else {
      action = 'brain';
      reply = (await handlers.brain?.(text)) || 'No matching notes or memories found. Send /help for commands.';
    }

    await sendMessage(fromChat, reply);
    return { accepted: true, action, reply };
  }

  async function pollLoop() {
    while (active) {
      abortCtl = new AbortController();
      try {
        const url = `${TELEGRAM_API}/bot${cleanToken}/getUpdates?offset=${offset}&timeout=${pollTimeoutSec}&allowed_updates=${encodeURIComponent(JSON.stringify(['message']))}`;
        const res = await fetchImpl(url, { signal: abortCtl.signal });
        const data = await res.json().catch(() => null);
        if (res.status === 401 || res.status === 403 || data?.error_code === 401) {
          active = false;
          onError('Invalid or revoked Telegram bot token.');
          return;
        }
        if (!res.ok || !data?.ok) {
          throw new Error(data?.description || `HTTP ${res.status}`);
        }
        backoffMs = 2000;
        for (const upd of data.result ?? []) {
          if (typeof upd.update_id === 'number' && upd.update_id >= offset) offset = upd.update_id + 1;
          await handleUpdate(upd).catch((e) => log('telegram_update_err', { message: String(e?.message ?? e).slice(0, 80) }));
        }
      } catch (e) {
        if (!active || e?.name === 'AbortError') return;
        log('telegram_poll_retry', { backoffMs });
        await new Promise((r) => setTimeout(r, backoffMs));
        backoffMs = Math.min(30_000, Math.round(backoffMs * 2));
      }
    }
  }

  return {
    handleUpdate,
    sendMessage,
    start() {
      if (active || !cleanToken) return;
      active = true;
      pollLoop().catch(() => {});
    },
    stop() {
      active = false;
      abortCtl?.abort();
      abortCtl = null;
    },
    running: () => active,
    setPairing(nextCode, ttlMs = PAIR_TTL_MS) {
      code = String(nextCode ?? '').trim();
      codeExp = now() + ttlMs;
    },
    unpair() {
      chatId = '';
      code = '';
      codeExp = 0;
    },
    getChatId: () => chatId,
  };
}
