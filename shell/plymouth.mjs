// Plymouth themes in the page: reads a theme as plymouthd does (its .plymouth key file and the images in its directory)
// and draws it on a canvas, so the site's boot splash is a real Plymouth theme and any theme of that form drops in
// unchanged. https://gitlab.freedesktop.org/plymouth/plymouth
//
// What is read, as Plymouth reads it:
//   two-step (src/plugins/splash/two-step/plugin.c): progress-* frames chosen by how far the boot has come, throbber-*
//     frames looping at 30 per second, placed at HorizontalAlignment/VerticalAlignment, over the BackgroundStartColor to
//     BackgroundEndColor gradient. (End animations, dialogs and watermarks are not drawn: a page boot has none.)
//   script, for the form every theme in adi1090x/plymouth-themes takes: one centred sprite cycling progress-0.png to
//     progress-N.png. A script that does anything else is refused, not guessed at: Plymouth's script language is not
//     interpreted here.
// A directory cannot be listed over HTTP, so frames are found as Plymouth's sorted directory read would find them: the
// numbered names in order, with the padding the first one uses, until one is missing.
//
// Keys beyond Plymouth's, which plymouthd ignores, in the plugin's group: X-Web-ImageScale says how many image pixels
// make one CSS pixel (the Hologram theme's frames are drawn at four times the size they are shown); X-Web-ProgressFrames
// and X-Web-ThrobberFrames say how many frames there are, so none is probed for and the first is drawn while the rest arrive.

/** A Plymouth key file (desktop-entry form): { group: { key: value } }. */
export function parseKeyFile(text) {
  const out = {};
  let group = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith(";")) continue;
    const head = /^\[(.+)\]$/.exec(line);
    if (head) { group = head[1]; out[group] ??= {}; continue; }
    const eq = line.indexOf("=");
    if (group && eq > 0) out[group][line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return out;
}

