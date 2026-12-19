// Q's voice on holohub.io: Hologram's own voice, as it is (hosts/web/ide-voice.mjs and the modules it opens), in this tab.
//
// Nothing here is a voice engine. Hologram's is used whole: voice activity by Silero, the end of a turn by Smart Turn,
// hearing by Moonshine or Parakeet, speaking by Kokoro, onnxruntime-web, each on the best hardware the device has,
// every step decided by Hologram's voice kernel. Its files are pinned by the BLAKE3 label of their piece tables
// (hosts/web/models/), fetched once on the person's yes, every 1 MiB piece checked, and kept on this device, so the voice
// opens again offline. Audio and words never leave the device: the engines run here, and Q's answer is Q's kernel's.
//
// In every language Q reads: which engine hears the person's language is the voice kernel's tongue word (HK-101), and
// which voice speaks an answer's language its utter word (HK-102). What each language is (its family, and the tags a
// device's voice for it is named by) is Q's kernel's, in its view. A language no engine here hears is typed and its
// answers still spoken; one no voice here speaks is shown. A device's own voice is used only where it runs on the
// device (localService), never one that sends the words away.
//
// This file only adapts: it opens Hologram's kernels and store, starts and stops the voice, passes each thing the
// person said to Q and Q's answer back to be spoken, and tells the panel the voice's state and level.
const SHELL = new URL("../", import.meta.url);
const bytesAt = async (path) => {
  const r = await fetch(new URL(path, SHELL));
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
};

let kernelsOpening = null;
/** Hologram's kernels, opened once per tab, each checked against its pinned labels. */
export function hologramKernels() {
  kernelsOpening ??= (async () => {
    const { openKernels, onDemandOf } = await import("../kernel.mjs");
    const pinned = await (await fetch(new URL("kernels/kernel.json", SHELL))).json();
    return openKernels({ holoBytes: await bytesAt(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytesAt) });
  })().catch((error) => { kernelsOpening = null; throw error; });
  return kernelsOpening;
}

const voices = new Map();
/**
 * Hologram's voice, opened once per tab for each transcriber: the smaller (Moonshine, English) or the larger
 * (Parakeet, English and the European languages it was made for). A website asks for no streaming voice, which needs
 * four threads a page that is not cross-origin isolated does not have.
 */
function hologramVoice(large) {
  if (!voices.has(large)) voices.set(large, (async () => {
    const [kernels, { openStore, bestBacking }, { ideVoice }, { openPinnedVoice }, { openLocalVoice }] = await Promise.all([
      hologramKernels(), import("../store.mjs"), import("../ide-voice.mjs"), import("../voice-models.mjs"), import("../voice-local.mjs")]);
    const store = openStore(await bestBacking(), kernels);
    // Parakeet is fetched whole before the voice opens: its first, quicker stage would be the English transcriber.
    const pinned = (o) => openPinnedVoice({ ...o, large, stream: false, quick: large ? false : o.quick });
    // The transcriber the tongue word chose, from the first word heard: never the English one for another language.
    const local = (o) => openLocalVoice({ ...o, large, stream: false });
    return ideVoice({ kernels, store, privacy: "private", tables: new URL("models/", SHELL).href, parts: { pinned, local } });
  })().catch((error) => { voices.delete(large); throw error; }));
  return voices.get(large);
}

/** The device's own voice for a language, if it has one that runs on the device: tags are BCP 47 prefixes, most usual first. */
function deviceVoice(tags) {
  const all = globalThis.speechSynthesis?.getVoices?.() ?? [];
  for (const tag of String(tags ?? "").split(" ").filter(Boolean)) {
    const v = all.find((x) => x.localService && x.lang.toLowerCase().replace("_", "-").startsWith(tag.toLowerCase()));
    if (v) return v;
  }
  return null;
}
// Voices load after the page on some browsers: wait for them once, briefly.
const voicesReady = () => new Promise((done) => {
  const s = globalThis.speechSynthesis;
  if (!s || s.getVoices().length) return done();
  s.addEventListener?.("voiceschanged", () => done(), { once: true });
  setTimeout(done, 800);
});

/** Which engine hears a language here, and which voice speaks it: the voice kernel's words, given what this device has. */
export async function voicePlan(words) {
  const kernels = await hologramKernels();
  const { ask } = await import("../agent-kernel.mjs");
  const { largeHearingHere } = await import("../voice-local.mjs");
  await voicesReady();
  const large = (await largeHearingHere(kernels)) ? "yes" : "no";
  const hears = await ask(kernels, "tongue", { family: words.family, large, whisper: "absent" });
  const mine = deviceVoice(words.speech);
  const says = await ask(kernels, "utter", { family: words.family === "english" ? "english" : "other", kokoro: words.family === "english" ? "yes" : "no", system: mine ? "yes" : "no" });
  return { hears, says, deviceVoice: mine };
}

