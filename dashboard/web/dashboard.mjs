// The holohub Dashboard's host shell. It decides nothing: every screen and every change is the checked app's answer.
//
// What stays here, outside LexLean, and why:
// - loading and checking the app (the holo's own BLAKE3 identities) and running it, in worker.mjs: the runtime that runs LexLean;
// - Prism ID (shell/account.mjs): passkeys and P-256 signatures are browser APIs the page must call itself;
// - fetching records from the router, payments and storage, and posting the changes the app names: network I/O;
// - reshaping each service's JSON into the one line per record the app reads: transport framing, no decisions;
// - asking Payments' wallet frame for numbers and opening its sheets, by postMessage checked against its origin;
// - keeping this device's own settings (routing, presets) and putting the app's HTML into the page.
import * as account from "./account.mjs";
import { qr } from "./qr.mjs";

// holohub.io's look: the theme a person chose on the site (kept by the site under this name), else its default.
try {
  const theme = localStorage.getItem("hologram-hub.theme");
  if (theme === "light" || theme === "dark" || theme === "immersive") {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle("dark", theme !== "light");
  }
} catch { /* the default stays */ }

const RS = "\x1e";
const enc = new TextEncoder();
const dec = new TextDecoder();
const root = document.getElementById("app");
const worker = new Worker(new URL("./worker.mjs", import.meta.url), { type: "module" });
const waiting = new Map();
let asked = 0;
worker.onmessage = ({ data }) => { const w = waiting.get(data.id); waiting.delete(data.id); data.failed ? w.reject(new Error("unverified")) : w.resolve(data.answer); };
// The app answers the same request with the same bytes, so an answer already given is reused.
const answers = new Map();
let sources = {};
let notice = "";
// Words the person reads are named, never written here: the model draws each name in the reader's language
// (Words.lex.tex). A name may carry one value, which fills the sentence's {n}.
const say = (key, n) => `\x01${key}${n === undefined ? "" : `\x1f${n}`}\x02`;
const whyOf = (answer) => { const why = answer.slice(8); return why.startsWith("\x01") ? why : `${why.replace(/^./, (c) => c.toUpperCase())}.`; };
// The reader's language: their own choice when they made one, else the browser's.
// The reader's language: the site's shared choice ("holohub.lang"), then this page's own, kept whole (tlh, haw, fil,
// zh-Hant), then the browser's, where a region is dropped ("pt-BR" gives "pt") except for traditional Chinese.
const browserLang = () => (/^zh-(hant|tw|hk|mo)/i.test(navigator.language ?? "") ? "zh-Hant" : (navigator.language || "en").split("-")[0].toLowerCase());
const lang = () => localStorage.getItem("holohub.lang") || localStorage.getItem("holohub-lang") || browserLang();
const showLang = (dir) => { document.documentElement.lang = lang(); document.documentElement.dir = dir ?? (["ar", "he", "fa", "ur"].includes(lang()) ? "rtl" : "ltr"); };
showLang();
// A Prism ID step in progress (the app draws it): its kind, then its values, separated by 0x1f.
let flow = "";
// A guardian step that waits on another device runs on its own; Cancel stops it.
let pending = null;
let helping = null;
const stopWaiting = () => { pending?.abort(); pending = null; helping = null; };
const onItsOwn = (work, done) => {
  stopWaiting();
  pending = new AbortController();
  work(pending.signal).then(() => { notice = done; if (route().startsWith("settings/")) location.hash = "#/settings"; }, (error) => { if (error?.code !== "account.stopped") notice = reasonOf(error); })
    .finally(() => { flow = ""; pending = null; answers.clear(); draw(); });
};
const US = "\x1f";
const setFlow = (...values) => { flow = values.join(US); answers.clear(); draw(); };
// A link opened from another device (#join=…) holds a one-time secret: it leaves the address bar at once.
const joining = account.joinOf(location.hash);
if (joining) { history.replaceState(null, "", `${location.pathname}#/join`); flow = ["link", joining].join(US); }
// A new device's code opened on a trusted one (#add=…): Settings, with the code ready to add.
const adding = new URLSearchParams(location.hash.slice(1)).get("add");
if (adding) { history.replaceState(null, "", `${location.pathname}#/settings`); flow = ["add", adding].join(US); }

async function ask(text) {
  if (answers.has(text)) return answers.get(text);
  const id = ++asked;
  const answer = dec.decode(await new Promise((resolve, reject) => { waiting.set(id, { resolve, reject }); worker.postMessage({ id, request: enc.encode(text) }); }));
  if (answers.size > 40) answers.delete(answers.keys().next().value);
  answers.set(text, answer);
  return answer;
}

// One source: "1" and its lines when every record was checked, "0" and its lines when it answered unchecked, "-"
// when it did not answer. Nothing a source answers is signed yet, so nothing is marked checked here.
const part = (lines) => (lines === null ? "-" : `0\n${lines.join("\n")}${lines.length ? "\n" : ""}`);
const json = (value) => JSON.stringify(value);

