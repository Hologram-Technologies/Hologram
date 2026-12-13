// Publishes what Hub.Backdrop prints, each object under its BLAKE3 kappa. It decides nothing: the model prints the
// stylesheet, the page module (catalogue and WebGPU shader inside) and the one fixed-name loader; this file only
// hashes and writes bytes, beside a copy of prism-code's own blake3.mjs. Hand-written host I/O, counted as debt in
// holohub/backdrop/generated.toml.
// Usage: node tools/publish.mjs <prism-code package dir> <holo> <out dir>
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [pkg, holoPath, out] = process.argv.slice(2);
const { loadArchive } = await import(pathToFileURL(join(pkg, 'src/index.mjs')).href);
const { blake3Hex } = await import(pathToFileURL(join(pkg, 'src/blake3.mjs')).href);
const app = await loadArchive(await readFile(holoPath));
const ask = async (request) => new Uint8Array(await app.dispatch(new TextEncoder().encode(request)));
const put = async (bytes, ext) => { const name = `${blake3Hex(bytes)}.${ext}`; await writeFile(join(out, name), bytes); return name; };
await mkdir(out, { recursive: true });
const hash = await put(await readFile(join(pkg, 'src/blake3.mjs')), 'mjs');
const css = await put(await ask('C'), 'css');
const js = await put(await ask('J' + hash + css), 'mjs');
await writeFile(join(out, 'backdrop.mjs'), await ask('S' + js));
console.log(JSON.stringify({ hash, css, js }, null, 1));
