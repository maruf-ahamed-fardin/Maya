// Cross-platform bundler for the Maya sidecar (replaces manual bash/cp steps on Windows, macOS, and Linux).
import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rebrandFiles } from './rebrand.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(HERE, 'dist');
const EXTERNAL_READERS = ['@mozilla/readability', 'turndown', 'turndown-plugin-gfm', 'unpdf'];
const EXTERNALS = ['@huggingface/transformers', 'ogg-opus-decoder', ...EXTERNAL_READERS];

function copyReaderPackage(name, fromDir, seen) {
  for (let dir = fromDir; ; dir = path.dirname(dir)) {
    const src = path.join(dir, 'node_modules', name);
    const pkgPath = path.join(src, 'package.json');
    if (fs.existsSync(pkgPath)) {
      if (dir !== HERE || seen.has(name)) return;
      seen.add(name);
      fs.cpSync(src, path.join(DIST, 'node_modules', name), { recursive: true, dereference: true });
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      for (const dep of Object.keys({ ...pkg.dependencies, ...pkg.optionalDependencies })) {
        copyReaderPackage(dep, src, seen);
      }
      return;
    }
    const parent = path.dirname(dir);
    if (dir === HERE || parent === dir) {
      console.error(`bundle: ${name} isn't installed; web_fetch will read pages as plain text`);
      return;
    }
  }
}

export async function bundleSidecar() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIST, 'node_modules'), { recursive: true });

  const common = {
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    external: EXTERNALS,
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
    logLevel: 'warning',
  };

  const outputs = [
    [path.join(HERE, 'sidekick.mjs'), path.join(DIST, 'sidekick.mjs')],
    [path.join(HERE, 'agentrun.mjs'), path.join(DIST, 'agentrun.mjs')],
  ];
  for (const [entry, outfile] of outputs) {
    await esbuild.build({ ...common, entryPoints: [entry], outfile });
  }

  rebrandFiles(outputs.map(([, out]) => out));

  const seen = new Set();
  for (const name of ['linkedom', ...EXTERNAL_READERS]) copyReaderPackage(name, HERE, seen);

  const beatsSrc = path.join(HERE, 'beats');
  const beatsDst = path.join(DIST, 'beats');
  fs.mkdirSync(beatsDst, { recursive: true });
  for (const file of fs.readdirSync(beatsSrc)) {
    if (file === 'index.json' || file.endsWith('.pcm')) {
      fs.copyFileSync(path.join(beatsSrc, file), path.join(beatsDst, file));
    }
  }

  fs.writeFileSync(path.join(DIST, 'package.json'), '{"type":"module"}\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  await bundleSidecar();
}
