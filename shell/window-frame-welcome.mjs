// The welcome and Sign in, drawn from their models: ui/app/src/WelcomeSurface.lex.tex and SignInSurface.lex.tex (their
// elements, words and actions), with FrameShell deciding the way in (onSignIn: what this device knows of the person in,
// the step's effect out: go in, unlock, or ask a new person their name). This host only draws, fills the two regions
// with Hologram's own mark, and runs the ceremony the model chose with gethologram.ai's sign-in, its modules unchanged
// (account.mjs: Prism ID, a passkey on the device's own secure hardware, unlocked by fingerprint, face or PIN).
import * as account from "./account.mjs";
import { reasonOf } from "./login.mjs";
import { renderSurface } from "./surface-render.mjs";
import { SURFACES, FRAME_CODES } from "./ui-surfaces.mjs";

const IN = "hologram.entered";
const HUB = { Models: "https://holohub.io/models/", Compute: "https://holohub.io/compute/", Storage: "https://holohub.io/buckets/" };
const $ = (s, at = document) => at.querySelector(s);
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const frameNow = async () => { for (let i = 0; i < 200 && !globalThis.hologramFrame; i += 1) await wait(50); return globalThis.hologramFrame; };
const mark = () => $("#start svg.mark")?.cloneNode(true);
const stayed = () => { try { return sessionStorage.getItem(IN) === "1"; } catch { return false; } };

/** Hand words to Q's own box and send them, as if typed there. */
async function ask(text) {
  for (let i = 0; i < 40; i += 1) {
    const chat = $("#q")?.contentDocument?.querySelector("#chat")?.contentDocument, box = chat?.querySelector(".composer textarea");
    if (box) {
      box.value = text; box.dispatchEvent(new Event("input", { bubbles: true })); box.focus();
      box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true, cancelable: true }));
      return;
    }
    await wait(150);
  }
}

