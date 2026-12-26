// wallet.mjs: the Wallet page. With no wallet on this device it shows SAMPLE DATA (./shelf.json, made-up balances).
// Once the person signed in to Hologram has made a wallet here, it shows that wallet on TEST NETWORKS (networks.json).
// It draws three states chosen by the address fragment:
//   #card            the home page's card, 318 x 238: total and the top three assets
//   #shelf           the full view: total, Send, Receive, assets, activity
//   #open=<asset id> the full view with Receive open on that asset
// It tells its parent when the full view opens and closes (event 13, argument 1 and 0) and closes on event 4.
// This page keeps no key. The secret rests sealed in lib/vault.mjs, opens only on the person's own fingerprint or face
// with their Prism ID passkey (the one login for all of Hologram), and is used only inside lib/signer.worker.js.
// See ../../DESIGN.md.
import { loadModel, kappa } from "./lib/model.mjs";
import * as vault from "./lib/vault.mjs";
import { call as signerCall } from "./lib/signer.mjs";
import { makeHost } from "./lib/host.mjs";
import * as book from "./lib/book.mjs";
import qrcode from "./vendor/qr.mjs";
import { createRenderer } from "../render.mjs";   // the home page's fixed renderer: it draws a tree the model returns and nothing else
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const framed = window.parent !== window;
const tell = (argument) => { if (framed) try { window.parent.postMessage({ hologram: 1, event: 13, argument, text: "" }, location.origin); } catch {} };

// ---- money, in whole numbers only: units are the asset's smallest unit, cents the currency's
const cents = (text) => { const [a, b = ""] = String(text).split("."); return BigInt(a || "0") * 100n + BigInt((b + "00").slice(0, 2)); };
const worth = (units, asset) => (BigInt(units) * cents(asset.price)) / 10n ** BigInt(asset.decimals);
const group = (digits) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const money = (c, sign = "$") => `${sign}${group(String(c / 100n))}.${String(c % 100n).padStart(2, "0")}`;
const amount = (units, asset, most = 6) => {
  const d = BigInt(asset.decimals), u = BigInt(units), whole = u / 10n ** d;
  let part = String(u % 10n ** d).padStart(asset.decimals, "0").slice(0, most).replace(/0+$/, "");
  if (asset.id === "usdt" && part.length < 2) part = (part + "00").slice(0, 2);   // money reads with two places; smaller parts are kept, never cut
  return `${group(String(whole))}${part ? "." + part : ""} ${asset.symbol}`;
};
const toUnits = (text, asset) => {
  // Read strictly. A comma is refused, because "1,000" means a thousand to one person and one to another; digits the
  // asset cannot hold are refused, never dropped. The answer is { units } or { why } in plain words.
  const t = String(text).trim(); if (!t) return { why: "" };
  if (t.includes(",")) return { why: "Write the amount with a dot, like 1.5" };
  const m = /^(\d*)(?:\.(\d*))?$/.exec(t); if (!m || (!m[1] && !m[2])) return { why: "Write the amount in digits, like 1.5" };
  if (m[1].replace(/^0+/, "").length > 12) return { why: "That is more than this wallet can hold." };
  if ((m[2] ?? "").length > asset.decimals) return { why: `${asset.symbol} has at most ${asset.decimals} decimal places.` };
  return { units: BigInt(m[1] || "0") * 10n ** BigInt(asset.decimals) + BigInt((m[2] ?? "").padEnd(asset.decimals, "0") || "0") };
};
// An address, until the built wallet checks each network's own form: letters, digits, colon, dash and underscore
// only, 12 to 128 long. So no space, no markup, no hidden or direction-changing character gets through.
const ADDRESS = /^[A-Za-z0-9:_-]{12,128}$/;
const short = (a) => (a.length > 22 ? `${a.slice(0, 10)}…${a.slice(-6)}` : a);

let shelf = null, request = null, host = null;
const U = (h) => BigInt(h.units ?? 0);   // a balance not read yet counts as nothing to spend, and is said so in words
const held = (asset) => asset.held.reduce((n, h) => n + U(h), 0n);
const unread = (asset) => asset.held.every((h) => h.units == null);
const tag = () => (shelf.sample ? "Sample data" : shelf.test ? "Test network" : "");
const assetOf = (id) => shelf.assets.find((a) => a.id === id);
const ranked = () => shelf.assets.map((a) => ({ a, units: held(a), value: worth(held(a), a) })).sort((x, y) => (y.value > x.value ? 1 : y.value < x.value ? -1 : 0));
const total = () => ranked().reduce((n, r) => n + r.value, 0n);

