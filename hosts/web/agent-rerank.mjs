// Reranking by a granted provider (docs/RAG-ANYTHING.md RA-16; LightRAG's rerank bindings): a search's best candidates
// sent to a rerank model the person granted a key for, and put in the order it gives. Three providers answer a browser
// directly (their preflight allows a page's origin, checked 2026-12-01 from https://hologram-technologies.github.io
// and 2026-12-04 from https://gethologram.ai):
// Cohere (POST api.cohere.com/v2/rerank), Jina (POST api.jina.ai/v1/rerank) and Voyage (POST api.voyageai.com/v1/rerank),
// each with Authorization: Bearer.
//
// A reranker reads the chunks' text, so it is a model given chunks: the extract word decides it (HK-65), as for model
// extraction, never from a private or local holospace, only on the person's yes and within budget. The request goes
// through the vault (HK-23 egress with the holospace's privacy class, HK-24 secret), which alone attaches the key.

export const RERANK = Object.freeze({
  cohere: { host: "api.cohere.com", route: "/v2/rerank", header: "Authorization", prefix: "Bearer ", url: "https://api.cohere.com/v2/rerank", model: "rerank-v3.5", body: (model, q, docs) => ({ model, query: q, documents: docs, top_n: docs.length }), order: (j) => (j.results ?? []).map((r) => [r.index, r.relevance_score]) },
  jina: { host: "api.jina.ai", route: "/v1/rerank", header: "Authorization", prefix: "Bearer ", url: "https://api.jina.ai/v1/rerank", model: "jina-reranker-v2-base-multilingual", body: (model, q, docs) => ({ model, query: q, documents: docs, top_n: docs.length, return_documents: false }), order: (j) => (j.results ?? []).map((r) => [r.index, r.relevance_score]) },
  voyage: { host: "api.voyageai.com", route: "/v1/rerank", header: "Authorization", prefix: "Bearer ", url: "https://api.voyageai.com/v1/rerank", model: "rerank-2.5-lite", body: (model, q, docs) => ({ model, query: q, documents: docs, top_k: docs.length }), order: (j) => (j.data ?? []).map((r) => [r.index, r.relevance_score]) },
});

/**
 * A reranker over the vault: `{ provider, secret, model? }` names the granted provider and the vault's secret. Gives
 * `rerank(question, texts)` → [[index, score]] best first, which throws when the provider does not answer.
 */
export function openReranker({ vault, provider, secret, model = null, privacy = "open" }) {
  const p = RERANK[provider];
  if (!p) throw Object.assign(new Error(`${provider} is not a reranker`), { code: "rerank.provider" });
  return async function rerank(question, texts) {
    const body = new TextEncoder().encode(JSON.stringify(p.body(model ?? p.model, String(question), texts.map((t) => String(t).slice(0, 4000)))));
    const { response } = await vault.send(secret, p.url, { method: "POST", headers: { "content-type": "application/json" }, body }, { principal: "worker", pack: privacy });
    if (!response.ok) throw Object.assign(new Error(`the reranker answered ${response.status}`), { code: "rerank.status" });
    return p.order(await response.json()).filter(([i]) => Number.isInteger(i) && i >= 0 && i < texts.length);
  };
}
