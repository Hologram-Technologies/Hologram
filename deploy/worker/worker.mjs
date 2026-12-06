// gethologram.ai/mcp (docs/AGENTS-MCP.md 8f), all on Cloudflare. This Worker runs only on the route gethologram.ai/mcp*;
// every other path is GitHub Pages, as before. It decides nothing about Hologram: each agent's Hologram is a tab in
// its own container (deploy/mcp/Dockerfile, hologram-mcp), and every decision, key and proof is that tab's. The
// Worker only finds the agent's container by its token, and keeps the agent's browser profile in R2 while the
// container sleeps, since a container's disk does not outlive it.
//
// An agent is known by a token: 32 random bytes the Worker makes when it calls `account` with {"action":"create"} and
// no token, shown to it once. Only the token's SHA-256 is used: as the name of its container and of its profile in R2.
// With no token, an agent can discover, list and read (in a shared container, the lobby) and make its account.
import { Container, getContainer } from "@cloudflare/containers";
import { PROFILE, restoreIfMissing, route } from "./route.mjs";

const PORT = 8787;

/** One agent's Hologram: hologram-mcp in a container, its tab's profile restored from R2 when it wakes. */
export class HologramAgent extends Container {
  defaultPort = PORT;
  sleepAfter = "10m";
  enableInternet = true; // the tab opens agent.html from gethologram.ai, and the agent's network calls are its own
  envVars = {
    HOLOGRAM_INTERNAL: "1",
    HOLOGRAM_DATA: "/data",
    HOLOGRAM_SITE: "https://gethologram.ai",
    HOLOGRAM_BASE: "https://gethologram.ai/mcp",
    HOLOGRAM_CHROMIUM_ARGS: "--disable-dev-shm-usage",
    PORT: String(PORT),
  };

  /**
   * The agent's profile, put back when the container does not hold it: asked of the container itself (HEAD), never of
   * a flag kept beside it, since a container can end and start again without this object hearing of it. A container
   * that holds the profile answers 200 and is left alone; one that does not is given the copy kept in R2, if any (an
   * account being made has none yet).
   */
  async ready(hash) {
    if (!hash) return;
    this.restoring ??= (async () => {
      await this.startAndWaitForPorts(PORT);
      await restoreIfMissing(hash, (request) => this.containerFetch(request, PORT), this.env.PROFILES);
    })().finally(() => { this.restoring = null; });
    return this.restoring;
  }

  /** The agent's profile, kept in R2: after its account is made, and before its container sleeps. Only one it holds. */
  async save() {
    const hash = await this.ctx.storage.get("hash");
    if (!hash) return;
    const out = await this.containerFetch(new Request(`http://container/_hologram/profile/${hash}`), PORT);
    if (out.status === 404) return;
    if (!out.ok) { console.error(`hologram: the profile of ${hash.slice(0, 12)} was not saved (${out.status})`); return; }
    await this.env.PROFILES.put(PROFILE(hash), await out.arrayBuffer());
  }

  async fetch(request) {
    const hash = request.headers.get("x-hologram-agent");
    if (hash) await this.ctx.storage.put("hash", hash);
    await this.ready(hash);
    const answer = await this.containerFetch(request, PORT);
    if (hash && request.headers.has("x-hologram-issue") && answer.ok) {
      // A new account: kept at once, so an agent that never calls again still has it.
      const body = await answer.arrayBuffer();
      await this.save();
      return new Response(body, answer);
    }
    return answer;
  }

  async onActivityExpired() {
    try { await this.save(); } catch (e) { console.error(`hologram: save before sleep: ${e.message}`); }
    await this.stop();
  }

}

export default {
  fetch: (request, env) => route(request, env, (name) => getContainer(env.HOLOGRAM_AGENT, name)),
};
