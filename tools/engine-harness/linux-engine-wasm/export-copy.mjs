// Makes the copy of the checked model that native LexLean exports, and checks such a copy. The model is only read.
//   node export-copy.mjs make  <app> <new folder> <Module.root> <crate>   writes the copy, prints each kind of change
//   node export-copy.mjs check <app> <copy> <Module.root> <crate>         fails if the copy differs in anything else
//   node export-copy.mjs test  <app> <Module.root> <crate>                plants faults in memory; each must be refused
import fs from 'node:fs';
import path from 'node:path';

const AXIOMS = ', axioms: [Quot.sound, propext]';
const PRODUCTION = ', production: {effects: [allocation, overflow, recursion], targets: [rust-std]}';
const TARGET = 'blake3:d01c621eb73168a0c052c5179fd337e29d9fbe53aade1b9a780639611e7800df';
const PROJECT = ['language', 'lake-manifest.json', 'lakefile.toml', 'lean-toolchain'];
const stop = (why) => { throw new Error(why); };

// Of the model, the named parts; of a copy, every file it holds, so that a file too many is seen.
function read(folder, names = ['src', 'lexlean.toml', ...PROJECT]) {
  const files = new Map();
  const take = (p) => {
    const at = path.join(folder, p);
    if (fs.statSync(at).isDirectory()) for (const n of fs.readdirSync(at)) take(`${p}/${n}`); else files.set(p, fs.readFileSync(at));
  };
  names.forEach(take);
  return files;
}

const isModel = (p) => p.startsWith('src/') && p.endsWith('.lex.tex');
const moduleOf = (p) => p.slice(4, -8).replaceAll('/', '.');

