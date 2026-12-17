// Run every monorepo-spec fixture against an implementation.
// Usage: node conformance.mjs ["<implementation command>"] [fixtures dir]
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const impl = process.argv[2] ?? `node "${path.join(here, '..', 'monorepo.mjs')}"`;
const dir = process.argv[3] ?? path.join(here, '..', '..', 'monorepo-spec', 'fixtures');

function txtar(text) {
  const out = {};
  let cur = null;
  for (const line of text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n')) {
    const m = line.match(/^-- (.+) --$/);
    if (m) out[(cur = m[1])] = '';
    else if (cur) out[cur] += `${line}\n`;
  }
  return out;
}

let failed = 0;
for (const name of fs.readdirSync(dir).filter((f) => f.endsWith('.txtar')).sort()) {
  const files = txtar(fs.readFileSync(path.join(dir, name), 'utf8'));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'monorepo-'));
  for (const [f, content] of Object.entries(files)) {
    if (!f.startsWith('repo/')) continue;
    fs.mkdirSync(path.dirname(path.join(tmp, f.slice(5))), { recursive: true });
    fs.writeFileSync(path.join(tmp, f.slice(5)), content);
  }
  execFileSync('git', ['init', '-q'], { cwd: tmp });
  const args = (files.args ?? '').split('\n').filter(Boolean).map((a) => `"${a}"`);
  const r = spawnSync([impl, ...args].join(' '), { cwd: tmp, shell: true, encoding: 'utf8' });
  const want = (files.stdout ?? '').replace(/\r\n/g, '\n');
  const got = (r.stdout ?? '').replace(/\r\n/g, '\n');
  if (got !== want || String(r.status) !== (files.exit ?? '0').trim()) {
    failed++;
    process.stderr.write(`FAIL ${name}\n--- want exit ${(files.exit ?? '0').trim()}\n${want}--- got exit ${r.status}\n${got}${r.stderr}\n`);
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
