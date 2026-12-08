// The project page's words and codes, read from Hologram's model, ui/app/src/ProjectPage.lex.tex, for ui-sync.mjs
// to write into ui-surfaces.mjs. The model decides what the page shows and which effect comes next (its `step` and
// `view`, asked through the ui kernel's project word); what is read here is only that vocabulary, in its one form, as
// the panel's is (agent-panel-read.mjs).
import { readModelWords } from "./agent-panel-read.mjs";

/** True when `text` is the project page's model (by its definitions). */
export const isProjectPage = (text) => /\n  name: projectSays,\n  parameters: \[\],\n  result: \(List String\),\n/.test(String(text ?? "").replace(/\r\n/g, "\n"));

/** { says, codes }: the project page's words (say n is says[n - 1]) and its numbers by group and by size. */
export const readProjectPage = (text) => readModelWords(text, {
  list: "projectSays", tag: "project-model.form",
  groups: ["on", "do", "theme", "view", "side", "pick", "chose", "from"],
  sizes: { eventNumbers: "projectEventNumbers", stateNumbers: "projectStateNumbers", viewNumbers: "projectViewNumbers", rowNumbers: "projectRowNumbers" },
});
