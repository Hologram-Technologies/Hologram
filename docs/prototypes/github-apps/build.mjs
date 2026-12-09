// The build lane's one function, for a tab (origin/engine.mjs) and for Node. It carries out the model's plan for a
// web app with a build (kind 11, lane 4 in rules.lex.txt: hold, install, build, keep, page) up to "keep", in the
// Hologram shell's own container (@holospace/api, given by the caller), then reads the folder the build wrote and
// names every file in it by address. It decides nothing: the commands and the hosts each may reach are the
// projection's. The installer is given one fetch (plan.mjs's gate), so only the install step reaches a host.
import { kappa } from "./lib/blake3.mjs";
const enc = new TextEncoder(), FOLDERS = ["dist", "build", "out", "www", "public", "docs", "_site"];
const within = (promise, ms, what) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`${what} gave no end in ${Math.round(ms / 1000)} s`)), ms); })]).finally(() => clearTimeout(timer)); };

/** Gives { files: [{ path, kappa, bytes, size }], manifestBytes, manifestKappa, folder, steps, outside }, or throws with `.reason`. */
export async function buildApp(WebContainer, got, read, gate, { boot = {}, limit = 240000, rules = null, say = () => {} } = {}) {
  if (!read.sound || read.app.lane !== 4) throw new Error("this runner carries out the build lane only");
  const container = await WebContainer.boot({ warm: false, install: { fetch: gate.fetch }, ...boot }), before = { requests: gate.seen.requests, bytes: gate.seen.bytes }, steps = []; let log = "";
  try {
    const tree = {}; for (const file of got.files) { let at = tree; const parts = file.path.split("/"); for (const dir of parts.slice(0, -1)) at = (at[dir] ??= { directory: {} }).directory; at[parts.at(-1)] = { file: { contents: file.bytes } }; }
    await container.mount(tree);
    // The shell names /tmp as its temp folder but does not make it; esbuild as WebAssembly writes there.
    try { const made = await container.spawn("mkdir", ["-p", "/tmp"]); await made.exit; } catch { /* a build that needs no temp folder goes on */ }
    for (const s of read.plan) {
      if (s.step === "keep") break; if (s.step !== "run") continue;
      const [net, command] = s.fields; if (command === "true") continue;
      gate.allow(read.hosts.slice(0, net)); say(command); const t = performance.now(), [name, ...args] = command.split(" "), env = net === 0 ? Object.fromEntries((read.sets ?? []).flatMap((w, i, all) => (i % 2 ? [] : [[w, all[i + 1] ?? ""]]))) : {}, child = await container.spawn(name, args, Object.keys(env).length ? { env } : {});
      child.output.pipeTo(new WritableStream({ write(d) { log += d; } })).catch(() => {});
      const code = await within(child.exit, limit, `"${command}"`).catch((error) => { try { child.kill(); } catch {} throw error; }); gate.allow([]);
      steps.push({ step: command, ms: Math.round(performance.now() - t), code }); if (code !== 0) throw new Error(`"${command}" ended with ${code}`);
    }
    const source = new Map(got.files.map((x) => [x.path, x.bytes])), same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
    const changed = async (dir) => { for (const e of await container.fs.readdir(dir, { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.isDirectory()) { if (await changed(p)) return true; } else { const had = source.get(p); if (!had || !same(had, new Uint8Array(await container.fs.readFile(p)))) return true; } } return false; };
    let folder = null; for (const dir of FOLDERS) { try { await container.fs.readFile(`${dir}/index.html`); if (!source.has(`${dir}/index.html`) || (await changed(dir))) { folder = dir; break; } } catch { /* not this one */ } }
    if (!folder) throw new Error(`the build ended without writing a page (looked in ${FOLDERS.join(", ")})`);
    const files = [], walk = async (dir) => { for (const e of await container.fs.readdir(dir, { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.isDirectory()) await walk(p); else { const bytes = new Uint8Array(await container.fs.readFile(p)); files.push({ path: p.slice(folder.length + 1), bytes, kappa: kappa(bytes), size: bytes.length }); } } }; await walk(folder);
    let base = null; const page = new TextDecoder().decode(files.find((x) => x.path === "index.html").bytes);
    for (const hit of page.matchAll(/(?:src|href)\s*=\s*["']((?:https?:)?\/\/[^"']+)["']/gi)) { const u = hit[1].split(/[?#]/)[0], own = files.find((f) => f.path !== "index.html" && u.endsWith(`/${f.path}`)); if (own) { base = u.slice(0, -own.path.length); break; } }
    const manifestBytes = enc.encode(JSON.stringify({ profile: "hologram/tree/1", built: { from: got.manifestKappa, rules, folder, base }, files: files.map((x) => [x.path, x.kappa, x.size, "100644"]) }));
    return { files, manifestBytes, manifestKappa: kappa(manifestBytes), folder, base, steps, outside: { requests: gate.seen.requests - before.requests, bytes: gate.seen.bytes - before.bytes, hosts: [...gate.seen.hosts] } };
  } catch (error) { throw Object.assign(error, { reason: log.replace(/\x1b\[[0-9;]*m/g, "").slice(-3000), steps }); }
  finally { gate.allow([]); try { container.teardown(); } catch { /* already */ } }
}
