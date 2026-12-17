#!/usr/bin/env node
// Node implementation of monorepo-spec. Read ../monorepo-spec/COMPSPEC.md for the contract.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const CONFIG = 'docs/agents/monorepo.md';
const START = '<!-- monorepo:deny:start -->';
const END = '<!-- monorepo:deny:end -->';
const REQUIRED = ['Purpose', 'Interface', 'Behaviour', 'Errors'];
const LOCKFILES = new Set(['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb', 'Cargo.lock', 'go.sum', 'poetry.lock', 'uv.lock', 'Gemfile.lock', 'composer.lock']);
const TEST_DIRS = new Set(['test', 'tests', '__tests__', 'spec']);

const die = (msg) => { process.stderr.write(`monorepo: ${msg}\n`); process.exit(2); };
const posix = (p) => p.split(path.sep).join('/');
const read = (f) => { try { return fs.readFileSync(f, 'utf8').replace(/\r\n/g, '\n'); } catch { return null; } };
const list = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const within = (p, dir) => dir === '.' || p === dir || p.startsWith(dir + '/');
const byString = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function findRoot(dir) {
  for (let d = path.resolve(dir); ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, CONFIG))) return d;
    if (path.dirname(d) === d) return null;
  }
}

// Body of the heading `<level> title`, up to the next heading of the same or higher level. Fenced code is skipped.
function section(md, level, title) {
  const lines = md.split('\n');
  const heads = [];
  let fence = null;
  lines.forEach((l, i) => {
    const f = l.match(/^\s*(`{3,}|~{3,})/);
    if (f) { fence = !fence ? f[1] : l.trim().startsWith(fence) ? null : fence; return; }
    const h = !fence && l.match(/^(#{1,6}) (.*?)\s*$/);
    if (h) heads.push({ i, level: h[1].length, title: h[2] });
  });
  const k = heads.findIndex((h) => h.level === level && h.title === title);
  if (k < 0) return null;
  const end = heads.slice(k + 1).find((h) => h.level <= level)?.i ?? lines.length;
  return lines.slice(heads[k].i + 1, end).join('\n');
}

const unquote = (s) => s.trim().replace(/^(['"])(.*)\1$/, '$2');

// shortcut: a YAML subset (scalars, flow lists, block lists); upgrade to a real parser if specs need nesting.
function frontMatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return [{}, text];
  const fm = {};
  let key = null;
  for (const line of m[1].split('\n')) {
    const item = line.match(/^\s+-\s+(.*)$/);
    if (item && key) { fm[key] = [...list(fm[key]), unquote(item[1])]; continue; }
    const kv = line.match(/^([\w-]+):\s*(.*?)(\s+#.*)?\s*$/);
    if (!kv) continue;
    key = kv[1];
    const v = kv[2];
    fm[key] = v.startsWith('[') ? v.slice(1, -1).split(',').map(unquote).filter(Boolean) : v === '' ? [] : unquote(v);
  }
  return [fm, text.slice(m[0].length)];
}

function parseScripts(body) {
  const sec = section(body, 2, 'Scripts');
  if (sec == null) return null;
  const out = {};
  let cur = null;
  for (const l of sec.split('\n')) {
    let m;
    if ((m = l.match(/^### `([^`]+)`\s*$/))) out[(cur = m[1])] = {};
    else if (cur && (m = l.match(/^Run:\s*`(.+)`\s*$/))) out[cur].run = m[1];
    else if (cur && (m = l.match(/^In:\s*`(.+)`\s*$/))) out[cur].in = m[1].replace(/\/$/, '');
  }
  return out;
}

function load(root) {
  const md = read(path.join(root, CONFIG));
  const cfg = {};
  for (const m of (section(md, 2, 'Settings') ?? '').matchAll(/^- ([\w-]+):\s*(.+)$/gm)) cfg[m[1]] = unquote(m[2]).replace(/^`(.*)`$/, '$1');
  const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 })
    .split('\0').filter((f) => f && fs.existsSync(path.join(root, f)));
  const comps = files.filter((f) => path.posix.basename(f) === 'COMPSPEC.md').map((f) => {
    const [fm, body] = frontMatter(read(path.join(root, f)));
    return { path: path.posix.dirname(f), fm, body, scripts: parseScripts(body) };
  }).sort((a, b) => byString(a.path, b.path));
  return { root, md, cfg, files, comps, tools: cfg.tools ?? 'node tools/monorepo/monorepo.mjs' };
}

function globRe(g) {
  const re = g.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\//g, '\u0001').replace(/\*\*/g, '\u0002')
    .replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\u0001/g, '(?:.*/)?').replace(/\u0002/g, '.*');
  return new RegExp(`^${re}$`);
}

