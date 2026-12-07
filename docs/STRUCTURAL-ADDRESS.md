# The structural address: what the code does

This describes `shell/structure.mjs` and how `shell/names.mjs` uses it, as built in PR #167. It is a statement of
code, with vectors another track can run. It decides nothing about what κ should be; section 6 says what is open.

## 1. Two addresses, and when each applies

| | κ of the bytes | structural address |
|---|---|---|
| Names | these exact bytes | the data, whatever bytes it was written in |
| Computed as | BLAKE3 of the bytes as given | SHA-256 of the canonical text (section 2) |
| Written | `blake3:<64 hex>` | `{ "profile": "holospace/structure/1", "sha256": "<64 hex>" }` |
| Applies to | everything: every blob in the store | only bytes that are JSON the profile reads |
| Where it lives | `subject.kappa` of a binding; the store's key | `subject.structure` of a binding, beside κ and `sha256` |

κ is the store's key and the name of the object in Hologram. The structural address is a third field of a binding's
subject. Two serializations of one record have two κ and one structural address. Nothing in the code treats the
structural address as κ.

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

Which hash is published: a binding carries the SHA-256 of the canonical text, because SHA-256 is what the web's
existing tools read. The BLAKE3 of the same text is not stored; it is `labelOf(structureBytes(bytes))` with the
existing exports, and the vectors pin it.

kappa-registry's own label form was not read for this document; what is compared is the label uor-addr produces.

## 6. Open

- Whether an object's κ should be the BLAKE3 of its canonical text rather than of its bytes as given. Today it is of
  the bytes as given, everywhere in the store, and this code does not change that.
- Which of the two number rules is the standard's intent. Until that is settled, an address computed here and one
  computed by uor-addr 0.4.0 agree only for JSON whose numbers are written in their shortest form.
- The profile name `holospace/structure/1`.

## 7. Vectors

`shell/test/specs/structure-vectors.json`: for each text, its canonical text, the SHA-256 and the BLAKE3 of that
text, and whether uor-addr 0.4.0 gives the same; then the texts on which it differs with its values; then refused
texts with their codes. `shell/test/names.test.mjs` holds this module to every one. To check another
implementation: canonicalise `text`, compare with `canonical`, hash, compare.

| Text | Canonical text | SHA-256 (structural address) |
|---|---|---|
| `{"msg":"Thank you"}` | `{"msg":"Thank you"}` | `8839aafd…6920c1` |
| `{"a":1}`, `{"a":1.0}`, `{"a":1e0}` | `{"a":1}` | `015abd7f…97f862` |
| `{ "b":[1,2], "a":"x" }` | `{"a":"x","b":[1,2]}` | `721ef82f…dc317f` |
| `{"a":"é"}` in NFC and in NFD | `{"a":"é"}` in NFC | `b3a092a6…6683b1` |
| `{}` | `{}` | `44136fa3…aaff8a` |
