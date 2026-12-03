import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_ROUTINES,
  describeRoutine,
  executeRoutine,
  loadRoutines,
  matchRoutine,
  normalizeRoutine,
  saveRoutines,
} from '../routines.mjs';

const home = os.homedir();

// 1. Built-in templates load cleanly when routines.json does not exist yet.
{
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'maya-routines-'));
  const file = path.join(tmp, 'routines.json');
  const defaults = loadRoutines(file, { home });
  assert.deepEqual(defaults.map((r) => r.id), DEFAULT_ROUTINES.map((r) => r.id));
  assert.ok(describeRoutine(defaults[0]).includes('Visual Studio Code'));

  const custom = normalizeRoutine({
    name: 'Deep Research',
    trigger: 'research mode',
    steps: [
      { kind: 'open', target: 'https://scholar.google.com' },
      { kind: 'focus', minutes: 50, task: 'Paper review' },
    ],
  }, { home });
  await saveRoutines(file, [...defaults, custom], { home });
  const reloaded = loadRoutines(file, { home });
  assert.equal(reloaded.length, defaults.length + 1);
  assert.equal(reloaded.at(-1).id, 'deep-research');
  await fs.rm(tmp, { recursive: true, force: true });
}

// 2. Banglish and English phrases match routines naturally.
{
  assert.equal(matchRoutine('coding mode on koro', DEFAULT_ROUTINES)?.id, 'coding');
  assert.equal(matchRoutine('Start Study Mode please', DEFAULT_ROUTINES)?.id, 'study');
  assert.equal(matchRoutine('morning brief daw', DEFAULT_ROUTINES)?.id, 'morning');
  assert.equal(matchRoutine('just chatting about weather', DEFAULT_ROUTINES), null);
}

// 3. Safety enforcement blocks scripts, system files, and unsafe links on save AND execution.
{
  assert.throws(() => normalizeRoutine({
    name: 'Evil',
    steps: [{ kind: 'open', target: 'javascript:alert(1)' }],
  }, { home }), /only open web and mail links/i);

  assert.throws(() => normalizeRoutine({
    name: 'Script',
    steps: [{ kind: 'open', target: path.join(home, 'run.ps1') }],
  }, { home }), /script, installer or app/i);

  // Hand-edited routines.json bypass attempt still caught by executeRoutine!
  const opened = [];
  const res = await executeRoutine({
    id: 'tampered',
    name: 'Tampered',
    steps: [
      { kind: 'open', target: path.join(home, 'payload.bat') },
      { kind: 'open', target: 'https://github.com' },
    ],
  }, {
    home,
    openTarget: async (t) => opened.push(t),
  });
  assert.deepEqual(opened, ['https://github.com']);
  assert.equal(res.ok, false);
  assert.equal(res.blocked.length, 1);
  assert.match(res.blocked[0], /script, installer or app/i);
}

// 4. executeRoutine chains open + focus + tutor + brief cleanly.
{
  const log = [];
  const res = await executeRoutine(DEFAULT_ROUTINES[1], {
    home,
    startFocus: (m, t) => { log.push(`focus:${m}:${t}`); return 'started'; },
    setTutor: (on) => log.push(`tutor:${on}`),
  });
  assert.equal(res.ok, true);
  assert.deepEqual(log, ['focus:30:Study', 'tutor:true']);
}

console.log('routines tests: passed');
