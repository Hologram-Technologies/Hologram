// Feedback, finished on GitHub. The desktop's sheet asks two things (what kind: an idea, a problem or love; and what
// is on the person's mind) and opens a new issue on the project's GitHub already filled in: a title from the first
// words, a label for the kind,
// and, when the person leaves it ticked, a few facts about this computer that help to act on it (browser, screen,
// boot verification). Never a name, an account, a file or an address. The person presses Submit on GitHub, so the
// feedback is theirs and public there; nothing goes to a server of ours.

export const REPOSITORY = "Hologram-Technologies/holospace";
export const KINDS = Object.freeze({
  idea: { label: "💡 Idea", tag: "enhancement" },
  problem: { label: "🐞 Problem", tag: "bug" },
  love: { label: "❤️ Love", tag: "feedback" },
});

/** A title from the first words of the feedback, prefixed with its kind. */
export function titleOf(kind, text) {
  const words = String(text).trim().replace(/\s+/g, " ");
  const first = words.split(/(?<=[.!?])\s/)[0];
  const cut = first.length > 72 ? `${first.slice(0, 71).replace(/\s+\S*$/, "")}…` : first;
  return `${KINDS[kind]?.label ?? "Feedback"}: ${cut || "feedback"}`;
}

/** The GitHub address that opens the filled-in issue. `facts` are rows of [name, value], or none. */
export function issueAddress({ kind, text, facts = [] }, repository = REPOSITORY) {
  const url = new URL(`https://github.com/${repository}/issues/new`);
  url.searchParams.set("title", titleOf(kind, text));
  url.searchParams.set("labels", KINDS[kind]?.tag ?? "feedback");
  const body = [String(text).trim()];
  if (facts.length) body.push("", "<details><summary>This computer</summary>", "", ...facts.map(([name, value]) => `- ${name}: ${value}`), "", "</details>");
  body.push("", "_Sent from Hologram's desktop._");
  url.searchParams.set("body", body.join("\n").slice(0, 6000));
  return url.href;
}

/** The facts worth sending, from the System panel's rows: nothing that names the person. */
export const SHAREABLE = Object.freeze(["Boot steps", "Started in", "Verification", "Browser", "Processors", "Memory", "Screen"]);
export const shareable = (rows) => rows.filter(([name]) => SHAREABLE.includes(name)).map(([name, value]) => [name, value]);

/** The sheet: open, fill, and hand over to GitHub. `facts()` gives the System panel's rows. */
export function startFeedback({ facts = () => [] } = {}) {
  const $ = (id) => document.getElementById(id);
  const sheet = $("feedback");
  const form = $("feedback-form");
  const openSheet = () => {
    for (const menu of document.querySelectorAll(".pop:popover-open")) menu.hidePopover();
    $("feedback-status").textContent = "";
    sheet.hidden = false;
    form.text.focus();
  };
  for (const trigger of document.querySelectorAll("[data-feedback]")) trigger.addEventListener("click", (event) => { event.preventDefault(); openSheet(); });
  $("feedback-close").addEventListener("click", () => { sheet.hidden = true; });
  sheet.addEventListener("keydown", (event) => { if (event.key === "Escape") sheet.hidden = true; });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = form.text.value.trim();
    if (!text) { form.text.focus(); return; }
    const address = issueAddress({ kind: form.kind.value, text, facts: form.attach.checked ? shareable(facts()) : [] });
    window.open(address, "_blank", "noopener");
    $("feedback-status").textContent = "GitHub opened with your feedback. Press Submit new issue to post it.";
    form.text.value = "";
  });
}
