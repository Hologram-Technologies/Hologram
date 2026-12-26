// The toolchain the Prism shell's init, check, build and verify run: prism-code's own release, the bytes
// `npx prism-code@<prismCode>` runs, as npm publishes it. toolchain/listing.json names every file the shell takes from
// that release (prism-code's modules, the evaluator guest, the canonical template and starter page init writes,
// LexLean) by its BLAKE3 label, and the release by the integrity npm states for its tarball; `label` is the label of
// the listing itself. toolchain/pin.mjs writes the listing and this pin, and `node toolchain/pin.mjs --check` says
// when npm has a newer release.
//
// Files are fetched by label from toolchain/kappa/ beside the shell, every one of them. A file a listing does not mark
// as kept here is fetched from the IDE's κ folder instead (`source` + `store`, as ide.json names it). Where a file comes
// from changes nothing: each is held to the label the listing gives it. Lean's kernel is not taken from the release:
// the shell proves with its own (lean-kernel/, reprove.mjs), the same kernel prism-code pins.
export const TOOLCHAIN = Object.freeze({
  label: "blake3:464f966f051f1607379b1a2d8be982ce2fa257c7bb1d21a7c3e1b99eeb5bbb33",
  prismCode: "0.11.16",
  listing: "toolchain/listing.json",
  kept: "toolchain/kappa/",
  source: "https://uor-foundation.github.io/prismpm/",
  store: "kappa/",
  // The release's Prism skill, SKILL.md's label (listing.json's skill/SKILL.md): the one skill that may become an
  // agent's instruction (agent-rules.mjs) and that an outside agent is handed (agent-mcp.mjs). toolchain/pin.mjs
  // writes it with the rest.
  skill: "blake3:922d693ed8a95406a2842fde68c0eba2deda1ae4d3d8d7f6e59ba612e3638dee",
});
