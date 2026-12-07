// The fleet kernel's host (fleet.mjs): the labels it computes, held to a reference written again by hand here, and
// the pinned kernel's answers for real facts. The kernel is held to each word's rule table on every request by
// kernels.test.mjs; this file holds what is JavaScript and unproved.
import assert from "node:assert/strict";
import test from "node:test";
import { kernels } from "./helpers.mjs";
import { GO, addressClass, fleetKernel, imageReference, lineOf, outboundLabels, profileLabels, pullLabels, quotaLabels } from "../fleet.mjs";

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

test("a word that is not the fleet kernel's is refused, and every go answer is an outcome of its word", async () => {
  assert.throws(() => lineOf("egress", {}), (e) => e.code === "fleet.word");
  for (const [word, go] of Object.entries(GO)) {
    const spec = JSON.parse(await (await import("node:fs/promises")).readFile(new URL(`./specs/${word}.json`, import.meta.url), "utf8"));
    for (const answer of go) assert.ok(spec.outcomes.includes(answer), `${word} ${answer}`);
    assert.deepEqual(spec.fields.map((f) => f.name), (await import("../fleet.mjs")).FIELDS[word], word);
  }
});
