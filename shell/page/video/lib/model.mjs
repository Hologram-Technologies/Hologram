// model.mjs: the projected roots of the Video model, as plain functions over plain values.
// The code (model/code.mjs) is what LexLean projected from models/video/src/Model.lex.tex, with its types removed. Its
// bytes are hashed and compared with the address model/model.json names before the module is used. This file holds no
// rule: it turns JavaScript values into the model's values (a constructor is { c, f0, f1, ... }, a list is null or
// { h, t }, a number is a bigint) and back.
import { RUNTIME } from "../../ts-runtime.mjs";
import { kappa } from "../../vendor/prism-code-0.11.14/src/blake3.mjs";

export const list = (items) => items.reduceRight((t, h) => ({ h, t }), null);
export const array = (l) => { const out = []; for (let x = l; x !== null; x = x.t) out.push(x.h); return out; };
const make = (...f) => { const o = { c: 0 }; f.forEach((v, i) => { o[`f${i}`] = v; }); return o; };
const n = (v) => BigInt(Math.max(0, Math.round(Number(v) || 0)));
const s = (v) => String(v ?? "");

export const Need = (name, kinds, prefixes) => make(s(name), list(kinds.map(s)), list(prefixes.map(s)));
export const Addon = (needs) => make(list(needs));
export const Stream = (at, kind, ready, height, held) => make(n(at), n(kind), n(ready), n(height), n(held));
export const Title = (t) => make(s(t.id), s(t.type), s(t.name), s(t.note), s(t.poster), n(t.seen));
export const Episode = (name, note, phase) => make(s(name), s(note), n(phase));
export const Tab = (label, pressed) => make(s(label), n(pressed));
export const Offer = (at, label, note, level) => make(n(at), s(label), s(note), n(level));
export const Step = (height, need) => make(n(height), n(need));
export const Shown = (name, about) => make(s(name), s(about));

/** A state as a record that can be kept and addressed, and back. Numbers a double holds exactly; text as it is. */
export const stateRecord = (st) => ({ profile: "hologram/video-state/1", title: st.f0, video: st.f1, length: Number(st.f2), clock: Number(st.f3),
  watches: array(st.f4).map((w) => ({ video: w.f0, title: w.f1, position: Number(w.f2), length: Number(w.f3), stamp: Number(w.f4) })), library: array(st.f5) });
export const stateValue = (r) => make(s(r.title), s(r.video), n(r.length), n(r.clock), list((r.watches ?? []).map((w) => make(s(w.video), s(w.title), n(w.position), n(w.length), n(w.stamp)))), list((r.library ?? []).map(s)));
export const watchOf = (w) => ({ video: w.f0, title: w.f1, position: Number(w.f2), length: Number(w.f3), stamp: Number(w.f4) });

/** Loads the projected code after checking its bytes against the address the model record names. */
export async function loadModel(base = new URL("../model/", import.meta.url), read = null) {
  const get = read ?? (async (url) => new Uint8Array(await (await fetch(url, { cache: "no-cache" })).arrayBuffer()));
  const record = JSON.parse(new TextDecoder().decode(await get(new URL("model.json", base))));
  const bytes = await get(new URL("code.mjs", base));
  if (kappa(bytes) !== record.code) throw new Error("the model's code is not the bytes its record names");
  const module = await import(new URL("code.mjs", base).href);
  const args = module.names.map((name) => RUNTIME[name]), run = {};
  for (const root of record.roots) run[root] = module.roots[root](...args);
  return {
    record,
    asks: (resource, kind, id, addons) => array(run.asks(s(resource), s(kind), s(id), list(addons))).map(Number),
    ranked: (streams, screen, desk) => array(run.ranked(list(streams), n(screen), n(desk))).map((x) => Number(x.f0)),
    rung: (kind, ready, desk) => Number(run.rung(n(kind), n(ready), n(desk))),
    merged: (titles) => array(run.merged(list(titles))),
    stage: (position, length) => Number(run.stage(n(position), n(length))),
    resume: (position, length) => Number(run.resume(n(position), n(length))),
    wanted: (playhead, fed, count, ahead) => Number(run.wanted(n(playhead), n(fed), n(count), n(ahead))),
    start: () => run.start(),
    turn: (state, event, argument, text) => run.turn(state, n(event), n(argument), s(text)),
    continuing: (state) => array(run.continuing(state)).map(watchOf),
    row: (titles, base) => run.row(list(titles), n(base)),
    card: (titles) => run.card(list(titles)),
    detail: (title, about, facts, kept, trailer, phase, tabs, episodes, offers, waiting) => run.detail(title, s(about), s(facts), n(kept), n(trailer), n(phase), list(tabs), list(episodes), list(offers), s(waiting)),
    reach: (steps, screen, rate) => Number(run.reach(list(steps), n(screen), n(rate))),
    lead: (title, about, facts) => run.lead(title, s(about), s(facts)),
    addons: (shown, said) => run.addons(list(shown), s(said)),
  };
}