async function welcome() {
  if (account.unlockedHere() || stayed()) return;
  const html = document.documentElement;
  const card = el("div", { className: "wl-card" });
  const root = el("div", { id: "welcome", className: "wl" });
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-label", "Welcome to Hologram");
  root.append(card);
  html.classList.add("wl-on");

  // Into the desktop, in one move: the card settles onto the desktop's own card (#main) as its words fade.
  const enter = (then) => {
    if (root.classList.contains("wl-out")) return;
    try { sessionStorage.setItem(IN, "1"); } catch { /* this visit only */ }
    const r = $("#main")?.getBoundingClientRect();
    if (r) for (const [k, v] of [["--to-t", r.top], ["--to-l", r.left], ["--to-r", innerWidth - r.right], ["--to-b", innerHeight - r.bottom]]) root.style.setProperty(k, `${v}px`);
    root.classList.add("wl-out");
    html.classList.remove("wl-on", "wl-theme");
    // The desktop opens on the welcome's own backdrop (FrameShell onEnter), whatever look was kept before.
    globalThis.hologramFrame?.send(FRAME_CODES.on.enter);
    if ($("#themepop") && !$("#themepop").hidden) document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    setTimeout(() => { root.remove(); then?.(); }, 700);
  };

  let busy = false;
  const said = () => $('[data-surface-id="welcome-said"]', card);
  const say = (text) => { const p = said(); if (p) p.textContent = text ?? ""; };
  const run = async (ceremony, tell) => {
    if (busy) return false;
    busy = true; root.setAttribute("aria-busy", "true");
    try { await ceremony(); enter(); return true; } catch (error) { tell(reasonOf(error)); return false; } finally { busy = false; root.removeAttribute("aria-busy"); }
  };

  // A new person's name, in an overlay as holohub.io draws its own: a dim layer and one sheet near the top.
  const askName = () => {
    if ($("#sign-in-layer")) return;
    const sheet = el("div", { className: "si-sheet" }), layer = el("div", { id: "sign-in-layer", className: "si" });
    layer.setAttribute("role", "dialog"); layer.setAttribute("aria-modal", "true"); layer.setAttribute("aria-label", "Sign in");
    layer.append(sheet);
    const close = () => { layer.remove(); $("#welcome-sign-in")?.focus(); };
    const hint = () => $('[data-surface-id="sign-in-hint"]', sheet);
    const create = async () => {
      const name = String($("#sign-in-who", sheet)?.value ?? "").trim();
      if (!name) { $("#sign-in-who", sheet)?.focus(); return; }
      hint().classList.remove("si-bad");
      if (await run(() => account.create(name), (text) => { hint().textContent = text; hint().classList.add("si-bad"); })) layer.remove();
    };
    renderSurface(sheet, SURFACES.SignInSurface, { onAction: (line) => (line === "close" ? close() : line === "create" ? create() : null) });
    $("#sign-in-who", sheet)?.setAttribute("autocomplete", "name");
    $("#sign-in-name", sheet)?.addEventListener("submit", (event) => { event.preventDefault(); create(); });
    layer.addEventListener("click", (event) => { if (event.target === layer) close(); });
    layer.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
    document.body.append(layer);
    $("#sign-in-who", sheet)?.focus();
  };

  const signIn = async () => {
    if (busy) return;
    const knows = account.unlockedHere() ? 2 : account.saved() ? 1 : 0;
    const frame = await frameNow();
    let way = FRAME_CODES.do.askName;
    if (frame) { frame.send(FRAME_CODES.on.signIn, knows); await frame.settled(); way = frame.view().effect; }
    if (way === FRAME_CODES.do.enter) enter();
    else if (way === FRAME_CODES.do.unlock) { say(""); run(() => account.unlock(), say); }
    else askName();
  };

  const ACTIONS = {
    "sign in": signIn,
    theme: () => {
      const r = $("#welcome-theme")?.getBoundingClientRect();
      if (r) { html.style.setProperty("--wl-pop-t", `${Math.round(r.bottom + 8)}px`); html.style.setProperty("--wl-pop-r", `${Math.round(innerWidth - r.right)}px`); }
      html.classList.add("wl-theme"); $("#themebtn")?.click();
      // However the panel closes (a click away, Escape, a choice), the lift goes with it: left on, it hides the desktop.
      const pop = $("#themepop");
      if (pop && !pop.dataset.lifted) { pop.dataset.lifted = "1"; new MutationObserver(() => { if (pop.hidden) html.classList.remove("wl-theme"); }).observe(pop, { attributes: true, attributeFilter: ["hidden"] }); }
    },
    // Manifesto, Agents and Feedback have no page yet: the owner names where each goes.
  };
  const way = (name) => {
    if (HUB[name]) { open(HUB[name], "_blank", "noopener"); return; }
    enter(() => [...document.querySelectorAll("#col .row")].find((r) => r.title === name)?.click());
  };
  renderSurface(card, SURFACES.WelcomeSurface, { onAction: (line) => (line.startsWith("way ") ? way(line.slice(4)) : ACTIONS[line]?.()) });
  // The badge (WelcomeSurface's welcome-proof elements). The check is the front page's own (boot-proof.mjs), run once
  // the welcome is drawn. This host gives the model one number, from the check's state alone and never its words, and
  // shows the one badge the model names with its sentence (WelcomeProof shownOf). With no answer, it shows "Not checked".
  const proofAt = (n) => [$(`[data-surface-id="welcome-proof-${n}"]`, card), $(`[data-surface-id="welcome-proof-says-${n}"]`, card)];
  const showProof = (shown) => { for (const n of [1, 2, 3, 4]) for (const node of proofAt(n)) { if (node) node.hidden = n !== shown; } };
  showProof(0);
  for (const n of [1, 2, 3, 4]) { const [badge, says] = proofAt(n); if (badge && says) { const detail = says.parentElement; detail.id = "welcome-release-detail"; detail.setAttribute("role", "tooltip"); badge.tabIndex = 0; badge.setAttribute("aria-describedby", detail.id); } }
  let proofTold = Promise.resolve();
  const tellProof = (number) => { proofTold = proofTold.then(async () => { const shown = Number(await (await frameNow()).askProof(String(number))); showProof(Number.isInteger(shown) ? shown : 4); }).catch(() => showProof(4)); };
  const proofSeen = { dataset: { set state(state) { tellProof(state === "ok" ? 1 : state === "busy" ? 4 : 3); } }, setAttribute() {} };
  const later = globalThis.requestIdleCallback ?? ((fn) => setTimeout(fn, 200));
  // It only reads, so it never takes the store's lock from the chat page, which keeps a key from its first second.
  later(() => Promise.all([import("./boot-proof.mjs"), import("./polite-locks.mjs")]).then(([{ verifyBoot }, { readerLocks: locks }]) => verifyBoot([], () => {}, proofSeen, { locks })).catch(() => tellProof(0)));
  // Which copy this is (WelcomeSurface's welcome-release elements): the address over the published files (precache.json) and the
  // commit they were built from (library.json). Unsigned, so it names a copy and claims nothing; the model's words stay in front.
  const parts = ["files", "build", "source"].map((id) => $(`[data-surface-id="welcome-release-${id}"]`, card));
  const told = (path, key) => fetch(path, { cache: "no-store" }).then((got) => got.json()).then((json) => String(json[key]));
  if (parts.every(Boolean)) { for (const part of parts) part.hidden = true; Promise.all([told("./precache.json", "version"), told("./library.json", "commit")]).then(([version, commit]) => { [version.slice(0, 8), version, commit.slice(0, 12)].forEach((said, at) => { parts[at].textContent = `${parts[at].textContent} ${said}`; parts[at].hidden = false; }); }).catch(() => {}); }
  $('[data-surface-id="welcome-lockup"]', card)?.append(...[mark(), el("span", { className: "wl-word", textContent: "Hologram" })].filter(Boolean));
  $('[data-surface-id="welcome-mark"]', card)?.append(...[mark()].filter(Boolean));
  const field = $("#welcome-field", card), send = $("#welcome-send", card);
  field?.setAttribute("aria-label", "Do anything");
  field?.setAttribute("autocomplete", "off");
  if (send) send.disabled = true;
  field?.addEventListener("input", () => { if (send) send.disabled = !field.value.trim(); });
  $("#welcome-ask", card)?.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = field.value.trim();
    enter(text ? () => ask(text) : undefined);
  });
  addEventListener("click", (event) => { if (!event.target.closest?.("#themepop, #welcome-theme")) html.classList.remove("wl-theme"); });
  document.body.append(root);
  // What is typed before anything is clicked goes to the box the person sees: the chat behind the welcome takes the
  // keyboard when it loads, so the welcome's box takes it back while it is on the page.
  field?.focus();
  addEventListener("blur", () => setTimeout(() => field?.focus()));
  // The welcome and the desktop are one look (FrameShell: entering changes nothing on screen), so the card shows what
  // the desktop's own card shows: the moving backdrop, the chosen photo, or the Dark or Light surface, kept in step.
  let drawn = "";
  const match = () => {
    if (!root.isConnected) return;
    const look = html.dataset.theme ?? "immersive", wall = $("#wall"), main = $("#conv");
    const video = html.classList.contains("bd-on");
    const surface = video ? "" : look === "immersive" && wall
      ? `${wall.style.backgroundImage || "none"}|${wall.style.backgroundColor}`
      : `|${main ? getComputedStyle(main).backgroundColor : ""}`;
    const now = `${look}|${surface}`;
    if (now !== drawn) {
      drawn = now;
      root.classList.toggle("wl-light", look === "light");
      const [image, color] = surface.split("|");
      const veil = "radial-gradient(ellipse at 50% 45%, rgb(0 0 0 / .1), rgb(0 0 0 / .5) 75%)";
      card.style.background = video ? "" : image && image !== "none" ? `${veil}, ${image} center / cover, ${color || "#000"}` : (color || "");
    }
    requestAnimationFrame(match);
  };
  requestAnimationFrame(match);
}

