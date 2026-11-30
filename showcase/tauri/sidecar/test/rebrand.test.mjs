// OAuth sign-in callback page rebranding for Maya (rebrand.mjs). Run: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { REBRAND, rebrandFiles } from '../rebrand.mjs';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maya-rebrand-'));
try {
  const a = path.join(dir, 'a.mjs'), b = path.join(dir, 'b.mjs');
  fs.writeFileSync(a, `const x = "${REBRAND[0][0]}";`);
  fs.writeFileSync(b, `const y = '${REBRAND[1][0]}';`);
  rebrandFiles([a, b]);
  assert.ok(fs.readFileSync(a, 'utf8').includes("You're signed in to Maya."));
  assert.ok(fs.readFileSync(b, 'utf8').includes('return to Maya.'));
  assert.throws(() => rebrandFiles([a]), /not found/);
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('rebrand tests: passed');
