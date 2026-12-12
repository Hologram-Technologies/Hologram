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

const kept = (which) => {
  const id = account.saved()?.prism ?? "";
  try { return localStorage.getItem(`holohub.dashboard/${id}/${which}`); } catch { return null; }
};
const keep = (which, body) => {
  const id = account.saved()?.prism ?? "";
  localStorage.setItem(`holohub.dashboard/${id}/${which}`, body);
};
const keptPart = (which) => { const v = kept(which); return v === null ? "-" : `0\n${v}${v.endsWith("\n") ? "" : "\n"}`; };

async function accessNow() {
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
  const routerKeys = apiKeys?.data ? apiKeys.data.map((k) => json({ name: k.name || k.label, origin: k.label, kind: "key", hash: k.hash, limit: k.limit == null ? 0 : Math.round(Number(k.limit) * 1e6), disabled: k.disabled ? 1 : 0 })) : null;
  const keys = siteKeys || routerKeys ? [...(routerKeys ?? []), ...(siteKeys ?? [])] : null;
  const providers = sites ? sites.providers.map((p) => json({ name: p.name, address: p.address, models: p.models ?? "" })) : null;
  // Amounts are USDC base units (millionths of a dollar); "verified" is the wallet's own check of each provider's signed receipt.
  const walletLines = wallet ? [json({ balance: Number(wallet.balance) || 0, today: Number(wallet.spentToday) || 0 }),
    ...(receipts?.receipts ?? []).map((r) => json({ at: seconds(r.at), amount: Number(r.amount) || 0, kind: r.paidBy, note: r.provider ?? "", ref: r.ref ?? "", verified: r.verified === true ? 1 : 0 }))] : null;
  // Limits have one home, the wallet, which enforces them on every payment; the Dashboard keeps no copy.
  const l = wallet?.limits;
  const limits = l ? `0\n${json({ per_payment: Number(l.per_payment) || 0, per_day: Number(l.per_day) || 0, ask_above: Number(l.ask_above) || 0 })}\n` : "-";
  const me = account.saved();
  const devices = me ? [json({ name: "This device", kind: "browser", added: Math.floor((me.created ?? 0) / 1000), this: 1 })] : [];
  const services = json({ router: sites || apiKeys ? 1 : 0, pay: wallet ? 1 : 0, storage: buckets ? 1 : 0 });
  return [
    part(usage ? [...usage].sort((a, b) => (a.at ?? 0) - (b.at ?? 0)).map(usageLine) : null), part(keys), part(providers), part(walletLines), part(buckets ? buckets.map(json) : null),
    limits, keptPart("routing"), part(devices), keptPart("presets"), `0\n${services}\n`,
  ];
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
    frame.hidden = true;
    frame.style.cssText = "position:fixed;z-index:50;left:50%;top:10vh;transform:translateX(-50%);width:min(460px,94vw);height:0;border:0;border-radius:14px;background:transparent";
    document.body.append(frame);
    load(sources.walletFrame);
  }
  return frame;
}
const fromWallet = (event) => frame && event.origin === walletOrigin() && event.source === frame.contentWindow;
function askWallet(type) {
  const f = walletFrame();
  if (!f) return Promise.resolve(null);
  const id = ++walletAsked;
  return new Promise((resolve) => {
    const done = (value) => { removeEventListener("message", on); clearTimeout(timer); resolve(value); };
    const on = (event) => { if (fromWallet(event) && event.data?.type === type && event.data.id === id) done(event.data); };
    const timer = setTimeout(() => done(null), 4000);
    addEventListener("message", on);
    f.ready.then(() => f.contentWindow.postMessage({ type, id }, walletOrigin()));
  });
}
const SHEETS = { card: "&with=card", crypto: "&with=crypto", limits: "&edit=limits" };
function openSheet(sheet) {
  const f = walletFrame();
  if (!f || !SHEETS[sheet]) return false;
  load(sources.walletFrame + SHEETS[sheet]);
  f.hidden = false;
  return true;
}
function closeSheet() {
  if (!frame || frame.hidden) return;
  frame.hidden = true;
  frame.style.height = "0";
  load(sources.walletFrame);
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
    else frame.style.height = `${height}px`;
  }
  // A payment changed the balance: draw again.
  if (type === "hologram.wallet/1" && event.data.id === undefined) { answers.clear(); draw(); }
  // "Add funds first" from the wallet: open Add funds here.
  if (type === "hologram.open/1") { location.hash = "#/credits"; openSheet("card"); }
});
addEventListener("keydown", (event) => { if (event.key === "Escape") closeSheet(); });
addEventListener("pointerdown", (event) => { if (frame && !frame.hidden && event.target !== frame) closeSheet(); });
const seconds = (at) => { const n = Number(at) || 0; return n > 1e12 ? Math.floor(n / 1000) : Math.floor(n); };

const route = () => decodeURIComponent(location.hash.replace(/^#\/?/, ""));

async function draw() {
  const access = await accessNow();
  const me = account.saved();
  const parts = [route(), access, String(Math.floor(Date.now() / 60000) * 60), me?.name ?? "", (me?.prism ?? "").slice(-6), ...(await records(access === "1")), notice];
  notice = "";
  root.innerHTML = await ask(`V${parts.join(RS)}`);
}

const formText = (form) => [...new FormData(form)].map(([k, v]) => `${k}=${String(v).replace(/[\n\r\x1e]/g, " ")}`).join("\n");

async function act(form) {
  const access = await accessNow();
  const answer = await ask(`A${[form.dataset.act, access, formText(form), "-", keptPart("routing"), keptPart("presets")].join(RS)}`);
  let steps = answer.split(RS);
  if (steps[0].startsWith("refuse:")) { notice = steps[0].slice(8).replace(/^./, (c) => c.toUpperCase()) + "."; return; }
  if (steps[0] === "passkey") { await account.unlock(); steps = steps.slice(1); }
  const [kind, ...rest] = steps;
  if (kind === "unlock") await account.unlock();
  else if (kind === "create") await account.create(new FormData(form).get("name"));
  else if (kind === "forget") account.lock();
  else if (kind === "keep") { const [which, body, say] = rest; keep(which, body); notice = say; }
  else if (kind === "open") {
    const [service, sheet] = rest;
    if (service !== "wallet" || !openSheet(sheet)) notice = "Your wallet isn't reachable from this page yet.";
  }
  else if (kind === "do") {
    const [service, method, path, body, say] = rest;
    const r = await fetch(new URL(path.replace(/^\/+/, ""), sources[service]).href, { method, body, headers: { "content-type": "application/json" }, credentials: "omit" }).catch(() => null);
    notice = r?.ok ? say : "That didn't go through. Check that holohub is running on this device, then try again.";
  }
}

root.addEventListener("submit", async (event) => {
  const form = event.target.closest("form[data-act]");
  if (!form) return;
  event.preventDefault();
  try { await act(form); } catch (error) { notice = error?.message ?? "Something went wrong. Try again."; }
  await draw();
});
addEventListener("hashchange", draw);

try {
  sources = await (await fetch("./sources.json", { cache: "no-store" })).json();
  await draw();
} catch {
  root.textContent = "The dashboard could not be checked, so it was not opened. Reload the page to try again.";
}
