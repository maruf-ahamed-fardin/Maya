// Second brain folder validation, location detection, AGENTS.md loading, and scaffolding. Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { RULES_MAX, checkSecondBrain, createBrain, resolveBrain, rulesOf, secondBrainBlock } from '../secondbrain.mjs';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'maya-brain-test-'));
process.on('exit', () => fs.rmSync(TMP, { recursive: true, force: true }));
const home = path.join(TMP, 'home');
fs.mkdirSync(home, { recursive: true });

// Rejects empty, relative, home itself, and paths outside home.
assert.equal(checkSecondBrain('', home).ok, false);
assert.equal(checkSecondBrain('Notes', home).ok, false);
assert.equal(checkSecondBrain(home, home).ok, false);
assert.equal(checkSecondBrain(TMP, home).ok, false);

// Scaffolding creates starter folders and AGENTS.md without overwriting existing files.
const notesDir = path.join(home, 'Notes');
const created = createBrain(notesDir, home);
assert.equal(created.ok, true);
assert.ok(fs.existsSync(path.join(notesDir, 'AGENTS.md')));
assert.ok(fs.existsSync(path.join(notesDir, '_raw')));
assert.ok(fs.existsSync(path.join(notesDir, '_context', 'index.md')));
assert.ok(fs.existsSync(path.join(notesDir, '.agents', 'skills')));

// Resolve works with both string shorthand ("~/Notes") and object config.
const b1 = resolveBrain('~/Notes', home);
assert.equal(b1.root, notesDir);
assert.equal(b1.raw, path.join(notesDir, '_raw'));
assert.equal(b1.context, path.join(notesDir, '_context'));
assert.equal(b1.skills, path.join(notesDir, '.agents', 'skills'));

const b2 = resolveBrain({ root: notesDir }, home);
assert.equal(b2.raw, b1.raw);

// Prompt block includes folder roles and AGENTS.md text (capped at RULES_MAX).
const block = secondBrainBlock(b1);
assert.match(block, /Second brain/);
assert.match(block, /_raw/);
assert.match(block, /Cite `_raw\/`, never edit it/);

fs.writeFileSync(path.join(notesDir, 'AGENTS.md'), 'A'.repeat(RULES_MAX + 500));
const big = secondBrainBlock(b1);
assert.ok(big.includes('…(truncated)'), 'oversized AGENTS.md is capped');
assert.equal(rulesOf(notesDir).file, 'AGENTS.md');
assert.equal(secondBrainBlock(null), '');

console.log('secondbrain tests: passed');
