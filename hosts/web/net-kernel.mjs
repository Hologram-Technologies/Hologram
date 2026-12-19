// The net kernel's words, as the link asks them (docs/VERDANT-NETWORKING-STUDY.md, section 6).
//
// Each word is one request line: the word's fields in order, each one of the values the kernel admits. This module
// only puts facts in the kernel's order and reads its one-word answer: it decides nothing. A fact the caller did not
// give, or gave as something the kernel does not know, is not guessed: the line goes to the kernel as it is and the
// kernel answers `invalid`, which every caller here treats as a refusal. A kernel that cannot be asked is a refusal too.
//
// The judge is a pure function of the line, so an answer once given is kept for this asker and given again with no
// await: a stream asks `flow` for every frame, and the same few lines come thousands of times a second.

export const FIELDS = Object.freeze({
  peer: ["party", "proof", "invite", "fresh", "privacy", "asker"],
  carry: ["path", "sealed", "stun", "store", "tried", "pack"],
  serve: ["party", "kind", "within", "mode", "privacy", "secret"],
  flow: ["stream", "origin", "body", "chain", "budget"],
  reach: ["to", "session", "exit", "host", "tls"],
  machine: ["party", "proof", "port", "offered", "control"],
});

/** What each word answers when the act may go ahead. Anything else is not "go ahead". */
export const GO = Object.freeze({ peer: ["open"], carry: ["direct", "relayed"], serve: ["give"], flow: ["use", "hold"], reach: ["local", "mirror", "stream", "exit"], machine: ["give"] });

const WORD = /^[a-z]+$/;
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };

/** The request line for `word` from `facts` ({ field: value }). A missing or malformed fact makes a line the kernel refuses. */
export function lineOf(word, facts) {
  const fields = FIELDS[word] ?? refuse("net.word", `${JSON.stringify(word)} is not a word of the net kernel`);
  return fields.map((name) => {
    const value = facts?.[name];
    return typeof value === "string" && WORD.test(value) ? value : "?";
  }).join(" ");
}

/**
 * An asker over the opened kernels (`kernels.peer.decide(line)` and the like). Gives:
 *   ask(word, facts)     the kernel's answer word, "invalid" included; "invalid" when the kernel cannot be asked
 *   known(word, facts)   the answer if this asker was given it before, else undefined (no await: the hot path)
 *   demand(word, facts)  the answer when it is one of GO[word]; otherwise throws `net.<word>` with `answer` and `line`
 *   asked                how many lines were put to the kernel (not counting kept answers)
 */
export function netKernel(kernels) {
  const kept = new Map();
  const asker = {
    asked: 0,
    known: (word, facts) => kept.get(`${word} ${lineOf(word, facts)}`),
    async ask(word, facts) {
      const line = `${word} ${lineOf(word, facts)}`;
      const before = kept.get(line);
      if (before !== undefined) return before;
      let answer = "invalid";
      try {
        asker.asked += 1;
        answer = String(await kernels[word].decide(lineOf(word, facts)));
      } catch { answer = "invalid"; }
      // An answer that could not be had is not kept: the kernel is asked again next time.
      if (answer !== "invalid") kept.set(line, answer);
      return answer;
    },
    async demand(word, facts, go = GO[word]) {
      const answer = await asker.ask(word, facts);
      if (!go.includes(answer)) refuse(`net.${word}`, `the net kernel's ${word} word answered ${answer} for ${word} ${lineOf(word, facts)}`, { answer, line: `${word} ${lineOf(word, facts)}` });
      return answer;
    },
  };
  return asker;
}
