// The names kernel and the binding (names-kernel.mjs, names.mjs; docs/prompts/INTERNET-OS-PROMPT.md, section 9).
//
//   - `bind` and `kind`, as the pinned holo answers them, held to their rule tables on every request, and a planted
//     defect in one rule shown to be caught by that comparison;
//   - `name`, the parser written as a LexLean model, held to a reference parser written again by hand here, on its
//     own examples and on a few hundred texts made from them;
//   - the binding: the eight steps a person tries at names.html, against a registry and hosts made here;
//   - the canonical JSON writer against RFC 8785's own examples, and where it parts from that standard;
//   - the page's policy, held to the hosts names.mjs admits.
import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { canonical } from "../agent-context.mjs";
import { install as installer } from "../install.mjs";
import { home } from "../home.mjs";
import { FIELDS, GO, NAME_MAXIMUM, lineOf, namesKernel, partsOf } from "../names-kernel.mjs";
import { BINDING_SCHEMA, HOSTS, PAYLOAD_TYPE, PREDICATE_TYPE, STATEMENT_TYPE, bindingBytes, envelopeOf, openNames, packageName, sound, statementOf } from "../names.mjs";
import { semverResolver } from "../semver.mjs";
import { pae } from "../signatures.mjs";
import { labelOf, memoryBacking, openStore } from "../store.mjs";
import { createVfs } from "../vfs.mjs";
import { at, everyRequest, json, kernels, line, reference } from "./helpers.mjs";

const enc = new TextEncoder();
const dec = new TextDecoder();
const sha = (algorithm, bytes) => createHash(algorithm).update(bytes).digest("hex");
const sri = (bytes) => `sha512-${createHash("sha512").update(bytes).digest("base64")}`;
const kernel = namesKernel(kernels);

// ---- The words, held to their tables ----

for (const word of ["bind", "kind"]) {
  const spec = await json(`./specs/${word}.json`);
  const requests = everyRequest(spec);

  test(`${word}: the pinned holo answers as its rule table does on all ${requests.length} requests, through the shell's asker`, async () => {
    assert.deepEqual(FIELDS[word], spec.fields.map((f) => f.name));
    assert.ok(spec.rules.length <= 12, "a judge proved with linear_arithmetic stays at 12 rules or fewer on LexLean 0.4.3");
    const expect = reference(spec);
    for (const request of requests) {
      assert.equal(lineOf(word, request), line(spec, request));
      assert.equal(await kernel.ask(word, request), expect(request), line(spec, request));
    }
    for (const go of GO[word]) assert.ok(spec.outcomes.includes(go));
  });

  test(`${word}: every guarantee holds on the holo's answers`, async () => {
    for (const property of spec.properties) {
      for (const request of requests.filter((r) => property.when.every((c) => r[c.field] === c.value))) {
        const answer = await kernel.ask(word, request);
        if (property.kind === "never") assert.notEqual(answer, property.then, `${property.id}: ${line(spec, request)}`);
        else assert.equal(answer, property.then, `${property.id}: ${line(spec, request)}`);
      }
    }
  });

  // A gate is evidence only once it is seen to fail: each rule in turn is given another answer, and the comparison
  // above must then find a request where the holo and the altered table part.
  test(`${word}: a defect planted in any one rule of the table is caught by that comparison`, async () => {
    for (const [index, rule] of spec.rules.entries()) {
      const wrong = spec.outcomes.find((o) => o !== rule.then);
      const planted = { ...spec, rules: spec.rules.map((r, i) => (i === index ? { ...r, then: wrong } : r)) };
      const expect = reference(planted);
      let caught = 0;
      for (const request of requests) if ((await kernel.ask(word, request)) !== expect(request)) caught += 1;
      assert.ok(caught > 0, `${rule.id} answering ${wrong} was not noticed`);
    }
  });
}

test("a fact that is missing or malformed is never guessed: the kernel answers invalid, and demand refuses by the answer's name", async () => {
  assert.equal(lineOf("bind", { kind: "package" }), "package ? ? ? ?");
  assert.equal(await kernel.ask("bind", { kind: "package", host: "admitted", digest: "MATCHED", kappa: "computed", grant: "granted" }), "invalid");
  assert.throws(() => lineOf("locate", {}), { code: "name.word" });
  await assert.rejects(kernel.demand("bind", { kind: "package", host: "admitted", digest: "differs", kappa: "computed", grant: "granted" }), (e) => e.code === "name.mismatch" && e.answer === "mismatch" && e.line === "bind package admitted differs computed granted");
  await assert.rejects(kernel.demand("bind", { kind: "url", host: "other", digest: "none", kappa: "none", grant: "granted" }), { code: "name.host" });
  await assert.rejects(kernel.demand("bind", { kind: "package", host: "admitted", digest: "matched", kappa: "computed", grant: "ungranted" }), { code: "name.ask" });
  await assert.rejects(kernel.demand("bind", {}), { code: "name.invalid" });
  // A kernel that cannot be asked is a refusal too.
  await assert.rejects(namesKernel({ bind: { decide: async () => { throw new Error("no kernel"); } } }).demand("bind", { kind: "package", host: "admitted", digest: "matched", kappa: "computed", grant: "granted" }), { code: "name.invalid" });
});

