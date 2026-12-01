// The toolchain the Prism shell's init, check, build and verify run: prism-code's own release, the bytes
// `npx prism-code@<prismCode>` runs, as npm publishes it. toolchain/listing.json names every file the shell takes from
// that release (prism-code's modules, the evaluator guest, the canonical template and starter page init writes,
// LexLean) by its BLAKE3 label, and the release by the integrity npm states for its tarball; `label` is the label of
// the listing itself. toolchain/pin.mjs writes the listing and this pin, and `node toolchain/pin.mjs --check` says
// when npm has a newer release.
//
// Files are fetched by label from the IDE's κ folder (`source` + `store`, as ide.json names it), or, for the few it
// does not serve, from toolchain/kappa/ beside the shell. Where a file comes from changes nothing: each is held to the
// label the listing gives it. Lean's kernel is not taken from the release: the shell proves with its own
// (lean-kernel/, reprove.mjs), the same kernel prism-code pins.
export const TOOLCHAIN = Object.freeze({
  label: "blake3:a2d0443a086a53468c6e311c056a5e0d60e97a083a0281e9234e1192d3382e75",
  prismCode: "0.11.13",
  // The Prism skill's SKILL.md, as the release pins it (skill/skills.json): an agent reads the skill as a rule only when
  // it is these bytes (agent-rules.mjs), as `prism-code skill verify` holds an installed skill to the same pin.
  skill: "blake3:922d693ed8a95406a2842fde68c0eba2deda1ae4d3d8d7f6e59ba612e3638dee",
  listing: "toolchain/listing.json",
  kept: "toolchain/kappa/",
  source: "https://uor-foundation.github.io/prismpm/",
  store: "kappa/",
});