/** 0xRRGGBB (Plymouth's colour form) as [r, g, b]. */
export const color = (value, fallback = [0, 0, 0]) => {
  const n = Number.parseInt(String(value ?? "").replace(/^0x/i, ""), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : fallback;
};

const number = (value, fallback) => { const n = Number.parseFloat(value); return Number.isFinite(n) ? n : fallback; };

/**
 * Each frame of one prefix in `dir`, in order, as decoded images. Empty when the theme has none of that prefix. With
 * `count` (the theme's X-Web-*Frames), exactly prefix0000 to prefix<count - 1> are asked for, all at once, and the
 * array fills as they arrive (`frames.ready` settles when all have), so a player can start on the first one. `pad` is
 * how many digits those names have (4, or 1 for a script theme's progress-0.png).
 */
export async function loadFrames(dir, prefix, { fetch = globalThis.fetch, decode = (blob) => createImageBitmap(blob), batch = 12, count = null, pad: width = 4 } = {}) {
  const get = async (name) => {
    const answer = await fetch(new URL(name, dir));
    return answer.ok ? decode(await answer.blob()) : null;
  };
  if (count !== null) {
    if (count === 0) return Object.assign([], { ready: Promise.resolve() });
    const frames = new Array(count);
    const each = Array.from({ length: count }, (_, i) => get(`${prefix}${String(i).padStart(width, "0")}.png`).then((image) => {
      if (!image) throw new Error(`${prefix}${String(i).padStart(width, "0")}.png is missing`);
      frames[i] = image;
    }));
    await each[0];
    return Object.assign(frames, { ready: Promise.all(each) });
  }
  // The first frame names the padding and the first index (0 or 1), as the theme's files were numbered.
  let pad = null, start = null, first = null;
  for (const [p, s] of [[4, 0], [4, 1], [2, 0], [2, 1], [1, 0], [1, 1], [3, 0], [3, 1]]) {
    first = await get(`${prefix}${String(s).padStart(p, "0")}.png`);
    if (first) { pad = p; start = s; break; }
  }
  if (!first) return [];
  const frames = [first];
  for (let at = start + 1; ; at += batch) {
    const got = await Promise.all(Array.from({ length: batch }, (_, i) => get(`${prefix}${String(at + i).padStart(pad, "0")}.png`)));
    const end = got.indexOf(null);
    frames.push(...(end < 0 ? got : got.slice(0, end)));
    if (end >= 0) return frames;
  }
}

/**
 * Where a theme of this name is read from. A name in `library` (./plymouth/themes.json: themes kept outside this
 * repository, at one named commit of their source) is read from there; any other name is a folder beside this file.
 * Null for a name that is not a theme name.
 */
export function themeUrl(name, library, here) {
  if (!/^[a-z0-9_-]{1,64}$/.test(name ?? "")) return null;
  const pack = Object.keys(library?.packs ?? {}).find((key) => library.packs[key].includes(name));
  return new URL(`${pack ? `${pack}/` : ""}${name}/${name}.plymouth`, pack ? library.base : new URL("./plymouth/", here));
}

/**
 * A fetch that keeps what it reads from `base` on this device (the browser's Cache Storage) and answers from there
 * afterwards, so a library theme is downloaded once and then plays with no network. `base` names one commit, so a kept
 * answer never goes stale. Anything outside `base`, or a browser without the store, is an ordinary fetch.
 */
export function keeping(base, { fetch = globalThis.fetch, caches = globalThis.caches, name = "hologram-plymouth" } = {}) {
  return async (url, init) => {
    const href = String(url);
    if (!base || !href.startsWith(base) || !caches) return fetch(url, init);
    const cache = await caches.open(name).catch(() => null);
    const had = await cache?.match(href);
    if (had) return had;
    const answer = await fetch(href);
    if (answer.ok && cache) await cache.put(href, answer.clone()).catch(() => {});
    return answer;
  };
}

/**
 * Load a theme from its .plymouth file's URL. The theme's images are read from the file's own directory: ImageDir names
 * where plymouthd installs it, which on a site is where the .plymouth file is.
 */
export async function loadTheme(url, options = {}) {
  const { fetch = globalThis.fetch } = options;
  const answer = await fetch(url, { cache: "no-cache" });
  if (!answer.ok) throw new Error(`${url} answered ${answer.status}`);
  const file = parseKeyFile(await answer.text());
  const head = file["Plymouth Theme"] ?? {};
  const module = head.ModuleName;
  const dir = new URL("./", url);
  const settings = file[module] ?? {};
  const theme = {
    name: head.Name ?? "", module,
    align: [number(settings.HorizontalAlignment, 0.5), number(settings.VerticalAlignment, 0.5)],
    background: [color(settings.BackgroundStartColor), color(settings.BackgroundEndColor ?? settings.BackgroundStartColor)],
    scale: number(settings["X-Web-ImageScale"], 0),
    progress: [], throbber: [], loop: [], fps: 30,
  };
  if (module === "two-step") {
    const declared = (key) => (settings[key] === undefined ? null : Math.max(0, Math.trunc(number(settings[key], 0))));
    [theme.progress, theme.throbber] = await Promise.all([
      loadFrames(dir, "progress-", { ...options, count: declared("X-Web-ProgressFrames") }),
      loadFrames(dir, "throbber-", { ...options, count: declared("X-Web-ThrobberFrames") }),
    ]);
  } else if (module === "script") {
    const script = settings.ScriptFile ? await (await fetch(new URL(settings.ScriptFile.split("/").pop(), dir))).text() : "";
    if (!/Image\(\s*"progress-"\s*\+/.test(script)) throw new Error(`${head.Name ?? url}: this script theme is not one sprite of progress-N frames`);
    // The script says how many frames it cycles (`for (i = 0; i < 41; i++)`), so exactly those are asked for, all at
    // once, and the splash starts on the first. A script that does not say is probed for, as before.
    const said = /for\s*\(\s*i\s*=\s*0\s*;\s*i\s*<\s*(\d+)\s*;/.exec(script);
    theme.loop = await loadFrames(dir, "progress-", said ? { ...options, count: Number(said[1]), pad: 1 } : options);
    theme.fps = 25;
  } else {
    throw new Error(`${head.Name ?? url}: the ${module} plugin is not drawn in the page`);
  }
  if (!theme.progress.length && !theme.throbber.length && !theme.loop.length) throw new Error(`${head.Name ?? url}: no frames`);
  return theme;
}

/**
 * Draw `theme` on `canvas`, filling it, at device resolution. progress() answers 0..1. Gives
 * { rect(): the CSS-pixel box the sprite is drawn in, stop() }.
 */
export function play(theme, canvas, { progress = () => 0, ratio = () => globalThis.devicePixelRatio || 1, fit = 0 } = {}) {
  const g = canvas.getContext("2d", { alpha: false });
  const sprite = theme.progress[0] ?? theme.throbber[0] ?? theme.loop[0];
  // Plymouth draws an image at its own pixels (doubled when the screen is HiDPI); a theme may say otherwise for the web.
  // With `fit` (a share of the canvas, for a small preview) the image is sized to sit inside the canvas instead.
  const css = (image) => {
    if (fit > 0) { const s = fit * Math.min(canvas.clientWidth / image.width, canvas.clientHeight / image.height); return [image.width * s, image.height * s]; }
    const r = ratio();
    const scale = theme.scale > 0 ? 1 / theme.scale : (r >= 2 ? 2 : 1) / r;
    return [image.width * scale, image.height * scale];
  };
  let box = { x: 0, y: 0, width: 0, height: 0 };
  let frame = 0, raf = 0;
  const started = performance.now();
  const draw = (now) => {
    const r = ratio();
    const w = Math.round(canvas.clientWidth * r), h = Math.round(canvas.clientHeight * r);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const [top, bottom] = theme.background;
    const fill = g.createLinearGradient(0, 0, 0, h);
    fill.addColorStop(0, `rgb(${top})`);
    fill.addColorStop(1, `rgb(${bottom})`);
    g.fillStyle = fill;
    g.fillRect(0, 0, w, h);
    const tick = Math.floor((now - started) / (1000 / theme.fps));
    const arrived = (frames, i) => { for (let k = i; k >= 0; k -= 1) if (frames[k]) return frames[k]; return frames[0]; };
    const image = theme.progress.length ? arrived(theme.progress, Math.min(theme.progress.length - 1, Math.round(Math.min(1, Math.max(0, progress())) * (theme.progress.length - 1))))
      : theme.loop.length ? arrived(theme.loop, tick % theme.loop.length) : theme.throbber[tick % theme.throbber.length];
    const [cw, ch] = css(image ?? sprite);
    const x = canvas.clientWidth * theme.align[0] - cw * theme.align[0];
    const y = canvas.clientHeight * theme.align[1] - ch * theme.align[1];
    box = { x, y, width: cw, height: ch };
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "high";
    if (image) g.drawImage(image, Math.round(x * r), Math.round(y * r), Math.round(cw * r), Math.round(ch * r));
    // A two-step theme's throbber turns under its progress sprite when it has both.
    if (theme.progress.length && theme.throbber.length) {
      const t = theme.throbber[tick % theme.throbber.length];
      const [tw, th] = css(t);
      g.drawImage(t, Math.round((canvas.clientWidth / 2 - tw / 2) * r), Math.round((y + ch + 24) * r), Math.round(tw * r), Math.round(th * r));
    }
    frame += 1;
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  return { rect: () => box, frames: () => frame, stop: () => cancelAnimationFrame(raf) };
}
