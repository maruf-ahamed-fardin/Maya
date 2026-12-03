// User-configurable 1-command routines / modes saved in Maya/Data/routines.json.
// Every open/launch target passes through safety.mjs checkOpen() both when saved and at run time.
import fs from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { BLOCK, checkOpen } from './safety.mjs';

export const ROUTINE_LIMIT = 24;
export const STEP_LIMIT = 8;

export const DEFAULT_ROUTINES = [
  {
    id: 'coding',
    name: 'Coding Mode',
    trigger: 'coding mode',
    description: 'Opens VS Code and starts a 45-minute Focus block for coding.',
    steps: [
      { kind: 'open', target: 'Visual Studio Code' },
      { kind: 'focus', minutes: 45, task: 'Coding' },
    ],
  },
  {
    id: 'study',
    name: 'Study Mode',
    trigger: 'study mode',
    description: 'Starts a 30-minute Focus block and turns on Socratic Tutor Mode for step-by-step hints.',
    steps: [
      { kind: 'focus', minutes: 30, task: 'Study' },
      { kind: 'tutor', on: true },
    ],
  },
  {
    id: 'morning',
    name: 'Morning Brief',
    trigger: 'morning brief',
    description: 'Reviews your open reminders, tasks, and schedule to kick off the day.',
    steps: [
      { kind: 'brief' },
    ],
  },
];

export const slugifyRoutineId = (raw) => String(raw ?? '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 40) || `routine-${Date.now().toString(36)}`;

function normalizeStep(step, home) {
  if (!step || typeof step !== 'object') throw new Error('Each routine step must be an object.');
  const kind = String(step.kind ?? '').toLowerCase();
  if (kind === 'open') {
    const target = String(step.target ?? '').trim();
    const verdict = checkOpen(target, home);
    if (verdict.level === BLOCK) throw new Error(verdict.reason);
    return { kind: 'open', target };
  }
  if (kind === 'focus') {
    const rawMin = Number(step.minutes ?? 25);
    const minutes = Number.isFinite(rawMin) ? Math.max(5, Math.min(240, Math.round(rawMin))) : 25;
    const task = String(step.task ?? '').trim().slice(0, 120);
    return { kind: 'focus', minutes, ...(task ? { task } : {}) };
  }
  if (kind === 'tutor') {
    return { kind: 'tutor', on: step.on !== false };
  }
  if (kind === 'brief') {
    return { kind: 'brief' };
  }
  throw new Error(`Unsupported routine step kind: ${kind || 'unknown'}`);
}

export function normalizeRoutine(input, { home = process.env.HOME || '' } = {}) {
  const name = String(input?.name ?? '').trim().slice(0, 60);
  if (!name) throw new Error('Give the routine a name.');
  const id = slugifyRoutineId(input?.id || name);
  const trigger = String(input?.trigger || name).trim().toLowerCase().slice(0, 80);
  const description = String(input?.description ?? '').trim().slice(0, 180);
  const rawSteps = Array.isArray(input?.steps) ? input.steps.slice(0, STEP_LIMIT) : [];
  if (!rawSteps.length) throw new Error('A routine needs at least one step.');
  const steps = rawSteps.map((s) => normalizeStep(s, home));
  return { id, name, trigger, ...(description ? { description } : {}), steps };
}

export function loadRoutines(file, { home = '' } = {}) {
  try {
    if (!existsSync(file)) return DEFAULT_ROUTINES.map((r) => ({ ...r, steps: r.steps.map((s) => ({ ...s })) }));
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    if (!Array.isArray(parsed)) return DEFAULT_ROUTINES.map((r) => ({ ...r, steps: r.steps.map((s) => ({ ...s })) }));
    const valid = [];
    for (const item of parsed.slice(0, ROUTINE_LIMIT)) {
      try { valid.push(normalizeRoutine(item, { home })); } catch {}
    }
    return valid.length ? valid : DEFAULT_ROUTINES.map((r) => ({ ...r, steps: r.steps.map((s) => ({ ...s })) }));
  } catch {
    return DEFAULT_ROUTINES.map((r) => ({ ...r, steps: r.steps.map((s) => ({ ...s })) }));
  }
}

export async function saveRoutines(file, list, { home = '' } = {}) {
  const clean = list.slice(0, ROUTINE_LIMIT).map((r) => normalizeRoutine(r, { home }));
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(clean, null, 2), { mode: 0o600 });
  await fs.rename(tmp, file);
  return clean;
}

/** Matches a spoken or typed command like "coding mode", "start study mode", or "morning brief daw". */
export function matchRoutine(text, routines = []) {
  const q = String(text ?? '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\b(please|start|run|activate|enable|turn on|open|chalu koro|start koro|dao|koro|mode on)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!q) return null;
  for (const r of routines) {
    const candidates = [r.trigger, r.name, r.id]
      .filter(Boolean)
      .map((c) => String(c).toLowerCase().replace(/\s+/g, ' ').trim());
    if (candidates.some((c) => q === c || q.startsWith(`${c} `) || q.endsWith(` ${c}`))) return r;
  }
  return null;
}

/** Executes a routine while re-checking every open/launch target through safety.mjs. */
export async function executeRoutine(routine, { home = '', openTarget = async () => {}, startFocus = () => '', setTutor = () => {}, runBrief = async () => {} } = {}) {
  if (!routine) return { ok: false, ran: [], blocked: ['Routine not found.'], summary: 'Routine not found.' };
  const ran = [], blocked = [];
  for (const step of routine.steps ?? []) {
    if (step.kind === 'open') {
      const verdict = checkOpen(step.target, home);
      if (verdict.level === BLOCK) {
        blocked.push(verdict.reason);
        continue;
      }
      await openTarget(step.target);
      ran.push(`opened ${step.target}`);
    } else if (step.kind === 'focus') {
      const msg = startFocus(step.minutes, step.task);
      ran.push(msg ? `focus ${step.minutes}m` : `started ${step.minutes}m focus`);
    } else if (step.kind === 'tutor') {
      setTutor(step.on !== false);
      ran.push(`tutor mode ${step.on !== false ? 'on' : 'off'}`);
    } else if (step.kind === 'brief') {
      await runBrief();
      ran.push('started briefing');
    }
  }
  const summary = `${routine.name}: ${ran.join(', ') || 'nothing ran'}${blocked.length ? ` (blocked: ${blocked.join('; ')})` : ''}.`;
  return { ok: ran.length > 0 && blocked.length === 0, ran, blocked, summary };
}

export function describeRoutine(r) {
  const parts = (r.steps ?? []).map((s) => {
    if (s.kind === 'open') return `open ${s.target}`;
    if (s.kind === 'focus') return `${s.minutes}m focus${s.task ? ` (${s.task})` : ''}`;
    if (s.kind === 'tutor') return `tutor mode ${s.on !== false ? 'on' : 'off'}`;
    if (s.kind === 'brief') return 'morning briefing';
    return s.kind;
  });
  return parts.join(' · ');
}
