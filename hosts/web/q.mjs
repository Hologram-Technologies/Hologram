// Q on the desktop: Hologram's voice assistant. Its orb rests in the corner; a click, or Ctrl+Shift+Space, opens it.
// Speak or type: Q does what it is asked on the desktop itself (q/commands.mjs) and says so, and hands any other
// question or piece of work to its own window (agents.html): the same Q, with the whole conversation and its agents.
//
// Q hears and speaks in the tab, on this device (ide-voice.mjs and the voice kernel: Silero, Moonshine, Q's own voice):
// nothing said leaves the device. The voice's files are fetched once, with the person's yes, each verified by BLAKE3,
// and kept, so Q talks again at once, offline too. Its engines run where this device runs them best (the place word:
// WebGPU where it answers right, threads otherwise). The orb is Hologram OS's (q/orb.mjs): WebGPU on a worker at the
// screen's own pixel density, else WebGL 2, else its still image.
import { mountOrb } from "./q/orb.mjs";
import { understand, wake } from "./q/commands.mjs";
import { desktopLocks as politeLocks } from "./polite-locks.mjs";

const HOTKEY = (e) => e.code === "Space" && e.shiftKey && (e.ctrlKey || e.metaKey) && !e.altKey;

/**
 * `desktop` is what Q may do: { windows, desk, wallpaper, pop(id), click(selector) }. `runtime()` opens the shared
 * Holospace runtime (its kernels and store), which the voice needs.
 */