// ---- The parser, a LexLean model, held to a reference written again by hand ----

/** What a pasted text is, written here from the brief's four kinds and sharing no code with the model. */
function referenceRead(text) {
  if (enc.encode(text).length > NAME_MAXIMUM) return "form";
  if (/^blake3:[0-9a-f]{64}$/.test(text)) return `label ${text}`;
  const pkg = /^pkg:npm\/(?:%40([a-z0-9._-]+)\/)?([a-z0-9._-]+)@([0-9A-Za-z.+-]+)(?:#(sha256-[0-9a-f]{64}|sha512-[0-9a-f]{128}))?$/.exec(text);
  if (pkg) return `package ${pkg[1] ? `@${pkg[1]}/` : ""}${pkg[2]} ${pkg[3]} ${pkg[4] ?? "none"}`;
  const url = /^(https:\/\/([a-z0-9.-]+)\/[\x21\x22\x24-\x7e]*)(?:#sha256-([0-9a-f]{64}))?$/.exec(text);
  if (url) return url[3] ? `pinned ${url[2]} ${url[1]} ${url[3]}` : `url ${url[2]} ${url[1]}`;
  return "form";
}

test("name: the model reads each of its own examples as stated, and as the reference does", async () => {
  const spec = await json("./specs/name.json");
  assert.ok(spec.vectors.length >= 30);
  for (const { request, response } of spec.vectors) {
    assert.equal(await kernels.name.decide(request), response, request);
    assert.equal(referenceRead(request), response, request);
  }
});

test("name: on texts made from the examples (a byte dropped, doubled, replaced, a part moved), the model and the reference agree", async () => {
  const spec = await json("./specs/name.json");
  const seeds = spec.vectors.map((v) => v.request).filter((text) => text.length < 200);
  const made = new Set();
  const swaps = ["#", "@", "/", ":", " ", "%", "A", "g", "0", "-", "é", "\t"];
  for (const seed of seeds) {
    for (const cut of [0, 1, 4, 6, 7, 8, 9, 11, 12, seed.length >> 1, seed.length - 2, seed.length - 1]) {
      if (cut < 0 || cut >= seed.length) continue;
      made.add(seed.slice(0, cut) + seed.slice(cut + 1));
      made.add(seed.slice(0, cut) + seed[cut] + seed.slice(cut));
      for (const swap of swaps) made.add(seed.slice(0, cut) + swap + seed.slice(cut + 1));
    }
    made.add(seed + seed);
    made.add(seed.toUpperCase());
  }
  made.delete("");
  let read = 0;
  for (const text of made) {
    const answer = await kernels.name.decide(text);
    // A request line is bytes: one the kernel was not given whole (a tab, a character outside ASCII) is still refused.
    assert.equal(answer, referenceRead(text), JSON.stringify(text));
    if (answer !== "form") read += 1;
  }
  assert.ok(made.size > 2000 && read > 100, `${made.size} texts, ${read} read as names`);
});

test("name: the longest name is read and one byte more is refused; the asker refuses what the kernel would, unasked", async () => {
  const longest = `https://example.com/${"a".repeat(NAME_MAXIMUM - 20)}`;
  assert.equal(await kernels.name.decide(longest), `url example.com ${longest}`);
  assert.equal(await kernels.name.decide(`${longest}a`), "form");
  const asker = namesKernel(kernels);
  await assert.rejects(asker.read(`${longest}a`), { code: "name.form" });
  await assert.rejects(asker.read(""), { code: "name.form" });
  assert.equal(asker.asked, 0);
  await assert.rejects(asker.read("ftp://example.com/x"), { code: "name.form" });
  assert.deepEqual(await asker.read("pkg:npm/%40types/node@22.0.0"), { kind: "package", package: "@types/node", version: "22.0.0", digest: null });
  assert.deepEqual(partsOf("pinned h https://h/x abc"), { kind: "pinned", host: "h", url: "https://h/x", digest: { algorithm: "sha256", hex: "abc" } });
  for (const bad of ["form", "invalid", "label", "url a", "package a b", "nonsense a b c"]) assert.equal(partsOf(bad), null, bad);
});

// ---- The binding: what a person tries at names.html, against hosts made here ----

const gzip = async (bytes) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
function tar(entries) {
  const blocks = [];
  for (const [name, body] of entries) {
    const header = new Uint8Array(512);
    const put = (text, where, length) => header.set(enc.encode(text).subarray(0, length), where);
    put(name, 0, 100); put("0000644\0", 100, 8); put(`${body.length.toString(8).padStart(11, "0")}\0`, 124, 12); put("00000000000\0", 136, 12); put("        ", 148, 8); put("0", 156, 1); put("ustar\0", 257, 6); put("00", 263, 2);
    let sum = 0; for (const b of header) sum += b;
    put(`${sum.toString(8).padStart(6, "0")}\0 `, 148, 8);
    blocks.push(header, body, new Uint8Array((512 - (body.length % 512)) % 512));
  }
  blocks.push(new Uint8Array(1024));
  const out = new Uint8Array(blocks.reduce((n, b) => n + b.length, 0));
  let where = 0; for (const b of blocks) { out.set(b, where); where += b.length; }
  return out;
}

/** A registry and two hosts, answered from memory; `web.down = true` is the network turned off. */
async function world() {
  const tarball = await gzip(tar([["package/package.json", enc.encode(JSON.stringify({ name: "left-pad", version: "1.3.0", main: "index.js" }))], ["package/index.js", enc.encode("module.exports = (s, n) => String(s).padStart(n);\n")]]));
  const tarballUrl = "https://registry.npmjs.org/left-pad/-/left-pad-1.3.0.tgz";
  const version = { name: "left-pad", version: "1.3.0", dist: { tarball: tarballUrl, integrity: sri(tarball) } };
  const file = enc.encode("export default 42;\n");
  const pages = new Map([
    ["https://registry.npmjs.org/left-pad", () => Response.json({ name: "left-pad", "dist-tags": { latest: "1.3.0" }, versions: { "1.3.0": version } })],
    ["https://registry.npmjs.org/left-pad/1.3.0", () => Response.json(version)],
    [tarballUrl, () => new Response(tarball)],
    ["https://cdn.jsdelivr.net/npm/left-pad@1.3.0/index.js", () => new Response(file)],
    ["https://huggingface.co/acme/model/resolve/main/config.json", () => new Response(file)],
  ]);
  const web = { asked: [], down: false, tarball, file, pages };
  web.fetch = async (url) => {
    web.asked.push(String(url));
    if (web.down) throw new TypeError("fetch failed");
    const page = pages.get(String(url));
    const response = page ? page() : new Response("not found", { status: 404 });
    Object.defineProperty(response, "url", { value: String(url) });
    return response;
  };
  const backing = memoryBacking();
  const store = openStore(backing, kernels);
  const names = openNames({ store, kernels, fetch: web.fetch, now: () => "2026-12-07T12:00:00.000Z" });
  return { web, store, backing, names };
}

test("step 1: a package and version is bound as fixed: its κ, the registry's integrity, recomputed here, and a binding with a κ of its own", async () => {
  const { web, store, names } = await world();
  const result = await names.bind("pkg:npm/left-pad@1.3.0");
  assert.equal(result.kappa, labelOf(web.tarball));
  assert.deepEqual([result.answer, result.from, result.requests], ["fixed", "network", 2]);
  assert.deepEqual(result.binding, {
    schema: BINDING_SCHEMA,
    subject: { kappa: labelOf(web.tarball), kind: "blob", size: web.tarball.length, sha256: sha("sha256", web.tarball) },
    relation: "named",
    object: { name: "pkg:npm/left-pad@1.3.0", kind: "package", package: "left-pad", version: "1.3.0" },
    evidence: { grade: "recomputed", word: "bind", answer: "fixed", checks: [{ algorithm: "sha512", digest: sha("sha512", web.tarball), from: "registry.npmjs.org" }], source: "https://registry.npmjs.org/left-pad/-/left-pad-1.3.0.tgz" },
  });
  // The binding's own κ is the BLAKE3 of its canonical bytes, and both the bytes and the record are in the store.
  assert.equal(result.bindingKappa, labelOf(enc.encode(canonical(result.binding))));
  assert.deepEqual(await store.getBlob(result.kappa), web.tarball);
  assert.deepEqual(JSON.parse(dec.decode(await store.getBlob(result.bindingKappa))), result.binding);
  assert.deepEqual(await names.lookUp("pkg:npm/left-pad@1.3.0"), { binding: result.binding, bindingKappa: result.bindingKappa });
  // A SHA-256 is a checked field beside κ, never κ.
  assert.notEqual(result.kappa.slice(7), result.binding.subject.sha256);
});

test("steps 2 and 3: bound again it is answered from the store with no request, and with the network off it still opens", async () => {
  const { web, backing, names } = await world();
  const first = await names.bind("pkg:npm/left-pad@1.3.0");
  const asked = web.asked.length;
  // A reload: a new store and new names over the same backing.
  const again = await openNames({ store: openStore(backing, kernels), kernels, fetch: web.fetch }).bind("pkg:npm/left-pad@1.3.0");
  assert.deepEqual([again.kappa, again.bindingKappa, again.from, again.requests], [first.kappa, first.bindingKappa, "store", 0]);
  assert.equal(web.asked.length, asked);
  web.down = true;
  const offline = await names.bind("pkg:npm/left-pad@1.3.0");
  assert.deepEqual([offline.kappa, offline.from, offline.requests], [first.kappa, "store", 0]);
  // The κ itself opens too, shown with what is bound to it.
  const byLabel = await names.bind(first.kappa);
  assert.deepEqual([byLabel.kappa, byLabel.size, byLabel.from, byLabel.requests], [first.kappa, web.tarball.length, "store", 0]);
  assert.deepEqual(byLabel.bindings.map((b) => b.bindingKappa), [first.bindingKappa]);
  assert.equal(web.asked.length, asked);
  // A name never bound cannot be opened with the network off, and says so.
  await assert.rejects(names.bind("https://cdn.jsdelivr.net/npm/left-pad@1.3.0/index.js"), { code: "name.fetch" });
});

test("step 4: the same package with a wrong digest after it is refused name.mismatch: nothing stored, no binding", async () => {
  const { web, store, names } = await world();
  const wrong = `pkg:npm/left-pad@1.3.0#sha256-${"0".repeat(64)}`;
  await assert.rejects(names.bind(wrong), (e) => e.code === "name.mismatch" && e.answer === "mismatch");
  assert.deepEqual(await store.labels(), []);
  assert.equal(await names.lookUp(wrong), null);
  await assert.rejects(names.bind(`pkg:npm/left-pad@1.3.0#sha512-${"0".repeat(128)}`), { code: "name.mismatch" });
  // The registry's own integrity not matching the bytes is the same refusal.
  web.pages.set("https://registry.npmjs.org/left-pad/1.3.0", () => Response.json({ name: "left-pad", version: "1.3.0", dist: { tarball: "https://registry.npmjs.org/left-pad/-/left-pad-1.3.0.tgz", integrity: sri(enc.encode("other bytes")) } }));
  await assert.rejects(names.bind("pkg:npm/left-pad@1.3.0"), { code: "name.mismatch" });
  assert.deepEqual(await store.labels(), []);
  // A registry that states no SHA-512 leaves nothing to hold the package to.
  web.pages.set("https://registry.npmjs.org/left-pad/1.3.0", () => Response.json({ name: "left-pad", version: "1.3.0", dist: { tarball: "https://registry.npmjs.org/left-pad/-/left-pad-1.3.0.tgz" } }));
  await assert.rejects(names.bind("pkg:npm/left-pad@1.3.0"), { code: "name.integrity" });
  assert.deepEqual(await store.labels(), []);
  // The right digest after it binds, and the digest is recorded as checked.
  const { web: web2, names: names2 } = await world();
  const right = await names2.bind(`pkg:npm/left-pad@1.3.0#sha256-${sha("sha256", web2.tarball)}`);
  assert.deepEqual(right.binding.evidence.checks.map((c) => [c.algorithm, c.from]), [["sha512", "registry.npmjs.org"], ["sha256", "name"]]);
});

test("step 5: a bare URL is bound as movable, with the time; a URL with its digest is fixed, and with a wrong one refused", async () => {
  const { web, store, names } = await world();
  const url = "https://cdn.jsdelivr.net/npm/left-pad@1.3.0/index.js";
  const bare = await names.bind(url);
  assert.deepEqual([bare.answer, bare.kappa, bare.requests], ["movable", labelOf(web.file), 1]);
  assert.equal(bare.binding.evidence.at, "2026-12-07T12:00:00.000Z");
  assert.deepEqual(bare.binding.evidence.checks, []);
  assert.deepEqual(bare.binding.object, { name: url, kind: "url", url, host: "cdn.jsdelivr.net" });
  // The name can change: asked afresh after the host serves other bytes, it is bound to those, and both bindings
  // stand under their own subjects.
  const other = enc.encode("export default 43;\n");
  web.pages.set(url, () => new Response(other));
  assert.equal((await names.bind(url)).kappa, labelOf(web.file));
  const moved = await names.bind(url, { fresh: true });
  assert.deepEqual([moved.kappa, moved.answer, moved.from], [labelOf(other), "movable", "network"]);
  assert.equal((await names.bindingsOf(labelOf(web.file))).length, 1);

  const hf = "https://huggingface.co/acme/model/resolve/main/config.json";
  const pinned = await names.bind(`${hf}#sha256-${sha("sha256", web.file)}`);
  assert.deepEqual([pinned.answer, pinned.kappa], ["fixed", labelOf(web.file)]);
  assert.equal(pinned.binding.evidence.at, undefined);
  assert.deepEqual(pinned.binding.evidence.checks, [{ algorithm: "sha256", digest: sha("sha256", web.file), from: "name" }]);
  const before = (await store.labels()).length;
  await assert.rejects(names.bind(`${hf}#sha256-${"f".repeat(64)}`), { code: "name.mismatch" });
  assert.equal((await store.labels()).length, before);
  // Two names, one κ: both bindings are found by their subject.
  assert.equal((await names.bindingsOf(labelOf(web.file))).length, 2);
});

test("step 6: a URL to a host not admitted is refused name.host, and the host is never asked", async () => {
  const { web, store, names } = await world();
  for (const name of ["https://example.com/app.js", `https://example.com/app.js#sha256-${"a".repeat(64)}`, "https://registry.npmjs.org.evil.example/left-pad"]) {
    await assert.rejects(names.bind(name), (e) => e.code === "name.host" && e.answer === "host", name);
  }
  assert.deepEqual(web.asked, []);
  // A registry that names a tarball on another host: the tarball is not fetched.
  web.pages.set("https://registry.npmjs.org/left-pad/1.3.0", () => Response.json({ name: "left-pad", version: "1.3.0", dist: { tarball: "https://example.com/left-pad-1.3.0.tgz", integrity: sri(web.tarball) } }));
  await assert.rejects(names.bind("pkg:npm/left-pad@1.3.0"), { code: "name.host" });
  assert.deepEqual(web.asked, ["https://registry.npmjs.org/left-pad/1.3.0"]);
  // An admitted host that answers from another one (a redirect) is refused the same way.
  const redirected = await world();
  redirected.web.fetch = async () => Object.defineProperty(new Response("x"), "url", { value: "https://cdn-lfs.example/x" });
  await assert.rejects(openNames({ store: redirected.store, kernels, fetch: redirected.web.fetch }).bind("https://huggingface.co/acme/model/resolve/main/big.bin"), { code: "name.host" });
  assert.deepEqual(await store.labels(), []);
  // A label nothing here holds is refused by name too; anything that is no name is name.form.
  await assert.rejects(names.bind(`blake3:${"a".repeat(64)}`), { code: "name.absent" });
  for (const text of ["left-pad", "http://cdn.jsdelivr.net/x", "pkg:pypi/requests@2.0.0", "https://cdn.jsdelivr.net/x#sha1-abc"]) await assert.rejects(names.bind(text), { code: "name.form" }, text);
});

test("step 7: the export is an in-toto Statement v1 with sha256 and blake3 subjects, in a DSSE envelope a key can sign", async () => {
  const { web, names } = await world();
  const { binding, bindingKappa } = await names.bind("pkg:npm/left-pad@1.3.0");
  const statement = statementOf(binding);
  assert.equal(statement._type, STATEMENT_TYPE);
  assert.equal(statement.predicateType, PREDICATE_TYPE);
  assert.deepEqual(statement.subject, [{ name: "pkg:npm/left-pad@1.3.0", digest: { sha256: sha("sha256", web.tarball), blake3: labelOf(web.tarball).slice(7) } }]);
  assert.deepEqual(statement.predicate, { binding: bindingKappa, record: binding });
  // in-toto Statement v1 as its specification states it: these four fields, a subject with a name and lowercase hex digests.
  assert.deepEqual(Object.keys(statement).sort(), ["_type", "predicate", "predicateType", "subject"]);
  for (const digest of Object.values(statement.subject[0].digest)) assert.match(digest, /^[0-9a-f]{64}$/);

  const unsigned = await envelopeOf(binding);
  assert.deepEqual(Object.keys(unsigned), ["payloadType", "payload", "signatures"]);
  assert.equal(unsigned.payloadType, PAYLOAD_TYPE);
  assert.deepEqual(unsigned.signatures, []);
  assert.deepEqual(JSON.parse(Buffer.from(unsigned.payload, "base64").toString("utf8")), statement);

  // DSSE's own example of the pre-authentication encoding (secure-systems-lab/dsse, protocol.md): the writer the
  // signature is made over gives it byte for byte.
  assert.equal(dec.decode(pae("http://example.com/HelloWorld", enc.encode("hello world"))), "DSSEv1 29 http://example.com/HelloWorld 11 hello world");
  // Signed with a P-256 key, the signature verifies over DSSE's pre-authentication encoding of the payload.
  const key = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const signer = { keyid: "device-1", sign: (bytes) => webcrypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key.privateKey, bytes) };
  const signed = await envelopeOf(binding, { signer });
  assert.equal(signed.payload, unsigned.payload);
  assert.equal(signed.signatures.length, 1);
  assert.equal(signed.signatures[0].keyid, "device-1");
  const payload = Buffer.from(signed.payload, "base64");
  assert.ok(await webcrypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key.publicKey, Buffer.from(signed.signatures[0].sig, "base64"), pae(PAYLOAD_TYPE, payload)));
  assert.ok(!(await webcrypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key.publicKey, Buffer.from(signed.signatures[0].sig, "base64"), payload)), "the signature is over the encoding, not the bare payload");
});

