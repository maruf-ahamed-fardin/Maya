// Maya Second Brain: connects a local notes/Obsidian folder inside the user's home folder.
// Supports AGENTS.md / CLAUDE.md rules (capped at RULES_MAX chars), read-only _raw/ evidence,
// _context/ (or wiki/) memory, _research/, projects/, and .agents/skills/.
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const RULES_MAX = 6000;
const RULE_FILES = ['AGENTS.md', 'CLAUDE.md'];

export const LOCATIONS = [
  { key: 'root', label: 'Root' },
  { key: 'raw', label: 'Raw evidence', name: '_raw', role: 'raw evidence, unedited: read and cite it, never modify it' },
  { key: 'context', label: 'Context (wiki)', name: '_context', also: ['wiki'], role: 'summarised memory, notes, and decisions' },
  { key: 'research', label: 'Research', name: '_research', role: 'research write-ups and outputs' },
  { key: 'projects', label: 'Projects', name: 'projects', role: 'self-contained projects with their own rules' },
  { key: 'agents', label: 'Agents folder', name: '.agents', role: 'agent config and reusable skills/ folder' },
];
export const KEYS = LOCATIONS.map((l) => l.key);
const SUBS = KEYS.slice(1);
const LOC = Object.fromEntries(LOCATIONS.map((l) => [l.key, l]));