export function startQ({ desktop, runtime }) {
  const $ = (id) => document.getElementById(id);
  const sheet = $("q"), corner = $("q-btn"), form = $("q-form"), input = $("q-input"), mic = $("q-mic");
  const stateLine = $("q-state"), heardLine = $("q-heard"), replyLine = $("q-reply"), ask = $("q-ask"), get = $("q-get");
  let mode = "idle", level = 0;

  // ---- The orbs: the corner's, and the sheet's larger one. Each is drawn only while it can be seen. ----
  const orbs = {};
  const orbFor = (box) => {
    const canvas = box.querySelector("canvas"), still = box.querySelector("img");
    const orb = mountOrb(canvas, { debug: true });
    orb.onLevel = () => { still.style.opacity = "0"; };
    if (orb.mode === "webgl") setTimeout(() => { still.style.opacity = "0"; }, 400);
    return orb;
  };
  const showOrb = (name, on) => {
    const box = name === "corner" ? corner.querySelector(".q-orb") : sheet.querySelector(".q-orb");
    if (on && !orbs[name]) orbs[name] = orbFor(box);
    if (on) orbs[name]?.resume?.(); else orbs[name]?.pause?.();
  };
  // The orb follows Q: idle, listening (to the real sound), thinking, speaking (in beats, as words are said).
  let beat = 0;
  const signal = () => orbs.sheet?.signal?.({ mode, ...(mode === "listening" || mode === "speaking" ? { level } : {}) });
  const setMode = (next) => {
    mode = next;
    clearInterval(beat);
    if (mode === "speaking") {
      let pulse = 1;
      beat = setInterval(() => { pulse = Math.random() < 0.28 ? 0.6 + Math.random() * 0.4 : pulse * 0.8; level = 0.15 + 0.75 * pulse; signal(); }, 60);
    } else if (mode !== "listening") level = 0;
    signal();
    sheet.dataset.mode = mode;
  };

  // ---- Opening and closing. ----
  const isOpen = () => !sheet.hidden;
  const open = ({ listen = true } = {}) => {
    if (!document.body.classList.contains("in-session")) return;
    for (const menu of document.querySelectorAll(".pop:popover-open")) menu.hidePopover();
    sheet.hidden = false;
    document.body.classList.add("q-open");
    showOrb("sheet", true);
    showOrb("corner", false);
    setMode(mode);
    input.focus({ preventScroll: true });
    // Once Q has its voice, opening it is enough: it listens. Otherwise its code is fetched while the person reads
    // (never the runtime: that waits for the press, see politeLocks).
    if (listen && voiceReady()) talk();
    else import(new URL("./ide-voice.mjs", import.meta.url).href).catch(() => {});
  };
  const close = () => {
    notNow?.();
    sheet.hidden = true;
    document.body.classList.remove("q-open");
    showOrb("sheet", false);
    showOrb("corner", true);
    // With "Hey Q" on, the microphone stays open for the wake words alone; otherwise it closes with Q.
    if (wakeOn() && listening) { setMode("idle"); paintCorner(); } else stop();
  };
  corner.addEventListener("click", () => (isOpen() ? close() : open()));
  // Q is a layer over the desktop: a click on the desktop behind it closes it, as Esc does.
  sheet.addEventListener("pointerdown", (e) => { if (e.target === sheet || e.target.matches(".q-center, .q-bottom, .q-halo")) close(); });
  addEventListener("keydown", (e) => {
    if (HOTKEY(e)) { e.preventDefault(); isOpen() ? close() : open(); }
    else if (e.key === "Escape" && isOpen() && !ask.contains(document.activeElement)) close();
  });
  // Inside an app's window the keys reach that app's page: the window manager passes Q's key on (wm.mjs).
  addEventListener("q:toggle", () => (isOpen() ? close() : open()));
  for (const item of document.querySelectorAll("[data-q]")) item.addEventListener("click", () => { for (const m of document.querySelectorAll(".pop:popover-open")) m.hidePopover(); open(); });
  // The corner orb is drawn once the desktop is the person's (logged in or a guest).
  new MutationObserver(() => showOrb("corner", document.body.classList.contains("in-session") && !isOpen())).observe(document.body, { attributes: true, attributeFilter: ["class"] });
  document.addEventListener("visibilitychange", () => { for (const o of Object.values(orbs)) document.hidden ? o.pause?.() : null; if (!document.hidden) showOrb(isOpen() ? "sheet" : "corner", document.body.classList.contains("in-session")); });

  // ---- What Q says on the sheet. ----
  const STATE_TEXT = { idle: "", listening: "Listening", thinking: "Thinking", speaking: "" };
  const show = ({ state, heard, reply } = {}) => {
    if (state !== undefined) stateLine.textContent = state;
    if (heard !== undefined) { heardLine.textContent = heard; heardLine.classList.remove("partial"); }
    if (reply !== undefined) replyLine.textContent = reply;
  };

  // ---- The voice: loaded at the first press, and kept. ----
  let voice = null, voiceOpening = null, listening = false, readyOnce = false;
  // Once the person has said yes to Q's voice on this device, opening Q is enough: it listens at once.
  const KEPT = "holo.q.voice";
  const voiceReady = () => readyOnce || (() => { try { return localStorage.getItem(KEPT) === "1"; } catch { return false; } })();
  const voiceOf = () => (voiceOpening ??= (async () => {
    const h = await runtime();
    // Opening it may have taken the store's lock: it goes back at once, and is taken only for a download (below).
    politeLocks.release();
    const { ideVoice } = await import(new URL("./ide-voice.mjs", import.meta.url).href);
    return (voice = ideVoice({ kernels: h.kernels, store: h.store }));
  })().catch((error) => { voiceOpening = null; throw error; }));

  // Q holds the store's lock only while its voice is fetched and kept, then gives it back (polite-locks.mjs).
  let releaseTimer = 0;
  const releaseSoon = (ms) => { clearTimeout(releaseTimer); releaseTimer = setTimeout(() => politeLocks.release(), ms); };
  const onVoice = (e) => {
    if (e.kind !== "voice") return;
    if (e.event === "loading" && e.behind) clearTimeout(releaseTimer);
    if (e.event === "ready") releaseSoon(e.upgraded ? 0 : 4000);
    if (e.event === "loading" && e.behind && /did not open/.test(e.text ?? "")) releaseSoon(0);
    if (e.event === "loading" && !e.behind) show({ state: e.text });
    else if (e.event === "ready") { readyOnce = true; if (!e.upgraded) show({ state: STATE_TEXT.listening }); }
    else if (e.event === "state") {
      const s = e.state;
      setMode(s === "listening" || s === "hearing" ? "listening" : s === "thinking" ? "thinking" : s === "speaking" ? "speaking" : "idle");
      if (s === "listening" && !e.note) show({ state: STATE_TEXT.listening });
      else if (s === "thinking") show({ state: STATE_TEXT.thinking });
      else if (s === "speaking") show({ state: "" });
      if (s === "idle" || s === "stopped") { listening = false; paintMic(); }
    } else if (e.event === "level") { level = e.value; signal(); }
    else if (e.event === "partial") { heardLine.textContent = e.text; heardLine.classList.add("partial"); }
    else if (e.event === "heard") heard(e.text);
    else if (e.event === "error") show({ state: "Q's voice stopped. Press the microphone to try again." });
  };

  const paintMic = () => {
    mic.classList.toggle("on", listening);
    mic.setAttribute("aria-pressed", String(listening));
    mic.setAttribute("aria-label", listening ? "Stop talking" : "Talk to Q");
  };
  async function talk(approval = false) {
    if (listening) return;
    show({ state: approval ? "Getting Q's voice…" : "Starting…" });
    setMode("thinking");
    let result;
    try {
      const v = await voiceOf();
      result = await v.call({ action: "start", approval }, onVoice);
    } catch (error) { result = { answer: "refuse", message: String(error?.message ?? error) }; }
    if (result.answer === "listening") { paintCorner(); try { localStorage.setItem(KEPT, "1"); } catch { /* asked again next time */ } listening = true; readyOnce = true; ask.hidden = true; paintMic(); setMode("listening"); show({ state: STATE_TEXT.listening }); return; }
    setMode("idle");
    if (result.answer === "ask") {
      // The first time: Q's voice is a download, so the person says yes to it, knowing its size.
      $("q-size").textContent = result.size ? ` · ${result.size >= 1e9 ? `${(result.size / 1e9).toFixed(1)} GB` : `${Math.round(result.size / 1e6)} MB`}, once` : "";
      ask.hidden = false;
      get.focus();
      show({ state: "" });
    } else if (/store\.locked|open for writing/.test(result.message ?? "")) show({ state: "Q's voice is kept where your open apps write. Close them for a moment, then press the microphone." });
    else show({ state: result.message?.includes("microphone") ? "Q needs the microphone to hear you. You can type instead." : "Q can't hear on this device right now. You can type instead." });
  }
  async function stop() {
    if (!listening) return;
    listening = false;
    corner.classList.remove("awake");
    paintMic();
    await voice?.call({ action: "stop" }).catch(() => {});
    setMode("idle");
    show({ state: STATE_TEXT.idle });
  }
  mic.addEventListener("click", () => (listening ? stop() : talk()));
  // The download is kept in the store: Q takes its lock for it, where no app holds it (see polite-locks.mjs).
  get.addEventListener("click", async () => { ask.hidden = true; await politeLocks.hold(); talk(true); });
  // Not now is no answer: typing, or closing Q, lets the question go.
  const notNow = () => { if (!ask.hidden) { ask.hidden = true; politeLocks.release(); } };
  input.addEventListener("input", notNow);

  // ---- Doing what was asked. ----
  // On the screen, a number keeps its unit on its line ("165 Hz", "2560 × 1440").
  const tidy = (text) => String(text).replace(/(\d)\s(?=(Hz|GB|MB|cores|percent|×)|×)/g, "$1 ").replace(/×\s(?=\d)/g, "× ");
  const say = (text, spoken) => {
    show({ reply: tidy(text), state: "" });
    if (!text) return;
    const out = spoken ? voice?.speak({ mark: "voice" }) : null;
    if (out) { out.text(text); out.done(); }
  };
  // What the microphone heard. With Q open, it is for Q. With Q closed (listening for "Hey Q"), only what begins with
  // the wake words is: the rest is let go at once, answered with nothing and never sent anywhere.
  function heard(text) {
    if (isOpen()) { handle(wake(text) ?? text, { spoken: true }); return; }
    const rest = wake(text);
    if (rest === null) { voice?.speak({ mark: "voice" })?.done(); return; }
    open({ listen: false });
    if (rest) handle(rest, { spoken: true });
    else say("Yes?", true);
  }

  // ---- "Hey Q": listening for the wake words while Q is closed, if the person turns it on. ----
  const WAKE = "holo.q.wake";
  const wakeOn = () => { try { return localStorage.getItem(WAKE) === "1"; } catch { return false; } };
  const wakeBox = $("q-wake");
  const paintCorner = () => corner.classList.toggle("awake", wakeOn() && listening);
  const paintWake = () => wakeBox.setAttribute("aria-pressed", String(wakeOn()));
  paintWake();
  wakeBox.addEventListener("click", async () => {
    try { localStorage.setItem(WAKE, wakeOn() ? "0" : "1"); } catch { /* this visit only */ }
    paintWake();
    wakeBox.checked = wakeOn();
    // On: Q listens now (asking first for its voice, the first time). Off: closing Q closes the microphone again.
    if (wakeBox.checked && !listening) await talk();
    if (listening) show({ state: wakeBox.checked ? "Say “Hey Q” any time" : STATE_TEXT.listening });
    paintCorner();
  });
  // After a reload, the microphone may start only once the person has touched the page (the browser's rule for sound).
  const wakeLater = () => {
    if (!wakeOn() || listening || !document.body.classList.contains("in-session")) return;
    talk().then(paintCorner);
  };
  addEventListener("pointerdown", wakeLater, { once: true, capture: true });
  addEventListener("keydown", wakeLater, { once: true, capture: true });

  // One Q: what holohub.io's Q answers is asked of the same kernel word here, with this place's facts as data: the page
  // is the Hologram app (7), and the level is the one this desktop passes (Read until the person's signed
  // setting reaches the app). A question the kernel recognises is answered by it, in the asker's language; anything
  // else is first a desktop command (q/commands.mjs: open an app, the time, lock), which is not yet in the kernel.
  const APP_LEVEL = 1;
  async function askQ(text) {
    let words = "", bytes = 0;
    for (const ch of String(text).slice(0, 1800).normalize("NFC").toLowerCase()) {
      const c = ch.codePointAt(0), n = c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
      if (bytes + n > 900) break;
      words += (c <= 0x1f && c !== 0x0a) || c === 0x7f ? " " : ch; bytes += n;
    }
    // The shell's pinned kernels (kernels/kernel.json), opened once and shared; Q's word is in the agent kernel.
    const { openPinnedKernels } = await import(new URL("./api.mjs", import.meta.url).href);
    const out = await (await openPinnedKernels()).q.decide(`1 7 ${APP_LEVEL} 1 0 0 0 0 0\n${words}`);
    const [head, , , , ...rest] = String(out).split("\n");
    const [answer, intent, machine] = head.split(" ").map(Number);
    if (!Number.isInteger(intent)) return null;
    return { answer, intent, machine: machine === 1, text: rest.join("\n").replace(/\{\d\}/g, "").replace(/\*\*/g, "") };
  }

  async function handle(text, { spoken = false } = {}) {
    show({ heard: text });
    const names = desktop.desk.items().map((i) => i.name.toLowerCase());
    const act = understand(text, { names });
    // A desktop command (open, time, lock...) is still done here; what used to go to Q's window is asked of Q first.
    if (act.do === "ask") {
      const q = await askQ(text).catch(() => null);
      if (q && q.intent !== 0) { say(q.text, spoken); if (q.machine) show({ state: "Machine translation, not yet reviewed." }); return; }
    }
    const reply = await perform(act).catch(() => "That didn't work. Try again?");
    if (!spoken && act.do !== "ask") keepFocus();
    say(reply ?? act.say ?? "", spoken);
    if (act.do === "dismiss") setTimeout(close, reply ? 1800 : 0);
  }
  // An app that opens may take the keyboard as it loads: while Q is open, the next few seconds' focus stays with Q,
  // so the person can go on typing to it. (Work handed to Q's window gives the keyboard to that window.)
  let guardUntil = 0;
  const keepFocus = () => { guardUntil = performance.now() + 4000; };
  addEventListener("blur", () => { if (isOpen() && performance.now() < guardUntil) setTimeout(() => input.focus({ preventScroll: true }), 0); });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    handle(text);
  });

  async function perform(act) {
    const { windows, desk, wallpaper } = desktop;
    const target = (app) => (app && windows.isOpen(app) ? app : windows.front());
    switch (act.do) {
      case "open": windows.launch(act.app, act.url ?? null); return act.say;
      case "open-item": return desk.openNamed(act.name) ? act.say : `I couldn't find ${act.name}.`;
      case "close": { const id = target(act.app); if (!id) return "Nothing is open."; windows.close(id); return act.say; }
      case "minimise": { const id = target(act.app); if (!id) return "Nothing is open."; windows.minimise(id); return act.say; }
      case "maximise": { const id = target(act.app); if (!id) return "Nothing is open."; windows.snapTo(id, "full"); return act.say; }
      case "snap": {
        let id = target(act.app);
        if (!id && act.app) { windows.launch(act.app); id = act.app; }
        if (!id) return "Nothing is open to move.";
        windows.snapTo(id, act.place);
        return act.say;
      }
      case "side-by-side": {
        const shown = windows.list().filter((w) => !w.min).map((w) => w.id);
        if (!shown.length) return "Nothing is open.";
        windows.snapTo(shown[0], "left");
        if (shown[1]) windows.snapTo(shown[1], "right");
        return act.say;
      }
      case "desktop": windows.showDesktop(); return act.say;
      case "close-all": for (const w of windows.list()) windows.close(w.id); return act.say;
      case "wallpaper": {
        if (!act.topic) { desktop.panels.open("wallpaper"); return act.say; }
        const photo = await wallpaper.find(act.topic).catch(() => null);
        return photo ? `Here's ${act.topic}, by ${photo.name}.` : `I couldn't find ${act.topic}. Try another word?`;
      }
      case "theme": wallpaper.setTheme(act.theme); return act.say;
      case "new-folder": { const name = desk.newFolder(act.name); return `Made ${name}.`; }
      case "empty-trash": desk.emptyTrash(); return act.say;
      case "lock": setTimeout(() => desktop.click("#lock-btn"), 900); return act.say;
      case "restart": setTimeout(() => desktop.click("#restart-btn"), 900); return act.say;
      case "shutdown": setTimeout(() => desktop.click("#off-btn"), 900); return act.say;
      case "fullscreen":
        try { if (act.on) await document.documentElement.requestFullscreen(); else if (document.fullscreenElement) await document.exitFullscreen(); return act.say; }
        catch { return "Full screen needs a click: it's in the View menu."; }
      case "battery": {
        const b = await navigator.getBattery?.().catch(() => null);
        return b ? `The battery is at ${Math.round(b.level * 100)} percent${b.charging ? ", charging" : ""}.` : "This device doesn't say how its battery is.";
      }
      case "pricing": case "about": case "system": case "boot-log": case "feedback": case "enterprise": desktop.panels.open(act.do); return act.say;
      case "whats-open": {
        const open = windows.list();
        if (!open.length) return "Nothing is open. Your desktop is clear.";
        const names = open.map((w) => w.title + (w.min ? " (minimised)" : ""));
        return `Open: ${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]}.`;
      }
      case "device": {
        const facts = Object.fromEntries(desktop.facts().map(([k, v]) => [k, v]));
        const parts = [facts.Processors && `${facts.Processors} cores`, facts.Memory && `${facts.Memory.replace(" or more", "+")} of memory`, facts.Display && `a ${facts.Display.split(",").slice(0, 2).join(" at").trim()} display`, facts.Graphics && facts.Graphics !== "Software" && `${facts.Graphics.split(",")[0]} graphics`].filter(Boolean);
        return parts.length ? `${parts.slice(0, -1).join(", ")}${parts.length > 1 ? ", and " : ""}${parts.at(-1)}. I use all of it.` : "This device doesn't say much about itself.";
      }
      case "ask": windows.launch("assistant", `./agents.html#ask=${encodeURIComponent(act.text)}`); return "It's in Q's box. Press Send when it reads right.";
      case "dismiss": return act.say;
      default: return act.say ?? "";
    }
  }

  return { open, close, handle, isOpen };
}
