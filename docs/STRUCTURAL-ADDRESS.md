# The structural address: what the code does

This describes `hosts/web/structure.mjs` and how `hosts/web/names.mjs` uses it, as built in PR #167. It is a statement of
code, with vectors another track can run. Section 6 states the two decisions the owner asked for on 2026-12-07
("proceed with optimal solution") and why each is the one taken.

## 1. Two addresses, and when each applies

| | κ of the bytes | structural address |
|---|---|---|
| Names | these exact bytes | the data, whatever bytes it was written in |
| Computed as | BLAKE3 of the bytes as given | SHA-256 of the canonical text (section 2) |
| Written | `blake3:<64 hex>` | `{ "profile": "holospace/structure/1", "sha256": "<64 hex>", "kappa": "blake3:<64 hex>" }` |
| Applies to | everything: every blob in the store | only bytes that are JSON the profile reads |
| Where it lives | `subject.kappa` of a binding; the store's key | `subject.structure` of a binding, beside κ and `sha256` |

κ is the store's key and the name of the object in Hologram. The structural address is a third field of a binding's
subject. Two serializations of one record have two κ and one structural address.

The structural address is written in two digests of the one canonical text: `sha256`, which the web's existing tools
read, and `kappa`, the BLAKE3 label of that text. That `kappa` is not a second rule. It is the store's one rule, κ is
BLAKE3 of bytes, applied to the canonical text: put that text in the store and this is its key. `names.sameData`
answers to either form.

## 2. The canonical form

The input is bytes. The steps, in order:

1. **Decode** as UTF-8, strictly. A byte order mark is not skipped: such text is refused.
2. **Read exactly** as JSON (RFC 8259). The whole text must be one value; nothing may follow it.
3. **Attributes.** An object's attributes are its members: a name and a value. The values are null, true, false,
   number, string, array, object. There is no other kind, and no member is special (`__proto__` is a member).
4. **Names and strings** are put in Unicode NFC. Two names in one object that are the same before or after NFC are
   refused as a duplicate.
5. **Numbers** are their value, not their spelling: `1`, `1.0`, `1e0` and `10E-1` are one number. A number is
   accepted only if an IEEE 754 double holds exactly the decimal value its text wrote; otherwise it is refused, since
   it would be written back as another number. Minus zero is zero.
6. **Order.** Members are written sorted by name, by UTF-16 code units (RFC 8785). Array order is data and is kept.
7. **Write** as RFC 8785 (JCS): no spacing, shortest number form, minimal string escapes.
8. **Hash** the resulting UTF-8 text with SHA-256.

**Nesting.** A nested object or array is canonicalised in place, as part of the one text. There is no hash per
nested object and no tree of hashes: one object, one text, one digest.

**References to other objects.** The code has no reference type. A reference is a string member whose value is the
other object's label (`"blake3:…"`), and it is hashed as that string. So an object that refers to another by κ
changes its own address when the referred object's bytes change, and not otherwise. Because an address is computed
from the content, an object cannot contain its own address, and a set of objects cannot refer to each other in a
cycle by address.

**A name that carries it (Phase 2).** `https://host/path#data-sha256-<64 hex>` names the data at that URL by its
structural SHA-256. The names kernel's `kind` word reads it as `data`; `bind` fetches the URL, computes the address of
the bytes it got, and binds as `fixed` only when it equals the hex, whatever the bytes. Other data, or bytes that are
not JSON the profile reads, are refused `name.mismatch`. `#sha256-<hex>` stays the digest of the bytes; the two are
never read as each other. The reference in such a name came with the link, not from the owner: it shows the data is
what the link says, not who published it.

## 3. What it refuses

| Refusal | When |
|---|---|
| `structure.invalid` / `utf8` | the bytes are not UTF-8 |
| `structure.invalid` / `value`, `object`, `array`, `member`, `string`, `trailing` | the text is not JSON |
| `structure.invalid` / `duplicate` | a member name is written twice, as written or after NFC |
| `structure.unsupported` / `number` | a number a double does not hold exactly (`9007199254740993`, `0.10000000000000000001`, `1e400`) |
| `structure.unsupported` / `surrogate` | a string with half a surrogate pair |
| `structure.unsupported` / `depth` | nesting deeper than 256 |

A refused text gets no structural address. It is still bound by its κ.

## 4. What it cannot address

- **Anything that is not JSON.** A tarball, an image, a model file, source code: these have a κ and no structural
  address. The binding simply omits the field.
