// The cluster's tests on machines that really run (docs/COMPUTE-KUBERNETES-PHASE-B.md, -PHASE-C.md). Not run in CI:
// they need a Linux host with KVM, hologram-hv built with `attend`, `--link` and `--volume`, and node images
// imported and asleep. On the development computer that host is WSL.
//
//   node run.mjs <config.json> <stage> [<stage> ...]
//
// config: { hv, work, launch, owner, a: { store, disk, snapshot, snapshotVolume, image, kernel }, b: { ... } }
//   a and b are two node images (b only for `upgrade` and `alpine`); snapshotVolume is a snapshot that slept with a
//   256 MiB volume, which a machine that is given a volume wakes from.
// Stages: tools, page, volume, upgrade, alpine, kube, reopen, egress. Each prints its measurements as one JSON
// line beginning `RESULT`, and stops every machine it started. Times are from this script's clock, one run each.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join as joinPath, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { kernels } from "../helpers.mjs";
import { fleetKernel } from "../../fleet.mjs";
import { attach, clusterOf, join, leave, nodeCommand, reimage, replace, stale, volumeManifest, volumeOf, withVolume } from "../../cluster.mjs";
import { machineTools, MACHINE_TOOLS } from "../../agent-machines.mjs";
import { agentTools } from "../../agent-tools.mjs";
import { memoryBacking, openStore } from "../../store.mjs";
import { createVfs } from "../../vfs.mjs";
import { openBranch } from "../../agent-branch.mjs";
import { realMachines } from "./driver.mjs";

