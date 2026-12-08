// ipfs.mjs: CIDs and UnixFS blocks read as the IPFS standards write them, and the names they are asked by.
import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { cidOf, cidText, fileOf, nodeOf } from "../ipfs.mjs";
import { ipfsName, sourceOf, unwrap } from "../sources.mjs";
import { dataOf, viewsFor } from "../views.mjs";

const enc = new TextEncoder();
const B32 = "abcdefghijklmnopqrstuvwxyz234567";
const base32 = (bytes) => { let bits = ""; for (const b of bytes) bits += b.toString(2).padStart(8, "0"); let out = ""; for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)]; return out; };
const sha = (bytes) => createHash("sha256").update(bytes).digest();
const cid = (codec, bytes) => `b${base32([1, codec, 0x12, 32, ...sha(bytes)])}`;
// Protobuf, by hand: a length-delimited field and a varint field (values under 128 only, enough here).
const field = (number, bytes) => [(number << 3) | 2, bytes.length, ...bytes];
const number = (n, value) => [(n << 3) | 0, value];
const unixfs = (kind, data = []) => Uint8Array.from(field(1, [...number(1, kind), ...(data.length ? field(2, data) : [])]));
const linkTo = (hash, name, size) => field(2, [...field(1, hash), ...field(2, enc.encode(name)), ...number(3, size)]);

test("a CID is read only when it can be checked here: SHA-256, raw or DAG-PB; both versions name the same digest", () => {
  // The empty UnixFS folder, a CID every IPFS node knows, in both its versions.
  const v0 = cidOf("QmUNLLsPACCz1vLxQVkXqqLX5R1X345qqfHbsf67hvA3Nn"), v1 = cidOf("bafybeiczsscdsbs7ffqz55asqdf3smv6klcw3gofszvwlyarci47bgf354");
  assert.deepEqual([v0.codec, v1.codec, v0.sha256], ["dag-pb", "dag-pb", v1.sha256]);
  assert.equal(v0.sha256, sha(Uint8Array.from([0x0a, 0x02, 0x08, 0x01])).toString("hex"));
  const raw = enc.encode("hello, block");
  assert.deepEqual(cidOf(cid(0x55, raw)), { cid: cid(0x55, raw), codec: "raw", sha256: sha(raw).toString("hex") });
  // Another codec (dag-cbor), another hash (sha2-512's code), a wrong length, other alphabets, and no text at all.
  for (const no of [cid(0x71, raw), `b${base32([1, 0x55, 0x13, 32, ...sha(raw)])}`, `b${base32([1, 0x55, 0x12, 31, ...sha(raw).subarray(1)])}`, "QmUNLLsPACCz1vLxQVkXqqLX5R1X345qqfHbsf67hvA3N0", "BAFYBEICZSS", "", null, "b".repeat(200)]) assert.equal(cidOf(no), null, String(no));
  assert.equal(cidText(Uint8Array.from([0x12, 32, ...sha(Uint8Array.from([0x0a, 0x02, 0x08, 0x01]))])), "bafybeiczsscdsbs7ffqz55asqdf3smv6klcw3gofszvwlyarci47bgf354");
});

test("an ipfs address is asked as a fixed name: the block from a gateway, with the digest its CID holds", () => {
  const raw = enc.encode("hello, block"), id = cid(0x55, raw);
  const name = `https://ipfs.filebase.io/ipfs/${id}?format=raw#sha256-${sha(raw).toString("hex")}`;
  assert.deepEqual([ipfsName(`ipfs://${id}`), ipfsName(`/ipfs/${id}`), ipfsName(` ipfs://${id}/ `)], [name, name, name]);
  assert.equal(sourceOf(name).id, "ipfs");
  // A path under a CID, an IPNS name, a CID that cannot be checked and a bare CID are not asked.
  for (const no of [`ipfs://${id}/index.html`, "ipns://docs.ipfs.tech", `ipfs://${cid(0x71, raw)}`, id, "ipfs://", null]) assert.equal(ipfsName(no), null, String(no));
  assert.equal(unwrap("https://example.com/ipfs/x", raw), null);
});