- **Large JSON.** `names.mjs` computes it only for subjects up to 8 MiB that begin with `{` or `[`.
- **Other formats of the same data.** YAML, TOML, CBOR or XML of the same record are other bytes with no structural
  address here.
- **Numbers beyond a double.** Big integers and long decimals are refused, not approximated.
- **Meaning.** Two records that mean the same and differ in a member name, a unit or an array's order are different
  data to this code.
- **Parts.** There is no address for a sub-object, so one cannot say "this member is the same" without the whole.

## 5. Against uor-addr and its κ-label

`@uor-foundation/uor-addr` 0.4.0 states its JSON rule as RFC 8259 + RFC 8785 + NFC, the same three standards, and
writes its label as `blake3:<64 hex>`. Run here on 2026-12-07 (`kappa.jsonAddress` and
`kappa.jsonAddressWithHash(bytes, "sha256")`):

- **Same canonical text, on every vector tried but two classes.** Its `sha256` value equals this module's structural
  address, and its `blake3:` label equals the BLAKE3 of this module's canonical text. So its κ-label for JSON is the
  BLAKE3 of the same text this module hashes with SHA-256: one canonical form, two hash functions.
- **Difference 1: number spelling.** uor-addr gives `{"a":1}` one address and `{"a":1.0}` and `{"a":1e0}` another.
  This module gives all three one address, as RFC 8785 (which writes all three as `1`) and arXiv 2610.24916 do.
- **Difference 2: numbers a double cannot hold.** uor-addr accepts `{"a":9007199254740993}` and gives it an address.
  This module refuses it.
- **Agreement on refusals:** a duplicate member name, empty input and cut-off text are refused by both.

Which hash is published: both. A binding carries the SHA-256 of the canonical text and its BLAKE3 label
(`subject.structure.kappa`), so a label uor-addr computed for JSON whose numbers are in shortest form finds the
binding here. The vectors pin both.

kappa-registry's own label form was not read for this document; what is compared is the label uor-addr produces.

## 6. Decided, and what stays open

**κ stays the hash of the bytes as given; the data gets its κ by the same rule.** Three reasons, each a fact:

1. Only a hash of the bytes received can check the bytes received. A store, a cache or a mirror that is handed bytes
   and a label must be able to hash and compare without parsing. A label of the canonical text cannot do that.
2. Most objects have no canonical text: a tarball, a wasm module, an image, a holo. One rule that covers every object
   is simpler than one rule for JSON and another for the rest, and every label already issued stays true.
3. Nothing is lost. The canonical text is itself bytes, so it has a κ by the same rule, and the binding records it
   (`subject.structure.kappa`). "The object addressed by its attributes" is that label; "these exact bytes" is the
   other; the binding is the signed statement that joins them.

**A number is its value, not its spelling, and a number a double cannot hold is refused.** RFC 8785, which both this
module and uor-addr cite, writes a number as ECMAScript does (section 3.2.2.3), so `1`, `1.0` and `1e0` are all
written `1`; and it requires I-JSON numbers (RFC 7493), which are doubles. uor-addr 0.4.0 departs from the standard
it names on both points. This module does not follow it there. Until uor-addr changes, its label and this module's
agree for JSON whose numbers are written in shortest form, and differ otherwise.

Still open:

- Reporting the two number cases to uor-addr. It is a public post, so it waits for the owner's word.
- The profile name `holospace/structure/1`.
- kappa-registry's own label form, not read first-hand.

## 7. Vectors

`hosts/web/test/specs/structure-vectors.json`: for each text, its canonical text, the SHA-256 and the BLAKE3 of that
text, and whether uor-addr 0.4.0 gives the same; then the texts on which it differs with its values; then refused
texts with their codes. `hosts/web/test/names.test.mjs` holds this module to every one. To check another
implementation: canonicalise `text`, compare with `canonical`, hash, compare.

| Text | Canonical text | SHA-256 (structural address) |
|---|---|---|
| `{"msg":"Thank you"}` | `{"msg":"Thank you"}` | `8839aafd…6920c1` |
| `{"a":1}`, `{"a":1.0}`, `{"a":1e0}` | `{"a":1}` | `015abd7f…97f862` |
| `{ "b":[1,2], "a":"x" }` | `{"a":"x","b":[1,2]}` | `721ef82f…dc317f` |
| `{"a":"é"}` in NFC and in NFD | `{"a":"é"}` in NFC | `b3a092a6…6683b1` |
| `{}` | `{}` | `44136fa3…aaff8a` |
