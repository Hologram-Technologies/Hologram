// "Always allow": the calls the person said always to, for one pairing. A rule stands in for their yes to a call it
// covers, and the kernel's words still decide (the exec word's consent "standing"): a rule never carries a session that
// read untrusted content to the network, and never covers a call the machine's judge asks about once.
//
// A rule is { tool, id, cwd, command }: one exact command line, byte for byte, in one Linux machine and one folder, both
// named by the call itself. It is offered only for a line that can be read in full (machine-command.mjs) and whose every
// command only reads and prints. Anything else is asked each time: what a script, a build or git does can change while
// its line stays the same, typing and pointing can run anything, and a project's command does not say which project.
import { plainFolder, readLine } from "./machine-command.mjs";

const PRIVILEGE = new Set(["sudo", "su", "doas", "pkexec", "run0"]);
const READS = new Set(["ls", "cat", "head", "tail", "wc", "cmp", "cut", "diff", "du", "grep", "stat"]);
export const RULES_MOST = 64;

/** Whether a command line only reads and prints, so that the person may be offered "always" for it. */
export const onlyReads = (command) => /^(?:yes )+$/.test(readLine(command)?.map(([name]) => (READS.has(name) ? "yes " : "no ")).join(""));

/** The rules "always" would add for this call, or null when it may only ever be allowed once. */
export function rulesFor(tool, { id, cwd, command } = {}) {
  const named = [id, cwd, command].every((v) => typeof v === "string" && v.trim() !== "") && plainFolder(cwd);
  return tool === "machine.run" && named && onlyReads(command) ? [{ tool, id, cwd, command }] : null;
}

/** A rule's name: all of it, so no two rules share one. */
export const ruleId = ({ tool, id, cwd, command }) => JSON.stringify([tool, id, cwd, command]);

/** The rules that still count, each once, at most RULES_MOST. One of an earlier form, or no longer offered, is dropped. */
export const withRules = (rules, more = []) =>
  [...new Map([rules, more].flat().flatMap((r) => rulesFor(r?.tool, { ...r }) ?? []).map((r) => [ruleId(r), r])).values()].slice(-RULES_MOST);

/** Whether the person's rules cover this call: the same line, in the same machine and folder. */
export const covered = (rules, tool, args) => {
  const asked = rulesFor(tool, { ...args }) ?? [], held = new Set(withRules(rules).map(ruleId));
  return asked.length === 1 && held.has(ruleId(asked[0]));
};

// Whether a command in a Linux machine may bring in text from outside: any part that fetches, downloads or connects
// (curl, wget, git clone, apt, pip, ssh and the like), and any command this cannot read (holding $( ) or backticks).
// Only such a command marks the session as having read untrusted content; echo, ls or touch do not.
const FETCHERS = new Set(["curl", "wget", "aria2c", "apt", "apt-get", "aptitude", "dnf", "yum", "apk", "pacman", "zypper", "snap", "flatpak", "pip", "pip3", "pipx", "npm", "npx", "pnpm", "yarn", "bun", "deno", "cargo", "gem", "go", "docker", "podman", "ssh", "scp", "sftp", "rsync", "ftp", "nc", "ncat", "netcat", "telnet", "lynx", "w3m", "links", "http", "https", "xh", "gh", "brew", "conda", "uv", "rclone", "torsocks", "socat"]);
export function fetches(command) {
  const text = String(command ?? "");
  if (/\$\(|`/.test(text)) return true;
  const parts = text.split(/\|\||&&|[;&|\n]/).map((p) => p.trim().split(/\s+/).filter(Boolean)).filter((w) => w.length);
  return parts.some((words) => {
    // What runs: past sudo and the like, env assignments and a path's directory.
    let i = 0;
    while (i < words.length && (PRIVILEGE.has(words[i]) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(words[i]) || words[i] === "env" || words[i] === "nohup" || words[i] === "timeout" || words[i] === "nice")) i += 1;
    const first = (words[i] ?? "").split("/").pop();
    if (FETCHERS.has(first)) return true;
    if (first === "git" && /^(clone|fetch|pull|submodule|remote|ls-remote|push)$/.test(words[i + 1] ?? "")) return true;
    return false;
  });
}
