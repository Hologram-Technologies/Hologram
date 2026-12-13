// Your terms (MyTerms, hologram.terms/1) in the wallet: before any money moves, the person's own terms must allow the
// seller. The terms app decides (its holo, pinned by κ); this only verifies signed records and lays out its one line.
// The page carries the person's signed terms; it cannot forge them, swap in another Prism ID once one is seen, or bring
// back an older version. The most it can do is withhold the newest, which is why terms should later live where this
// frame reads them itself.
export const TERMS_KAPPA = 'blake3:e744423eb564fd9d0af95b7084c440f3d3bd52615f9d90ae384bd1f7f2b0d0a3';
const TERMS_AUDIENCE = 'holohub.io', TERMS_WINDOW = 366 * 86400 * 1000;
const CHOICES = ['train', 'keep', 'log', 'share', 'track', 'copy', 'published', 'unstated'];
const DEFAULTS = { train: 0, keep: 0, log: 0, share: 0, track: 0, copy: 1, published: 1, unstated: 1 };
const PRACTICES = ['keep', 'log', 'train', 'share', 'track', 'copy'];

/**
 * @param pid       prism-id.mjs (logFromRecords, verifyAction)
 * @param kappaOf   bytes => 'blake3:<hex>'
 * @param askTerms  async line => the terms app's answer text
 * @param storage   { get(), set(value) }: where the person's verified terms are kept
 * @param listing   async base => the seller's listing ({ name, label, terms })
 * @param own       the device's own Prism ID: when given, only terms signed by it are taken
 */
export function createTermsGate({ pid, kappaOf, askTerms, storage, listing, own }) {
  const textKappa = t => kappaOf(new TextEncoder().encode(String(t)));
  const tagOf = k => (/^blake3:[0-9a-f]{64}$/.test(k) ? parseInt(k.slice(7, 19), 16) : 0);
  const fieldsOf = r => Object.fromEntries(String(r).split('\n').filter(Boolean).map(l => { const i = l.indexOf(' '); return [l.slice(0, i), l.slice(i + 1)]; }));
  const verified = async (prism, records, envelope, action) => {
    const log = await pid.logFromRecords(records ?? []).catch(() => null);
    if (!log) return false;
    const v = await pid.verifyAction(prism, log, envelope, { audience: TERMS_AUDIENCE, now: Date.now(), window: TERMS_WINDOW }).catch(() => ({ allowed: false }));
    const p = envelope?.body?.payload ?? {};
    return v.allowed && envelope.body.action === action && p.kappa === textKappa(p.record);
  };
  // The person's terms as last verified here. The first Prism ID seen is the person's; another is refused, and an older
  // version never replaces a newer one, so the page can withhold news but never undo it.
  let personTerms = storage.get();
  async function takeTerms({ prism, log, terms, withdrawn }) {
    // With the device's own Prism ID known, only terms it signed count; without it, the first Prism ID seen is kept.
    if (own ? prism !== own : (personTerms && prism !== personTerms.prism)) return 'terms: not this person\'s Prism ID';
    if (!(await verified(prism, log, terms?.envelope, 'terms.set')) || terms.envelope.body.payload.record !== terms.record || terms.kappa !== textKappa(terms.record)) return 'terms: signature does not check';
    const f = fieldsOf(terms.record), version = Number(f.version);
    if (!Number.isSafeInteger(version) || version < 1) return 'terms: no version';
    let out = false;
    if (withdrawn) {
      if (!(await verified(prism, log, withdrawn.envelope, 'terms.withdraw')) || Number(fieldsOf(withdrawn.record).version) !== version) return 'terms: withdrawal does not check';
      out = true;
    }
    if (personTerms && (version < personTerms.version || (version === personTerms.version && personTerms.withdrawn && !out))) return 'terms: older than the terms already here';
    const choices = Object.fromEntries(CHOICES.map(c => [c, f[c] === undefined ? DEFAULTS[c] : (f[c] === 'yes' ? 1 : 0)]));
    personTerms = { prism, version, kappa: terms.kappa, choices, withdrawn: out };
    storage.set(personTerms);
    return 'terms: kept';
  }
  // A seller's listing, read once per provider: its name and its terms field, as MyTerms defines it.
  const listings = new Map();
  const listingOf = base => { if (!listings.has(base)) listings.set(base, Promise.resolve(listing(base)).catch(() => ({}))); return listings.get(base); };
  async function agreementOf(listing, name, t) {
    const a = listing?.terms;
    if (a?.agreement) {
      const { prism, records, envelope } = a.agreement;
      const p = envelope?.body?.payload ?? {}, f = fieldsOf(p.record ?? '');
      const [kappa, who] = (String(p.record ?? '').split('\n').find(l => l.startsWith('terms and party ')) ?? '').slice('terms and party '.length).split(' ');
      const valid = (await verified(prism, records, envelope, 'terms.agree')) && who === name && f.basis === 'signed' ? 1 : 0;
      const tag = kappa === t.kappa || tagOf(kappa) !== tagOf(t.kappa) ? tagOf(kappa) : tagOf(kappa) ^ 1;
      return { basis: 2, valid, version: Number(f.version) || 0, tag, practices: Object.fromEntries(PRACTICES.map(x => [x, f[x] === 'yes' ? 1 : 0])) };
    }
    // A stated policy is read here and compared by the terms app with the person's terms, or with its defaults when none
    // were saved, so it is valid either way.
    if (a?.policy) return { basis: 1, valid: 1, version: t.version, tag: tagOf(t.kappa), practices: Object.fromEntries(PRACTICES.map(x => [x, a.policy[x] ? 1 : 0])) };
    return { basis: 0, valid: 0, version: 0, tag: 0, practices: {} };
  }
  /** true, or the reason to show. Acts only on 0 (agreed) or 15 (no terms stated, and the person allows that). */
  async function termsAllow(base, seller) {
    try {
      const listing = await listingOf(base);
      const name = String(listing.name ?? seller).toLowerCase();
      const t = personTerms ? { set: true, ...personTerms } : { set: false, version: 0, kappa: '', choices: DEFAULTS, withdrawn: false };
      const a = await agreementOf(listing, name, t);
      const c = t.choices;
      const line = [1, 0, t.withdrawn ? 1 : 0, t.set ? 1 : 0, t.version, tagOf(t.kappa), a.basis, a.valid, a.version, a.tag,
        ...PRACTICES.map(x => a.practices[x] ?? 0),
        c.keep, c.log, c.train, c.share, c.track, c.copy, c.published, c.unstated ?? 1,
        // saved, last: 0 when the person never saved terms, so the terms app judges by its own default terms.
        t.set ? 1 : 0].join(' ');
      const [code, ...rest] = (await askTerms(line)).split('\n');
      const n = Number(code);
      return n === 0 || n === 15 ? true : (rest.join('\n').replaceAll('{name}', listing.label ?? listing.name ?? 'This provider').replaceAll('{version}', String(t.version)) || 'terms: refused');
    } catch { return 'terms: the check could not run'; }
  }
  return { take: takeTerms, allow: termsAllow, current: () => personTerms };
}
