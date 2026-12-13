// model.mjs: the projected roots of the Wallet model, as plain functions over plain values.
// The code (model/code.mjs) is what LexLean projected from models/wallet/src/Model.lex.tex, with its types removed.
// Its bytes are hashed and compared with the address model/model.json names before the module is used. This file
// holds no rule. It turns JavaScript values into the model's values and back, and it is the one place that sends an
// event to the model and reads what the model wants of the device.
import { RUNTIME } from "../../ts-runtime.mjs";
import { kappa } from "../../vendor/prism-code-0.11.14/src/blake3.mjs";
export { kappa };

const array = (l) => { const out = []; for (let x = l; x !== null; x = x.t) out.push(x.h); return out; };
const list = (items) => items.reduceRight((t, h) => ({ h, t }), null);
const make = (...f) => { const o = { c: 0 }; f.forEach((v, i) => { o[`f${i}`] = v; }); return o; };
const s = (v) => String(v ?? "");
const choices = (rows) => list(rows.map(([value, label]) => make(s(value), s(label))));
const n = (v) => (typeof v === "bigint" ? v : BigInt(Math.max(0, Math.round(Number(v) || 0))));

/** What the model's state says, by name. Field order is the model's `Wallet.wallet`. */
export const read = (s) => ({ ready: Number(s.f0), asset: Number(s.f1), units: s.f2, to: s.f3, held: s.f4, fee: s.f5.f0, digest: s.f5.f1, words: s.f5.f2, approved: Number(s.f6), asked: Number(s.f7), want: Number(s.f8), why: s.f9, done: s.f10 });

