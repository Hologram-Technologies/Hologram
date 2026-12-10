// "Connect an agent" on the page that shows Linux: the person's side of pairing an outside agent with their Linux
// machine (linux-bridge.mjs). Everything here is the page's own, drawn above the machine's screen: the fingerprint
// to compare, the answer to the pairing, and a card for each command, answered by a click. The machine draws only
// inside its canvas and receives none of these clicks, so nothing it shows can answer for the person.
//
// Nothing is loaded until the person asks: a visit that never connects an agent pays nothing for it.
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
const PORT = 7358;

/**
 * `card` is the element the cards are drawn in, `button` the menu's entry, `port` the bridge's (7358 unless told). `open()` gives the link (linuxBridge's
 * answer) or null. Gives { connect, close, state }.
 */
export function startLinuxAgent({ card, button, open, port = PORT }) {
  let link = null, answer = null, waiting = Promise.resolve(), said = "";
  const settle = (value) => { const give = answer; answer = null; paint(); give?.(value); };
  const btn = (id, text, value) => el("button", { id, type: "button", textContent: text, onclick: () => settle(value) });
  const show = (...nodes) => { card.replaceChildren(...nodes); card.hidden = nodes.length === 0; };
  const SAYS = {
    connecting: () => "Connecting to the bridge on this computer…",
    unreachable: () => `Nothing answers on this computer's port ${port}. Start holospace-mcp-bridge, then connect again.`,
    paired: (s) => (s.allowed === "network" ? "An agent is paired: it may see your Linux machine, and run a command in it each time you say yes." : "An agent is paired: it may see your Linux machine."),
    refused: (s) => `Not paired${s.reason ? `: ${s.reason}` : ""}.`,
  };
  function paint() {
    if (answer) return;
    const s = link?.state() ?? { at: "off" };
    const text = said || SAYS[s.at]?.(s) || "";
    if (!text) return show();
    const live = s.at === "paired" || s.at === "connecting";
    show(el("p", { textContent: text }), el("p", { className: "linux-agent-row" }, el("button", { id: "linux-agent-end", type: "button", textContent: live ? "Disconnect" : "Close", onclick: () => close() })));
  }
  const ask = (nodes, buttons) => new Promise((resolve) => { answer = resolve; show(...nodes, el("p", { className: "linux-agent-row" }, ...buttons)); });
  const approve = (fp) => ask(
    [el("p", { textContent: "A bridge on this computer asks to pair with your Linux machine. Compare this with the fingerprint it printed when it started:" }),
      el("code", { id: "linux-agent-fingerprint", textContent: fp.match(/.{1,8}/g).join(" ") })],
    [btn("linux-agent-read", "Allow it to see Linux", { allowed: "read" }),
      btn("linux-agent-run", "Allow it to see Linux and run commands, each on my yes", { allowed: "network" }),
      btn("linux-agent-refuse", "Refuse", null)]);
  // One call at a time; a second waits for the first to be answered.
  const confirm = (fp, call) => { const next = waiting.then(() => {
    const what = call.tool === "machine.run" ? String(call.args?.command ?? "") : JSON.stringify(call.args ?? {});
    return ask(
      [el("p", { textContent: call.tool === "machine.run" ? "The paired agent asks to run this in your Linux machine:" : `The paired agent asks to use ${call.tool}:` }),
        el("code", { id: "linux-agent-call", textContent: what.length > 2000 ? `${what.slice(0, 2000)}…` : what })],
      [btn("linux-agent-yes", "Run it", true), btn("linux-agent-no", "Refuse", false)]);
  }); waiting = next.catch(() => {}); return next; };

  // Disconnect drops the pairing too (agent-bridge.mjs forget): the next Connect asks again.
  function close() { said = ""; const fp = link?.state?.().bridge; if (!(fp && link.forget?.(fp))) link?.close(); if (answer) settle(null); show(); }
  async function connect() {
    said = "";
    try {
      link ??= await open();
      if (!link) { said = "Linux runs in the Hologram app: there is no machine on this page to connect an agent to."; return paint(); }
      link.onState((s) => { if (s.at !== "pairing" && s.at !== "paired" && answer) settle(null); else paint(); });
      await link.connect(port, { approve, confirm });
    } catch (error) { if (link?.state().at !== "unreachable") said = String(error?.message ?? error); }
    paint();
  }
  button?.addEventListener("click", () => { connect(); });
  return Object.freeze({ connect, close, state: () => link?.state() ?? { at: "off" } });
}
