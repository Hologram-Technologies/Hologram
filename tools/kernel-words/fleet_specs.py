"""Writes the fleet kernel's rule tables (holospace/kernel-spec/1) into shell/test/specs/, one per word, after checking
on every request that each stated guarantee holds and each example answers as stated. A dev aid: the kernel decides;
this only writes the tables kgen.py renders and Lean's kernel then proves. Usage: fleet_specs.py <repo>

The labels are the host's: shell/fleet.mjs computes each from the engine, the device and the request, in JavaScript,
unproved. `profile` and `outbound` are specified in docs/LINUX-DESKTOP-EXPLORATION.md ("Shared with the Compute and
Kubernetes brief"); `outbound` is that document's `egress`, named apart because HK-23 already holds the word egress."""
import sys
from agent_specs import SPECS, spec, write

del SPECS[:]  # agent_specs fills the list when imported; this file writes only the fleet kernel's words

# HK-991 profile
spec("profile", "HK-991", "Whether a machine of a requested type is admitted",
 "decide, before a machine is created or resumed, whether its processors, memory and disk fit the engine that would run it and this device",
 [("engine", ["tab", "native"], "the engine that would run the machine: the emulator in the tab, or the device's hypervisor"),
  ("processors", ["one", "more", "over"], "the processors asked for: one; more than one and within what the device has; or more than the device has"),
  ("memory", ["within", "over"], "the memory asked for, against the engine's ceiling on this device"),
  ("disk", ["within", "over"], "the disk asked for, against the storage budget on this device")],
 ["admit", "processors", "memory", "disk"],
 [([("processors", "over")], "processors", "no engine runs more processors than the device has"),
  ([("engine", "tab"), ("processors", "more")], "processors", "the tab's engine runs one processor"),
  ([("memory", "over")], "memory", "a machine's memory never passes the engine's ceiling"),
  ([("disk", "over")], "disk", "a machine's disk never passes the storage budget")],
 "admit", "a machine whose processors, memory and disk all fit",
 [("never", [("processors", "over")], "admit", "no machine with more processors than the device has"),
  ("never", [("engine", "tab"), ("processors", "more")], "admit", "no machine with more than one processor in the tab"),
  ("never", [("memory", "over")], "admit", "no machine over the memory ceiling"),
  ("never", [("disk", "over")], "admit", "no machine over the storage budget"),
  ("always", [("processors", "one"), ("memory", "within"), ("disk", "within")], "admit", "one processor within the bounds is admitted on either engine"),
  ("always", [("engine", "native"), ("processors", "more"), ("memory", "within"), ("disk", "within")], "admit", "several processors within the bounds are admitted natively"),
  ("always", [("engine", "tab"), ("processors", "more")], "processors", "the refusal names the processors, whatever else is wrong")],
 [("tab one within within", "admit"), ("tab more within within", "processors"), ("native more within within", "admit"),
  ("native over within within", "processors"), ("native one over within", "memory"), ("tab one within over", "disk"),
  ("tab one over over", "memory")],
 "A machine is admitted only when its processors, memory and disk fit the engine that would run it and this device: never more than one processor in the tab, never more processors than the device has, never memory over the engine's ceiling, never a disk over the storage budget; each refusal names what did not fit")

# HK-992 outbound
spec("outbound", "HK-992", "Where a guest may connect",
 "decide, for each connection a machine's guest opens, whether it is carried",
 [("name", ["listed", "unlisted"], "whether the name the guest resolved is on the machine's list"),
  ("address", ["public", "private", "loopback", "link"], "the address it resolved to: public, a private range, loopback, or link-local"),
  ("port", ["https", "other"], "port 443, or any other"),
  ("transport", ["tcp", "udp"], "the transport the guest asked for")],
 ["connect", "name", "address", "port", "transport"],
 [([("name", "unlisted")], "name", "a guest reaches only names on its list; deny by default"),
  ([("address", "private")], "address", "a listed name that resolves into a private range is refused"),
  ([("address", "loopback")], "address", "a listed name that resolves to loopback is refused"),
  ([("address", "link")], "address", "a listed name that resolves to a link-local address is refused"),
  ([("port", "other")], "port", "only port 443 is carried"),
  ([("transport", "udp")], "transport", "only TCP is carried")],
 "connect", "a listed name at a public address, on port 443, over TCP",
 [("never", [("name", "unlisted")], "connect", "no connection to an unlisted name"),
  ("never", [("address", "private")], "connect", "no connection into a private range"),
  ("never", [("address", "loopback")], "connect", "no connection to loopback"),
  ("never", [("address", "link")], "connect", "no connection to a link-local address"),
  ("never", [("port", "other")], "connect", "no connection on any port but 443"),
  ("never", [("transport", "udp")], "connect", "no connection over UDP"),
  ("always", [("name", "listed"), ("address", "public"), ("port", "https"), ("transport", "tcp")], "connect", "a listed name at a public address on 443 over TCP is always carried"),
  ("always", [("name", "unlisted")], "name", "an unlisted name is refused as such, whatever else is wrong")],
 [("listed public https tcp", "connect"), ("unlisted public https tcp", "name"), ("listed private https tcp", "address"),
  ("listed loopback https tcp", "address"), ("listed link https tcp", "address"), ("listed public other tcp", "port"),
  ("listed public https udp", "transport"), ("unlisted loopback other udp", "name")],
 "A machine's guest connects only to a name on its list, at a public address, on port 443, over TCP: never to an unlisted name, never into a private, loopback or link-local range, never on another port, never over UDP; each refusal names what was wrong")

