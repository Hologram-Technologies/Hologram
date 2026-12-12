// The fleet kernel's host (fleet.mjs): the labels it computes, held to a reference written again by hand here, and
// the pinned kernel's answers for real facts. The kernel is held to each word's rule table on every request by
// kernels.test.mjs; this file holds what is JavaScript and unproved.
import assert from "node:assert/strict";
import test from "node:test";
import { kernels } from "./helpers.mjs";
import { kappa } from "../hash.mjs";
import { ADMITS, CORES, ENGINE_HOLDS, containerAsk, containerCard, containerLabels, containerPod, engineHolds, GO, SEATS, SIZES, coresLabels, sizeFor, sizeLabels, addressClass, fleetKernel, imageReference, joinLabels, scaleLabels, lineOf, outboundLabels, profileLabels, pullLabels, quotaLabels, shareLabels, workloadLabels } from "../fleet.mjs";

const fleet = fleetKernel(kernels);
const D = `sha256:${"ab".repeat(32)}`;

test("an address is classed as the ranges are written, and anything unread is refused", () => {
  const want = {
    "8.8.8.8": "public", "1.1.1.1": "public", "100.63.255.255": "public", "100.128.0.0": "public", "172.15.0.1": "public", "172.32.0.1": "public", "169.253.0.1": "public", "192.167.1.1": "public",
    "10.0.2.2": "private", "10.255.255.255": "private", "172.16.0.1": "private", "172.31.255.255": "private", "192.168.1.1": "private", "100.64.0.1": "private", "100.127.255.255": "private",
    "127.0.0.1": "loopback", "127.255.255.255": "loopback", "169.254.169.254": "link", "169.254.0.1": "link",
    "0.0.0.0": "?", "224.0.0.1": "?", "255.255.255.255": "?", "256.1.1.1": "?", "1.2.3": "?", "01.2.3.4": "?", "1.2.3.4.5": "?", "": "?", "example.com": "?",
    "::1": "loopback", "0:0:0:0:0:0:0:1": "loopback", "fe80::1": "link", "febf::1": "link", "fec0::1": "public", "fc00::1": "private", "fdff::1": "private", "fe00::1": "public",
    "2606:4700:4700::1111": "public", "::ffff:10.0.0.1": "private", "::ffff:8.8.8.8": "public", "::ffff:127.0.0.1": "loopback", "::": "?", "ff02::1": "?", "1::2::3": "?", "12345::1": "?", "1:2:3:4:5:6:7:8:9": "?", "g::1": "?",
  };
  for (const [text, cls] of Object.entries(want)) assert.equal(addressClass(text), cls, text);
  for (const bad of [null, undefined, 7, {}, ["1.1.1.1"]]) assert.equal(addressClass(bad), "?");
});

test("an image reference is read as upstream writes it", () => {
  assert.deepEqual(imageReference("nginx"), { registry: "docker.io", repository: "library/nginx", tag: null, digest: null });
  assert.deepEqual(imageReference("nginx:1.27"), { registry: "docker.io", repository: "library/nginx", tag: "1.27", digest: null });
  assert.deepEqual(imageReference("rancher/mirrored-pause:3.6"), { registry: "docker.io", repository: "rancher/mirrored-pause", tag: "3.6", digest: null });
  assert.deepEqual(imageReference(`registry.k8s.io/pause@${D}`), { registry: "registry.k8s.io", repository: "pause", tag: null, digest: D });
  assert.deepEqual(imageReference(`ghcr.io/a/b/c:v1@${D}`), { registry: "ghcr.io", repository: "a/b/c", tag: "v1", digest: D });
  assert.deepEqual(imageReference("localhost:5000/x"), { registry: "localhost:5000", repository: "x", tag: null, digest: null });
  assert.deepEqual(imageReference("Quay.IO/a/b"), { registry: "quay.io", repository: "a/b", tag: null, digest: null });
  for (const bad of ["", " nginx", "nginx@sha256:abc", "nginx@md5:" + "a".repeat(32), "UPPER/case", "a//b", "nginx:", "nginx:-x", "a b", null, 3, "x".repeat(600)]) assert.equal(imageReference(bad), null, String(bad));
});

test("profile: the tab runs one processor, and each refusal names what did not fit", async () => {
  const device = { processors: 12, memoryMiB: 3584, diskMiB: 8192 };
  assert.equal(await fleet.demand("profile", profileLabels({ engine: "tab", processors: 1, memoryMiB: 2048, diskMiB: 1536 }, device)), "admit");
  assert.equal(await fleet.demand("profile", profileLabels({ engine: "native", processors: 4, memoryMiB: 2048, diskMiB: 1536 }, device)), "admit");
  assert.equal(await fleet.ask("profile", profileLabels({ engine: "tab", processors: 2, memoryMiB: 2048, diskMiB: 1536 }, device)), "processors");
  assert.equal(await fleet.ask("profile", profileLabels({ engine: "native", processors: 13, memoryMiB: 2048, diskMiB: 1536 }, device)), "processors");
  assert.equal(await fleet.ask("profile", profileLabels({ engine: "native", processors: 12, memoryMiB: 3585, diskMiB: 1536 }, device)), "memory");
  assert.equal(await fleet.ask("profile", profileLabels({ engine: "tab", processors: 1, memoryMiB: 3584, diskMiB: 8193 }, device)), "disk");
  await assert.rejects(fleet.demand("profile", profileLabels({ engine: "tab", processors: 2, memoryMiB: 1, diskMiB: 1 }, device)), (e) => e.code === "fleet.profile" && e.answer === "processors");
  for (const bad of [{ engine: "cloud", processors: 1, memoryMiB: 1, diskMiB: 1 }, { engine: "tab", processors: 0, memoryMiB: 1, diskMiB: 1 }, { engine: "tab", processors: 1.5, memoryMiB: 1, diskMiB: 1 }, { engine: "tab", processors: 1, memoryMiB: -1, diskMiB: 1 }, { engine: "tab", processors: 1, memoryMiB: 1 }, null]) {
    assert.equal(await fleet.ask("profile", profileLabels(bad, device)), "invalid", JSON.stringify(bad));
  }
  assert.equal(await fleet.ask("profile", profileLabels({ engine: "tab", processors: 1, memoryMiB: 1, diskMiB: 1 }, null)), "invalid");
});

