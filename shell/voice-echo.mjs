// The answer's own echo, kept out of what the person is heard to say (docs/SPEECH-TO-SPEECH-TEST.md, section 9): a
// second voice under the person's is what makes the transcriber hear wrong words, and the commonest second voice is
// the assistant's own, from the speaker into the microphone.
//
// The page knows the words it is speaking. What is heard while it speaks is compared with them: if it is those words,
// it was the speaker and not the person, and it is answered as nothing heard (the loop then listens again, as it does
// after any silence). If it only begins with them (the audio kept from before the person spoke held the answer's
// voice), that beginning is taken off. Nothing here decides a turn: it says what was heard.

const words = (s) => String(s).toLowerCase().replace(/[^a-z0-9' ]+/g, " ").split(/\s+/).filter(Boolean);

/** The longest run of `heard`'s words found in order in `spoken` (a longest common subsequence), as a count. */
function inOrder(heard, spoken) {
  let row = new Array(spoken.length + 1).fill(0);
  for (const h of heard) {
    const next = [0];
    for (let j = 1; j <= spoken.length; j += 1) next[j] = h === spoken[j - 1] ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]);
    row = next;
  }
  return row[spoken.length];
}

/**
 * Whether `heard` is the assistant's own words: at least `share` of its words are, in order, among those in `spoken`.
 * One or two words are never called echo: "stop" and "no, wait" are what a person says over an answer.
 */
// `share` is 0.6: the echo of "The capital of France is Paris." is transcribed as "What is the capital of France?"
// (measured, four of its six words the answer's, in order); a person's own sentence shares few words with the answer.
export function isEcho(heard, spoken, { share = 0.6, least = 3 } = {}) {
  const h = words(heard), s = words(spoken);
  if (!s.length) return false;
  // A last word cut short ("The cap" for "The capital of France", measured) is sound that was stopped, not a person:
  // the answer's own voice, cut when it was taken for an interruption. With every word before it the answer's: echo.
  const last = h[h.length - 1] ?? "";
  const whole = h.length >= 2 && !s.includes(last) ? s.find((w) => cutShort(last, w)) : null;
  // (In up to four words, that word and one more of the answer's before it are enough: "What the cap", "What if the
  // cap", each measured. In more, all but one.)
  if (whole) { const same = inOrder([...h.slice(0, -1), whole], s); return h.length <= 4 ? same >= 2 : same >= h.length - 1; }
  if (h.length < least) return false;
  // The answer begins with a piece of a few words, so its echo may be three or four words with one misheard ("But the
  // capital." for "The capital of France", measured): then all but one, with a long word among them, is enough.
  if (h.length <= 4) return inOrder(h, s) >= h.length - 1 && h.some((w) => w.length >= 5 && s.includes(w));
  return inOrder(h, s) / h.length >= share;
}

/** A word of the answer stopped part way, as it is transcribed: shorter, and beginning as the word does ("cap", "cat", "cowr" for "capital", each measured). */
// Or another word that begins as it does ("captain" for "capital", measured): the rest was guessed from a sound that stopped.
const cutShort = (heard, word) => heard.length >= 3 && heard !== word && ((word.length > heard.length + 1 && word.startsWith(heard.slice(0, 2))) || word.startsWith(heard.slice(0, 3)));

/** Two words that are one word misheard: the same, or within two letters of each other when both are long. */
function near(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 2) return false;
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] <= (Math.min(a.length, b.length) >= 5 ? 2 : 1);
}

/**
 * Whether a few words that stopped as the answer's sound was stopped are the answer's echo: four words at most, one
 * of them the answer's (whole, or cut short). Told by when it stopped, not only by its words: the same echo is
 * transcribed as "The cap", "What the", "What the cow", "What if the cap" (each measured), and no list of such
 * mishearings ends. "Stop" and "No, wait" share no word with the answer and are kept.
 */
export function stoppedWithAnswer(heard, spoken) {
  const h = words(heard), s = words(spoken);
  return h.length > 0 && h.length <= 4 && h.some((w) => s.includes(w) || s.some((x) => cutShort(w, x)));
}

/**
 * `heard` without the assistant's own words at its beginning: the longest run of its first words (two at least) that
 * is a run of `spoken`'s words, word for word or nearly, is taken off. "capital of Frank. Stop, not that." after
 * "The capital of France is Paris." gives "Stop, not that."
 */
export function withoutEchoAtStart(heard, spoken, { least = 2, most = 16 } = {}) {
  const parts = String(heard).trim().split(/\s+/).filter(Boolean);
  const h = parts.map((p) => words(p).join("")), s = words(spoken);
  let take = 0;
  for (let k = Math.min(most, h.length - 1); k >= least && !take; k -= 1) {
    for (let at = 0; at + k <= s.length && !take; at += 1) {
      let same = true;
      // The last of them may be a word cut short ("The cap stop, not that": the answer's voice, stopped mid-word).
      for (let i = 0; i < k && same; i += 1) same = h[i] !== "" && (near(h[i], s[at + i]) || (i === k - 1 && cutShort(h[i], s[at + i])));
      if (same) take = k;
    }
  }
  return take ? parts.slice(take).join(" ") : String(heard).trim();
}

/**
 * Wraps the voice and the transcriber: { tts, stt }. `tts` remembers what it was asked to say in the last `windowMs`;
 * `stt(samples, { overAnswer })` answers "" for what began over the answer and is the answer's own words, takes those
 * words off its beginning otherwise, and tells `onEcho(text)` what it took for echo.
 */
export function echoGuard({ tts, stt, windowMs = 30000, onEcho = () => {}, now = () => performance.now() }) {
  let said = []; // [at, sentence]
  const noted = (text) => { const t = now(); said = said.filter(([at]) => t - at < windowMs); said.push([t, text]); };
  return {
    tts: Object.assign((text, opts) => { noted(text); return tts(text, opts); }, typeof tts.stream === "function" ? { stream: (text, opts) => { noted(text); return tts.stream(text, opts); }, manners: tts.manners ?? [] } : {}),
    stt: async (samples, opts = {}) => {
      const text = await stt(samples, opts);
      if (!opts.overAnswer) return text;
      const t = now();
      const spoken = said.filter(([at]) => t - at < windowMs).map(([, s]) => s).join(" ");
      if (isEcho(text, spoken) || (opts.endedWithAnswer && stoppedWithAnswer(text, spoken))) { onEcho(text); return ""; }
      const rest = withoutEchoAtStart(text, spoken);
      if (rest !== String(text).trim()) onEcho(String(text).trim().slice(0, String(text).trim().length - rest.length).trim());
      return rest;
    },
  };
}
