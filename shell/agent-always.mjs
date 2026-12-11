// "Always allow": the kinds of call the person said always to, for one pairing. A rule stands in for their yes to
// a call it covers, and the kernel's words still decide (the exec word's consent "standing"): a rule never carries a
// session that read untrusted content to the network, and never covers a call the machine's judge asks about once.
//
// A rule is { tool } for typing, keys and pointing, or { tool, prefix } for a command: its first word, or its first
// two where the first takes a subcommand ("git status", "npm install"). A command is split at ; & | and new lines;
// every part must be covered. A part that runs as another user (sudo, su, doas, pkexec, run0), hands text to a shell,
// or holds $( ) or backticks is never covered and never makes a rule.

const COMMANDS = new Set(["run_command", "machine.run"]);
const CONTROL = new Set(["machine.type", "machine.key", "machine.point"]);
const PRIVILEGE = new Set(["sudo", "su", "doas", "pkexec", "run0"]);
const SHELLS = new Set(["sh", "bash", "zsh", "dash", "fish", "ksh", "eval", "source", ".", "exec", "xargs", "env", "nohup", "timeout", "nice"]);
const SUBCOMMANDS = new Set(["git", "npm", "npx", "pnpm", "yarn", "apt", "apt-get", "dnf", "apk", "pip", "pip3", "cargo", "go", "docker", "podman", "kubectl", "systemctl", "flatpak", "snap", "prism-code", "lake"]);
export const RULES_MOST = 64;

/** The parts of a command, each as its words; null when any part may not be covered. */
function partsOf(command) {
  const text = String(command ?? "");
  if (text.trim() === "" || /\$\(|`/.test(text)) return null;
  const parts = text.split(/\|\||&&|[;&|\n]/).map((p) => p.trim().split(/\s+/).filter(Boolean)).filter((w) => w.length);
  for (const words of parts) {
    const first = words[0];
    if (PRIVILEGE.has(first) || SHELLS.has(first) || /=/.test(first)) return null;
  }
  return parts.length ? parts : null;
}
const prefixOf = (words) => (SUBCOMMANDS.has(words[0]) && /^[a-z][a-z0-9-]*$/.test(words[1] ?? "") ? words.slice(0, 2) : words.slice(0, 1)).join(" ");

/** The rules "always" would add for this call, or null when it may only ever be allowed once. */
export function rulesFor(tool, args = {}) {
  if (CONTROL.has(tool)) return [{ tool }];
  if (!COMMANDS.has(tool)) return null;
  const parts = partsOf(args?.command);
  if (!parts) return null;
  return [...new Set(parts.map(prefixOf))].map((prefix) => ({ tool, prefix }));
}

/** Whether the person's rules cover this call: every part of a command by a rule for the same tool. */
export function covered(rules, tool, args = {}) {
  const mine = (Array.isArray(rules) ? rules : []).filter((r) => r?.tool === tool);
  if (!mine.length) return false;
  if (CONTROL.has(tool)) return true;
  if (!COMMANDS.has(tool)) return false;
  const parts = partsOf(args?.command);
  if (!parts) return false;
  return parts.every((words) => mine.some((r) => typeof r.prefix === "string" && r.prefix.split(" ").every((w, i) => words[i] === w)));
}

/** Rules joined, each once, at most RULES_MOST. */
export const withRules = (rules, more) => {
  const all = [...(Array.isArray(rules) ? rules : []), ...more];
  const seen = new Set();
  return all.filter((r) => { const k = `${r.tool} ${r.prefix ?? ""}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(-RULES_MOST);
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
