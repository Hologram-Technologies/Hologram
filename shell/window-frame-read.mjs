// The window frame's words and codes, read from Hologram's model, ui/app/src/FrameShell.lex.tex, for ui-sync.mjs to
// write into ui-surfaces.mjs. The model decides the frame: which regions show and how wide each is, which menu or
// overlay is open, what is inert behind it, what the account menu offers (its `step` and `view`, asked through the
// ui kernel's window word). What is read here is only the vocabulary the host carries, in its one form.
import { readModelWords } from "./agent-panel-read.mjs";

/** True when `text` is the frame's model (by its definitions). */
export const isFrameShell = (text) => /\n  name: frameSays,\n  parameters: \[\],\n  result: \(List String\),\n/.test(String(text ?? "").replace(/\r\n/g, "\n"));

/** { says, codes }: the frame's words (say n is says[n - 1]) and its numbers by group and by size. */
export const readFrameShell = (text) => readModelWords(text, {
  list: "frameSays", tag: "frame-model.form",
  groups: ["on", "over", "mode", "do", "host", "px", "kind", "theme", "tone", "size", "app"],
  sizes: { eventNumbers: "frameEventNumbers", stateNumbers: "frameStateNumbers", viewNumbers: "frameViewNumbers", mostSections: "mostSections", mostTabs: "mostTabs", mostKinds: "mostKinds", mostThemes: "mostThemes" },
});
