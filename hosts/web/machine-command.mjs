// Which command lines an agent may run in a Linux machine unasked, for the judge of each act (machine-act.mjs): 1 only
// when every part of the line was read and is on the list below, else 0, which asks the person. A line is read as
// words, never run or expanded. It is a list of what is allowed, so what nobody thought of asks.
//
// What is never unasked: deleting, moving, writing with > or >>, any option not listed, a path outside the home folder,
// a hidden name, ~/bin, and anything the shell would decide later. A link in the home folder that leads out of it is
// not seen here. Each rule has a test, just inside and just outside (test/machine-command.test.mjs).

/** The longest line that is read, in bytes of UTF-8. */
const LONGEST = 1024;
/** What the shell would decide ($, `, \, a glob), control and format characters, and any space but the plain one. */
const LEFT_TO_SHELL = /[$`\\*?[{]|[^\P{C}\n\t]|[^\P{Z} ]/u;
/** A word (plain signs and quoted text, joined), a sign that ends a command, or blanks. Nothing else is read. */
const TOKEN = /(?:[\p{L}\p{M}\p{N}_./~,:=+@%-]|'[^']*'|"[^"]*")+|\|\||&&|[;|\n]|[ \t]+/gu;
const ENDS = new Set([";", "|", "||", "&&", "\n"]);
/** Words whose own words are a command, or that carry one: what runs cannot be told from them. */
const CARRIES = new Set(["if", "then", "elif", "else", "fi", "for", "while", "until", "do", "done", "case", "esac", "select", "function", "time", "coproc",
  "command", "builtin", "exec", "eval", "source", ".", "env", "xargs", "nohup", "nice", "timeout", "sudo", "su", "doas", "pkexec", "run0", "sh", "bash", "zsh", "dash", "ksh", "fish"]);

/** The commands of a line, each as its words with quotes taken off, or null when any part of it cannot be read. */
export function readLine(line) {
  const text = String(line ?? "");
  const tokens = text.match(TOKEN) ?? [];
  if (new TextEncoder().encode(text).length > LONGEST || LEFT_TO_SHELL.test(text) || tokens.join("") !== text) return null;
  const commands = [[]];
  for (const t of tokens) {
    if (ENDS.has(t)) commands.push([]);
    else if (t.trim() !== "") commands.at(-1).push(t.replace(/(['"])(.*?)\1/gs, "$2"));
  }
  const read = commands.filter((words) => words.length);
  // A setting before a command, a word that carries a command, or another person's home (~name).
  return read.some((words) => words[0].includes("=") || CARRIES.has(words[0].split("/").pop()) || words.some((w) => /^~[^/]/.test(w))) ? null : read;
}

/** The commands that go unasked, by bare name, each with the options it may have, every word standing after a NUL. */
const NONE = /(?!)/g, COUNT = /\0-n\0\d+(?=\0|$)/g;
const GOES = new Map([["ls", /\0-[la1](?=\0|$)/g], ["cat", NONE], ["head", COUNT], ["tail", COUNT], ["wc", /\0-[lwc](?=\0|$)/g], ["echo", NONE],
  ["mkdir", /\0-p(?=\0|$)/g], ["touch", NONE], ["cp", /\0-n(?=\0|$)/g]]);

/** Whether a folder a command runs in is named plainly: nothing in it is the shell's to decide. */
export const plainFolder = (cwd) => !LEFT_TO_SHELL.test(String(cwd).replace(/^~(?=[^/])/, "$"));

/** Where a path leads from the folder `from`, or null when that is outside `home`, hidden, or in ~/bin. */
function placed(path, from, home) {
  const named = path.replace(/^~(?=\/|$)/, home);
  const parts = [];
  for (const s of (named.startsWith("/") ? named : `${from}/${named}`).split("/")) { if (s === "..") parts.pop(); else if (!["", "."].includes(s)) parts.push(s); }
  const at = `/${parts.join("/")}`;
  const hidden = path.split("/").some((s) => /^\.(?!\.?$)/.test(s));
  return path === "" || hidden || !`${at}/`.startsWith(`${home}/`) || `${at}/`.startsWith(`${home}/bin/`) ? null : at;
}

/** 1 when the line goes unasked, run in the folder `cwd` of a machine whose home folder is `home`; else 0. */
export function commandPath(line, home = "/model/foundation/home/holo", cwd = "") {
  const commands = readLine(line), from = !plainFolder(cwd) ? null : placed([cwd, "~"].find(Boolean), home, home);
  if (commands === null || from === null) return 0;
  const paths = [];
  for (const [name, ...rest] of commands) {
    if (!GOES.has(name)) return 0;
    const given = rest.map((w) => `\0${w}`).join(""), left = given.replace(GOES.get(name), "");
    // cp only with -n, which never writes over a file that is there.
    if (left.includes("\0-") || (name === "cp" && left === given)) return 0;
    if (name !== "echo") paths.push(...left.split("\0").slice(1));
  }
  return Number(paths.length > 0 && paths.every((p) => placed(p, from, home) !== null));
}
