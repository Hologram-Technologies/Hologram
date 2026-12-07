"""Writes the names kernel's rule tables (holospace/kernel-spec/1) into shell/test/specs/, one per word, after checking
on every request that each stated guarantee holds and each example answers as stated. A dev aid: the kernel decides;
this only writes the tables kgen.py renders and Lean's kernel then proves. Usage: names_specs.py <repo>

The labels are the host's: shell/names.mjs reads the pasted name, fetches, hashes and compares in JavaScript, unproved,
and puts what it found to the word as these facts (shell/names-kernel.mjs). The word has no hash: that a digest
matched is a fact it is told, never one it proves (docs/prompts/INTERNET-OS-PROMPT.md, section 8.1)."""
import json, sys
import agent_specs as A

del A.SPECS[:]  # agent_specs fills the list when imported; this file writes only the names kernel's words

# HK-1001 bind
A.spec("bind", "HK-1001", "Whether an external name is bound to a label",
 "decide, once a name was read and its bytes fetched and hashed on this device, whether the name is bound to their label as fixed, as movable, only after the person is asked, or not at all",
 [("kind", ["package", "pinned", "url", "label", "unknown"], "what the name is: a package and version (pkg:npm/name@version), a URL followed by a SHA-256 digest, a bare URL, a BLAKE3 label, or nothing this kernel reads"),
  ("host", ["admitted", "other"], "whether every host the name is fetched from is one the page admits; a label names no host, so it is admitted"),
  ("digest", ["matched", "differs", "none"], "whether the name carries a digest (the registry's integrity, a digest written after the name, or the label itself) and every one it carries is the digest of the bytes in hand; one that is not; or the name carries none"),
  ("kappa", ["computed", "none"], "whether the BLAKE3 label of the bytes was computed on this device, from bytes fetched now or read back from the store and hashed again"),
  ("grant", ["granted", "ungranted"], "whether the person asked for this binding or granted whoever asks")],
 ["fixed", "movable", "ask", "form", "host", "mismatch", "absent", "integrity"],
 [([("kind", "unknown")], "form", "a name of no kind this kernel reads is bound to nothing"),
  ([("host", "other")], "host", "nothing is fetched from a host the page does not admit"),
  ([("digest", "differs")], "mismatch", "bytes that are not the digest their name carries are never bound to it"),
  ([("kappa", "none")], "absent", "a name is bound only to a label computed on this device"),
  ([("kind", "url"), ("digest", "matched")], "form", "a bare URL carries no digest: one that claims a match is another kind of name"),
  ([("kind", "package"), ("digest", "none")], "integrity", "a package the registry states no integrity for has nothing to be held to"),
  ([("kind", "pinned"), ("digest", "none")], "integrity", "a URL written with a digest is bound only when that digest was checked"),
  ([("kind", "label"), ("digest", "none")], "integrity", "a label is bound only when the bytes were hashed against it"),
  ([("grant", "ungranted")], "ask", "a binding nobody granted is put to the person"),
  ([("kind", "url")], "movable", "a name with no digest can come to mean other bytes: it is bound as movable, with the time")],
 "fixed", "a package, a URL with a digest or a label, from an admitted host, whose every digest matched bytes hashed on this device, asked for by the person",
 [("never", [("digest", "differs")], "fixed", "never bound when a digest differs"),
  ("never", [("digest", "differs")], "movable", "nor as movable"),
  ("never", [("digest", "differs")], "ask", "nor put to the person: a mismatch is refused, not offered"),
  ("never", [("kappa", "none")], "fixed", "never bound without a label computed here"),
  ("never", [("kappa", "none")], "movable", "nor as movable"),
  ("never", [("kappa", "none")], "ask", "nor put to the person"),
  ("never", [("digest", "none")], "fixed", "a name without a digest is never fixed"),
  ("never", [("kind", "url")], "fixed", "a bare URL is never fixed"),
  ("never", [("host", "other")], "fixed", "nothing from a host that is not admitted is bound"),
  ("never", [("host", "other")], "movable", "nor as movable"),
  ("never", [("host", "other")], "ask", "nor put to the person"),
  ("never", [("kind", "unknown")], "fixed", "a name of no known kind is never bound"),
  ("never", [("kind", "unknown")], "movable", "nor as movable"),
  ("never", [("kind", "unknown")], "ask", "nor put to the person"),
  ("never", [("kind", "package")], "movable", "kinds never cross: a package is never bound as a bare URL is"),
  ("never", [("kind", "pinned")], "movable", "nor a URL with a digest"),
  ("never", [("kind", "label")], "movable", "nor a label"),
  ("never", [("grant", "ungranted")], "fixed", "nothing is bound that nobody granted"),
  ("never", [("grant", "ungranted")], "movable", "nor as movable"),
  ("always", [("kind", "package"), ("host", "admitted"), ("digest", "differs")], "mismatch", "a package whose bytes differ is refused as a mismatch, whatever else holds"),
  ("always", [("kind", "url"), ("host", "other")], "host", "a URL to a host not admitted is refused as such, whatever else holds"),
  ("always", [("kind", "package"), ("host", "admitted"), ("digest", "matched"), ("kappa", "computed"), ("grant", "granted")], "fixed", "a package that matched, hashed here, asked for by the person, is always fixed"),
  ("always", [("kind", "url"), ("host", "admitted"), ("digest", "none"), ("kappa", "computed"), ("grant", "granted")], "movable", "a bare URL from an admitted host, hashed here, is always bound as movable")],
 [("package admitted matched computed granted", "fixed"), ("pinned admitted matched computed granted", "fixed"), ("label admitted matched computed granted", "fixed"),
  ("url admitted none computed granted", "movable"), ("package admitted matched computed ungranted", "ask"), ("url admitted none computed ungranted", "ask"),
  ("package admitted differs computed granted", "mismatch"), ("pinned admitted differs computed granted", "mismatch"), ("url other none none granted", "host"),
  ("pinned other matched computed granted", "host"), ("label admitted none none granted", "absent"), ("package admitted none computed granted", "integrity"),
  ("unknown admitted none none granted", "form"), ("url admitted matched computed granted", "form")],
 "An external name is bound to a label only when the label was computed on this device, every host it was fetched from is admitted and every digest the name carries matched: as fixed when it carries a digest, as movable when it carries none, and only after the person is asked when nobody granted it; a name whose digest differs, a host not admitted, a name of no known kind and a label nothing was hashed against are each refused by name")