function isTest(rel) {
  const parts = rel.split('/');
  const base = parts.pop();
  return parts.some((p) => TEST_DIRS.has(p)) || /\.(test|spec)\./.test(base) || /_test\./.test(base) || base.startsWith('test_');
}

function size(ctx, comp) {
  const nested = ctx.comps.filter((c) => c !== comp && within(c.path, comp.path)).map((c) => c.path);
  const generated = list(comp.fm.generated).map(globRe);
  let n = 0;
  for (const f of ctx.files) {
    if (!within(f, comp.path) || nested.some((d) => within(f, d))) continue;
    const rel = comp.path === '.' ? f : f.slice(comp.path.length + 1);
    if (rel === 'COMPSPEC.md' || isTest(rel) || LOCKFILES.has(path.posix.basename(rel)) || generated.some((re) => re.test(rel))) continue;
    const buf = fs.readFileSync(path.join(ctx.root, f));
    if (buf.includes(0)) continue;
    n += buf.toString('utf8').split(/\r?\n/).filter((l) => l.trim()).length;
  }
  return n;
}

const purpose = (body) => (section(body, 2, 'Purpose') ?? '').trim().split(/\n\s*\n/)[0].replace(/\s*\n\s*/g, ' ').trim();
const tick = (p) => `\`${p}\``;

function map(ctx) {
  const rows = ctx.comps.map((c) => `| ${tick(c.path)} | ${purpose(c.body).replace(/\|/g, '\\|')} | ${c.fm.implements ? tick(c.fm.implements) : ''} | ${list(c.fm.consumes).map(tick).join(', ')} | ${c.fm['ai-policy'] ?? ''} |`);
  return ['# Components', '', `Generated by \`${ctx.tools} sync\`. Do not edit.`, '', '| Component | Purpose | Implements | Consumes | AI |', '|---|---|---|---|---|', ...rows, ''].join('\n');
}

const denied = (ctx) => ctx.comps.filter((c) => c.fm['ai-policy'] === 'deny').map((c) => c.path);

function previousDeny(md) {
  const i = md.indexOf(START);
  const j = md.indexOf(END);
  if (i < 0 || j < i) return [];
  return [...md.slice(i, j).matchAll(/^- `(.+)\/`$/gm)].map((m) => m[1]);
}

function withDeny(md, paths) {
  const block = `${START}\n${paths.length ? paths.map((p) => `- \`${p}/\``).join('\n') : '- (none)'}\n${END}`;
  const i = md.indexOf(START);
  const j = md.indexOf(END);
  if (i >= 0 && j > i) return md.slice(0, i) + block + md.slice(j + END.length);
  return `${md.replace(/\n*$/, '\n')}\n## Do not write\n\nAgents never write inside these components (\`ai-policy: deny\`):\n\n${block}\n`;
}

// Emitter for Claude Code. Add one function per harness; each returns [{ file, want(currentText) }].
function claudeEmitter(ctx, now, old) {
  let git = ctx.root;
  try { git = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: ctx.root, encoding: 'utf8' }).trim(); } catch {}
  const rel = posix(path.relative(git, ctx.root));
  const targets = [{ dir: ctx.root, prefix: '' }];
  if (rel && !rel.startsWith('..')) targets.push({ dir: git, prefix: `${rel}/` });
  return targets.map(({ dir, prefix }) => ({
    file: path.join(dir, '.claude', 'settings.json'),
    want(text) {
      const s = text == null ? {} : JSON.parse(text);
      const rule = (p) => `Edit(/${prefix}${p}/**)`;
      const owned = new Set([...old, ...now].map(rule));
      const perms = (s.permissions ??= {});
      perms.deny = [...list(perms.deny).filter((r) => !owned.has(r)), ...now.map(rule)];
      if (!perms.deny.length) delete perms.deny;
      if (!Object.keys(perms).length) delete s.permissions;
      const cd = `cd "$CLAUDE_PROJECT_DIR${prefix ? `/${prefix.slice(0, -1)}` : ''}" && `;
      const entry = { matcher: 'Edit|Write|MultiEdit', hooks: [{ type: 'command', command: `${cd}${ctx.tools} hook` }] };
      const post = ((s.hooks ??= {}).PostToolUse ??= []);
      const i = post.findIndex((e) => list(e.hooks).some((h) => h.command?.startsWith(cd) && h.command.endsWith(' hook')));
      if (i >= 0) post[i] = entry; else post.push(entry);
      return s;
    },
  }));
}

