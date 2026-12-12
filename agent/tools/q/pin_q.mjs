// Pins the agent kernel with Q in it, as the shell opens it: copies agent/app/.prism/build/<holo> to
// shell/kernels/holospace-agent-kernel.holo and writes its BLAKE3 κ, SHA-256, vector count and the word "q" into the
// "agent" entry of shell/kernels/kernel.json. Local trials only: a release pins through the pin workflow.
// Usage: node agent/tools/q/pin_q.mjs <vectors>
import { readFile, writeFile, readdir, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { blake3Hex } from "../../../shell/vendor/prism-code/src/blake3.mjs";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const vectors = Number(process.argv[2]);
if (!Number.isSafeInteger(vectors) || vectors < 1) throw new Error("give the build's vector count");
const build = path.join(repo, "agent/app/.prism/build");
const holo = (await readdir(build)).find((f) => f.endsWith(".holo"));
if (!holo) throw new Error("no built holo in agent/app/.prism/build");
const bytes = await readFile(path.join(build, holo));
const target = path.join(repo, "shell/kernels/holospace-agent-kernel.holo");
await copyFile(path.join(build, holo), target);
const pinFile = path.join(repo, "shell/kernels/kernel.json");
const pins = JSON.parse(await readFile(pinFile, "utf8"));
const entry = pins.onDemand.find((k) => k.name === "agent");
entry.blake3 = `blake3:${blake3Hex(bytes)}`;
entry.sha256 = `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
entry.vectors = vectors;
for (const w of ["q", "project", "steer", "compact", "drive"]) if (!entry.words.includes(w)) entry.words.push(w);
await writeFile(pinFile, JSON.stringify(pins, null, 1) + "\n");
console.log("pinned", entry.blake3, vectors, "vectors");
