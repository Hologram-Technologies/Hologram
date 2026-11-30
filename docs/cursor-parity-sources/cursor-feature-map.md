# Cursor feature map (sourced)

All pages accessed 2026-11-30 with WebFetch/WebSearch. Page dates or versions are given where the page shows them. Facts come from the page text as returned by the fetch tool. A fact marked "forum" comes from forum.cursor.com, which is a secondary source. Nothing here is filled in from memory.

## 0. Context you need first: Cursor is now "Grok Build"

- cursor.com shows a banner that says "Cursor is now Grok Build". [https://cursor.com/home, accessed 2026-11-30]
- SpaceX acquired Cursor. The post is dated Aug 14, 2026, and says the deal followed an April 2026 partnership with SpaceXAI. [https://cursor.com/blog/joining-spacex, accessed 2026-11-30]
- Old doc URLs now redirect. docs.cursor.com goes to cursor.com/docs (308), and cursor.com/docs goes to docs.grok.com/build (308). Deep links redirect too, for example /docs/tab/overview goes to /build/agents-window/help/ai-features/tab. [https://docs.cursor.com, https://cursor.com/docs, accessed 2026-11-30]
- cursor.com/pricing redirects (308) to grok.com/pricing, and that page does not mention Cursor. [https://cursor.com/pricing, accessed 2026-11-30]
- The products are named as follows. The desktop app is the "Agents Window" (the IDE still exists). The terminal UI is `grok`. The legacy CLI was `cursor-agent`. The help docs still use `.cursor/` paths, `CURSOR_*` environment variables and `@Cursor` handles. [https://docs.grok.com/build, https://docs.grok.com/build/overview, accessed 2026-11-30]
- The GitHub and Slack handles change from `@cursor`/`@Cursor` to `@build`/`@Build` on Dec 7 (2026, inferred), with no reinstall needed. [https://docs.grok.com/build/agents-window/cloud-agent, https://docs.grok.com/build/agents-window/integrations/slack, accessed 2026-11-30]
- Client versions are on the 3.x line. The release notes show 3.19 to 3.31 with no dates. The run-modes page dates 3.5 to May 22, 2026, 3.6 to May 29, 2026, and 3.23 to Oct 1, 2026. [https://cursor.com/docs/release-notes/ide, https://docs.grok.com/build/agents-window/agent/security/run-modes, accessed 2026-11-30]

## 1. Tab completion / next-edit prediction

- Tab suggests code from your recent edits, the surrounding code and linter errors. It can make multi-line edits, add missing imports and make coordinated edits. Press Tab again to jump to the next predicted edit. A portal window offers predicted edits in other files. Cmd/Ctrl+Right accepts one word at a time. You can snooze it or disable it per file type. (No page date.) [https://docs.grok.com/build/agents-window/help/ai-features/tab, accessed 2026-11-30]
- The model is proprietary, trained with reinforcement learning (RL) on real-world scenarios, and not named on the page. [https://cursor.com/tab, accessed 2026-11-30]
- The "Fusion" Tab model (blog dated Jan 13, 2025) cut p50 server latency from 475 ms to 260 ms and grew context from 5,500 to 13,000 tokens. It predicts more than 25% more difficult edits per line and suggests change spans more than 10x longer. It shipped with client 0.45.0. Tab produces more than 1 billion edited characters per day, and the request rate is up about 100x since launch. The first Tab model shipped in March 2024. [https://cursor.com/blog/tab-update, accessed 2026-11-30]
- The online-RL Tab model (blog dated Sep 12, 2025) shows 21% fewer suggestions with a 28% higher accept rate. Tab handles more than 400 million requests per day. Training uses policy-gradient RL, with an example reward of +0.75 for accept, -0.25 for reject and 0 for no suggestion, and an implied threshold of at least 25% accept probability. A rollout-and-collect cycle takes 1.5 to 2 hours, and new models deploy several times a day. [https://cursor.com/blog/tab-rl, accessed 2026-11-30]
- Tab always uses the built-in models: "Tab completion continues using Grok Build's built-in models" even when you bring your own API key (BYOK). [https://docs.grok.com/build/agents-window/help/models-and-usage/api-keys, accessed 2026-11-30]
- Rules apply only to Agent. They do not apply to Tab or to Bugbot. [https://docs.grok.com/build/agents-window/help/customization/rules, accessed 2026-11-30]
- Tab has hooks: `beforeTabFileRead` and `afterTabFileEdit`. [https://docs.grok.com/build/agents-window/hooks, accessed 2026-11-30]
- Not found: a current Tab latency or accept-rate figure from 2026.

## 2. Inline edit (Cmd/Ctrl-K) and terminal Cmd-K

- Release 3.28 says: "Inline edit and the terminal Cmd+K prompt bar are retired." Cmd+K now adds the selection to the current agent chat, the same as Cmd+L. [https://cursor.com/docs/release-notes/ide, accessed 2026-11-30]
- The Agent doc agrees that Cmd/Ctrl+K "used to open inline edit, which has been replaced by this workflow." [https://docs.grok.com/build/agents-window/help/ai-features/agent, accessed 2026-11-30]
- The terminal help says you can still generate commands from natural language, but gives no mechanism. [https://docs.grok.com/build/agents-window/help/ai-features/terminal, accessed 2026-11-30]

## 3. Chat, modes, tools and terminal safety

- Cmd/Ctrl+I opens the Agent panel. Agent searches, edits several files, runs terminal commands and fixes errors. You can queue follow-up messages and reorder them by dragging. A Stop button halts it. [https://docs.grok.com/build/agents-window/help/ai-features/agent, accessed 2026-11-30]
- There are four modes, switched with Shift+Tab:
  - Agent edits files.
  - Ask is read-only.
  - Plan edits only after you approve the plan.
  - Debug uses runtime evidence.
  Each mode starts a fresh context. The doc does not mention a "Manual" mode. [https://docs.grok.com/build/agents-window/help/ai-features/agent, accessed 2026-11-30]
- In Plan mode the plan opens as an editable virtual file, and Build executes it. Plans save to your home directory by default, and "Save to workspace" is optional. [https://docs.grok.com/build/agents-window/help/ai-features/plan-mode, accessed 2026-11-30]
- Subagents handle research, shell and browser work in parallel, each with its own context. You can define custom subagents in `.cursor/agents/*.md`. The Explore subagent uses a faster model. [https://docs.grok.com/build/agents-window/help/ai-features/agent, https://docs.grok.com/build/agents-window/agent/tools/search.md, accessed 2026-11-30]
- Tool names, as seen in hook matchers, are Shell, Read, Write, Grep, Delete, Task and `MCP:<tool>`. Auto-review also mentions ReadFile, Grep, Glob, ListDir and Fetch. [https://docs.grok.com/build/agents-window/hooks, https://docs.grok.com/build/agents-window/agent/security/run-modes, accessed 2026-11-30]
- Composer 2 was RL-trained with these tools: read and edit files, terminal, codebase-wide semantic search and grep. [https://cursor.com/blog/composer, accessed 2026-11-30]
- Other capabilities include image generation and search over past conversations. [https://docs.grok.com/build/agents-window/help/ai-features/agent, accessed 2026-11-30]
- Max tool calls: no documented cap found. Composer 2.5 is described as RL-trained to sustain "hundreds of tool calls". [https://prod.cursor.com/en-US/composer, accessed 2026-11-30]
- Run modes (Settings > Agents) cover shell, MCP and Fetch:
  - **Auto-review** is the default since 3.6 (May 29, 2026). Allowlisted calls run, other shell commands run in the sandbox where possible, and the rest go to a large language model (LLM) classifier.
  - **Allowlist** runs only allowlisted calls, with optional sandboxing.
  - **Run Everything** is the "YOLO" equivalent.
  - "Ask Every Time" was deprecated in 3.5 (May 22, 2026).
  - Auto-review "is not a security boundary".
  [https://docs.grok.com/build/agents-window/agent/security/run-modes, accessed 2026-11-30]
- The classifier runs on Gemini 3.5 Flash Lite, with Claude 4.5 Haiku as fallback. Its guidance lives in `permissions.json` (`autoRun.allow_instructions` and `block_instructions`, at `~/.cursor/` or `<project>/.cursor/`). A team dashboard config overrides it. [https://docs.grok.com/build/agents-window/agent/security/run-modes, accessed 2026-11-30]
- How the sandbox works on each platform:
  - **macOS** (v2.0+) uses Seatbelt via `sandbox-exec`.
  - **Linux** needs kernel 6.2+ with Landlock v3 and unprivileged user namespaces, and uses Landlock plus seccomp. Bubblewrap is the fallback. If the requirements are not met, it asks for approval instead.
  - **Windows** is not covered.
  [https://docs.grok.com/build/agents-window/agent/security/run-modes, accessed 2026-11-30]
- Sandbox defaults:
  - Read and write inside the workspace.
  - Protected paths: `.git/config`, `.git/hooks`, `.vscode` and `.cursorignore`.
  - Network is blocked unless opened. Network modes are "sandbox.json Only", "sandbox.json + Defaults" (the default, which adds package registries) and "Allow All".
  - Read access defaults to System. A Workspace option arrived in 3.23 (Oct 1, 2026).
  - Configuration lives in `~/.cursor/sandbox.json` or `.cursor/sandbox.json`.
  - Extra protections: browser, file deletion and external files.
  - Run modes do not apply to Cloud Agents.
  [https://docs.grok.com/build/agents-window/agent/security/run-modes, accessed 2026-11-30]
- History: in Cursor 2.0 (Oct 29, 2025) the sandboxed terminal became GA on macOS, with read/write access to the workspace and no internet. [https://cursor.com/changelog/2-0, accessed 2026-11-30]

## 4. Background / Cloud Agents

- Cloud Agents were formerly called Background Agents. Each runs in an isolated VM with a full desktop, works on its own branch and pushes changes. Multi-repo is supported. [https://docs.grok.com/build/agents-window/cloud-agent, https://docs.grok.com/build/agents-window/help/ai-features/cloud-agents, accessed 2026-11-30]
- The VMs run on Cursor/Grok Build's AWS infrastructure (no region named). Artifacts upload to an S3 bucket in us-east-1. Egress clusters are named us3p, us4p and us5p. Commits are signed with an HSM-backed Ed25519 key as `Cursor Agent <cursoragent@cursor.com>`. [https://docs.grok.com/build/agents-window/cloud-agent/security-network, accessed 2026-11-30]
- The OS is isolated Ubuntu. The default VM profile has "limited memory and CPU" (no figures given). Enterprise can ask for more. [https://docs.grok.com/build/agents-window/cloud-agent/setup, accessed 2026-11-30]
- You can launch agents from the desktop (Cloud dropdown), the web (cursor.com/agents), the iOS app, Android (as a PWA), Slack `@Cursor`, GitHub `@cursor`, Bitbucket `@build`, Linear `@Cursor`, Teams, Jira, the API, Automations (cron, GitHub, Slack, Linear, PagerDuty, webhooks) and "Move to Cloud". [https://docs.grok.com/build/agents-window/cloud-agent, https://docs.grok.com/build/agents-window/help/ai-features/cloud-agents, accessed 2026-11-30]
- `.cursor/environment.json` has these fields:
  - `install` runs at Build time and must be idempotent.
  - `start` launches long-lived processes such as Docker.
  - `terminals` run in a shared tmux session.
  - `snapshot` takes a snapshot ID.
  - `build.dockerfile` and `build.context`.
  - `repositoryDependencies`.
  A Build captures disk state only. Resolution order is personal saved environment, then team saved environment, then the repo's environment.json. [https://docs.grok.com/build/agents-window/cloud-agent/setup, accessed 2026-11-30]
- Secrets come in three kinds: environment variable, runtime secret (redacted as [REDACTED]) and build secret. OIDC federation works with AWS, GCP and Azure. AWS STS credentials last 1 hour. [https://docs.grok.com/build/agents-window/cloud-agent/setup, https://docs.grok.com/build/agents-window/cloud-agent/security-network, accessed 2026-11-30]
- Network egress modes are "Allow all" (the default), "Default + allowlist" and "Allowlist only". Enterprise can lock the policy. Tailscale works in userspace mode. [https://docs.grok.com/build/agents-window/cloud-agent/security-network, https://docs.grok.com/build/agents-window/cloud-agent/setup, accessed 2026-11-30]
- Retention:
  - Conversation history is kept indefinitely by default. Enterprise can choose 90 days.
  - Environment snapshots expire after 30 days of inactivity.
  - Code sits on the VM disk while the agent is accessible.
  - Cloud Agents require Privacy Mode; legacy Privacy Mode is not supported.
  - The cloud agent auto-runs all terminal commands, and the doc flags the risk of exfiltration through prompt injection.
  [https://docs.grok.com/build/agents-window/cloud-agent/security-network, accessed 2026-11-30]
- "Cloud Agents are the only feature that requires Grok Build to store code" (encrypted repository copies). [https://docs.grok.com/build/agents-window/enterprise/privacy-and-data-governance, accessed 2026-11-30]
- Self-hosted machines run tool execution on your own hardware, while the agent loop still runs in Cursor's cloud. [https://docs.grok.com/build/agents-window/help/security-and-privacy/privacy, accessed 2026-11-30]
- Pricing uses plan usage at the model's rate, and a spend limit is required on first use. Legacy plans always use Max Mode (+20%). Free and Plus plans exclude Cloud Agents. Web attachments are limited to 4 MB for documents and images and 15 MB for video. [https://docs.grok.com/build/agents-window/help/ai-features/cloud-agents, https://docs.grok.com/build/agents-window/cloud-agent, accessed 2026-11-30]
- Cursor 2.0 claimed 99.9% reliability for cloud agents (Oct 29, 2025). [https://cursor.com/changelog/2-0, accessed 2026-11-30]
- Oct 16, 2026 changelog: environments support up to 300 repos and load 5x faster. An Environments API is in beta. [https://cursor.com/changelog, accessed 2026-11-30]

## 5. Bugbot (PR review)

- Bugbot reviews PR diffs for bugs, security issues and quality problems, and leaves inline comments. It works with GitHub, GitLab, Bitbucket, Azure DevOps and Origin. It runs on PR create or update, or manually with `cursor review` or `bugbot run`. [https://docs.grok.com/build/agents-window/help/ai-features/bugbot, accessed 2026-11-30]
- Rules live in `.cursor/BUGBOT.md`. The root file is always read, plus files found walking upward from changed files. There are also org rules. Limits are 30,000 characters per file and 100,000 per review. `.cursor/rules` does not apply. "Automatically Learn Rules" runs on merge or close. `verbose=true` gives debugging output. [https://docs.grok.com/build/agents-window/help/ai-features/bugbot, accessed 2026-11-30]
- Billing is usage-based and averages $1.00 to $1.50 per run. It is moving from per-seat to usage billing, and existing customers switch at the first renewal after June 8, 2026. Effort levels are Low, Default, High and Smart. [https://docs.grok.com/build/agents-window/help/account-and-billing/bugbot-usage-based-billing, accessed 2026-11-30]
- The product page claims "70%+ of flags get resolved before merge". It uses a mix of frontier and in-house models, and offers fixes in the editor or through a Background Agent. [https://cursor.com/bugbot, accessed 2026-11-30]

## 6. Codebase indexing and search (sources conflict)

- From the blog dated Jan 27, 2026:
  - Merkle tree of file and folder SHA-256 hashes. A 50k-file workspace is about 3.2 MB of names and hashes.
  - Syntactic chunks are embedded asynchronously, and embeddings are cached by chunk content.
  - The server stores the Merkle tree as "content proofs" tied to "encrypted path" values.
  - A simhash enables index reuse across teammates' clones, which average 92% similarity. Results are filtered by proof of access.
  - Time to first query fell from a median of 7.87 s to 525 ms, a p90 of 2.82 min to 1.87 s, and a p99 of 4.03 h to 21 s.
  - Semantic search becomes usable at 80% indexed.
  [https://cursor.com/blog/secure-codebase-indexing, accessed 2026-11-30]
- From the blog dated Nov 6, 2025: a custom embedding model is trained from agent-session rankings. Accuracy rose 12.5% on average (6.5% to 23.5% depending on the model). Code retention rose 0.3%, or 2.6% on repos over 1,000 files. Dissatisfied follow-ups were 2.2% higher without it. Grep and semantic search work best together. [https://cursor.com/blog/semsearch, accessed 2026-11-30]
- From the blog dated Mar 23, 2026: a local sparse n-gram regex index (Instant Grep) is anchored to a git commit with an overlay for local changes, and is built and queried on the user's machine. The post also says "Semantic indexes are managed and queried on the server." [https://cursor.com/blog/fast-regex-search, accessed 2026-11-30]
- The current docs (no date) contradict the blogs: Grok Build "does not upload file paths or code to build the search index" and "does not store embeddings of your codebase for search". Instant Grep is local, and semantic search is not mentioned. [https://docs.grok.com/build/agents-window/agent/tools/search.md, accessed 2026-11-30]
- Forum posts from Cursor staff (secondary, found via search) say semantic search was dropped because models are good at grep, and that embeddings are no longer computed or stored. Users tie the change to v3.12 or later. [https://forum.cursor.com/t/what-do-you-think-about-cursor-removing-the-codebase-indexing-settings/165899, accessed 2026-11-30 via search snippet]
- The 3.27 release notes still mention semantic search matching legacy-encoded files. The current state is therefore unresolved; treat semantic search as likely deprecated. [https://cursor.com/docs/release-notes/ide, accessed 2026-11-30]
- Ignore files:
  - `.cursorignore` blocks files from Agent.
  - `.gitignore` is respected.
  - `.env`, `.git/` and lock files are ignored by default.
  - "Terminal commands and MCP tools run outside of Grok Build's file access controls."
  - `.cursorindexingignore` is not in the current docs (it appears only in third-party pages).
  - cursor.com/help/customization/indexing.md returned 404.
  [https://docs.grok.com/build/agents-window/help/customization/ignore-files, accessed 2026-11-30]
- Not found: index update latency, and a current path-obfuscation method beyond "encrypted path".

## 7. @-context

- The current doc lists these @-mentions: files and folders, terminals, past chats, git diffs (working state or branch vs main) and the browser. [https://docs.grok.com/build/agents-window/help/customization/context, accessed 2026-11-30]
- The doc does not list @code, @docs, @web, @PR or commits, @linter errors or @rules. `@Web` is named elsewhere as a data-residency exception, so it likely still exists. [https://docs.grok.com/build/agents-window/enterprise/privacy-and-data-governance, accessed 2026-11-30]
- The 3.26 release notes say the chat @, # and + menus were cleaned up. [https://cursor.com/docs/release-notes/ide, accessed 2026-11-30]

## 8. Rules

- Project rules live in `.cursor/rules/*.mdc` with frontmatter fields `description`, `globs` and `alwaysApply`. There are four application types: Always, Intelligently, Specific Files and Manually. [https://docs.grok.com/build/agents-window/rules, accessed 2026-11-30]
- User rules are synced through your account, plus `~/.cursor/rules` locally. Team rules live in the dashboard and can be enforced, with glob patterns optional. `AGENTS.md` can sit at the root or be nested. `CLAUDE.md` is also read. Legacy `.cursorrules` is deprecated. [https://docs.grok.com/build/agents-window/help/customization/rules, https://docs.grok.com/build/agents-window/rules, accessed 2026-11-30]
- Precedence is Team > Project > User. Keep each rule under 500 lines. `/create-rule` generates a rule. Remote rules come through plugins and marketplaces. The TUI reads `.grok/rules`, `.cursor/rules` and `.claude/rules`. [https://docs.grok.com/build/agents-window/rules, accessed 2026-11-30]

## 9. Memories

- The old URL cursor.com/docs/context/memories redirects to the rules page, and the current docs never mention memories. They appear removed; no deprecation notice was found. [https://cursor.com/docs/context/memories, https://docs.grok.com/build/agents-window/rules, accessed 2026-11-30]
- Related: the Bugbot "learned rules" and `@cursor remember`. [https://docs.grok.com/build/agents-window/help/ai-features/bugbot, accessed 2026-11-30]

## 10. MCP client

- Transports are stdio, SSE and Streamable HTTP. Supported features are Tools, Prompts, Resources, Roots, Elicitation and Apps (interactive UI). [https://docs.grok.com/build/agents-window/mcp, accessed 2026-11-30]
- OAuth uses the authorization-code flow with PKCE, RFC 9728 discovery, RFC 8707 resource indicators, dynamic client registration or a static `auth` object, and refresh tokens. The desktop callback is `http://localhost:8787/callback`. [https://docs.grok.com/build/agents-window/mcp, accessed 2026-11-30]
- Config files are `.cursor/mcp.json` and `~/.cursor/mcp.json`, merged with the project file winning. Fields include `type`, `command`, `args`, `env`, `envFile`, `url`, `headers` and `auth`. Values can use `${env:NAME}`, `${workspaceFolder}` and similar interpolation. MCP tools return images as base64. [https://docs.grok.com/build/agents-window/mcp, https://docs.grok.com/build/agents-window/help/customization/mcp, accessed 2026-11-30]
- MCP tools need approval by default or go through Auto-review. Admins get a command and URL allowlist, per-tool auto-run lists, per-server network sandbox modes (not on Windows) and team servers. [https://docs.grok.com/build/agents-window/mcp, accessed 2026-11-30]
- No tool-count limit is stated. Release 3.30 says the agent now finds MCP tools by their description. [https://cursor.com/docs/release-notes/ide, accessed 2026-11-30]

## 11. Models, Auto, Max mode and BYOK

- The models named on the home page are Grok 4.7, GPT-5.6 Sol, Fable 5.2, Opus 5.5, Gemini 3.1 Pro and Composer 2.5, plus Auto. [https://cursor.com/home, accessed 2026-11-30]
- The included-model pool (per million tokens, input/output) covers:
  - Composer 2.5: $0.5/$2.5, or $3/$15 for Fast.
  - Grok 4.5/4.6/4.7: $2/$6.
  - Grok 4.7 500k: $4/$12.
  Third-party models are billed at list price, for example Claude Opus 5.5 at $4/$20, Fable 5.2 at $8/$40 and Gemini 3.1 Pro at $2/$12. [https://docs.grok.com/build/agents-window/models-and-pricing, accessed 2026-11-30]
- The new plans are Free, Plus ($8, first-party models only), Premium ($30, 4x Plus), Super ($100, 15x) and Ultra ($200, 50x), with a weekly pool. Teams pay a Token Rate of $0.25 per million tokens on third-party models. Legacy plans (Hobby, Pro, Pro+, Ultra) are grandfathered. [https://grok.com/pricing, https://docs.grok.com/build/agents-window/models-and-pricing, accessed 2026-11-30]
- Composer history:
  - Composer 1 (Oct 29, 2025): mixture-of-experts, MXFP8 training, "4x faster than similar models".
  - Composer 2 (technical report Mar 27, 2026): built on Kimi K2.5; scores 61.7% Terminal-Bench 2.0 and 73.7% SWE-Bench Multilingual.
  - Composer 2.5 (May 18, 2026): scores 69.3% Terminal-Bench 2.0, 79.8% SWE-Bench Multilingual and 63.2% CursorBench v3.1.
  [https://cursor.com/blog/composer, https://prod.cursor.com/en-US/composer, accessed 2026-11-30]
- Auto is now the "Grok Build Router". Its modes are Cost (the old Auto), Balance (default for new users) and Intelligence (claimed about 20 to 30% better than Cost). An ML classifier routes each request. Balance and Intelligence are Teams/Enterprise only. The pool includes Claude Opus 5, Grok 4.6 and Claude Fable 5. The SDK id is `auto-smart`. [https://docs.grok.com/build/agents-window/help/models-and-usage/cursor-router, https://docs.grok.com/build/agents-window/help/models-and-usage/available-models, accessed 2026-11-30]
- Max Mode is legacy request-based plans only. It extends the context window and is billed at the API rate +20%. No context sizes are given. [https://docs.grok.com/build/agents-window/help/ai-features/max-mode, accessed 2026-11-30]
- BYOK providers are OpenAI (non-reasoning chat models only), Anthropic, Google, Azure OpenAI and AWS Bedrock.
  - Keys work for chat models only, and Tab always uses the built-in models.
  - "Requests are routed through Grok Build's servers for final prompt building." The key is sent with each request and not stored.
  - Zero data retention (ZDR) does not apply to BYOK.
  - The Teams Token Rate still applies.
  [https://docs.grok.com/build/agents-window/help/models-and-usage/api-keys, accessed 2026-11-30]
- No page addresses whether Apply uses BYOK. Context windows: Grok 4.7 has 256k by default and up to 500k. Others are not stated on the fetched pages.

## 12. CLI / terminal agent

- Cursor CLI (blog Aug 7, 2025) installs with `curl https://cursor.com/install -fsSL | bash` and starts with `agent chat "..."`. It was beta and runs headless anywhere. [https://cursor.com/blog/cli, accessed 2026-11-30]
- The current tool is `grok`, installed from x.ai. Headless use is `grok -p "..."` with `--output-format streaming-json`. It speaks ACP (Agent Client Protocol) and authenticates with `XAI_API_KEY` in CI. It supports plugins, skills, MCP and an Agent Dashboard. Config lives in `~/.grok/config.toml`, and `cursor-agent` is not mentioned. [https://docs.grok.com/build/overview, accessed 2026-11-30]
- The home page demo still shows the `cursor-agent` command. [https://cursor.com/home, accessed 2026-11-30]
- Legacy `cursor-agent` reads `~/.cursor/sandbox.json`. [https://docs.grok.com/build/agents-window/agent/security/run-modes, accessed 2026-11-30]

## 13. Checkpoints, undo, diffs, Apply and review

- "Restore Checkpoint" reverts files after a chosen message but keeps the messages. Forking the chat shortens the conversation. Edits apply live and you review them in a diff view, where you can reject changes. [https://docs.grok.com/build/agents-window/help/ai-features/agent, accessed 2026-11-30]
- Resubmitting an edited message can revert files (3.19). Apply is blocked for very large cloud diffs (3.23). The Review Changes and Agent Review tabs were also changed (3.24 and 3.25). [https://cursor.com/docs/release-notes/ide, accessed 2026-11-30]
- No current doc describes the Apply model.

## 14. Privacy mode and what runs server-side

- With Privacy Mode on, there is no training, and ZDR agreements cover all providers. Providers may still store abuse-flagged prompts. File contents are cached temporarily on Cursor's servers, encrypted with client-generated keys that exist only for the duration of the request. With BYOK, "Requests still go through Cursor's backend, where final prompt building happens." (Page updated Sep 3, 2026.) [https://cursor.com/data-use, accessed 2026-11-30]
- Exception: Anthropic stores inputs and outputs for Claude Fable 5, 5.1 and 5.2 for harm review. These models need admin approval, and guardrail hits route to Opus. [https://docs.grok.com/build/agents-window/enterprise/privacy-and-data-governance, accessed 2026-11-30]
- Privacy Mode is on by default for Teams and Enterprise and can be enforced. The DPA covers Teams and Enterprise only. [https://docs.grok.com/build/agents-window/help/security-and-privacy/privacy, accessed 2026-11-30]
- The security page (updated Aug 25, 2026) lists SOC 2 Type II, ISO 27001:2022, ISO 42001:2023 and AIUC-1. It says there is no infrastructure in China, pen-testing is at least annual and the security page itself does not claim ZDR. [https://cursor.com/security, accessed 2026-11-30]
- Encryption is TLS 1.2+ in transit and AES-256 at rest. CMEK covers Cloud Agent data. US-only data residency is Enterprise only, adds a 10% price uplift and does not cover BYOK, MCP, @Web or SSO. [https://docs.grok.com/build/agents-window/enterprise/privacy-and-data-governance, accessed 2026-11-30]
- There is no on-prem or VPC deployment. [https://cursor.com/enterprise, accessed 2026-11-30]

## 15. Enterprise controls

- SSO uses SAML 2.0 with Okta, Entra ID and Google Workspace. Verifying a domain makes SSO mandatory. It is free on Teams and Enterprise. [https://docs.grok.com/build/agents-window/account/teams/sso, accessed 2026-11-30]
- The enterprise overview also lists SCIM, organization groups and OIDC. MDM policies include `AllowedTeamId`. Audit logs can be exported over OpenTelemetry. [https://docs.grok.com/build/agents-window/enterprise, accessed 2026-11-30]
- Audit logs are Enterprise only and do not include prompts or code.
  - The API endpoints are `GET /teams/audit-logs` and `/organizations/audit-logs`.
  - Queries default to 7 days, with a maximum of 30 days and 500 events per page.
  - Logs can stream to SIEM tools: Splunk, Sumo, webhooks or S3.
  - OpenTelemetry usage export is optional and can include content.
  [https://docs.grok.com/build/agents-window/enterprise/compliance-and-monitoring, accessed 2026-11-30]
- Admin controls include Model Access Control, Run Mode, a repository blocklist, MCP configuration and allowlists, the AI code tracking API, pooled usage and self-hosted pools. [https://docs.grok.com/build/agents-window/help/account-and-billing/enterprise, https://cursor.com/enterprise, accessed 2026-11-30]
- Hooks:
  - `hooks.json` files come in four levels: enterprise (MDM paths), team (dashboard, synced about every 30 minutes), project and user.
  - About 21 events exist, including preToolUse, beforeShellExecution, beforeMCPExecution, beforeReadFile, afterFileEdit, stop and the Tab hooks.
  - Exit code 2 blocks. `failClosed` makes a failed hook block. Prompt-based LLM hooks are available. `loop_limit` defaults to 5.
  [https://docs.grok.com/build/agents-window/hooks, accessed 2026-11-30]
- Customer claims: 64% of the Fortune 500, 50,000+ enterprises and 100M+ enterprise lines of code per day. [https://cursor.com/enterprise, accessed 2026-11-30]

## 16. Extensions

- Extensions come from Open VSX through Cursor's own proxy `marketplace.cursorapi.com`, with malware and supply-chain scanning. Microsoft-only extensions are unavailable; some are replaced by Anysphere builds. Publisher verification badges exist. Admins can set an install cooldown, an allowed-extensions list and signature verification. [https://docs.grok.com/build/agents-window/help/customization/extensions, accessed 2026-11-30]
- On Oct 29, 2026 a malicious "Anthropic.claude-code" extension (2.1.312/313) was found in the marketplace. A separate security-incident update was posted Nov 13, 2026. These are titles only; the posts were not read. [https://cursor.com/blog, accessed 2026-11-30]

## 17. Other features

- Parallel agents:
  - Cursor 2.0 ran up to 8 agents per prompt in worktrees or on remote machines.
  - 3.0 (Apr 2, 2026) added the Agents Window, `/worktree` and `/best-of-n`, deprecated the old Editor worktree UI and removed cloud agents from the Editor.
  - `/multitask` and "Build in Parallel" are current.
  [https://cursor.com/changelog/2-0, https://cursor.com/changelog/3-0, https://docs.grok.com/build/agents-window/help/ai-features/multi-agent, accessed 2026-11-30]
- The browser tool navigates, clicks, fills forms, takes screenshots and reads pages. It is on by default since 3.20, has per-workspace sessions (3.21) and Design Mode (3.0). [https://docs.grok.com/build/agents-window/help/ai-features/browser, https://cursor.com/docs/release-notes/ide, https://cursor.com/changelog/3-0, accessed 2026-11-30]
- Skills live in `.cursor/skills/*/SKILL.md` and `.agents/skills`, and are also read from `.claude/skills` and `.codex/skills`. You invoke them as `/name`. `/create-skill` and `/migrate-to-skills` convert rules and commands into skills. Teams can share skills through a marketplace. [https://docs.grok.com/build/agents-window/help/customization/skills, accessed 2026-11-30]
- Voice: Voice Mode in 2.0 was dictation. Voice Chat with Agents (Nov 6, 2026) is realtime and runs on Grok Voice, with ZDR under Privacy Mode. [https://cursor.com/changelog/2-0, https://cursor.com/changelog, accessed 2026-11-30]
- Slack offers `@Cursor` with options for repo, branch, model, env, autopr, pool and channel defaults. Agents run under a team service account. Linear is a cloud-agent launch surface. [https://docs.grok.com/build/agents-window/integrations/slack, https://docs.grok.com/build/agents-window/cloud-agent, accessed 2026-11-30]
- Recent additions:
  - Agent SDK (Oct 20, 2026).
  - Build Live Apps with hosting and Postgres (Nov 5, 2026).
  - Cloud Agent Canvases (Oct 16, 2026).
  - Origin app marketplace (Oct 13, 2026).
  - Projects, multiplayer since Nov 10, 2026.
  - Automations.
  - JetBrains via ACP.
  [https://cursor.com/changelog, https://cursor.com/blog, accessed 2026-11-30]
- The only notebook item found is a 3.26 fix. [https://cursor.com/docs/release-notes/ide, accessed 2026-11-30]

## Gaps and failures

- cursor.com/pricing, docs.cursor.com and cursor.com/docs all redirect to Grok pages. No Cursor-branded pricing page exists any more.
- cursor.com/help/customization/indexing.md returned 404.
- Not verified:
  - A current Tab latency or accept rate (2026).
  - Whether semantic search and server-side embeddings are still live; the sources conflict.
  - `.cursorindexingignore`.
  - Path-obfuscation details.
  - Index update latency.
  - Max tool calls.
  - Whether Apply uses BYOK.
  - The full @-mention list.
  - Memories (it appears removed).
  - Cloud VM CPU and RAM figures.
  - Windows sandbox support.
- The blog posts on the security incident and the malicious extension were not read.