const config = JSON.parse(readFileSync(process.argv[2], "utf8"));
const stages = process.argv.slice(3);
const fleet = fleetKernel(kernels);
const owner = config.owner ?? "ada";
const t0 = Date.now();
const log = (text) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s] ${text}`);
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
const seconds = (since) => Number(((Date.now() - since) / 1000).toFixed(1));

/** Wait until `probe` gives something truthy; the seconds it took. */
async function until(what, probe, limit = 300_000, every = 2000) {
  const began = Date.now();
  for (;;) {
    let got = null;
    try { got = await probe(); } catch { got = null; }
    if (got) return seconds(began);
    if (Date.now() - began > limit) throw new Error(`timed out after ${limit / 1000} s: ${what}`);
    await pause(every);
  }
}
const driverFor = (stage, image = config.a) => realMachines({ hv: config.hv, store: image.store, disk: image.disk, snapshot: image.snapshot, image: image.image, work: `${config.work}/${stage}`, launch: config.launch ?? [], owner, log });
const from = (image, volume = false) => ({ from: volume ? image.snapshotVolume : image.snapshot, fromDisk: image.disk, fromStore: image.store, fromImage: image.image });
const out = async (d, id, command, stdin) => (await d.run(id, command, stdin === undefined ? {} : { stdin })).out;
/** The names of the nodes the cluster itself reports Ready. */
const readyNodes = async (d, server) => (await out(d, server, "kubectl get nodes --no-headers 2>/dev/null")).split("\n").map((l) => l.trim().split(/\s+/)).filter((w) => w[1] === "Ready").map((w) => w[0]).sort();
const runningPods = async (d, server, app) => (await out(d, server, `kubectl get pods -l app=${app} -o wide --no-headers 2>/dev/null`)).split("\n").map((l) => l.trim().split(/\s+/)).filter((w) => w[1] === "1/1" && w[2] === "Running").map((w) => ({ pod: w[0], node: w[6] }));
const kernelsOf = async (d, server) => Object.fromEntries((await out(d, server, "kubectl get nodes --no-headers -o custom-columns=N:.metadata.name,K:.status.nodeInfo.kernelVersion 2>/dev/null")).split("\n").map((l) => l.trim().split(/\s+/)).filter((w) => w.length === 2));
const busybox = async (d, server) => (await out(d, server, "ctr -n k8s.io images ls -q | grep -m1 busybox")).trim();
const apply = async (d, server, manifest) => { const r = await d.run(server, "kubectl apply -f -", { stdin: JSON.stringify(manifest) }); assert.equal(r.status, 0, r.out); return r.out; };
const idle = (image, name, replicas, extra = {}) => ({
  apiVersion: "apps/v1", kind: "Deployment", metadata: { name }, spec: { replicas, strategy: { type: "Recreate" }, selector: { matchLabels: { app: name } },
    template: { metadata: { labels: { app: name } }, spec: { terminationGracePeriodSeconds: 2, ...extra.pod, containers: [{ name, image, imagePullPolicy: "IfNotPresent", command: ["sh", "-c", "trap 'exit 0' TERM; while true; do sleep 1; done"], ...extra.container }] } } },
});
const result = (stage, facts) => console.log(`RESULT ${JSON.stringify({ stage, ...facts })}`);

/** A node by the record: the machine, the kernel's yes, the node image's own command. Gives [record, machine id]. */
async function node(d, record, { seat, role, image = config.a, volume = null, pool, store }) {
  let file = null;
  if (volume) file = `${config.work}/${d.stage}/volumes/${volume}.img`;
  const made = await d.create({ seat, volume: file, ...from(image, volume !== null), ...(store ? { fromStore: store } : {}) });
  let next = await join(fleet, record, { id: made.id, owner: made.owner, image: made.image, role, seat, ...(pool ? { pool } : {}) });
  if (volume) next = await attach(fleet, next, volume, { id: made.id, owner: made.owner });
  const start = nodeCommand(next, seat, await d.token());
  assert.equal(start.volume, volume);
  const ran = await d.run(made.id, start.command);
  assert.equal(ran.status, 0, `node-${seat} did not start: ${ran.out}`);
  return [next, made.id];
}

const STAGES = {
  /** Phase B's fourth exit test over real machines: the agent's tools, by grant. */
  async tools() {
    const d = driverFor("tools");
    try {
      const live = createVfs(); live.fs.mkdir("/workspace", { recursive: true });
      const store = openStore(memoryBacking(new Map()), kernels);
      const branch = await openBranch({ kernels, store, live, session: "real" });
      const t = agentTools({ kernels, branch, store, machines: d });
      const caller = (allowed) => ({ granted: true, live: true, signed: true, bound: true, scope: "all", allowed, consent: new Set(["c"]) });
      const one = async (name, input, allowed = "network") => (await t.call([{ id: "c", name, input }], caller(allowed)))[0];
      const web = (image) => idle(image, "web", 2);

      // A read grant first: every changing call is refused by name and no machine is made.
      const changing = Object.entries(MACHINE_TOOLS).filter(([, row]) => row.effect !== "read").map(([name]) => name);
      const refusals = {};
      for (const name of changing) refusals[name] = (await one(name, { nodes: 2, seat: 1, manifest: web("busybox") }, "read")).answer;
      assert.deepEqual([...new Set(Object.values(refusals))], ["effectBeyondGrant"]);
      assert.deepEqual(await d.list(), []);

      let began = Date.now();
      const made = await one("cluster.create", { nodes: 2 });
      assert.equal(made.answer, "ok", JSON.stringify(made));
      const createSeconds = seconds(began);
      const server = (await d.record()).nodes[0].id;
      const readySeconds = createSeconds + await until("two nodes Ready", async () => (await readyNodes(d, server)).length === 2);
      const status = await one("cluster.status", {}, "read");
      assert.match(status.result.reported, /node-1\s+Ready/);

      began = Date.now();
      const applied = await one("cluster.apply", { manifest: web(await busybox(d, server)) });
      assert.equal(applied.answer, "ok", JSON.stringify(applied));
      await until("two Pods Running", async () => (await runningPods(d, server, "web")).length === 2);
      const podsSeconds = seconds(began);
      const pods = await one("cluster.pods", { namespace: "default" }, "read");
      assert.equal((pods.result.out.match(/Running/g) ?? []).length, 2);

      // A privileged container is refused by the workload word, by name, and nothing is applied.
      const privileged = await one("cluster.apply", { manifest: idle("busybox", "root", 1, { container: { securityContext: { privileged: true } } }) });
      assert.equal(privileged.result.error, "fleet.workload", JSON.stringify(privileged));

      began = Date.now();
      assert.deepEqual((await one("cluster.add", {})).result, { added: "node-3", seat: 3 });
      await until("node-3 Ready", async () => (await readyNodes(d, server)).includes("node-3"));
      const addSeconds = seconds(began);
      began = Date.now();
      assert.deepEqual((await one("cluster.remove", { seat: 2 })).result, { removed: "node-2", seat: 2 });
      await until("two Pods Running without node-2", async () => { const p = await runningPods(d, server, "web"); return p.length === 2 && p.every((x) => x.node !== "node-2"); });
      const removeSeconds = seconds(began);
      assert.deepEqual(await readyNodes(d, server), ["node-1", "node-3"]);
      assert.equal((await d.list()).length, 2);
      result("tools", { refusedWithReadGrant: refusals, createSeconds, readySeconds, podsSeconds, privilegedRefused: `${privileged.result.error} (${privileged.result.answer})`, addSeconds, removeSeconds, nodesAtEnd: await readyNodes(d, server) });
    } finally { await d.stopAll(); }
  },

  /** The Machines page in a browser, its driver the real machines. */
  async page() {
    const d = driverFor("page");
    const moduleAt = process.env.PLAYWRIGHT_MODULE ?? joinPath(execSync("npm root -g", { encoding: "utf8" }).trim(), "playwright", "index.mjs");
    const playwright = await import(pathToFileURL(moduleAt).href);
    const root = fileURLToPath(new URL("../../", import.meta.url));
    const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".holo": "application/octet-stream", ".wasm": "application/wasm" };
    const server = createServer(async (request, response) => {
      try {
        const path = resolve(root, "." + new URL(request.url, "http://localhost").pathname);
        assert.ok(path.startsWith(root.endsWith(sep) ? root : root + sep));
        response.setHeader("content-type", types[extname(path)] ?? "application/octet-stream");
        response.end(await readFile(path));
      } catch { response.writeHead(404).end(); }
    });
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    const browser = await playwright.chromium.launch();
    try {
      const page = await browser.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e)));
      // The page's driver is the real one, called across the test's bridge; nothing else on the page is changed.
      await page.exposeFunction("__machines", async (method, args) => { const answer = await d[method](...args); return answer === undefined ? null : JSON.parse(JSON.stringify(answer)); });
      await page.addInitScript(() => { globalThis.hologramMachines = Object.fromEntries(["list", "create", "device", "run", "remove", "node", "record", "keep", "token"].map((m) => [m, (...a) => window.__machines(m, a)])); });
      await page.goto(`http://127.0.0.1:${server.address().port}/machines.html`);
      await page.waitForFunction(() => window.machines?.ready || window.machines?.error, null, { timeout: 60_000 });
      assert.equal(await page.evaluate(() => window.machines.error), null);
      const outcome = async (pattern) => { await page.waitForFunction((source) => new RegExp(source).test(document.getElementById("outcome").textContent), pattern.source, { timeout: 600_000 }); return page.textContent("#outcome"); };

      let began = Date.now();
      await page.fill("#nodes", "2");
      await page.click("#create button");
      assert.equal(await outcome(/^Cluster formed|refused/), "Cluster formed: node-1, node-2");
      const formSeconds = seconds(began);
      const id = (await d.record()).nodes[0].id;
      await until("two nodes Ready", async () => (await readyNodes(d, id)).length === 2);
      // The page shows what the cluster itself reports.
      await page.reload();
      await page.waitForFunction(() => window.machines?.ready, null, { timeout: 60_000 });
      const reported = await page.textContent("#reported");
      assert.match(reported, /node-1\s+Ready/); assert.match(reported, /node-2\s+Ready/);
      assert.equal(await page.locator("#machine-list li").count(), 2);

      began = Date.now();
      await page.click("#add");
      assert.equal(await outcome(/^Added|refused/), "Added node-3 at seat 3");
      const addSeconds = seconds(began);
      await page.click("#node-list li:nth-child(1) button");
      assert.match(await outcome(/refused/), /^cluster\.remove refused, cluster\.server: the server leaves last/);
      await page.click("#node-list li:nth-child(2) button");
      assert.equal(await outcome(/^Removed/), "Removed node-2");
      await until("node-1 and node-3 Ready, node-2 gone", async () => (await readyNodes(d, id)).join() === "node-1,node-3");
      await page.reload();
      await page.waitForFunction(() => window.machines?.ready, null, { timeout: 60_000 });
      const rows = await page.locator("#node-list li").allTextContents();
      if (config.shots) await page.screenshot({ path: joinPath(config.shots, "machines-page-real.png"), fullPage: true });
      assert.deepEqual(errors, []);
      result("page", { browser: "chromium", formSeconds, addSeconds, serverRemovalRefused: true, rowsAtEnd: rows.map((r) => r.replace(/Remove$/, "").trim()), reportedAtEnd: (await page.textContent("#reported")).split("\n").map((l) => l.trim().split(/\s+/).slice(0, 2).join(" ")).filter(Boolean) });
    } finally { await browser.close(); server.close(); await d.stopAll(); }
  },

  /** Phase B's third exit test: a volume's data survives its Pod moving to another node. */
  async volume() {
    const d = driverFor("volume"); d.stage = "volume";
    try {
      let c = withVolume(clusterOf({ owner, image: config.a.image }), { name: "data", sizeMiB: 256 });
      const file = d.volumeFile("data", 256);
      let m1, m2, m3;
      [c, m1] = await node(d, c, { seat: 1, role: "server" });
      [c, m2] = await node(d, c, { seat: 2, role: "agent", volume: "data" });
      assert.equal(volumeOf(c, "data").seat, 2);
      await until("two nodes Ready", async () => (await readyNodes(d, m1)).length === 2);
      const label = (name) => out(d, m1, `kubectl get node ${name} -o jsonpath='{.metadata.labels.hologram\\.volume/data}'`);
      assert.equal(await label("node-2"), "held");
      // The kernel refuses the volume to a second node while the first holds it.
      const second = await attach(fleet, c, "data", { id: m1, owner }).then(() => "attached", (e) => `${e.code} (${e.answer})`);
      assert.equal(second, "fleet.attach (held)");

      const image = await busybox(d, m1);
      await apply(d, m1, volumeManifest(c, "data"));
      await apply(d, m1, { apiVersion: "v1", kind: "PersistentVolumeClaim", metadata: { name: "data" }, spec: { accessModes: ["ReadWriteOnce"], storageClassName: "holo-volume", volumeName: "holo-data", resources: { requests: { storage: "256Mi" } } } });
      await apply(d, m1, idle(image, "keep", 1, { pod: { volumes: [{ name: "data", persistentVolumeClaim: { claimName: "data" } }] }, container: { volumeMounts: [{ name: "data", mountPath: "/data" }] } }));
      await until("the Pod Running on node-2", async () => (await runningPods(d, m1, "keep"))[0]?.node === "node-2");
      const marker = `kept-${Date.now()}`;
      const wrote = await d.run(m1, `kubectl exec deploy/keep -- sh -c 'echo ${marker} > /data/marker && sync && cat /data/marker'`);
      assert.equal(wrote.out.trim(), marker, wrote.out);

      // The node is lost without a word to its guest. The volume is free, and a new node is given it.
      const began = Date.now();
      await d.kill(m2);
      c = leave(c, 2);
      assert.equal(volumeOf(c, "data").seat, null);
      await out(d, m1, "kubectl delete node node-2 --ignore-not-found; kubectl delete pod -l app=keep --force --grace-period=0 2>&1");
      [c, m3] = await node(d, c, { seat: 3, role: "agent", volume: "data" });
      await until("node-3 Ready", async () => (await readyNodes(d, m1)).includes("node-3"));
      const nodeSeconds = seconds(began);
      assert.equal(await label("node-3"), "held");
      await until("the Pod Running on node-3", async () => (await runningPods(d, m1, "keep"))[0]?.node === "node-3");
      const read = await d.run(m1, "kubectl exec deploy/keep -- cat /data/marker");
      assert.equal(read.out.trim(), marker, read.out);
      const movedSeconds = seconds(began);
      const onHost = d.sh(`blkid -o value -s LABEL -s TYPE ${file}`).stdout.trim().split("\n").join(" ");
      result("volume", { sizeMiB: 256, written: marker, readOnTheNewNode: read.out.trim(), secondNodeRefused: second, nodeReadySecondsFromLoss: nodeSeconds, podRunningAndReadSecondsFromLoss: movedSeconds, fileOnHost: onHost, podNodeBefore: "node-2", podNodeAfter: "node-3" });
    } finally { await d.stopAll(); }
  },

  /** A rolling upgrade from image a to image b: the agent, then the server, whose state is on a volume. */
  async upgrade() {
    const d = driverFor("upgrade"); d.stage = "upgrade";
    const { a, b } = config;
    try {
      let c = withVolume(clusterOf({ owner, image: a.image }), { name: "state", sizeMiB: 256 });
      d.volumeFile("state", 256);
      let m1, m2;
      [c, m1] = await node(d, c, { seat: 1, role: "server", volume: "state" });
      [c, m2] = await node(d, c, { seat: 2, role: "agent" });
      await until("two nodes Ready", async () => (await readyNodes(d, m1)).length === 2);
      const before = await kernelsOf(d, m1);
      await apply(d, m1, idle(await busybox(d, m1), "web", 2));
      await until("two Pods Running", async () => (await runningPods(d, m1, "web")).length === 2);
      const uid = (await out(d, m1, "kubectl get deployment web -o jsonpath={.metadata.uid}")).trim();

      c = reimage(c, b.image);
      assert.deepEqual(stale(c).map((n) => n.name), ["node-2", "node-1"]);
      // The agent: drained, forgotten, stopped, and a machine from the new image takes its seat.
      let began = Date.now();
      await out(d, m1, "kubectl drain node-2 --ignore-daemonsets --delete-emptydir-data --force --timeout=90s 2>&1; kubectl delete node node-2");
      await d.remove(m2);
      const n2 = await d.create({ seat: 2, ...from(b) });
      c = await replace(fleet, c, 2, { id: n2.id, owner, image: b.image });
      assert.equal((await d.run(n2.id, nodeCommand(c, 2, await d.token()).command)).status, 0);
      await until("node-2 Ready on the new image", async () => (await readyNodes(d, m1)).includes("node-2") && (await kernelsOf(d, m1))["node-2"] !== before["node-2"]);
      await until("two Pods Running", async () => (await runningPods(d, m1, "web")).length === 2);
      const agentSeconds = seconds(began);

      // The server: stopped cleanly, and a machine from the new image is given the same volume at the same seat.
      began = Date.now();
      await out(d, m1, "rc-service k3s stop 2>&1; sync; umount /var/lib/rancher/k3s/server 2>&1; sync");
      await d.remove(m1);
      const n1 = await d.create({ seat: 1, volume: `${config.work}/upgrade/volumes/state.img`, ...from(b, true) });
      c = await replace(fleet, c, 1, { id: n1.id, owner, image: b.image });
      assert.equal(volumeOf(c, "state").seat, 1);
      const started = await d.run(n1.id, nodeCommand(c, 1, await d.token()).command);
      assert.equal(started.status, 0, started.out);
      const apiSeconds = await until("the API answers again", async () => (await out(d, n1.id, "kubectl get --raw /readyz 2>/dev/null")).trim() === "ok");
      await until("both nodes Ready on the new image", async () => { const k = await kernelsOf(d, n1.id); return (await readyNodes(d, n1.id)).length === 2 && k["node-1"] !== before["node-1"]; });
      await until("two Pods Running", async () => (await runningPods(d, n1.id, "web")).length === 2);
      const serverSeconds = seconds(began);
      const after = await kernelsOf(d, n1.id);
      const uidAfter = (await out(d, n1.id, "kubectl get deployment web -o jsonpath={.metadata.uid}")).trim();
      assert.equal(uidAfter, uid, "the Deployment is the one made before the upgrade");
      assert.deepEqual(stale(c), []);
      result("upgrade", { from: a.kernel, to: b.kernel, kernelsBefore: before, kernelsAfter: after, agentReplacedSeconds: agentSeconds, serverApiBackSeconds: apiSeconds, serverReplacedSeconds: serverSeconds, deploymentKept: uidAfter === uid, podsRunningAtEnd: (await runningPods(d, n1.id, "web")).length });
    } finally { await d.stopAll(); }
  },

  /** k3s on Alpine's own kernel (image b): two nodes, a Deployment, a Service reached across nodes. */
  async alpine() {
    const d = driverFor("alpine", config.b); d.stage = "alpine";
    const image = config.b;
    try {
      let c = clusterOf({ owner, image: image.image }), m1, m2;
      const began = Date.now();
      [c, m1] = await node(d, c, { seat: 1, role: "server", image });
      [c, m2] = await node(d, c, { seat: 2, role: "agent", image });
      const readySeconds = await until("two nodes Ready", async () => (await readyNodes(d, m1)).length === 2);
      const facts = (await out(d, m1, "uname -r; iptables --version; lsmod | grep -c -E '^(ip_tables|iptable_nat|iptable_filter) '; lsmod | grep -c -E '^(nf_tables|nft_compat|nft_chain_nat) '; nft list tables 2>/dev/null | wc -l; iptables-save 2>/dev/null | grep -c KUBE-")).trim().split("\n");
      const bb = await busybox(d, m1);
      const web = idle(bb, "web", 2, { pod: { affinity: { podAntiAffinity: { requiredDuringSchedulingIgnoredDuringExecution: [{ labelSelector: { matchLabels: { app: "web" } }, topologyKey: "kubernetes.io/hostname" }] } } }, container: { command: ["sh", "-c", "mkdir -p /w && hostname > /w/index.html && httpd -f -p 8080 -h /w"] } });
      await apply(d, m1, web);
      await apply(d, m1, { apiVersion: "v1", kind: "Service", metadata: { name: "web" }, spec: { selector: { app: "web" }, ports: [{ port: 80, targetPort: 8080 }] } });
      await until("one Pod on each node", async () => new Set((await runningPods(d, m1, "web")).map((p) => p.node)).size === 2);
      const ip = (await out(d, m1, "kubectl get service web -o jsonpath={.spec.clusterIP}")).trim();
      // The Service is asked from each node until both Pods have answered: that is kube-proxy's rules and the Pod network across the link.
      const seen = {};
      for (const [name, id] of [["node-1", m1], ["node-2", m2]]) {
        const names = new Set();
        await until(`both Pods answer through the Service from ${name}`, async () => { names.add((await out(d, id, `wget -q -T 3 -O - http://${ip}/ 2>/dev/null`)).trim()); names.delete(""); return names.size === 2; }, 120_000, 500);
        seen[name] = [...names].sort();
      }
      const dns = (await out(d, m1, "kubectl run look --rm -i --restart=Never --image=" + bb + " --image-pull-policy=IfNotPresent -- nslookup web.default.svc.cluster.local 2>&1 | grep -c -E 'Address.*10\\.43\\.'")).trim();
      const memory = (await out(d, m1, "free -m | awk 'NR==2{print $3}'")).trim();
      result("alpine", { kernel: facts[0], iptables: facts[1], legacyTableModulesLoaded: Number(facts[2]), nftModulesLoaded: Number(facts[3]), nftTables: Number(facts[4]), kubeChainsInRules: Number(facts[5]), nodesReadySecondsAfterStart: readySeconds, totalSecondsFromFirstMachine: seconds(began), serviceAnsweredFrom: seen, clusterDnsResolvesService: dns !== "0", serverUsedMiB: Number(memory) });
    } finally { await d.stopAll(); }
  },

  /** holo-kube on a machine with no k3s: the files come from another machine on the link and are kept only by SHA-256. */
  async kube() {
    const d = driverFor("kube"); d.stage = "kube";
    const link = (seat) => `modprobe macvlan; ip link add link0 link eth0 type macvlan mode bridge; ip link set link0 address $(printf '52:54:00:4c:4b:%02x' ${seat}); ip addr add 10.0.3.${seat}/24 dev link0; ip link set link0 up`;
    try {
      const desk = await d.create({ seat: 1, ...from(config.a) });
      const mirror = await d.create({ seat: 2, ...from(config.a) });
      // The mirror serves the two files it carries, one request at a time; a third name answers 404.
      const serve = "#!/bin/sh\nread m p v; p=${p#/}; while read h; do [ \"$h\" = \"$(printf '\\r')\" ] && break; done\ncase \"$p\" in k3s) f=/usr/local/bin/k3s;; k3s-airgap-images-amd64.tar.zst) f=/var/lib/rancher/k3s/agent/images/$p;; wrong) f=/etc/hostname;; *) printf 'HTTP/1.0 404 Not Found\\r\\n\\r\\n'; exit 0;; esac\nprintf 'HTTP/1.0 200 OK\\r\\nContent-Length: %s\\r\\n\\r\\n' $(stat -c %s $f); cat $f\n";
      assert.equal((await d.run(mirror.id, `${link(2)}; cat > /tmp/serve.sh; chmod +x /tmp/serve.sh; (nohup nc -lk -p 8080 -e /tmp/serve.sh >/dev/null 2>&1 &); sleep 1; echo up`, { stdin: serve })).out.trim().endsWith("up"), true);
      // The desktop's machine: a node's needs, but no k3s and no images, as an image that is first a desktop is baked.
      const bare = await out(d, desk.id, `${link(1)}; rm -f /usr/local/bin/k3s /usr/local/bin/kubectl /usr/local/bin/crictl /usr/local/bin/ctr /var/lib/rancher/k3s/agent/images/*; holo-kube status; echo "status $?"`);
      assert.match(bare, /no cluster: k3s is not here yet/);
      // The image was baked before a fault in holo-kube was fixed (a comment line in the baked list that names k3s was
      // read as its hash), so the script as it is in this repository is put on the machine; the image is not rebuilt.
      const script = readFileSync(new URL("../../machine/alpine-node/holo-kube", import.meta.url), "utf8").replace(/\r\n/g, "\n");
      assert.equal((await d.run(desk.id, "cat > /tmp/holo-kube && chmod 755 /tmp/holo-kube && mv /tmp/holo-kube $(command -v holo-kube) && echo placed", { stdin: script })).out.trim(), "placed");
      // Wrong bytes under the right name are refused and nothing is kept.
      // Bytes that are not the ones the image was baked with are refused and nothing is kept: here the baked list is
      // altered in a copy, so upstream's own k3s is the file with the wrong SHA-256.
      const wrong = await d.run(desk.id, "mkdir -p /tmp/w/usr/local/share/holo-node && sed '/  k3s$/s/^......../00000000/' /usr/local/share/holo-node/SHA256SUMS > /tmp/w/usr/local/share/holo-node/SHA256SUMS; HOLO_ROOT=/tmp/w HOLO_K3S_FROM=http://10.0.3.2:8080/ HOLO_NODE=true holo-kube start 2>&1 | cut -c1-60; echo \"kept $(ls /tmp/w/usr/local/bin 2>/dev/null | wc -l) files\"");
      assert.match(wrong.out, /has SHA-256/); assert.match(wrong.out, /kept 0 files/);
      const began = Date.now();
      const started = await d.run(desk.id, "HOLO_K3S_FROM=http://10.0.3.2:8080/ holo-kube start 2>&1; echo \"exit $?\"");
      assert.match(started.out, /exit 0/, started.out);
      const fetchSeconds = seconds(began);
      const readySeconds = fetchSeconds + await until("the node Ready", async () => (await readyNodes(d, desk.id)).length === 1);
      const sums = (await out(d, desk.id, "cd /usr/local/bin && sha256sum k3s | cut -c1-64; grep ' k3s$' /usr/local/share/holo-node/SHA256SUMS | cut -c1-64; stat -c %a /etc/holo-node/token; wc -c < /etc/holo-node/token")).trim().split("\n");
      const status = await out(d, desk.id, "holo-kube status");
      await apply(d, desk.id, idle(await busybox(d, desk.id), "web", 1));
      await until("a Pod Running", async () => (await runningPods(d, desk.id, "web")).length === 1);
      const again = Date.now();
      const second = await d.run(desk.id, "HOLO_K3S_FROM=http://10.0.3.9:1/ holo-kube start 2>&1; echo \"exit $?\"");
      result("kube", { before: bare.trim().split("\n").slice(-2).join("; "), wrongBytes: wrong.out.trim().split("\n").slice(-3).join("; "), fetchAndStartSeconds: fetchSeconds, nodeReadySeconds: readySeconds, k3sSha256: sums[0], bakedSha256: sums[1], shaMatches: sums[0] === sums[1], tokenMode: sums[2], tokenBytes: Number(sums[3]), status: status.trim().split("\n").map((l) => l.trim().split(/\s+/).slice(0, 2).join(" ")), podRunning: true, secondStartFetchesNothing: /exit 0/.test(second.out), secondStartSeconds: seconds(again), fetchedFrom: "another machine on the link holding the same two files; upstream's release was not contacted" });
    } finally { await d.stopAll(); }
  },

  /** Phase C's second exit test, native: a three-node cluster asleep is woken, to `kubectl get nodes` answering Ready. */
  async reopen() {
    const d = driverFor("reopen"); d.stage = "reopen";
    try {
      // A store has one writer: an engine appends to it from where the store ended when the engine opened it. Three
      // machines that slept into one store left its index naming the wrong bytes, with no error, and every later
      // snapshot in that store woke corrupt. So each machine that will sleep has a store of its own, a copy of the
      // image's; the engine now refuses a second writer by name.
      const stores = {};
      for (const seat of [1, 2, 3]) { stores[seat] = `${config.work}/reopen/store-${seat}`; d.sh(`rm -rf ${stores[seat]} && cp -r ${config.a.store} ${stores[seat]}`); }
      const settle = () => d.sh("sync; echo 1 > /proc/sys/vm/drop_caches");
      settle();
      let c = clusterOf({ owner, image: config.a.image }), m1, m2, m3;
      [c, m1] = await node(d, c, { seat: 1, role: "server", store: stores[1] });
      [c, m2] = await node(d, c, { seat: 2, role: "agent", store: stores[2] });
      [c, m3] = await node(d, c, { seat: 3, role: "agent", store: stores[3] });
      await until("three nodes Ready", async () => (await readyNodes(d, m1)).length === 3);
      await apply(d, m1, idle(await busybox(d, m1), "web", 3));
      await until("three Pods Running", async () => (await runningPods(d, m1, "web")).length === 3);
      await pause(20_000);
      // Asleep: agents first, the server last. Each machine's process ends; what is left is three names.
      let began = Date.now();
      const snaps = {};
      for (const [seat, id] of [[3, m3], [2, m2], [1, m1]]) { snaps[seat] = await d.sleep(id); settle(); }
      const sleepSeconds = seconds(began);
      settle();
      assert.deepEqual(await d.list(), []);
      // Woken: all three at once, each from its own store, and the question asked of the server as soon as it is
      // awake. The host's file cache was dropped after the sleep, so this is a wake from disk, not a warm one.
      began = Date.now();
      const woken = await Promise.all([1, 2, 3].map((seat) => d.create({ seat, from: snaps[seat], fromDisk: config.a.disk, fromStore: stores[seat], fromImage: config.a.image })));
      const awakeSeconds = seconds(began);
      const first = await d.run(woken[0].id, "kubectl get nodes --no-headers");
      const answerSeconds = seconds(began);
      const firstReady = first.out.split("\n").filter((l) => /\sReady\s/.test(l)).length;
      const allReadySeconds = firstReady === 3 ? answerSeconds : answerSeconds + await until("three nodes Ready after waking", async () => (await readyNodes(d, woken[0].id)).length === 3, 300_000, 500);
      // Still a cluster a minute later: the nodes' heartbeats resumed and the Pods are the ones that slept.
      await pause(60_000);
      const later = await readyNodes(d, woken[0].id);
      const pods = await runningPods(d, woken[0].id, "web");
      const restarts = (await out(d, woken[0].id, "kubectl get pods -l app=web --no-headers | awk '{s+=$4} END{print s+0}'")).trim();
      result("reopen", { nodes: 3, sleepSeconds, machinesAwakeSeconds: awakeSeconds, eachWokeSeconds: woken.map((w) => d.machine(w.id).wokeSeconds), firstAnswerSeconds: answerSeconds, readyInFirstAnswer: firstReady, allReadySeconds, budgetSeconds: 1, withinBudget: allReadySeconds < 1, readyAMinuteLater: later, podsRunningAMinuteLater: pods.length, podRestarts: Number(restarts) });
    } finally { await d.stopAll(); d.sh(`rm -rf ${config.work}/reopen/store-1 ${config.work}/reopen/store-2 ${config.work}/reopen/store-3`); }
  },

  /** A guest reaches only the names on its machine's list: the engine's policy, tried from inside a machine. */
  async egress() {
    const d = driverFor("egress"); d.stage = "egress";
    try {
      const shut = await d.create({ seat: 1, ...from(config.a) });
      const open = await d.create({ seat: 2, allow: ["example.com"], ...from(config.a) });
      const get = (id, url) => out(d, id, `wget -q -T 8 -O - ${url} 2>&1 | head -c 200 | tr -d '\\n' | cut -c1-60; echo " exit=$?"`);
      const tried = {
        noListToAPublicName: await get(shut.id, "http://example.com/"),
        listedName: await get(open.id, "http://example.com/"),
        unlistedName: await get(open.id, "http://example.org/"),
        unlistedAddress: await get(open.id, "http://1.1.1.1/"),
        theHostsOwnNetwork: await get(open.id, "http://192.168.1.1/"),
        loopbackOfTheHost: await get(open.id, "http://10.0.2.2/"),
      };
      const code = Object.fromEntries(await Promise.all(Object.entries({ noListToAPublicName: [shut.id, "http://example.com/"], listedName: [open.id, "http://example.com/"], unlistedName: [open.id, "http://example.org/"], unlistedAddress: [open.id, "http://1.1.1.1/"], theHostsOwnNetwork: [open.id, "http://192.168.1.1/"] }).map(async ([k, [id, url]]) => [k, (await d.run(id, `wget -q -T 8 -O /dev/null ${url}`)).status])));
      assert.equal(code.listedName, 0, JSON.stringify(tried));
      for (const k of ["noListToAPublicName", "unlistedName", "unlistedAddress", "theHostsOwnNetwork"]) assert.notEqual(code[k], 0, `${k}: ${JSON.stringify(tried)}`);
      result("egress", { exitCodes: code, firstBytes: tried });
    } finally { await d.stopAll(); }
  },
};

let failed = 0;
for (const stage of stages) {
  if (!STAGES[stage]) { console.log(`no stage named ${stage}`); failed++; continue; }
  log(`== ${stage}`);
  try { await STAGES[stage](); log(`== ${stage}: passed`); }
  catch (error) { failed++; log(`== ${stage}: FAILED: ${error?.stack ?? error}`); result(stage, { failed: String(error?.message ?? error).slice(0, 600) }); }
}
process.exit(failed ? 1 : 0);
