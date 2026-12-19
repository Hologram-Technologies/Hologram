// Carries out a model's plan on the Hologram shell's own container (@holospace/api: the one the IDE page,
// hosts/web/project.html, already boots). It decides nothing: the steps, the commands and the hosts are the projection's.
// The same function serves Node (node-lane.mjs) and the IDE page; it needs only `spawn`, `on` and a gate.
//
//   gate.allow(hosts)  is called before each step with the hosts that step may reach (none for most steps). The
//                      caller gives the gate to the container as its install fetch, so the installer can reach
//                      nothing else. A process in the container has the container's loopback only (hosts/web/node).
//   say(text)          takes each step's sentence and each process's output: the IDE's terminal, or a log.
// Gives { port, url, ms: [{ step, ms }] } once the app's server answers, or throws with the step that failed.
export async function runPlan(container, read, { gate, say = () => {}, kept = false } = {}) {
  if (!read.sound) throw new Error("the model's own check of this plan did not hold; nothing was started");
  if (read.app.lane !== 2) throw new Error("this runner carries out the Node lane only");
  let ready = null; const served = new Promise((resolve) => container.on("server-ready", (port, url) => resolve((ready = { port, url }))));
  const ms = [], steps = read.plan, lastRun = steps.map((s) => s.step).lastIndexOf("run");
  let server = null;
  // `kept`: the tree this container restored already holds what the steps up to "keep" made, so they are not repeated.
  const from = kept ? steps.findIndex((s) => s.step === "keep") + 1 : 0;
  for (let i = from; i < steps.length; i++) {
    const s = steps[i], t = performance.now();
    if (s.step === "run") {
      const [net, command] = s.fields, hosts = read.hosts.slice(0, net);
      gate?.allow(hosts);
      if (command === "true") { ms.push({ step: "run (nothing to do)", ms: 0 }); continue; }
      say(`\n$ ${command}    ${hosts.length ? `may reach ${hosts.join(", ")}` : "no network"}\n`);
      const [name, ...args] = command.split(" "), process = await container.spawn(name, args);
      let out = ""; process.output.pipeTo(new WritableStream({ write(d) { out += d; say(d); } })).catch(() => {});
      if (i === lastRun && steps.some((x) => x.step === "port")) {
        // The start command: it stays running. Ready when the server it opens is announced, failed if it ends first.
        server = process;
        await Promise.race([served, process.exit.then((code) => { throw Object.assign(new Error(`"${command}" ended with ${code} before any server answered`), { out }); })]);
      } else {
        const code = await process.exit; if (code !== 0) throw Object.assign(new Error(`"${command}" ended with ${code}`), { out });
      }
      gate?.allow([]);
      ms.push({ step: command, ms: performance.now() - t });
    } else if (s.step === "port") { await served; ms.push({ step: "port", ms: performance.now() - t }); }
    else if (s.step === "hold" || s.step === "keep") ms.push({ step: s.step, ms: 0 });   // held before mount; kept by the store
    else throw new Error(`the plan has a "${s.step}" step this runner does not carry out`);
  }
  return { ...ready, ms, stop: () => server?.kill() };
}

/** A fetch that reaches only the hosts last allowed, over https, and counts what it let through and what it refused. */
export function hostGate(inner = globalThis.fetch.bind(globalThis)) {
  let allowed = new Set(); const seen = { requests: 0, bytes: 0, refused: [], hosts: new Set() };
  const fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input.url);
    if (url.protocol !== "https:" || !allowed.has(url.hostname)) { seen.refused.push(url.host); throw new Error(`refused: ${url.host} is not a host this step may reach`); }
    seen.requests++; seen.hosts.add(url.hostname);
    const answer = await inner(input, init); const length = Number(answer.headers.get("content-length") ?? 0); if (length) seen.bytes += length;
    return answer;
  };
  return { fetch, allow: (hosts) => { allowed = new Set(hosts); }, seen };
}
