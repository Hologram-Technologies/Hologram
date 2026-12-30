// The origin pilot's model names what its page says it names. A text match: it verifies no proof.
// The generated JavaScript is uncertified and is not loaded by the product.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const model = readFileSync(new URL("../../../model/network/origin/src/Origin.lex.tex", import.meta.url), "utf8");
const proofs = readFileSync(new URL("../../../model/network/origin/src/OriginProofs.lex.tex", import.meta.url), "utf8");

test("the origin model states the six roots the product module exports", () => {
  for (const name of ["base32", "fromBase32", "domainOf", "hostOf", "labelOfHost", "placeOf"]) {
    assert.match(model, new RegExp(`name: ${name},`));
  }
});

test("the origin proofs file has these theorem names (text match, not a verification)", () => {
  for (const name of [
    "rfc_foobar_encodes_to_mzxw6ytboi",
    "leftover_nonzero_bits_are_refused",
    "thirty_two_zero_bytes_encode_to_fifty_two_a",
    "domain_is_lowercased",
    "a_non_blake3_label_is_refused",
    "no_domain_leaves_the_page_where_it_is",
  ]) assert.match(proofs, new RegExp(`name: ${name},`));
});