// ---- drawing. What is on screen is a tree the model returns (models/wallet/src/Model.lex.tex: card, assets, activity,
// sheet, setupbox, walletbar, homehead, pagetop, sendform, receivebox), drawn by the shared renderer. Which screen is
// open is the model's too (nextscreen). This file gives the model the words and numbers and hears its events.
const views = {};
const drawn = (id, tree) => { (views[id] ??= createRenderer($(id), { hosts: [], media: {}, fragment: true, scope: `w${id}`, onEvent })).render(tree); };
const holding = (r, withNetworks) => [r.a.id, r.a.symbol.slice(0, 1), r.a.name, unread(r.a) ? "Balance not read yet" : withNetworks && r.a.held.length > 1 ? `${amount(r.units, r.a)} · ${r.a.held.length} networks` : amount(r.units, r.a), money(r.value)];
// What the drawn tree can ask. Events 100 to 119 are the model's own steps; 120 and up are the page's, about what is on screen.
function onEvent(event, argument, text = "") {
  if (document.body.dataset.state !== "full" && event !== 108) return;   // the small card is looked at, not pressed
  if (event === 120) { const r = ranked()[argument]; if (r) receive(r.a.id); }
  else if (event === 104) approve();
  else if (event === 108) setup();
  else if (event === 103) review();
  else if (event === 121) { form.to = text; check(); }
  else if (event === 122) { const p = shelf.people[argument]; if (p) { form.to = p.name; check(); } }
  else if (event === 123) { if (assetOf(text)) { form.what = text; check(); } }
  else if (event === 124) { form.amount = text; check(); }
  else if (event === 125) { if (assetOf(text)) receive(text); }
  else if (event === 126) copy();
  else if (event === 127) { keep.name = text; drawKeep(); }
  else if (event === 128) saveContact();
  else if (event === 129) { if (into.id) receive(into.id, text); }
  else if (event === 107) reveal();
  else if (event === 135) { shown = []; wordsSaid = ""; drawWords(); go(135); }
  else if (event === 136) { shown = []; wordsSaid = ""; drawWords(); }
  else if (event === 130) { form = { to: "", amount: "", what: assetOf(form.what) ? form.what : ranked()[0].a.id, busy: 0, said: "" }; check(); go(130); }
  else if (event === 131) receive(null);
  else if (event === 132) go(screen === 2 && request?.act ? (request.act === "bridge" ? 138 : 137) : 132);   // back from checking a loan or a bridge returns to where it was asked
  else if (event === 138) openBridge();
  else if (event === 148) forget();
  else if (event === 139) { signForm = { typed: "", said: "", busy: 0, signature: "" }; drawSign(); go(139); }
  else if (event === 149) { signForm.typed = text; signForm.signature = ""; signForm.said = ""; drawSign(); }
  else if (event === 150) signMessage();
  else if (event === 151) copySigned();
  else if (event === 146) { bridgeForm.amount = text; bridgeForm.said = ""; drawBridge(); }
  else if (event === 147) bridgeAct();
  else if (event === 137) openEarn();
  else if (event === 143) { restoreForm = { typed: "", said: "", busy: 0 }; drawRestore(); go(143); }
  else if (event === 144) { restoreForm.typed = text; restoreForm.said = ""; drawRestore(); }
  else if (event === 145) restore();
  else if (event === 140) { earnForm.amount = text; earnForm.said = ""; drawEarn(); }
  else if (event === 141) earnAct("lend");
  else if (event === 152) { loanForm.amount = text; loanForm.said = ""; drawLoan(); }
  else if (event === 153) loanAct("borrow");
  else if (event === 154) loanAct("repay");
  else if (event === 142) earnAct("takeback");
  else if (event === 134) close();
}
function drawCard() {
  const card = $("card"); card.hidden = false; document.body.dataset.state = "card";
  drawn("card", model.card(money(total()), tag(), ranked().slice(0, 3).map((r) => holding(r, false))));
}

// The screens. The model says which one is open after each move (0 home, 1 send, 2 approval, 3 receive); this shows it.
const SCREENS = ["home", "send", "confirm", "receive", "words", "earn", "restore", "bridge", "sign"];
let screen = 0;
function go(event, quoted = 0) {
  const before = screen; screen = model.nextscreen(screen, event, quoted);
  if (screen !== 4 && shown.length) { shown = []; drawWords(); }
  if (screen !== 8 && (signForm.typed || signForm.signature)) { signForm = { typed: "", said: "", busy: 0, signature: "" }; drawSign(); }
  if (screen !== 6 && restoreForm.typed) { restoreForm = { typed: "", said: "", busy: 0 }; drawRestore(); }   // typed words leave with the screen too   // the words leave the screen when the person does
  SCREENS.forEach((id, i) => { $(id).hidden = i !== screen; });
  if (screen !== before) $(SCREENS[screen]).querySelector("input, select")?.focus({ preventScroll: true });
}
const options = () => ranked().map((r) => [r.a.id, `${r.a.name} (${r.a.symbol})`]);
const place = (id) => Math.max(0, ranked().findIndex((r) => r.a.id === id));

function drawFull() {
  $("full").hidden = false; document.body.dataset.state = "full";
  drawn("bar", model.walletbar(tag())); drawn("head", model.homehead(money(total()))); drawn("confirmTop", model.pagetop("Check and approve"));
  $("activityTitle").hidden = !shelf.activity.length; drawn("foot", model.homefoot(host ? 2 : 0, Boolean(host && networks?.networks.some((n) => n.earn)), Boolean(host && networks?.networks.some((n) => n.bridge))));
  drawn("assets", model.assets(ranked().map((r) => holding(r, true))));
  drawn("activity", model.activity(shelf.activity.map((x) => [x.way === "in" ? 1 : 0, short(x.who), x.when, `${x.way === "in" ? "+" : "−"}${amount(x.units, assetOf(x.asset))}`])));
}