test("outbound: a guest connects only to a listed name at a public address, on 443, over TCP", async () => {
  const listed = ["registry-1.docker.io", "registry.k8s.io"];
  const ok = { name: "registry.k8s.io", address: "34.96.108.209", port: 443, transport: "tcp" };
  assert.equal(await fleet.demand("outbound", outboundLabels(ok, listed)), "connect");
  assert.equal(await fleet.demand("outbound", outboundLabels({ ...ok, name: "Registry.K8s.io." }, new Set(listed))), "connect");
  assert.equal(await fleet.ask("outbound", outboundLabels({ ...ok, name: "evil.example" }, listed)), "name");
  assert.equal(await fleet.ask("outbound", outboundLabels({ ...ok, name: "k8s.io" }, listed)), "name");
  assert.equal(await fleet.ask("outbound", outboundLabels({ ...ok, name: "x.registry.k8s.io" }, listed)), "name");
  assert.equal(await fleet.ask("outbound", outboundLabels({ ...ok, address: "10.0.2.2" }, listed)), "address");
  assert.equal(await fleet.ask("outbound", outboundLabels({ ...ok, address: "127.0.0.1" }, listed)), "address");
  assert.equal(await fleet.ask("outbound", outboundLabels({ ...ok, address: "169.254.169.254" }, listed)), "address");
  assert.equal(await fleet.ask("outbound", outboundLabels({ ...ok, address: "::ffff:192.168.0.1" }, listed)), "address");
  assert.equal(await fleet.ask("outbound", outboundLabels({ ...ok, port: 80 }, listed)), "port");
  assert.equal(await fleet.ask("outbound", outboundLabels({ ...ok, transport: "udp" }, listed)), "transport");
  assert.equal(await fleet.ask("outbound", outboundLabels({ ...ok, name: "evil.example", address: "127.0.0.1", port: 22, transport: "udp" }, listed)), "name");
  for (const bad of [{ ...ok, address: "0.0.0.0" }, { ...ok, address: "nope" }, { ...ok, port: 0 }, { ...ok, port: 70000 }, { ...ok, transport: "sctp" }, { ...ok, name: "bad name" }, { ...ok, name: "" }, null]) {
    assert.equal(await fleet.ask("outbound", outboundLabels(bad, listed)), "invalid", JSON.stringify(bad));
  }
  assert.equal(await fleet.ask("outbound", outboundLabels(ok, null)), "name", "with no list, nothing is listed");
});

test("quota: one more machine only while each budget has room", async () => {
  const budget = { machines: 3, memoryMiB: 6144, storageMiB: 16384 };
  assert.equal(await fleet.demand("quota", quotaLabels({ machines: 3, memoryMiB: 6144, storageMiB: 16384 }, budget)), "admit");
  assert.equal(await fleet.ask("quota", quotaLabels({ machines: 4, memoryMiB: 1, storageMiB: 1 }, budget)), "machines");
  assert.equal(await fleet.ask("quota", quotaLabels({ machines: 1, memoryMiB: 6145, storageMiB: 1 }, budget)), "memory");
  assert.equal(await fleet.ask("quota", quotaLabels({ machines: 1, memoryMiB: 1, storageMiB: 16385 }, budget)), "storage");
  assert.equal(await fleet.ask("quota", quotaLabels({ machines: 1, memoryMiB: 1 }, budget)), "invalid");
  assert.equal(await fleet.ask("quota", quotaLabels({ machines: 1, memoryMiB: 1, storageMiB: 1 }, {})), "invalid");
});

test("pull: only a listed registry, only by digest, the mirror first", async () => {
  const registries = ["docker.io", "registry.k8s.io"];
  const has = (digest) => digest === D;
  const other = `sha256:${"cd".repeat(32)}`;
  const facts = (route) => ({ registries, mirrorHas: has, route: () => route });
  assert.equal(await fleet.demand("pull", pullLabels(`registry.k8s.io/pause@${D}`, facts("none"))), "mirror");
  assert.equal(await fleet.demand("pull", pullLabels(`registry.k8s.io/pause@${other}`, facts("direct"))), "registry");
  assert.equal(await fleet.demand("pull", pullLabels(`nginx@${other}`, facts("extension"))), "extension");
  assert.equal(await fleet.ask("pull", pullLabels(`registry.k8s.io/pause@${other}`, facts("none"))), "noroute");
  assert.equal(await fleet.ask("pull", pullLabels(`evil.example/pause@${D}`, facts("direct"))), "unlisted");
  assert.equal(await fleet.ask("pull", pullLabels("registry.k8s.io/pause:3.10", facts("direct"))), "floating");
  assert.equal(await fleet.ask("pull", pullLabels("nginx", facts("direct"))), "floating");
  assert.equal(await fleet.ask("pull", pullLabels("not a ref", facts("direct"))), "invalid");
  assert.equal(await fleet.ask("pull", pullLabels(`nginx@${other}`, { registries, mirrorHas: has, route: () => "carrier-pigeon" })), "invalid");
  await assert.rejects(fleet.demand("pull", pullLabels("nginx:latest", facts("direct"))), (e) => e.code === "fleet.pull" && e.answer === "floating" && e.line === "pull listed floating lacks direct");
});

