// What a file derived from the model may be called (docs/HOLO-BUILD-PLAN.md, step 3.1): the label a person reads on
// it, so that "projected" is never said of something that was not.
//
// The decision is not made here. `decide({ kind, writer, app, bytes, target, certificate })` gives projected,
// intact, bindings or refuse: the `project` word's answer (HK-75, provisional; its rule table is written and waits to
// be placed in the agent kernel, and `projectTable` below is that table until it is). This file is the body: the
// words shown for each answer, and the rule that a derived file with no answer is not projected.
//
// What a tab can establish today, said plainly: nothing here yet produces the facts the word needs. The LexLean in
// the tab is a check-only build and makes no certified program; no target's validation evidence is pinned in a
// release; and a certificate cannot be checked here. So every derived file is labelled "not projected" until a
// caller brings facts it has established. The label is never guessed from where a file lies or what it is named.
export const projectTable = async ({ kind, writer, app, bytes, target, certificate }) => {
  if (writer === "agent" || writer === "person") return "refuse";
  if (app === "unproved") return "refuse";
  if (bytes === "differ") return "refuse";
  if (kind === "bindings") return "bindings";
  if (target === "ungated") return "refuse";
  if (certificate === "checked") return "projected";
  if (certificate === "intact") return "intact";
  return "refuse";
};

/** Whether a path is a file derived from the model: anything under a .prism/ folder, which only the toolchain writes. */
export const isDerived = (path) => String(path ?? "").split("/").includes(".prism");

const WORDS = Object.freeze({
  projected: { label: "projected", says: "Projected from the model: its proofs were checked here." },
  // As LexLean's verify-artifact establishes it (the LexLean session's reading of its own source): every file and
  // digest recomputed, the Rust exactly the crate the certificates name, the package exporting only the recorded
  // entry. Not re-run here, because they need Lean: the axiom audit, elaboration, the leanchecker replay and
  // named-root extraction. So it never says the proofs hold.
  intact: { label: "intact", says: "Intact: the Rust is exactly the certified crate, recomputed here. Its proofs were not re-checked here." },
  bindings: { label: "bindings", says: "Bindings: a typed client that calls the verified app. Not a projection of the model." },
  none: { label: "not projected", says: "Derived from the model by the toolchain. Not projected: nothing here has established that it is." },
});

/**
 * The label for `path`. `facts` are what the caller established for it ({ kind, writer, app, bytes, target,
 * certificate }), or null when it established nothing. Gives null for a file that is not derived, else
 * { derived: true, label, says }.
 */
export async function projectionOf(path, facts = null, { decide = projectTable } = {}) {
  if (!isDerived(path)) return null;
  const complete = facts && ["kind", "writer", "app", "bytes", "target", "certificate"].every((k) => typeof facts[k] === "string");
  const said = complete ? await decide(facts) : "refuse";
  return { derived: true, ...(WORDS[said] ?? WORDS.none) };
}
