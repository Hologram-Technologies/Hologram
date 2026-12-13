// Q's link to the one wallet (Payments, PR 324). The wallet is a frame on the accounts origin: it holds the Prism ID
// key, the balance and the person's own limits, and pays. Q holds none of these. Q asks it one thing, payask, after
// Q's kernel has already said yes to the run under the level and the daily budget the person signed; the wallet then
// applies its own limits, and asks the person itself when a payment is above what they let go without asking.
//
// Where the wallet and the sellers are: named by the page (<meta name="hologram-accounts"> and
// <meta name="hologram-providers">), or the local test servers when the page is served from this machine.
// Anywhere else, and until a page names them, Q says payments are not on this site yet and pays nothing.

const local = ["localhost", "127.0.0.1"].includes(location.hostname);
const meta = (name) => document.querySelector(`meta[name="${name}"]`)?.content || null;
export const ACCOUNTS = meta("hologram-accounts") ?? (local ? "http://127.0.0.1:8793" : null);
const PROVIDERS = meta("hologram-providers") ?? (local ? "http://localhost:8806" : null);
// Until the Inference router lists a seller for each model, every run goes to the test seller's small model.
const SELLER = "compute";

let frame = null, ready = null, place = null;
const waiting = new Map();
let next = 1;

/** Where the wallet's own "Pay?" question is shown. The frame is put in its home once and never moved (moving a
 * frame reloads it); it is 0 px high until the wallet needs the person's yes, and then `needYes` brings it into view. */
export function showIn({ home, needYes }) { place = { home, needYes }; }

function open() {
  if (ready) return ready;
  frame = document.createElement("iframe");
  frame.className = "q-wallet";
  frame.title = "Your wallet";
  frame.allow = "payment";
  frame.src = `${ACCOUNTS}/payments/wallet/wallet.html?view=pay`;
  frame.style.height = "0px";
  ready = new Promise((ok, no) => {
    const late = setTimeout(() => no(new Error("the wallet did not answer")), 15000);
    addEventListener("message", (e) => {
      if (e.origin !== ACCOUNTS || e.source !== frame.contentWindow) return;
      const m = e.data ?? {};
      if (m.type === "hologram.ready/1") { clearTimeout(late); ok(m); }
      if (m.type === "hologram.frame/1") { frame.style.height = `${m.height}px`; if (m.height > 0) place?.needYes(); }
      if (m.type === "hologram.payanswer/1" || m.type === "hologram.wallet/1") { waiting.get(m.id)?.(m); waiting.delete(m.id); }
    });
  });
  (place?.home ?? ((f) => document.body.append(f)))(frame);
  ready.catch(() => { frame.remove(); ready = null; });
  return ready;
}

function call(message) {
  return open().then(() => new Promise((done) => {
    const id = next++;
    waiting.set(id, done);
    frame.contentWindow.postMessage({ ...message, id }, ACCOUNTS);
  }));
}

let offer = null;
/** The seller's offer for a run: { name, url, price in millionths of a dollar, cents rounded up }, or null. */
export function runOffer() {
  if (!ACCOUNTS || !PROVIDERS) return Promise.resolve(null);
  offer ??= fetch(`${PROVIDERS}/${SELLER}/info`).then((r) => (r.ok ? r.json() : null))
    .then((o) => (o?.url && Number.isInteger(o.price) ? { name: o.name, url: o.url, price: o.price, cents: Math.ceil(o.price / 1e4) } : null))
    .catch(() => null);
  return offer.then((o) => { if (!o) offer = null; return o; });
}

/** Pay for one run and get its reply: { ok, reply, receipt, asked, ms } or { ok: false, why }. */
export async function payRun(o, words) {
  try { return await call({ type: "hologram.payask/1", url: o.url, body: words, max: o.price, by: "Q" }); }
  catch (error) { return { ok: false, why: String(error?.message ?? error) }; }
}
