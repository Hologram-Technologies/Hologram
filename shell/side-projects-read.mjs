// The home sidebar's words and codes, read from Hologram's model, ui/app/src/SideProjects.lex.tex, for ui-sync.mjs to
// write into ui-surfaces.mjs. The model decides the sidebar's sections, folds, pins, menus and the name being typed
// (its `step` and `view`, asked through the ui kernel's side word); what is read here is only the vocabulary the host
// carries, in its one form, as the panel's is (agent-panel-read.mjs).
import { readModelWords } from "./agent-panel-read.mjs";

/** True when `text` is the sidebar's model (by its definitions). */
export const isSideProjects = (text) => /\n  name: sideSays,\n  parameters: \[\],\n  result: \(List String\),\n/.test(String(text ?? "").replace(/\r\n/g, "\n"));

/** { says, codes }: the sidebar's words (say n is says[n - 1]) and its numbers by group and by size. */
export const readSideProjects = (text) => readModelWords(text, {
  list: "sideSays", tag: "side-model.form",
  groups: ["on", "act", "menu", "naming", "do", "fold", "section"],
  sizes: { eventNumbers: "sideEventNumbers", headerNumbers: "sideHeaderNumbers", sectionNumbers: "sideSectionNumbers", entryNumbers: "sideEntryNumbers", rowNumbers: "sideRowNumbers", viewNumbers: "sideViewNumbers", blockNumbers: "sideBlockNumbers", shownNumbers: "sideShownNumbers", mostChats: "mostChats" },
});
