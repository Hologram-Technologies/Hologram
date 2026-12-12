// Q's voice on holohub.io: hear, answer, speak, all on this device.
//
// Hearing is the browser's own speech recognition, used only in its on-device mode (processLocally): the default mode
// sends audio to a web service, so where the browser cannot hear on the device Q does not hear at all. Speaking uses
// only voices installed on the device (localService); a voice that would send the text away is never chosen.
// Turn-taking: Q's answer takes a few milliseconds, so the only waits are knowing the person has finished and the
// first sound. A turn ends after a short quiet in the live transcript; the person can interrupt Q at any time, and Q
// stops at once. The microphone's level, read on the device, drives the orb.
const Rec = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
const QUIET_MS = 650; // after the transcript stops changing, the turn is over
const lang = () => (navigator.language || "en-US");

/** "available", "downloadable" (the browser's own speech pack, after the person says yes), or "none". */
export async function voiceSupport() {
  if (!Rec || typeof Rec.available !== "function" || !("processLocally" in Rec.prototype)) return "none";
  try {
    const a = await Rec.available({ langs: [lang()], processLocally: true });
    return a === "available" ? "available" : a === "downloadable" || a === "downloading" ? "downloadable" : "none";
  } catch { return "none"; }
}
/** The person's yes to the browser's one-time speech pack download. */
export async function installVoice() {
  try { return await Rec.install({ langs: [lang()], processLocally: true }); } catch { return false; }
}

function localVoice() {
  const all = speechSynthesis.getVoices().filter((v) => v.localService);
  const mine = all.filter((v) => v.lang?.toLowerCase().startsWith(lang().slice(0, 2).toLowerCase()));
  const pool = mine.length ? mine : all;
  return pool.find((v) => /natural|neural|premium|enhanced/i.test(v.name)) ?? pool.find((v) => v.default) ?? pool[0] ?? null;
}
const plain = (t) => t.replace(/\*\*/g, "").replace(/^- /gm, "").replace(/\s+/g, " ").trim();
const words = (t) => plain(t).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").split(" ").filter(Boolean);

/**
 * One voice conversation. `onTurn(text)` answers the person's words and gives Q's reply as text (or null);
 * `onState(state, detail)` hears "listening", "heard" (with the words), "speaking", "ended"; `onLevel(0..1)`.
 */
export class Voice {
  constructor({ onTurn, onState, onLevel }) { Object.assign(this, { onTurn, onState, onLevel }); this.on = false; }

  async start() {
    this.on = true;
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    const ctx = (this.ctx = new AudioContext());
    const an = ctx.createAnalyser();
    an.fftSize = 512;
    ctx.createMediaStreamSource(this.stream).connect(an);
    const buf = new Float32Array(an.fftSize);
    const tick = () => {
      if (!this.on) return;
      an.getFloatTimeDomainData(buf);
      let sum = 0;
      for (const x of buf) sum += x * x;
      this.onLevel?.(Math.min(1, Math.sqrt(sum / buf.length) * 6));
      this.raf = requestAnimationFrame(tick);
    };
    tick();
    this.voice = localVoice();
    if (!this.voice) speechSynthesis.addEventListener?.("voiceschanged", () => { this.voice ??= localVoice(); }, { once: true });
    this.listen();
  }

  listen() {
    const r = (this.rec = new Rec());
    r.processLocally = true; // never the web service: if this cannot be honoured, start() throws and Q stays quiet
    r.continuous = true;
    r.interimResults = true;
    r.lang = lang();
    this.heard = "";
    r.onresult = (e) => {
      let text = "";
      for (let i = e.resultIndex; i < e.results.length; i++) text += e.results[i][0].transcript;
      text = text.trim();
      if (!text) return;
      if (this.speaking && this.isEcho(text)) return;
      if (this.speaking) this.hush(); // the person spoke over Q: Q stops at once
      this.heard = text;
      this.onState?.("heard", text);
      clearTimeout(this.quiet);
      this.quiet = setTimeout(() => this.endTurn(), QUIET_MS);
    };
    r.onerror = (e) => { if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "language-not-supported") this.stop(e.error); };
    r.onend = () => { if (this.on) { try { r.start(); } catch {} } };
    r.start();
    this.onState?.("listening");
  }

  isEcho(text) {
    const said = new Set(words(this.saying ?? ""));
    const w = words(text);
    return w.length > 0 && w.filter((x) => said.has(x)).length / w.length >= 0.6;
  }

  async endTurn() {
    const text = this.heard;
    this.heard = "";
    if (!text || !this.on) return;
    try { this.rec.abort(); } catch {} // drop what was heard; onend starts a fresh turn
    const reply = await this.onTurn(text);
    if (reply && this.on) this.say(reply); else this.onState?.("listening");
  }

  say(text) {
    const t = plain(text);
    if (!this.voice || !t) { this.onState?.("listening"); return; }
    this.saying = t;
    this.speaking = true;
    // The first sentence is spoken alone so the first sound comes as soon as it can; the rest follow it.
    const parts = t.match(/[^.!?]+[.!?]*\s*/g) ?? [t];
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p.trim());
      u.voice = this.voice;
      u.lang = this.voice.lang;
      u.rate = 1.05;
      if (i === 0) u.onstart = () => this.onState?.("speaking");
      if (i === parts.length - 1) u.onend = () => { this.speaking = false; this.saying = ""; if (this.on) this.onState?.("listening"); };
      speechSynthesis.speak(u);
    });
  }

  hush() { this.speaking = false; this.saying = ""; speechSynthesis.cancel(); }

  stop(reason) {
    this.on = false;
    clearTimeout(this.quiet);
    cancelAnimationFrame(this.raf);
    this.hush();
    try { this.rec?.abort(); } catch {}
    this.stream?.getTracks().forEach((t) => t.stop());
    this.ctx?.close();
    this.onLevel?.(0);
    this.onState?.("ended", reason);
  }
}
