# Vendored prism-code

`src/` holds files copied byte for byte from `src/` of prism-code 0.11.21, as npm publishes it (`prism-code@0.11.21`): `index.mjs`, `blake3.mjs`, `browser.mjs` and every file they import that a browser build keeps (the package's own `browser` map leaves out `node.mjs`, `images-namespace.mjs`, `check.mjs` and `attest.mjs`). Nothing here is rebuilt or edited.
`LICENSE` is that package's licence (MIT, UOR Foundation).
`../../fixtures/Calculator.holo` is the package's own sample app.

0.10.5 is the first release whose reader checks a holo v6's members by BLAKE3 (UOR-Foundation/prismpm#798), so a v6 verifies. Its `blake3.mjs` is the faster one (#781), with the same exports and digests as before.

Since prism-code 0.11.14 (npm): journey/prove-core.mjs, vendor/kernel-path/emit.mjs and vendor/kernel-path/lower.mjs are copied again, unchanged; plan.mjs and declarations.mjs were already those bytes. The earlier lower.mjs could not put the length of a string, or the number of a byte, to Lean's kernel, so a page could not prove again an app that 0.11.14 built with either, the boot app among them. A test holds LOWERING_LABEL to the three files it names.

Since prism-code 0.11.21 (npm): the same files are copied again from that release, unchanged. Its lower.mjs puts `utf8_encode` over a string to Lean's kernel (`String.toByteArray`), so a page can prove again an app the new starter builds. 0.11.21's reader already hashes each byte once, so the earlier local patch (`upstream/prism-code-hash-once.patch`) is not applied on top of it.
