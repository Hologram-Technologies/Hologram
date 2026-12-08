// The run page's words and codes, read from Hologram's model, ui/app/src/RunPage.lex.tex, for ui-sync.mjs
// to write into ui-surfaces.mjs. The model decides what the page shows and which effect comes next (its `step` and
// `view`, asked through the ui kernel's run word); what is read here is only that vocabulary, in its one form, as
// the panel's is (agent-panel-read.mjs).
import { readModelWords } from "./agent-panel-read.mjs";

/** True when `text` is the run page's model (by its definitions). */
export const isRunPage = (text) => /\n  name: runSays,\n  parameters: \[\],\n  result: \(List String\),\n/.test(String(text ?? "").replace(/\r\n/g, "\n"));

/** { says, codes }: the run page's words (say n is says[n - 1]) and its numbers by group and by size. */
export const readRunPage = (text) => readModelWords(text, {
  list: "runSays", tag: "run-model.form",
  groups: ["on", "phase", "do"],
  sizes: { eventNumbers: "runEventNumbers", stateNumbers: "runStateNumbers", viewNumbers: "runViewNumbers" },
});