// ---- Send. The person names who and how much; the network is the wallet's work, never the person's.
// Every decision here is the model's (models/wallet/src/Model.lex.tex): which network (`cheaper`), whether Review may
// be pressed (`reviewable`), and what is asked of the device and when (`step`, `wants`). This file reads what was
// typed, tells the model, and answers the model's requests. It decides nothing about money.
const FORM = { evm: /^0x[0-9a-fA-F]{40}$/, tron: /^T[1-9A-HJ-NP-Za-km-z]{33}$/, solana: /^[1-9A-HJ-NP-Za-km-z]{32,44}$/, btc: /^(tb1[02-9ac-hj-np-z]{39,59}|[mn2][1-9A-HJ-NP-Za-km-z]{25,34})$/, ton: /^[EUk0][Qf][A-Za-z0-9_-]{46}$/ };   // how each network writes an address; the signer checks it fully
let form = { to: "", amount: "", what: "", busy: 0, said: "" };   // what the person has typed; the model draws it back
let model = null;   // set at start, after its code's bytes are checked; with no model there is no Send
const feeOf = (h) => cents(shelf.fees[h.network] ?? "0");
function route(asset, to) {
  const byName = shelf.people.find((p) => p.name.toLowerCase() === to.toLowerCase());
  if (!byName && !ADDRESS.test(to)) return null;

  // a pasted address that is already in the address book is shown with its person's name, on its own network
  const byAddress = byName ? null : shelf.people.find((p) => p.addresses.some((x) => x.address === to));
  let best = null;   // one candidate for each network the asset is held on; the model picks between two at a time
  for (const h of asset.held) {
    if (host && !model.offers(h.units != null, h.sends, Boolean(FORM[h.kind]?.test(to)))) continue;   // the model's rule: read, sendable, and this network's kind of address
    const there = byName ? byName.addresses.find((x) => x.network === h.network) : byAddress ? byAddress.addresses.find((x) => x.network === h.network && x.address === to) : { address: to };
    const candidate = there ? { h, address: there.address, name: (byName ?? byAddress)?.name ?? null } : null;
    if (model.cheaper(best ? 1 : 0, best ? feeOf(best.h) : 0n, candidate ? 1 : 0, candidate ? feeOf(h) : 0n) === 2) best = candidate;
  }
  return best;
}
function check() {
  const asset = assetOf(form.what) ?? ranked()[0].a, to = form.to.trim(), typed = toUnits(form.amount, asset), units = typed.units ?? null, way = to && model ? route(asset, to) : null;
  const held = way ? U(way.h) : 0n, typedAnAddress = to.length >= 12 && !/\s/.test(to);
  // what is on the form, told to the model; each of these throws away any quote and approval the model held
  model.send(100, shelf.assets.indexOf(asset)); model.send(110, held); model.send(101, 0, way ? way.address : ""); model.send(102, units ?? 0n);
  let said = "";
  if (to && !way && host && unread(asset)) said = `${asset.name} can't be read right now. Nothing can be sent.`;
  else if (to && !way && host && asset.held.every((h) => !h.sends)) said = `Sending ${asset.name} comes next. You can receive it now.`;
  else if (to && !way && host && ADDRESS.test(to)) said = `That isn't ${/^[aeiou]/i.test(asset.held[0].network) ? "an" : "a"} ${asset.held[0].network} address.`;
  else if (to && !way) said = typedAnAddress && !ADDRESS.test(to) ? "That doesn't look like an address." : `No way to send ${asset.name} to ${to.length > 24 ? short(to) : to} yet.`;
  else if (typed.why) said = typed.why;
  else if (units != null && way && units > held) said = `You have ${amount(way.h.units, asset)} to send this way.`;
  else if (units != null && units > 0n) said = shelf.test ? "Test money: it has no value." : worth(units, asset) === 0n ? "Less than $0.01" : `About ${money(worth(units, asset))}`;
  const ok = model.reviewable(units ?? 0n, held, way ? way.address.length : 0);
  request = ok ? { asset, units, way, fee: feeOf(way.h) } : null;
  form.said = said; form.what = asset.id; form.facts = { units: units ?? 0n, held, toLength: way ? way.address.length : 0 };
  drawSend(); drawForget();
}
// A saved person can be removed: when their name is in "To", one line and one button under the form.
const named = () => (host ? mine.people.find((p) => p.name.toLowerCase() === form.to.trim().toLowerCase()) : null);
const drawForget = () => { const p = named(); drawn("forget", model.forgetbox(Boolean(p), p ? `${p.name} is in your address book.` : "")); };
async function forget() { const p = named(); if (!p) return; try { mine = await book.forget(p.name); shelf.people = mine.people; form.to = ""; } catch { /* still there; nothing is shown as removed */ } check(); refresh(); }
// Sign a message: the person's own words, signed with the wallet's Ethereum key after a touch for exactly those words.
// Whether Sign can be pressed is the model's (`signable`). The signature is shown once and leaves with the screen.
let signForm = { typed: "", said: "", busy: 0, signature: "" };
const evmAddress = () => shelf.assets.flatMap((a) => a.held).find((h) => h.kind === "evm")?.address ?? "";
const drawSign = () => drawn("signBox", model.signbox({ typed: signForm.typed, length: signForm.typed.trim() ? signForm.typed.length : 0, address: evmAddress() ? `Signs as ${evmAddress()}` : "", signature: signForm.signature, said: signForm.said, busy: signForm.busy }));
async function signMessage() {
  if (!host || !model.signable(signForm.typed.trim() ? signForm.typed.length : 0, signForm.busy)) return;
  signForm.busy = 1; signForm.said = "Waiting for your fingerprint or face…"; drawSign(); const asked = signForm.typed;
  try { const got = await host.message(asked); if (signForm.typed === asked) { signForm.signature = String(got.signature); signForm.said = "Signed. Nothing was sent anywhere."; } }
  catch (error) { signForm.said = sayWhy(vault.codeOf(error)).replace(" Nothing was sent.", ""); }
  signForm.busy = 0; drawSign();
}
async function copySigned() { try { await navigator.clipboard.writeText(signForm.signature); signForm.said = "Copied."; } catch { signForm.said = "Couldn't copy. Select the signature instead."; } drawSign(); }
// The form is the model's: the fields, the names to pick, the line under them, and Review, which the model leaves
// pressable only when the amount is held and there is someone to send to (its own rule, `reviewable`).
const drawSend = () => drawn("form", model.sendform({ to: form.to, chosen: place(form.what), chosenId: form.what, amount: form.amount, options: options(), people: shelf.people.map((p) => p.name), said: form.said, busy: form.busy, ...form.facts }));
// ---- the host's side of the model's requests (kinds 22 quote, 23 sign). Today a stand-in: it quotes from the sample
// shelf and signs nothing. The built signer takes this function's place and nothing else changes.
const addressOf = (text) => kappa(new TextEncoder().encode(text));
// The answer to a transfer is handed back as { id }, so it belongs to that approval alone; the model keeps the last one's name.
const refused = (error) => { model.send(84, 0, vault.codeOf(error)); model.send(81); };
async function answer(w) {
  if (host) {   // a real wallet: the signer writes the record and the sentence; the person's touch releases the secret for that record only
    if (w.kind === 22 && request) {
      try { const q = await host.quote({ asset: request.asset, net: request.way.h.net, from: request.way.h.address, to: request.way.address, units: request.units, act: request.act ?? null });
        request.quoted = q; model.send(85, 0n, q.digest); model.send(86, 0, q.words); model.send(80); } catch (error) { request.quoted = null; refused(error); }
    } else if (w.kind === 23) {
      try { const id = await host.send(request?.quoted, w.a); model.send(80, 0, id); return { id }; } catch (error) { refused(error); }
    } else if (w.kind === 20) {
      try { await host.setup(); model.send(80); } catch (error) { refused(error); }
    } else if (w.kind === 25) {
      try { const got = await host.words(); shown = String(got.words).split(" "); model.send(80); } catch (error) { shown = []; refused(error); }
    } else { model.send(84, 0, "host.unknown"); model.send(81); }
    return;
  }
  if (w.kind === 20) {   // no wallet yet: make one, with the person's Hologram passkey
    try { await setupHost().setup(pendingWords); model.send(80); } catch (error) { refused(error); }
    return;
  }
  if (w.kind === 22 && request) {   // quote: what exactly would be signed, named by its address, and said in the signer's own words
    const { asset, units, way, fee } = request;
    request.record = JSON.stringify({ profile: "hologram/wallet-request/1", asset: asset.id, network: way.h.network, units: String(units), to: way.address, feeCents: String(fee) });
    request.digest = addressOf(request.record);
    model.send(85, fee, request.digest); model.send(86, 0, `Send ${amount(units, asset, asset.decimals)} to ${way.address} on ${way.h.network}. Fee: ${fee === 0n ? "none" : money(fee)}.`); model.send(80);
  } else if (w.kind === 23) {   // sign: only what was quoted. The address the model hands over must be the quote's, and the record must still hash to it.
    if (!request?.record || w.a !== request.digest || addressOf(request.record) !== w.a) { model.send(84, 0, "wallet.changed"); model.send(81); return; }
    model.send(84, 0, shelf.sample ? "wallet.sample" : "wallet.nosigner"); model.send(81);   // no signer yet: a refusal, said the model's way
  } else { model.send(84, 0, "host.unknown"); model.send(81); }
}
const SAID = { "wallet.unknown": "We can't tell whether this was sent. Wait a few minutes and check your balance before sending again.", "wallet.cancelled": "Cancelled. Nothing was sent.", "wallet.changed": "This changed after you checked it. Nothing was sent.", "wallet.fee": "Not enough to cover the network fee.",
  "wallet.signin": "Sign in to Hologram first.", "wallet.noprf": "This device's passkey can't lock a wallet.", "wallet.nodevice": "This browser can't lock a wallet with your fingerprint or face.",
  "wallet.address": "That doesn't look like an address.", "wallet.words": "Those aren't valid recovery words. Check the spelling and the order.", "wallet.exists": "This device already has your wallet.", "wallet.token": "This token isn't one the wallet knows. Nothing was sent.", "wallet.message": "That message can't be signed.", "wallet.borrow": "Aave won't lend that much right now. Nothing was sent.", "wallet.bridge": "The bridge would deliver less than it should. Nothing was sent.", "wallet.bridgefee": "The bridge is charging more than this wallet allows. Nothing was sent.", "wallet.mainnet": "This wallet only uses test networks for now.", "network.down": "The network can't be reached right now. Nothing was sent.", "network.busy": "The network is busy. Try again in a moment. Nothing was sent.",
  "network.other": "The network answered as a different one. Nothing was sent.", "network.refused": "The network refused this. Nothing was sent.", "wallet.sample": "Sample: nothing was sent. Set up your wallet to send." };
