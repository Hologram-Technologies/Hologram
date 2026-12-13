// Copies the media files the model names (request N: one path per line, each media/<kappa>.<ext>) from a store to
// the site. It decides nothing and checks nothing: every byte is checked against its kappa where it is used, in the
// page. Hand-written host I/O, counted as debt in holohub/backdrop/generated.toml.
// Usage: node tools/media.mjs <prism-code package dir> <holo> <store dir> <out dir>
import { readFile, mkdir, copyFile } from 'node:fs/promises';
import { join, basename } from 'node:path';
import { pathToFileURL } from 'node:url';

const [pkg, holoPath, store, out] = process.argv.slice(2);
const { loadArchive } = await import(pathToFileURL(join(pkg, 'src/index.mjs')).href);
const app = await loadArchive(await readFile(holoPath));
const list = new TextDecoder().decode(await app.dispatch(new TextEncoder().encode('N'))).split('\n');
await mkdir(join(out, 'media'), { recursive: true });
for (const file of list) await copyFile(join(store, basename(file)), join(out, file));
console.log(`${list.length} media files`);
