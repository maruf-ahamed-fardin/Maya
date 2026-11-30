import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GEMINI_MODELS, GEMINI_VOICES } from '../gemini.mjs';
import { cleanWakeName } from '../wakename.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

for (const name of ['settings.gemini.example.json', 'settings.local.example.json']) {
  const raw = fs.readFileSync(path.join(ROOT, 'docs', name), 'utf8');
  assert.doesNotMatch(raw, /AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z]{20,}/, `${name} must not contain real API keys`);
  const cfg = JSON.parse(raw);
  assert.equal(cfg.look, 'maya', `${name} defaults to maya look`);
  assert.equal(cfg.wakeWord, true, `${name} enables wakeWord`);
  assert.equal(cleanWakeName(cfg.wakeName).ok, true, `${name} has valid wakeName`);
  assert.equal(cfg.allowActions, false, `${name} starts with allowActions off for safety`);
  assert.ok(cfg.keys && cfg.keys.summon === 'Control+Shift+KeyS', `${name} includes Windows shortcuts`);
}

const gemini = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'settings.gemini.example.json'), 'utf8'));
assert.equal(gemini.provider, 'gemini');
assert.equal(gemini.tts, 'gemini');
assert.equal(gemini.replies, 'voice');
assert.ok(GEMINI_MODELS.includes(gemini.geminiModel), 'geminiModel is a supported Gemini TTS model');
assert.ok(GEMINI_VOICES.some((v) => v.id === gemini.geminiVoices.maya), 'maya Gemini voice is valid');

const local = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'settings.local.example.json'), 'utf8'));
assert.equal(local.provider, 'local');

console.log('settings examples tests: passed');