# HK-993 quota
spec("quota", "HK-993", "Whether one more machine fits",
 "decide, before a machine is added to a holospace, whether the count, memory and storage budgets still have room for it",
 [("machines", ["room", "full"], "whether one more machine is within the count the engine and device allow"),
  ("memory", ["room", "full"], "whether its memory fits beside the machines already awake"),
  ("storage", ["room", "full"], "whether its disk fits the storage the origin still has")],
 ["admit", "machines", "memory", "storage"],
 [([("machines", "full")], "machines", "the count of machines is bounded"),
  ([("memory", "full")], "memory", "machines awake never pass the memory the device can give"),
  ([("storage", "full")], "storage", "a machine is not created without room for its disk")],
 "admit", "a machine the three budgets all have room for",
 [("never", [("machines", "full")], "admit", "no machine past the count"),
  ("never", [("memory", "full")], "admit", "no machine past the memory budget"),
  ("never", [("storage", "full")], "admit", "no machine past the storage budget"),
  ("always", [("machines", "room"), ("memory", "room"), ("storage", "room")], "admit", "a machine that fits is always admitted")],
 [("room room room", "admit"), ("full room room", "machines"), ("room full room", "memory"), ("room room full", "storage"),
  ("full full full", "machines")],
 "One more machine is added only while the count of machines, the memory of those awake and the origin's storage each have room for it; each refusal names the budget that is full")

# HK-994 pull
spec("pull", "HK-994", "Where a container image is fetched from",
 "decide, for each image a node asks for, whether its bytes come from the mirror, from the registry, through the person's extension, or from nowhere",
 [("registry", ["listed", "unlisted"], "whether the image's registry is on the cluster's list"),
  ("digest", ["pinned", "floating"], "whether the image is asked for by its OCI digest, or by a tag alone"),
  ("mirror", ["has", "lacks"], "whether the mirror holds the bytes of that digest"),
  ("route", ["direct", "extension", "none"], "how the registry can be reached from here: directly, through the person's router extension, or not at all")],
 ["mirror", "registry", "extension", "unlisted", "floating", "noroute"],
 [([("registry", "unlisted")], "unlisted", "an image comes only from a listed registry"),
  ([("digest", "floating")], "floating", "an image is fetched by its digest, so the bytes asked for are the bytes run"),
  ([("mirror", "has")], "mirror", "the mirror answers first: no registry is asked for bytes already held"),
  ([("route", "direct")], "registry", "a registry that answers the page is asked directly"),
  ([("route", "extension")], "extension", "a registry that does not answer the page is reached through the person's extension")],
 "noroute", "a listed, pinned image the mirror lacks and no route reaches is refused by name",
 [("never", [("registry", "unlisted")], "mirror", "nothing of an unlisted registry is served, even from the mirror"),
  ("never", [("registry", "unlisted")], "registry", "an unlisted registry is never asked"),
  ("never", [("registry", "unlisted")], "extension", "an unlisted registry is never reached through the extension"),
  ("never", [("digest", "floating")], "mirror", "no image by tag alone from the mirror"),
  ("never", [("digest", "floating")], "registry", "no image by tag alone from a registry"),
  ("never", [("digest", "floating")], "extension", "no image by tag alone through the extension"),
  ("always", [("registry", "listed"), ("digest", "pinned"), ("mirror", "has")], "mirror", "bytes the mirror holds always come from it"),
  ("never", [("mirror", "lacks"), ("route", "none")], "registry", "no route is never answered as a fetch"),
  ("never", [("mirror", "lacks"), ("route", "none")], "extension", "no route is never answered as a fetch")],
 [("listed pinned has direct", "mirror"), ("listed pinned lacks direct", "registry"), ("listed pinned lacks extension", "extension"),
  ("listed pinned lacks none", "noroute"), ("unlisted pinned has direct", "unlisted"), ("listed floating has direct", "floating"),
  ("listed pinned has none", "mirror")],
 "A container image is fetched only from a listed registry and only by its digest; from the mirror whenever the mirror holds those bytes, else from the registry directly, else through the person's extension, else refused by name; never from an unlisted registry and never by a tag alone")

if __name__ == "__main__":
    for d in SPECS: write(sys.argv[1], d)
