// Where a connection from a Linux guest or a container goes (HK-87 reach; Phase 3 of the networking prompt).
//
// A tab opens no socket. So a connection to anything but the container itself has three ends it can have: a file of
// the machine's pinned mirror (machine-net.mjs answers those, each held to its label); a port another of the person's
// devices shared, reached as a stream over the link (port-share.mjs's `tcp.<port>`); or nothing. The internet is
// "nothing" here: the owner's decision (2026-12-03) is no exit, so this module is never told of one, and the reach
// word then refuses every connection to a public host. The proof that it does is the kernel's
// (`always when to is internet and exit is none then refuse`); this module only gathers the five facts and acts on the
// answer.
//
// A device is named to a guest as `<name>.device.holospace`, `name` the six characters the interface shows for it.
// Nothing resolves that name outside this tab.
import { tcpName } from "./port-share.mjs";

export const DEVICE_SUFFIX = ".device.holospace";
/** What a refused connection is told, word for word: the terminal shows it. */
export const REACH_REFUSAL = "This holospace has no way out to the internet: a browser tab cannot open a connection, and no exit is set up. Packages come from the pinned mirror; your other devices are reached as <name>.device.holospace.";
const LOOPBACK = /^(localhost|127(?:\.\d{1,3}){3}|\[?::1\]?)$/i;

/**
 * Given the net kernel's asker, `devices()` -> [{ device, path }] (device sync's peers), `linkTo(device)` (its link, or
 * null), and `mirrors(host, port)` -> boolean (whether the pinned mirror answers that address). Gives
 * `connect({ host, port, tls }, handlers)`: resolves to `{ answer, connection?, refusal? }`, where `connection` is
 * `{ write(bytes), end(), destroy() }` for a stream to a device, and `handlers` are `{ data, end, close }`.
 */
export function reachFor({ net, devices = () => [], linkTo = () => null, mirrors = () => false, granted = () => false }) {
  const deviceOf = (host) => {
    if (!host.toLowerCase().endsWith(DEVICE_SUFFIX)) return undefined;
    const name = host.slice(0, -DEVICE_SUFFIX.length).toLowerCase();
    return devices().find((p) => p.device.slice(7, 13) === name) ?? null;
  };
  return {
    async connect({ host, port, tls = false }, handlers = {}) {
      const name = String(host ?? "");
      const peer = deviceOf(name);
      const link = peer ? linkTo(peer.device) : null;
      const to = LOOPBACK.test(name) ? "loopback" : peer !== undefined ? "peer" : mirrors(name, port) ? "mirror" : "internet";
      // No exit is ever said to be there: the owner decided none. Were one paired, this is the one fact that would change.
      const facts = { to, session: link ? "open" : "none", exit: "none", host: granted(name) ? "granted" : "ungranted", tls: tls ? "yes" : "no" };
      const answer = await net.ask("reach", facts);
      if (answer === "local" || answer === "mirror") return { answer, facts };
      if (answer !== "stream") return { answer: "refuse", facts, refusal: REACH_REFUSAL };
      let duplex;
      try { duplex = await link.open(tcpName(port)); } catch (error) {
        // The other device's own kernel did not give that port: said as it is.
        return { answer: "refuse", facts, refusal: `That device does not share port ${port} (${error?.code ?? "refused"}).` };
      }
      duplex.ondata = (chunk) => handlers.data?.(chunk.slice());
      duplex.onend = (error) => (error ? handlers.close?.() : handlers.end?.());
      return { answer, facts, connection: { write: (bytes) => { duplex.write(bytes).catch(() => {}); }, end: () => { duplex.end().catch(() => {}); }, destroy: () => { duplex.end().catch(() => {}); } } };
    },
  };
}
