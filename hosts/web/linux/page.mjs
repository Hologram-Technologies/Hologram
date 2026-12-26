// SPDX-License-Identifier: Apache-2.0
// The page: one terminal over the whole window. Each key goes to Linux as the byte a terminal sends, and Linux's bytes
// go to the terminal as they come. Every sentence stands in index.html; the state says which one shows.
const $ = (id) => document.getElementById(id), data = document.body.dataset, FONT = { fontFamily: "ui-monospace, Consolas, Menlo, monospace", fontSize: 15 };
const term = new Terminal({ ...FONT, screenReaderMode: true, scrollback: 5000, theme: { background: "#1f1f1e", foreground: "#e8e6e3" } }), worker = new Worker("worker.mjs", { type: "module" });
const type = (text) => worker.postMessage(new TextEncoder().encode(text));
term.open($("term")); term.focus(); term.onData(type);
// Linux asks after each prompt where the cursor is, and loses keys that come just after the answer. So the terminal leaves
// that question unanswered, except in the last corner of the window: vi and less go there first, to learn its size.
term.parser.registerCsiHandler({ final: "n" }, ([what]) => { const { cursorX, cursorY } = term.buffer.active; return what === 6 && (cursorX !== term.cols - 1 || cursorY !== term.rows - 1); });
// With its screen reader list on, the terminal leaves out text that no key typed (dictation, an emoji panel). It goes from here.
let keyed = false; for (const [event, now] of [["keydown", true], ["keyup", false], ["blur", false]]) term.textarea.addEventListener(event, () => { keyed = now; });
term.textarea.addEventListener("input", ({ data, inputType }) => { if (inputType === "insertText" && !keyed) type(data); });
// one character's size, measured in the terminal's own font, gives the columns and rows
const size = () => { const s = document.createElement("span"); Object.assign(s.style, { position: "fixed", fontFamily: FONT.fontFamily, fontSize: "15px", lineHeight: "normal" }); s.textContent = "W".repeat(50); document.body.append(s); const r = s.getBoundingClientRect(); s.remove(); term.resize(Math.max(20, Math.floor((innerWidth - 16) / (r.width / 50))), Math.max(5, Math.floor(innerHeight / Math.ceil(r.height)))); };
addEventListener("resize", size); size();
worker.onmessage = ({ data: { said = "", ...facts } }) => { term.write(said); Object.assign(data, facts); $("release").textContent = data.release; };
worker.onerror = () => { data.state = "stopped"; };
$("back").onclick = () => location.reload(); $("interrupt").onclick = () => { type("\x03"); term.focus(); };
$("copy").onclick = () => { term.selectAll(); navigator.clipboard.writeText(term.getSelection()); term.clearSelection(); };
