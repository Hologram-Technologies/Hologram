// Pins the agent kernel with Q in it, as the shell opens it: copies model/foundation/agent/app/.prism/build/<holo> to
// hosts/web/kernels/holospace-agent-kernel.holo and writes its BLAKE3 κ, SHA-256, vector count and the word "q" into the
// "agent" entry of hosts/web/kernels/kernel.json. Local trials only: a release pins through the pin workflow.
// With "voice" after the count, pins the voice kernel (model/foundation/voice/) the same way, with its words tongue and utter.
// Usage: node model/foundation/agent/tools/q/pin_q.mjs <vectors> [voice]
import { readFile, writeFile, readdir, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { blake3Hex } from "../../../../../hosts/web/vendor/prism-code/src/blake3.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const vectors = Number(process.argv[2]);
if (!Number.isSafeInteger(vectors) || vectors < 1) throw new Error("give the build's vector count");
const kernel = process.argv[3] === "voice" ? "voice" : "agent";
const build = path.join(repo, kernel === "voice" ? "model/foundation/voice/app/.prism/build" : "model/foundation/agent/app/.prism/build");
const holo = (await readdir(build)).find((f) => f.endsWith(".holo"));
if (!holo) throw new Error(`no built holo in ${build}`);
const bytes = await readFile(path.join(build, holo));
const target = path.join(repo, `hosts/web/kernels/holospace-${kernel}-kernel.holo`);
await copyFile(path.join(build, holo), target);
const pinFile = path.join(repo, "hosts/web/kernels/kernel.json");
const pins = JSON.parse(await readFile(pinFile, "utf8"));
const entry = pins.onDemand.find((k) => k.name === kernel);
entry.blake3 = `blake3:${blake3Hex(bytes)}`;
entry.sha256 = `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
entry.vectors = vectors;
for (const w of kernel === "voice" ? ["tongue", "utter"] : ["q", "project", "steer", "compact", "drive"]) if (!entry.words.includes(w)) entry.words.push(w);
await writeFile(pinFile, JSON.stringify(pins, null, 1) + "\n");
console.log("pinned", entry.blake3, vectors, "vectors");