test("a block is read as what it holds: a file's own bytes, a folder as names that open the same way; the rest is named, not read", () => {
  const words = enc.encode("Plain words, in one block of a file.");
  const file = unixfs(2, [...words]);
  assert.deepEqual(nodeOf(file), { kind: "file", bytes: words });
  const under = (bytes, codec = 0x70) => `https://ipfs.filebase.io/ipfs/${cid(codec, bytes)}?format=raw`;
  // The file's words get the text view, as if they had been fetched bare; so does a raw block.
  assert.deepEqual(viewsFor(dataOf(file, under(file))), [{ view: "text", type: "text" }]);
  assert.deepEqual(viewsFor(dataOf(words, under(words, 0x55))), [{ view: "text", type: "text" }]);
  // The same bytes under a name that is no block's are not looked into.
  assert.deepEqual(viewsFor(dataOf(file, "https://example.com/a")), []);
  const child = Uint8Array.from([0x12, 32, ...sha(file)]);
  const folder = Uint8Array.from([...linkTo(child, "notes.txt", 44), ...linkTo(Uint8Array.from([1, 0x55, 0x12, 32, ...sha(words)]), "raw.txt", 36), ...linkTo(Uint8Array.from([1, 0x71, 0x12, 32, ...sha(words)]), "other.cbor", 9), ...unixfs(1)]);
  const read = dataOf(folder, under(folder));
  assert.deepEqual(viewsFor(read), [{ view: "feed", type: "feed" }]);
  assert.equal(read.value.title, "A folder of 2");
  assert.deepEqual(read.value.items, [
    { title: "notes.txt", summary: "44 bytes, with what it links to", url: `https://ipfs.filebase.io/ipfs/${cid(0x70, file)}?format=raw#sha256-${sha(file).toString("hex")}` },
    { title: "raw.txt", summary: "36 bytes, with what it links to", url: `https://ipfs.filebase.io/ipfs/${cid(0x55, words)}?format=raw#sha256-${sha(words).toString("hex")}` },
  ]);
  // A file over several blocks, a sharded folder, and bytes that are no node: said, not read.
  const big = Uint8Array.from([...linkTo(child, "", 44), ...linkTo(child, "", 44), ...field(1, [...number(1, 2), ...number(3, 88)])]);
  const part = `b${base32([1, 0x70, 0x12, 32, ...sha(file)])}`;
  assert.deepEqual(nodeOf(big), { kind: "file", blocks: 2, size: 88, parts: [part, part] });
  assert.equal(dataOf(big, under(big)).value.items[0].title, "A file of 88 bytes in 2 blocks");
  assert.equal(unwrap(under(big), big).file.blocks, 2);
  assert.equal(dataOf(unixfs(5), under(unixfs(5))).value.items[0].title, "A sharded folder: not read here");
  assert.equal(nodeOf(Uint8Array.from([0xff, 0xff, 0xff])), null);
  assert.equal(dataOf(Uint8Array.from([0xff, 0xff, 0xff]), under(words)).value.items[0].title, "A block that is no file or folder: not read here");
});

test("a file spread over several blocks is put together in the order it names them; what does not add up is refused", async () => {
  const pieces = ["First block. ", "Second block. ", "Third, through a block that only names blocks."].map((words) => enc.encode(words));
  const v1 = (codec, bytes) => Uint8Array.from([1, codec, 0x12, 32, ...sha(bytes)]);
  const wrapped = unixfs(2, [...pieces[1]]);
  const inner = Uint8Array.from([...linkTo(v1(0x55, pieces[2]), "", pieces[2].length), ...field(1, [...number(1, 2), ...number(3, pieces[2].length)])]);
  const total = pieces.reduce((sum, piece) => sum + piece.length, 0);
  const root = (size) => nodeOf(Uint8Array.from([...linkTo(v1(0x55, pieces[0]), "", 13), ...linkTo(v1(0x70, wrapped), "", 14), ...linkTo(v1(0x70, inner), "", 60), ...field(1, [...number(1, 2), ...number(3, size)])]));
  const held = new Map([[cid(0x55, pieces[0]), pieces[0]], [cid(0x70, wrapped), wrapped], [cid(0x70, inner), inner], [cid(0x55, pieces[2]), pieces[2]]]);
  const asked = [];
  const block = async (id) => { asked.push(id); return held.get(id) ?? null; };
  assert.equal(new TextDecoder().decode(await fileOf(root(total), block)), "First block. Second block. Third, through a block that only names blocks.");
  assert.equal(asked.length, 4);
  const refused = async (...given) => { try { await fileOf(...given); return null; } catch (error) { return `${error.code}: ${error.message}`; } };
  assert.equal(await refused(root(total + 1), block), `ipfs.file: its blocks are ${total} bytes together, not the ${total + 1} it states`);
  assert.equal(await refused(root(total), block, { most: 10 }), `ipfs.file: it is ${total} bytes, more than the 10 read here`);
  assert.equal(await refused(root(total), block, { blocks: 3 }), "ipfs.file: it needs more than the 3 blocks read here");
  assert.equal(await refused(root(total), async () => null), "ipfs.file: a block did not come");
  // A block that is a folder where a part of a file should be.
  assert.equal(await refused(root(total), async (id) => id === cid(0x70, wrapped) ? unixfs(1) : held.get(id)), "ipfs.file: a block is no part of a file");
  assert.equal(await refused({ kind: "file", blocks: 1, size: 5, parts: null }, block), "ipfs.file: one of its blocks is named in a way not read here");
});
