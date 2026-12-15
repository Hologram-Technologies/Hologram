// The hub page's whole part in payment: one function, payask, which asks the wallet frame on the accounts origin.
// The page holds no key, no limit and no balance; it shows what the frame answers.
const ACCOUNTS = 'http://127.0.0.1:8793';
const PROVIDERS = 'http://localhost:8806';
const frame = document.getElementById('walletFrame');
if (new URLSearchParams(location.search).has('fresh')) frame.src += '#fresh';
const t0 = performance.now();
const metrics = { pageToWallet: null, firstPaid: null };
const showMetrics = () => { document.getElementById('metrics').textContent = `wallet ready ${metrics.pageToWallet ?? '…'} ms after page start` + (metrics.firstPaid ? ` · first payment answered ${metrics.firstPaid} ms after page start` : ''); };

let ready; const isReady = new Promise(r => { ready = r; });
const waiting = new Map(); let next = 1;
addEventListener('message', e => {
  if (e.origin !== ACCOUNTS || e.source !== frame.contentWindow) return;
  const m = e.data ?? {};
  if (m.type === 'hologram.frame/1') frame.style.height = m.height + 'px';
  if (m.type === 'hologram.open/1') location.href = '/dashboard#credits';
  if (m.type === 'hologram.ready/1') { metrics.pageToWallet = Math.round(performance.now() - t0) + (m.firstVisit ? ' (first visit: Prism ID and wallet made)' : ''); showMetrics(); ready(m); }
  if (m.type === 'hologram.payanswer/1') { waiting.get(m.id)?.(m); waiting.delete(m.id); }
});

/** Pay for one call to a provider and get its reply. Everything else is the wallet's business. */
export async function payask(url, body, max) {
  await isReady;
  const id = next++;
  return new Promise(done => { waiting.set(id, done); frame.contentWindow.postMessage({ type: 'hologram.payask/1', id, url, body, max }, ACCOUNTS); });
}

const usdc = n => (n / 1e6).toFixed(2);
async function row(where, key, placeholder, pill) {
  const info = await (await fetch(`${PROVIDERS}/${key}/info`)).json();
  const el = document.createElement('div'); el.className = 'panel';
  el.innerHTML = `<div class="row"><div class="grow"><strong>${info.name}</strong> <span class="pill">${pill}</span><div class="muted">receives to <code>${info.payTo}</code></div></div><span class="price">${usdc(info.price)} USDC</span><button>Run</button></div>
    <input type="text" placeholder="${placeholder}"><div class="out"></div>`;
  const [button, input, out] = [el.querySelector('button'), el.querySelector('input'), el.querySelector('.out')];
  button.onclick = async () => {
    button.disabled = true; out.textContent = 'Paying…';
    const a = await payask(info.url, input.value || placeholder, info.price);
    if (a.ok && !metrics.firstPaid) { metrics.firstPaid = Math.round(performance.now() - t0); showMetrics(); }
    out.innerHTML = a.ok
      ? `${a.reply}<div class="muted">Paid ${usdc(info.price)} USDC ${a.paidBy === 'session' ? 'by voucher' : 'on chain'} in ${a.ms < 1000 ? a.ms + ' ms' : (a.ms / 1000).toFixed(1) + ' s'}${a.opened ? ' (opened a session' + (a.asked ? ', you confirmed' : '') + ')' : a.asked ? ' (you confirmed)' : ' (no tap)'} · receipt ${a.valid ? 'checked' : 'NOT checked'} · <span title="steps">${(a.steps ?? []).map(([n, ms]) => n + ' ' + ms).join(' · ')}</span> <code>${a.receipt.slice(0, 23)}…</code> ${a.paidBy === 'session' ? '' : `· <a target="_blank" href="https://base-sepolia.blockscout.com/tx/${a.transaction}">settlement</a>`}</div>`
      : `<span style="color:#ff8a7a">Not paid: ${a.why}</span>`;
    button.disabled = false;
  };
  document.getElementById(where).append(el);
}
await row('compute', 'compute', 'Explain in one line why the sky is blue.', 'inference · per request');
await row('compute', 'model', 'Write a haiku about κ-addresses.', 'inference · per request');
await row('storage', 'storage', 'blake3:' + '5a'.repeat(32), 'hold a bucket version');
showMetrics();
