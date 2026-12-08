// A driver of real machines for the machine tools (agent-machines.mjs) and the Machines page, for a development
// computer: each machine is a hologram-hv process (`hv attend`) on Linux with KVM, here reached through WSL.
//
// This is the test's stand-in for the desktop app's machine plugin, not the plugin: it shows the tools, the page
// and the cluster record working over machines that really run. What it does not show is the app.
//
//   realMachines({ hv, store, disk, snapshot, image, work, launch, owner, log })
//     hv        the engine's binary, built with `attend`, `--link` and `--volume`
//     store     its κ store; disk: the node image's disk; snapshot: a snapshot of that image, booted and asleep
//     image     the sha256 of the disk, which the cluster record names
//     work      a directory of the host's for links, scratch space and volume files (Linux path)
//     launch    how a Linux command is started from here: [] on Linux, ["wsl", "-u", "root", "--"] on Windows
//
// A snapshot wakes only with the memory it slept with, so every machine here has the snapshot's memory whatever
// size the `size` word chose; the chosen size is kept on the machine's row and nothing is claimed of it.
import { spawn, spawnSync } from "node:child_process";
import { cpus, totalmem } from "node:os";
import { createInterface } from "node:readline";

const hex = (text) => Buffer.from(text, "utf8").toString("hex");
const unhex = (text) => (text === "-" || !text ? "" : Buffer.from(text, "hex").toString("utf8"));

export function realMachines({ hv, store, disk, snapshot, image, work, launch = [], owner = "ada", memoryMiB = 1024, processors = 2, log = () => {} }) {
  const machines = new Map();
  let record = null, token = null, made = 0;
  const sh = (command) => spawnSync(launch[0] ?? "sh", [...launch.slice(1), ...(launch.length ? ["sh", "-c", command] : ["-c", command])], { encoding: "utf8", env: { ...process.env, MSYS_NO_PATHCONV: "1" } });
  sh(`mkdir -p ${work}/link ${work}/volumes && chmod 700 ${work}/link`);

  // The pattern is written so that it does not match the shell that carries it.
  const end = (seat) => sh(`pkill -9 -f -- '--link ${work}/link --seat[ ]${seat}( |$)' || true`);

  /** Start a machine from `from` (a snapshot) at `seat`, with `volume` (a file) when given. */
  async function start({ seat, size = null, volume = null, allow = null, from = snapshot, fromDisk = disk, fromStore = store, id = `m${seat}-${++made}` }) {
    const scratch = `${work}/scratch-${id}`;
    sh(`rm -rf ${scratch} && mkdir -p ${scratch}`);
    const args = ["attend", "--store", fromStore, "--mem", String(memoryMiB), "--cpus", String(processors), "--scratch", scratch, "--disk", fromDisk, "--snapshot", from, "--link", `${work}/link`, "--seat", String(seat), ...(volume ? ["--volume", volume] : []), ...(allow ? ["--allow", allow.join(",")] : [])];
    const child = spawn(launch[0] ?? hv, launch.length ? [...launch.slice(1), hv, ...args] : args, { stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, MSYS_NO_PATHCONV: "1" } });
    const lines = createInterface({ input: child.stdout });
    const waiting = [];
    const machine = { id, seat, size, volume, child, state: "starting", errors: "", ask: (line) => new Promise((done, fail) => { waiting.push({ done, fail }); child.stdin.write(`${line}\n`); }) };
    child.stderr.on("data", (b) => { machine.errors = (machine.errors + b.toString("latin1")).slice(-4000); });
    const awake = new Promise((done, fail) => { waiting.push({ done, fail }); });
    lines.on("line", (line) => waiting.shift()?.done(line));
    child.on("exit", () => { machine.state = "stopped"; for (const w of waiting.splice(0)) w.fail(new Error(`machine ${id} stopped: ${machine.errors.slice(-300)}`)); });
    const first = await awake;
    if (!first.startsWith("awake")) throw new Error(`machine ${id} did not wake: ${first}`);
    machine.state = "running";
    machine.wokeSeconds = Number(first.split(" ")[1]);
    machines.set(id, machine);
    log(`machine ${id} awake at seat ${seat} in ${machine.wokeSeconds}s${volume ? ` with volume ${volume}` : ""}`);
    return machine;
  }

  const driver = {
    list: async () => [...machines.values()].map((m) => ({ id: m.id, state: m.state, kind: "node" })),
    create: async ({ seat, size, volume = null, allow = null, from, fromDisk, fromStore, fromImage }) => { const m = await start({ seat, size, volume, allow, from, fromDisk, fromStore }); m.image = fromImage ?? image; return { id: m.id, owner, image: m.image }; },
    device: async () => ({ memoryGiB: totalmem() / 2 ** 30, processors: cpus().length, pressure: false }),
    run: async (id, command, { stdin } = {}) => {
      const m = machines.get(id);
      if (!m || m.state !== "running") return { status: 255, out: `machine ${id} is not running` };
      // The agent takes a command and no input, so input rides in the command as base64, which no shell reads as anything
      // else. The command is grouped, so whichever of its parts reads input is given it.
      const whole = stdin === undefined ? command : `echo ${Buffer.from(String(stdin), "utf8").toString("base64")} | base64 -d | { ${command}
}`;
      const [, status, out, err] = (await m.ask(hex(whole))).split(" ");
      return { status: Number(status), out: unhex(out) + unhex(err) };
    },
    remove: async (id) => {
      const m = machines.get(id);
      if (!m) return false;
      const gone = new Promise((done) => m.child.once("exit", done));
      m.child.stdin.end();
      // A launcher may not pass the end of input on: after a while the machine's process is ended by name.
      const timer = setTimeout(() => { end(m.seat); m.child.kill("SIGKILL"); }, 20_000);
      await gone; clearTimeout(timer);
      machines.delete(id);
      log(`machine ${id} stopped`);
      return true;
    },
    node: async () => ({ owner, image }),
    record: async () => record,
    keep: async (next) => { record = next; },
    token: async () => (token ??= Array.from(globalThis.crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("")),
    // Beyond what the tools ask of a driver, for the tests that are about machines themselves.
    /** Kill a machine's process without a word to its guest: a node lost. */
    kill: async (id) => { const m = machines.get(id); if (!m) return; const gone = new Promise((done) => m.child.once("exit", done)); end(m.seat); m.child.kill("SIGKILL"); await gone; machines.delete(id); log(`machine ${id} killed`); },
    /** Put a machine to sleep: its snapshot's name. The machine's process ends. */
    sleep: async (id) => { const m = machines.get(id); const gone = new Promise((done) => m.child.once("exit", done)); const line = await m.ask("sleep"); await gone; machines.delete(id); return line.split(" ")[1]; },
    /** A new volume file of `sizeMiB`, all zeros, sparse. */
    volumeFile: (name, sizeMiB) => { const path = `${work}/volumes/${name}.img`; const made = sh(`rm -f ${path} && truncate -s ${sizeMiB}M ${path} && echo ok`); if (!made.stdout.includes("ok")) throw new Error(`volume ${name}: ${made.stderr}`); return path; },
    machine: (id) => machines.get(id),
    stopAll: async () => { for (const id of [...machines.keys()]) await driver.remove(id).catch(() => {}); },
    sh,
  };
  return driver;
}