test("step 8: a package installed in a project is already bound, by the same record names.html would write", async () => {
  const { web, store, names } = await world();
  const fs = createVfs().fs;
  fs.mkdir("/app", { recursive: true });
  fs.writeFile("/app/package.json", JSON.stringify({ name: "app", version: "1.0.0", dependencies: { "left-pad": "1.3.0" } }));
  const words = { semver: semverResolver((l) => kernels.semver.decide(l)), decide: (l) => kernels.install.decide(l), tree: (l) => kernels.tree.decide(l), substitute: (l) => kernels.substitute.decide(l) };
  const report = await installer({ ...words, fs, cwd: "/app", store, names, fetch: web.fetch });
  assert.deepEqual([report.packages, report.fetched], [1, 1]);
  assert.match(fs.readFile("/app/node_modules/left-pad/index.js", "utf8"), /padStart/);
  web.asked.length = 0;
  const bound = await names.bind("pkg:npm/left-pad@1.3.0");
  assert.deepEqual([bound.from, bound.requests, bound.answer, bound.kappa], ["store", 0, "fixed", labelOf(web.tarball)]);
  assert.deepEqual(web.asked, []);
  // The installer's binding is the one the page writes for the same name: one record, one κ.
  const page = await world();
  assert.equal((await page.names.bind("pkg:npm/left-pad@1.3.0")).bindingKappa, bound.bindingKappa);
  // And the other way: a package bound here is installed with no tarball fetched.
  const fs2 = createVfs().fs;
  fs2.mkdir("/app", { recursive: true });
  fs2.writeFile("/app/package.json", JSON.stringify({ name: "app", version: "1.0.0", dependencies: { "left-pad": "1.3.0" } }));
  page.web.asked.length = 0;
  const second = await installer({ ...words, fs: fs2, cwd: "/app", store: page.store, names: page.names, fetch: page.web.fetch });
  assert.deepEqual([second.fetched, second.fromStore], [0, 1]);
  assert.ok(!page.web.asked.some((url) => url.endsWith(".tgz")));
});

