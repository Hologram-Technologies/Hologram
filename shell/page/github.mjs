// github.mjs: the GitHub card of the home page, made the way the Games card is (games.mjs): mount(frame, anchorOf).
// One field. Typing searches GitHub; a row is a repository; a press opens it over the whole page, as a game opens.
// This file holds no engine and runs no code from any repository. It sends { search } and { open } by message to the
// engine (origin/engine.mjs), which has an origin of its own, shows what comes back as text, and shows the app in a
// sandboxed frame of the app origin. Two origins are given:
//   engine  where the engine runs; no app is ever served from it, so no app can speak in its name
//   origin  where apps run (in the product: an origin per app; in the prototype: one)
// The shared look (g-open, g-what, g-title, g-by, g-list, g-row, g-rank, g-pic, g-game) is the home page's own;
// github.css holds only the field, the note and the stage.
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
// Shown before anything is typed. Each is opened by its address like any other.
const RAW = "https://raw.githubusercontent.com/";
const SHELF = [
  { address: "gabrielecirulli/2048", title: "2048", about: "The sliding number puzzle", picture: `${RAW}gabrielecirulli/2048/478b6ec346e3787f589e4af751378d06ded4cbbc/meta/apple-touch-icon.png` },
  { address: "hextris/hextris", title: "Hextris", about: "A fast puzzle on a hexagon", picture: `${RAW}hextris/hextris/3f4847dc8fd7dab3d1c87e6324b9159d92fbd396/images/icons/apple-touch-180.png` },
  { address: "ellisonleao/clumsy-bird", title: "Clumsy Bird", about: "Fly between the pipes", picture: `${RAW}ellisonleao/clumsy-bird/fae3d487d5102af29fb3f78431cbd45e9b83aed3/data/img/touch-icon-iphone-retina.png` }];
// A row's picture, best first: the app's own icon (known by commit once the app was opened here, else looked for at
// the usual names on its default branch), then the owner's picture, so no row is left empty. Only these two hosts.
const PICTURE = /^https:\/\/(raw|avatars)\.githubusercontent\.com\//, USUAL = ["apple-touch-icon.png", "favicon.png", "favicon.svg", "favicon.ico"];
function picture(img, r) {
  const ok = (u) => typeof u === "string" && PICTURE.test(u), where = /^([\w.-]+\/[\w.-]+)(?:@([\w.-]+))?$/.exec(r.address ?? "");
  if (ok(r.picture)) { img.src = r.picture; if (ok(r.avatar)) img.addEventListener("error", () => { img.src = r.avatar; }, { once: true }); return; }
  if (ok(r.avatar)) img.src = r.avatar;
  if (!where) return; let best = USUAL.length;
  USUAL.forEach((name, i) => { const probe = new Image(); probe.referrerPolicy = "no-referrer"; probe.onload = () => { if (i < best && probe.naturalWidth > 0) { best = i; img.src = probe.src; } }; probe.src = `${RAW}${where[1]}/${where[2] ?? "HEAD"}/${name}`; });
}

