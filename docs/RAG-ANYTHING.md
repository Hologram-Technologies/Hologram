# RAG-Anything in a holospace

2026-12-01. Status: built in the tab and tested in Chromium, Firefox and WebKit. The five kernel words are proved by Lean's kernel in the agent kernel and pinned. D26 to D32 are choices made under the person's delegation and wait for the owner (section 10). Not built: figure descriptions by a local model, speech to text, sealed pushes to a registry for private holospaces, and the retrieval benchmark (section 11).

## 1. Answer

RAG-Anything answers questions over documents of any kind. It turns them into a knowledge graph of entities and relations plus vectors, then retrieves chunks through that graph. Its value is the graph: a question about one name reaches a passage that shares no word with the question, through a second name. Its cost is that a language model reads every chunk at least twice and every figure three times, and that parsing runs MinerU in Python (section 2).

Every holospace now has the same capability in the tab, with no server. It rests on one principle: **everything is an object, addressed by its attributes**. An object's address is the BLAKE3 κ of its canonical attributes (`kappaOf` in `agent-context.mjs`):

| Object | Attributes, so address |
|---|---|
| Document | its bytes |
| Digest (a document's content list under one parser) | document, parser, format, coverage and chunks |
| Chunk | its text |
| Entity | its normalised name |
| Relation | its two ends |
| Part (what one chunk gives the graph) | extractor and chunk |
| Graph | extractor and sorted chunk addresses |
| Vector row | model and chunk |
| Snapshot | an OCI manifest whose config and layers are all BLAKE3 labels |

So the same documents give the same addresses in any tab, on any device, in any order. A lookup is the computation of an address: the digest of a document is found by the address of (document, parser), and nothing is parsed twice. Anything that arrives from a peer or a registry is checked by computing its address again.

The graph is built without a model. Models only deepen it, on the person's yes, and every row they give must name something its chunk holds (HK-66). An answer is shown grounded only when its citations and quotes match what the model was given (HK-67).

What the person sees: nothing to set up. Every file of the holospace is in knowledge. The agent searches it with `knowledge_search` like any Cursor tool. Each answer carries numbered sources that open the file at its page or line, and a badge: grounded, partly grounded, or not grounded.

Measured in Chromium, Firefox and WebKit (one machine, Playwright's builds; section 8):
- Every format reads in the page.
- 1.15 MB of documents are ingested in 129, 168 and 239 ms.
- The same documents offered again take 4 to 15 ms.
- A question by names and words takes under 0.5 ms.
- 100,000 int8 vectors are searched in 2.1, 17 and 6 ms by Hologram's kernel.
- The graph's address is the same in all three browsers and in Node.

Meaning fills in behind, in the background, the chunks questions touched first. It uses the session's embedder: bge-small on WebGPU where the browser gives an adapter and a canary holds, at 166 to 272 rows a second in Chrome on this machine (three runs), else on WebAssembly. Words and names are searchable at once; a question never waits for vectors.

What ANIMA was found to be (section 4.4): "UOR" there is a product name, not addressing. Its lessons applied here are about structured data and honesty, not identity.

## 2. RAG-Anything and LightRAG, as published

Read at RAG-Anything `73465392` (2026-11-23, written `RA@7346539` below) and LightRAG `c7a0056f` (2026-12-01, version 1.5.9, `LR@c7a0056`), cloned and read, nothing installed or run. RAG-Anything requires `lightrag-hku<1.5` (`RA@7346539 pyproject.toml`), so what it installs is LightRAG 1.4.x, not the head read here; the 1.4 tag was not read. Line numbers marked ~ are within a few lines. The full report, with every citation, is in the session's shared notes (`rag-anything-research.md`).

### 2.1 Pipeline

| Stage | What it does | Source |
|---|---|---|
| Parse | `parse_document` dispatches on extension: PDF to MinerU (runs the `mineru` command), Docling or PaddleOCR; Office files through LibreOffice to PDF; output is a content list of `text`, `image`, `table`, `equation` items with a 0-based `page_idx`. A ready content list can be inserted directly. | `RA@7346539 raganything/processor.py:56-330`, `parser.py:1407,1557,537`, `processor.py:860-900` |
| Text | Text items joined and given to LightRAG's `ainsert` | `RA@7346539 raganything/utils.py:709,1149-1185` |
| Figures, tables, equations | One processor per type writes a description and proposes one entity for the item; images go to the vision model with the text of the page before and after (±1 page, at most 2,000 tokens); tables and equations to the text model | `RA@7346539 raganything/modalprocessors.py:62-231,935-1048` |
| Graph of items | Each description becomes a chunk and a node; LightRAG's extraction runs on it; every entity found gets a `belongs_to` edge to the item's node, weight 10 | `RA@7346539 raganything/processor_multimodal.py:439-482,611-712` |
| Chunking | Fixed 1,200-token windows, 100 overlap, tiktoken (gpt-4o-mini's) | `LR@c7a0056 lightrag/lightrag.py:986-999,1726-1738`; `lightrag/chunker/token_size.py:220-290` |
| Extraction | A model writes rows: entity (name, type, description) and relation (source, target, keywords, description); the chunk is pasted inside a ``` fence; no weight asked (the parser sets 1.0); one gleaning pass by default | `LR@c7a0056 lightrag/prompt.py:56-143`; `operate.py:904-905,4857-4940`; `constants.py:24` |
| Merge | Duplicate entities merged by name; type by majority; descriptions joined, and summarised by a model once 8 or more pile up or they pass 1,200 tokens | `LR@c7a0056 lightrag/operate.py:410-575,2918,3072-3080,3278`; `constants.py:37-43` |
| Storage | JSON key-value files, NanoVectorDB, NetworkX, JSON document status by default (no server); Postgres, Neo4j, Milvus and others optional | `LR@c7a0056 lightrag/lightrag.py:839-848`; `lightrag/kg/__init__.py:1-60` |
| Query | A model first splits the question into low-level and high-level keywords; `local` searches entity vectors with the low-level ones and follows their edges; `global` searches relation vectors with the high-level ones; `hybrid` both; `mix` adds chunk vectors on the raw question; `naive` chunks only; `bypass` no retrieval. Default `mix`. | `LR@c7a0056 lightrag/base.py:94`; `operate.py:5864-6000,6072-6320,7273-7387,7610` |
| Budgets | `top_k` 40, `chunk_top_k` 20; 6,000 tokens of entities, 8,000 of relations, 30,000 in all | `LR@c7a0056 lightrag/constants.py:64-69`; `operate.py:6322,6585,6996` |
| Answer | Entities, relations and chunks as JSON blocks, then a reference list; the model is told to answer only from them and cite at most 5 | `LR@c7a0056 lightrag/prompt.py:334-386,442-467` |
| Multimodal query | `aquery_with_multimodal` describes a question's own images or tables and appends the text; `aquery_vlm_enhanced` replaces `Image Path:` strings in the assembled prompt with the images and makes one vision call | `RA@7346539 raganything/query.py:190-607,786-870` |
| Cache | The key is `default:<type>:` plus MD5 of the prompt, response format and model identity | `LR@c7a0056 lightrag/utils.py:1152-1163,5983-6087` |
| Delete | Removes a document's chunks and graph items, rebuilds what other documents support from cached extractions, and calls the model again where a cache entry is missing | `LR@c7a0056 lightrag/lightrag.py:8171`; `operate.py:1233` |

### 2.2 What needs a server, Python or a GPU

Both are Python libraries (LightRAG ≥3.11, RAG-Anything ≥3.10). LightRAG ships no model: the caller passes the language and embedding functions; defaults are gpt-4o-mini and text-embedding-3-small (1,536 dimensions), and the examples use gpt-4o and text-embedding-3-large (3,072) (`LR@c7a0056 lightrag/lightrag.py:1168`, `llm/openai.py:1205-1230`; `RA@7346539 README.md:360-428`).

| Stage | Server | Python | GPU |
|---|---|---|---|
| MinerU parsing | none by default (its `vlm-http-client` backend needs a model server) | yes, plus models it downloads | optional (`--device cuda`) |
| Office files | none | yes, plus LibreOffice as a program | no |
| Descriptions, extraction, summaries, keywords, answers | a model API, or a self-hosted model | yes | the model's, wherever it runs |
| Storage, graph, vectors | none by default | yes | no |
| Reranking | Cohere, Jina, Ali or an HTTP API, all remote; off unless a function is set | yes | no |

Model calls at insert: about 2 per text chunk and about 3 per figure, table or equation in the default `legacy` mode, plus summaries (`LR@c7a0056 lightrag/operate.py:4857-4940`; `RA@7346539 raganything/config.py:198-217`). At query: 2 (keywords, answer), fewer on cache hits.

### 2.3 Identity and trust, as found

- Ids are MD5 with a prefix (`LR@c7a0056 lightrag/utils.py:1067-1073`). Chunk ids at head depend on position (`{doc_id}-chunk-NNN`), document ids on the file path when one is known, entity ids on the name the model chose, and relation ids on the two names concatenated with no separator, so ("ab", "c") and ("a", "bc") collide (`utils_pipeline.py:166-183`, `pipeline.py:1088-1097`, `utils.py:1135-1149`). RAG-Anything's document id hashes image paths, not image bytes (`RA@7346539 raganything/processor_cache.py:95-121`). A move to content addresses is a redesign, not a hash swap.
- The extraction prompt pastes the chunk inside a ``` fence with no escaping found (`LR@c7a0056 lightrag/prompt.py:137-140`, `operate.py:4855-4857`); RAG-Anything pastes page text, captions and footnotes into the vision and table prompts unfenced (`RA@7346539 raganything/prompt.py:118-151`). What the model extracts then enters the answer prompt. A document can steer both the graph and the answer.
- The graph is model output: names, types, relations and descriptions; temperature 1.0 is the server bindings' default (`LR@c7a0056 lightrag/constants.py:100`); gleaning keeps the longer description; summaries depend on arrival order. It is repeatable only through the cache.

## 3. Take, adapt, refuse

| From RAG-Anything and LightRAG | Here | Why |
|---|---|---|
| The content list (typed items with page and position) | Take, as `holospace/content-item/1`: `text`, `table`, `figure`, `equation`, `code`, each with its document κ, page or line, and its own κ | It is the right seam between parsing and everything after it |
| A graph of entities and relations next to chunk vectors; `local`, `global`, `mix` retrieval | Take the idea; one `mix` mode, the person never chooses | The graph is what lets a question reach a passage sharing none of its words (shown in `test/agent-graph.test.mjs`) |
| Figures as nodes with `belongs_to` edges to the names around them | Adapt: a figure is a chunk whose κ is its image bytes; the names in its caption and surrounding text link to it lexically; a model's description of it is a separate object, marked as the model's words (HK-66) | Same link, no model needed to make it, and a description is never mistaken for the document |
| Page-window context for describing a figure | Adapt: the same window, fenced with a per-request random delimiter, the chunk's κ named | LightRAG's ``` fence can be closed by the document |
| Model extraction with gleaning | Adapt: opt-in, per chunk, on the person's yes (HK-65), memoised by (chunk κ, extractor κ, prompt κ); no gleaning pass (its output is kept only if longer, `LR@c7a0056 operate.py:4960-5010`); every row grounded (HK-66) | Halves model calls; a row naming nothing in its chunk is refused, not merged |
| Model summaries of merged descriptions | Refuse | Order-dependent, costly, and unnecessary: at query time the chunks themselves are the descriptions |
| A model call to extract a question's keywords | Refuse | Names match directly and the question is embedded in the tab; one model round trip saved on every question |
| MD5 ids by position, path or model-chosen name | Refuse; BLAKE3 κ of bytes for documents, items and chunks; entity key is the normalised name; a relation is the sorted pair with a separator | Same bytes, same name, anywhere; no collisions by concatenation |
| MinerU, Docling, PaddleOCR, LibreOffice | Refuse in the tab | Python, model downloads, programs; none runs in a browser |
| Remote rerankers | Refuse by default; a granted model may rerank through HK-25 like any call | No host the person did not grant |
| NetworkX, NanoVectorDB, JSON files | Replace with κ objects in the store: parts, graph root, int8 vector tables | The store already verifies on read and syncs to the person's devices |
| `aquery_vlm_enhanced` loading `Image Path:` strings found in retrieved text | Refuse | A path chosen by document content loads a file; here a figure is reached only by its κ, which the graph holds |
| Deletion that calls the model again when a cache entry is missing | Refuse; delete is dropping the document's chunk labels from the set | Nothing to rebuild: the graph is a union |

## 4. What is built, in the tab

### 4.1 Modules

| Module | Does |
|---|---|
| `hosts/web/knowledge-parse.mjs` | Documents to content lists, with no dependency. Formats read: text, Markdown (headings, code fences, `$$` equations, pipe tables, images), code, CSV and TSV, HTML, EPUB, DOCX (styles, tables, images by relationship, captions, OMML equations), PPTX (titles, slides as pages, images), XLSX (shared strings, sheets as pages), OpenDocument. Zip archives are read with the engine's own `DecompressionStream("deflate-raw")`, capped at 64 MiB inflated in all. A table gives a schema chunk (columns and their kinds), a statistics chunk (ranges, means, distinct values) and row batches of 40. Unknown formats answer `unknown`. |
| `hosts/web/knowledge-pdf.mjs` | PDF by pdf.js 6.5.438 (legacy build, Apache-2.0). Its module and worker are pinned by BLAKE3 piece table and fetched from any source, none trusted. They are imported from their verified bytes, eval off, fonts and maps never fetched. Headings come by font size, paragraphs by line gaps, with page numbers. |
| `hosts/web/agent-graph.mjs` | The lexical extractor and a live graph. It grows and shrinks with its chunks: adding or removing a document touches only that document's entities, pairs and words. Nothing is rebuilt, and the graph's address is computed when asked. Retrieval fuses by weighted reciprocal rank (exact channels count fully, those reached through an entity's meaning half) four channels: names, then one hop through the graph; words, by stem and rarity; entities by meaning and their relations; chunks by meaning. Each result says why it was chosen. |
| `hosts/web/vectors.mjs`, `hosts/web/vectors/` | One contiguous int8 matrix per model and kind, with a row map built when a row is added. Search is Hologram's `matmul_i8_pc_omajor` (exact integer sums) plus a partial top-k, in a 12.8 KB WebAssembly SIMD module. The module is pinned by its BLAKE3 label and Hologram's commit, and checked against a known answer before use; the JavaScript loop answers otherwise. |
| `hosts/web/knowledge.mjs` | The knowledge base. It covers ingest, digests by attribute address, search, background embedding (`warm`: rows questions touched first, then names in two chunks or more, then the rest, in batches of the embedder's size and of like length, one run at a time), citation checking, model extraction and figure descriptions, snapshots, and push and pull with a kappa-registry. A failed parse is named as failed, never decoded as text. |
| `hosts/web/agent-tools.mjs`, `agent-session.mjs` | `knowledge_search` (read effect, so Ask and Plan modes may use it) syncs the branch's files and numbers its sources across the request. A source from outside taints the session (HK-31). Each answer from the tool loop is judged by HK-67 and returned with its sources. |
| `hosts/web/ide-extension/media/panel.*` | A "Searched knowledge" card, and under the answer the badge and the cited sources, each opening its file. |

### 4.2 A question, end to end

1. The agent calls `knowledge_search`. The tool word admits it (class 0).
2. The knowledge base syncs to the branch's files. A file whose bytes are unchanged costs a lookup; a new one is parsed once and its digest kept by attribute address.
3. Names seed the graph; one hop adds the chunks of the strongest neighbours; the question's word stems score chunks by rarity. Once vectors exist, the question is embedded (15 to 25 ms) and the two vector tables give their best rows.
4. The fused chunks go back numbered. Outside or model-written ones are marked, and an outside one taints the session.
5. The model answers with `[n]` per sentence. HK-67 checks each citation against the numbers given, each quote verbatim against its chunk, and each chunk against the current graph. The badge shows the result.

### 4.3 kappa-registry, as an equal

The store already lays blobs out as kappa-registry does (`store.mjs`, `blobs/blake3/<2>/<2>/<hex>`), and `kappa-remote.mjs` pushes and pulls OCI manifests by `blake3:` labels. A knowledge snapshot is such an object:
- artifact type `application/vnd.holospace.knowledge.v1+json`;
- the config names each document by path, address and digest;
- the layers are the digests and the figures;
- it is tagged `knowledge/<name>:head`.

`push` asks HK-68 `publish` (granted registry, the person's yes, never from a local holospace, a private one only sealed) and HK-23 `egress`. `pull` verifies every blob by its label, holds every digest to canonical form, and recomputes every chunk's address from its text. Parts and vectors are derived again, never taken, and the pulled chunks are marked as another party's.

Tested against a real `kappa-server` built from UOR-Foundation/kappa-registry at `b5e2c1f`. A base pushed from one tab and pulled into another has the same graph address. Pushing again sends no blob. A registry that serves altered bytes is refused (`kappa.mismatch`) and nothing of it enters (`test/knowledge-kappa.test.mjs`).

The limit is the registry's, not ours: a page cannot yet write to a registry on another origin, because the router refuses cross-origin writes (docs/WEBCONTAINERS-PARITY.md). Reads work from any page; writes work from Node, the CLI, or a registry that allows the page's origin.

### 4.4 ANIMA, studied for its lessons

The person believed ANIMA (`humuhumu33/anima`, read at `edf667b`) uses UOR addressing. It does not:
- "UOR" in it is a product name, "Unified Object Reference" (`config.py:300`).
- Its ids are a per-process salted hash of filename and length (`bridge.py:735`), filenames as keys (`bridge.py:810`), MD5 of the first kilobyte (`core/unstructured_processor.py:354`), or SHA-256 with a timestamp (`core/data_engineering/raw_store.py:442`).
- Nothing is verified on read.
- Its upload path imports a class that does not exist, so every file falls back to decoded text (`bridge.py:756` against `:172`).
- It is a local Python server with Redis, Qdrant and Ollama, bound to `0.0.0.0` with authentication off by default.

The full cited report is in the session's notes (`anima-research.md`).

Taken from it, deterministic here:
- Tables as schema, statistics and row batches.
- What a new document adds: names already known and names that are new. Its "related" label was dropped as not worth its cost.
- A coverage record in every digest: bytes, items, pages read and pages in all.
- Never a silent fallback.
- Vectors of one model never mixed with another's.

### 4.5 Hologram, for speed

Read at `Hologram-Technologies/hologram-compute@d63cce2`; the report is in the notes (`hologram-speed.md`).
- Taken: `matmul_i8_pc_omajor` (`crates/hologram-compute/src/cpu/simd.rs:5009`), built to wasm32 SIMD128 from a crate pinned by git revision.
- Kept as is: the BLAKE3 module (`hosts/web/hash/`, the same `blake3` crate Hologram's `hologram-space` uses) and the memo pattern (`agent-memo.mjs`, after Hologram's `GraphMemo`).
- Not taken:
  - Hologram's wgpu backend: it needs `std` and blocks, so it does not run in a browser.
  - hologram-ai for bge-small: no BERT model is executed there, and its serial WebAssembly rate suggests no gain over onnxruntime-web.
  - A batch BLAKE3 export: it saves about 0.6 ms per 1,000 hashes.

The largest gain came from removing work, not from Hologram: a vector key was derived per chunk on every query (431 ms at 100,000 chunks), and the graph was rebuilt on every change.

## 5. Kernel words

Built into the agent kernel with the existing pipeline: `agent_specs.py`, `agent_kernel.py`, `check.py --kernel agent`, `npx prism-code@0.11.13 build` and `verify` in `model/foundation/agent/`. Results for these five alone: 175 of 175 theorems, 299 of 299 vectors. With the base's HK-34 `delegate`, HK-35 `policy` and HK-36 `review`, and HK-69 `curate` below, the kernel has 27 words: 199 of 199 theorems proved by Lean's kernel, 351 of 351 vectors, `verify` passing, built with prism-code 0.11.14. The pin in `hosts/web/kernels/kernel.json` is `blake3:24269497…`, and `test/kernels.test.mjs` holds the pinned holo to each table on every request. The longest request is 49 bytes, inside the kernel's 112-byte cap.

| ID | Word | Fields | Answers | Guarantees (each a theorem) | Planted defect |
|---|---|---|---|---|---|
| HK-64 | `ingest`: a document enters the knowledge base | source (workspace, dropped, fetched), ignored, kind (plain, secret), format (known, unknown), parser (pinned, other), size (within, over) | ingest, skip, refuse | never an ignored file; never a secret-bearing file; never read by an unpinned parser; never an unknown format guessed at; always an admissible document | unpinned-parser rule dropped: refused by the spec checker on INV-003 |
| HK-65 | `extract`: a chunk or figure is given to a model | extractor (lexical, local, remote), privacy, budget, consent | extract, ask, refuse | a private or local holospace's chunk never reaches a remote extractor; never past the budget; no model runs an extraction without the person's yes; the lexical extractor always runs | private-holospace rule dropped: INV-001 |
| HK-66 | `ground`: an extracted entity, relation or figure description enters the graph | cites, held, found (yes, no, figure), by (lexical, model), origin (own, untrusted) | admit, mark, refuse | never without its held chunk; never a name its chunk does not contain, admitted or marked; outside content only marked; a model's figure description never taken as the document's own | **planted in the rendered LexLean (the name-must-occur rule answering admit): Lean's kernel refused `groundInv004Holds` and `groundInv006Holds`**, restored by rendering again |
| HK-67 | `cite`: an answer is shown grounded | refs (all, some, none), held, quote (match, none, differ), base (same, stale) | grounded, partial, ungrounded | never grounded, or even partial, by a chunk the model was not given; never grounded with a misquote, without citations, with an uncited sentence, or by a stale source | invented-citation rule dropped: INV-001 |
| HK-68 | `publish`: a knowledge object goes to a kappa-registry | host (granted, ungranted), privacy, sealed, consent | push, ask, refuse | never to an ungranted registry; never a local holospace's knowledge; never a private one's unsealed; never without the person's yes | private-unsealed rule dropped: INV-003 |
| HK-69 | `curate`: a correction of the knowledge graph applies (LightRAG's `amerge_entities`, `adelete_by_entity`) | principal (person, agent, model, peer), consent, action (merge, hide, restore) | apply, ask, refuse | a pulled base's edits never apply here; an agent or a model never corrects the graph without the person's yes; the person's own correction always applies | peer rule answering apply: refused by Lean's kernel |

**Defects, by the SDK.** `model/foundation/agent/model/brief.toml` (`prism/brief/1`) names one defect per knowledge word, each the exact edit of its rendered LexLean that would break its guarantee. `npx prism-code defects` plants each in a copy of the workspace, checks and replays it there, and requires it refused: all six caught, each by Lean's kernel (the guarantee's theorem no longer proves) and by one or two stated vectors (94 s). `npx prism-code brief` writes `model/foundation/agent/BRIEF.md` from the registers and the last defects run: 73 guarantees, 27 words proved, 6 of 6 defects caught. `tools/kernel-words/knowledge_defects.py` still checks the tables before rendering. The words decide from facts the body supplies: that a name occurs in a chunk, a quote matches, or a parser is pinned is computed by the body and held by the tests. That a model's description of a figure is true is not claimed.

### 5.1 RAG-Anything parity, registered

Each RAG-Anything and LightRAG capability is a row of the agent kernel's `model/ids.toml` (written by `agent_kernel.py`, RA-1 to RA-18). Every row has its scenario in `features/suites/holospace.feature` and is listed in the `CONFORMANCE.md` prism-code writes. A row is open, measured and reported, never asserted: it names the tests that measure it. The words that decide each capability are their own build rows, proved.

| ID | RAG-Anything / LightRAG | Here | Tests |
|---|---|---|---|
| RA-1 | `parse_document` (MinerU, Docling, PaddleOCR, LibreOffice) | Every format read in the tab, subtitles included; PDF by pinned pdf.js, its painted images kept as PNG figures by label with their caption; a failed parse named | knowledge, knowledge.browser |
| RA-2 | `insert_content_list` | `addContentList`: RAG-Anything's own list format, pages 1-based, figures by label, decided by HK-64 | knowledge |
| RA-3 | modal processors (image, table, equation) | Tables as schema, statistics and rows; equations; figures as chunks by their image's label | knowledge |
| RA-4 | `extract_entities`, `merge_nodes_and_edges` | A live graph without a model, every node in its chunk; a change costs the change | agent-graph, knowledge |
| RA-5 | model extraction with gleaning | On a yes (HK-65), row by row grounded (HK-66), fenced; no gleaning | knowledge |
| RA-6 | `ImageModalProcessor` descriptions | By a granted vision model on a yes, marked as its words | knowledge |
| RA-7 | `QueryParam.mode` local, global, hybrid, naive, mix, bypass | All six; the agent's `knowledge_search` takes the first five | knowledge |
| RA-8 | `aquery_with_multimodal` | A question with a table, equation or image; the image described only on a yes, never from a private holospace | knowledge |
| RA-9 | `aquery_vlm_enhanced` | `imageBlocks`: the cited figures as image parts in Anthropic's, OpenAI-compatible and Gemini's own form; a session's `chat` sends them with the question | knowledge |
| RA-10 | embeddings, NanoVectorDB | bge-small on WebGPU or WebAssembly in the background; int8 on Hologram's kernel | vectors, knowledge-meaning.browser |
| RA-11 | the answer prompt's references | Every citation and quote checked (HK-67), a badge | knowledge |
| RA-12 | `ainsert`, `adelete_by_doc_id` | By attribute address: nothing parsed or embedded twice | knowledge, agent-graph |
| RA-13 | `amerge_entities`, `adelete_by_entity` | `curate` merge, hide, restore on the person's word (HK-69) | knowledge |
| RA-14 | `max_total_tokens` | A pack budget; the agent's tool hands at most 12,000 characters | knowledge |
| RA-15 | JSON, NetworkX and vector files | One OCI object of BLAKE3 labels, kappa-registry push and pull, re-derived on pull | knowledge-kappa |
| RA-16 | remote rerankers | `agent-rerank.mjs`: Cohere, Jina or Voyage (each answers a page's preflight), through the vault, only on the extract word's yes, never from a private holospace | knowledge |
| RA-17 | audio and video items | Their subtitles and transcripts (SRT, WebVTT) as time-coded chunks, a citation naming the second; speech to text is open | knowledge |
| RA-18 | OCR (PaddleOCR, MinerU) | `knowledge-ocr.mjs`: tesseract.js 7.0.0 with English LSTM int8 data, 7.1 MB, pinned by piece table, run on the weights word; figures and scanned pages read in the tab (a line in 100 / 484 / 116 ms, Chromium / Firefox / WebKit) | knowledge-ocr.browser |
| RA-19 | the working directory's files | A reload reopens the base from its snapshot, no parse and no embedding; shared to the person's other devices signed and sealed by device sync, vectors adopted only as the memo word allows | knowledge |

## 6. What runs where

| Work | Where | Engine |
|---|---|---|
| Rules | the agent kernel holo, on demand | Hologram's kernel host; answers kept per request |
| Text, Markdown, code, CSV, HTML, EPUB, Office, OpenDocument | the knowledge base's worker | JavaScript, the engine's `DecompressionStream` |
| PDF | the same worker | pinned pdf.js, imported from verified bytes, its worker code in-thread |
| Addresses | everywhere | BLAKE3: the pinned WebAssembly SIMD module (`hash/`), JavaScript in Firefox where it is faster |
| Graph and words | the worker | JavaScript, incremental |
| Vectors | the worker | Hologram's int8 kernel, WebAssembly SIMD128 (12.8 KB); JavaScript fallback |
| Embeddings | the session's embedder (agent-models.mjs) | bge-small-en-v1.5 fp16 on onnxruntime-web's WebGPU build where an adapter exists and the canary holds (batches of 64); else int8 on WebAssembly, one thread, or threads where the page is isolated (D22). Each model's vectors are kept apart: the GPU model has its own pinned label |
| Answers | the person's granted provider or the local model | as every model call (CURSOR-PARITY 6.4) |

Nothing needs cross-origin isolation. WebGPU is an accelerator only: a GPU whose answer fails the canary is not used.

## 7. Tests

| Test | What it shows | Result |
|---|---|---|
| `test/knowledge.test.mjs` | Every format enters; ignored, secret and unknown files never do. Same addresses in any order and tab. A question reaches the answer across formats. Tables and figures as chunks. Cite grounded, invented, misquoted, partial. Model rows grounded one by one, with an injected fence row refused. A figure description marked. A failed parse named. What a document adds. The snapshot as an OCI object; digests found by attributes. The agent tool through the tool word. | 12 of 12 |
| `test/agent-graph.test.mjs` | Graph κ order-independent; removing a document removes exactly its part; the one-hop question | 4 of 4 |
| `test/vectors.test.mjs` | Module pinned and agreeing with JavaScript; rows by address, replaced, removed; 100,000 rows measured | 2 of 2 |
| `test/knowledge-kappa.test.mjs` | Publish word refusals; push and pull with a real kappa-server; forged bytes refused | 3 of 3 (with `KAPPA_SERVER`) |
| `test/knowledge.browser.test.mjs` | All of it in Chromium, Firefox and WebKit, the same graph address as Node, the budgets | 3 of 3 |
| `test/kernels.test.mjs` | The pinned holo against each new word's table, every request | pass |

The Node suite (`npm test`): 625 of 633 pass and 6 skip. Two fail, neither from this work:
- `compat.test.mjs` needs a corpus `npm run collect` fetches.
- `sdk-verbs.test.mjs` failed because a file served at `uor-foundation.github.io/prismpm/kappa/…` no longer hashes to its pin, and the toolchain refused it (`toolchain.altered`), as designed. That published file changed upstream, and its owners should look.

## 8. Latency and throughput

Medians on one Windows desktop; browsers are Playwright's builds of Chromium, Firefox and WebKit.

| Measure | Budget | Chromium | Firefox | WebKit | Node |
|---|---|---|---|---|---|
| First-visit bytes added | 0 | 0 (all on demand) | | | |
| Every fixture format (6 documents, PDF included) | — | 238 ms | 257 ms | 773 ms | |
| Ingest 400 documents, 1.15 MB | ≤ 1 s | 129 ms | 168 ms | 239 ms | |
| The same 400 offered again | ≤ 50 ms | 4 ms | 15 ms | 5 ms | |
| One new document added | ≤ 16 ms | 0.3 ms | 1 ms | under 1 ms | |
| A question by names and words | ≤ 1 ms | 0.25 ms | 0.4 ms | 0.3 ms | 0.6 ms (1.67 MB base) |
| 100,000 × 384 int8, top 10 | ≤ 50 ms | 2.1 ms (JS 46) | 17 ms (JS 34) | 6 ms (JS 60) | 2.4 ms (JS 28) |
| Background embedding, 300 chunks | — | 166 to 272 rows/s on WebGPU (Chrome, GPU=1); 9 to 11 on WebAssembly | 0.5 to 0.8 (WebAssembly) | 6 to 12 (WebAssembly) | 6 to 7 chunks/s, one thread |
| Five paraphrases sharing no word with their answer (clean base) | found first, by meaning | 5 of 5 (WebGPU and WebAssembly) | 5 of 5 | 5 of 5 | |
| A question with meaning (embed plus search) | ≤ 100 ms | 28 ms | **264 ms, over budget** | 18 ms | 21 to 29 ms |
| This repository's own 124 files, 1.67 MB, ingested | ≤ 1 s | — | — | — | 300 ms |

What the numbers say:
1. Everything but embedding is now well inside its budget, and a change costs the change: 1 ms or less to add a document to a base of 400.
2. Embedding sets how soon meaning arrives, never how soon an answer does. On WebGPU (166 to 272 rows a second in Chrome here) a base of a few thousand chunks has meaning in seconds; on one WebAssembly thread it takes minutes, the touched rows first. Each vector is computed once per (model, chunk) for every tree, branch and device.
3. Hologram's kernel is 6 to 22 times faster than the JavaScript loop. Firefox is the slow engine for WebAssembly SIMD here too, as `hash.mjs` found for BLAKE3, but the kernel is still twice as fast there as JavaScript.

## 9. Phases

### Done (this work)

- K1, knowledge without a model: the five words in the agent kernel; content lists for every format above; the live graph; `knowledge_search`; citations and HK-67; the panel's badge and sources. Every file of the workspace is in knowledge with no setup.
- K2, in part: PDF through pinned pdf.js; background embedding by touch with length bucketing, on WebGPU where the canary holds (K2.2); vector tables on Hologram's kernel; meaning channels for chunks, entities and relations.
- K3, in part: model extraction on a yes (LightRAG's row format, random fence, no gleaning, row-by-row grounding); figure descriptions by a granted model, marked.
- K4, in part: snapshots, push and pull with kappa-registry, and digests reused across bases by attribute address.

### Next, each with its acceptance test

| # | Item | Acceptance test, and planted defect |
|---|---|---|
| K2.4 | A retrieval benchmark: 100 questions over this repository's docs with known answer chunks, written by a person, some needing one hop | recall@5 for each channel and for `mix`, published either way. The graph channel stays only if it helps the hop questions. |
| K3.4 | A local vision model for figures, once measured in three engines (D28) | Descriptions marked; size shown before the yes. |
| K4.2 | A private holospace's knowledge to a kappa-registry sealed (HK-68's `sealed`); to the person's own devices it already goes sealed by device sync (RA-19) | A private base pushes only sealed; a registry holds nothing readable. |

## 10. Owner decisions

D26 to D32 were chosen under the person's delegation on 2026-12-01 ("proceed with optimal solution to below: D26–D32"). They are recorded in `docs/qortara/governance-actions/rag-anything-decisions.json` as `OPEN_OWNER_ACTION`: delegated choices, not owner acceptances. The person's identity as the owner in GOVERNANCE.md was not verified here, and the Qortara runtime was not available. None of the work built on them is irreversible.

| ID | Choice |
|---|---|
| D26 | Holospace's own readers for every format but PDF, over the engine's `DecompressionStream`; pdf.js 6.5.438 pinned by piece table for PDF; anything else skipped, never guessed |
| D27 | OCR only on a yes, tesseract.js pinned under HK-63; not built yet |
| D28 | Figures linked by caption and context by default; a granted vision model on a yes, its words marked; a local one once measured |
| D29 | One knowledge base per holospace; its objects shared by address across holospaces and devices |
| D30 | Model extraction never by default; on a yes, never remote from a private or local holospace, every row grounded |
| D31 | Out only as an OCI object to a granted kappa-registry on a yes (HK-68); pulled content verified, re-derived and marked |
| D32 | Every answer shown, with its badge and sources |

Still open: the owner's confirmation of each; kappa-registry's browser writes (the registry's owners); D22's isolation for faster embedding (already decided as opt-in).

## 11. Risks and what was not verified

- LightRAG's head (1.5.9) was read; RAG-Anything installs 1.4.x, which was not read.
- Retrieval quality is not measured by a benchmark (K2.4). What was measured, with five paraphrases that share no word with their answer (the Orion note):
  - Among four distinct notes, the answer comes first by meaning for 5 of 5, in Chrome on WebGPU.
  - Among 300 near-identical generic notes, it comes first for only 1 to 2 of 5; raw float cosine gives 4 of 5 among 40 such notes. bge-small's margins are a few hundredths there.
  - Among 65 of the shell's own modules, the answer ranks 94th to 300th of 569 chunks by meaning alone: the model honestly finds the code about stores, sessions and signing closer. So the question–answer pairs are not ground truth in such a corpus, and only human-labelled questions can judge the ranking.
  - The same runs showed that an entity's meaning (an identifier like `loggedIn` for "logins") flooded the results through the graph. That channel now counts half, and its seeds are kept apart from names the question itself writes.
- Firefox embeds on WebAssembly about twenty times slower than Chromium and WebKit here (0.5 to 0.8 rows a second; a question with meaning 264 ms, over its 100 ms budget). Words and names still answer at once there; meaning takes minutes to fill in. Firefox's WebGPU was not tried for embeddings (Playwright's Firefox gives no adapter headless).
- WebGPU was measured in Chrome on this machine only (GPU=1); Playwright's own builds give no adapter here, so their figures are WebAssembly.
- PDF: figures come back as images and scanned pages through OCR, but tables in a PDF still come back as lines of text, and OCR reads English only (one language pinned).
- The knowledge base runs wherever the agent's tools run, not in a worker of its own; a reload reopens it from its snapshot (RA-19).
- A private holospace's knowledge goes to the person's own devices sealed by device sync; to a kappa-registry it still never goes, since sealing for a registry is not built.
- The model-extraction and figure-description paths were tested with recorded replies, not a live provider.
- A chunk held by two documents keeps the place (path, page) of the first that added it.
