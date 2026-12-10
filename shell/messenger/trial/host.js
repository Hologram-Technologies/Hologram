// A stand-in for the window frame, for a local look only: lists what the page sends and asks it to open a row.
const view = document.getElementById("view"), rows = document.getElementById("rows"), total = document.getElementById("total");
window.heard = [];
addEventListener("message", (e) => { if (e.source !== view.contentWindow || e.origin !== location.origin) return; const d = e.data; if (!d || d.hologramFrame !== 1 || d.type !== "rooms") return;
  window.heard.push(d); rows.textContent = ""; total.textContent = "Unread: " + d.total;
  for (const r of d.rooms) { const li = document.createElement("li"); li.textContent = (r.section === 3 ? "# " : "") + r.name + (r.unread ? "  " + r.unread : ""); li.onclick = () => view.contentWindow.postMessage({ hologramFrame: 1, type: "open", id: r.id }, location.origin); rows.append(li); } });
view.addEventListener("load", () => view.contentWindow.postMessage({ hologramFrame: 1, type: "theme", theme: "dark" }, location.origin));
