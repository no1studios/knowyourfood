#!/usr/bin/env node
/**
 * Vercel (and other static hosts) skip paths containing `node_modules` when
 * uploading. Expo export places fonts/assets under dist/assets/node_modules/…
 * Rename that folder and rewrite references so the hosted SPA can load fonts.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const dist = path.join(root, 'dist');
const fromDir = path.join(dist, 'assets', 'node_modules');
const toDir = path.join(dist, 'assets', 'vendor');
const fromToken = 'assets/node_modules';
const toToken = 'assets/vendor';

if (!fs.existsSync(dist)) {
  console.error('prepare-web-dist: dist/ missing — run expo export -p web first');
  process.exit(1);
}

if (!fs.existsSync(fromDir)) {
  console.log('prepare-web-dist: no dist/assets/node_modules — nothing to do');
  process.exit(0);
}

if (fs.existsSync(toDir)) {
  fs.rmSync(toDir, { recursive: true, force: true });
}
fs.renameSync(fromDir, toDir);

/** @param {string} dir */
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
      continue;
    }
    if (!/\.(js|html|json|css|txt|map)$/i.test(entry.name)) continue;
    const before = fs.readFileSync(full, 'utf8');
    if (!before.includes(fromToken)) continue;
    fs.writeFileSync(full, before.split(fromToken).join(toToken));
  }
}

walk(dist);
console.log('prepare-web-dist: renamed assets/node_modules → assets/vendor and rewrote refs');
