// Notes: written against Tauri's own global API (withGlobalTauri), as an app for Tauri is, with no build step.
const { core, fs, dialog, http } = window.__TAURI__;
const { BaseDirectory } = fs;
const show = (id, text) => { document.getElementById(id).textContent = text; };
const attempt = async (id, work) => { try { show(id, `ok: ${await work()}`); } catch (error) { show(id, `refused: ${error}`); } };

async function save() {
  await fs.mkdir("", { baseDir: BaseDirectory.AppData, recursive: true });
  await fs.writeTextFile("notes.txt", document.getElementById("note").value, { baseDir: BaseDirectory.AppData });
  show("saved", await fs.readTextFile("notes.txt", { baseDir: BaseDirectory.AppData }));
}

window.addEventListener("DOMContentLoaded", async () => {
  document.getElementById("save").addEventListener("click", () => attempt("saved", async () => { await save(); return document.getElementById("saved").textContent; }));
  document.getElementById("pick").addEventListener("click", () => attempt("picked", async () => {
    const path = await dialog.open({ title: "Open a note" });
    return path === null ? "nothing" : `${path}: ${await fs.readTextFile(path)}`;
  }));
  await save().catch((error) => show("saved", `refused: ${error}`));
  await attempt("denied", () => fs.writeTextFile("secret/key.txt", "x", { baseDir: BaseDirectory.AppData }));
  await attempt("outside", () => fs.writeTextFile("note.txt", "x", { baseDir: BaseDirectory.Home }));
  await attempt("fetched", async () => (await http.fetch("https://api.example.test/hello")).text());
  await attempt("blocked", async () => (await http.fetch("https://other.example.test/")).text());
  await attempt("tray", () => core.invoke("plugin:tray|new", { options: {} }));
  await attempt("spawn", () => core.invoke("plugin:shell|spawn", { program: "sh", args: [] }));
  document.body.dataset.ready = "true";
});
