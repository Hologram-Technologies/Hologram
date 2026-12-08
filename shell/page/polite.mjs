// polite.mjs: one gate per host for the page's own data requests, so a source is never asked faster than it allows.
// For every host: at most 4 requests at once. For a Wikimedia host: at most 2 at once and 120 ms between starts.
// When a host answers 429 (too many requests) or 503, the gate for that host closes: for the time its Retry-After
// header names, else 30 s, doubling on each further refusal up to 10 minutes. While it is closed, a request to that
// host fails at once without being sent. The first good answer after it opens resets the wait.
const gates = new Map();
const SLOW = /(^|\.)(wikipedia|wikimedia)\.org$/;
const gateOf = (host) => { let g = gates.get(host); if (!g) { const slow = SLOW.test(host); g = { most: slow ? 2 : 4, gap: slow ? 120 : 0, running: 0, last: 0, waiting: [], closedUntil: 0, wait: 30000, sent: 0, refused: 0, skipped: 0 }; gates.set(host, g); } return g; };
function next(g) {
  while (g.running < g.most && g.waiting.length) {
    const due = g.last + g.gap - performance.now();
    if (due > 0) { if (!g.timer) g.timer = setTimeout(() => { g.timer = 0; next(g); }, due); return; }
    g.running++; g.last = performance.now(); g.waiting.shift()();
  }
}
/** fetch, through the host's gate. Rejects with "closed" while the host is backing off. */
export async function politeFetch(url, init) {
  const g = gateOf(new URL(url, location.href).host);
  if (Date.now() < g.closedUntil) { g.skipped++; throw new Error("closed: the source asked for fewer requests"); }
  await new Promise((go) => { g.waiting.push(go); next(g); });
  try {
    if (Date.now() < g.closedUntil) { g.skipped++; throw new Error("closed: the source asked for fewer requests"); }
    g.sent++;
    const answer = await fetch(url, init);
    if (answer.status === 429 || answer.status === 503) {
      const after = Number(answer.headers.get("retry-after"));
      g.refused++; g.closedUntil = Date.now() + (after > 0 && after <= 3600 ? after * 1000 : g.wait); g.wait = Math.min(g.wait * 2, 600000);
    } else if (answer.ok) g.wait = 30000;
    return answer;
  } finally { g.running--; next(g); }
}
/** For measuring: per host, requests sent, refusals (429 or 503), requests not sent while closed, and whether closed now. */
export const politeState = () => Object.fromEntries([...gates].map(([host, g]) => [host, { sent: g.sent, refused: g.refused, skipped: g.skipped, closed: Date.now() < g.closedUntil }]));