test("an install is what it was: with no names, with names that refuse, and with names that throw, the same tree and report", async () => {
  const words = { semver: semverResolver((l) => kernels.semver.decide(l)), decide: (l) => kernels.install.decide(l), tree: (l) => kernels.tree.decide(l), substitute: (l) => kernels.substitute.decide(l) };
  const run = async (namesOf) => {
    const { web, store, names } = await world();
    const fs = createVfs().fs;
    fs.mkdir("/app", { recursive: true });
    fs.writeFile("/app/package.json", JSON.stringify({ name: "app", version: "1.0.0", dependencies: { "left-pad": "^1.0.0" } }));
    const { ms, ...report } = await installer({ ...words, fs, cwd: "/app", store, names: namesOf(names, store), fetch: web.fetch });
    return { report, lock: fs.readFile("/app/package-lock.json", "utf8"), labels: (await store.labels()).length, bound: await names.lookUp("pkg:npm/left-pad@1.3.0") };
  };
  const plain = await run(() => null);
  const withNames = await run((names) => names);
  const refusing = await run((_, store) => openNames({ store, kernels, hosts: [] }));
  const throwing = await run(() => ({ bindTarball: () => { throw new Error("no"); } }));
  for (const other of [withNames, refusing, throwing]) assert.deepEqual([other.report, other.lock], [plain.report, plain.lock]);
  assert.equal(plain.bound, null);
  assert.equal(withNames.bound.binding.evidence.answer, "fixed");
  // One more blob with names: the binding record. A refusal (the registry's host not admitted) writes none.
  assert.equal(withNames.labels, plain.labels + 1);
  assert.deepEqual([refusing.bound, refusing.labels, throwing.bound], [null, plain.labels, null]);
});

