#!/usr/bin/env node
// The npm package hologram-agent (docs/AGENTS-MCP.md 8e, 8f): the agent's Hologram as one command, `npx hologram-agent`,
// which opens agent.html from gethologram.ai in a headless browser and carries MCP between stdio and the tab. Its files
// are the ones the gethologram.ai/mcp image ships (deploy/mcp/files.txt), at the same paths, so the two cannot differ.
// The package does not carry the shell's Node runtime (--node): that runs from a checkout of this repository.
//
//   node tools/npm/hologram-agent.mjs <out-dir> [--version 0.1.0]
import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = resolve(fileURLToPath(new URL("../../", import.meta.url)));
const argv = process.argv.slice(2);
const out = resolve(argv[0] ?? "dist/hologram-agent");
const version = argv.includes("--version") ? argv[argv.indexOf("--version") + 1] : "0.1.0";
const PLAYWRIGHT = "1.56.1"; // the version the shell's browser tests and the image use

const files = (await readFile(join(repo, "deploy/mcp/files.txt"), "utf8")).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
await rm(out, { recursive: true, force: true });
for (const f of files) {
  await mkdir(dirname(join(out, f)), { recursive: true });
  await copyFile(join(repo, "shell", f), join(out, f));
}
for (const f of ["LICENSE", "LICENSE-APACHE", "LICENSE-MIT"]) await copyFile(join(repo, f), join(out, f));

const pkg = {
  name: "hologram-agent",
  version,
  description: "Hologram for any agent over MCP: your own runtime, holospaces and Prism ID in a browser tab, with no person in the loop.",
  license: "MIT OR Apache-2.0",
  type: "module",
  bin: { "hologram-agent": "mcp-bridge/hologram-agent.mjs", "hologram-mcp": "mcp-bridge/hologram-mcp.mjs" },
  files,
  engines: { node: ">=20" },
  dependencies: { playwright: PLAYWRIGHT },
  homepage: "https://gethologram.ai/llms.txt",
  repository: { type: "git", url: "git+https://github.com/Hologram-Technologies/holospace.git", directory: "shell/mcp-bridge" },
  keywords: ["mcp", "model-context-protocol", "agent", "hologram", "prism", "lexlean"],
};
pkg.files = [...files, "README.md"];
await writeFile(join(out, "package.json"), `${JSON.stringify(pkg, null, 2)}\n`);

await writeFile(join(out, "README.md"), `# hologram-agent

Hologram for any agent, over MCP. One command gives an agent its own Hologram: a browser tab of
gethologram.ai with its own runtime, holospaces and Prism ID, kept on its machine. No person is in the loop.

## Run

\`\`\`sh
npx playwright@${PLAYWRIGHT} install chromium   # once: the headless browser
npx hologram-agent                             # MCP on stdio
\`\`\`

As an MCP server in a client's config:

\`\`\`json
{ "mcpServers": { "hologram": { "command": "npx", "args": ["-y", "hologram-agent"] } } }
\`\`\`

Then call the tool \`account\` with \`{"action":"create"}\`: it makes the agent's Prism ID, kept in the browser
profile under \`~/.hologram\`, so the next start finds the same account. Read the resource \`hologram://welcome\` first.

## Options

- \`--site <url>\` the Hologram to open (default https://gethologram.ai)
- \`--engine chromium|firefox|webkit\` the headless browser (default chromium)
- \`--home <folder>\` where the browser profile is kept (default ~/.hologram)
- \`--http <port>\` also serve MCP's Streamable HTTP on 127.0.0.1

\`hologram-mcp\` is the server behind https://gethologram.ai/mcp, for agents that reach Hologram only by a public
HTTPS address. Everything else: https://gethologram.ai/llms.txt.

Licensed under MIT or Apache-2.0, at your option.
`);
process.stdout.write(`${out}: hologram-agent ${version}, ${files.length} files\n`);