test("workload: nothing of the node without a grant, and each refusal names what was asked", async () => {
  const plain = { name: "web", image: "nginx" };
  const pod = { containers: [plain] };
  assert.equal(await fleet.demand("workload", workloadLabels(pod, plain, "none")), "admit");
  assert.equal(await fleet.demand("workload", workloadLabels(pod, { ...plain, securityContext: { privileged: false, capabilities: { add: ["NET_BIND_SERVICE", "cap_chown"], drop: ["ALL"] } } }, "none")), "admit");
  assert.equal(await fleet.ask("workload", workloadLabels(pod, { ...plain, securityContext: { privileged: true } }, "none")), "privileged");
  assert.equal(await fleet.ask("workload", workloadLabels({ ...pod, hostNetwork: true }, plain, "none")), "host");
  assert.equal(await fleet.ask("workload", workloadLabels({ ...pod, hostPID: true }, plain, "none")), "host");
  assert.equal(await fleet.ask("workload", workloadLabels({ ...pod, hostIPC: true }, plain, "none")), "host");
  assert.equal(await fleet.ask("workload", workloadLabels(pod, { ...plain, ports: [{ containerPort: 80, hostPort: 80 }] }, "none")), "host");
  const disk = { ...pod, volumes: [{ name: "d", hostPath: { path: "/var/lib" } }, { name: "e", emptyDir: {} }] };
  assert.equal(await fleet.ask("workload", workloadLabels(disk, { ...plain, volumeMounts: [{ name: "d", mountPath: "/x" }] }, "none")), "host");
  assert.equal(await fleet.demand("workload", workloadLabels(disk, { ...plain, volumeMounts: [{ name: "e", mountPath: "/x" }] }, "none")), "admit", "a hostPath volume another container mounts is not this container's");
  assert.equal(await fleet.ask("workload", workloadLabels(pod, { ...plain, securityContext: { capabilities: { add: ["SYS_ADMIN"] } } }, "none")), "capabilities");
  assert.equal(await fleet.ask("workload", workloadLabels(pod, { ...plain, securityContext: { capabilities: { add: ["CAP_NET_ADMIN"] } } }, "none")), "capabilities");
  const all = { ...plain, securityContext: { privileged: true, capabilities: { add: ["SYS_ADMIN"] } }, volumeMounts: [{ name: "d", mountPath: "/x" }] };
  assert.equal(await fleet.ask("workload", workloadLabels(disk, all, "none")), "privileged");
  assert.equal(await fleet.demand("workload", workloadLabels(disk, all, "person")), "admit");
  assert.equal(await fleet.demand("workload", workloadLabels(disk, all, "system")), "admit");
  await assert.rejects(fleet.demand("workload", workloadLabels(disk, all, "none")), (e) => e.code === "fleet.workload" && e.answer === "privileged" && e.line === "workload yes path added none");
  for (const [p, c, g] of [[null, plain, "none"], [pod, null, "none"], [pod, plain, "admin"], [pod, plain, undefined], [pod, { ...plain, securityContext: { privileged: "true" } }, "none"], [{ ...pod, hostNetwork: "yes" }, plain, "none"], [pod, { ...plain, securityContext: { capabilities: { add: "SYS_ADMIN" } } }, "none"], [pod, { ...plain, securityContext: { capabilities: { add: [7] } } }, "none"], [{ ...pod, volumes: {} }, plain, "none"], [[], plain, "none"]]) {
    assert.equal(await fleet.ask("workload", workloadLabels(p, c, g)), "invalid", JSON.stringify([p, c, g]));
  }
});

test("share: a person's own devices always; another person only a recipe or a clean snapshot, approved", async () => {
  assert.equal(await fleet.demand("share", shareLabels({ to: "self", holds: "memory", origin: "used" })), "share");
  assert.equal(await fleet.demand("share", shareLabels({ to: "self", holds: "recipe" })), "share");
  assert.equal(await fleet.ask("share", shareLabels({ to: "other", holds: "memory", origin: "used", approved: true })), "private");
  assert.equal(await fleet.ask("share", shareLabels({ to: "other", holds: "memory", approved: true })), "private", "an origin nobody recorded is used");
  assert.equal(await fleet.ask("share", shareLabels({ to: "other", holds: "memory", origin: "spotless", approved: true })), "private");
  assert.equal(await fleet.ask("share", shareLabels({ to: "other", holds: "memory", origin: "clean" })), "grant");
  assert.equal(await fleet.ask("share", shareLabels({ to: "other", holds: "memory", origin: "clean", approved: "yes" })), "grant", "approval is true, nothing else");
  assert.equal(await fleet.demand("share", shareLabels({ to: "other", holds: "memory", origin: "clean", approved: true })), "share");
  assert.equal(await fleet.ask("share", shareLabels({ to: "other", holds: "recipe", origin: "used" })), "grant");
  assert.equal(await fleet.demand("share", shareLabels({ to: "other", holds: "recipe", origin: "used", approved: true })), "share");
  for (const bad of [{ to: "everyone", holds: "memory" }, { to: "other", holds: "disk" }, {}, null]) assert.equal(await fleet.ask("share", shareLabels(bad)), "invalid", JSON.stringify(bad));
  await assert.rejects(fleet.demand("share", shareLabels({ to: "other", holds: "memory", origin: "used", approved: true })), (e) => e.code === "fleet.share" && e.answer === "private");
});

