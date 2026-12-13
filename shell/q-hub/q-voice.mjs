// Q's voice on holohub.io: Hologram's own voice, as it is (shell/ide-voice.mjs and the modules it opens), in this tab.
//
// Nothing here is a voice engine. Hologram's is used whole: voice activity by Silero, the end of a turn by Smart Turn,
// hearing by Moonshine or Parakeet, speaking by Kokoro or Pocket TTS, onnxruntime-web, each on the best hardware the
// device has, every step decided by Hologram's voice kernel. Its files are pinned by the BLAKE3 label of their piece
// tables (shell/models/), fetched once on the person's yes, every 1 MiB piece checked, and kept on this device, so the
// voice opens again offline. Audio and words never leave the device: the engines run here, and Q's answer is Q's
// kernel's, in this tab.
//
// This file only adapts: it opens Hologram's kernels and store, starts and stops the voice, passes each thing the
// person said to Q and Q's answer back to be spoken, and tells the panel the voice's state and level.
const SHELL = new URL("../", import.meta.url);
const bytesAt = async (path) => {
  const r = await fetch(new URL(path, SHELL));
  if (!r.ok) throw new Error(`${path}: ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
};

let opening = null;
/** Hologram's voice, opened once per tab: its kernels (each checked against its pinned labels), its store, the voice. */
function hologramVoice() {
  opening ??= (async () => {
    const [{ openKernels, onDemandOf }, { openStore, bestBacking }, { ideVoice }, { openPinnedVoice }] = await Promise.all([
      import("../kernel.mjs"), import("../store.mjs"), import("../ide-voice.mjs"), import("../voice-models.mjs")]);
    const pinned = await (await fetch(new URL("kernels/kernel.json", SHELL))).json();
    const kernels = await openKernels({ holoBytes: await bytesAt(pinned.holo), pin: pinned.blake3, sha256: pinned.sha256, vectors: pinned.vectors, onDemand: onDemandOf(pinned, bytesAt) });
    const store = openStore(await bestBacking(), kernels);
    // A website asks for less than the app: the smaller hearing (Moonshine Base, 67 MB) and no streaming voice, which
    // needs four threads a page that is not cross-origin isolated does not have. The voice is the GPU's where there is
    // one, else the CPU's, as Hologram chooses; everything else is Hologram's own choice.
    const pinned_ = (o) => openPinnedVoice({ ...o, large: false, stream: false });
    return ideVoice({ kernels, store, privacy: "private", tables: new URL("models/", SHELL).href, parts: { pinned: pinned_ } });
  })().catch((error) => { opening = null; throw error; });
  return opening;
}

/**
 * One voice conversation in Q's panel.
 *   onTurn(text)    answers what the person said; gives Q's reply as plain text, or null.
 *   onAsk(megabytes) the one-time download: resolves true on the person's yes.
 *   onState(state, detail)  "loading" (text), "listening", "hearing", "heard" (the words so far), "thinking",
 *                   "speaking", "error" (message), "ended".
 *   onLevel(0..1)   how loud the microphone is, while it listens.
 */
export class Voice {
  constructor({ onTurn, onAsk, onState, onLevel }) { Object.assign(this, { onTurn, onAsk, onState, onLevel }); this.on = false; }

  async start() {
    this.on = true;
    this.onState?.("loading");
    const voice = (this.voice = await hologramVoice());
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
    if (e.event === "state" && ["listening", "hearing", "transcribing", "thinking", "speaking"].includes(e.state)) this.onState?.(e.state === "transcribing" ? "thinking" : e.state);
    if (e.event === "heard") this.answer(e.text);
  }

  // What the person said goes to Q's kernel in this tab; its answer is given back to the voice, which speaks it.
  async answer(text) {
    this.onState?.("heard", text);
    let reply = null;
    try { reply = await this.onTurn?.(text); } catch {}
    const into = this.voice?.speak({ mark: "voice" });
    if (!into) return;
    if (reply) into.text(reply);
    into.done();
  }

  async stop(reason) {
    if (!this.on) return;
    this.on = false;
    this.onLevel?.(0);
    try { await this.voice?.call({ action: "stop" }); } catch {}
    this.onState?.("ended", reason);
  }
}
