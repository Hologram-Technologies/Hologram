// Stress and attack test of Kappa.Session as it runs in a browser: the accounts holo built by prism-code, loaded by
// vendor/prism-code's browser loader as the dashboard loads it. run.mjs serves it and fails CI on any FAIL row.
import { load } from "/hosts/web/vendor/prism-code/src/browser.mjs";
import { wrap, unwrap, Link, cidOfBlock } from "/hosts/web/kappa-blocks.mjs";
import { cidOf } from "/hosts/web/kappa-cid.mjs";
const row = (name, ok, detail) => { const tr = document.createElement("tr"); tr.innerHTML = `<td class="${ok ? "ok" : "bad"}">${ok ? "pass" : "FAIL"}</td><td>${name}</td><td>${detail}</td>`; document.getElementById("t").append(tr); };
const dec = new TextDecoder(); const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); row(name, ok, detail); };
let seed = 0x9e3779b9; const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed; };
const pick = (n) => rnd() % n;
const kap = (c) => new Uint8Array(32).fill(c);
const w8 = (n) => { const b = new Uint8Array(8); new DataView(b.buffer).setBigUint64(0, BigInt(n)); return b; };
const cat = (...p) => { const o = new Uint8Array(p.reduce((a, x) => a + x.length, 0)); let i = 0; for (const x of p) { o.set(x, i); i += x.length; } return o; };
const TEXT = ["", "step: accept", "step: another runtime", "step: does not extend the head", "step: not the next sequence", "step: unsigned", "step: no grant for this key", "step: grant revoked", "step: grant too low", "", "", "", "", "step: Q never signs a rule step", "step: the verifier only tightens the rules", "step: neither a skill step nor a rule step", "step: not a known signer"];
function oracle(s) { // the published rule order, written independently of the model
  if (s.rs !== s.rt) return 2; if (s.head !== s.prev) return 3; if (s.hs + 1 !== s.ss) return 4; if (s.signed !== 1) return 5;
  if (s.key !== s.gkey) return 6; if (s.level === 0) return 7; if (s.need > s.level) return 8;
  if (s.kind !== 1 && s.kind !== 2) return 15; if (![1, 2, 3].includes(s.signer)) return 16;
  if (s.kind === 2 && s.signer === 2) return 13; if (s.kind === 2 && s.signer === 3 && s.tightens !== 1) return 14; return 1;
}
const stepReq = (s) => cat([110, 115], kap(s.rs), kap(s.rt), kap(s.head), kap(s.prev), kap(s.key), kap(s.gkey), [s.level, s.need, s.signed], w8(s.hs), w8(s.ss), [s.kind, s.signer, s.tightens]);
function randomStep() {
  const good = { rs: 0x11, rt: 0x11, head: 0x21, prev: 0x21, key: 0x31, gkey: 0x31, level: 2, need: 2, signed: 1, hs: 7, ss: 8, kind: 1 + pick(2), signer: 1 + pick(3), tightens: pick(2) };
  const s = { ...good }; const flips = pick(3); // 0, 1 or 2 planted defects
  for (let i = 0; i < flips; i++) switch (pick(10)) {
    case 0: s.rt = 0x12; break; case 1: s.prev = 0x20 + pick(2) * 2; break; case 2: s.ss = [7, 9, 0, 2 ** 40][pick(4)]; break;
    case 3: s.signed = [0, 2, 255][pick(3)]; break; case 4: s.gkey = 0x32; break; case 5: s.level = 0; break;
    case 6: s.level = 1; s.need = 2 + pick(2); break; case 7: s.hs = 2 ** 53 - 2; s.ss = 2 ** 53 - 1; break;
    case 8: s.kind = [0, 3, 255][pick(3)]; break; case 9: s.signer = [0, 4, 255][pick(3)]; break;
  }
  return s;
}
const log = (t) => (document.getElementById("log").textContent += t + "\n");
(async () => {
  let t0 = performance.now();
  const app = await load(new URL("/accounts.holo", location.href).href);
  const loadMs = performance.now() - t0;
  check("holo loads and its BLAKE3 identities verify", !!app.identities?.verified, `${loadMs.toFixed(0)} ms`);
  t0 = performance.now(); const acc = await app.acceptance();
  check("every acceptance vector replays in the browser", acc.passed === acc.total, `${acc.passed}/${acc.total}, ${(performance.now() - t0).toFixed(0)} ms`);
  const ask = async (req) => dec.decode(await app.dispatch(req));
  // 1. fuzz: random steps with planted defects against the independent oracle
  const N = 5000, lat = []; let wrong = 0, accepts = 0, falseAccept = 0; const codes = new Array(17).fill(0);
  for (let i = 0; i < N; i++) {
    const s = randomStep(), want = oracle(s); const a = performance.now(); const got = await ask(stepReq(s)); lat.push(performance.now() - a);
    codes[want]++; if (got === TEXT[1]) accepts++; if (got === TEXT[1] && want !== 1) falseAccept++;
    if (got !== TEXT[want]) { wrong++; if (wrong <= 5) log(`mismatch: ${JSON.stringify(s)} model="${got}" oracle="${TEXT[want]}"`); }
  }
  lat.sort((a, b) => a - b); const total = lat.reduce((a, b) => a + b, 0);
  check(`${N} random steps answer exactly as the rule order says`, wrong === 0, `${wrong} mismatches; answers by code ${codes.map((n, c) => (n ? `${c}:${n}` : "")).filter(Boolean).join(" ")}`);
  check("no step with a planted defect is ever accepted", falseAccept === 0, `${accepts} accepted, all clean`);
  check("speed: one step judged", lat[Math.floor(N * 0.99)] < 50, `p50 ${lat[N >> 1].toFixed(2)} ms, p99 ${lat[Math.floor(N * 0.99)].toFixed(2)} ms, ${(N / (total / 1000)).toFixed(0)} steps/s`);
  // 2. replay storm: the same accepted step replayed against a head that has moved on
  let replayOk = 0; for (let i = 0; i < 1000; i++) { const s = { rs: 0x11, rt: 0x11, head: 0x22, prev: 0x21, key: 0x31, gkey: 0x31, level: 3, need: 2, signed: 1, hs: 8, ss: 8, kind: 1, signer: 1, tightens: 0 }; if (await ask(stepReq(s)) === TEXT[3]) replayOk++; }
  check("1000 replays of an old step against the moved head are refused", replayOk === 1000, `${replayOk}/1000 refused as not extending the head`);
  // 3. revocation: Q drops from Write to Read, then to none; its next step is refused
  const q = (level) => ask(stepReq({ rs: 0x11, rt: 0x11, head: 0x21, prev: 0x21, key: 0x51, gkey: 0x51, level, need: 2, signed: 1, hs: 7, ss: 8, kind: 1, signer: 2, tightens: 0 }));
  const [w, r, n] = [await q(2), await q(1), await q(0)];
  check("downgrading or revoking Q's grant refuses its next step", w === TEXT[1] && r === TEXT[8] && n === TEXT[7], `Write: ${w}; Read: ${r}; revoked: ${n}`);
  // 3b. rule 8: Q signs rule steps at every grant level and with any tightening claim; none is accepted
  let qRule = 0; for (let i = 0; i < 1000; i++) { const lv = 1 + pick(3); if (await ask(stepReq({ rs: 0x11, rt: 0x11, head: 0x21, prev: 0x21, key: 0x51, gkey: 0x51, level: lv, need: 1 + pick(lv), signed: 1, hs: 7, ss: 8, kind: 2, signer: 2, tightens: pick(2) })) === TEXT[1]) qRule++; }
  check("1000 rule steps signed by Q, at every level, are never accepted", qRule === 0, `${qRule} accepted`);
  // 4. malformed and hostile bytes: never accepted, never a crash
  let bad = 0, crashed = 0, capped = 0;
  for (let i = 0; i < 3000; i++) {
    const len = [0, 1, 2, 3, 212, 214, 213 + pick(4000), pick(300)][pick(8)]; const b = new Uint8Array(len); for (let j = 0; j < len; j++) b[j] = pick(256);
    if (len > 0 && pick(2)) b[0] = 110; if (len > 1 && pick(2)) b[1] = [115, 118, 116, 104, 107, 109, 106, 105, 101, 102][pick(10)];
    try { const got = await ask(b); if (got === TEXT[1]) bad++; } catch (e) { if (len > 4096 && /exceeds the guest allocation maximum 4096/.test(String(e?.message))) { capped++; continue; } crashed++; if (crashed <= 9) log(`error: len ${len} :: ${String(e?.message ?? e).slice(0, 200)}`); }
  }
  check("3000 random, truncated and oversized requests: none accepted, none crash", bad === 0 && crashed === 0, `${bad} accepted, ${crashed} crashes, ${capped} over 4 KiB refused by the runtime before the model`);
  // 5. spec block: the model's step bytes are a UOR Containers block; one flipped bit changes κ and is caught
  const kreq = cat([110, 107], kap(0x11), kap(0x21), w8(8), kap(0x43));
  const block = await app.dispatch(kreq); const k = cidOf(`blake3:${"11".repeat(32)}`, "dag-cbor");
  const k2 = (c) => cidOf(`blake3:${c.repeat(32)}`, "dag-cbor");
  const mine = wrap({ kind: "hologram.session/1/step", seq: w8(8), prev: new Link(k2("21")), input: new Link(k2("43")), runtime: new Link(k) });
  const same = block.length === mine.length && block.every((x, i) => x === mine[i]); unwrap(block);
  const cid = cidOfBlock(block); let caught = 0;
  for (let i = 0; i < block.length; i++) { const t = block.slice(); t[i] ^= 1 << pick(8); if (cidOfBlock(t) !== cid) caught++; }
  check("model's step bytes equal the shell's spec block, byte for byte", same, `${block.length} bytes, κ ${cid.slice(0, 20)}…`);
  check("every single-bit tamper of a step changes its κ", caught === block.length, `${caught}/${block.length} positions`);
  log(`done; ${results.filter((r) => !r.ok).length} failing`); window.__stress = results;
})().catch((e) => { check("harness ran", false, String(e?.stack ?? e)); window.__stress = results; });
