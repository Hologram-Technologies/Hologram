// The knowledge graph's proof of concept (docs/RAG-ANYTHING.md): a graph is a pure function of its chunks' κ; a
// chunk's part is computed once; removing a document removes exactly its part; and a question about one name reaches
// the chunk that holds the answer through a second name, which neither the question's words nor its first chunk give.
import assert from "node:assert/strict";
import test from "node:test";
import { buildGraph, entitiesOf } from "../agent-graph.mjs";

const DOCS = [
  { path: "ops/orion.md", line: 1, text: "# Orion\nThe Orion service keeps its sessions in Redwood, a key-value store run by the platform team." },
  { path: "ops/redwood.md", line: 1, text: "# Redwood\nEvery night Redwood is copied to the Glacier vault in Oslo, and copies are kept for ninety days." },
  { path: "ops/billing.md", line: 1, text: "# Billing\nThe Billing service stores invoices in Postgres. Its backups go to Tape Archive in Bergen weekly." },
  { path: "ops/sessions.md", line: 1, text: "# Sessions\nA session expires after thirty minutes without a request; sessions are backed by cookies in the browser." },
  { path: "ops/backups.md", line: 1, text: "# Backups\nBackups are tested every quarter by restoring one at random; a failed restore pages the on-call engineer." },
];

test("the same chunks give the same graph κ in any order; a duplicate chunk counts once", () => {
  const a = buildGraph(DOCS), b = buildGraph([...DOCS].reverse().concat(DOCS[0]));
  assert.match(a.label, /^blake3:[0-9a-f]{64}$/);
  assert.equal(a.label, b.label);
  assert.deepEqual(a.stats(), b.stats());
});

test("removing a document removes exactly its part of the graph", () => {
  const all = buildGraph(DOCS), less = buildGraph(DOCS.filter((d) => d.path !== "ops/redwood.md"));
  assert.notEqual(all.label, less.label);
  assert.ok(all.entities.has("glacier"), "the Glacier vault is named by redwood.md");
  assert.ok(!less.entities.has("glacier"), "and is gone with it");
  assert.equal(less.entities.get("redwood").chunks.size, all.entities.get("redwood").chunks.size - 1);
});

test("a question about Orion reaches the Redwood chunk that holds the answer, one hop through the graph", () => {
  const g = buildGraph(DOCS);
  const hits = g.query("Where are Orion's sessions backed up?", { k: 3, mode: "local" });
  assert.equal(hits[0].path, "ops/orion.md", JSON.stringify(hits.map((h) => [h.path, h.why])));
  const redwood = hits.find((h) => h.path === "ops/redwood.md");
  assert.ok(redwood, "the answer's chunk is among the first three");
  assert.match(redwood.why.join(" "), /Orion → Redwood/, "it says why: the hop it took");
  // No word of the question is in that chunk, so no lexical or keyword match could have found it.
  const words = ["orion", "sessions", "backed", "backup"]; // the question's content words
  assert.ok(!words.some((w) => DOCS[1].text.toLowerCase().includes(w)), "the chunk shares no content word with the question");
});

test("entities of code are its definitions; of prose, its names, ids and code spans", () => {
  const code = entitiesOf("export function legalMove(board) {}\nclass Game {}\n", "src/board.js").map((e) => [e.name, e.type]);
  assert.deepEqual(code.slice(0, 2), [["legalMove", "symbol"], ["Game", "symbol"]]);
  const prose = entitiesOf("The index word (HK-32) decides it, and `agent-index.mjs` asks the Lean Kernel.").map((e) => e.name);
  for (const n of ["HK-32", "agent-index.mjs", "Lean Kernel"]) assert.ok(prose.includes(n), `${n} in ${prose}`);
  assert.ok(!prose.includes("The"), "a sentence's first word is not a name");
});
