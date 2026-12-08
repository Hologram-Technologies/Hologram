// The boot page's words and codes, read from Hologram's model, ui/app/src/BootPage.lex.tex, for ui-sync.mjs to write
// into ui-surfaces.mjs. The model decides the page's phase, what its status line says, why a boot failed and which
// effect comes next (its `step` and `view`, asked through the ui kernel's boot word); what is read here is only that
// vocabulary, in its one form, as the panel's is (agent-panel-read.mjs).
import { readModelWords } from "./agent-panel-read.mjs";

/** True when `text` is the boot page's model (by its definitions). */
export const isBootPage = (text) => /\n  name: bootSays,\n  parameters: \[\],\n  result: \(List String\),\n/.test(String(text ?? "").replace(/\r\n/g, "\n"));

/** { says, codes }: the boot page's words (say n is says[n - 1]) and its numbers by group and by size. */
export const readBootPage = (text) => readModelWords(text, {
  list: "bootSays", tag: "boot-model.form",
  groups: ["on", "phase", "do"],
  sizes: { eventNumbers: "bootEventNumbers", stateNumbers: "bootStateNumbers", viewNumbers: "bootViewNumbers" },
});
