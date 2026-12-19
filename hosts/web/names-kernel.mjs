// The names kernel's words, as the shell asks them (docs/prompts/INTERNET-OS-PROMPT.md, section 9, Phase 1).
//
// `bind` and `kind` are one request line each: the word's fields in order, each one of the values the kernel admits.
// `name` takes a pasted name as it was written and answers its kind with its parts cut out. This module only puts
// facts in the kernel's order and reads its answer: it decides nothing and it parses nothing. A fact the caller did
// not give, or gave as something the kernel does not know, is not guessed: the line goes to the kernel as it is and
// the kernel answers `invalid`, which every caller here treats as a refusal. A kernel that cannot be asked is a
// refusal too.
//
// The shape is net-kernel.mjs's (FIELDS, GO, lineOf, an asker with ask, known and demand). That module is not used as
// it is because its words, its fields and its refusal code (`net.<word>`) are written into it; here a refusal is named
// by the kernel's own answer, `name.<answer>`, as the brief's D9 has it.

export const FIELDS = Object.freeze({
  bind: ["kind", "host", "digest", "kappa", "grant"],
  kind: ["scheme", "body", "fragment"],
  ready: ["authentic", "current", "authorized"],
  same: ["reference", "read", "address"],
});

/** What each word answers when the act may go ahead. Anything else is not "go ahead". */
export const GO = Object.freeze({ bind: ["fixed", "movable"], kind: ["label", "package", "pinned", "url"], ready: ["ready"], same: ["match"] });

/** The longest name the kernel reads, in bytes (model/network/names/app/src/HolospaceName.lex.tex, nameMaximum). */
export const NAME_MAXIMUM = 1024;

const WORD = /^[a-z0-9]+$/;
const enc = new TextEncoder();
const refuse = (code, message, extra = {}) => { throw Object.assign(new Error(message), { code, ...extra }); };

/** The request line for `word` from `facts` ({ field: value }). A missing or malformed fact makes a line the kernel refuses. */
export function lineOf(word, facts) {
  const fields = FIELDS[word] ?? refuse("name.word", `${JSON.stringify(word)} is not a word of the names kernel`);
  return fields.map((name) => {
    const value = facts?.[name];
    return typeof value === "string" && WORD.test(value) ? value : "?";
  }).join(" ");
}

/** The kernel's answer to `name`, as fields: { kind, ... } with the parts the kernel cut out. Anything else is null. */
export function partsOf(answer) {
  const [kind, ...parts] = String(answer).split(" ");
  if (kind === "label" && parts.length === 1) return { kind, label: parts[0] };
  if (kind === "package" && parts.length === 3) return { kind, package: parts[0], version: parts[1], digest: parts[2] === "none" ? null : { algorithm: parts[2].slice(0, 6), hex: parts[2].slice(7) } };
  if (kind === "pinned" && parts.length === 3) return { kind, host: parts[0], url: parts[1], digest: { algorithm: "sha256", hex: parts[2] } };
  if (kind === "data" && parts.length === 3) return { kind, host: parts[0], url: parts[1], digest: { algorithm: "sha256", of: "structure", hex: parts[2] } };
  if (kind === "url" && parts.length === 2) return { kind, host: parts[0], url: parts[1] };
  return null;
}

/**
 * An asker over the opened kernels (`kernels.bind.decide(line)` and the like). Gives:
 *   ask(word, facts)     the kernel's answer word, "invalid" included; "invalid" when the kernel cannot be asked
 *   known(word, facts)   the answer if this asker was given it before, else undefined (no await)
 *   demand(word, facts)  the answer when it is one of GO[word]; otherwise throws `name.<answer>` with `answer` and `line`
 *   read(text)           a pasted name as the `name` word reads it ({ kind, ...parts }); throws `name.form` otherwise
 *   say(key)             the line the page shows for a key (names_say.py's table), or null
 *   asked                how many lines were put to the kernel (not counting kept answers)
 */
export function namesKernel(kernels) {
  const kept = new Map();
  const put = async (key, word, line) => {
    const before = kept.get(key);
    if (before !== undefined) return before;
    let answer = "invalid";
    try {
      asker.asked += 1;
      answer = String(await kernels[word].decide(line));
    } catch { answer = "invalid"; }
    // An answer that could not be had is not kept: the kernel is asked again next time.
    if (answer !== "invalid") kept.set(key, answer);
    return answer;
  };
  const asker = {
    asked: 0,
    known: (word, facts) => kept.get(`${word} ${lineOf(word, facts)}`),
    ask: (word, facts) => put(`${word} ${lineOf(word, facts)}`, word, lineOf(word, facts)),
    async demand(word, facts, go = GO[word]) {
      const answer = await asker.ask(word, facts);
      const line = `${word} ${lineOf(word, facts)}`;
      if (!go.includes(answer)) refuse(`name.${answer}`, `the names kernel's ${word} word answered ${answer} for ${line}`, { answer, line });
      return answer;
    },
    /** The line the names page shows for `key`, as the say word has it; null for a key the model does not have. */
    async say(key) {
      if (typeof key !== "string" || !/^[a-z0-9-]{1,64}$/.test(key)) return null;
      const answer = await put(`say ${key}`, "say", key);
      return answer === "invalid" ? null : answer;
    },
    async read(text) {
      const name = String(text);
      // What the kernel would refuse unread is refused here by the same name, so nothing that long is sent to it.
      if (name === "" || enc.encode(name).length > NAME_MAXIMUM) refuse("name.form", name === "" ? "there is no name to read" : `a name is at most ${NAME_MAXIMUM} bytes`, { answer: "form" });
      const answer = await put(`name ${name}`, "name", name);
      return partsOf(answer) ?? refuse("name.form", `${JSON.stringify(name)} is not a name the names kernel reads: a package (pkg:npm/name@version), an https URL, an https URL followed by #sha256-<hex> (its bytes) or #data-sha256-<hex> (its data), or a blake3:<hex> label`, { answer });
    },
  };
  return asker;
}