# HK-1007 kind
A.spec("kind", "HK-1007", "What kind of name a pasted text is",
 "decide, from what the name's bytes were found to be, whether it is a label, a package, a URL with a digest, a bare URL, or no name this kernel reads",
 [("scheme", ["label", "package", "https", "other"], "how the text begins: blake3:, pkg:npm/, https://, or anything else"),
  ("body", ["sound", "malformed"], "whether the part before any # is written as its scheme requires: 64 lowercase hex digits; a name, an @ and a version; a host, a / and printable ASCII"),
  ("fragment", ["none", "sha256", "sha512", "malformed"], "what follows a #: nothing (there is no #), sha256- and 64 lowercase hex digits, sha512- and 128, or anything else")],
 ["label", "package", "pinned", "url", "form"],
 [([("scheme", "other")], "form", "only a label, an npm package URL and an https URL are read"),
  ([("body", "malformed")], "form", "a name not written as its scheme requires is no name"),
  ([("fragment", "malformed")], "form", "what follows # is a digest or the name is refused: it is never dropped unread"),
  ([("scheme", "label"), ("fragment", "sha256")], "form", "a label is its own digest and takes no other"),
  ([("scheme", "label"), ("fragment", "sha512")], "form", "a label is its own digest and takes no other"),
  ([("scheme", "https"), ("fragment", "sha512")], "form", "a URL is pinned by SHA-256 only"),
  ([("scheme", "label")], "label", "a BLAKE3 label"),
  ([("scheme", "package")], "package", "a package and version, with or without a digest written after it"),
  ([("scheme", "https"), ("fragment", "sha256")], "pinned", "a URL followed by the SHA-256 of what it must return")],
 "url", "an https URL with nothing after it",
 [("never", [("scheme", "other")], "label", "an unread scheme is never a label"),
  ("never", [("scheme", "other")], "package", "nor a package"),
  ("never", [("scheme", "other")], "pinned", "nor a pinned URL"),
  ("never", [("scheme", "other")], "url", "nor a bare URL"),
  ("never", [("body", "malformed")], "label", "a malformed name is never a label"),
  ("never", [("body", "malformed")], "package", "nor a package"),
  ("never", [("body", "malformed")], "pinned", "nor a pinned URL"),
  ("never", [("body", "malformed")], "url", "nor a bare URL"),
  ("never", [("fragment", "malformed")], "url", "a URL with an unread fragment is never taken as the bare URL: the digest a person wrote is never dropped"),
  ("never", [("fragment", "malformed")], "pinned", "nor as pinned"),
  ("never", [("fragment", "malformed")], "package", "nor is a package"),
  ("never", [("fragment", "sha256")], "url", "kinds never cross: a URL with a digest is never read as a bare URL"),
  ("never", [("fragment", "none")], "pinned", "and a URL without one is never read as pinned"),
  ("never", [("scheme", "https")], "package", "a URL is never a package"),
  ("never", [("scheme", "https")], "label", "nor a label"),
  ("never", [("scheme", "package")], "url", "a package is never a URL"),
  ("never", [("scheme", "label")], "url", "nor is a label"),
  ("always", [("scheme", "label"), ("body", "sound"), ("fragment", "none")], "label", "a sound label is always read as one"),
  ("always", [("scheme", "package"), ("body", "sound"), ("fragment", "none")], "package", "a sound package name is always read as one"),
  ("always", [("scheme", "https"), ("body", "sound"), ("fragment", "sha256")], "pinned", "a sound URL with a SHA-256 is always pinned"),
  ("always", [("scheme", "https"), ("body", "sound"), ("fragment", "none")], "url", "a sound URL alone is always a bare URL")],
 [("label sound none", "label"), ("package sound none", "package"), ("package sound sha512", "package"), ("package sound sha256", "package"),
  ("https sound sha256", "pinned"), ("https sound none", "url"), ("https sound sha512", "form"), ("label sound sha256", "form"),
  ("other sound none", "form"), ("https malformed none", "form"), ("https sound malformed", "form")],
 "A pasted text is read as a label, a package, a URL with a digest or a bare URL only when it begins as one and is written as that kind requires; what follows a # is read as a digest or the whole name is refused, so a digest is never dropped and the kinds never cross")

