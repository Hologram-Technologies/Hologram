// Web search for @Web (docs/CURSOR-PARITY.md 1.4; HK-23 egress, HK-24 secret, HK-26 context, HK-31 taint): a question
// sent to a search provider the person granted a key for, and its results put in the pack as fetched content.
//
// Two providers answer a browser directly (their preflight allows any page's origin, checked 2026-12-01): Tavily
// (POST api.tavily.com/search, Authorization: Bearer) and Exa (POST api.exa.ai/search, x-api-key). The key is the
// vault's (agent-vault.mjs): sealed in the secret worker, opened only inside a send the egress and secret words allow,
// to that host only; this module never sees it. What comes back is untrusted: it enters as remote content, the
// context word admits it only as untrusted, and the session that reads it is tainted.

export const SEARCH = Object.freeze({
  tavily: { host: "api.tavily.com", route: "/search", header: "Authorization", prefix: "Bearer ", url: "https://api.tavily.com/search", body: (q, n) => ({ query: q, max_results: n, search_depth: "basic" }), results: (j) => (j.results ?? []).map((r) => ({ title: r.title, url: r.url, text: r.content ?? "" })) },
  exa: { host: "api.exa.ai", route: "/search", header: "x-api-key", prefix: "", url: "https://api.exa.ai/search", body: (q, n) => ({ query: q, numResults: n, contents: { text: { maxCharacters: 1500 } } }), results: (j) => (j.results ?? []).map((r) => ({ title: r.title, url: r.url, text: r.text ?? r.summary ?? "" })) },
});

/**
 * Search `query` with the provider the settings name (`web.search`: { provider, secret }), through the vault. Gives a
 * pack item { name, text, origin: "remote", fetch }: fetch "allowed" when the search answered, else "refused" (the
 * context word then refuses it). The results are titles, addresses and short texts, at most `n`.
 */
export async function searchItem(query, { vault, web = {}, privacy = "open", n = 5 }) {
  const name = `@web search: ${String(query).slice(0, 80)}`;
  const s = web.search;
  const p = s ? SEARCH[s.provider] : null;
  if (!p || !vault || privacy === "local") return { name, text: "", origin: "remote", fetch: "refused", why: !p ? "no search provider is granted" : privacy === "local" ? "a local holospace searches nothing" : "no vault" };
  try {
    const { response } = await vault.send(s.secret, p.url, { method: "POST", headers: { "content-type": "application/json" }, body: new TextEncoder().encode(JSON.stringify(p.body(String(query), n))) }, { principal: "worker", pack: "none" });
    if (!response.ok) return { name, text: "", origin: "remote", fetch: "refused", why: `status ${response.status}` };
    const results = p.results(await response.json()).slice(0, n);
    const text = results.map((r, i) => `${i + 1}. ${r.title ?? ""}\n${r.url ?? ""}\n${String(r.text).slice(0, 1500)}`).join("\n\n");
    return { name, text, origin: "remote", fetch: "allowed" };
  } catch (error) {
    return { name, text: "", origin: "remote", fetch: "refused", why: String(error?.code ?? error?.message ?? error) };
  }
}
