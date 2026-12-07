// files.html: Projects. The /workspace folder of the site's Linux machine (machine-home.mjs), read and written through
// its shared folder: what is listed here is what `ls /workspace` prints there, and a file saved here is in the machine
// at once. Opening it is asking for the machine. A refusal is shown by its name.
//
// window.files says how far it got: { phase, error, path, entries }.
import { homeMachine, sentence } from "./machine-home.mjs";

const $ = (id) => document.getElementById(id);
const home = homeMachine();
const files = { phase: home.state.phase, error: null, path: "", entries: [] };
globalThis.files = files;
const TEXT_LIMIT = 256 * 1024;
let opened = null;
const say = (text, state = "wait") => { $("state").textContent = text; $("state").dataset.state = state; };
const show = (state) => { if (files.phase === "open") return; const text = sentence(state); say(text, state.phase === "refused" ? "refused" : state.phase === "failed" ? "fail" : text ? "wait" : "ok"); };
const off = home.on(show);
addEventListener("pagehide", off);
const button = (text, act) => { const b = Object.assign(document.createElement("button"), { type: "button", textContent: text }); b.addEventListener("click", act); return b; };
const join = (dir, name) => (dir ? `${dir}/${name}` : name);

// Only the listing asked for last is shown: a refresh still in flight must not undo the folder a click just opened.
let asked = 0;
async function list(path = files.path) {
  const mine = (asked += 1);
  const entries = (await home.shared.list(path)) ?? [];
  if (mine !== asked) return;
  files.path = path;
  files.entries = entries.map(({ name, dir, size }) => ({ name, dir: Boolean(dir), size: size ?? 0 })).sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name));
  const crumbs = [button("/workspace", () => list(""))];
  path.split("/").filter(Boolean).forEach((part, i, all) => crumbs.push(document.createTextNode("/"), button(part, () => list(all.slice(0, i + 1).join("/")))));
  $("path").replaceChildren(...crumbs);
  $("list").replaceChildren(...(files.entries.length ? files.entries.map((entry) => {
    const li = document.createElement("li");
    li.append(button(entry.dir ? `${entry.name}/` : entry.name, () => (entry.dir ? list(join(path, entry.name)) : open(join(path, entry.name)))), Object.assign(document.createElement("small"), { textContent: entry.dir ? "" : `${entry.size} B` }));
    return li;
  }) : [Object.assign(document.createElement("li"), { textContent: "Nothing here yet. A file made in the machine under /workspace shows here." })]));
}

async function open(path) {
  const bytes = await home.shared.read(path);
  opened = path;
  $("file").hidden = false;
  $("file-name").textContent = `/workspace/${path}`;
  const text = bytes && bytes.length <= TEXT_LIMIT ? new TextDecoder("utf-8", { fatal: false }).decode(bytes) : null;
  $("file-text").value = text ?? "";
  $("file-text").disabled = text === null;
  $("file-save").disabled = text === null;
  $("file-note").textContent = text === null ? `${bytes?.length ?? 0} bytes: too large to show here.` : "";
}

$("file-save").addEventListener("click", async () => {
  if (opened === null) return;
  await home.shared.write(opened, new TextEncoder().encode($("file-text").value));
  $("file-note").textContent = "Saved to the machine.";
  await list();
});
$("file-delete").addEventListener("click", async () => {
  if (opened === null) return;
  await home.shared.remove(opened);
  opened = null;
  $("file").hidden = true;
  await list();
});
$("new").addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = $("new-name").value.trim();
  // One name in this folder: no separators, no parent, nothing hidden by control characters.
  if (!name || /[\/\\\u0000-\u001f]/.test(name) || name === "." || name === "..") { $("new-name").focus(); return; }
  const path = join(files.path, name);
  await home.shared.write(path, new Uint8Array());
  $("new-name").value = "";
  await list();
  await open(path);
});

try {
  await list("");
  files.phase = "open";
  say("", "ok");
  // What the machine writes shows without a reload: the folder is read again every two seconds while it is shown.
  setInterval(() => { if (document.visibilityState === "visible") list().catch(() => {}); }, 2000);
} catch (error) {
  files.phase = home.state.phase;
  files.error = { code: error?.code ?? "error", message: String(error?.message ?? error) };
  show(home.state);
  if (home.state.phase !== "refused" && home.state.phase !== "failed") say(`The folder did not open. ${files.error.code}: ${files.error.message}`, "fail");
}