test("join: a person's own machine from the node image, at a free seat, the server first", async () => {
  const image = "cd".repeat(32);
  const cluster = { owner: "ada", image, seats: [1, 2], server: true };
  const node = { owner: "ada", image, seat: 3, role: "agent" };
  assert.equal(await fleet.demand("join", joinLabels(node, cluster)), "join");
  assert.equal(await fleet.demand("join", joinLabels({ ...node, seat: 1, role: "server" }, { ...cluster, seats: [], server: false })), "join");
  assert.equal(await fleet.demand("join", joinLabels({ ...node, seat: SEATS }, cluster)), "join");
  assert.equal(await fleet.ask("join", joinLabels({ ...node, owner: "eve" }, cluster)), "owner");
  assert.equal(await fleet.ask("join", joinLabels({ ...node, image: "ef".repeat(32) }, cluster)), "image");
  assert.equal(await fleet.ask("join", joinLabels({ ...node, seat: 2 }, cluster)), "seat");
  assert.equal(await fleet.ask("join", joinLabels({ ...node, seat: 0 }, cluster)), "seat");
  assert.equal(await fleet.ask("join", joinLabels({ ...node, seat: SEATS + 1 }, cluster)), "seat");
  assert.equal(await fleet.ask("join", joinLabels({ ...node, role: "server" }, cluster)), "role");
  assert.equal(await fleet.ask("join", joinLabels(node, { ...cluster, seats: [], server: false })), "role");
  // Another person's machine is refused as such, whatever else is wrong.
  assert.equal(await fleet.ask("join", joinLabels({ owner: "eve", image: "x", seat: 2, role: "server" }, cluster)), "owner");
  await assert.rejects(fleet.demand("join", joinLabels({ ...node, seat: 2 }, cluster)), (e) => e.code === "fleet.join" && e.answer === "seat");
  // A fact that is missing or malformed is never a match.
  for (const [m, c] of [[{ ...node, owner: undefined }, cluster], [node, { ...cluster, owner: "" }], [{ ...node, image: null }, cluster], [node, { ...cluster, image: "short" }],
    [{ ...node, seat: 2.5 }, cluster], [{ ...node, seat: "3" }, cluster], [node, { ...cluster, seats: null }], [node, { ...cluster, seats: ["1"] }], [{ ...node, role: "master" }, cluster],
    [node, { ...cluster, server: "yes" }], [null, cluster], [node, null]]) {
    assert.equal(await fleet.ask("join", joinLabels(m, c)), "invalid", JSON.stringify([m, c]));
  }
});

test("scale: a pool stays in its bounds, grows only with room, and gives up only an idle node", async () => {
  const pool = { min: 1, max: 3, spot: false, size: 2 };
  const idle = { role: "agent", workloads: 0 };
  const busy = { role: "agent", workloads: 4 };
  assert.equal(await fleet.demand("scale", scaleLabels({ change: "grow", pool, quota: "admit", node: null })), "scale");
  assert.equal(await fleet.ask("scale", scaleLabels({ change: "grow", pool: { ...pool, size: 3 }, quota: "admit", node: null })), "bound");
  assert.equal(await fleet.ask("scale", scaleLabels({ change: "grow", pool, quota: "storage", node: null })), "quota");
  assert.equal(await fleet.ask("scale", scaleLabels({ change: "grow", pool, node: null })), "quota");
  assert.equal(await fleet.demand("scale", scaleLabels({ change: "shrink", pool, quota: "admit", node: idle })), "scale");
  assert.equal(await fleet.ask("scale", scaleLabels({ change: "shrink", pool: { ...pool, size: 1 }, quota: "admit", node: idle })), "bound");
  assert.equal(await fleet.ask("scale", scaleLabels({ change: "shrink", pool, node: null })), "node");
  assert.equal(await fleet.ask("scale", scaleLabels({ change: "shrink", pool, node: { role: "server", workloads: 0 } })), "server");
  assert.equal(await fleet.ask("scale", scaleLabels({ change: "shrink", pool, node: busy })), "busy");
  assert.equal(await fleet.ask("scale", scaleLabels({ change: "shrink", pool, node: busy, pressure: true })), "busy");
  assert.equal(await fleet.ask("scale", scaleLabels({ change: "shrink", pool: { ...pool, spot: true }, node: busy })), "busy");
  assert.equal(await fleet.demand("scale", scaleLabels({ change: "shrink", pool: { ...pool, spot: true }, node: busy, pressure: true })), "scale");
  // Workloads that were not read, or read as anything but a count of zero, are never idle.
  for (const workloads of [undefined, null, "0", -1, 0.5, NaN]) assert.equal(scaleLabels({ change: "shrink", pool, node: { role: "agent", workloads } }).node, "busy", String(workloads));
  assert.equal(scaleLabels({ change: "shrink", pool, node: idle, pressure: "yes" }).pressure, "none");
  for (const bad of [{ change: "double", pool, node: null }, { change: "grow", pool: { ...pool, min: 4 }, node: null }, { change: "grow", pool: { ...pool, size: -1 }, node: null }, { change: "grow", pool: { min: 1, max: 3, size: 2 }, node: null },
    { change: "shrink", pool, node: { role: "master", workloads: 0 } }, { change: "grow", pool: null, node: null }, null]) {
    assert.equal(await fleet.ask("scale", scaleLabels(bad)), "invalid", JSON.stringify(bad));
  }
});

