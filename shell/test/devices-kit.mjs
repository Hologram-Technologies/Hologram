// Real Prism ID devices for tests, as the frame makes them (relay.test.mjs's), and a relay channel in memory.
import { verifySession } from "../frame/source/frame/panels.mjs";
import * as Prism from "../frame/source/identity/prism-id.mjs";

export const ORIGIN = "https://hologram-technologies.github.io";
const DAY = 864e5;

/** A device's session as the frame gives it: { account(), sign(bytes), verify }. */
export async function sessionOf(device, app = ORIGIN) {
  const keys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]);
  const sessionKey = Buffer.from(await crypto.subtle.exportKey("raw", keys.publicKey)).toString("base64url");
  const envelope = await Prism.signAction(device, "prism/session/1", { sessionKey, expires: Date.now() + 7 * DAY }, { now: Date.now(), audience: app });
  const delegation = { app, envelope, records: [...device.log.values()] };
  return {
    account: () => ({ id: device.prism, key: device.device.id }),
    sign: async (bytes) => ({ signature: Buffer.from(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.privateKey, bytes)).toString("base64url"), delegation }),
    verify: verifySession,
  };
}

/** Two devices of one Prism ID, linked as the panel links them. */
export async function linkedPair() {
  const id = await Prism.createPrism();
  const { uri, pending } = await Prism.createLinkOffer(id, { now: Date.now() });
  const offer = Prism.parseLinkUri(uri);
  const device = await Prism.createDevice();
  const request = await Prism.requestLink(device, offer);
  const accepted = await Prism.acceptLinkRequest(id, pending, request, { now: Date.now(), confirmCode: await Prism.linkCode(offer.secret, device.record) });
  return [accepted.session, await Prism.completeLink(device, offer, accepted.response)];
}

/** Another person's Prism ID, one device. */
export const stranger = () => Prism.createPrism();

/** The id's sealed channel over a relay, in memory: what one listener sends, every other listener hears. */
export function relayInMemory() {
  const listeners = new Set();
  return {
    channel: async (listen) => {
      const me = { listen };
      listeners.add(me);
      return {
        send: async (value) => { const copy = JSON.stringify(value); for (const l of listeners) if (l !== me) setTimeout(() => l.listen(JSON.parse(copy))); },
        seal: async (value) => JSON.stringify(value),
        open: async (sealed) => JSON.parse(sealed),
        stop: () => listeners.delete(me),
      };
    },
  };
}

export const until = async (check, ms = 10_000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 20))) if (await check()) return true; return false; };
