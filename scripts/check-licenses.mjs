// Fails if any production dependency uses a license outside the allowlist.
// Reads package-lock.json so it needs no extra tooling.
import { readFileSync } from 'node:fs';

const ALLOWED = new Set([
  'MIT',
  'ISC',
  'Apache-2.0',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
  'BlueOak-1.0.0',
  'CC0-1.0',
  'OFL-1.1',
  'Unlicense',
  'Python-2.0',
]);

const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
const bad = [];
let checked = 0;

for (const [path, pkg] of Object.entries(lock.packages ?? {})) {
  if (!path || pkg.dev || pkg.devOptional) continue;
  checked++;
  const license = typeof pkg.license === 'string' ? pkg.license : JSON.stringify(pkg.license ?? 'UNKNOWN');
  // Accept SPDX expressions where every alternative or term is allowed, e.g. "(MIT OR Apache-2.0)".
  const terms = license.replace(/[()]/g, '').split(/\s+(?:OR|AND)\s+/);
  const ok = terms.every((t) => ALLOWED.has(t.trim()));
  if (!ok) bad.push(`${path.replace(/^node_modules\//, '')}: ${license}`);
}

if (bad.length) {
  console.error(`License check failed for ${bad.length} of ${checked} production packages:`);
  for (const b of bad) console.error(`  - ${b}`);
  process.exit(1);
}
console.log(`License check passed: ${checked} production packages, all permissive.`);