/** Loads the projected code after checking its bytes against the address the model record names. */
export async function loadModel(base = new URL("../model/", import.meta.url), get = null) {
  const bytesOf = get ?? (async (url) => new Uint8Array(await (await fetch(url, { cache: "no-cache", credentials: "omit" })).arrayBuffer()));
  const record = JSON.parse(new TextDecoder().decode(await bytesOf(new URL("model.json", base))));
  const bytes = await bytesOf(new URL("code.mjs", base));
  if (kappa(bytes) !== record.code) throw new Error("the model's code is not the bytes its record names");
  // the module is asked for under its own address, so a browser's kept copy of older code is never the one that runs
  const module = await import(new URL("code.mjs?k=" + record.code.slice(7, 39), base).href);
  if (record.roots.some((root) => typeof module.roots[root] !== "function")) throw new Error("the model's code does not hold the roots its record names");
  const args = module.names.map((name) => RUNTIME[name]), run = {};
  for (const root of record.roots) run[root] = module.roots[root](...args);
  let state = run.start(); const performed = new Set();
  return {
    record,
    get state() { return read(state); },
    /** One event to the model. Returns the requests the model now makes of the device that were not yet handed out. */
    send(event, argument = 0, text = "") {
      state = run.step(state, n(event), n(argument), String(text ?? ""));
      const fresh = []; for (const w of array(run.wants(state))) { const id = Number(w.f0); if (!performed.has(id)) { performed.add(id); fresh.push({ id, kind: Number(w.f1), a: w.f2, b: w.f3 }); } }
      return fresh;
    },
    signs: () => run.signs(state) === 1n,
    reviewable: (units, held, toLength) => run.reviewable(n(units), n(held), n(toLength)) === 1n,
    // ---- the view: each returns a tree in the shared renderer's vocabulary. Rows are plain arrays of words, in the model's field order.
    card: (total, tag, rows) => run.card(s(total), s(tag), list(rows.map((r) => make(...r.map(s))))),
    assets: (rows) => run.assets(list(rows.map((r) => make(...r.map(s))))),
    activity: (acts) => run.activity(list(acts.map(([way, who, when, amount]) => make(n(way), s(who), s(when), s(amount))))),
    sheet: (lines, sentence, digestLength, busy, said) => run.sheet(list(lines.map((l) => make(...l.map(s)))), s(sentence), n(digestLength), n(busy), s(said)),
    setupbox: (gate, said) => run.setupbox(n(gate), s(said)),
    // ---- the screens: which one is open is the model's to say (0 home, 1 send, 2 approval, 3 receive)
    nextscreen: (screen, event, quoted) => Number(run.nextscreen(n(screen), n(event), n(quoted))),
    walletbar: (tag) => run.walletbar(s(tag)),
    pagetop: (title) => run.pagetop(s(title)),
    homehead: (total) => run.homehead(s(total)),
    sendform: (f) => run.sendform(s(f.to), n(f.chosen), s(f.chosenId), s(f.amount), choices(f.options), list(f.people.map(s)), s(f.said), n(f.units), n(f.held), n(f.toLength), n(f.busy)),
    receivebox: (r) => run.receivebox(n(r.chosen), s(r.chosenId), choices(r.options), choices(r.nets), n(r.netChosen), s(r.netId), s(r.address), s(r.note), n(r.side), s(r.box), s(r.dots), s(r.blank)),
    restorebox: (r) => run.restorebox(s(r.typed), n(r.count), s(r.counted), s(r.said), n(r.busy), n(r.test ? 1 : 0)),
    /** May Restore be pressed: twelve or twenty-four words, and nothing being asked of the device. */
    restorable: (count, busy) => run.restorable(n(count), n(busy)) === 1n,
    homefoot: (gate, earns, bridges) => run.homefoot(n(gate), n(earns ? 1 : 0), n(bridges ? 1 : 0)),
    loanbox: (l) => run.loanbox(s(l.owed), s(l.room), s(l.safety), s(l.amount), s(l.said), n(l.units), n(l.held), n(l.owedUnits), n(l.roomUnits), n(l.busy)),
    /** May this much be borrowed: something, and no more than half of what Aave would allow. */
    borrowable: (units, room) => run.borrowable(n(units), n(room)) === 1n,
    /** May this much be repaid: something, no more than is owed and no more than is held. */
    repayable: (owed, units, held) => run.repayable(n(owed), n(units), n(held)) === 1n,
    forgetbox: (show, line) => run.forgetbox(n(show ? 1 : 0), s(line)),
    signbox: (g) => run.signbox(s(g.typed), n(g.length), s(g.address), s(g.signature), n(g.signature ? 1 : 0), s(g.said), n(g.busy)),
    /** May this message be signed: not empty, not over 1000 letters, and nothing already being asked of the device. */
    signable: (length, busy) => run.signable(n(length), n(busy)) === 1n,
    bridgebox: (b) => run.bridgebox(s(b.have), s(b.goes), s(b.amount), s(b.said), n(b.units), n(b.held), n(b.busy)),
    /** Does enough arrive: no more than was sent, and no less than it by more than the slack. */
    arrives: (units, least, slack) => run.arrives(n(units), n(least), n(slack)) === 1n,
    earnbox: (e) => run.earnbox(s(e.lent), s(e.have), s(e.amount), s(e.said), n(e.units), n(e.held), n(e.lentUnits), n(e.busy)),
    /** May this much be taken back: something, and no more than is lent. */
    takeback: (lent, units) => run.takeback(n(lent), n(units)) === 1n,
    wordsbox: (words, said, busy) => run.wordsbox(list(words.map(s)), s(said), n(busy)),
    keepbox: (k) => run.keepbox(n(k.show), s(k.name), n(k.fits ? 1 : 0), n(k.known ? 1 : 0), s(k.said)),
    /** May this address be saved under this name: a name, an address that fits its network, and not saved already. */
    savable: (nameLength, fits, known) => run.savable(n(nameLength), n(fits ? 1 : 0), n(known ? 1 : 0)) === 1n,
    approvable: (digestLength, busy) => run.approvable(n(digestLength), n(busy)) === 1n,
    /** May the signer sign for this network? Only a test network, unless main networks were turned on. */
    permits: (isMain, isTest) => run.permits(n(isMain ? 1 : 0), n(isTest ? 1 : 0)) === 1n,
    /** Is a network offered for sending: balance read, sending built, and the address is that network's kind. */
    offers: (seen, sends, fits) => run.offers(n(seen ? 1 : 0), n(sends ? 1 : 0), n(fits ? 1 : 0)) === 1n,
    /** Is a token believed: only when the network's own answer gives the listed symbol and the listed decimals. */
    trusts: (sameSymbol, sameDecimals) => run.trusts(n(sameSymbol ? 1 : 0), n(sameDecimals ? 1 : 0)) === 1n,
    /** Can this be paid: a token needs its amount held and the network's coin for the fee; a coin needs amount plus fee. */
    affords: (isToken, held, units, coin, fee) => run.affords(n(isToken ? 1 : 0), n(held), n(units), n(coin), n(fee)) === 1n,
    /** Is the fee no more than what the person was shown? */
    within: (fee, ceiling) => run.within(n(fee), n(ceiling)) === 1n,
    /** 0 no wallet possible (no device check, or no Hologram login), 1 may set one up, 2 has one. */
    gate: (device, login, has) => Number(run.gate(n(device ? 1 : 0), n(login ? 1 : 0), n(has ? 1 : 0))),
    /** 0 neither, 1 the first, 2 the second: the model's choice between two networks. */
    cheaper: (hasFirst, feeFirst, hasSecond, feeSecond) => Number(run.cheaper(n(hasFirst), n(feeFirst), n(hasSecond), n(feeSecond))),
  };
}
