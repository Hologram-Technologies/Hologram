// One game, off the page's thread. The game is a record named by address; its code is the piece the record names.
// Both are read by address (lib/pieces.mjs: this device first, else the source, hashed either way) before any of the
// code runs. Each step is the model's `step`; each frame is the model's `view`, sent as the pieces not sent before.
// In:  { open: { address, base } }            -> { ready: { title, kinds, world, hertz, ms, pieces } }
//      { begin: { held, state } }             -> a frame (state: a kept state to go on from, or null for `start`)
//      { tick: steps, held }                  -> a frame after that many steps with that key held
//      { event, argument }                    -> a frame after one event (0: a new game)
//      { save: true }                         -> { saved: { state, address, tick, play } }
// A record with `engine` is a console game: the model has roots `console`, `runs` and a `view` of (state, tile
// addresses); the core, its loader and the game are three more pieces, each hashed before use (lib/machine.mjs).
// Its frames carry `tiles` (the bytes of tiles not sent before) and `audio` (the sound of the steps taken).
import { RUNTIME } from "./lib/ts-runtime.mjs";
import { kappa } from "../vendor/prism-code-0.11.14/src/blake3.mjs";
import { recordAddress, canonical } from "./lib/kappa.mjs";
import { sender } from "./lib/stream.mjs";
import { piece, hold, stats } from "./lib/pieces.mjs";
import { machine } from "./lib/machine.mjs";
import { toPlain, fromPlain, valueAddress } from "./lib/value.mjs";

const dec = new TextDecoder();
let fns = null, record = null, out = null, state = null, first = null, tick = 0, frames = 0, address = null;
let stageFrame = null, eng = null, base = null, lead = 0, hertz = 0, consoleName = "";
let inputs = [];   // the play so far: [held, steps] runs, and [-1 - event, 0] for any other event
const good = (v) => v !== null && typeof v === "object";

function send(extra = {}) {
  const a = performance.now(), trim = ++frames % 600 === 0, tiles = [];
  const tree = eng ? fns.view(state, ...eng.size().map(BigInt), eng.cells(tiles, trim)) : fns.view(state);
  if (!good(tree)) throw new Error("the model gave no frame");
  const frame = out.frame(tree, trim);
  self.postMessage({ frame, tick, modelMs: performance.now() - a, ...(eng ? { tiles } : {}), ...extra });
}

