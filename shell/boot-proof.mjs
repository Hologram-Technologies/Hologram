// The check of this release's own start, run after first paint by the page that shows its result: the front page
// (home.mjs) and the window frame's welcome (window-frame-welcome.mjs). One copy, moved here unchanged from home.mjs.
import { holospace } from "./account.mjs";
import { desktopLocks } from "./polite-locks.mjs";

/** The boot app's pin: where its holo is, and its BLAKE3 label (home/app.holo.json, written by prism-code build). */
export const BOOT_APP = "./home/";

/**
 * After first paint: load the Holospace runtime, admit the boot app only if its bytes have the pinned label, have the
 * kernel judge it and Lean's kernel prove its theorems again, then send it every request the boot made and require
 * each answer to be the decision the page acted on. Each result is a line of the boot log; `badge` shows the outcome.
 */
export async function verifyBoot(decisions, write, badge, { runtime = () => import("./holospace.bundle.mjs"), fetch = globalThis.fetch } = {}) {
  const say = (state, text) => { if (badge) { badge.dataset.state = state; badge.dataset.text = text; badge.setAttribute("aria-label", `System status: ${text}`); badge.title = text; } };
  say("busy", "Verifying");
  const t = performance.now();
  // What the badge says if the next step fails: bytes that did not arrive are never called wrong bytes.
  let failed = "The boot app did not arrive";
  try {
    const [{ openHolospace }, pin, bytes] = await Promise.all([
      runtime(),
      fetch(new URL("app.holo.json", new URL(BOOT_APP, location.href)), { cache: "no-cache" }).then((r) => r.json()),
      fetch(new URL("app.holo", new URL(BOOT_APP, location.href))).then(async (r) => { if (!r.ok) throw new Error(`app.holo answered ${r.status}`); return new Uint8Array(await r.arrayBuffer()); }),
    ]);
    failed = "Does not match its κ";
    const { labelOf } = await runtime();
    const label = labelOf ? labelOf(bytes) : null;
    if (label && label !== pin.holo) throw new Error(`the boot app's bytes are ${label}, not the pinned ${pin.holo}`);
    failed = "Not verified";
    // The desktop only reads here: the store's lock is the apps' (polite-locks.mjs), given back once checked.
    const h = await holospace(() => openHolospace({ reprove: "pinned", locks: desktopLocks }));
    const opened = await h.open(bytes);
    if (opened.verdict !== "verified") throw new Error(`the kernel's verdict on the boot app is ${opened.verdict}${opened.error ? ` (${opened.error})` : ""}`);
    write("ok", `Verified boot app ${pin.holo.slice(0, 19)}… with the Holospace kernel: ${opened.vectors?.length ?? 0} examples replayed.`);
    if (!opened.proved) throw new Error(`Lean's kernel did not prove the boot app's theorems again: ${opened.reproved?.reason ?? "no proof record"}`);
    write("ok", `Lean's kernel proved the boot app's ${opened.reproved.theorems?.length ?? 0} theorems again in this tab.`);
    let same = 0;
    for (const { request, step, greeter } of decisions) {
      const answer = new Uint8Array(await opened.dispatch(Uint8Array.from(request)));
      if (answer.length !== 2 || answer[0] !== step || answer[1] !== (greeter ? 1 : 0)) throw new Error(`the boot app answers ${request.join(", ")} with ${[...answer].join(", ")}; the page showed step ${step}${greeter ? " and the greeter" : ""}`);
      same += 1;
    }
    write("ok", `Every boot decision (${same}) is the verified app's own answer. ${Math.round(performance.now() - t)} ms after first paint.`);
    say("ok", "Verified");
    desktopLocks.release();
    return { verified: true, decisions: same };
  } catch (error) {
    desktopLocks.release();
    write("fail", `${failed}: ${error?.message ?? error}`);
    say("fail", failed);
    return { verified: false, reason: String(error?.message ?? error) };
  }
}