test("a scoped package's name is its Package URL, and what the store holds under a binding's label is checked before it is believed", async () => {
  assert.equal(packageName("@types/node", "22.0.0"), "pkg:npm/%40types/node@22.0.0");
  assert.equal(packageName("left-pad", "1.3.0"), "pkg:npm/left-pad@1.3.0");
  const { backing, names } = await world();
  const { bindingKappa, binding } = await names.bind("pkg:npm/left-pad@1.3.0");
  assert.deepEqual(bindingBytes(binding).kappa, bindingKappa);
  assert.throws(() => bindingBytes({ ...binding, schema: "other" }), { code: "name.record" });
  assert.throws(() => bindingBytes({ ...binding, extra: 1.5 }), { code: "name.record" });
  // The record altered in the browser's storage is discarded by the store, not shown.
  const path = `blobs/blake3/${bindingKappa.slice(7, 9)}/${bindingKappa.slice(9, 11)}/${bindingKappa.slice(7)}`;
  await backing.put(path, enc.encode(canonical({ ...binding, relation: "forged" })));
  await assert.rejects(names.lookUp("pkg:npm/left-pad@1.3.0"), { code: "store.corrupt" });
});

// ---- The canonical writer, against RFC 8785 ----

test("the canonical writer is RFC 8785 on what a binding holds: the standard's own examples of ordering, strings and literals", () => {
  // RFC 8785, section 3.2.3: members sorted by UTF-16 code units.
  const sorting = { "€": "Euro Sign", "\r": "Carriage Return", "דּ": "Hebrew Letter Dalet With Dagesh", "1": "One", "😀": "Emoji: Grinning Face", "\u0080": "Control", "ö": "Latin Small Letter O With Diaeresis" };
  assert.deepEqual([...canonical(sorting).matchAll(/"((?:[^"\\]|\\.)*)":/g)].map((m) => JSON.parse(`"${m[1]}"`)), ["\r", "1", "\u0080", "ö", "€", "😀", "דּ"]);
  // Section 3.2.2.2: strings as ECMAScript writes them (the example's string and its expected serialisation).
  assert.equal(canonical({ string: "€$\u000f\nA'B\"\\\\\"/" }), '{"string":"€$\\u000f\\nA\'B\\"\\\\\\\\\\"/"}');
  // Section 3.2.2.1 and 3.2.1: literals, no whitespace, nested members sorted.
  assert.equal(canonical({ literals: [null, true, false], b: { z: 1, a: [] }, a: "" }), '{"a":"","b":{"a":[],"z":1},"literals":[null,true,false]}');
  // Section 3.2.2.3: numbers as ECMAScript writes them (the appendix's values that are exact in a double).
  assert.equal(canonical([333333333.33333329, 1e30, 4.5, 2e-3, 1e-27, 0, -0, 9007199254740991]), "[333333333.3333333,1e+30,4.5,0.002,1e-27,0,0,9007199254740991]");
});