test("size: a machine's size comes from the device, and what was not read is taken on the small side", async () => {
  // Defects: a large machine on a small or pressed device; an unknown device treated as a big one; a size with no numbers.
  const size = (memoryGiB, processors, use, pressure = false) => sizeFor(fleet, { memoryGiB, processors, pressure }, use).then((s) => s.name);
  assert.equal(await size(4, 2, "desktop"), "small");
  assert.equal(await size(8, 8, "desktop"), "small");
  assert.equal(await size(16, 8, "both"), "medium");
  assert.equal(await size(16, 2, "both"), "small", "few processors");
  assert.equal(await size(64, 16, "desktop"), "large");
  assert.equal(await size(64, 16, "desktop", true), "small", "short of memory now");
  assert.equal(await size(64, 16, "node"), "small");
  assert.equal(await size(4, 16, "node"), "tiny");
  assert.equal(await size(undefined, undefined, "desktop"), "small", "a device that tells nothing");
  assert.equal(await size(NaN, -1, "node"), "tiny");
  assert.deepEqual(sizeLabels({ memoryGiB: 8, processors: 4, use: "both" }), { memory: "mid", processors: "some", use: "both", pressure: "none" });
  assert.deepEqual(await sizeFor(fleet, { memoryGiB: 32, processors: 8 }, "desktop"), { name: "large", processors: 4, memoryMiB: 8192 });
  // A web view tells at most 8 (navigator.deviceMemory stops there): that device is given what it was given before the
  // larger sizes, so they reach a person only where the app reports the device's real memory.
  assert.deepEqual(await sizeFor(fleet, { memoryGiB: 8, processors: 8 }, "desktop"), { name: "small", processors: 2, memoryMiB: 2048 });
  assert.deepEqual(await sizeFor(fleet, { memoryGiB: 32, processors: 24, hypervisor: "whp" }, "desktop"), { name: "large", processors: 12, memoryMiB: 8192 }, "what Windows' hypervisor is measured to hold");
  assert.deepEqual(await sizeFor(fleet, { memoryGiB: 32, processors: 16, hypervisor: "WHP" }, "desktop"), { name: "large", processors: 8, memoryMiB: 8192 }, "the device keeps half");
  assert.deepEqual(await sizeFor(fleet, { memoryGiB: 27.6, processors: 24, hypervisor: "whp", pressure: true }, "desktop"), { name: "small", processors: 12, memoryMiB: 2048 }, "short of memory: less memory, the same processors");
  assert.deepEqual(await sizeFor(fleet, { memoryGiB: 27.6, processors: 24, hypervisor: "whp" }, "desktop"), { name: "medium", processors: 12, memoryMiB: 4096 }, "the owner's computer");
  assert.deepEqual(await sizeFor(fleet, { memoryGiB: 8, processors: 24, hypervisor: "whp", pressure: true }, "desktop"), { name: "small", processors: 2, memoryMiB: 2048 }, "a small device stays small");
  assert.deepEqual(await sizeFor(fleet, { memoryGiB: 32, processors: 24, hypervisor: "kvm" }, "desktop"), { name: "large", processors: 4, memoryMiB: 8192 }, "no more than the engine is measured to hold there");
  assert.deepEqual(await sizeFor(fleet, { memoryGiB: 32, processors: 24, hypervisor: "hvf" }, "desktop"), { name: "large", processors: 4, memoryMiB: 8192 });
  assert.deepEqual(await sizeFor(fleet, { memoryGiB: 16, processors: 4 }, "both"), { name: "medium", processors: 2, memoryMiB: 4096 }, "a device with four keeps two");
  await assert.rejects(() => sizeFor(fleet, { memoryGiB: 32, processors: 8 }, "server"), (e) => e.code === "fleet.size");
  assert.deepEqual(Object.keys(SIZES), GO.size, "every size the word can answer has its numbers");
  for (const s of Object.values(SIZES)) assert.ok(s.processors >= 1 && s.memoryMiB >= 1024);
});

