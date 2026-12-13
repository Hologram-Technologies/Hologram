// browse.mjs: the address bar and status line around a mirrored page (mirror.html, mirror-view.mjs).
const $ = (id) => document.getElementById(id);
const view = $("view");
const go = (to) => {
  let u = to.trim();
  if (!u) return;
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  $("address").value = u;
  view.src = `./mirror.html?url=${encodeURIComponent(u)}`;
  history.replaceState(null, "", `#${u}`);
  $("said").textContent = `Opening ${u}…`;
};
$("bar").addEventListener("submit", (e) => { e.preventDefault(); go($("address").value); });
$("back").addEventListener("click", () => view.contentWindow?.postMessage({ type: "hologram.mirror.act", act: { kind: "back" } }, location.origin));
$("forward").addEventListener("click", () => view.contentWindow?.postMessage({ type: "hologram.mirror.act", act: { kind: "forward" } }, location.origin));
let first = 0;
addEventListener("message", (e) => {
  if (e.origin !== location.origin || e.data?.type !== "hologram.mirror") return;
  const m = e.data;
  if (m.refused) { $("said").textContent = `Not opened: ${m.refused}`; return; }
  if (m.url && document.activeElement !== $("address")) $("address").value = m.url;
  if (m.title) document.title = m.title;
  const f = m.frame;
  if (f) $("said").textContent = `${f.pieces} new pieces, ${(f.bytes / 1024).toFixed(1)} KB · engine read ${f.captureMs} ms, named ${f.nameMs} ms · checked ${f.checkMs} ms, drawn ${f.drawMs} ms · ${m.total.frames} frames, ${m.total.held} pieces held`;
});
if (location.hash.length > 1) go(decodeURIComponent(location.hash.slice(1)));

// The panel: what moves now, measured once a second from the view (mirror-view.mjs) and the host's own count.
const rows = (id, pairs) => { const dl = $(id); dl.replaceChildren(...pairs.flatMap(([k, v]) => { const dt = document.createElement("dt"); dt.textContent = k; const dd = document.createElement("dd"); dd.textContent = v; return [dt, dd]; })); };
let was = null;
setInterval(async () => {
  const m = view.contentWindow?.mirror;
  if (!m) return;
  let host = null;
  try { host = await (await fetch("./mirror/stat", { cache: "no-store" })).json(); } catch {}
  const t = m.tiles, now = { at: performance.now(), records: t.records, sent: t.sent, held: t.held, bytes: host?.tiles?.sentBytes ?? 0, frames: m.stat.frames };
  const s = was ? (now.at - was.at) / 1000 : 0;
  const per = (k) => (s ? (now[k] - was[k]) / s : 0);
  const fps = per("records"), tiles = per("sent") + per("held");
  rows("screen", [["Refreshes", host?.screenHz ? `${host.screenHz} a second` : "measuring"], ["Pixel density", `${devicePixelRatio}x`], ["Engine draws at", host?.engineHz ? `${host.engineHz} a second` : "60 a second"]]);
  rows("page", [
    ["Frames so far", m.stat.frames], ["Pieces held", m.held.size], ["Kept on this device", m.stat.kept ?? 0], ["Not sent: already held", host?.reused ?? 0], ["Asked for again", m.stat.asked ?? 0], ["Named on the host", host?.named ?? "–"],
    ["Engine read", `${(host?.captureMs ?? 0).toFixed(1)} ms`], ["Naming", `${(host?.nameMs ?? 0).toFixed(1)} ms`],
    ["Checking", `${m.stat.checkMs.toFixed(1)} ms`], ["Drawing", `${m.stat.drawMs.toFixed(1)} ms`], ["Refused", m.stat.refused],
  ]);
  const regions = [...(m.regions?.values() ?? [])];
  rows("pics", [
    ["Regions", regions.length ? regions.map((r) => `${r.pw}x${r.ph}`).join(", ") : "none"], ["Drawn by", t.drawer || "–"],
    ["Frames a second", fps.toFixed(1)], ["Tiles a second", tiles.toFixed(0)],
    ["Sent with pixels", `${s ? (per("sent") / Math.max(fps, 1e-9)).toFixed(1) : 0} a frame`], ["Sent as a name only", `${s ? (per("held") / Math.max(fps, 1e-9)).toFixed(1) : 0} a frame`],
    ["Bytes a second", `${(per("bytes") / 1e6).toFixed(1)} MB`], ["Tiles kept", `${m.tileKeep?.size ?? 0} of 4096`], ["Tiles kept from before", t.keptTiles ?? 0], ["Refused", t.refused],
  ]);
  rows("ms", [["Taking the engine's screen", (host?.tiles?.castMs ?? 0).toFixed(1)], ["A sharp read when still", (host?.tiles?.shootMs ?? 0).toFixed(1)], ["Finding what changed and naming", (host?.tiles?.nameMs ?? 0).toFixed(2)], ["Checking and drawing", t.drawMs.toFixed(2)]]);
  was = now;
}, 1000);
