// The browser pages GG Coder's libraries show after a sign-in name GG Coder; in Maya they say Maya.
// bundle.sh runs this over the bundles after esbuild: `node rebrand.mjs <file>…`.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export const REBRAND = [
  ["<h1>You're signed in to GG Coder.</h1>", "<h1>You're signed in to Maya.</h1>"],
  ['<p>You can close this tab and return to GG Coder.</p>', '<p>You can close this tab and return to Maya.</p>'],
];

/** Rebrands the sign-in callback pages in place; throws if a library update moved the text. */
export function rebrandFiles(files) {
  const texts = files.map((f) => fs.readFileSync(f, 'utf8'));
  const missing = REBRAND.filter(([from]) => !texts.some((t) => t.includes(from))).map(([from]) => from);
  if (missing.length) throw new Error(`rebrand: not found in ${files.join(', ')}: ${missing.join(' | ')}`);
  files.forEach((f, i) => {
    const out = REBRAND.reduce((t, [from, to]) => t.split(from).join(to), texts[i]);
    if (out !== texts[i]) fs.writeFileSync(f, out);
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  try { rebrandFiles(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(1); }
}