# HK-1010 same: the five answers of arXiv 2610.24916, Algorithm 1 (CheckReference, then the exact read, then the comparison)
A.spec("same", "HK-1010", "Whether bytes are the data their owner published",
 "decide, once JSON bytes were read exactly and their structural address computed on this device, whether they are the data a reference names, whatever bytes that data was written in",
 [("reference", ["owner", "copy", "none"], "where the address to hold the bytes to came from: the owner's own record, read from the owner; beside the copy itself; or there is none of this profile"),
  ("read", ["exact", "invalid", "unsupported"], "whether the bytes were read exactly as JSON; are not JSON, or write a member name twice; or are JSON this profile does not vouch for (a number a double does not hold exactly, half a surrogate pair)"),
  ("address", ["equal", "differs", "none"], "whether the structural address computed here is the reference's, is another, or none was computed")],
 ["match", "mismatch", "invalid", "unsupported", "unverifiable"],
 [([("reference", "none")], "unverifiable", "with nothing to hold the bytes to, nothing is verified"),
  ([("reference", "copy")], "unverifiable", "an address that came with a copy shows only that the copy is itself: the owner's reference is what settles it"),
  ([("read", "invalid")], "invalid", "bytes that are not JSON, or name a member twice, have no structure to compare"),
  ([("read", "unsupported")], "unsupported", "JSON this profile cannot write back as the same data is not vouched for"),
  ([("address", "none")], "unverifiable", "an address that was not computed here verifies nothing"),
  ([("address", "differs")], "mismatch", "another address is other data")],
 "match", "the owner's reference, bytes read exactly, and the address computed here equal to it",
 [("never", [("reference", "none")], "match", "never a match with no reference"),
  ("never", [("reference", "copy")], "match", "never a match on a reference that came with the copy"),
  ("never", [("read", "invalid")], "match", "never a match for bytes that are not JSON"),
  ("never", [("read", "unsupported")], "match", "nor for JSON the profile does not vouch for"),
  ("never", [("address", "differs")], "match", "never a match when the address differs"),
  ("never", [("address", "none")], "match", "nor when none was computed"),
  ("never", [("reference", "none")], "mismatch", "nothing is called other data with no reference to say so"),
  ("never", [("reference", "copy")], "mismatch", "nor on a reference that came with the copy"),
  ("never", [("address", "equal")], "mismatch", "an equal address is never a mismatch"),
  ("always", [("reference", "owner"), ("read", "exact"), ("address", "equal")], "match", "the owner's reference, an exact read and an equal address are always a match"),
  ("always", [("reference", "owner"), ("read", "exact"), ("address", "differs")], "mismatch", "and with another address always a mismatch"),
  ("always", [("reference", "owner"), ("read", "invalid")], "invalid", "bytes that are not JSON are always said to be so, when there is a reference to hold them to")],
 [("owner exact equal", "match"), ("owner exact differs", "mismatch"), ("owner invalid none", "invalid"), ("owner unsupported none", "unsupported"),
  ("none exact none", "unverifiable"), ("copy exact equal", "unverifiable"), ("owner exact none", "unverifiable")],
 "Bytes are called the data a reference names only when the reference is the owner's, the bytes were read exactly as JSON and the structural address computed on this device equals it; another address is a mismatch, and with no reference of the owner's nothing is verified either way.")