/**
 * One voice conversation in Q's panel.
 *   wordsOf(lang?)  Q's view words for a language (the site's when none is given): family and speech tags.
 *   langOf(text)    the language index Q answered `text` in, after onTurn.
 *   onTurn(text)    answers what the person said; gives { text, lang } (Q's reply as plain text, and its language), or null.
 *   onAsk(megabytes) the one-time download: resolves true on the person's yes.
 *   onState(state, detail)  "loading" (text), "listening", "hearing", "heard" (the words so far), "thinking",
 *                   "speaking", "typed" (no engine hears this language: type, answers are spoken), "shown" (the answer
 *                   is shown, not spoken), "error" (message), "ended".
 *   onLevel(0..1)   how loud the microphone is, while it listens.
 */
export class Voice {
  constructor({ wordsOf, onTurn, onAsk, onState, onLevel }) { Object.assign(this, { wordsOf, onTurn, onAsk, onState, onLevel }); this.on = false; this.typed = false; }

  async start() {
    this.on = true;
    this.onState?.("loading");
    const plan = await voicePlan(await this.wordsOf());
    if (plan.hears === "none") {
      // No transcriber here was made for this language: the person types, and Q's answers are spoken.
      this.typed = true;
      this.onState?.("typed");
      return;
    }
    const voice = (this.voice = await hologramVoice(plan.hears === "parakeet"));
    const tell = (e) => this.event(e);
    let r = await voice.call({ action: "start", approval: false }, tell);
    if (r.answer === "ask") {
      if (!(await this.onAsk?.(Math.max(1, Math.round((r.size ?? 0) / 1e6))))) return this.stop("declined");
      this.onState?.("loading");
      r = await voice.call({ action: "start", approval: true }, tell);
    }
    if (r.answer !== "listening") throw new Error(r.message ?? `the voice did not open (${r.answer})`);
    if (!this.on) await voice.call({ action: "stop" });
    else this.onState?.("listening");
  }

  event(e) {
    if (!this.on || e?.kind !== "voice") return;
    if (e.event === "loading") this.onState?.("loading", e.text);
    if (e.event === "level") this.onLevel?.(e.value);
    if (e.event === "partial") this.onState?.("heard", e.text);
    if (e.event === "error") this.onState?.("error", e.message);
    // The person speaking over the device's own voice stops it, as they stop Hologram's.
    if (e.event === "state" && e.state === "hearing" && this.saying) { globalThis.speechSynthesis?.cancel(); this.saying = null; }
    if (e.event === "state" && ["listening", "hearing", "transcribing", "thinking", "speaking"].includes(e.state)) this.onState?.(e.state === "transcribing" ? "thinking" : e.state);
    if (e.event === "heard") {
      // What the microphone heard of the device's own voice is not the person: it is dropped, as Hologram's own echo is.
      if (this.lastSaid && sameWords(e.text, this.lastSaid)) return;
      this.answer(e.text);
    }
  }

  // What the person said goes to Q's kernel in this tab; its answer is spoken in its own language.
  async answer(text) {
    this.onState?.("heard", text);
    let reply = null;
    try { reply = await this.onTurn?.(text); } catch {}
    const into = this.voice?.speak({ mark: "voice" });
    if (!reply?.text) { into?.done(); return; }
    const plan = await voicePlan(await this.wordsOf(reply.lang));
    if (plan.says === "kokoro" && into) { into.text(reply.text); into.done(); return; }
    into?.done();
    this.say(reply.text, plan);
  }

  /** Speaks a typed question's answer, while the voice is on for a language no engine here hears. */
  async read(reply) {
    if (!this.on || !reply?.text) return;
    this.say(reply.text, await voicePlan(await this.wordsOf(reply.lang)));
  }

  say(text, plan) {
    if (plan.says !== "system" || !plan.deviceVoice) { this.onState?.("shown"); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.voice = plan.deviceVoice;
    u.lang = plan.deviceVoice.lang;
    this.saying = u;
    this.lastSaid = text;
    u.onstart = () => this.onState?.("speaking");
    u.onend = u.onerror = () => { if (this.saying === u) { this.saying = null; this.onState?.(this.typed ? "typed" : "listening"); } };
    globalThis.speechSynthesis.speak(u);
  }

  async stop(reason) {
    if (!this.on) return;
    this.on = false;
    this.typed = false;
    globalThis.speechSynthesis?.cancel();
    this.onLevel?.(0);
    try { await this.voice?.call({ action: "stop" }); } catch {}
    this.onState?.("ended", reason);
  }
}

/** Whether what was heard is the answer just spoken: most of its words are the answer's. */
function sameWords(heard, said) {
  const words = (t) => String(t).toLowerCase().normalize("NFC").split(/[\s\p{P}]+/u).filter(Boolean);
  const h = words(heard), s = new Set(words(said));
  return h.length > 0 && h.filter((w) => s.has(w)).length / h.length >= 0.6;
}