function expandHome(raw, home) {
  let d = String(raw ?? '').trim().replace(/^["']|["']$/g, '');
  if (!d) return '';
  if (d === '~' || d.startsWith('~/') || d.startsWith('~\\')) d = path.join(home, d.slice(1));
  return path.isAbsolute(d) ? path.resolve(d) : null;
}

function realOf(p) {
  let at = p;
  const rest = [];
  for (;;) {
    try { return path.join(realpathSync(at), ...rest); } catch {}
    const up = path.dirname(at);
    if (up === at) return p;
    rest.unshift(path.basename(at));
    at = up;
  }
}

const homeOf = (home) => { try { return realpathSync(home); } catch { return path.resolve(home); } };
const sameOrInside = (p, dir) => {
  const a = process.platform === 'win32' ? p.toLowerCase() : p;
  const b = process.platform === 'win32' ? dir.toLowerCase() : dir;
  return a.startsWith(b + path.sep);
};

/** Validates an existing second-brain root folder inside home (not home itself). */
export function checkSecondBrain(raw, home) {
  const d = expandHome(raw, home);
  if (d === '') return { ok: false, why: 'empty' };
  if (d == null) return { ok: false, why: 'Give the full path of the folder, like ~/Notes.' };
  let real;
  try {
    if (!statSync(d).isDirectory()) return { ok: false, why: "That's a file, not a folder." };
    real = realpathSync(d);
  } catch {
    return { ok: false, why: "I can't find that folder on this computer." };
  }
  const h = homeOf(home);
  const same = process.platform === 'win32' ? real.toLowerCase() === h.toLowerCase() : real === h;
  if (same) return { ok: false, why: 'Pick the notes folder itself, not your whole home folder.' };
  if (!sameOrInside(real, h)) return { ok: false, why: 'The second brain folder must be inside your home folder.' };
  return { ok: true, dir: d };
}

/** Validates a location path inside home (need not exist yet). */
export function checkLocation(raw, home) {
  const d = expandHome(raw, home);
  if (d === '') return { ok: false, why: 'empty' };
  if (d == null) return { ok: false, why: 'Give the full path of the folder, like ~/Notes.' };
  try { if (!statSync(d).isDirectory()) return { ok: false, why: "That's a file, not a folder." }; } catch {}
  const real = realOf(d), h = homeOf(home);
  const same = process.platform === 'win32' ? real.toLowerCase() === h.toLowerCase() : real === h;
  if (same) return { ok: false, why: 'Pick a subfolder inside your home folder.' };
  if (!sameOrInside(real, h)) return { ok: false, why: 'It must be inside your home folder.' };
  return { ok: true, dir: d };
}

function findIn(dir, names) {
  if (!dir) return '';
  let entries = [];
  try { entries = readdirSync(dir); } catch { return ''; }
  const map = new Map(entries.map((e) => [e.toLowerCase(), e]));
  for (const n of names) {
    const hit = map.get(n.toLowerCase());
    if (!hit) continue;
    const full = path.join(dir, hit);
    try { if (statSync(full).isDirectory()) return full; } catch {}
  }
  return '';
}

export function detectLocations(root) {
  const out = {};
  for (const k of SUBS) out[k] = findIn(root, [LOC[k].name, ...(LOC[k].also ?? [])]);
  return out;
}

export function normalizeConfig(saved) {
  if (typeof saved === 'string') {
    const root = saved.trim();
    return root ? { root, ...detectLocations(root) } : null;
  }
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return null;
  const out = Object.fromEntries(KEYS.map((k) => [k, typeof saved[k] === 'string' ? saved[k].trim() : '']));
  return out.root ? out : null;
}

/** Resolves active second-brain folders (null when off or missing). */
export function resolveBrain(saved, home) {
  const cfg = normalizeConfig(saved);
  if (!cfg) return null;
  const rootCheck = checkSecondBrain(cfg.root, home);
  if (!rootCheck.ok) return null;
  const found = detectLocations(rootCheck.dir);
  const out = { root: rootCheck.dir };
  for (const k of SUBS) {
    const c = cfg[k] ? checkLocation(cfg[k], home) : null;
    out[k] = c?.ok ? c.dir : found[k];
  }
  out.skills = out.agents ? path.join(out.agents, 'skills') : '';
  return out;
}

const rulesCache = new Map();
/** Reads AGENTS.md (or CLAUDE.md) from the root folder, cached by mtime+size. */
export function rulesOf(dir) {
  for (const name of RULE_FILES) {
    const f = path.join(dir, name);
    let st;
    try { st = statSync(f); } catch { continue; }
    if (!st.isFile()) continue;
    const key = `${st.mtimeMs}:${st.size}`;
    const hit = rulesCache.get(f);
    if (hit?.key === key) return { file: name, text: hit.text };
    try {
      const text = readFileSync(f, 'utf8').replace(/^\uFEFF/, '').trim();
      rulesCache.set(f, { key, text });
      return { file: name, text };
    } catch { continue; }
  }
  return null;
}

/** Builds the system-prompt section for the user's connected second brain ('' when off). */
export function secondBrainBlock(brain) {
  if (!brain?.root) return '';
  const lines = [`Second brain (your user's personal notes folder at ${brain.root}):`];
  for (const k of SUBS) {
    if (brain[k]) lines.push(`- ${LOC[k].label}: ${brain[k]} — ${LOC[k].role}`);
  }
  const rules = rulesOf(brain.root);
  if (rules?.text) {
    const body = rules.text.length > RULES_MAX ? `${rules.text.slice(0, RULES_MAX)}\n…(truncated)` : rules.text;
    lines.push(`Rules from ${rules.file}:\n${body}`);
  }
  return lines.join('\n');
}

/** Scaffolds a fresh starter second-brain folder without overwriting existing files. */
export function createBrain(rootRaw, home) {
  const c = checkLocation(rootRaw, home);
  if (!c.ok) return { ok: false, why: c.why };
  const root = c.dir;
  const dirs = {
    root,
    raw: path.join(root, '_raw'),
    context: path.join(root, '_context'),
    research: path.join(root, '_research'),
    projects: path.join(root, 'projects'),
    agents: path.join(root, '.agents'),
  };
  for (const d of [...Object.values(dirs), path.join(dirs.agents, 'skills')]) {
    if (!existsSync(d)) mkdirSync(d, { recursive: true });
  }
  const starters = [
    [path.join(root, 'AGENTS.md'), '# AGENTS.md\n\n- Read `_context/index.md` first.\n- Cite `_raw/`, never edit it.\n- Put new research outputs in `_research/`.\n'],
    [path.join(dirs.context, 'index.md'), '# Context Index\n\nOne line per topic with a link to its note.\n'],
    [path.join(dirs.projects, 'index.md'), '# Projects\n\nOne line per project.\n'],
  ];
  for (const [file, content] of starters) {
    if (!existsSync(file)) writeFileSync(file, content, 'utf8');
  }
  return { ok: true, locations: dirs };
}
