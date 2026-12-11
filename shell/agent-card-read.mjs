// The agents list's card: its words and codes, read from Hologram's model, ui/app/src/AgentCard.lex.tex, for
// ui-sync.mjs to write into ui-surfaces.mjs. The model decides which card is open, what it says and offers, and what
// an act's answer leads to (its `step` and `view`, asked through the ui kernel's card word); each of its words is a
// key of Q's desk words (DESK, AgentDesk.lex.tex). What is read here is only that vocabulary, in its one form.
import { readModelWords } from "./agent-panel-read.mjs";

/** True when `text` is the card's model (by its definitions). */
export const isAgentCard = (text) => /\n  name: cardSays,\n  parameters: \[\],\n  result: \(List String\),\n/.test(String(text ?? "").replace(/\r\n/g, "\n"));

/** { says, codes }: the card's words (DESK keys; say n is says[n - 1]) and its numbers by group and by size. */
export const readAgentCard = (text) => readModelWords(text, {
  list: "cardSays", tag: "card-model.form",
  groups: ["on", "card", "outcome", "refusal", "do", "head", "focus"],
  sizes: { eventNumbers: "cardEventNumbers", stateNumbers: "cardStateNumbers", rowNumbers: "cardRowNumbers", viewNumbers: "cardViewNumbers", shownNumbers: "cardShownNumbers" },
});
