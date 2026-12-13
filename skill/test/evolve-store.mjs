// Writes the slice's block store for the browser page: skill/web/store/<cid> for every block, and index.json naming
// them and two models to open. Test fixture, not shipped: node skill/test/evolve-store.mjs [holo]
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as E from "../web/evolve.mjs";

const holo = process.argv[2] ?? fileURLToPath(new URL("../app/.prism/build/holospace-skill-kernel.holo", import.meta.url));
const dir = fileURLToPath(new URL("../web/store/", import.meta.url));
const store = E.memoryStore();
const root = E.putHolo(store, readFileSync(holo));
const genesis = E.genesis(store, root, 2);
// A second model whose stored bytes are altered after it is named: opening it by its κ must be refused.
const tampered = E.genesis(store, root, 1);
const bytes = new Uint8Array(store.held.get(tampered)); bytes[bytes.length - 2] ^= 1; store.held.set(tampered, bytes);
rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
for (const [cid, b] of store.held) writeFileSync(dir + cid, b);
writeFileSync(dir + "index.json", JSON.stringify({ blocks: [...store.held.keys()], genesis, tampered, checker: root }, null, 1));
console.log(JSON.stringify({ genesis, tampered, checker: root, blocks: store.held.size }));