export async function mount(frame, anchorOf, { origin, engine }) {
  const lab = (window.lab ??= {}), stat = (lab.github = { readyMs: null, searches: [], opens: [], failed: null }), t0 = performance.now(), here = location.origin;
  const box = el("section"); box.id = "github"; box.setAttribute("role", "region"); box.setAttribute("aria-label", "GitHub");
  const mark = el("button", "g-open"); mark.type = "button"; mark.setAttribute("aria-label", "Search GitHub");
  const what = el("div", "g-what"); what.append(el("div", "g-title", "GitHub"), el("div", "g-by", "Search any open source app. Press to run."));
  const field = el("input", "gh-field"); field.type = "search"; field.placeholder = "Search, or paste owner/repo"; field.setAttribute("aria-label", "Search GitHub"); field.autocomplete = "off"; field.spellcheck = false;
  const list = el("div", "g-list"); list.setAttribute("aria-label", "Repositories"); const note = el("div", "gh-note"); note.setAttribute("role", "status");
  box.append(mark, what, field, list, note); frame.append(box); mark.addEventListener("click", () => field.focus());

  // placed as the Games card is: under its anchor, as wide as it, never shorter than it
  if (anchorOf) {
    let placing = false, was = "";
    const place = () => {
      placing = false; const a = anchorOf(); box.hidden = !a; if (!a) return;
      const r = a.getBoundingClientRect(), f = frame.getBoundingClientRect();
      box.style.left = `${r.left - f.left}px`; box.style.top = `${r.bottom - f.top + 16}px`; box.style.width = `${r.width}px`; box.style.minHeight = `${Math.round(r.height)}px`;
      const now = `${box.style.left}${box.style.top}${box.style.width}${box.offsetHeight}`; if (now !== was) { was = now; dispatchEvent(new Event("hologram:placed")); }
    };
    const placeSoon = () => { if (!placing) { placing = true; requestAnimationFrame(place); } };
    new ResizeObserver(placeSoon).observe(frame); new ResizeObserver(placeSoon).observe(box); addEventListener("resize", placeSoon); addEventListener("hologram:placed", placeSoon); placeSoon();
  }

  // The engine, in a frame of its own origin, out of sight. Opened once; asked by message. An answer counts only
  // when it comes from that origin and from that very frame.
  let seq = 0, progress = null; const waiting = new Map();
  const SAID = { read: "Reading the repository…", model: "Projecting its model…", install: "Installing its packages. This happens once…", build: "Building it. This happens once…" };
  const door = new Promise((resolve) => {
    const f = el("iframe"); f.hidden = true; f.title = "GitHub engine"; f.setAttribute("sandbox", "allow-scripts allow-same-origin"); f.src = `${engine}/engine.html?from=${encodeURIComponent(here)}&apps=${encodeURIComponent(origin)}`;
    addEventListener("message", (event) => { if (event.origin !== engine || event.source !== f.contentWindow) return; const d = event.data ?? {}; if (d.engine === "ready") { stat.readyMs = Math.round(performance.now() - t0); resolve(f.contentWindow); } if (typeof d.progress === "string") { if (waiting.has(d.id) && SAID[d.progress]) progress?.(SAID[d.progress]); return; } const w = waiting.get(d.id); if (w) { waiting.delete(d.id); w(d); } });
    box.append(f);
  });
  const ask = async (body) => { const win = await door, id = ++seq; return new Promise((resolve) => { waiting.set(id, resolve); win.postMessage({ id, ...body }, engine); }); };
  // What the engine hands back is checked before use: the address to show must be under /run/ in the app origin.
  const runAddress = (path) => { try { const u = new URL(String(path), origin); return u.origin === origin && u.protocol.startsWith("http") && /^\/run\/[0-9a-f]{64}\//.test(u.pathname) ? u.href : null; } catch { return null; } };
  const text = (v) => (typeof v === "string" ? v.slice(0, 400) : ""), texts = (v) => (Array.isArray(v) ? v.slice(0, 24).map(text) : []);

  // The app, over the whole page, in a sandboxed frame of the app origin: its scripts run and it keeps its own
  // origin, but it cannot replace this page, open windows, show dialogs or start downloads.
  const stage = el("div", "gh-stage"); stage.hidden = true; stage.setAttribute("role", "dialog"); stage.setAttribute("aria-modal", "true");
  const bar = el("div", "gh-bar"), name = el("span", "gh-name"), facts = el("span", "gh-facts"), close = el("button", "gh-close", "Close"); close.type = "button"; bar.append(name, facts, close);
  const app = el("iframe", "gh-app"); app.title = "App"; app.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-pointer-lock"); app.setAttribute("allow", "fullscreen"); app.referrerPolicy = "no-referrer";
  const plan = el("ol", "gh-plan"); stage.append(bar, app, plan); document.body.append(stage);
  const shut = () => { if (stage.hidden) return; stage.hidden = true; app.src = "about:blank"; dispatchEvent(new CustomEvent("hologram:app", { detail: { open: 0 } })); app.remove(); stage.insertBefore(app, plan); field.focus(); };   // taken out and put back, so the page has the keyboard again
  close.addEventListener("click", shut); addEventListener("keydown", (e) => { if (e.key === "Escape") shut(); });
  // Escape pressed inside the app reaches this page only as a message from the app's own frame (origin/stage.mjs sends it).
  addEventListener("message", (event) => { if (event.origin === origin && event.source === app.contentWindow && event.data?.stage === "escape") shut(); });

  // One open at a time: a second press while one is under way gets the same answer, not a second start.
  let opening = null; const open = (address, title) => (opening ??= start(address, title).finally(() => { opening = null; }));
  async function start(address, title) {
    const t = performance.now(); note.textContent = `Opening ${title ?? address}…`; progress = (said) => { note.textContent = said; };
    const got = await ask({ open: address });
    if (got.failed || !got.card) { const failed = text(got.failed) || "The engine gave no answer."; note.textContent = failed; stat.opens.push({ address, failed, reason: text(got.reason) }); return { failed }; }
    const c = got.card, hosts = texts(c.hosts), run = c.run == null ? null : runAddress(c.run);
    if (c.run != null && !run) { const failed = "Refused: the address to show is not in the app origin."; note.textContent = failed; stat.opens.push({ address, failed }); return { failed }; }
    const built = /^blake3:[0-9a-f]{64}$/.test(c.built ?? ""), reaches = (Array.isArray(c.reaches) ? c.reaches : []).filter((h) => typeof h === "string" && /^[a-z0-9.-]{1,253}$/i.test(h)).slice(0, 4); name.textContent = text(c.address); facts.textContent = `${text(c.kind)} · ${Number(c.files) || 0} files · ${built ? `install may reach ${hosts.join(", ") || "no host"} · the app ${reaches.length ? `may reach ${reaches.join(", ")}` : "reaches no host"}` : hosts.length ? `may reach ${hosts.join(", ")}` : "reaches no host"} · ${text(c.commit).slice(0, 7)}${/^blake3:[0-9a-f]{64}$/.test(c.model ?? "") ? ` · model ${c.model.slice(7, 15)}` : ""}${/^blake3:[0-9a-f]{64}$/.test(c.built ?? "") ? " · built here" : ""}${Number(c.libraries) > 0 ? ` · ${Number(c.libraries)} outside ${Number(c.libraries) === 1 ? "file" : "files"} kept` : ""}`;
    plan.replaceChildren(...texts(c.steps).map((s) => el("li", null, s)));
    stage.hidden = false; app.hidden = !run; plan.hidden = !!run; dispatchEvent(new CustomEvent("hologram:app", { detail: { open: 1 } }));
    if (run) { await new Promise((resolve) => { app.addEventListener("load", resolve, { once: true }); app.src = run; }); app.focus(); } else plan.prepend(el("li", "gh-why", text(c.why)));
    note.textContent = "";
    const done = { address: text(c.address), start: got.start, engineMs: got.ms, shownMs: Math.round(performance.now() - t), ran: !!run, kind: text(c.kind), fetched: got.fetched, times: got.times ?? null }; stat.opens.push(done);
    return done;
  }

  const row = (r, i) => {
    const b = el("button", "g-row"); b.type = "button"; b.setAttribute("aria-label", `Run ${r.address}`);
    const pic = document.createElement("img"); pic.className = "g-pic gh-pic"; pic.alt = ""; pic.width = 36; pic.height = 36; pic.decoding = "async"; pic.referrerPolicy = "no-referrer"; picture(pic, r);
    const w = el("span", "g-game"); w.append(el("b", "", text(r.title)), el("i", "", [text(r.about), r.owner && `by ${text(r.owner)}`, r.stars ? `${Number(r.stars).toLocaleString("en")} stars` : "", text(r.language), r.held ? "on this device" : ""].filter(Boolean).join(" · ")));
    b.append(el("span", "g-rank", String(i + 1)), pic, w); b.addEventListener("click", (e) => { e.stopPropagation(); open(r.address, r.title); }); return b;
  };
  const show = (rows) => list.replaceChildren(...rows.filter((r) => typeof r?.address === "string").slice(0, 3).map(row));
  show(SHELF);

  let timer = 0, asked = 0;
  async function find(typed) {
    const q = typed.trim(), mine = ++asked; if (!q) { show(SHELF); note.textContent = ""; return null; }
    if (/^(https?:\/\/github\.com\/)?[\w.-]+\/[\w.-]+(@[\w./-]+)?\/?$/.test(q)) { show([{ address: q.replace(/^https?:\/\/github\.com\//, "").replace(/\/$/, ""), title: q.split("/").filter(Boolean).pop(), about: "Open this repository" }]); return null; }
    const t = performance.now(), got = await ask({ search: q }); if (mine !== asked) return null;
    if (got.failed || !Array.isArray(got.rows)) { note.textContent = text(got.failed) || "The engine gave no answer."; return got; }
    show(got.rows); note.textContent = got.rows.length ? "" : "Nothing found."; const done = { query: q, rows: got.rows.length, githubMs: got.ms, shownMs: Math.round(performance.now() - t) }; stat.searches.push(done); return done;
  }
  field.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(() => find(field.value), 300); });
  field.addEventListener("keydown", (e) => { if (e.key === "Enter") { clearTimeout(timer); const first = list.querySelector(".g-row"); if (/\//.test(field.value) && first) first.click(); else find(field.value); } });
  lab.github.find = find; lab.github.open = open; lab.github.close = shut;
  await door; return lab.github;
}
