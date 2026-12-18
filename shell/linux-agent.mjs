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
  // `free` is the person's own choice at pairing, for this pairing only: commands run without a card each. What ran
  // last is still shown, so nothing runs unseen. It ends with the pairing.
  let free = false, ran = 0, last = "", ranAt = 0;
  // While paired with nothing to answer, the card folds to a small mark in the corner (`unfolded` opens it): what the
  // agent may do in two words, and, when it runs without asking, how many commands it has run. A dot that pulses
  // says a command has just run. The full sentence, what ran last and Disconnect are one click away.
  let unfolded = false, pulse = 0;
  const settle = (value) => { const give = answer; answer = null; paint(); give?.(value); };
  const btn = (id, text, value) => el("button", { id, type: "button", textContent: text, onclick: () => settle(value) });
  const show = (...nodes) => { card.replaceChildren(...nodes); card.hidden = nodes.length === 0; card.classList.remove("linux-agent-quiet"); };
  const SAYS = {
    connecting: () => "Connecting to the bridge on this computer…",
    unreachable: () => `Nothing answers on this computer's port ${port}. Start holospace-mcp-bridge, then connect again.`,
    paired: (s) => (s.allowed !== "network" ? "An agent is paired: it may see your Linux machine."
      : !free ? "An agent is paired: it may see your Linux machine, and run a command in it each time you say yes."
        : `An agent is paired: it may see your Linux machine and run commands in it without asking you.${ran ? ` It has run ${ran}; the last: ${last}` : ""}`),
    refused: (s) => `Not paired${s.reason ? `: ${s.reason}` : ""}.`,
  };
  function paint() {
    if (answer) return;
    const s = link?.state() ?? { at: "off" };
    const text = said || SAYS[s.at]?.(s) || "";
    if (!text) return show();
    const live = s.at === "paired" || s.at === "connecting";
    if (s.at === "paired" && !said) return quiet(s, text);
    show(el("p", { textContent: text }), el("p", { className: "linux-agent-row" }, el("button", { id: "linux-agent-end", type: "button", textContent: live ? "Disconnect" : "Close", onclick: () => close() })));
  }
  function quiet(s, text) {
    const mode = s.allowed !== "network" ? "watch" : free ? "free" : "ask";
    const words = { watch: "Agent sees Linux", ask: "Agent asks first", free: "Agent has full access" }[mode];
    const busy = Date.now() - ranAt < 1200;
    const pill = el("button", { id: "linux-agent-pill", type: "button", title: text, className: `linux-agent-${mode}${busy ? " linux-agent-busy" : ""}`, onclick: () => { unfolded = !unfolded; paint(); } },
      el("span", { className: "linux-agent-dot" }), el("span", { textContent: words }));
    pill.setAttribute("aria-expanded", String(unfolded));
    pill.setAttribute("aria-label", text);
    if (mode === "free" && ran) pill.append(el("span", { className: "linux-agent-count", textContent: String(ran) }));
    const more = el("div", { className: "linux-agent-more", hidden: !unfolded },
      el("p", { textContent: text.replace(/ It has run .*$/, "") }),
      ...(mode === "free" && ran ? [el("p", { className: "linux-agent-label", textContent: `Last of ${ran} command${ran === 1 ? "" : "s"}` }), el("code", { textContent: last })] : []),
      el("p", { className: "linux-agent-row" }, el("button", { id: "linux-agent-end", type: "button", textContent: "Disconnect", onclick: () => close() })));
    // The sentence the pill stands for is kept in the page for a reader that does not open it.
    more.dataset.says = text;
    show(more, pill);
    card.classList.add("linux-agent-quiet");
    if (busy) { clearTimeout(pulse); pulse = setTimeout(paint, 1250); }
  }
  const ask = (nodes, buttons) => new Promise((resolve) => { answer = resolve; show(...nodes, el("p", { className: "linux-agent-row" }, ...buttons)); });
  const approve = (fp) => asked(fp).then((choice) => { free = choice?.free === true; ran = 0; last = ""; return choice ? { allowed: choice.allowed } : choice; });
  const asked = (fp) => ask(
    [el("p", { textContent: "A bridge on this computer asks to pair with your Linux machine. Compare this with the fingerprint it printed when it started:" }),
      el("code", { id: "linux-agent-fingerprint", textContent: fp.match(/.{1,8}/g).join(" ") })],
    [btn("linux-agent-read", "Allow it to see Linux", { allowed: "read" }),
      btn("linux-agent-run", "Allow it to see Linux and run commands, each on my yes", { allowed: "network" }),
      btn("linux-agent-free", "Allow it to see Linux and run commands without asking me", { allowed: "network", free: true }),
      btn("linux-agent-refuse", "Refuse", null)]);
  // One call at a time; a second waits for the first to be answered.
  const confirm = (fp, call) => { const next = waiting.then(() => {
    // The person said at pairing that commands need no card: it runs, and the card says what ran.
    if (free && call.tool === "machine.run") { ran += 1; last = String(call.args?.command ?? "").slice(0, 200); ranAt = Date.now(); paint(); return true; }
    // The whole of it, every line, with the machine and folder when the call names them: what is not shown cannot be agreed to.
    const { command = "", ...rest } = call.args ?? {};
    // A character that does not show, or turns the writing around, is shown as its code.
    const what = `${command}\n${JSON.stringify(rest).replace(/^\{\}$/, "")}`.replace(/[^\P{C}\n\t]|[^\P{Z} ]/gu, (c) => `\\u{${c.codePointAt(0).toString(16)}}`).trim();
    return ask(
      [el("p", { textContent: call.tool === "machine.run" ? "The paired agent asks to run this in your Linux machine:" : `The paired agent asks to use ${call.tool}:` }),
        el("code", { id: "linux-agent-call", textContent: what })],
      [btn("linux-agent-yes", "Run it", true), btn("linux-agent-no", "Refuse", false)]);
  }); waiting = next.catch(() => {}); return next; };

  // Disconnect drops the pairing too (agent-bridge.mjs forget): the next Connect asks again.
  function close() { said = ""; free = false; unfolded = false; const fp = link?.state?.().bridge; if (!(fp && link.forget?.(fp))) link?.close(); if (answer) settle(null); show(); }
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