test("where the writer and RFC 8785 part, a binding never goes: `sound` refuses those values before they are written", () => {
  // RFC 8785 refuses these; the writer does not refuse, and what it writes is not the standard's (or not JSON at all).
  assert.equal(canonical({ a: undefined }), '{"a":undefined}');
  assert.equal(canonical([NaN, Infinity]), "[null,null]");
  assert.equal(canonical("\ud800"), '"\\ud800"');
  assert.equal(canonical(new Date(0)), "{}");
  for (const bad of [{ a: undefined }, [NaN], [Infinity], "\ud800", new Date(0), 1.5, -0, 2 ** 53, () => 1, 1n, new Map()]) assert.equal(sound(bad), false, String(bad));
  for (const good of [null, true, 0, -7, 2 ** 53 - 1, "", "é\u{1f600}", [], {}, { a: [{ b: null }] }]) assert.equal(sound(good), true, JSON.stringify(good));
  // It does not normalise Unicode (RFC 8785 does not either; uor-addr's JSON form does): two spellings, two byte strings.
  assert.notEqual(canonical("é"), canonical("é"));
});

// ---- The page ----

test("names.html admits exactly the hosts names.mjs fetches from, and nothing else beyond itself", async () => {
  const html = await readFile(at("../names.html"), "utf8");
  const policy = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)[1];
  const directive = (name) => policy.split(";").map((d) => d.trim().split(/\s+/)).find((d) => d[0] === name)?.slice(1);
  assert.deepEqual(directive("connect-src"), ["'self'", ...HOSTS.map((host) => `https://${host}`)]);
  assert.deepEqual(directive("default-src"), ["'none'"]);
  assert.deepEqual(directive("form-action"), ["'none'"]);
  assert.deepEqual(directive("require-trusted-types-for"), ["'script'"]);
  assert.ok(!policy.includes("unsafe-inline") && !policy.includes("unsafe-eval'") || policy.includes("'wasm-unsafe-eval'"));
  assert.ok(!/<script(?![^>]*\bsrc=)/.test(html), "no inline script");
});

