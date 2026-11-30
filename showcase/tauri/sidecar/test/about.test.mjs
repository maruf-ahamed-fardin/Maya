import assert from 'node:assert/strict';
import { aboutMaya, aboutRoamies } from '../about.mjs';

// The app's manual for about_maya: each platform's own wording, and only the features this copy has.
assert.equal(aboutRoamies, aboutMaya);
const base = { name: 'Maya', looks: ['Maya', 'Sarah', 'Adrian'], mac: false, linux: false, snap: false, pointer: false, voice: false, hotkeys: false };
const mac = aboutMaya({ ...base, mac: true, snap: true, pointer: true, voice: true, hotkeys: true, wake: true });
const win = aboutMaya(base);
const linux = aboutMaya({ ...base, linux: true, voice: true, wake: true });
assert.match(mac, /lives in the menu bar at the top of the screen/);
assert.match(mac, /Show Maya, Ask Maya…, Ask About an Area…, Stop, Quit Maya/);
assert.match(mac, /Look: Maya, Sarah or Adrian/);
assert.match(mac, /Wake word \(say "Maya" or "Hey Maya"/);
assert.match(mac, /Voice Provider: Gemini, Fish Audio or VoiceStudio/);
assert.match(win, /bottom right of the taskbar/);
assert.ok(!/Ask About an Area|Wake word|Voice Control|Cursor, a little arrow/.test(win), 'features this copy lacks are left out');
assert.match(linux, /AppIndicator extension/);
assert.match(linux, /installs? by themselves when Maya runs as an AppImage/);
assert.match(linux, /Wake word \(say "Maya" or "Hey Maya"/, 'the wake word on Windows and Linux too');
assert.match(linux, /Live conversation \(say the wake word or "let's talk"/);
assert.match(aboutMaya({ ...base, voice: true }), /Live conversation \(say "let's talk"/, 'no wake word to offer without one');
assert.match(mac, /Speaking \(Replies:.*Listening \(Voice Control.*Shortcuts \(.*General \(Sound Effects/);
assert.match(linux, /Shortcuts \(the commands to bind/);
for (const t of [mac, win, linux]) assert.ok(!/Behavior \(|, Voice \(/.test(t), 'no old page names');
assert.match(win, /Model \(.*Ollama and LM Studio, each with Connect or Disconnect.*Another server with Add server.*Its models can see images/);
for (const t of [mac, win, linux]) {
  assert.match(t, /Save Diagnostics/);
  assert.match(t, /github\.com\/maruf-ahamed-fardin\/Maya/);
  assert.ok(!/\$\{|undefined/.test(t), 'every part is filled in');
}
console.log('about tests: passed');
for (const t of [mac, win, linux]) {
  assert.match(t, /Memory: two tabs, What I Remember[^]*and Commitments \(/);
  assert.match(t, /Abilities: three tabs, Skills \(how-tos you learned, each with View[^]*Learn Skills on the General page[^]*Connections \([^]*and Routines \(Morning Briefing/);
  assert.ok(!/, (Routines|Connections) \(/.test(t.slice(t.indexOf('Then the settings pages'))), 'not settings pages any more');
  assert.match(t, /Scheduled Jobs: work a background agent does at set times, made by asking you \(schedule_job\)[^]*Run Now, Pause or Resume, and Remove/);
  assert.match(t, /Connections \(apps and services you use through their MCP servers[^]*only added by asking you[^]*the button Connect an App/);
}
assert.match(mac, /kept in the Keychain\) and Routines/);
assert.match(win, /kept in the Windows key store\) and Routines/);
console.log('about (jobs, skills, connections) tests: passed');
