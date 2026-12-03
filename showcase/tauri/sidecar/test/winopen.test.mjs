// Opening apps on Windows (tools.mjs winOpen): a name that isn't on PATH is looked up in the Start menu (#81), and one
// that's nowhere still says "Unable to find application" for the open tool's message. Runs on Windows only (CI).
import assert from 'node:assert/strict';
import { resolveWinApp, winOpen } from '../tools.mjs';

assert.equal(resolveWinApp('Google Chrome'), 'chrome');
assert.equal(resolveWinApp('Microsoft Edge'), 'msedge');
assert.equal(resolveWinApp('VS Code'), 'code');
assert.equal(resolveWinApp('Spotify'), 'Spotify');

if (process.platform !== 'win32') {
  console.log('winopen tests: alias checks passed (launch test Windows only)');
} else {
  const r = await winOpen('Roamies No Such App 7f3a');
  assert.ok(r.err, 'fails'); assert.match(r.stderr, /Unable to find application/);
  console.log('winopen tests: passed');
}
