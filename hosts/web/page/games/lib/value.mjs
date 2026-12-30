// A model value (constructor records, bigint Nats, lists) as text and back, so a game's state can be kept and named.
// A Nat is written "<digits>n". A model string of that exact form would be read back as a Nat: this game's state
// holds no strings; a general rule needs the state's type, which the projected code does not carry as data.
import { recordAddress } from "../../kappa.mjs";
export const toPlain = (v) => typeof v === "bigint" ? `${v}n` : v === null || typeof v !== "object" ? v : Object.fromEntries(Object.keys(v).map((k) => [k, toPlain(v[k])]));
export const fromPlain = (v) => typeof v === "string" && /^\d+n$/.test(v) ? BigInt(v.slice(0, -1)) : v === null || typeof v !== "object" ? v : Object.freeze(Object.fromEntries(Object.keys(v).map((k) => [k, fromPlain(v[k])])));
export const valueAddress = (v) => recordAddress(toPlain(v));
