// The catalogues the hub reads by itself, each turned into claims (HK-115). A catalogue here is three things: what it
// is (a source object), where its listing is read one page at a time, and how one page of its answer becomes claims.
// Nothing else differs between them, so a new catalogue is one more entry, and one a person adds is the same three
// things signed by its owner.
//
// Each was read keylessly on 2026-12-12 with a plain User-Agent: ModelScope's open API answers 50 models a page and
// reported 306,580; OpenCSG's answers 100 a page and reported 196,852. Neither page names file hashes, so their claims
// say only that a model is listed there (no path): the index shows such a model as listed, never as checked, until a
// reader or witness reads its bytes.

const named = (id) => typeof id === "string" && /^[^/\s]+\/[^/\s]+$/.test(id);

export const CATALOGUES = {
  modelscope: {
    source: { name: "ModelScope", kind: "catalogue", address: "https://www.modelscope.cn/openapi/v1/models", hash: "sha256" },
    perPage: 50,
    page: (n) => `https://www.modelscope.cn/openapi/v1/models?page_number=${n}&page_size=50`,
    // { success, data: { models: [{ id, last_modified, ... }], total_count } }
    read(body) {
      if (body?.success !== true || !Array.isArray(body.data?.models)) return null;
      return {
        total: Number.isSafeInteger(body.data.total_count) ? body.data.total_count : null,
        claims: body.data.models.filter((m) => named(m.id) && m.private !== true && m.gated !== true)
          .map((m) => ({ model: m.id, at: `https://www.modelscope.cn/models/${m.id}` })),
      };
    },
  },
  opencsg: {
    source: { name: "OpenCSG", kind: "catalogue", address: "https://hub.opencsg.com/api/v1/models", hash: "sha256" },
    perPage: 100,
    page: (n) => `https://hub.opencsg.com/api/v1/models?page=${n}&per=100`,
    // { msg: "OK", data: [{ path, private, ... }], total }
    read(body) {
      if (body?.msg !== "OK" || !Array.isArray(body.data)) return null;
      return {
        total: Number.isSafeInteger(body.total) ? body.total : null,
        claims: body.data.filter((m) => named(m.path) && m.private !== true)
          .map((m) => ({ model: m.path, at: `https://opencsg.com/models/${m.path}` })),
      };
    },
  },
};