test("gethologram.ai/#<name> opens names.html for a package or an https address, and every other link goes where it went", () => {
  assert.equal(home({ hash: "#pkg:npm/left-pad@1.3.0" }), "./names.html#pkg:npm/left-pad@1.3.0");
  assert.equal(home({ hash: "#pkg:npm/%40types/node@22.0.0" }), "./names.html#pkg:npm/%40types/node@22.0.0");
  assert.equal(home({ search: "?x=1", hash: "#https://cdn.jsdelivr.net/npm/left-pad@1.3.0/index.js" }), "./names.html?x=1#https://cdn.jsdelivr.net/npm/left-pad@1.3.0/index.js");
  assert.equal(home({ hash: `#https://huggingface.co/a/b/resolve/main/c.json#sha256-${"a".repeat(64)}` }), `./names.html#https://huggingface.co/a/b/resolve/main/c.json#sha256-${"a".repeat(64)}`);
  // Unchanged: a κ and a sha256@https link are the console's, a deeplink the agents', the rest space.html's.
  assert.equal(home({ hash: `#blake3:${"ab".repeat(32)}` }), `./console.html#blake3:${"ab".repeat(32)}`);
  assert.equal(home({ hash: `#sha256:${"ab".repeat(32)}@https://example.org/app.holo` }), `./console.html#sha256:${"ab".repeat(32)}@https://example.org/app.holo`);
  assert.equal(home({ hash: "#link=prompt&text=x" }), "./agents.html#link=prompt&text=x");
  for (const hash of ["#new", "#owner/repo", "#holo://blake3:ab", "#pkg:npm/", "#https://", "#http://example.com/x", "#pkg:pypi/x@1", "#https://a b"]) assert.equal(home({ hash }), `./space.html${hash}`, hash);
  assert.equal(home({ hash: "" }), null);
});

