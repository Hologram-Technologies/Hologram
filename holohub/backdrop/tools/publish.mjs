// Publishes what Hub.Backdrop prints, each object under its BLAKE3 kappa. It decides nothing: the model prints
// the stylesheet, the page module (with the catalogue in it) and the one fixed-name loader; this file only
// hashes and writes bytes, and copies prism-code's own blake3.mjs and the media the model names.
// Usage: node tools/publish.mjs <prism-code package dir> <holo> <media dir> <out dir>
import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [pkg, holoPath, media, out] = process.argv.slice(2);
const { loadArchive } = await import(pathToFileURL(join(pkg, 'src/index.mjs')).href);
const { blake3Hex } = await import(pathToFileURL(join(pkg, 'src/blake3.mjs')).href);
const app = await loadArchive(await readFile(holoPath));
const ask = async (request) => new Uint8Array(await app.dispatch(new TextEncoder().encode(request)));
const put = async (bytes, ext) => { const name = `${blake3Hex(bytes)}.${ext}`; await writeFile(join(out, name), bytes); return name; };
await mkdir(join(out, 'media'), { recursive: true });
const hash = await put(await readFile(join(pkg, 'src/blake3.mjs')), 'mjs');
const css = await put(await ask('C'), 'css');
const catalogue = await ask('L');
const js = await put(await ask('J' + hash + css), 'mjs');
await writeFile(join(out, 'backdrop.mjs'), await ask('S' + js));
const named = JSON.parse(new TextDecoder().decode(catalogue)).clips.flatMap((c) => [c.renditions ?? [], c.poster ?? [], c.poster720 ?? []].flat());
for (const item of named) {
  const file = typeof item === 'string' ? item : item.file;
  await copyFile(join(media, file.replace(/^media\//, '')), join(out, file));
}
console.log(JSON.stringify({ hash, css, js, catalogueBytes: catalogue.length, media: named.length }, null, 1));
