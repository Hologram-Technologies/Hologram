// The container's loopback network: which port is listened on, and the pairing of a connection with the server that
// takes it. Every Node process of a container (node-host.mjs) shares one, so a client in one process reaches a server
// in another, and the page reaches a server through it too (@holospace/api's holospace.fetch). It carries bytes and
// nothing else: HTTP is the processes' own (node/http.mjs), as it is over a real socket.
//
// An end of a connection is { data(bytes), end(), close() }: `data` delivers bytes to it, `end` says the other side
// will send no more, `close` that the connection is gone.

/** A port is 1..65535; 0 asks for a free one, as Node's listen(0) does. */
const FIRST_FREE = 40000;

/** Gives { listen, unlisten, connect, ports }. `onPort(port, "open" | "close")` hears each port as it opens and closes. */
export function createNetwork({ onPort = null } = {}) {
  const ports = new Map(); // port -> accept(toClient) -> toServer
  let next = FIRST_FREE;
  const failure = (code, message) => Object.assign(new Error(message), { code });
  return {
    /** Listens on `port` (0: a free one); `accept(toClient)` is given each connection and gives its server end. Gives the port. */
    listen(port, accept) {
      port = Number(port);
      if (!Number.isInteger(port) || port < 0 || port > 65535) throw failure("ERR_SOCKET_BAD_PORT", `Port should be >= 0 and < 65536. Received ${port}.`);
      if (port === 0) { while (ports.has(next)) next = next >= 65535 ? FIRST_FREE : next + 1; port = next; next = next >= 65535 ? FIRST_FREE : next + 1; }
      if (ports.has(port)) throw failure("EADDRINUSE", `listen EADDRINUSE: address already in use :::${port}`);
      ports.set(port, accept);
      onPort?.(port, "open");
      return port;
    },
    /** Stops listening on `port`, if `accept` is what listens there. */
    unlisten(port, accept) {
      if (ports.get(port) !== accept) return;
      ports.delete(port);
      onPort?.(port, "close");
    },
    /** Connects `toClient` to whatever listens on `port`: gives the server's end, or null when nothing listens there. */
    connect(port, toClient) {
      const accept = ports.get(Number(port));
      return accept ? accept(toClient) : null;
    },
    ports: () => [...ports.keys()].sort((a, b) => a - b),
  };
}
