// media.mjs: media by label. A file is stored as media/<64 hex>.<ext> and is named in the tree by the BLAKE3
// label of its bytes. Bytes are fetched lazily, labelled in a worker, and used only when the label found equals
// the label named. Otherwise the place the media would fill shows a refusal with both labels.
import { scriptURL } from "./dom.mjs";
const FORMATS = [["svg", "image/svg+xml"], ["png", "image/png"], ["jpg", "image/jpeg"], ["webp", "image/webp"], ["mp4", "video/mp4"], ["webm", "video/webm"], ["mp3", "audio/mpeg"], ["woff2", "font/woff2"]];
const LABEL = /^blake3:[0-9a-f]{64}$/;
const FAMILIES = ["Model Digits"];
const short = (label) => (typeof label === "string" ? label.slice(7, 19) : "?");

export function createMedia({ base, onChange }) {
  const worker = new Worker(scriptURL(new URL("./media-worker.mjs", import.meta.url)), { type: "module" });
  const waiting = new Map();   // request id -> resolve
  const objects = new Map();   // label -> { label, format, kind, state, bytes, found, url, fetchMs, labelMs, reason, promise }
  let next = 0;
  worker.onmessage = ({ data }) => { const done = waiting.get(data.id); waiting.delete(data.id); done?.(data); };

  // One fetch and one labelling per label, however many places name it.
  function object({ label, format, kind }) {
    let o = objects.get(label);
    if (o) return o;
    o = { label, format, kind, state: "waiting", bytes: null, found: null, url: null, reason: null, promise: null };
    objects.set(label, o);
    return o;
  }
  function load(o) {
    if (o.promise) return o.promise;
    const [ext, mime] = FORMATS[o.format] ?? [];
    if (!LABEL.test(o.label) || !ext) {
      o.state = "refused"; o.reason = !ext ? `format ${o.format} is not one the renderer knows` : "the label is not a BLAKE3 label";
      onChange?.();
      return (o.promise = Promise.resolve(o));
    }
    o.state = "fetching"; onChange?.();
    o.promise = new Promise((resolve) => {
      const id = next++;
      waiting.set(id, (answer) => {
        if (!answer.ok) { o.state = "refused"; o.reason = answer.status ? `no file is stored under this label (the host answered ${answer.status})` : `the file could not be read (${answer.error ?? "unknown"})`; }
        else if (answer.label !== o.label) { o.state = "refused"; o.found = answer.label; o.bytes = answer.bytes.byteLength; o.reason = `the bytes stored under this name have another label`; }
        else { o.state = "admitted"; o.found = answer.label; o.bytes = answer.bytes.byteLength; o.fetchMs = answer.fetchMs; o.labelMs = answer.labelMs; o.buffer = o.kind === "font" ? answer.bytes : null; o.url = URL.createObjectURL(new Blob([answer.bytes], { type: mime })); }
        onChange?.();
        resolve(o);
      });
      worker.postMessage({ id, url: `${base}${o.label.slice(7)}.${ext}`, label: o.label });
    });
    return o.promise;
  }
  function refusal(o, what) {
    const box = document.createElement("div"), head = document.createElement("strong"), why = document.createElement("span");
    box.className = "refusal"; box.setAttribute("role", "alert");
    head.textContent = `Refused ${what}`;
    why.textContent = o.found ? `Named ${short(o.label)}… but the stored bytes are ${short(o.found)}…. Not shown.` : `${o.reason}. Named ${short(o.label)}….`;
    box.append(head, why);
    return box;
  }

  const places = new WeakMap();   // element -> what it waits for
  // A picture goes in only once it is decoded, so a box never shows empty between the picture it had and the next one:
  // the old picture stays until the new one can be drawn whole.
  async function fill(place, want, o) {
    if (places.get(place) !== want) return;            // the place was given other media meanwhile
    if (o.state !== "admitted") { place.classList.remove("pending"); place.classList.add("refused"); place.replaceChildren(refusal(o, "picture")); return; }
    const img = document.createElement("img");
    img.alt = want.alt; img.decoding = "async"; img.src = o.url;
    await img.decode().catch(() => {});
    if (places.get(place) !== want) return;
    img.classList.add("shown");
    place.classList.remove("pending");
    place.style.setProperty("--pic", `url("${o.url}")`);   // the same picture, for the soft ground behind it
    // A picture comes into focus over the last one, which stays until the new one is drawn and then fades out: the
    // box never shows its empty ground between two pictures.
    const old = place.querySelector(":scope > img"), calm = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (calm || !place.isConnected) { place.replaceChildren(img); return; }
    if (old && old.src !== img.src) {
      if (getComputedStyle(place).position === "static") place.style.position = "relative";
      Object.assign(old.style, { position: "absolute", inset: "0", width: "100%", height: "100%", objectFit: "cover", pointerEvents: "none" });
      old.alt = ""; old.setAttribute("aria-hidden", "true");
      place.replaceChildren(img, old);
      old.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 520, easing: "ease-in-out", fill: "forwards" }).finished.then(() => old.remove(), () => old.remove());
    } else place.replaceChildren(img);
    img.animate([{ opacity: 0, filter: "blur(10px) brightness(1.3)" }, { opacity: 1, filter: "none" }], { duration: 520, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  const seen = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const place = entry.target, want = places.get(place);
      seen.unobserve(place);
      if (!want) continue;
      load(object(want)).then((o) => fill(place, want, o));
    }
  }, { rootMargin: "200px" });

  return {
    objects,
    /** Bytes that arrived from outside, already labelled by the caller from those same bytes. They are held under
     *  that label, so the tree names them like any other media and nothing is fetched by address again. */
    adopt(label, format, bytes, source, kind = "image") {
      if (objects.get(label)?.state === "admitted") return objects.get(label);
      if (kind === "image") caches.open("hologram.kappa").then((c) => c.put(`/kappa/${label}`, new Response(bytes, { headers: { "content-type": FORMATS[format][1] } }))).catch(() => {});   // kept by address for the next start
      const o = { label, format, kind, state: "admitted", bytes: bytes.byteLength, found: label, url: URL.createObjectURL(new Blob([bytes], { type: FORMATS[format][1] })), reason: null, source, fetchMs: 0, labelMs: 0 };
      o.promise = Promise.resolve(o);
      objects.set(label, o);
      onChange?.();
      return o;
    },
    /** Fill `place` with the picture when it comes near the viewport. Until then it is an empty box of the right shape. */
    lazy(place, want) {
      places.set(place, want);
      place.classList.remove("refused");
      const o = object(want);
      onChange?.();
      // A picture already held is put in at once; one still to fetch waits until it is near the screen. A box that still
      // shows its earlier picture keeps it meanwhile, and only an empty box shows as waiting.
      if (o.state === "admitted") { fill(place, want, o); return; }
      if (!place.querySelector("img")) place.classList.add("pending");
      seen.observe(place);
    },
    forget(place) { if (place instanceof Element) { seen.unobserve(place); for (const inner of place.querySelectorAll(".pending")) seen.unobserve(inner); } },
    /** Fetch, label and then play a clip in `place`. Playback state lives in the element, not in the model. */
    async play(place, want) {
      if (place.querySelector("video, audio, .refusal")) return;
      place.classList.add("loading");
      const o = await load(object(want));
      place.classList.remove("loading");
      if (o.state !== "admitted") { place.classList.add("refused"); (place.querySelector(".poster") ?? place).replaceChildren(refusal(o, want.kind === "video" ? "clip" : "sound")); place.querySelector(".play")?.remove(); return; }
      const player = document.createElement(want.kind);
      player.controls = true; player.src = o.url; player.setAttribute("aria-label", want.title);
      if (want.kind === "video") { player.playsInline = true; place.replaceChildren(player); } else { place.querySelector(".play")?.remove(); place.append(player); }
      player.play().catch(() => {});
    },
    /** A font face is added to the document only from admitted bytes. */
    async font(want) {
      const o = await load(object({ ...want, kind: "font" }));
      if (o.state !== "admitted" || o.face) return;
      try { o.face = new FontFace(FAMILIES[want.role] ?? "Model Face", o.buffer); await o.face.load(); document.fonts.add(o.face); }
      catch (error) { o.state = "refused"; o.reason = `the browser could not read these bytes as a font (${error.message})`; }
      onChange?.();
    },
  };
}