// ---- The real hosts (NAMES_WITNESS=1: it needs the network) ----

// Digests taken outside Hologram on 2026-12-07: `curl -sL <url> | sha256sum`, and BLAKE3 by the reference
// implementation's Python binding (`blake3.blake3(bytes).hexdigest()`). Published versions do not change.
const WITNESS = [
  { name: "pkg:npm/react@18.3.1", answer: "fixed", sha256: "8d9bed01a672e7eaf387942d781ad47c6a43089a30a0306060f9fd5ac7870347", blake3: "cfe06f4b46a3fde74771094ac26afca1a8a5698e73aa668a49a90127877c3576" },
  { name: "pkg:npm/%40types/node@22.0.0", answer: "fixed", sha256: "296773061b48428fb0de823f12e5924093c3ff705cc8497fa68a708ced2dd859" },
  { name: "https://cdn.jsdelivr.net/gh/jquery/jquery@3.7.1/dist/jquery.min.js#sha256-fc9a93dd241f6b045cbff0481cf4e1901becd0e12fb45166a8f17f95823f0b1a", answer: "fixed", sha256: "fc9a93dd241f6b045cbff0481cf4e1901becd0e12fb45166a8f17f95823f0b1a", blake3: "cc103bc54a327913e3f5fbbb66c42078b0b4378911ba2efdc291c87cd0112e58" },
  { name: "https://huggingface.co/openai-community/gpt2/resolve/main/config.json", answer: "movable", sha256: "0daed7749b4f02b8f76240d5444551d7b08712dab4d0adb8239c56ba823bb7b4" },
];
test("the real registry, CDN and model hub: each name is bound to the digests taken outside Hologram, and a wrong digest is refused", { skip: process.env.NAMES_WITNESS === "1" ? false : "set NAMES_WITNESS=1 to ask the real hosts" }, async () => {
  const names = openNames({ store: openStore(memoryBacking(), kernels), kernels });
  for (const witness of WITNESS) {
    const bound = await names.bind(witness.name);
    assert.deepEqual([bound.answer, bound.binding.subject.sha256], [witness.answer, witness.sha256], witness.name);
    if (witness.blake3) assert.equal(bound.kappa, `blake3:${witness.blake3}`, witness.name);
  }
  await assert.rejects(names.bind(`pkg:npm/react@18.3.1#sha256-${"0".repeat(64)}`), { code: "name.mismatch" });
  await assert.rejects(names.bind("pkg:npm/react@0.0.0-nope"), { code: "name.fetch" });
  await assert.rejects(names.bind("https://unpkg.com/react@18.3.1/package.json"), { code: "name.host" });
});
