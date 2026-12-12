"""The one HoloHub key, as a holospace/kernel-spec/1 rule table: who pays for one request, or why it is refused.

One key reaches every provider. For each provider the router may try, this word answers whether the request runs free on
this device, runs on the person's own key for that provider, is paid from the person's wallet to that provider, or is
refused, and why. Usage: key_spec.py <kernel-words dir> <scratch dir>; then kgen.py renders the spec into src/.
"""
import os, sys
sys.path.insert(0, sys.argv[1])
import agent_specs as A
A.SPECS.clear()

A.spec("hubKey", "HK-D9", "Who pays for a request made with one HoloHub key",
 "decide, for one request under a HoloHub key and one place it may run, whether it runs free on this device, on the person's own key for that provider, is paid from the person's wallet to that provider, or is refused, and why",
 [("key", ["absent", "malformed", "unknown", "known"], "whether the request carries no key, a text that is not a HoloHub key, a HoloHub key this hub never issued or has deleted, or one it issued"),
  ("state", ["active", "disabled", "expired"], "whether the key is in use, switched off by its owner, or past the time its owner set"),
  ("place", ["device", "provider"], "whether the request would run on this device or at a provider"),
  ("own", ["held", "none"], "whether the person has added their own key for that provider"),
  ("limit", ["under", "reached", "none"], "whether the spending limit the owner set on this key is not yet reached, is reached, or was never set"),
  ("wallet", ["funded", "empty", "none"], "whether the provider takes payment through HoloHub and the person's wallet has funds, takes payment but the wallet is empty, or takes no payment through HoloHub")],
 ["free", "own", "wallet", "missing", "malformed", "unknown", "disabled", "expired", "limit", "nopay", "nofunds"],
 [([("key", "absent")], "missing", "a request with no key is refused"),
  ([("key", "malformed")], "malformed", "a text that is not a HoloHub key is refused"),
  ([("key", "unknown")], "unknown", "a key this hub did not issue, or has deleted, is refused"),
  ([("state", "disabled")], "disabled", "a key its owner switched off is refused"),
  ([("state", "expired")], "expired", "a key past its end is refused"),
  ([("place", "device")], "free", "a request that runs on this device is free"),
  ([("own", "held")], "own", "a provider the person holds their own key for is paid with that key, and the key's spending limit does not stop it"),
  ([("limit", "reached")], "limit", "with the key's limit reached, the wallet is not spent"),
  ([("wallet", "none")], "nopay", "a provider the person holds no key for, and that takes no payment through HoloHub, cannot be paid"),
  ([("wallet", "empty")], "nofunds", "with the wallet empty, the provider is not paid")],
 "wallet", "otherwise the person's wallet pays that provider",
 [("never", [("key", "absent")], "free", "never anything run without a key"),
  ("never", [("key", "absent")], "own", "never a person's own provider key spent without a key"),
  ("never", [("key", "absent")], "wallet", "never the wallet spent without a key"),
  ("never", [("key", "malformed")], "wallet", "never the wallet spent for a malformed key"),
  ("never", [("key", "unknown")], "free", "never anything run for a key this hub did not issue"),
  ("never", [("key", "unknown")], "own", "never a person's own provider key spent for an unknown key"),
  ("never", [("key", "unknown")], "wallet", "never the wallet spent for an unknown key"),
  ("never", [("state", "disabled")], "own", "never a person's own provider key spent under a disabled key"),
  ("never", [("state", "disabled")], "wallet", "never the wallet spent under a disabled key"),
  ("never", [("state", "expired")], "wallet", "never the wallet spent under an expired key"),
  ("never", [("limit", "reached")], "wallet", "never the wallet spent past the key's limit"),
  ("never", [("wallet", "none")], "wallet", "never the wallet spent on a provider that takes no payment through HoloHub"),
  ("never", [("wallet", "empty")], "wallet", "never an empty wallet spent"),
  ("never", [("place", "device")], "wallet", "never a charge for this device"),
  ("never", [("place", "device")], "own", "never a provider key spent for this device"),
  ("never", [("own", "none")], "own", "never a person's own key used where they hold none"),
  ("always", [("key", "known"), ("state", "active"), ("place", "device")], "free", "this device always answers a live key, free"),
  ("always", [("key", "known"), ("state", "active"), ("place", "provider"), ("own", "held")], "own", "a live key always uses the person's own provider key first"),
  ("always", [("key", "known"), ("state", "active"), ("place", "provider"), ("own", "none"), ("limit", "under"), ("wallet", "funded")], "wallet", "a live key under its limit always reaches a provider it can pay from a funded wallet"),
  ("always", [("key", "known"), ("state", "active"), ("place", "provider"), ("own", "none"), ("limit", "none"), ("wallet", "funded")], "wallet", "and so does a live key with no limit set")],
 [("absent active provider none none funded", "missing"), ("malformed active provider none none funded", "malformed"),
  ("unknown active device held none funded", "unknown"), ("known disabled device held none funded", "disabled"),
  ("known expired provider held none funded", "expired"), ("known active device none reached none", "free"),
  ("known active provider held reached none", "own"), ("known active provider none reached funded", "limit"),
  ("known active provider none under none", "nopay"), ("known active provider none none empty", "nofunds"),
  ("known active provider none under funded", "wallet"), ("known active provider none none funded", "wallet")],
 "One HoloHub key reaches every provider: a request runs free on this device, on the person's own key for a provider when they hold one, and otherwise is paid from the person's wallet to that provider; the wallet is never spent without a live key this hub issued, past the key's limit, on a provider that takes no payment through HoloHub, or once it is empty, and a person's own provider key is never spent without a live key.")

scratch = sys.argv[2]
os.makedirs(f"{scratch}/shell/test/specs", exist_ok=True)
for d in A.SPECS:
    A.write(scratch, d)
    print("wrote", d["word"])
