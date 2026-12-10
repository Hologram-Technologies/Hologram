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