const sayWhy = (why) => SAID[why] ?? "That didn't work. Nothing was sent.";
async function review() {
  if (!request) return;
  const loan = request.act === "borrow" || request.act === "repay";
  const f = request.act === "bridge" ? bridgeForm : loan ? loanForm : request.act ? earnForm : form, redraw = request.act === "bridge" ? drawBridge : loan ? drawLoan : request.act ? drawEarn : drawSend;   // the same check and approval serve a transfer and a loan
  if (f.busy) return;
  f.busy = 1; redraw(); for (const w of model.send(103)) await answer(w);
  const s = model.state; f.busy = 0; if (!s.digest) { f.said = sayWhy(s.why); redraw(); return; }   // no quote, no sheet
  redraw();
  const { asset, units, way, fee } = request;
  sheet = { busy: 0, said: "", lines: [
    [request.act === "bridge" ? "Bridge" : request.act === "borrow" ? "Borrow" : request.act === "repay" ? "Repay" : request.act === "lend" ? "Lend" : request.act === "takeback" ? "Take back" : "Send", amount(units, asset, asset.decimals), shelf.test ? "Test money: no value" : worth(units, asset) === 0n ? "Less than $0.01" : `About ${money(worth(units, asset))}`],
    request.act === "bridge" ? ["To", way.name, `Your own address there, as ${bridgeIs?.arrives ?? "USDT0"}`] : request.act === "borrow" ? ["From", way.name, "You owe it back with interest"] : request.act === "repay" ? ["To", way.name, "Pays down your loan"] : request.act ? ["With", way.name, "Held by Aave while lent"] : ["To", way.name ?? short(way.address), way.name ? short(way.address) : "Not in your address book"],
    ["Fee", request.quoted ? `At most ${amount(request.quoted.most, { decimals: request.quoted.feeDecimals, symbol: request.quoted.feeSymbol, id: "" }, 8)}` : fee === 0n ? "None" : money(fee), `On ${way.h.network}`],
    ["Arrives", request.act === "bridge" ? "In a few minutes" : "In about a minute", request.act === "bridge" ? "The other network confirms it" : ""]] };
  keep = { show: 0, name: "", said: "" }; drawKeep(); drawSheet(); go(133, s.digest.length);
}
// The sheet is the model's: its lines, the signer's own sentence whole, and Approve, which the model leaves pressable
// only while there is a quote and nothing is being asked of the device.
let sheet = { busy: 0, said: "", lines: [] };
const drawSheet = () => { const s = model.state; drawn("sheet", model.sheet(sheet.lines, s.words, s.digest.length, sheet.busy, sheet.said)); };
async function approve() {
  if (sheet.busy) return;
  sheet.busy = 1; sheet.said = host ? "Waiting for your fingerprint or face…" : ""; drawSheet();
  let sent; for (const w of model.send(104)) sent = await answer(w);
  const s = model.state;
  sheet.busy = 0; sheet.said = sent ? "Sent." : sayWhy(s.why); drawSheet();
  if (sent && host && request) {
    const { asset, units, way } = request;
    try { mine = await book.sent({ way: request.act === "takeback" || request.act === "borrow" ? "in" : "out", asset: asset.id, units, to: request.act ? way.name : way.address, network: way.h.network, id: sent.id }); } catch { /* the transfer is sent whether or not it could be noted */ }
    keep = { show: way.name ? 0 : 1, name: "", said: "", network: way.h.network, address: way.address }; drawKeep();
    if (request.act && request.act !== "bridge") readEarn();
  }
  refresh();   // also when it is not known whether it was sent: the person is told to look at the balance
}
// After a transfer to an address the person has not named, they may name it. Whether Save can be pressed is the model's rule (`savable`).
let keep = { show: 0, name: "", said: "" };
const keepFacts = () => ({ fits: Boolean(keep.address), known: Boolean(keep.address) && book.knows(mine, keep.network, keep.address) });
const drawKeep = () => drawn("keep", model.keepbox({ show: keep.show, name: keep.name, said: keep.said, ...keepFacts() }));
async function saveContact() {
  const f = keepFacts(); if (!keep.show || !model.savable(keep.name.trim().length, f.fits, f.known)) return;
  try { mine = await book.keep(keep.name, keep.network, keep.address); keep = { show: 0, name: "", said: "Saved." }; shelf.people = mine.people; } catch { keep.said = "Couldn't save that."; }
  drawKeep(); refresh();
}
// Restore: the person types the recovery words of a wallet they already have; one touch seals that wallet on this
// device. The words are checked by the signer, kept nowhere, and cleared when the screen is left.
let restoreForm = { typed: "", said: "", busy: 0 }, pendingWords = null;
const wordCount = () => restoreForm.typed.trim().split(/\s+/).filter(Boolean).length;
const drawRestore = () => { const c = wordCount(); drawn("restoreBox", model.restorebox({ typed: restoreForm.typed, count: c, counted: c === 1 ? "1 word" : `${c} words`, said: restoreForm.said, busy: restoreForm.busy, test: networks?.mode !== "main" })); };
async function restore() {
  if (!model || !networks || host || !model.restorable(wordCount(), restoreForm.busy)) return;
  restoreForm.busy = 1; restoreForm.said = "Waiting for your fingerprint or face…"; drawRestore();
  pendingWords = restoreForm.typed; let asked = false;
  try { for (const w of model.send(108)) { asked = true; await answer(w); } } finally { pendingWords = null; }
  const s = model.state;
  if (!asked || s.why) { restoreForm.busy = 0; restoreForm.said = (s.why ? sayWhy(s.why) : "That didn't work.").replace(" Nothing was sent.", ""); drawRestore(); return; }
  restoreForm = { typed: "", said: "", busy: 0 }; drawRestore();
  host = setupHost(); await refresh(); $("setupBox").hidden = true; go(134);
}
// Earn: lend the wallet's USDT to Aave and take it back. What is lent is read from the network; whether Lend or Take
// back can be pressed is the model's (`reviewable`, `takeback`); the check and the approval are the same as a transfer's.
let earnIs = null, earnForm = { amount: "", said: "", busy: 0 };
function drawEarn() {
  const asset = earnIs && assetOf(earnIs.asset), h = asset?.held.find((x) => x.net === earnIs.net), typed = asset ? toUnits(earnForm.amount, asset) : {};
  drawn("earnBox", model.earnbox({ lent: asset ? amount(earnIs.lent, asset) : "Not read", have: h && h.units != null ? amount(h.units, asset) : "Not read", amount: earnForm.amount, said: earnForm.said || typed.why || "",
    units: typed.units ?? 0n, held: h ? U(h) : 0n, lentUnits: earnIs ? BigInt(earnIs.lent) : 0n, busy: earnForm.busy }));
}
async function readEarn() { try { earnIs = await host.earn(); } catch { earnIs = null; earnForm.said = "Lending can't be read right now."; } drawEarn(); drawLoan(); }
// Borrow and repay, on the Earn screen under lending. What is owed and what may be borrowed are read from the pool;
// whether Borrow or Repay can be pressed is the model's (`borrowable`: at most half of what Aave allows; `repayable`).
let loanForm = { amount: "", said: "", busy: 0 };
const safetyOf = (e) => { if (!e || BigInt(e.debt) === 0n) return "No loan"; const h = Number(BigInt(e.health) / 10n ** 14n) / 10000; return `${h.toFixed(2)}. Below 1.00 Aave sells`; };
function drawLoan() {
  if (!earnIs?.borrows) { $("loanBox").hidden = true; return; } $("loanBox").hidden = false;
  const asset = assetOf(earnIs.asset), h = asset?.held.find((x) => x.net === earnIs.net), typed = asset ? toUnits(loanForm.amount, asset) : {}, room = BigInt(earnIs.room) / 2n;
  drawn("loanBox", model.loanbox({ owed: asset ? amount(earnIs.owed, asset) : "Not read", room: asset ? amount(room, asset) : "Not read", safety: safetyOf(earnIs), amount: loanForm.amount, said: loanForm.said || typed.why || "",
    units: typed.units ?? 0n, held: h ? U(h) : 0n, owedUnits: BigInt(earnIs.owed), roomUnits: BigInt(earnIs.room), busy: loanForm.busy }));
}
async function loanAct(act) {
  const asset = earnIs && assetOf(earnIs.asset), h = asset?.held.find((x) => x.net === earnIs.net), units = asset ? toUnits(loanForm.amount, asset).units : null; if (!h || units == null || loanForm.busy) return;
  if (act === "borrow" ? !model.borrowable(units, BigInt(earnIs.room)) : !model.repayable(BigInt(earnIs.owed), units, U(h))) return;
  request = { asset, units, way: { h, address: h.address, name: earnIs.name }, fee: 0n, act };
  model.send(100, shelf.assets.indexOf(asset)); model.send(110, act === "borrow" ? units : U(h)); model.send(101, 0, h.address); model.send(102, units);
  await review();
}
async function openEarn() { if (!host) return; loanForm = { amount: "", said: "", busy: 0 }; earnForm = { amount: "", said: earnIs ? "" : "Reading…", busy: 0 }; drawEarn(); go(137); await readEarn(); if (earnIs && earnForm.said === "Reading…") { earnForm.said = ""; drawEarn(); } }
async function earnAct(act) {
  const asset = earnIs && assetOf(earnIs.asset), h = asset?.held.find((x) => x.net === earnIs.net), units = asset ? toUnits(earnForm.amount, asset).units : null; if (!h || units == null || earnForm.busy) return;
  const held = act === "lend" ? U(h) : BigInt(earnIs.lent);
  request = { asset, units, way: { h, address: h.address, name: earnIs.name }, fee: 0n, act };
  model.send(100, shelf.assets.indexOf(asset)); model.send(110, held); model.send(101, 0, h.address); model.send(102, units);
  await review();
}
// Bridge: move the wallet's USDT to another network as USDT0, to the wallet's own address there. Where it goes is the
// bridge's own answer, checked by the host; whether Review can be pressed is the model's (`reviewable`); what arrives
// is judged by the model's `arrives` inside the signer; the check and the approval are the same as a transfer's.
let bridgeIs = null, bridgeForm = { amount: "", said: "", busy: 0 };
function drawBridge() {
  const asset = bridgeIs && assetOf(bridgeIs.asset), h = asset?.held.find((x) => x.net === bridgeIs.net), typed = asset ? toUnits(bridgeForm.amount, asset) : {};
  drawn("bridgeBox", model.bridgebox({ have: h && h.units != null ? `${amount(h.units, asset)} on ${h.network}` : "Not read", goes: bridgeIs ? bridgeIs.to : "Not read", amount: bridgeForm.amount, said: bridgeForm.said || typed.why || "",
    units: bridgeIs ? typed.units ?? 0n : 0n, held: h ? U(h) : 0n, busy: bridgeForm.busy }));
}
async function openBridge() {
  if (!host) return; bridgeForm = { amount: "", said: bridgeIs ? "" : "Reading…", busy: 0 }; drawBridge(); go(138);
  try { bridgeIs = await host.bridge(); if (bridgeForm.said === "Reading…") bridgeForm.said = ""; } catch { bridgeIs = null; bridgeForm.said = "The bridge can't be read right now."; } drawBridge();
}
async function bridgeAct() {
  const asset = bridgeIs && assetOf(bridgeIs.asset), h = asset?.held.find((x) => x.net === bridgeIs.net), units = asset ? toUnits(bridgeForm.amount, asset).units : null; if (!h || units == null || bridgeForm.busy) return;
  request = { asset, units, way: { h, address: h.address, name: bridgeIs.to }, fee: 0n, act: "bridge" };
  model.send(100, shelf.assets.indexOf(asset)); model.send(110, U(h)); model.send(101, 0, h.address); model.send(102, units);
  await review();
}
// The recovery words: shown after the person's own touch, held only while they are on screen, never kept.
let shown = [], wordsSaid = "", wordsBusy = 0;
const drawWords = () => drawn("wordsBox", model.wordsbox(shown, wordsSaid, wordsBusy));
async function reveal() {
  if (wordsBusy || !host) return;
  wordsBusy = 1; wordsSaid = "Waiting for your fingerprint or face…"; drawWords();
  for (const w of model.send(107)) await answer(w);
  wordsBusy = 0; wordsSaid = shown.length ? "" : sayWhy(model.state.why).replace(" Nothing was sent.", ""); drawWords();
}
addEventListener("visibilitychange", () => { if (document.hidden && shown.length) { shown = []; drawWords(); } });
// ---- a wallet of the person's own: made with one touch of their Hologram passkey, then read from the test networks
let networks = null;
const setupHost = () => makeHost({ networks, vault, signer: { call: signerCall }, kappa, rules: model });
// New numbers are drawn where they stand; the screen the person is on stays.
const day = (when) => { const d = new Date(when), now = new Date(); return d.toDateString() === now.toDateString() ? "Today" : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" }); };
async function realShelf() {
  const real = await host.shelf(); if (!real) return null;
  mine = await book.read(); real.people = mine.people;
  const ids = new Set(mine.sent.map((x) => x.id).filter(Boolean)), all = [...mine.sent, ...cameIn.filter((x) => !ids.has(x.id))].sort((x, y) => y.when - x.when);   // what this device sent, and what each network says came in
  real.activity = all.filter((x) => real.assets.some((a) => a.id === x.asset)).slice(0, 20).map((x) => ({ way: x.way === "in" ? "in" : "out", who: mine.people.find((p) => p.addresses.some((y) => y.network === x.network && y.address === x.to))?.name ?? x.to, when: day(x.when), units: x.units, asset: x.asset }));
  return real;
}
let mine = { people: [], sent: [] }, cameIn = [], asking = false;
const redraw = async () => { try { const real = await realShelf(); if (real) { shelf = real; if (location.hash === "#card") drawCard(); else drawFull(); } } catch { /* the last reading stays on screen */ } };
// Balances are drawn first; what came in is asked after and drawn when it is known.
async function refresh() { await redraw(); if (host && !asking) { asking = true; host.incoming().then(async (rows) => { const before = JSON.stringify(cameIn); cameIn = rows; if (JSON.stringify(rows) !== before) await redraw(); }, () => {}).finally(() => { asking = false; }); } }
let setupIs = { gate: 0, said: "" };
const drawSetup = () => { $("setupBox").hidden = false; drawn("setupBox", model.setupbox(setupIs.gate, setupIs.said)); };
async function setup() {
  if (!model || !networks || setupIs.gate !== 1) return;
  setupIs = { gate: 0, said: "Waiting for your fingerprint or face…" }; drawSetup();   // no second press while the device is asked
  for (const w of model.send(108)) await answer(w);
  const s = model.state;
  if (s.why) { setupIs = { gate: 1, said: sayWhy(s.why) }; drawSetup(); return; }
  host = setupHost(); await refresh(); $("setupBox").hidden = true;
}
// The code picture, as the words a tree can carry: how many squares a side, and one path through the dark ones.
function codeOf(text) {
  const q = qrcode(0, "M"); q.addData(text); q.make(); const n = q.getModuleCount();
  let dots = ""; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) dots += `M${x + 2} ${y + 2}h1v1h-1z`;
  return { side: n + 4, box: `0 0 ${n + 4} ${n + 4}`, dots };
}
let into = { id: "", address: "", note: "", nets: [], netId: "", netChosen: 0 };
const drawReceive = () => drawn("receiveBox", model.receivebox({ chosen: place(into.id), chosenId: into.id, options: options(), nets: into.nets, netChosen: into.netChosen, netId: into.netId, address: into.address, note: into.note, blank: "Sample: no code", ...(shelf.sample ? { side: 0, box: "", dots: "" } : codeOf(into.address)) }));
function receive(id, net = null) {
  const asset = assetOf(id) ?? ranked()[0].a;
  const h = asset.held.find((x) => (x.net ?? x.network) === net) ?? [...asset.held].sort((a, b) => (U(b) > U(a) ? 1 : -1))[0];
  into = { id: asset.id, address: h.address, note: `${asset.name} on ${h.network}`, nets: asset.held.length > 1 ? asset.held.map((x) => [x.net ?? x.network, x.network]) : [], netId: h.net ?? h.network, netChosen: Math.max(0, asset.held.indexOf(h)) };
  drawReceive(); go(131);
}
async function copy() {
  if (shelf.sample) into.note = "Sample address: not copied, it is not real.";
  else try { await navigator.clipboard.writeText(into.address); into.note = "Copied."; } catch { into.note = "Couldn't copy. Select the address instead."; }
  drawReceive();
}