// The text cut into pieces: each definition and theorem whole, and what stands between them.
function pieces(text) {
  const out = []; let from = 0; const start = /^(definition|theorem)\s*\{/gm; let m;
  while ((m = start.exec(text))) {
    let i = start.lastIndex, depth = 1, quoted = false;
    for (; depth; i += 1) {
      const c = text[i] ?? stop('a declaration does not close');
      if (quoted) { if (c === '\\') i += 1; else if (c === '"') quoted = false; } else if (c === '"') quoted = true;
      else if (c === '{') depth += 1; else if (c === '}') depth -= 1;
    }
    const src = text.slice(m.index, i);
    out.push({ kind: 'between', src: text.slice(from, m.index) }, { kind: m[1], name: src.match(/name:\s*(\w+)/)[1], src });
    from = i; start.lastIndex = i;
  }
  return [...out, { kind: 'between', src: text.slice(from) }];
}

// What stands between one definition and the next; a theorem left out joins the gaps on its two sides.
function gaps(list) {
  const out = [''];
  for (const d of list) if (d.kind === 'definition') out.push(''); else if (d.kind === 'between') out[out.length - 1] += d.src;
  return out;
}

// Which definitions the root reaches, and which rest on the two axioms: those that turn a byte into a number, and their callers.
function marks(files, root) {
  const all = new Map();
  for (const [p, bytes] of files) if (isModel(p)) for (const d of pieces(bytes.toString('utf8'))) if (d.kind === 'definition') {
    const calls = [...d.src.matchAll(/\((?:ref )?(?:([\w.]+)::)?([A-Za-z]\w*)/g)].map((c) => `${c[1] ?? moduleOf(p)}.${c[2]}`);
    all.set(`${moduleOf(p)}.${d.name}`, { calls, src: d.src });
  }
  if (!all.has(root)) stop(`no definition ${root}`);
  const reached = new Set(); const next = [root];
  while (next.length) { const k = next.pop(); if (all.has(k) && !reached.has(k)) { reached.add(k); next.push(...all.get(k).calls); } }
  const listed = new Set([...all].filter(([, d]) => /\(prim to_nat /.test(d.src)).map(([k]) => k));
  for (let before = -1; before !== listed.size;) { before = listed.size; for (const [k, d] of all) if (d.calls.some((c) => listed.has(c))) listed.add(k); }
  return (k) => (/,\s*executable:\s*true/.test(all.get(k).src) || !reached.has(k) ? '' : ', executable: true')
    + (/,\s*axioms:\s*\[/.test(all.get(k).src) || !listed.has(k) ? '' : AXIOMS) + (k === root ? PRODUCTION : '');
}

const SETTINGS = (root) => [
  [/^spec = .*$/m, 'spec = "lexlean/project/2"'],
  [/^entrypoints = .*$/m, `entrypoints = ["src/${root.slice(0, root.lastIndexOf('.')).replaceAll('.', '/')}.lex.tex"]`],
  [/^max_file_bytes = .*$/m, 'max_file_bytes = 67108864'],
  [/^max_diagnostics = .*$/m, 'max_diagnostics = 4096'],
  [/^child_timeout_ms = .*$/m, 'child_timeout_ms = 1800000'],
];
const request = (root, crate) => JSON.stringify({ spec: 'lexlean/production-request/2', roots: [{ package: { name: crate, version: '0.1.0' }, root: `PrismArm64step.${root}`, targets: [{ id: 'rust-std', digest: TARGET }] }] });

function make(files, root, crate) {
  const mark = marks(files, root); const out = new Map();
  const count = { 'files read': files.size, 'theorems left out': 0, 'definitions kept': 0, 'executable marks': 0, 'axiom lists': 0, 'production marks': 0, 'settings lines': 0, 'request file': 1 };
  for (const [p, bytes] of files) {
    if (!isModel(p)) { out.set(p, bytes); continue; }
    out.set(p, Buffer.from(pieces(bytes.toString('utf8')).map((d) => {
      if (d.kind === 'theorem') { count['theorems left out'] += 1; return ''; }
      if (d.kind === 'between') return d.src;
      const add = mark(`${moduleOf(p)}.${d.name}`); count['definitions kept'] += 1;
      if (add.includes('executable')) count['executable marks'] += 1;
      if (add.includes(AXIOMS)) count['axiom lists'] += 1;
      if (add.includes(PRODUCTION)) count['production marks'] += 1;
      return `${d.src.slice(0, -1)}${add}}`;
    }).join('')));
  }
  let toml = files.get('lexlean.toml').toString('utf8');
  for (const [line, now] of SETTINGS(root)) { if (!line.test(toml)) stop(`no settings line ${line}`); toml = toml.replace(line, now); count['settings lines'] += 1; }
  out.set('lexlean.toml', Buffer.from(toml)); out.set('request.json', Buffer.from(request(root, crate)));
  return { out, count };
}

// Goes the other way: takes the marks off the copy and asks for the model's own text, letter for letter.
function check(files, copy, root, crate) {
  const wrong = []; const mark = marks(files, root);
  for (const p of new Set([...files.keys(), ...copy.keys(), 'request.json'])) {
    const a = files.get(p)?.toString('latin1'), b = copy.get(p)?.toString('latin1');
    if (p === 'request.json') { if (b !== request(root, crate)) wrong.push('request.json is not the one for this root'); continue; }
    if (a === undefined || b === undefined) { wrong.push(`${p}: only on one side`); continue; }
    if (p === 'lexlean.toml') {
      const set = SETTINGS(root); const x = a.split('\n'), y = b.split('\n');
      if (x.length !== y.length) wrong.push(`${p}: lines added or lost`);
      x.forEach((l, i) => { const s = set.find(([line]) => line.test(l)); if (y[i] !== (s ? s[1] : l)) wrong.push(`${p}:${i + 1} differs`); });
      continue;
    }
    if (!isModel(p)) { if (a !== b) wrong.push(`${p} differs`); continue; }
    const kept = pieces(b); const model = pieces(a).filter((d) => d.kind !== 'theorem');
    for (const d of kept) if (d.kind === 'theorem') wrong.push(`${p}: theorem ${d.name} is in the copy`);
    const x = model.filter((d) => d.kind === 'definition'), y = kept.filter((d) => d.kind === 'definition');
    if (x.map((d) => d.name).join() !== y.map((d) => d.name).join()) { wrong.push(`${p}: not the same definitions in the same order`); continue; }
    x.forEach((d, i) => {
      const body = d.src.slice(0, -1), now = y[i].src.slice(0, -1);
      if (!now.startsWith(body)) wrong.push(`${p}: definition ${d.name} differs from the model`);
      else if (now.slice(body.length) !== mark(`${moduleOf(p)}.${d.name}`)) wrong.push(`${p}: definition ${d.name} has other marks than it should: "${now.slice(body.length)}"`);
    });
    const now = gaps(kept);
    gaps(model).forEach((g, i) => { if (g !== now[i]) wrong.push(`${p}: the text ${i ? `after definition ${x[i - 1].name}` : 'before the first definition'} differs`); });
  }
  return wrong;
}

function test(files, root, crate) {
  const { out } = make(files, root, crate); const home = `src/${root.slice(0, root.lastIndexOf('.')).replaceAll('.', '/')}.lex.tex`;
  const text = out.get(home).toString('utf8'); const theorem = [...files].filter(([p]) => isModel(p)).flatMap(([, b]) => pieces(b.toString('utf8'))).find((d) => d.kind === 'theorem').src;
  const plant = (from, to) => { if (!text.includes(from)) stop(`nothing to plant on: ${from}`); return new Map([...out, [home, Buffer.from(text.replace(from, to))]]); };
  const cut = pieces(text).map((d) => d.src); cut[2] = cut[2].replace('\n', ''); cut[4] += '\n';
  const faults = {
    'one definition changed by a letter': plant(', body: (if (', ', body: (if ( '),
    'one theorem kept': plant('\ndefinition{', `\n${theorem}\ndefinition{`),
    'one axiom list wrong': plant(AXIOMS, ', axioms: [propext]'),
    'one axiom list missing': plant(AXIOMS, ''),
    'one definition left out': plant(pieces(text).find((d) => d.kind === 'definition').src, ''),
    'one setting changed': new Map([...out, ['lexlean.toml', Buffer.from(out.get('lexlean.toml').toString('utf8').replace('max_scope_depth = ', 'max_scope_depth = 1'))]]),
    'one line moved to another gap': new Map([...out, [home, Buffer.from(cut.join(''))]]),
    'one file too many': new Map([...out, ['lexlean.lock', Buffer.from('')]]),
  };
  const good = check(files, out, root, crate); let bad = good.length;
  console.log(good.length ? `REFUSED WRONGLY: the true copy: ${good[0]}` : 'accepted: the true copy');
  for (const [name, copy] of Object.entries(faults)) { const w = check(files, copy, root, crate); if (!w.length) bad += 1; console.log(w.length ? `refused: ${name}: ${w[0].slice(0, 160)}` : `NOT REFUSED: ${name}`); }
  return bad;
}

const [mode, app, ...rest] = process.argv.slice(2);
if (mode === 'make' && rest.length === 3) {
  const [to, root, crate] = rest; const full = path.resolve(to);
  if (fs.existsSync(full) || full.startsWith(path.resolve(app) + path.sep)) stop('the copy needs a new folder outside the model');
  const { out, count } = make(read(app), root, crate);
  for (const [p, bytes] of out) { fs.mkdirSync(path.dirname(path.join(full, p)), { recursive: true }); fs.writeFileSync(path.join(full, p), bytes); }
  for (const [kind, n] of Object.entries(count)) console.log(`${kind}: ${n}`);
} else if (mode === 'check' && rest.length === 3) {
  const [at, root, crate] = rest; const copy = read(at, fs.readdirSync(at));
  const wrong = check(read(app), copy, root, crate); for (const w of wrong) console.log(w);
  console.log(wrong.length ? `REFUSED: ${wrong.length} differences` : 'the copy is the model, its theorems left out and the marks added; nothing else differs');
  process.exitCode = wrong.length ? 1 : 0;
} else if (mode === 'test' && rest.length === 2) process.exitCode = test(read(app), ...rest) ? 1 : 0;
else { console.log('make, check or test; see the first lines of this file'); process.exitCode = 2; }
export { make, check, read };
