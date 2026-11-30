// The wake word's name: what can be saved, and why not. Run: npm test
import assert from 'node:assert/strict';
import { DEFAULT_WAKE_NAME, cleanWakeName, wakeName } from '../wakename.mjs';

assert.equal(DEFAULT_WAKE_NAME, 'Maya');
assert.deepEqual(cleanWakeName('Maya'), { ok: true, name: '' }, 'Maya is the default');
assert.deepEqual(cleanWakeName('  maya '), { ok: true, name: '' });
assert.deepEqual(cleanWakeName('Hey Maya'), { ok: true, name: '' }, 'the greeting is dropped');
assert.deepEqual(cleanWakeName('Jarvis'), { ok: true, name: 'Jarvis' });
assert.deepEqual(cleanWakeName('  jarvis '), { ok: true, name: 'Jarvis' });
assert.deepEqual(cleanWakeName('Hey Jarvis'), { ok: true, name: 'Jarvis' }, 'the greeting is dropped');
assert.deepEqual(cleanWakeName('hi, NOVA'), { ok: true, name: 'Nova' });
assert.equal(cleanWakeName('Zoë').ok, false, 'under 4 letters');
assert.deepEqual(cleanWakeName('Chloë'), { ok: true, name: 'Chloë' }, 'letters beyond English');
assert.deepEqual(cleanWakeName(''), { ok: true, name: '' }, 'empty: back to Maya');
for (const bad of ['Bob', 'Mr Maya', 'R2D2', 'Ma-ya', 'okay', 'Alexa', 'x'.repeat(21)]) {
  const r = cleanWakeName(bad);
  assert.equal(r.ok, false, `${bad} is refused`);
  assert.ok(r.why.length > 5, 'with a reason');
}
assert.equal(wakeName({}), 'Maya');
assert.equal(wakeName({ wakeName: 'Nova' }), 'Nova');
console.log('wake name tests: passed');