async function get(url) {
  if (!url) return null;
  try {
    const r = await fetch(url, { cache: "no-store", credentials: "omit" });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

// This device's own settings, kept per Prism ID.
const keptAt = (which) => { const id = account.saved()?.prism ?? ""; return `holohub.dashboard/${id}/${which}`; };
const kept = (which) => { try { return localStorage.getItem(keptAt(which)); } catch { return null; } };
const keep = (which, body) => localStorage.setItem(keptAt(which), body);
const keptPart = (which) => { const v = kept(which); return v === null ? "-" : `0\n${v}${v.endsWith("\n") ? "" : "\n"}`; };

async function accessNow() {
  // The frame's unlock lasts until it says (15 minutes), not for as long as this page stays open.
  if (seconds(frameOpen?.until) * 1000 > Date.now()) return "1";
  if (account.unlockedHere()) return "1";
  if (!account.saved()) return (await account.support()).platform ? "n" : "x";
  return "0";
}

async function records(open) {
  if (!open) return Array(10).fill("-");
  const [usage, sites, apiKeys, answer, receipts, buckets] = await Promise.all([get(sources.usage), get(sources.sites), get(sources.keys), askWallet("hologram.wallet/1"), askWallet("hologram.receipts/1"), get(sources.buckets)]);
  const wallet = answer?.wallet ?? null;
  const siteKeys = sites ? sites.granted.map((o) => json(typeof o === "string" ? { name: new URL(o).host, origin: o, kind: "site" } : o)) : null;
  // The router's keys, in the shape OpenRouter's GET /key uses: limits in dollars, usage joined by the key's hash.
  const routerKeys = apiKeys?.data ? apiKeys.data.map((k) => json({ name: k.name || k.label, origin: k.label, kind: "key", hash: k.hash, since: k.created_at ? Math.floor(Date.parse(k.created_at) / 1000) : 0, limit: k.limit == null ? 0 : Math.round(Number(k.limit) * 1e6), disabled: k.disabled ? 1 : 0 })) : null;
  const keys = siteKeys || routerKeys ? [...(routerKeys ?? []), ...(siteKeys ?? [])] : null;
  const providers = sites ? sites.providers.map((p) => json({ name: p.name, address: p.address, models: p.models ?? "" })) : null;
  // Amounts are USDC base units (millionths of a dollar); "verified" is the wallet's own check of each provider's signed receipt.
  // Balance is what the person can spend: the wallet plus money held in open sessions with providers (Payments'
  // "available"). Deposits and refunds move money in and out of those sessions and net out there, so only
  // purchases (calls and fees) are listed.
  const walletLines = wallet ? [json({ balance: Number(wallet.available ?? wallet.balance) || 0, held: Number(wallet.held) || 0, today: Number(wallet.spentToday) || 0 }),
    ...(receipts?.receipts ?? []).filter((r) => !r.kind || r.kind === "call" || r.kind === "fee").map((r) => json({ at: seconds(r.at), amount: Number(r.amount) || 0, kind: r.kind === "fee" ? "fee" : r.paidBy, note: r.provider ?? "", by: r.by ?? "", ref: r.ref ?? "", verified: r.verified === true ? 1 : 0 }))] : null;
  // Limits have one home, the wallet, which enforces them on every payment; the Dashboard keeps no copy.
  if (usage) deliver(usage);
  const l = wallet?.limits;
  const limits = l ? `0\n${json({ per_payment: Number(l.per_payment) || 0, per_day: Number(l.per_day) || 0, ask_above: Number(l.ask_above) || 0 })}\n` : "-";
  // The devices on the person's Prism ID, as the accounts frame keeps them ({id, role, class, this}).
  // Asked only of a frame that has answered hologram.id/1, so a silent frame never slows the page.
  const devices = ((await idFrame.state())?.prism ? (await idFrame.devices())?.devices ?? [] : []).map(json);
  const services = json({ router: sites || apiKeys ? 1 : 0, pay: wallet ? 1 : 0, storage: buckets ? 1 : 0 });
  return [
    part(usage ? [...usage].sort((a, b) => (a.at ?? 0) - (b.at ?? 0)).map(usageLine) : null), part(keys), part(providers), part(walletLines), part(buckets ? buckets.map(bucketLine) : null),
    limits, keptPart("routing"), part(devices), keptPart("presets"), `0\n${services}\n`,
  ];
}

// A bucket as the router and the hub answer it (Hugging Face's shape), in the fields the app reads.
const bucketLine = (b) => json({ name: b.id ?? b.name ?? "", private: b.private ? 1 : 0, files: Number(b.totalFiles) || 0, bytes: Number(b.size) || 0, updated: b.createdAt ? Math.floor(Date.parse(b.createdAt) / 1000) || 0 : 0, kept: b.kept === "this device" ? "This device" : "holohub.io" });
// A model as GET /api/v1/models answers it (OpenRouter's shape). Prices there are dollars per token as text; "-1" means
// the provider did not say, "0" means free (this device's own model). The app gets millionths of a dollar per 1M tokens.
const perMillion = (price) => Math.round(Number(price) * 1e12);
const modelLine = (m) => {
  const p = m.pricing ?? {};
  const stated = Number(p.prompt) >= 0 && Number(p.completion) >= 0;
  const free = stated && Number(p.prompt) === 0 && Number(p.completion) === 0;
  return json({ id: m.id, name: m.name || m.id, context: Number(m.context_length) || 0, priced: stated ? 1 : 0, free: free ? 1 : 0, input: stated ? perMillion(p.prompt) : 0, output: stated ? perMillion(p.completion) : 0, here: free ? 1 : 0, find: `${m.id} ${m.name ?? ""}`.toLowerCase() });
};

// Machines run through the Hologram app's driver (globalThis.hologramMachines); a browser tab has none. Every change
// goes through the same machine tools an agent has, so the fleet kernel decides here as it does there.
let machineTools = null;
async function machines() {
  if (!globalThis.hologramMachines) return null;
  machineTools ??= (async () => {
    const [{ onDemandOf, openKernels }, { ready }, { fleetKernel }, { machineTools: tools }] = await Promise.all([import("../shell/kernel.mjs"), import("../shell/hash.mjs"), import("../shell/fleet.mjs"), import("../shell/agent-machines.mjs")]);
    const base = new URL("../shell/", import.meta.url);
    const bytes = async (path) => { const r = await fetch(new URL(path, base)); if (!r.ok) throw new Error(`${path} answered ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
    const pinned = JSON.parse(new TextDecoder().decode(await bytes("kernels/kernel.json")));
    await ready;
    const kernels = await openKernels({ holoBytes: await bytes(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytes) });
    return tools({ fleet: fleetKernel(kernels), machines: globalThis.hologramMachines });
  })();
  return machineTools;
}
async function computeParts() {
  const tools = await machines().catch(() => null);
  if (!tools) return ["-", "-"];
  const list = await tools.run("machine.list");
  const status = Array.isArray(list) ? await tools.run("cluster.status") : null;
  return [part(Array.isArray(list) ? list.map((m) => json({ id: m.id, kind: m.kind, state: m.state })) : []), part(status?.nodes ? status.nodes.map((n) => json(n)) : [])];
}
// The files of the bucket open on #/storage/<namespace>/<name>, with a link to download each.
async function bucketFiles() {
  const id = route().startsWith("storage/") ? route().slice(8).split("?")[0] : "";
  if (!id || !sources.router) return "-";
  const tree = await get(new URL(`api/buckets/${id}/tree?recursive=true`, sources.router).href);
  if (!Array.isArray(tree)) return "-";
  return part(tree.filter((f) => f.type === "file").map((f) => json({ path: f.path, size: Number(f.size) || 0, url: new URL(`buckets/${id}/resolve/main/${f.path.split("/").map(encodeURIComponent).join("/")}`, sources.router).href })));
}

// One usage record as the app reads it: its values in a fixed order, separated by tabs (Figures.lex.tex, lineAt):
// at, cost, in, out, cached, checked (1 recomputed, 2 checkable, 0 unchecked), ttft, tps, model, provider, app, key, finish, paid.
const whole = (n) => String(Math.max(0, Math.floor(Number(n) || 0)));
const word = (t) => String(t ?? "").replace(/[\t\n\r\x1e]/g, " ");
const usageLine = (u) => [whole(u.at), whole(u.cost), whole(u.in), whole(u.out), whole(u.cached), u.checked === "recomputed" || u.checked === "verified" ? "1" : u.checked === "checkable" ? "2" : "0", whole(u.ttft), whole(u.tps), word(u.model), word(u.provider), word(u.app), word(u.key), word(u.finish), word(u.paid)].join("\t");

// The wallet lives in Payments' frame on its own origin, embedded here: browsers keep a frame's storage per top-level
// site, so a wallet opened in its own tab would be a different, empty one. The Dashboard asks it for numbers; when the
// person adds funds or changes limits, the frame shows its own sheet, and the wallet decides.
let frame = null;
let walletAsked = 0;
const walletOrigin = () => new URL(sources.walletFrame).origin;
function load(src) {
  frame.ready = new Promise((resolve) => frame.addEventListener("load", resolve, { once: true }));
  frame.src = src;
}
function walletFrame() {
  if (!sources.walletFrame) return null;
  if (!frame) {
    frame = document.createElement("iframe");
    frame.title = "Your wallet";
    // The page sends no referrer anywhere; the wallet frame alone gets this page's origin (never its path), which is
    // how it knows which parent may ask it to sign.
    frame.referrerPolicy = "origin";
    // The frame unlocks with this device's passkey; a cross-origin frame may only when the page allows it.
    frame.allow = "publickey-credentials-create; publickey-credentials-get";
    // Never display:none: the frame measures its own sheet, and a frame without layout measures 0 and is never seen.
    // Closed, it is 1px tall, invisible and takes no clicks.
    const shut = () => { frame.dataset.open = ""; frame.style.visibility = "hidden"; frame.style.pointerEvents = "none"; frame.style.height = "1px"; };
    frame.shut = shut;
    frame.style.cssText = "position:fixed;z-index:50;left:50%;top:10vh;transform:translateX(-50%);width:min(460px,94vw);height:0;border:0;border-radius:14px;background:transparent";
    document.body.append(frame);
    shut();
    load(sources.walletFrame);
  }
  return frame;
}
const fromWallet = (event) => frame && event.origin === walletOrigin() && event.source === frame.contentWindow;
function askWallet(type, extra = {}, wait = 4000) {
  const f = walletFrame();
  if (!f) return Promise.resolve(null);
  const id = ++walletAsked;
  return new Promise((resolve) => {
    const done = (value) => { removeEventListener("message", on); clearTimeout(timer); resolve(value); };
    const on = (event) => { if (fromWallet(event) && event.data?.type === type && event.data.id === id) done(event.data); };
    const timer = setTimeout(() => done(null), wait);
    addEventListener("message", on);
    f.ready.then(() => f.contentWindow.postMessage({ type, id, ...extra }, walletOrigin()));
  });
}

// The device's one Prism ID lives in the accounts frame (Payments, hologram.id/1): it signs for holohub and holds the
// person's terms, and unlocks with this device's own passkey (made through its sheet the first time). A browser whose
// frame holds no Prism ID still unlocks with account.mjs.
const idFrame = {
  // A real answer is kept for the page. The frame can take seconds to start, and a frame that does not speak
  // hologram.id/1 never answers, so silence is kept only for 30 seconds, then asked again.
  state: () => {
    if (idState && (idState.answer || Date.now() - idState.at < 30000)) return idState.ask;
    const ask = askWallet("hologram.id/1", { op: "state" }, 8000);
    idState = { ask, at: Date.now(), answer: false };
    ask.then((a) => { if (a?.prism) idState.answer = true; });
    return ask;
  },
  unlock: () => askWallet("hologram.id/1", { op: "unlock" }, 120000),
  passkey: () => askWallet("hologram.id/1", { op: "passkey.create" }, 120000),
  sign: (action, payload) => askWallet("hologram.id/1", { op: "sign", action, payload }, 120000),
  devices: () => askWallet("hologram.id/1", { op: "device.list" }),
  // Linking a device: the existing device starts and confirms (its sheet shows the code), the new one joins and completes.
  linkStart: () => askWallet("hologram.id/1", { op: "link.start" }),
  linkJoin: (uri) => askWallet("hologram.id/1", { op: "link.join", uri }),
  linkConfirm: (request) => askWallet("hologram.id/1", { op: "link.confirm", request }, 120000),
  linkComplete: (response) => askWallet("hologram.id/1", { op: "link.complete", response }),
  // The other way round: the new device shows the code, the trusted device scans it; each sheet shows the six digits.
  joinStart: () => askWallet("hologram.id/1", { op: "join.start" }),
  joinAccept: (uri, record) => askWallet("hologram.id/1", { op: "join.accept", uri, record }, 120000),
  joinComplete: (response) => askWallet("hologram.id/1", { op: "join.complete", response }, 120000),
  // The frame asks the person on its own sheet before removing, and refuses this device and the last one.
  remove: (device) => askWallet("hologram.id/1", { op: "device.remove", device }, 120000),
};
// Where the two devices meet (κ-sessions): a relay topic only holders of the link's secret can derive. Both messages
// are safe on an untrusted relay. firstOf gives the first message of a kind, and fails as expired at the link's end; the live
// stream and what the relay holds every ten seconds, so a dropped stream loses nothing.
async function rendezvous(uri, signal) {
  const { Prism, bus } = await account.network();
  // A trusted device's link (prism-link:) or a new device's code (prism-join:, its payload is base64url JSON).
  const at = uri.indexOf("prism-join:");
  const offer = at < 0 ? Prism.parseLinkUri(uri) : readJson(Prism.fromBase64Url(uri.slice(at + 11)));
  const topic = await Prism.rendezvousTopic(offer.secret);
  // Nothing to bring is nothing sent.
  const send = (value) => value && bus.publish(topic, new TextEncoder().encode(json(value)));
  const firstOf = (kind) => new Promise((done, failed) => {
    const heard = (bytes) => { const m = readJson(bytes); if (m?.kind === Prism.KIND[kind]) finish(done, m); };
    const live = bus.subscribe(topic, heard);
    const poll = setInterval(() => bus.retained(topic).then((list) => list.forEach(heard), () => {}), 10_000);
    const late = setTimeout(() => finish(failed, refusal(null)), Math.max(0, offer.expires - Date.now()));
    const finish = (end, value) => { live(); clearInterval(poll); clearTimeout(late); end(value); };
    // Cancel closes the listener too: no sheet comes up afterwards for a request the person stopped waiting for.
    signal.addEventListener("abort", () => finish(failed, Object.assign(new Error(""), { code: "account.stopped" })), { once: true });
  });
  return { send, firstOf };
}
const readJson = (bytes) => { try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { return null; } };
// A frame answer that lacks what the next step needs ends the step, worded by the model like any device answer.
// The person's presence now (DSH-03): the frame's passkey, asked again rather than trusting an earlier unlock.
const presence = async () => { if (!frameOpen) return account.unlock(); frameOpen.until = must(await idFrame.unlock(), "unlocked").until; };
const refusal = (said) => Object.assign(new Error(`device:${json(said)}`), { code: "account.device" });
const must = (said, key) => { if (said?.[key]) return said; throw refusal(said); };
// The QR for a link or a code: this page's address with it in the fragment, which a browser never sends; and its end.
const qrCodeOf = (key, made) => [...qrParts(`${location.origin}${location.pathname}#${key}=${encodeURIComponent(made.uri)}`), String(seconds(made.expires))];
// One meeting of two devices: publish what this one brings, show the step, wait for the other's message, let the
// frame answer it (its sheet compares the digits), send back the response it gives, and word the outcome.
async function meetOver(uri, { send, shown, wait, answer }) {
  stopWaiting();
  pending = new AbortController();
  const meet = await rendezvous(uri, pending.signal);
  await meet.send(send);
  setFlow(...shown);
  const said = await answer(await meet.firstOf(wait));
  await meet.send(said?.response);
  notice = `device:${json(said)}`;
  setFlow("");
}
let lastWallet = "";
let frameOpen = null;   // the frame's state once it has unlocked here
// Who this page is for: the frame's Prism ID once it has unlocked here, else this browser's own.
const whoIsHere = () => (frameOpen ? { name: frameOpen.name, prism: frameOpen.prism } : account.saved());
let idState = null;
// Payments' view=pay frame draws nothing until asked; a sheet opens by message and closes itself (height 0).
const SHEETS = { card: "funds", crypto: "funds", limits: "limits" };
function openSheet(sheet) {
  const f = walletFrame();
  if (!f || !SHEETS[sheet]) return false;
  f.ready.then(() => f.contentWindow.postMessage({ type: "hologram.open/1", sheet: SHEETS[sheet] }, walletOrigin()));
  return true;
}
function closeSheet() {
  if (!frame?.dataset.open) return;
  frame.shut();
  answers.clear();
  draw();
}
addEventListener("message", (event) => {
  if (!fromWallet(event)) return;
  const { type } = event.data ?? {};
  // The frame sizes its sheet; a height of 0 means it closed.
  if (type === "hologram.frame/1") {
    const height = Math.max(0, Math.floor(Number(event.data.height) || 0));
    if (height === 0) closeSheet();
    else { frame.dataset.open = "1"; frame.style.visibility = "visible"; frame.style.pointerEvents = "auto"; frame.style.height = `${height}px`; }
  }
  // A payment changed the balance: draw again.
  // Only a real change redraws: the frame also announces after answering a read, and that must not start a loop.
  if (type === "hologram.wallet/1" && event.data.id === undefined) {
    const seen = JSON.stringify(event.data.wallet ?? event.data);
    if (seen !== lastWallet) { lastWallet = seen; answers.clear(); draw(); }
  }
  // "Add funds first" from the wallet: open Add funds here.
  if (type === "hologram.open/1") { location.hash = "#/credits"; openSheet("card"); }
  // A payment the person's terms stopped, in any tab: only the reason arrives, shown with a way to Your terms.
  if (type === "hologram.notice/1" && typeof event.data.why === "string") { notice = `terms:${event.data.why.slice(0, 300)}`; draw(); }
});
addEventListener("keydown", (event) => { if (event.key === "Escape") closeSheet(); });
addEventListener("pointerdown", (event) => { if (frame?.dataset.open && event.target !== frame) closeSheet(); });
const seconds = (at) => { const n = Number(at) || 0; return n > 1e12 ? Math.floor(n / 1000) : Math.floor(n); };

const route = () => decodeURIComponent(location.hash.replace(/^#\/?/, ""));

async function extraParts() {
  const models = await get(sources.router && new URL("api/v1/models", sources.router).href);
  const [machineList, nodes] = route().startsWith("compute") ? await computeParts() : ["-", "-"];
  return [part(models?.data ? models.data.map(modelLine) : null), machineList, nodes, await bucketFiles()];
}

async function draw() {
  const access = await accessNow();
  const me = whoIsHere();
  const kit = access === "1" && (await account.loadKit().catch(() => null)) ? "1" : "0";
  const guard = access === "1" ? await account.guardianState().catch(() => ({ guarded: false, guarding: 0 })) : { guarded: false, guarding: 0 };
  // Your details are read only when their screen is open: reading them reaches the relay.
  const mine = access === "1" && route() === "settings/details" ? await account.details().catch(() => ({})) : {};
  const parts = [route(), access, String(Math.floor(Date.now() / 60000) * 60), me?.name ?? "", me?.prism ?? "", ...(await records(access === "1")), notice, flow, kit, JSON.stringify(mine), guard.guarded ? "1" : "0", String(guard.guarding), ...(access === "1" ? await extraParts() : ["-", "-", "-", "-"]), OS, access === "1" ? keptPart("destinations") : "-", access === "1" ? keptPart("trace-status") : "-", access === "1" ? await walletLines(me?.prism) : "-", lang()];
  notice = "";
  root.innerHTML = await ask(`V${parts.join(RS)}`);
  mountTerms();
}

// Sign in with a wallet: the wallet proves which address signed a message; Entry.lex.tex decides what that allows. A
// wallet never opens the Dashboard alone: the person's fingerprint, face or PIN (their Prism ID) is always asked too.
const walletSignIn = () => import("./wallet-sign-in.mjs");
async function walletLines(prism) {
  if (!prism) return "-";
  const { links } = await walletSignIn().catch(() => ({ links: () => [] }));
  return part(links().filter((l) => l.prism === prism).map((l) => JSON.stringify({ address: l.address, at: l.at })));
}
const TEST_CHAINS = ["127.0.0.1", "localhost"].includes(location.hostname) ? "1" : "0";
async function walletEntry(form) {
  const w = await walletSignIn();
  const found = await w.wallets();
  if (!found.length) { notice = say("no_wallet_found_in_this_browser"); return; }
  let signed;
  try { signed = await w.askToSign(found[0].provider); }
  catch (error) { notice = error?.code === 4001 ? say("nothing_was_signed") : say("your_wallet_didn_t_sign_nothing"); return; }
  const me = whoIsHere();
  const hasId = me ? "1" : "0";
  const linked = me && w.linkedTo(signed.signer, me.prism) ? "1" : "0";
  const rule = (presence) => {
    const code = w.codeFacts() ?? { code: "", age: 0, used: true };
    return ask(`W${[signed.text, signed.signer, location.host, code.code, String(code.age), code.used ? "1" : "0", hasId, linked, presence, TEST_CHAINS].join(RS)}`);
  };
  let answer = await rule("0");
  if (answer.startsWith("refuse:")) { notice = whyOf(answer); return; }
  if (answer !== "passkey") { notice = say("that_didn_t_go_through"); return; }
  // The person's own presence: unlock the ID here, or make one when there is none.
  if (me) await presence();
  else await account.create(form.querySelector("[name=name]")?.value.trim() || `Wallet ${signed.signer.slice(2, 8)}`);
  answer = await rule("1");
  w.useCode();
  const [what, address] = answer.split(RS);
  const prism = account.saved()?.prism;
  if (what === "open") notice = say("unlocked_with_your_wallet");
  else if ((what === "create" || what === "link") && prism) {
    w.link(address, prism, signed.text, signed.signature);
    notice = what === "create" ? say("your_prism_id_is_made_and") : say("wallet_linked_to_your_prism_id");
  } else notice = answer.startsWith("refuse:") ? whyOf(answer) : say("that_didn_t_go_through");
}

// "Your terms" is its own LexLean app (the terms session's): this page only gives it a place to draw.
async function mountTerms() {
  const place = document.getElementById("terms");
  if (!place) return;
  if (!sources.terms) { place.innerHTML = await ask(`T${lang()}${RS}<section class='d-panel d-empty' style='margin-top:20px'><h3>${say("your_terms_are_not_set_up")}</h3></section>`); return; }
  try {
    const terms = await import(sources.terms);
    // The terms are signed by the device's one Prism ID in the accounts frame, which keeps them for the wallet.
    if (typeof terms.useIdentity === "function" && !place.dataset.wired) {
      const id = await idFrame.state();
      if (id?.prism) terms.useIdentity({ prism: id.prism, log: id.log, sign: async (action, payload) => { const a = await idFrame.sign(action, payload); if (!a?.envelope) throw new Error(a?.refused ?? "not signed"); return a.envelope; } });
      place.dataset.wired = "1";
    }
    terms.mount(place);
  }
  catch { place.innerHTML = await ask(`T${lang()}${RS}<section class='d-panel d-empty' style='margin-top:20px'><h3>${say("your_terms_could_not_be_opened")}</h3><p>${say("reload_the_page_to_try_again")}</p></section>`); }
}

// The QR code of a link, as the app draws it: the link, the size, then every module as 1 (dark) or 0.
const qrParts = (link) => { try { const { size, modules } = qr(link); return [link, String(size), modules.map((row) => row.map((m) => (m ? "1" : "0")).join("")).join("")]; } catch { return [link, "0", ""]; } };
// What a failed step means, in a sentence a person can act on (as the Hologram app says it).
function reasonOf(error) {
  const name = error?.name ?? "";
  if (String(error?.code ?? "").startsWith("account.")) return error.message;
  if (name === "NotAllowedError" || name === "AbortError") return say("that_didn_t_go_through_try");
  if (name === "InvalidStateError") return say("this_device_already_has_a_prism");
  if (name === "NotReadableError" || name === "UnknownError") return say("your_device_couldn_t_confirm_it");
  if (name === "SecurityError") return say("prism_id_needs_a_secure_page");
  if (name === "NotSupportedError") return say("this_device_can_t_unlock_with");
  return say("something_went_wrong_try_again");
}
const formText = (form) => [...new FormData(form)].map(([k, v]) => `${k}=${String(v).replace(/[\n\r\x1e]/g, " ")}`).join("\n");

async function act(form, submitter) {
  const named = submitter?.dataset.act ?? form.dataset.act;
  if (named === "wallet") return walletEntry(form);
  const access = await accessNow();
  const answer = await ask(`A${[named, access, formText(form), "-", keptPart("routing"), keptPart("presets"), keptPart("destinations")].join(RS)}`);
  let steps = answer.split(RS);
  if (steps[0] === "passkey") { await presence(); steps = steps.slice(1); }
  if (steps[0].startsWith("refuse:")) { notice = whyOf(steps[0]); return; }
  const [kind, ...rest] = steps;
  const field = (name) => String(new FormData(form).get(name) ?? "").trim();
  if (kind === "unlock") {
    // The frame's Prism ID unlocks with this device's passkey, made first when there is none (a linked device).
    const held = await idFrame.state();
    if (held?.prism) {
      if (!held.passkey) must(await idFrame.passkey(), "made");
      const { until } = must(await idFrame.unlock(), "unlocked");
      idState = null;
      frameOpen = { ...(await idFrame.state()), until };
    }
    else await account.unlock();
  }
  else if (kind === "create") await account.create(field("name"));
  // The new device: the accounts frame asks to join the Prism ID the link names, this page shows the code and carries
  // the request and the answer over the relay.
  else if (kind === "join") {
    const uri = account.linkOf(field("link"));
    const asked = must(await idFrame.linkJoin(uri), "request");
    await meetOver(uri, { send: asked.request, shown: ["code", asked.code], wait: "response", answer: idFrame.linkComplete });
  }
  else if (kind === "restore") {
    const file = form.querySelector("input[type=file]")?.files?.[0];
    if (!file) { notice = say("choose_your_recovery_kit_first"); return; }
    try { await account.restore(await file.text(), field("name") || account.saved()?.name || "", { onHelp: ({ link, code }) => setFlow("help", link, code) }); }
    finally { flow = ""; }
    location.hash = "#/activity";
  }
  // The existing device: the accounts frame makes the link, the QR shows it, and when the new device's request
  // arrives the frame's own sheet asks the person to compare the code before it answers.
  else if (kind === "pair") {
    const made = must(await idFrame.linkStart(), "uri");
    meetOver(made.uri, { shown: ["pair", ...qrCodeOf("join", made)], wait: "request", answer: idFrame.linkConfirm }).catch((error) => { notice = reasonOf(error); draw(); });
  }
  // The new device shows a code: its record goes to the relay, and the frame's sheet compares the digits before joining.
  else if (kind === "join-show") {
    const made = must(await idFrame.joinStart(), "uri");
    await meetOver(made.uri, { send: made.record, shown: ["show", ...qrCodeOf("add", made)], wait: "response", answer: idFrame.joinComplete });
  }
  // The trusted device takes the new device's record from the relay; its sheet shows the digits and asks to allow.
  else if (kind === "accept") {
    const uri = decodeURIComponent(rest[0]);
    await meetOver(uri, { shown: ["pair-confirm"], wait: "device", answer: (record) => idFrame.joinAccept(uri, record) });
  }
  else if (kind === "pair-stop") { stopWaiting(); flow = ""; }
  else if (kind === "details") {
    await account.saveDetails(Object.fromEntries(["name", "birthDate", "address", "email", "phone"].map((k) => [k, field(k)])));
    notice = say("details_saved");
  }
  else if (kind === "guard") {
    const file = form.querySelector("input[type=file]")?.files?.[0];
    const link = field("link");
    const kitText = file ? await file.text() : null;
    flow = "guard-wait";
    onItsOwn((signal) => account.addGuardian(link, { kitText, signal }), say("guardian_added_save_your_new_recovery"));
  }
  else if (kind === "guardian") {
    onItsOwn((signal) => account.beGuardian({ signal, onLink: (link) => setFlow("guardian", link) }), say("you_are_their_guardian_now"));
  }
  else if (kind === "help") {
    helping = await account.findHelpRequest(field("link"));
    flow = ["help-check", helping.code].join(US);
  }
  else if (kind === "release") {
    if (!helping) { notice = say("find_their_request_first"); return; }
    await helping.release();
    helping = null;
    flow = "";
    notice = say("share_released_they_can_recover_now");
    location.hash = "#/settings";
  }
  else if (kind === "kit") {
    const file = await account.recoveryKit();
    if (file) {
      const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: "recovery-kit.json" });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      await account.forgetKit();
      notice = say("recovery_kit_saved_keep_it_offline");
    }
  }
  else if (kind === "copy") {
    const text = field("text");
    await navigator.clipboard.writeText(text || (account.saved()?.prism ?? ""));
    notice = text ? say("copied") : say("prism_id_copied");
  }
  else if (kind === "machines") {
    const [tool, input, said] = rest;
    const tools = await machines();
    if (!tools) { notice = say("machines_run_in_the_hologram_app_2"); return; }
    const out = await tools.run(tool, JSON.parse(input || "{}"));
    notice = out?.error ? out.message ?? say("that_didn_t_go_through") : said;
  }
  else if (kind === "forget") { account.lock(); frameOpen = null; }
  else if (kind === "keep") {
    const [which, body, said] = rest;
    keep(which, body);
    notice = said;
    if (which === "destinations" && route().startsWith("observability/")) location.hash = "#/observability";
  }
  else if (kind === "device-remove") notice = `device:${json(await idFrame.remove(rest[0]))}`;
  else if (kind === "unlink") {
    (await walletSignIn()).unlink(rest[0], account.saved()?.prism);
    notice = say("wallet_unlinked");
  }
  else if (kind === "trace") {
    const [what, name] = rest;
    if (what === "export") await exportTraces();
    else notice = await testDestination(name, form);
  }
  else if (kind === "open") {
    const [service, sheet] = rest;
    if (service !== "wallet" || !openSheet(sheet)) notice = say("your_wallet_isn_t_reachable_from");
  }
  else if (kind === "do") {
    const [service, method, path, body, said] = rest;
    const r = await fetch(new URL(path.replace(/^\/+/, ""), sources[service]).href, { method, body: body || undefined, headers: { "content-type": "application/json" }, credentials: "omit" }).catch(() => null);
    notice = r?.ok ? said : say("that_didn_t_go_through_check");
    // A new key is shown once, then forgotten here.
    const made = r?.ok ? await r.json().catch(() => null) : null;
    if (typeof made?.key === "string") { flow = ["newkey", made.key].join(US); location.hash = "#/keys"; }
  }
}

root.addEventListener("submit", async (event) => {
  // A search only changes the address; the app draws what it asks for.
  const search = event.target.closest("form[data-nav]");
  if (search) {
    event.preventDefault();
    const q = String(new FormData(search).get("q") ?? "").trim().toLowerCase();
    location.hash = `#/${search.dataset.nav}${q ? `?q=${encodeURIComponent(q)}` : ""}`;
    return;
  }
  const form = event.target.closest("form[data-act]");
  if (!form) return;
  event.preventDefault();
  try { await act(form, event.submitter); } catch (error) { notice = reasonOf(error); }
  await draw();
});
addEventListener("hashchange", () => { if (flow.startsWith("newkey") && route() !== "keys") flow = ""; draw(); });
// A language chosen anywhere on the site takes effect here at once, with no reload: in this tab by the site's event,
// in other tabs by the shared setting changing.
document.addEventListener("words:lang", (event) => { showLang(event.detail?.dir); draw(); });
addEventListener("storage", (event) => { if (event.key === "holohub.lang" || event.key === "holohub-lang") { showLang(); draw(); } });



// Search: one box for every model, Space and bucket holohub indexes, and every page here (Search.lex.tex draws it).
// The shell only gathers the index, keeps the text the person types, and moves the highlight with the arrow keys.
const platform = navigator.userAgentData?.platform ?? navigator.platform ?? "";
const OS = /mac|iphone|ipad/i.test(platform) ? "mac" : /linux/i.test(platform) && !/android/i.test(navigator.userAgent) ? "linux" : "win";
const HUB = "https://holohub.io/";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthOf = (date) => { const [y, m] = String(date ?? "").split("-"); return y && m ? `${MONTHS[Number(m) - 1]} ${y}` : "Earlier"; };
const clean = (t) => String(t ?? "").replace(/[\x1e\x1f]/g, " ");
const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sizeOf = (n) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : n >= 1e3 ? `${(n / 1e3).toFixed(1)} KB` : `${n | 0} B`);
let searchIndex = "";
let indexing = null;

// holohub's model index: a root naming its shards by SHA-256, each shard refused unless its bytes match (as the
// site itself reads it). Spaces and featured buckets are its other indexed objects; the router adds this device's models.
async function buildIndex() {
  const at = (path) => new URL(path, HUB).href;
  const [root, spaces, router, ...bucketLists] = await Promise.all([
    fetch(at("data/index/root.json")).then((r) => r.json()),
    fetch(at("data/spaces.json")).then((r) => r.json()).catch(() => ({ spaces: [] })),
    get(sources.router && new URL("api/v1/models", sources.router).href),
    ...["hologram", "huggingface"].map((ns) => fetch(at(`api/buckets/${ns}`)).then((r) => (r.ok ? r.json() : [])).catch(() => [])),
    get(sources.buckets),
  ]);
  const shards = await Promise.all((root.browse ?? []).map(async (shard) => {
    const bytes = await (await fetch(at(`data/index/${shard.path}`))).arrayBuffer();
    if (hex(await crypto.subtle.digest("SHA-256", bytes)) !== shard.sha256) return [];
    return JSON.parse(new TextDecoder().decode(bytes));
  }));
  const models = shards.flat().sort((a, b) => String(b.created ?? "").localeCompare(String(a.created ?? "")) || (a.rank ?? 1e9) - (b.rank ?? 1e9));
  const lines = models.map((m) => ({ k: "model", t: clean(m.name ?? m.id), o: clean(m.org ?? ""), h: at(`models/${m.id}/`), c: clean(m.id), m: monthOf(m.created), r: m.rank ?? 0, d: m.observed?.downloads ?? 0, s: clean(m.modality ?? ""), f: `${m.id} ${m.name ?? ""} ${m.task ?? ""} ${m.family ?? ""} ${m.modality ?? ""}`.toLowerCase() }));
  const known = new Set(models.map((m) => m.id));
  for (const m of router?.data ?? []) {
    if (known.has(m.id)) continue;
    const free = Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0;
    const [o, ...rest] = String(m.id).split("/");
    lines.unshift({ k: "model", t: clean(m.name || rest.join("/") || m.id), o: rest.length ? clean(o) : "", h: `#/models?q=${encodeURIComponent(String(m.id).toLowerCase())}`, c: clean(m.id), m: "On this device", r: 0, d: 0, free: free ? 1 : 0, s: free ? "This device" : "", f: `${m.id} ${m.name ?? ""}`.toLowerCase() });
  }
  for (const a of spaces.spaces ?? []) lines.push({ k: "space", t: clean(a.name), o: "", h: at(`spaces/${a.id}/`), c: clean(a.id), s: clean(a.task ?? ""), f: `${a.name} ${a.id} ${a.task ?? ""} ${a.tagline ?? ""}`.toLowerCase() });
  for (const b of bucketLists.flat().filter(Boolean)) {
    const [o, ...rest] = String(b.id).split("/");
    lines.push({ k: "bucket", t: clean(rest.join("/")), o: clean(o), h: o === "you" ? `#/storage/${b.id}` : at(`buckets/${b.id}/`), c: clean(b.id), s: sizeOf(Number(b.size) || 0), f: String(b.id).toLowerCase() });
  }
  // Each line: a kind letter, a tab, the lowercase words it is found by, a tab, then what the row shows.
  const letter = { model: "m", space: "s", bucket: "b" };
  // Each line is a fixed header the app reads without scanning: the line's length (5 digits), the length of its search
  // words (3), its trending rank (4) and downloads (10); then a kind letter, the lowercase search words, and what the
  // row shows. Lengths are in UTF-8 bytes, as the app counts. Spaces and buckets come first, models after.
  const enc8 = new TextEncoder();
  const order = { space: 0, bucket: 1, model: 2 };
  return lines.sort((a, b) => order[a.k] - order[b.k]).map(({ k, f, ...shown }) => {
    const words = f.replace(/\s+/g, " ").trim().slice(0, 200);
    const content = `${letter[k]}${words}${JSON.stringify(shown)}`;
    const pad = (n, w) => String(Math.max(0, Math.min(n, 10 ** w - 1))).padStart(w, "0");
    return `${pad(enc8.encode(content).length, 5)}${pad(enc8.encode(words).length, 3)}${pad(shown.r ?? 0, 4)}${pad(shown.d ?? 0, 10)}${content}`;
  }).join("");
}

const pal = document.createElement("div");
pal.id = "k-root";
document.body.append(pal);
let palette = { open: false, q: "", tab: "t", back: null, asking: false, again: false };

async function paintResults() {
  if (!palette.open) return;
  if (palette.asking) { palette.again = true; return; }
  palette.asking = true;
  const q = palette.q.trim().toLowerCase().replace(/\s+/g, " ");
  const html = await ask(`S${[lang(), q, palette.tab, searchIndex].join(RS)}`);
  palette.asking = false;
  const body = pal.querySelector("#k-body");
  if (body && palette.open) {
    body.innerHTML = html;
    body.scrollTop = 0;
    select(body.querySelector(".k-line"));
  }
  if (palette.again) { palette.again = false; paintResults(); }
}
function select(line) {
  pal.querySelector(".k-line.sel")?.classList.remove("sel");
  if (!line) return;
  line.classList.add("sel");
  line.scrollIntoView({ block: "nearest" });
  pal.querySelector("#k-q")?.setAttribute("aria-activedescendant", "");
}
async function openSearch() {
  if (palette.open) { pal.querySelector("#k-q")?.focus(); return; }
  palette = { ...palette, open: true, q: "", back: document.activeElement };
  pal.innerHTML = await ask(`P${[lang(), OS, ""].join(RS)}`);
  document.documentElement.style.overflow = "hidden";
  pal.querySelector("#k-q").focus();
  paintResults();
  if (!searchIndex) {
    indexing ??= buildIndex().catch(() => "").finally(() => { indexing = null; });
    searchIndex = await indexing;
    paintResults();
  }
}
function closeSearch() {
  if (!palette.open) return;
  palette.open = false;
  pal.innerHTML = "";
  document.documentElement.style.overflow = "";
  palette.back?.focus?.();
}
function go(line, newTab) {
  const link = line?.querySelector("a");
  if (!link) return;
  if (newTab) { window.open(link.href, "_blank", "noopener"); return; }
  closeSearch();
  location.href = link.href;
}

pal.addEventListener("input", (event) => { if (event.target.id === "k-q") { palette.q = event.target.value; paintResults(); } });
pal.addEventListener("click", async (event) => {
  if (event.target.closest("[data-close]")) { closeSearch(); return; }
  const tab = event.target.closest("[data-tab]");
  if (tab) { palette.tab = tab.dataset.tab; paintResults(); pal.querySelector("#k-q").focus(); return; }
  const copy = event.target.closest("[data-copy]");
  if (copy) {
    await navigator.clipboard.writeText(copy.dataset.copy).catch(() => {});
    copy.classList.add("done");
    copy.title = "Copied";
    setTimeout(() => { copy.classList.remove("done"); copy.title = "Copy"; }, 1200);
    return;
  }
  const link = event.target.closest("a");
  if (link && !(event.metaKey || event.ctrlKey)) { event.preventDefault(); go(link.closest(".k-line"), false); }
});
pal.addEventListener("mousemove", (event) => { const line = event.target.closest(".k-line"); if (line && !line.classList.contains("sel")) { pal.querySelector(".k-line.sel")?.classList.remove("sel"); line.classList.add("sel"); } });
root.addEventListener("click", (event) => { if (event.target.closest("[data-search]")) openSearch(); });

// Shortcuts as each system has them: Command-K on a Mac, Control-K on Windows and Linux; "/" anywhere outside a text
// field; Escape closes; arrows move; Enter opens, with Command or Control in a new tab.
addEventListener("keydown", (event) => {
  const mod = OS === "mac" ? event.metaKey : event.ctrlKey;
  if (mod && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") { event.preventDefault(); palette.open ? closeSearch() : openSearch(); return; }
  if (!palette.open) {
    const typing = event.target.closest?.("input, textarea, select, [contenteditable]");
    if (event.key === "/" && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) { event.preventDefault(); openSearch(); }
    return;
  }
  if (event.key === "Escape") { event.preventDefault(); closeSearch(); return; }
  const lines = [...pal.querySelectorAll(".k-line")];
  const at = lines.indexOf(pal.querySelector(".k-line.sel"));
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    if (lines.length) select(lines[(at + (event.key === "ArrowDown" ? 1 : lines.length - 1)) % lines.length]);
  } else if (event.key === "Enter" && event.target.id === "k-q") {
    event.preventDefault();
    go(lines[at], event.metaKey || event.ctrlKey);
  } else if (event.key === "Tab") {
    event.preventDefault();
    pal.querySelector("#k-q").focus();
  }
});

// Observability: traces of the person's requests, sent from this device to the destinations they chose. The app
// decides what may be saved and turned on (App.lex.tex, destOk); here each trace is shaped for its destination and sent.
// A trace carries the request's numbers and names, never a prompt or a reply: the Dashboard has none to send.
const destinations = () => (kept("destinations") ?? "").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
const traceOf = (u) => ({ at: new Date(seconds(u.at) * 1000).toISOString(), model: u.model ?? "", provider: u.provider ?? "", app: u.app ?? "", key: u.key ?? "", tokens_in: Number(u.in) || 0, tokens_out: Number(u.out) || 0, tokens_cached: Number(u.cached) || 0, cost_usd: (Number(u.cost) || 0) / 1e6, first_token_ms: Number(u.ttft) || 0, tokens_per_second: Number(u.tps) || 0, finish: u.finish ?? "", paid_with: u.paid ?? "", checked: u.checked ?? "" });
const listOf = (text) => String(text ?? "").split(",").map((w) => w.trim().toLowerCase()).filter(Boolean);
const headersOf = (text) => Object.fromEntries(String(text ?? "").split(";").map((h) => h.split(":")).filter(([k, ...v]) => k.trim() && v.length).map(([k, ...v]) => [k.trim(), v.join(":").trim()]));
const spanId = (n) => n.toString(16).padStart(16, "0").slice(-16);
function bodyFor(dest, traces) {
  if (dest.type === "posthog") return { url: new URL("/batch/", dest.url).href, headers: {}, body: { api_key: dest.token, batch: traces.map((t) => ({ event: "$ai_generation", timestamp: t.at, distinct_id: t.key || "holohub", properties: { $ai_model: t.model, $ai_provider: t.provider, $ai_input_tokens: t.tokens_in, $ai_output_tokens: t.tokens_out, $ai_total_cost_usd: t.cost_usd, $ai_latency: t.first_token_ms / 1000, app: t.app } })) } };
  if (dest.type === "otel") return { url: dest.url, headers: headersOf(dest.headers), body: { resourceSpans: [{ resource: { attributes: [{ key: "service.name", value: { stringValue: "holohub" } }] }, scopeSpans: [{ scope: { name: "holohub.dashboard" }, spans: traces.map((t, i) => { const start = BigInt(Date.parse(t.at)) * 1000000n; const ns = String(start); return { traceId: (spanId(Date.parse(t.at)) + spanId(i + 1)).slice(0, 32), spanId: spanId(Date.parse(t.at) + i), name: `chat ${t.model}`, kind: 3, startTimeUnixNano: ns, endTimeUnixNano: String(start + BigInt(Math.round(t.first_token_ms || 1)) * 1000000n), attributes: [["gen_ai.request.model", t.model], ["gen_ai.system", t.provider], ["gen_ai.usage.input_tokens", t.tokens_in], ["gen_ai.usage.output_tokens", t.tokens_out], ["holohub.cost_usd", t.cost_usd], ["holohub.app", t.app], ["holohub.api_key", t.key]].map(([key, v]) => ({ key, value: typeof v === "number" ? (Number.isInteger(v) ? { intValue: String(v) } : { doubleValue: v }) : { stringValue: String(v) } })) }; }) }] }] } };
  return { url: dest.url, headers: headersOf(dest.headers), body: { source: "holohub", traces } };
}
async function send(dest, traces) {
  const { url, headers, body } = bodyFor(dest, traces);
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), credentials: "omit" }).catch(() => null);
  return r?.ok ? "" : r ? say("the_destination_answered_n", r.status) : say("the_destination_could_not_be_reached");
}
const statuses = () => Object.fromEntries((kept("trace-status") ?? "").split("\n").filter(Boolean).map((l) => { try { const s = JSON.parse(l); return [s.name, s]; } catch { return [null, null]; } }).filter(([n]) => n));
const keepStatuses = (all) => keep("trace-status", Object.values(all).map((s) => JSON.stringify(s)).join("\n") + "\n");
let delivering = false;
async function deliver(usage) {
  if (delivering) return;
  delivering = true;
  try {
    const all = statuses();
    for (const dest of destinations().filter((d) => d.on === 1)) {
      const s = all[dest.name] ?? { name: dest.name, sent: 0, at: 0, cursor: Math.floor(Date.now() / 1000), error: "" };
      const keys = listOf(dest.keys), models = listOf(dest.models);
      const fresh = usage.filter((u) => seconds(u.at) > s.cursor)
        .filter((u) => !keys.length || keys.includes(String(u.key ?? "").toLowerCase()))
        .filter((u) => !models.length || models.some((m) => String(u.model ?? "").toLowerCase().includes(m)))
        .filter((u) => (dest.sample ?? 100) >= 100 || Math.random() * 100 < dest.sample);
      const newest = Math.max(s.cursor, ...usage.map((u) => seconds(u.at)));
      if (fresh.length) {
        // Kept as the sentence's name and its value: the model draws it in the reader's language.
        const [, key = "", n = ""] = /^\x01([^\x1f\x02]*)(?:\x1f([^\x02]*))?\x02$/.exec(await send(dest, fresh.map(traceOf))) ?? [];
        s.error = key; s.errorN = n;
        if (!s.error) { s.sent += fresh.length; s.at = Math.floor(Date.now() / 1000); s.cursor = newest; }
      } else s.cursor = newest;
      all[dest.name] = s;
    }
    keepStatuses(all);
  } finally { delivering = false; }
}
async function testDestination(name, form) {
  // A test from the form uses what is typed there; from the list, the saved destination.
  const typed = form?.querySelector("[name=url]") ? Object.fromEntries(new FormData(form)) : null;
  const dest = typed?.url ? { ...typed, type: typed.type } : destinations().find((d) => d.name === name);
  if (!dest?.url) return say("fill_in_the_address_first");
  const error = await send(dest, [traceOf({ at: Math.floor(Date.now() / 1000), model: "holohub/test", provider: "holohub", app: "Dashboard test", key: "", in: 1, out: 1, cost: 0, ttft: 1, tps: 1, finish: "stop", paid: "free" })]);
  return error ? `${say("test_failed")} ${error}` : say("test_trace_sent");
}
async function exportTraces() {
  const usage = (await get(sources.usage)) ?? [];
  const file = new Blob([usage.map((u) => JSON.stringify(traceOf(u))).join("\n") + "\n"], { type: "application/x-ndjson" });
  const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: "holohub-traces.jsonl" });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  notice = say("n_traces_downloaded", usage.length);
}

try {
  sources = await (await fetch("./sources.json", { cache: "no-store" })).json();
  await draw();
} catch {
  root.textContent = "The dashboard could not be checked, so it was not opened. Reload the page to try again.";
}