self.onmessage = async ({ data }) => {
  try {
    if (data.open) {
      const t0 = performance.now();
      address = data.open.address; base = data.open.base;
      const recordBytes = await piece(address, data.open.base);
      record = JSON.parse(dec.decode(recordBytes));
      if (record.profile !== "hologram/game/1" || recordAddress(record) !== address || canonical(record) !== dec.decode(recordBytes)) throw new Error("not a game record at its address");
      const code = await piece(record.code, data.open.base), t1 = performance.now();
      // The bytes were hashed against the record's `code`; only then are they loaded, as a module.
      const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
      const module = await import(url); URL.revokeObjectURL(url);
      const values = module.names.map((n) => RUNTIME[n]);
      fns = Object.fromEntries(record.roots.map((r) => [r, module.roots[r](...values)]));
      out = sender(record.kinds); stageFrame = null;
      let binds = null, coreMs = 0;
      if (record.engine) {
        if (record.engine.form !== "libretro/1") throw new Error("this game names an engine this page does not have");
        const e = record.engine, a = performance.now(), [glue, core, game] = await Promise.all([piece(e.glue, base), piece(e.core, base), piece(e.game, base)]);
        const c = fns.console(); binds = []; for (let x = c.f7; x !== null; x = x.t) binds.push([x.h.c, x.h.f0, Number(x.h.f1)]);
        lead = Number(c.f5); hertz = Number(c.f4) / 100; consoleName = c.f0;
        const glueUrl = URL.createObjectURL(new Blob([glue], { type: "text/javascript" })), made = await import(glueUrl); URL.revokeObjectURL(glueUrl);
        eng = await machine(made.default, core, game, e.name, Number(c.f3)); coreMs = performance.now() - a;
      }
      self.postMessage({ ready: { binds, rate: eng?.rate ?? 0, coreMs, console: consoleName, record, title: record.title, about: record.about, drawer: record.drawer, sources: record.sources, roots: record.roots, kinds: record.kinds, world: record.world, hertz: hertz || record.hertz, model: record.model, code: record.code, certified: record.certified, ms: performance.now() - t0, readMs: t1 - t0, pieces: { ...stats } } });
    } else if (data.begin) {
      out = sender(record.kinds); frames = 0;
      if (data.begin.held) out.has(data.begin.held);
      const kept = data.begin.state;
      state = kept && valueAddress(fromPlain(kept.state)) === kept.address ? fromPlain(kept.state) : fns.start();
      if (eng) {
        // A kept console state and its picture are pieces on this device; each is hashed as it is read. Without both, the game begins again.
        let went = false; eng.forget();
        if (kept?.core && kept?.picture && state !== null && kept.address === valueAddress(state)) try { const [saved, picture] = await Promise.all([piece(kept.core, base), piece(kept.picture, base)]); eng.reset(saved, picture, kept.wide, kept.high); went = true; } catch {}
        if (!went) { state = fns.start(); eng.reset(); for (let i = 0; i < lead; i++) eng.run(0); }
      }
      first = valueAddress(state); tick = 0; inputs = [];
      // What no state changes is computed once and sent once: the stage.
      if (fns.stage) { const a = performance.now(); if (!stageFrame) { const tree = fns.stage(); if (!good(tree)) throw new Error("the model gave no stage"); stageFrame = sender(record.kinds).frame(tree); } self.postMessage({ stage: stageFrame, stageMs: performance.now() - a }); }
      send({ began: true, resumed: !!(kept && first === kept.address) });
    } else if (data.tick !== undefined) {
      const held = BigInt(data.held), a = performance.now(), sound = [];
      for (let i = 0; i < data.tick; i++) { if (eng && fns.runs(state) !== 0n) sound.push(eng.run(data.held)); const next = fns.step(state, 1n, held, ""); if (good(next)) state = next; tick++; }
      let audio = null; if (sound.length) { audio = new Float32Array(sound.reduce((n, s) => n + s.length, 0)); let o = 0; for (const s of sound) { audio.set(s, o); o += s.length; } }
      const run = inputs[inputs.length - 1];
      if (run && run[0] === data.held) run[1] += data.tick; else inputs.push([data.held, data.tick]);
      send({ stepMs: performance.now() - a, at: data.at, ...(audio ? { audio } : {}) });
    } else if (data.event !== undefined) {
      const next = fns.step(state, BigInt(data.event), BigInt(data.argument ?? 0), "");
      if (good(next)) state = next;
      inputs.push([-1 - data.event, 0]); send({});
    } else if (data.swap) {
      // New code for the same game, from its edited model. The state is kept when the new code still takes it.
      if (kappa(data.swap.code) !== data.swap.address) throw new Error("the new code is not at its address");
      const url = URL.createObjectURL(new Blob([data.swap.code], { type: "text/javascript" })), module = await import(url); URL.revokeObjectURL(url);
      const values = module.names.map((n) => RUNTIME[n]), next = Object.fromEntries(record.roots.map((r) => [r, module.roots[r](...values)]));
      let keptState = true; try { if (!good(eng ? next.view(state, 16n, 16n, null) : next.view(state))) throw 0; } catch { keptState = false; }
      fns = next; if (!keptState) state = fns.start(); stageFrame = null; out = sender(record.kinds); frames = 0; eng?.forget();
      if (fns.stage) { stageFrame = sender(record.kinds).frame(fns.stage()); self.postMessage({ stage: stageFrame }); }
      send({ swapped: true, keptState, fresh: true });
    } else if (data.save) {
      const plain = toPlain(state), at = recordAddress(plain);
      // The play: which game, where it began, every input in order, where it ended. One address names the whole game played.
      const play = { profile: "hologram/play/1", game: address, from: first, inputs, to: at };
      const more = eng ? { core: await hold(eng.save()), picture: await hold(eng.picture()), wide: eng.size()[0], high: eng.size()[1] } : {};
      self.postMessage({ saved: { state: plain, address: at, tick, play, playAddress: recordAddress(play), ...more } });
    }
  } catch (error) { self.postMessage({ failed: String(error?.message ?? error) }); }
};