# HK-1021 ready (HK-1011 to HK-1019 are the machine track's): the three things a data fact must be before it is used (current, authentic, authorized)
A.spec("ready", "HK-1021", "Whether a bound name is ready to be used",
 "decide, when a binding is read back, whether what it names may be used now: its bytes are still the bytes it names, it is still current, and the person granted it and has not taken that back",
 [("authentic", ["recomputed", "differs", "unchecked"], "whether the bytes in hand were hashed again on this device and are the label and the digest the binding states; are not; or were not hashed"),
  ("current", ["fixed", "fresh", "stale", "unknown"], "whether the name carries a digest, so it cannot come to mean other bytes; carries none and was fetched within the time the host calls fresh; longer ago; or at no time the binding states"),
  ("authorized", ["granted", "ungranted", "revoked"], "whether the person granted this use, did not, or granted the binding once and has since revoked it")],
 ["ready", "stale", "unauthentic", "unauthorized"],
 [([("authentic", "differs")], "unauthentic", "bytes that are not what the binding names are never used under it"),
  ([("authentic", "unchecked")], "unauthentic", "bytes nobody hashed here are not known to be what the binding names"),
  ([("authorized", "revoked")], "unauthorized", "a binding the person revoked is not used"),
  ([("authorized", "ungranted")], "unauthorized", "nor one nobody granted"),
  ([("current", "stale")], "stale", "a name with no digest, fetched too long ago, may mean other bytes now: it is fetched again first"),
  ([("current", "unknown")], "stale", "and one that states no time is treated as too long ago")],
 "ready", "bytes hashed again here that are what the binding names, a name that is fixed or was fetched lately, and the person's grant, not revoked",
 [("never", [("authentic", "differs")], "ready", "never ready when the bytes differ"),
  ("never", [("authentic", "unchecked")], "ready", "nor when they were not hashed here"),
  ("never", [("authorized", "revoked")], "ready", "never ready once revoked"),
  ("never", [("authorized", "ungranted")], "ready", "nor when nobody granted it"),
  ("never", [("current", "stale")], "ready", "never ready when stale"),
  ("never", [("current", "unknown")], "ready", "nor when no time is stated"),
  ("never", [("authentic", "recomputed")], "unauthentic", "bytes that were hashed here and matched are never called unauthentic"),
  ("never", [("authorized", "granted")], "unauthorized", "and a grant that stands is never called none"),
  ("always", [("authentic", "recomputed"), ("current", "fixed"), ("authorized", "granted")], "ready", "authentic, fixed and granted is always ready"),
  ("always", [("authentic", "recomputed"), ("current", "fresh"), ("authorized", "granted")], "ready", "authentic, fresh and granted is always ready"),
  ("always", [("authentic", "differs")], "unauthentic", "bytes that differ are refused as unauthentic, whatever else holds"),
  ("always", [("authentic", "recomputed"), ("authorized", "revoked")], "unauthorized", "a revoked binding is refused as unauthorized, however current")],
 [("recomputed fixed granted", "ready"), ("recomputed fresh granted", "ready"), ("recomputed stale granted", "stale"), ("recomputed unknown granted", "stale"),
  ("differs fixed granted", "unauthentic"), ("unchecked fixed granted", "unauthentic"), ("recomputed fixed revoked", "unauthorized"), ("recomputed fresh ungranted", "unauthorized")],
 "What a binding names is ready to be used only when its bytes were hashed again on this device and are what it names, its name is fixed by a digest or was fetched lately, and the person granted it and has not revoked it; otherwise it is refused as unauthentic, unauthorized or stale, in that order.")

# Each refusal the word gives, registered as a public failure (R5): the answer is the exact response. The shell names
# each `name.<answer>` (shell/names-kernel.mjs).
FAILURES = [
 ("HK-1002", "mismatch", "A name whose bytes are not the digest it carries is refused"),
 ("HK-1003", "host", "A name on a host the page does not admit is refused"),
 ("HK-1004", "form", "A name of no kind the kernel reads is refused"),
 ("HK-1005", "absent", "A name whose bytes were not hashed on this device is refused"),
 ("HK-1006", "integrity", "A name that should carry a digest and has none checked is refused"),
]