// Every file sync owns, with what it should hold. Audit reports the drift; sync writes it.
function plan(ctx) {
  const now = denied(ctx);
  const old = previousDeny(ctx.md);
  const items = [
    { rule: 'supervision', file: path.join(ctx.root, 'COMPONENTS.md'), want: () => map(ctx) },
    { rule: 'ai-policy', file: path.join(ctx.root, CONFIG), want: () => withDeny(ctx.md, now) },
    ...claudeEmitter(ctx, now, old).map((e) => ({ rule: 'ai-policy', json: true, ...e })),
  ];
  return items.map((it) => {
    const text = read(it.file);
    try {
      if (!it.json) { const want = it.want(text); return { ...it, same: want === text, content: want }; }
      const want = it.want(text);
      return { ...it, same: text != null && JSON.stringify(JSON.parse(text)) === JSON.stringify(want), content: `${JSON.stringify(want, null, 2)}\n` };
    } catch (e) {
      return { ...it, error: `${posix(path.relative(ctx.root, it.file))}: ${e.message}` };
    }
  });
}

function sync(root) {
  const ctx = load(root);
  for (const it of plan(ctx)) {
    if (it.error) die(it.error);
    if (it.same) continue;
    fs.mkdirSync(path.dirname(it.file), { recursive: true });
    fs.writeFileSync(it.file, it.content);
  }
}

function audit(root) {
  const ctx = load(root);
  const out = [];
  const add = (c, rule, msg) => out.push(`${c}\t${rule}\t${msg}`);
  const paths = new Set(ctx.comps.map((c) => c.path));
  for (const c of ctx.comps) {
    const policy = c.fm['ai-policy'];
    if (!c.fm.name) add(c.path, 'spec', 'front-matter missing name');
    if (!policy) add(c.path, 'spec', 'front-matter missing ai-policy');
    else if (policy !== 'allow' && policy !== 'deny') add(c.path, 'spec', `ai-policy must be allow or deny, not ${policy}`);
    for (const s of REQUIRED) if (section(c.body, 2, s) == null) add(c.path, 'spec', `missing ## ${s}`);
    for (const p of [...list(c.fm.implements), ...list(c.fm.consumes)]) if (!paths.has(p)) add(c.path, 'spec', `${p} is not a component`);
    const outer = ctx.comps.filter((o) => o !== c && within(c.path, o.path)).map((o) => o.path).sort((a, b) => b.length - a.length);
    if (outer.length) add(c.path, 'flat', `nested inside ${outer[0]}`);
    if (!c.scripts) continue;
    if (!c.scripts.test) add(c.path, 'runnable', 'no test script');
    for (const [name, s] of Object.entries(c.scripts)) if (!s.run) add(c.path, 'runnable', `script ${name} has no Run:`);
    const budget = Number(c.fm['size-budget'] ?? ctx.cfg['size-budget'] ?? 1500);
    const n = size(ctx, c);
    if (n > budget) add(c.path, 'small', `size ${n} over budget ${budget}`);
  }
  for (const it of plan(ctx)) {
    if (it.error) add('.', it.rule, it.error);
    else if (!it.same) add('.', it.rule, `${posix(path.relative(ctx.root, it.file))} out of date, run sync`);
  }
  out.sort(byString);
  if (out.length) process.stdout.write(`${out.join('\n')}\n`);
  process.exit(out.length ? 1 : 0);
}

function run(root, name, script, args) {
  const ctx = load(root);
  const c = ctx.comps.find((x) => x.path === name?.replace(/\/$/, ''));
  if (!c) die(`no component ${name}`);
  const s = c.scripts?.[script];
  if (!s?.run) die(`${c.path} has no script ${script}`);
  // shortcut: args are joined with naive quoting; upgrade if args with quotes show up.
  const cmd = [s.run, ...args.map((a) => (/\s/.test(a) ? `"${a}"` : a))].join(' ');
  const r = spawnSync(cmd, { cwd: path.join(root, s.in ?? c.path), stdio: 'inherit', shell: true });
  process.exit(r.status ?? 1);
}

async function hook() {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  const file = JSON.parse(input || '{}').tool_input?.file_path;
  if (!file || path.basename(file) !== 'COMPSPEC.md') return;
  const root = findRoot(path.dirname(path.resolve(file)));
  if (root) sync(root);
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'hook') await hook();
else {
  const root = findRoot(process.cwd()) ?? die(`no ${CONFIG} above ${posix(process.cwd())}`);
  if (cmd === 'list') { const ctx = load(root); for (const c of ctx.comps) process.stdout.write(`${c.path}\t${c.fm.name ?? ''}\t${c.fm['ai-policy'] ?? ''}\n`); }
  else if (cmd === 'map') process.stdout.write(map(load(root)));
  else if (cmd === 'sync') sync(root);
  else if (cmd === 'audit') audit(root);
  else if (cmd === 'run') run(root, rest[0], rest[1], rest.slice(2));
  else die('usage: monorepo <list|map|run <component> <script> [args...]|sync|audit|hook>');
}