test("cores: a machine's processors come from its size, the device and what the engine holds", async () => {
  // Defects: a strong device given the same four as a weak one; a device left with under half its processors; more
  // than the engine was measured to hold; a count that was not read treated as a large one.
  // The reference, written again by hand and sharing nothing with the kernel: the first line that fits answers.
  const reference = ({ size, processors, engine }) => {
    if (size === "tiny") return "one";
    if (size === "small") return "two";
    if (processors === "few" || processors === "some") return "two";
    if (engine === "four" || processors === "many") return "four";
    if (processors === "more" || engine === "eight") return "eight";
    return "twelve";
  };
  const least = { few: 0, some: 4, many: 8, more: 16, most: 24 }, holds = { four: 4, eight: 8, twelve: 12 };
  let asked = 0;
  for (const size of GO.size) for (const processors of ["few", "some", "many", "more", "most"]) for (const engine of ["four", "eight", "twelve"]) {
    const labels = { size, processors, engine };
    const answer = await fleet.ask("cores", labels);
    assert.equal(answer, reference(labels), JSON.stringify(labels));
    const n = CORES[answer];
    assert.ok(Number.isSafeInteger(n), answer);
    if (n >= 4) assert.ok(2 * n <= least[processors], `${JSON.stringify(labels)}: the device keeps at least half`);
    if (n > 4) assert.ok(n <= holds[engine], `${JSON.stringify(labels)}: no more than the engine holds`);
    assert.ok(n <= SIZES[size].processors || size === "medium" || size === "large", JSON.stringify(labels));
    asked += 1;
  }
  assert.equal(asked, 60);
  assert.equal(await fleet.ask("cores", { size: "huge", processors: "most", engine: "twelve" }), "invalid");
  const label = (processors, engine = "twelve") => coresLabels({ size: "large", processors, engine });
  assert.deepEqual(label(24), { size: "large", processors: "most", engine: "twelve" });
  assert.equal(label(23).processors, "more");
  assert.equal(label(16).processors, "more");
  assert.equal(label(15).processors, "many");
  assert.equal(label(8).processors, "many");
  assert.equal(label(7).processors, "some");
  assert.equal(label(4).processors, "some");
  assert.equal(label(3).processors, "few");
  for (const unread of [undefined, null, NaN, -1, 0, 12.5, "24", Infinity]) assert.equal(label(unread).processors, "few", String(unread));
  for (const unread of [undefined, "sixteen", 12, "FOUR"]) assert.equal(coresLabels({ size: "large", processors: 24, engine: unread }).engine, "four", String(unread));
  assert.equal(coresLabels({ size: "server", processors: 24, engine: "twelve" }).size, "?");
  assert.deepEqual(Object.keys(CORES), GO.cores, "every answer the word can give has its number");
  for (const held of Object.values(ENGINE_HOLDS)) assert.ok(["four", "eight", "twelve"].includes(held), held);
  assert.equal(engineHolds({ hypervisor: "whp" }, {}), "twelve");
  assert.equal(engineHolds({ hypervisor: "kvm" }, { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" }), "four", "the app's word comes before the browser's");
  assert.equal(engineHolds({}, { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" }), "twelve", "the app on Windows runs on WHP alone");
  assert.equal(engineHolds({}, { userAgentData: { platform: "Windows" } }), "twelve");
  assert.equal(engineHolds({}, { userAgent: "Mozilla/5.0 (X11; Linux x86_64)" }), "four");
  assert.equal(engineHolds({}, { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)" }), "four");
  for (const unread of [undefined, null, {}, { hypervisor: 12 }, { hypervisor: "" }, { hypervisor: "constructor" }]) assert.equal(engineHolds(unread, {}), "four", JSON.stringify(unread));
});

test("a word that is not the fleet kernel's is refused, and every go answer is an outcome of its word", async () => {
  assert.throws(() => lineOf("egress", {}), (e) => e.code === "fleet.word");
  for (const [word, go] of Object.entries(GO)) {
    const spec = JSON.parse(await (await import("node:fs/promises")).readFile(new URL(`./specs/${word}.json`, import.meta.url), "utf8"));
    for (const answer of go) assert.ok(spec.outcomes.includes(answer), `${word} ${answer}`);
    assert.deepEqual(spec.fields.map((f) => f.name), (await import("../fleet.mjs")).FIELDS[word], word);
  }
});

test("container: an app's container starts only on a computer, admitted, verified, checked, not root, within reach and room", async () => {
  // Defects: a container started in a tab or on a phone; from bytes that do not match the address in the app's
  // record; one no person admitted; one workload or pull refused or was never asked about; root inside being the
  // machine's root; a name the person's list does not hold.
  // The reference, written again by hand and sharing nothing with the kernel: the first line that fits answers.
  const reference = ({ device, specification, admission, checks, user, reach, room }) => {
    if (device !== "computer") return "device";
    if (specification === "absent") return "absent";
    if (specification === "unverified") return "unverified";
    if (admission === "none") return "admission";
    if (checks === "refused") return "refused";
    if (checks === "unasked") return "unasked";
    if (user === "root") return "root";
    if (reach === "unlisted") return "reach";
    if (room === "full") return "full";
    return "start";
  };
  let asked = 0, started = 0;
  for (const device of ["computer", "tab", "phone"]) for (const specification of ["held", "absent", "unverified"]) for (const admission of ["admitted", "none"])
    for (const checks of ["went", "refused", "unasked"]) for (const user of ["mapped", "root"]) for (const reach of ["none", "listed", "unlisted"]) for (const room of ["fits", "full"]) {
      const labels = { device, specification, admission, checks, user, reach, room };
      const answer = await fleet.ask("container", labels);
      assert.equal(answer, reference(labels), JSON.stringify(labels));
      if (answer === "start") started += 1;
      asked += 1;
    }
  assert.equal(asked, 648);
  assert.equal(started, 2, "only the two admitted, verified, checked, mapped requests with room on a computer start");
  assert.equal(await fleet.ask("container", { device: "server", specification: "held", admission: "admitted", checks: "went", user: "mapped", reach: "none", room: "fits" }), "invalid");
  const good = { device: "computer", held: true, verified: true, admission: { word: "none", answer: "go" }, workload: "admit", pull: "mirror", rootMapped: true, reach: [], room: true };
  await assert.rejects(fleet.demand("container", containerLabels(good)), { code: "fleet.container", answer: "admission" });
  await assert.rejects(fleet.demand("container", containerLabels({ ...good, device: "tab" })), { code: "fleet.container", answer: "device" });
});

test("container: what was not read is taken on the safe side", () => {
  const good = { device: "computer", held: true, verified: true, admission: { word: "none", answer: "go" }, workload: "admit", pull: "registry", rootMapped: true, reach: [true, true], room: true };
  assert.deepEqual(containerLabels(good), { device: "computer", specification: "held", admission: "none", checks: "went", user: "mapped", reach: "listed", room: "fits" });
  assert.equal(containerLabels({ ...good, reach: [] }).reach, "none");
  assert.equal(containerLabels({ ...good, reach: [true, false] }).reach, "unlisted");
  for (const unread of [undefined, null, "all", [1], ["yes"]]) assert.equal(containerLabels({ ...good, reach: unread }).reach, "?", String(unread));
  for (const unread of [undefined, null, "yes", 1]) {
    assert.equal(containerLabels({ ...good, held: unread }).specification, "absent", String(unread));
    assert.equal(containerLabels({ ...good, verified: unread }).specification, "unverified", String(unread));
    assert.equal(containerLabels({ ...good, rootMapped: unread }).user, "root", String(unread));
    assert.equal(containerLabels({ ...good, room: unread }).room, "full", String(unread));
  }
  // Admission is the answer of a word in this module's own table and nothing else: the caller cannot say what counts
  // as go. The table is empty until the admitting word is registered, so today nothing at all is admitted.
  assert.deepEqual(ADMITS, {});
  assert.ok(Object.isFrozen(ADMITS));
  for (const unread of [undefined, null, true, "go", { answer: "go" }, { answer: "refuse", go: ["refuse"] }, { answer: "go", go: ["go"] }, { word: "container", answer: "start" }, { word: "workload", answer: "admit" },
    { word: "toString", answer: "go" }, { word: "__proto__", answer: "go" }, { word: 1, answer: 1 }]) assert.equal(containerLabels({ ...good, admission: unread }).admission, "none", JSON.stringify(unread));
  // Both words asked, and both went: anything missing is unasked, anything else refused.
  for (const pull of GO.pull) assert.equal(containerLabels({ ...good, pull }).checks, "went", pull);
  for (const unread of [undefined, null, true, 1, "", "?", "Admit"]) {
    assert.equal(containerLabels({ ...good, workload: unread }).checks, "unasked", String(unread));
    assert.equal(containerLabels({ ...good, pull: unread }).checks, "unasked", String(unread));
  }
  for (const refusal of ["privileged", "host", "capabilities", "invalid"]) assert.equal(containerLabels({ ...good, workload: refusal }).checks, "refused", refusal);
  for (const refusal of ["unlisted", "floating", "noroute", "invalid"]) assert.equal(containerLabels({ ...good, pull: refusal }).checks, "refused", refusal);
  for (const unread of [undefined, "desktop", "Computer", 3]) assert.equal(containerLabels({ ...good, device: unread }).device, "?", String(unread));
  assert.deepEqual(containerLabels(undefined), { device: "?", specification: "absent", admission: "none", checks: "unasked", user: "root", reach: "?", room: "full" });
});

test("container: the Pod description is a function of the specification, and asks nothing the workload word refuses", async () => {
  const spec = { schema: "hologram/container/1", name: "notes-api", image: `ghcr.io/example/notes@${D}`, command: ["/bin/server"], args: ["--port", "8080"], env: { ZED: "1", ALPHA: "2" }, ports: [9090, 8080], memoryMiB: 128, outbound: ["api.example.com"] };
  const pod = containerPod(spec);
  assert.deepEqual(pod, {
    apiVersion: "v1", kind: "Pod", metadata: { name: "notes-api" },
    spec: { hostUsers: false, automountServiceAccountToken: false, enableServiceLinks: false, restartPolicy: "Never", containers: [{
      name: "notes-api", image: `ghcr.io/example/notes@${D}`, command: ["/bin/server"], args: ["--port", "8080"],
      env: [{ name: "ALPHA", value: "2" }, { name: "ZED", value: "1" }], ports: [{ containerPort: 8080 }, { containerPort: 9090 }],
      resources: { limits: { memory: "128Mi" } },
      securityContext: { privileged: false, allowPrivilegeEscalation: false, readOnlyRootFilesystem: true, capabilities: { drop: ["ALL"] } },
    }] },
  });
  // The same specification with its keys in another order gives the same bytes.
  const shuffled = { outbound: spec.outbound, memoryMiB: 128, ports: [8080, 9090], env: { ALPHA: "2", ZED: "1" }, args: spec.args, command: spec.command, image: spec.image, name: spec.name, schema: spec.schema };
  assert.equal(JSON.stringify(containerPod(shuffled)), JSON.stringify(pod));
  // Whatever it writes, the workload word admits with no grant: the description never asks for more than the default.
  for (const s of [spec, { schema: spec.schema, name: "a", image: spec.image, memoryMiB: 1 }]) {
    const p = containerPod(s);
    const labels = workloadLabels(p.spec, p.spec.containers[0], "none");
    assert.deepEqual(labels, { privileged: "no", host: "none", capabilities: "default", grant: "none" });
    assert.equal(await fleet.demand("workload", labels), "admit");
  }
  // A specification that says more than the schema knows, or says it wrongly, is not started.
  const bad = [null, [], "x", {}, { ...spec, schema: "hologram/container/2" }, { ...spec, privileged: true }, { ...spec, hostNetwork: true }, { ...spec, volumes: [] },
    { ...spec, name: "Notes" }, { ...spec, name: "-a" }, { ...spec, name: "a".repeat(64) }, { ...spec, image: "ghcr.io/example/notes:latest" }, { ...spec, image: "nginx" }, { ...spec, image: 7 },
    { ...spec, command: "/bin/sh" }, { ...spec, args: [1] }, { ...spec, env: [] }, { ...spec, env: { "A B": "1" } }, { ...spec, env: { A: 1 } },
    { ...spec, ports: [0] }, { ...spec, ports: [70000] }, { ...spec, ports: [80, 80] }, { ...spec, ports: "80" }, { ...spec, memoryMiB: 0 }, { ...spec, memoryMiB: 1.5 }, { ...spec, memoryMiB: undefined }, { ...spec, outbound: "api" },
    { ...spec, outbound: ["API.example.com"] }, { ...spec, outbound: ["api.example.com "] }, { ...spec, outbound: ["a pi"] }, { ...spec, outbound: ["аpi.example.com"] }, { ...spec, outbound: ["api.example.com/x"] }, { ...spec, outbound: ["https://api.example.com"] },
    { ...spec, outbound: ["a\nb"] }, { ...spec, outbound: ["a.example.com", "a.example.com"] }, { ...spec, outbound: ["a." + "b".repeat(252)] }, { ...spec, outbound: [""] }, { ...spec, outbound: [".a"] },
    { ...spec, outbound: Array.from({ length: 65 }, (_, i) => `h${i}.example.com`) }, { ...spec, args: Array(65).fill("x") }, { ...spec, command: Array(65).fill("x") }, { ...spec, ports: Array.from({ length: 65 }, (_, i) => i + 1) },
    { ...spec, env: Object.fromEntries(Array.from({ length: 65 }, (_, i) => [`V${i}`, ""])) }];
  assert.ok(containerPod({ ...spec, outbound: Array.from({ length: 64 }, (_, i) => `h${i}.example.com`) }));
  for (const b of bad) assert.equal(containerPod(b), null, JSON.stringify(b));
  // The card a person is shown: every environment name, never a value.
  assert.deepEqual(containerCard(spec), { name: "notes-api", image: spec.image, command: ["/bin/server"], args: ["--port", "8080"], env: ["ALPHA", "ZED"], envSecret: false, ports: [8080, 9090], memoryMiB: 128, outbound: ["api.example.com"] });
  assert.equal(containerCard({ ...spec, privileged: true }), null);
});

test("container: the one way to the word computes its own facts, so none can be supplied", async () => {
  // Defects: an answer obtained for another description passed in; a reach narrower than the specification's; a
  // caller saying what counts as admitted; a specification read before its bytes verify.
  const enc = (o) => new TextEncoder().encode(typeof o === "string" ? o : JSON.stringify(o));
  const spec = { schema: "hologram/container/1", name: "notes-api", image: `ghcr.io/example/notes@${D}`, memoryMiB: 128, outbound: ["api.example.com"] };
  const base = (o, more = {}) => ({ device: "computer", bytes: enc(o), address: kappa(enc(o)), admission: { word: "none", answer: "go" }, registries: ["ghcr.io"], mirrorHas: () => true, route: () => "direct", listed: ["api.example.com"], rootMapped: true, room: true, ...more });
  const line = async (what) => { try { return (await containerAsk(fleet, what)).line; } catch (e) { assert.equal(e.code, "fleet.container"); return e.line; } };
  // Every fact good but admission, which nothing can give today: the line shows what the function computed.
  assert.equal(await line(base(spec)), "container computer held none went mapped listed fits");
  await assert.rejects(containerAsk(fleet, base(spec)), { code: "fleet.container", answer: "admission" });
  // There is no argument for the two words' answers, the reach or what counts as go: supplying them changes nothing.
  assert.equal(await line(base(spec, { workload: "admit", pull: "mirror", reach: [], checks: "went", admission: { answer: "go", go: ["go"] }, registries: [] })), "container computer held none refused mapped listed fits");
  // An outbound name with nothing on the person's list is unlisted, whatever is passed as reach.
  assert.equal(await line(base(spec, { listed: [], reach: [] })), "container computer held none went mapped unlisted fits");
  assert.equal(await line(base(spec, { listed: undefined })), "container computer held none went mapped unlisted fits");
  assert.equal(await line(base({ ...spec, outbound: [] })), "container computer held none went mapped none fits");
  assert.equal(await line(base({ ...spec, outbound: ["api.example.com", "b.example.com"] })), "container computer held none went mapped unlisted fits");
  // The pull word is asked on this specification's image: an unlisted registry, or no route, refuses.
  assert.equal(await line(base(spec, { registries: ["docker.io"] })), "container computer held none refused mapped listed fits");
  assert.equal(await line(base(spec, { route: () => "none", mirrorHas: () => false })), "container computer held none refused mapped listed fits");
  // Bytes: none held; held but not the address's; the address's but not a specification this reads.
  assert.equal(await line(base(spec, { bytes: undefined })), "container computer absent none unasked mapped none fits");
  assert.equal(await line(base(spec, { bytes: JSON.stringify(spec) })), "container computer absent none unasked mapped none fits");
  assert.equal(await line(base(spec, { address: kappa(enc("x")) })), "container computer unverified none unasked mapped none fits");
  assert.equal(await line(base(spec, { address: undefined })), "container computer unverified none unasked mapped none fits");
  for (const bad of ["not json", { ...spec, privileged: true }, { ...spec, image: "ghcr.io/example/notes:latest" }, new Uint8Array([0xff, 0xfe])]) {
    const bytes = bad instanceof Uint8Array ? bad : enc(bad);
    assert.equal(await line(base(spec, { bytes, address: kappa(bytes) })), "container computer unverified none unasked mapped none fits", String(bad));
  }
  // The device and the machine's facts, on the safe side.
  assert.equal(await line(base(spec, { device: "phone" })), "container phone held none went mapped listed fits");
  assert.equal(await line(base(spec, { rootMapped: undefined, room: undefined })), "container computer held none went root listed full");
  await assert.rejects(containerAsk(fleet, undefined), { code: "fleet.container", answer: "invalid" });
  // A kernel that cannot be asked is a refusal.
  await assert.rejects(containerAsk(fleetKernel({}), base(spec)), { code: "fleet.container", answer: "invalid" });
});