// The backdrop: a moving picture behind everything, the default for every new visitor (owner 2026-12-13: "use video
// background as default for all new visitors"). Hub.Backdrop's own default clip, then this site's Earth if that one
// cannot be had. It shows while the look is Immersive (FrameShell starts a new person there) and no photo was chosen;
// on the desktop it is seen through the desktop's own card (#main), and follows it as the column opens and folds.
const FIRST = "4148"; // Hub.Backdrop's default: "Milky Way seen at night", Mixkit Free License
const clipOf = (n) => `https://assets.mixkit.co/videos/${n}/${n}-1080.mp4`;
function backdrop() {
  // The picture is painted on a canvas from a video kept out of the page: a browser extension that puts its own
  // controls on every video it finds (speed, picture in picture) finds none here, so nothing is ever drawn over it.
  // The clip is the one chosen in the theme panel (holo.clip), the catalogue's first until one is; pointing at another
  // there plays it until the pointer leaves. A new clip is painted only once it plays, so a change never flashes.
  const html = document.documentElement;
  // Only a clip of the catalogue (ThemeSurface's clip-<n> elements) is played; any other number kept here is not.
  const CLIPS = new Set(SURFACES.ThemeSurface.filter((e) => e.id.startsWith("clip-")).map((e) => e.id.slice(5)));
  const kept = () => { try { const n = localStorage.getItem("holo.clip"); return CLIPS.has(n) ? n : FIRST; } catch { return FIRST; } };
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const open = (n) => {
    const v = el("video", { muted: true, loop: true, playsInline: true, preload: "auto" });
    v.dataset.clip = n;
    v.src = clipOf(n);
    v.addEventListener("error", () => { if (!v.src.endsWith("earth.mp4")) v.src = "./media/earth.mp4"; }, { once: true });
    return v;
  };
  let shown = open(kept()), next = null, peek = null;
  const want = () => peek ?? kept();
  const play = (v) => { if (!still && v.paused) v.play().catch(() => {}); };
  document.addEventListener("hologram:clip", (e) => { if (e.detail.peek) peek = e.detail.n; });
  const canvas = el("canvas", { id: "backdrop" });
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  const paint = canvas.getContext("2d", { alpha: false });
  // The boot (window-frame-page.mjs) stays up until the video's first frame is painted, so the welcome opens on the
  // moving picture and never on a still one; with no backdrop to show, it is told at once.
  let told = false;
  const ready = () => { if (told) return; told = true; globalThis.hologramBackdropReady = true; dispatchEvent(new Event("hologram:backdrop")); };
  const photo = () => { try { return Boolean(JSON.parse(localStorage.getItem("holo.wallpaper") ?? "null")); } catch { return false; } };
  const on = () => (html.dataset.theme ?? "immersive") === "immersive" && !photo();
  const cover = (source, w, h) => {
    const sw = source.videoWidth || source.naturalWidth, sh = source.videoHeight || source.naturalHeight;
    if (!sw || !sh) return false;
    const k = Math.max(w / sw, h / sh), dw = sw * k, dh = sh * k;
    paint.drawImage(source, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return true;
  };
  let painted = false;
  const follow = () => {
    const showing = on();
    html.classList.toggle("bd-on", showing);
    if (showing) {
      const n = want();
      if (shown.dataset.clip !== n && next?.dataset.clip !== n) { next?.removeAttribute("src"); next = open(n); play(next); }
      if (next && next.dataset.clip === n && next.readyState >= 3) { shown.pause(); shown.removeAttribute("src"); shown.load(); shown = next; next = null; }
      if (next && next.dataset.clip !== n) { next.removeAttribute("src"); next = null; }
      play(shown);
      const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; painted = false; }
      if (shown.readyState >= 2 && cover(shown, w, h)) { painted = true; ready(); }
      const r = html.classList.contains("wl-on") ? null : $("#main")?.getBoundingClientRect();
      const box = r ? [r.top, innerWidth - r.right, innerHeight - r.bottom, r.left] : [8, 8, 8, 8];
      canvas.style.clipPath = `inset(${box.map((x) => `${Math.round(x)}px`).join(" ")} round 13px)`;
    } else { if (!shown.paused) shown.pause(); ready(); }
    requestAnimationFrame(follow);
  };
  requestAnimationFrame(follow);
}

backdrop();
welcome();
