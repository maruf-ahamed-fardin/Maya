import assert from 'node:assert/strict';
import { MAX_SELECTION_CHARS, createTools, grabSelectedText } from '../tools.mjs';

// 1. Copies fresh selection and restores prior clipboard cleanly.
{
  let clip = 'old clipboard secret';
  let copyCalled = 0;
  const res = await grabSelectedText({
    copyShortcut: true,
    readClip: async () => clip,
    writeClip: async (next) => { clip = next; return true; },
    triggerCopy: async () => { copyCalled++; clip = 'TypeError: cannot read properties of undefined'; return true; },
    wait: async () => {},
  });
  assert.equal(copyCalled, 1);
  assert.equal(res.source, 'selection');
  assert.equal(res.text, 'TypeError: cannot read properties of undefined');
  assert.equal(res.restored, true);
  assert.equal(clip, 'old clipboard secret', 'prior clipboard restored after reading selection');
}

// 2. Falls back to existing clipboard text without touching clipboard when copy yields same text.
{
  let clip = 'copied manually before shortcut';
  let writes = 0;
  const res = await grabSelectedText({
    copyShortcut: true,
    readClip: async () => clip,
    writeClip: async () => { writes++; return true; },
    triggerCopy: async () => true,
    wait: async () => {},
  });
  assert.equal(res.source, 'clipboard');
  assert.equal(res.text, 'copied manually before shortcut');
  assert.equal(writes, 0);
}

// 3. Caps oversized selections cleanly and handles empty clipboard gracefully.
{
  const huge = 'x'.repeat(MAX_SELECTION_CHARS + 500);
  const big = await grabSelectedText({
    copyShortcut: false,
    readClip: async () => huge,
  });
  assert.equal(big.truncated, true);
  assert.equal(big.text.length, MAX_SELECTION_CHARS);

  const empty = await grabSelectedText({
    copyShortcut: false,
    readClip: async () => '   \n  ',
  });
  assert.equal(empty.source, 'none');
  assert.equal(empty.text, '');
}

// 4. createTools exposes read_selection tool & grabSelection helper cleanly.
{
  const built = createTools({
    allowActions: false,
    ui: () => {},
    ask: async () => false,
    openUrl: async () => {},
    onCommitments: async () => {},
    showList: async () => {},
    fmtWhen: String,
    commitmentsText: () => '',
    userName: 'Test',
  });
  assert.ok(built.tools.some((t) => t.name === 'read_selection'), 'read_selection tool registered');
  assert.equal(typeof built.grabSelection, 'function', 'grabSelection helper exported');
}

console.log('selection tests: passed');