function close() { tell(0); if (!framed) go(134); }
function state() {
  if (!shelf) return;
  const h = location.hash;
  if (h === "#card") { $("full").hidden = true; drawCard(); return; }
  $("card").hidden = true; drawFull();
  const m = /^#open=([a-z0-9-]{1,24})$/.exec(h);
  if (m && assetOf(m[1])) receive(m[1]); else go(134);
  tell(1);
}

addEventListener("hashchange", state);
addEventListener("keydown", (e) => { if (e.key === "Escape" && document.body.dataset.state === "full") close(); });
addEventListener("message", (e) => { if (e.source !== window.parent || e.origin !== location.origin) return; const m = e.data; if (m && m.hologram === 1 && m.event === 4) close(); });

try {
  const answer = await fetch(new URL("./shelf.json", import.meta.url), { credentials: "omit" });
  if (!answer.ok) throw new Error(`the wallet's shelf answered ${answer.status}`);
  const j = await answer.json();
  if (j.profile !== "hologram/shelf/1" || !Array.isArray(j.assets) || !j.assets.length) throw new Error("the wallet's shelf names no asset");
  shelf = j;
  try { const n = await fetch(new URL("./networks.json", import.meta.url), { credentials: "omit" }); networks = n.ok ? await n.json() : null; if (networks?.profile !== "hologram/wallet-networks/1") networks = null; } catch { networks = null; }
  // A wallet already made here by the signed-in person replaces the sample. No wallet: the sample stays, with one button to make one.
  model = await loadModel().catch(() => null);
  if (!model) throw new Error("the wallet's rules could not be checked");   // nothing is drawn without the model: it is what draws
  let mine = null; try { mine = networks ? await vault.held() : null; } catch { mine = null; }
  const why = networks ? await vault.able().catch(() => "wallet.nodevice") : "wallet.nodevice";
  // the model's gate: 0 no wallet possible here, 1 one may be set up, 2 there is one
  const gate = model ? model.gate(why !== "wallet.nodevice", why !== "wallet.signin" && why !== "wallet.nodevice", Boolean(mine)) : 0;
  if (gate === 2) { host = setupHost(); try { shelf = (await realShelf()) ?? shelf; } catch { /* sample stays */ } }
  else if (networks) { setupIs = { gate, said: gate === 1 ? "One touch with your Hologram login. Test networks only for now." : why === "wallet.signin" ? "Sign in to Hologram to set up your wallet. One login opens everything." : sayWhy(why) }; drawSetup(); }
  state();
} catch (error) {
  document.body.dataset.state = "failed"; const n = $("notice");
  const said = model ? "Balances are not available right now." : "The wallet can’t be shown: its rules could not be checked on this device.";
  if (location.hash === "#card") { const c = $("card"); c.hidden = false; c.append(el("p", "quiet", said)); }
  else { $("full").hidden = false; n.hidden = false; n.textContent = model ? "Balances are not available right now. Your money is safe; this page only shows it." : said; }
}
