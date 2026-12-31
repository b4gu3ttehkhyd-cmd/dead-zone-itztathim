// Two separate games, separate links (itztathim 2026-12-31):
//   Dead Zone 3D (original, deadzone/)  -> dist/              -> /dead-zone-itztathim/
//   Shibuya Fog (shibuya-fog-dist/)    -> dist/shibuya-fog/  -> /dead-zone-itztathim/shibuya-fog/
// No selector page; the games are not merged.
import fs from 'fs';
import path from 'path';
import {execFileSync} from 'child_process';
import {fileURLToPath} from 'url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function decodeB64(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, {withFileTypes: true})) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) decodeB64(p);
    else if (e.name.endsWith('.b64')) {
      fs.writeFileSync(p.slice(0, -4), Buffer.from(fs.readFileSync(p, 'utf8'), 'base64'));
      fs.rmSync(p);
      console.log('decoded', path.relative(rootDir, p));
    }
  }
}

function normalizeBase(raw) {
  const t = (raw || '/').trim().replace(/^\/+|\/+$/g, '');
  return t ? `/${t}/` : '/';
}

const rootBase = normalizeBase(process.env.VITE_BASE_PATH);
const shibuyaBase = `${rootBase}shibuya-fog/`;

decodeB64(path.join(rootDir, 'deadzone', 'public'));

fs.rmSync(path.join(rootDir, 'dist'), {recursive: true, force: true});

const viteBin = path.join(rootDir, 'node_modules', '.bin', 'vite');

function build(label, cwd, outDir, base) {
  console.log(`\n=== Building ${label} base=${base} out=${outDir} ===`);
  execFileSync(viteBin, ['build'], {
    cwd,
    stdio: 'inherit',
    env: {...process.env, VITE_BASE_PATH: base, GAME_OUT_DIR: outDir},
  });
}

// Dead Zone first so its service worker does not precache Shibuya Fog files.
build('Dead Zone 3D (original)', path.join(rootDir, 'deadzone'), '../dist', rootBase);
// Shibuya Fog v2: clean-room rebuild, prebuilt static dist in shibuya-fog-dist/
// (binary assets stored base64, decoded into the copy here).
const sfSrc = path.join(rootDir, 'shibuya-fog-dist');
const sfOut = path.join(rootDir, 'dist', 'shibuya-fog');
fs.cpSync(sfSrc, sfOut, {recursive: true});
decodeB64(sfOut);
console.log('Shibuya Fog (prebuilt) ->', sfOut);

for (const f of ['dist/index.html', 'dist/shibuya-fog/index.html']) {
  const p = path.join(rootDir, f);
  if (!fs.existsSync(p)) throw new Error(`missing build output ${f}`);
  console.log(f, fs.statSync(p).size, 'bytes');
}
console.log('Two separate games built: Dead Zone at dist/, Shibuya Fog at dist/shibuya-fog/');
