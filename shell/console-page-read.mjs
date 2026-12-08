// The System Console's words and codes, read from Hologram's model, ui/app/src/ConsolePage.lex.tex, for ui-sync.mjs
// to write into ui-surfaces.mjs. The model decides what the page shows and which effect comes next (its `step` and
// `view`, asked through the ui kernel's console word); what is read here is only that vocabulary, in its one form, as
// the panel's is (agent-panel-read.mjs).
import { readModelWords } from "./agent-panel-read.mjs";

/** True when `text` is the System Console's model (by its definitions). */
export const isConsolePage = (text) => /\n  name: consoleSays,\n  parameters: \[\],\n  result: \(List String\),\n/.test(String(text ?? "").replace(/\r\n/g, "\n"));

/** { says, codes }: the System Console's words (say n is says[n - 1]) and its numbers by group and by size. */
export const readConsolePage = (text) => readModelWords(text, {
  list: "consoleSays", tag: "console-model.form",
  groups: ["on", "phase", "kernels", "vectors", "signature", "error", "route", "shown", "do"],
  sizes: { eventNumbers: "consoleEventNumbers", stateNumbers: "consoleStateNumbers", viewNumbers: "consoleViewNumbers" },
});
