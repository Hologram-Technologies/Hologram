// The surface preview's page (extension.js, Open Preview to the Side): the module's text in, drawn by the one
// renderer every surface is drawn by (surface-render.mjs, the shell's own, held equal by test/ide-extension.test.mjs).
// It draws the latest text once a frame; text that is not a surface in the writer's form leaves the last good drawing
// on screen and says why, as a Markdown preview keeps its last render while you type. A click selects an element:
// the editor selects its record, ready for Ctrl/Cmd+L. A button's action is shown, never run: the model answers it in
// the app, not in the editor.
import { readSurface } from "./surface.mjs";
import { elementAt, renderSurface } from "./surface-render.mjs";

const vscode = acquireVsCodeApi();
const bar = document.getElementById("bar");
const box = document.getElementById("surface");
let pending = null, drawing = false, selected = null, last = null;

function say(text, tone) { bar.textContent = text; bar.dataset.tone = tone; }

function draw() {
  drawing = false;
  const { text, source } = pending;
  pending = null;
  let surface;
  try { surface = readSurface(text); } catch (error) {
    // Half-typed text is not yet a surface: said plainly. A rule the surface breaks (a component, a variant) is named.
    say(error.code === "surface.form" ? "Not a complete surface yet: keep typing, or undo. Showing the last good drawing." : `${error.message}. Showing the last good drawing.`, "warn");
    return;
  }
  const t0 = performance.now();
  renderSurface(box, surface.elements, { onAction: (line) => say(`In the app, this asks the model: ${line}`, "info") });
  const ms = performance.now() - t0;
  last = surface;
  if (selected) box.querySelector(`[data-surface-id="${CSS.escape(selected)}"]`)?.setAttribute("data-selected", "");
  const count = `${surface.elements.length} element${surface.elements.length === 1 ? "" : "s"}, drawn in ${ms < 1 ? "<1" : ms.toFixed(0)} ms`;
  say(source === "q" ? `Q's branch, not yet kept: review and keep it to make it yours · ${count}` : `${surface.module} · live from the editor · ${count}`, source === "q" ? "q" : "live");
}

window.addEventListener("message", ({ data }) => {
  if (data?.type !== "surface" || typeof data.text !== "string") return;
  pending = { text: data.text, source: data.source === "q" ? "q" : "editor" };
  if (!drawing) { drawing = true; requestAnimationFrame(draw); }
});

// A click picks an element (Cursor's way of pointing at a piece of the page for the agent): it is marked here, and
// the editor selects its record. A button is picked like anything else: its action runs only in the app.
box.addEventListener("click", (event) => {
  const id = elementAt(event.target);
  if (!id) return;
  event.preventDefault();
  box.querySelector("[data-selected]")?.removeAttribute("data-selected");
  box.querySelector(`[data-surface-id="${CSS.escape(id)}"]`)?.setAttribute("data-selected", "");
  selected = id;
  vscode.postMessage({ type: "select", id });
}, true);

say(last ? "" : "Waiting for the surface…", "live");
vscode.postMessage({ type: "ready" });
