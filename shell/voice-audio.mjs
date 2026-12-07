// The voice's microphone and speaker in a page: 16 kHz frames of 512 samples from an AudioWorklet (the browser's echo
// cancellation, noise suppression and gain control on), and sounds played one after another, stopped at once.

const CAPTURE = `class Capture extends AudioWorkletProcessor {
  constructor() { super(); this.ratio = sampleRate / 16000; this.at = 0; this.sum = 0; this.count = 0; this.frame = new Float32Array(512); this.n = 0; }
  process(inputs) {
    const x = inputs[0][0];
    if (!x) return true;
    for (let i = 0; i < x.length; i++) {
      this.sum += x[i]; this.count++; this.at += 1;
      if (this.at >= this.ratio) {
        this.at -= this.ratio; this.frame[this.n++] = this.sum / this.count; this.sum = 0; this.count = 0;
        if (this.n === 512) { this.port.postMessage(this.frame.slice()); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor("holospace-capture", Capture);`;

/** The audio context the voice runs in, its capture worklet added once. */
export async function openAudio() {
  const ctx = new AudioContext();
  await addCapture(ctx);
  return ctx;
}
async function addCapture(ctx) {
  const url = URL.createObjectURL(new Blob([CAPTURE], { type: "text/javascript" }));
  try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
}

/**
 * What is asked of the microphone: the browser's echo cancellation and noise suppression, and not its automatic gain.
 * Measured through Chromium's own capture path with a recording for its microphone (test/agents-voice.browser.test.mjs,
 * docs/SPEECH-TO-SPEECH-TEST.md section 12): with automatic gain 4 to 6 of 22 words were heard wrong, the first words
 * of each phrase lost while the gain settled; without it 3, every run. The transcriber does not need the level raised
 * (30 dB quieter, no more words wrong: section 9). A page may set globalThis.holospaceMicrophone to compare others.
 */
export const MICROPHONE = Object.freeze({ echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 });

/**
 * The microphone, frames to `onFrame` in order (each awaited before the next): { close(), rate }.
 * It is captured in an audio context of its own at 16 kHz, so the browser's own resampler makes the 16 kHz the
 * engines take (band-limited, as the worklet's averaging of every three samples is not). Where a browser will not
 * join a microphone to a context at another rate (Firefox), it is captured in `ctx` and averaged down as before.
 */
export async function openMicrophone(ctx, onFrame) {
  // A browser that gives a page no microphone (WebKit's Windows build, an insecure origin) is refused by name, never
  // left to a TypeError: the desktop app adds nothing here that a tab lacks (desktop-tauri/parity.json).
  if (typeof globalThis.navigator?.mediaDevices?.getUserMedia !== "function") {
    throw Object.assign(new Error("voice.microphone: this browser gives this page no microphone"), { code: "voice.microphone" });
  }
  await ctx.resume();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { ...MICROPHONE, ...(globalThis.holospaceMicrophone ?? {}) } });
  let own = null, source = null;
  try {
    own = new AudioContext({ sampleRate: 16000 });
    await addCapture(own);
    await own.resume();
    source = own.createMediaStreamSource(stream);
  } catch { await own?.close?.().catch(() => {}); own = null; }
  const at = own ?? ctx;
  source ??= ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(at, "holospace-capture");
  let chain = Promise.resolve();
  node.port.onmessage = (m) => { chain = chain.then(() => onFrame(m.data)).catch(() => {}); };
  source.connect(node);
  return { rate: at.sampleRate, close() { source.disconnect(); node.disconnect(); node.port.onmessage = null; for (const t of stream.getTracks()) t.stop(); own?.close?.().catch(() => {}); } };
}

/** The speaker: { play(sound) → Promise once it has played, stop() at once }. A sound is { samples, rate }. */
// A sound asked for while another plays begins on the sample where that one ends: a voice that gives its sound in
// pieces as it is made (voice-pocket.mjs) is then heard whole, with no break at a join.
export function openSpeaker(ctx) {
  const playing = new Set();
  let endsAt = 0;
  return {
    play: (sound) => new Promise((resolve) => {
      if (!sound?.samples?.length) return resolve();
      const buffer = ctx.createBuffer(1, sound.samples.length, sound.rate);
      buffer.copyToChannel(sound.samples, 0);
      const src = ctx.createBufferSource();
      src.buffer = buffer; src.connect(ctx.destination);
      const one = { src, resolve };
      src.onended = () => { playing.delete(one); resolve(); };
      playing.add(one);
      const at = Math.max(ctx.currentTime, endsAt);
      endsAt = at + buffer.duration;
      src.start(at);
    }),
    stop: () => { for (const one of playing) { try { one.src.stop(); } catch { /* it had ended */ } one.resolve(); } playing.clear(); endsAt = 0; },
  };
}