# HK-1008 name: written by hand (names/app/src/HolospaceName.lex.tex). This lists its theorems, refusal and examples.
A64, Z64 = "a" * 64, "0" * 64
CDN = "https://cdn.jsdelivr.net/npm/left-pad@1.3.0/index.js"
HF = "https://huggingface.co/openai-community/gpt2/resolve/main/config.json"
NAME = {
 "schema": "holospace/kernel-machine/1", "name": "holospace-name", "word": "name",
 "title": "A pasted name, read into its kind and its parts (HK-1008)", "module": "HolospaceName",
 "written": "by hand: names/app/src/HolospaceName.lex.tex is the source, and this file lists its proofs and its examples",
 "purpose": "read a pasted name's bytes into the facts of the kind word, have that word's proved judge decide its kind, and answer the kind with the name's parts cut out, or form",
 "statement": "A pasted name is answered with a kind only as the kind word's proved judge decides it from the facts read off its bytes: whatever those bytes are, a name not written as its scheme requires, one whose text after # is not a digest and one of no read scheme are each answered form, and a name with a digest after it is never answered as a bare URL. That the facts are read off the bytes correctly is tested on every example and against the shell's reference, not proved",
 "answers": {
  "label <label>": "a BLAKE3 label",
  "package <name> <version> <digest or none>": "an npm package and version, a scope's %40 written as @, with the digest written after it if any",
  "pinned <host> <url> <sha256 hex>": "an https URL followed by the SHA-256 of what it must return",
  "url <host> <url>": "an https URL alone",
  "form": "refused: not a name this kernel reads",
 },
 "theorems": ["nameUnsoundIsNeverLabelHolds", "nameUnsoundIsNeverPackageHolds", "nameUnsoundIsNeverPinnedHolds", "nameUnsoundIsNeverUrlHolds", "nameUnreadFragmentIsFormHolds", "nameUnreadSchemeIsFormHolds", "nameDigestIsNeverDroppedHolds"],
 "failures": [{"id": "HK-1009", "answer": "form", "statement": "A pasted text that is not a label, an npm package URL or an https URL, or is not written as one, is refused", "when": "a name request carries a text the kind word answers form for"}],
 "vectors": [{"request": q, "response": a} for q, a in [
  (f"blake3:{A64}", f"label blake3:{A64}"),
  ("pkg:npm/left-pad@1.3.0", "package left-pad 1.3.0 none"),
  ("pkg:npm/%40types/node@22.0.0", "package @types/node 22.0.0 none"),
  (f"pkg:npm/left-pad@1.3.0#sha256-{Z64}", f"package left-pad 1.3.0 sha256-{Z64}"),
  (f"pkg:npm/left-pad@1.3.0#sha512-{Z64}{A64}", f"package left-pad 1.3.0 sha512-{Z64}{A64}"),
  (CDN, f"url cdn.jsdelivr.net {CDN}"),
  (f"{HF}#sha256-{A64}", f"pinned huggingface.co {HF} {A64}"),
  ("https://example.com/", "url example.com https://example.com/"),
  ("http://example.com/a", "form"), ("https://example.com", "form"), ("https://exa mple.com/", "form"),
  ("https://user@example.com/", "form"), ("https://example.com:8443/x", "form"), ("https:///x", "form"),
  (f"{CDN}#md5-abc", "form"), (f"{CDN}#sha256-{A64}0", "form"), (f"{CDN}#sha256-{A64[:-1]}G", "form"), (f"{CDN}#sha512-{Z64}{A64}", "form"), (f"{CDN}#", "form"),
  ("blake3:abc", "form"), (f"blake3:{A64.upper()}", "form"), (f"blake3:{A64}a", "form"), (f"blake3:{A64}#sha256-{Z64}", "form"), (f"sha256:{A64}", "form"),
  ("pkg:npm/left-pad", "form"), ("pkg:npm/@1.0.0", "form"), ("pkg:npm/left-pad@", "form"), ("pkg:npm/Left-Pad@1.0.0", "form"), ("pkg:npm/%40types@1.0.0", "form"),
  ("pkg:npm/%40/node@1.0.0", "form"), ("pkg:pypi/requests@2.0.0", "form"), ("left-pad@1.3.0", "form"), ("x", "form"),
  ("https://example.com/" + "a" * 1005, "form"),
 ]],
}

if __name__ == "__main__":
    repo = sys.argv[1]
    for d in A.SPECS: A.write(repo, d)
    path = f"{repo}/shell/test/specs/bind.json"
    s = json.load(open(path, encoding="utf-8"))
    s["failures"] = [{"id": i, "answer": a, "statement": t} for i, a, t in FAILURES]
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(s, f, ensure_ascii=False, separators=(",", ":"))
    with open(f"{repo}/shell/test/specs/name.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump(NAME, f, ensure_ascii=False, indent=1)
