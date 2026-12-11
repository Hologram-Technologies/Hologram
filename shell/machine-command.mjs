// Where a command line writes, for the judge of each act (machine-act.mjs): 1 only when it plainly stays in the home
// folder, else 0, which asks the person. Strict on purpose: a line is read as words, never run or expanded, and
// anything whose meaning the shell would decide later counts as not known.
//
// Five facts are read from the line, the inputs of the proved rule: how many paths it names, whether every one is in
// the home folder, whether it raises privilege, whether it runs a shell on text it fetched or piped, and whether
// anything is left to the shell (a change of directory, an expansion, a glob). Path is 1 only when it names at
// least one path, all are home, and the other three are all no.
const RAISE = new Set(["sudo", "su", "doas", "pkexec", "run0"]);
const SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh", "fish"]);
const MOVE = new Set(["cd", "pushd", "popd"]);

/** The line's words, quotes taken off, with each operator its own word; null when the quoting does not close. */
function words(line) {
  const out = [];
  let word = null, quote = null;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) { if (c === quote) quote = null; else if (quote === '"' && c === "\\") word += line[++i] ?? ""; else word += c; continue; }
    if (c === "'" || c === '"') { quote = c; word ??= ""; continue; }
    if (c === "\\") { word = (word ?? "") + (line[++i] ?? ""); continue; }
    if (/\s/.test(c)) { if (word !== null) out.push(word); word = null; continue; }
    const op = line.slice(i).match(/^(\|\||&&|>>|2>>|2>|&>|[|;&<>()])/);
    if (op) { if (word !== null) out.push(word); word = null; out.push({ op: op[0] }); i += op[0].length - 1; continue; }
    word = (word ?? "") + c;
  }
  if (quote) return null;
  if (word !== null) out.push(word);
  return out;
}

/** The five facts of a line. `home` is the machine's home folder, e.g. /home/holo. */
export function commandFacts(line, home = "/home/holo") {
  const facts = { paths: 0, allHome: 1, raises: 0, shellOnInput: 0, unresolved: 0 };
  const w = words(String(line ?? ""));
  if (!w || w.length === 0) return { ...facts, unresolved: 1 };
  if (/[$`]/.test(line)) facts.unresolved = 1;
  const inHome = (p) => {
    const abs = p === "~" ? home : p.startsWith("~/") ? home + p.slice(1) : p.startsWith("~") ? null : p.startsWith("/") ? p : `${home}/${p}`;
    if (abs === null) return false;
    const parts = [];
    for (const s of abs.split("/")) { if (s === "" || s === ".") continue; if (s === "..") parts.pop(); else parts.push(s); }
    const norm = `/${parts.join("/")}`;
    return norm === home || norm.startsWith(`${home}/`);
  };
  let first = true, piped = false;
  for (let i = 0; i < w.length; i++) {
    const t = w[i];
    if (typeof t === "object") { first = true; piped = t.op === "|"; if (/[<>]/.test(t.op) && typeof w[i + 1] === "string") { facts.paths++; if (!inHome(w[++i])) facts.allHome = 0; first = false; } continue; }
    if (/[*?[\]{}]/.test(t)) facts.unresolved = 1;
    if (first) {
      first = false;
      const name = t.slice(t.lastIndexOf("/") + 1);
      if (RAISE.has(name)) facts.raises = 1;
      if (MOVE.has(name)) facts.unresolved = 1;
      if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(t)) { first = true; continue; }
      if (SHELLS.has(name)) {
        const rest = w.slice(i + 1, w.findIndex((x, j) => j > i && typeof x === "object") >>> 0);
        if (piped || rest.includes("-c") || rest.length === 0 || rest.includes("-s")) facts.shellOnInput = 1;
      }
      // A word that runs the next one makes that one a command too.
      if (RAISE.has(name) || ["env", "xargs", "exec", "nohup", "time", "nice", "timeout"].includes(name)) first = true;
      continue;
    }
    // An option or setting's value is read as a path too: --out=/x, of=/dev/sda.
    const eq = t.indexOf("=");
    if (eq > 0 && /^[~/.]/.test(t.slice(eq + 1))) { facts.paths++; if (!inHome(t.slice(eq + 1))) facts.allHome = 0; continue; }
    if (t.startsWith("-")) continue;
    if (t.includes("/") || t.startsWith("~") || t.startsWith(".")) { facts.paths++; if (!inHome(t)) facts.allHome = 0; }
  }
  return facts;
}

/** The proved rule: 1 only when the line names a path, every path is home, and nothing raises, pipes into a shell or is left to the shell. */
export const pathOf = ({ paths, allHome, raises, shellOnInput, unresolved }) => (paths >= 1 && allHome === 1 && raises === 0 && shellOnInput === 0 && unresolved === 0 ? 1 : 0);

/** Where a command line writes, as the judge's number. */
export const commandPath = (line, home) => pathOf(commandFacts(line, home));
