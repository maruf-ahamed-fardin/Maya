// Stages Maya's live-update bundle (dist/ + sidecar/ + base-version.txt) and optionally packs a zip + SHA-256 manifest.
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundleSidecar } from '../showcase/tauri/sidecar/bundle.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOWCASE = path.join(ROOT, 'showcase');
const TAURI_CONF = path.join(SHOWCASE, 'tauri', 'src-tauri', 'tauri.conf.json');
const SIDECAR_DIST = path.join(SHOWCASE, 'tauri', 'sidecar', 'dist');

function gitCommit() {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'local';
  }
}

function createZip(stageDir, zipPath) {
  fs.rmSync(zipPath, { force: true });
  fs.mkdirSync(path.dirname(zipPath), { recursive: true });
  if (process.platform === 'win32') {
    execFileSync('tar.exe', ['-a', '-cf', zipPath, '-C', stageDir, '.'], { stdio: 'inherit' });
  } else {
    execFileSync('zip', ['-rq', zipPath, '.'], { cwd: stageDir, stdio: 'inherit' });
  }
}

export async function stageLiveBundle(stageDir) {
  await bundleSidecar();
  const conf = JSON.parse(fs.readFileSync(TAURI_CONF, 'utf8'));
  const baseVersion = String(conf.version || '0.0.0');

  fs.rmSync(stageDir, { recursive: true, force: true });
  const distOut = path.join(stageDir, 'dist');
  const sidecarOut = path.join(stageDir, 'sidecar');
  fs.mkdirSync(distOut, { recursive: true });

  fs.copyFileSync(path.join(SHOWCASE, 'desktop.html'), path.join(distOut, 'desktop.html'));
  for (const dir of ['roamies', 'onboarding', 'panel']) {
    fs.cpSync(path.join(SHOWCASE, dir), path.join(distOut, dir), { recursive: true });
  }
  fs.cpSync(SIDECAR_DIST, sidecarOut, { recursive: true });
  fs.writeFileSync(path.join(stageDir, 'base-version.txt'), `${baseVersion}\n`);

  return { baseVersion, commit: gitCommit() };
}

async function main() {
  const args = process.argv.slice(2);
  const val = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : null;
  };
  const stageDir = path.resolve(val('--stage') ?? path.join(os.tmpdir(), 'maya-live-stage'));
  const zipPath = val('--zip') ? path.resolve(val('--zip')) : null;
  const manifestPath = val('--manifest') ? path.resolve(val('--manifest')) : (zipPath ? path.join(path.dirname(zipPath), 'live-manifest.json') : null);

  const info = await stageLiveBundle(stageDir);
  if (zipPath) {
    createZip(stageDir, zipPath);
    const bytes = fs.readFileSync(zipPath);
    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    const manifest = {
      baseVersion: info.baseVersion,
      commit: info.commit,
      builtAt: new Date().toISOString(),
      bytes: bytes.length,
      sha256,
      file: path.basename(zipPath),
    };
    if (manifestPath) {
      fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    }
    console.log(`Packed ${zipPath} (${(bytes.length / (1024 * 1024)).toFixed(2)} MB, sha256=${sha256.slice(0, 12)}…)`);
  } else {
    console.log(`Staged live bundle in ${stageDir} (baseVersion=${info.baseVersion}, commit=${info.commit})`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
  await main();
}
