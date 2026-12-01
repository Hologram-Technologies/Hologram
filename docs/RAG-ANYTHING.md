# RAG-Anything in a holospace

2026-12-01. Status: design, with a proof of concept (`shell/agent-graph.mjs`, `shell/measure-graph.mjs`, `shell/test/agent-graph.test.mjs`). The four kernel words below are specified and their guarantees checked on every request by the spec checker; they are not yet built into the agent kernel or proved by Lean's kernel. No owner decision is taken here (section 10).

## 1. Answer

RAG-Anything answers questions over documents of any kind by turning them into a knowledge graph of entities and relations plus vectors, then retrieving chunks through that graph. Its value is the graph: a question about one name reaches a passage that shares no word with the question, through a second name. Its cost is that every chunk is read by a language model at least twice (extraction and a gleaning pass), every figure three times, and parsing runs MinerU in Python (section 2).

Holospace can deliver the same capability in the tab, with no server, by inverting one choice: the graph is built without a model, as a pure function of content addresses, and models only deepen it, on the person's yes.

1. A chunk is named by the BLAKE3 κ of its text. What it gives the graph (its entities and the pairs it mentions together) is computed once per κ, by a lexical extractor, and kept. The graph is the union of its chunks' parts, named by the κ of their sorted labels. Adding or removing a document adds or removes its parts; there is no merge or summary step to redo. The same documents give the same graph κ anywhere.
2. Every node and edge cites the chunk it came from and a name that literally occurs in that chunk. A model's extraction is admitted only on the same terms (HK-66), so an invented entity cannot enter the graph. An answer is shown as grounded only when each sentence cites a chunk the model was given and each quote is verbatim in it (HK-67).
3. A question costs no model call before retrieval. LightRAG asks a model for keywords first; here the question is matched to entity names directly and, once vectors exist, embedded in the tab (15 to 25 ms).
4. Embeddings fill in behind, in a worker, chunks the person's questions touch first. Relations are never embedded: they take their meaning from their two ends.
5. Every decision (what may be ingested, extracted, sent or shown as grounded) is a LexLean kernel word, proved by Lean's kernel and built with prism-code, alongside the 18 agent words already built.

What the person sees: a folder or a dropped file is "in knowledge"; they ask; the answer comes with numbered sources that open the page, line or figure, and a badge that says grounded, partly grounded or not grounded. No modes, no graph, no settings until they want a model to read their documents more deeply, and then one yes with the size and cost shown.

Measured in the proof of concept (Node 22.21.0, one Windows desktop, this repository's `docs/*.md` and `shell/*.mjs`: 879 chunks, 1.56 MB): graph built cold in 153 to 193 ms (5,621 entities, 55,081 relations); rebuilt from kept parts in 56 to 62 ms; a question by name ranked in 0.05 ms; a mix query over the real graph size with int8 vectors ranked in 12 to 14 ms. The bottleneck is the embedder: 3.3 to 5.1 chunks a second on one thread, so this corpus's chunks need 3 to 4.5 minutes to embed (section 8).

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

## 4. The architecture in the tab

### 4.1 Who does what

```
person ──▶ shell page (no rules)                       IDE frame (Prism IDE): @Knowledge, citations, badge
              │ postMessage                                   │ holospace-ide/1 (ai.*)
              ▼                                               ▼
        agent worker ── knowledge_search tool ── HK-27 tool ──▶ knowledge worker
              │                                                 ├─ parse workers (one per format, pinned code)  HK-64 ingest
              │ pack: HK-26 context, HK-31 taint                ├─ lexical extractor, graph union by κ          HK-66 ground
              ▼                                                 ├─ int8 vector tables, ranking
        secret worker ── HK-25 model, HK-23 egress ──▶ provider └─ embed worker (onnxruntime-web: WebGPU or WebAssembly)
              (only for answers, and extraction the person allowed: HK-65 extract)
        answer ──▶ HK-67 cite ──▶ badge
```

The knowledge worker is the index worker of CURSOR-PARITY section 6.2 grown: the codebase index (`agent-index.mjs`) already keeps every file's entry per BLAKE3 label and names an index by its tree's κ; the knowledge graph is the same pattern one level down, per chunk.

### 4.2 Objects, all by κ

| Object | Content | Named |
|---|---|---|
| Document | the bytes as given (a file of the tree, a dropped file, a fetched page) | κ of the bytes |
| Content list | the document's items in order, each `{ kind, page or line, text or figure κ }`, plus the parser's κ | κ of the canonical list; kept under (document κ, parser κ) |
| Chunk | an item's text, or a window of text items | κ of its text; a figure chunk is its image's κ |
| Part | a chunk's entities (normalised name, name, kind, first position) and the pairs mentioned near each other | κ of (extractor κ, chunk κ); computed once in the tab, anywhere |
| Model part | a model's rows for a chunk, each grounded by HK-66 | κ of (chunk κ, model and prompt κ); reused under HK-37 |
| Graph | the sorted chunk labels and the extractor's version; entities and relations are derived from the parts | κ of that list |
| Vector table | int8 vectors and scales for chunks and entities, by (model κ, text κ) | κ of the table; same model and text, same vector |
| Answer | the question, the pack's κ, the reply's κ, each citation's chunk κ and span, the cite word's answer | κ of each; kept in the transcript chain |

Because a part depends only on its chunk's bytes and the extractor, a graph made on one of the person's devices is the graph on another: the parts sync as objects, and a device re-derives or checks them as HK-37 allows for its own devices.

### 4.3 Ingest, end to end

1. A document is offered: a file of the workspace, a file the person drops or picks, or a page fetched from a host they granted (HK-23). HK-64 `ingest` decides from its facts (source, ignored, secret-bearing, format, parser pinned, size).
2. Its parser runs in a worker of its own, from pinned bytes (section 6). Out comes the content list.
3. Chunks are cut on item boundaries (a heading, a paragraph, a table, a figure), at most 512 tokens of bge's tokenizer, so a chunk is embedded whole (bge reads at most 512 tokens; LightRAG's 1,200-token windows would be cut).
4. Each chunk's part is looked up by κ, or extracted lexically and kept. The graph's κ moves.
5. The chunk enters the lexical index at once: it can be found by its words and names in the same frame.
6. Embedding is queued in the embed worker: chunks the person's questions reached first, then entities named in two chunks or more, then the rest.
7. If the person allowed a model to read more deeply (HK-65), the chunks a question reached are sent first, each answer grounded row by row (HK-66) into a model part.

### 4.4 A question, end to end

1. The question's names are looked up (0.05 ms measured); once its vector exists (one embedding, 15 to 25 ms measured), entities and chunks are ranked by meaning (12 to 14 ms measured at 61,580 vectors). Graph neighbours of the best entities add the chunks one hop away. The lists are fused by reciprocal rank; each chunk says why it was chosen ("names Orion", "Orion → Redwood", "close in meaning").
2. The chunks become a pack: each is an item put to HK-26 `context`; a chunk of a fetched or third-party document taints the session (HK-31) as any fetched content does.
3. HK-25 `model` decides the call; the secret worker sends it (HK-23, HK-24). Or no model: the person reads the sources.
4. The reply's citations are checked mechanically: each cited chunk κ was in the pack, each quoted span is in that chunk's bytes, each chunk is still in the current graph. HK-67 `cite` answers grounded, partial or ungrounded.

## 5. Kernel words

Numbered after HK-63. Each is a rule table written by `tools/kernel-words/agent_specs.py`'s machinery, rendered by `kgen.py`, assembled into the agent kernel by `agent_kernel.py`, held byte for byte by `check.py --kernel agent`, and built and verified with `npx prism-code@0.11.13 build` and `verify` in `agent/`. Each request is the word and its fields as words; the longest request below is 49 bytes, inside the kernel's 112-byte cap (`agent_kernel.py`, `requestMaximum`).

Done here: each table was written and checked by the spec checker on every request (96, 36, 48 and 36 requests); every guarantee holds and every example answers as stated. Each planted defect below was planted by dropping its rule, and the checker refused it on the guarantee named. Not done: rendering into the agent kernel, Lean's proof, vectors, the built holo and the pin. The scripts are `tools/kernel-words/knowledge_specs.py` (writes the four tables to a directory given, never into the kernel) and `knowledge_defects.py` (plants each defect); the tables move into `agent_specs.py` in Phase K1.

| ID | Word | Fields | Answers | Guarantees (each a theorem) | Planted defect, and what refuses it |
|---|---|---|---|---|---|
| HK-64 | `ingest`: a document enters the knowledge base | source (workspace, dropped, fetched), ignored, kind (plain, secret), format (known, unknown), parser (pinned, other), size (within, over) | ingest, skip, refuse | never an ignored file; never a secret-bearing file; never read by an unpinned parser; never an unknown format guessed at; always an admissible document | the unpinned-parser rule dropped: refused on INV-003 |
| HK-65 | `extract`: a chunk or figure is given to a model to extract from | extractor (lexical, local, remote), privacy (open, private, local), budget (within, over), consent (none, person) | extract, ask, refuse | a private or local holospace's chunk never reaches a remote extractor; never past the budget; no model, local or remote, runs an extraction job without the person's yes; the lexical extractor always runs | the private-holospace rule dropped: refused on INV-001 |
| HK-66 | `ground`: an extracted entity, relation or figure description enters the graph | cites (chunk, none), held (yes, no), found (yes, no, figure), by (lexical, model), origin (own, untrusted) | admit, mark, refuse | never without the chunk it came from; never from a chunk not held; never a name its chunk does not contain, admitted or marked; anything from outside is never admitted, only marked; a model's figure description is never taken as the document's own; always admitted: a name found in a held chunk of the person's own | the name-must-occur rule dropped: refused on INV-004 |
| HK-67 | `cite`: an answer is shown as grounded | refs (all, some, none), held (yes, no), quote (match, none, differ), base (same, stale) | grounded, partial, ungrounded | never grounded, or even partial, by a chunk the model was not given; never grounded with a misquote, without citations, with an uncited sentence, or by a stale source; always grounded when every sentence cites, quotes exactly and is current | the invented-citation rule dropped: refused on INV-001 |

Reused, unchanged: HK-23 `egress` and HK-24 `secret` for every request out; HK-25 `model` for answers and remote extraction; HK-26 `context` for each chunk entering a pack; HK-27 `tool` for `knowledge_search` (class 0, reads nothing outside the call); HK-31 `taint` for chunks of fetched documents; HK-32 `index` for where vectors and parts may be kept (here, the person's devices, never a provider whole); HK-37 `memo` for model parts and vectors; HK-63 `weights` for the embedder and any local extractor or OCR model.

The proof boundary, as for every kernel here: the words decide from facts the body supplies. That a name "occurs in the chunk", a quote "matches", or a parser "is pinned" is computed by the body and held to the word by differential tests; that a model's description of a figure is true is not provable and is not claimed (HK-66 marks it).

## 6. What runs where

| Work | Where | Engine | Notes |
|---|---|---|---|
| Rules | agent kernel holo, on demand | Hologram's kernel in the page's kernel host | 0.12 to 0.30 ms a decision measured for the agent words (CURSOR-PARITY 12) |
| Plain text, Markdown, code, HTML | knowledge worker | JavaScript (DOMParser is not in workers; an HTML tokenizer in the worker) | headings, tables and code blocks become items exactly |
| DOCX, PPTX, XLSX, ODF | parse worker | a pinned unzip (DecompressionStream for deflate where the engine has it, else a small pinned inflater) and own XML reading | tables and slide text exactly; embedded images become figure items |
| PDF | parse worker | pdf.js (Apache-2.0), pinned file by file by BLAKE3 | text with positions; tables recovered by column alignment, approximate; size and speed to measure (not done) |
| Scanned pages, images with text | parse worker, on the person's yes | an OCR engine in WebAssembly (tesseract.js, Apache-2.0, is the candidate), weights by piece table under HK-63 | opt-in: weights are megabytes; not measured |
| Equations | knowledge worker | LaTeX or MathML kept as text; rendered by the IDE | no model needed to index |
| Figure descriptions | a granted remote vision model (HK-65, HK-25), or a small local vision model under HK-63 | WebGPU where available | opt-in; D28 names the choice |
| Lexical extraction and graph | knowledge worker | JavaScript | measured: 153 to 193 ms cold for 1.56 MB |
| Embeddings | embed worker | onnxruntime-web: WebGPU where the engine has it, else WebAssembly, one thread, or threads where the page is isolated (D22) | bge-small-en-v1.5 int8, already pinned (D18, D21) |
| Ranking | knowledge worker | JavaScript over Int8Array; a WebAssembly SIMD dot product if needed | 12 to 14 ms at 61,580 vectors measured |
| Answers | the person's granted provider, or the local model | secret worker | as every model call (CURSOR-PARITY 6.4) |

WebGPU is used only as an accelerator: the WebAssembly path is the baseline in every engine, and nothing requires cross-origin isolation (D22).

## 7. The proof of concept

`shell/agent-graph.mjs` (about 200 lines, no dependency): the lexical extractor (definitions for code; headings, code spans, ids like HK-32, acronyms, identifiers and capitalised names not at a sentence's start, for prose), parts kept by (extractor, chunk κ), the graph as a union named by κ, mention linking (a one-word name found anywhere links every chunk that uses it), and `query` in `local`, `global`, `naive` and `mix` modes fused by reciprocal rank, each chunk with its reason. Relations take their meaning from their two ends and only those seen twice or more are ranked.

`shell/test/agent-graph.test.mjs` (4 of 4 pass): the same chunks give the same graph κ in any order; removing a document removes exactly its part; a question about Orion reaches the Redwood chunk that holds the answer, which shares no content word with the question, and says "Orion → Redwood"; code entities are definitions and prose entities are names, ids and code spans. This shows the mechanism, not retrieval quality: no benchmark was run (Phase K2 sets one).

`shell/measure-graph.mjs`: the numbers in section 8. It holds each model file to its pin before running it.

## 8. Latency and weight budgets

Measured (Node 22.21.0, one Windows desktop, two runs; the corpus is this repository's `docs/*.md` and `shell/*.mjs`, 879 chunks, 1.56 MB; no browser figure yet):

| Measure | Budget | Measured |
|---|---|---|
| First-visit bytes added | 0 | 0 if loaded on demand, as every agent module is (not yet wired) |
| Graph build, cold, 1.56 MB | ≤ 1 s per 10 MB | 153 to 193 ms |
| Graph rebuilt from kept parts (another tree, one chunk added) | ≤ 100 ms | 56 to 68 ms |
| A question by name, graph only | ≤ 1 ms | 0.04 to 0.05 ms |
| A question embedded | ≤ 50 ms | 15.3 to 24.5 ms |
| A mix query ranked, 61,580 int8 vectors (5,621 entities, 55,081 relations, 879 chunks) | ≤ 50 ms | 12.3 to 13.7 ms (48.5 ms before relations were filtered to those seen twice) |
| Embedding, one thread | — | chunks 3.3 to 5.1 a second (30-line chunks; the earlier 9.9 a second was on shorter ones); entity texts 55 to 70 a second |
| Whole corpus embedded, one thread | ≤ 60 s for 1,000 files (CURSOR-PARITY 2.4) | chunks 174 to 264 s; entities 80 to 103 s (those in two chunks or more 57 s); relations would take 773 to 1,089 s, so they are not embedded |

What this means:

1. Retrieval is fast; embedding is not. The answer is order, not speed alone: a document is searchable by words and names in the frame it is added; vectors arrive behind, the chunks questions touch first; and a chunk's vector is computed once per κ for every tree, branch and device. The 60 s budget for a cold 1,000-file corpus is not met on one thread; WebGPU or D22's threads are the routes, both to measure in Phase K2.
2. Relations outnumber entities ten to one when made by co-occurrence. Embedding them is ruled out by the measure; scoring them by their ends costs nothing and keeps `global` mode.
3. A local language model as extractor is ruled out as a default by arithmetic, not measured: the local Tab model decodes at about 24 ms a token on one thread in Chromium (8 tokens p50 195 ms, CURSOR-PARITY 13), and an extraction answer is hundreds of tokens per chunk plus a prompt of thousands, so tens of seconds a chunk and hours for this corpus; whether a 0.5B model can follow LightRAG's row format at all is unmeasured.

Weights, fetched only on the person's yes and kept by κ (HK-63): the embedder 49.2 MB raw, 27.8 MB gzipped, already pinned and shared with semantic code search; pdf.js on the first PDF (to measure); OCR and a local vision model only if chosen (D27, D28). The knowledge worker's own code is a few tens of kilobytes (agent-graph.mjs is 11 KB unminified).

## 9. Phased plan

Every acceptance test runs in Chromium, Firefox and WebKit unless it says Node; each names the defect planted to show it can fail. Model-dependent tests use a recorded provider (CURSOR-PARITY 8).

### Phase K1. Knowledge without a model

| # | Item | Acceptance test, and planted defect |
|---|---|---|
| K1.1 | HK-64 to HK-67 in the agent kernel (22 words) | `check.py --kernel agent` holds; `prism-code build` proves every theorem and passes every vector; `verify` exits 0; `test/kernels.test.mjs` holds the holo to each table on every request. Defect: each row of section 5, refused by Lean's kernel. |
| K1.2 | Content lists for text, Markdown, code, HTML, DOCX, PPTX, XLSX, each parser pinned | Each fixture's items equal a hand-written list; a parser whose bytes differ from the pin is refused before it reads (HK-64). Defect: the pin check skipped. |
| K1.3 | Graph and lexical retrieval in the knowledge worker, with `knowledge_search` as a class 0 tool | The same documents give the same graph κ in two tabs; an ignored or `.env` file is in no part; the Orion test in three engines. Defect: a part kept under the document's path instead of the chunk's κ (the reorder test fails). |
| K1.4 | Citations and HK-67 | A recorded reply citing a chunk not in the pack shows "not grounded"; a misquote shows "not grounded"; an exact reply shows "grounded". Defect: quotes compared after whitespace folding of both sides (the misquote test fails). |
| K1.5 | The person's view: "in knowledge" on a folder or a dropped file, an ask box, numbered sources that open the page or line, the badge | Playwright drives a drop, a question and a source click in three engines; network log shows no host. |

Budgets: graph build ≤ 1 s per 10 MB; question to ranked sources ≤ 50 ms; zero first-visit bytes.

### Phase K2. Meaning, PDFs and figures as items

| # | Item | Acceptance test, and planted defect |
|---|---|---|
| K2.1 | Progressive embedding by touch, entity vectors, `mix` | A chunk reached by a question is embedded before one not reached; a tree seen before embeds nothing. Defect: queue in file order (the order test fails). |
| K2.2 | WebGPU embedding where available; threads where isolated | The cold 1,000-file budget measured per engine and path; WebAssembly still the baseline. |
| K2.3 | PDF through pinned pdf.js; figures and tables as items | Fixture PDFs: text, page numbers, a two-column page, a table, a figure with caption. Defect: page index off by one (the citation-opens-page test fails). |
| K2.4 | A retrieval benchmark | 100 questions over this repository's docs with known answer chunks, written by a person, some needing one hop: recall@5 for `naive`, lexical, graph and `mix`. The graph is kept only if `mix` beats `naive` on the hop questions; the number is published either way. |

### Phase K3. Models read more deeply, on a yes

| # | Item | Acceptance test, and planted defect |
|---|---|---|
| K3.1 | Model extraction (HK-65): LightRAG's row format, no gleaning, chunk fenced by a random delimiter, a model part per (chunk κ, model and prompt κ), touched chunks first, cost shown before the yes | A private holospace sends nothing to a remote model; a row naming an entity not in its chunk is refused (HK-66); a chunk containing the delimiter-closing text cannot add rows. Defect: the fence made ``` (the injection fixture adds a row). |
| K3.2 | Figure descriptions by a granted vision model or a local one (D28), marked | A description is shown as the model's words and never cited as the document's text. Defect: a description admitted as `own` (fails). |
| K3.3 | OCR for scanned pages, on a yes (D27) | A scanned fixture page becomes searchable; nothing is fetched before the yes. |

### Phase K4. Knowledge that moves

| # | Item | Acceptance test |
|---|---|---|
| K4.1 | Parts, model parts and vector tables sync to the person's devices as κ objects (HK-32 `devices`, HK-37) | A second device opens the same graph κ without embedding or extracting; a peer's part is used only if re-derived or signed by the person's own device. |
| K4.2 | A knowledge base shared by κ with a person the owner names (D31) | Only under D13's rules; refused otherwise. |

## 10. Owner decisions (named, not taken)

None is decided here; each waits for the accountable owner named in GOVERNANCE.md. A recommendation is given so it can be rejected.

| ID | Decision | Options | Recommendation | Blocks |
|---|---|---|---|---|
| D26 | Parsers to pin for the tab | pdf.js; an unzip; own HTML and Office readers; others | pdf.js and own Office readers over a pinned unzip, each by BLAKE3 piece table | K1.2, K2.3 |
| D27 | OCR in the tab | none; tesseract.js on a yes; a remote OCR service | tesseract.js on a yes, its weights under HK-63 | K3.3 |
| D28 | Who describes figures | nobody (captions only); a granted remote vision model; a local vision model | captions only by default; a granted remote vision model on a yes; a local one once one is measured in three engines | K3.2 |
| D29 | Scope of a knowledge base | per holospace; per person across holospaces | per holospace, so the privacy class and HK-26 rules are one | K1.3 |
| D30 | Model extraction at all | never; on a yes with cost shown; by default for open holospaces | on a yes with cost shown, never by default | K3.1 |
| D31 | Sharing a knowledge base with other people | never; by κ to named identities under D13; public | by κ to named identities under D13 | K4.2 |
| D32 | Showing ungrounded answers | show with the badge; hide; show only the sources | show with the badge, sources first | K1.4 |

## 11. Risks and what was not verified

- LightRAG's head (1.5.9) was read; RAG-Anything installs 1.4.x, which was not read.
- No retrieval-quality comparison against LightRAG was run; the lexical graph's value over plain vectors is shown on one fixture only. K2.4 decides whether the graph stays.
- All numbers are Node on one desktop; the browser figures for agent words, the index and the embedder (CURSOR-PARITY 12, 13) suggest the same order, but none of this module's numbers was taken in a browser.
- Embedding throughput varied 3.3 to 5.1 chunks a second between two runs on the same machine.
- PDF tables recovered from positions are approximate; RAG-Anything's MinerU is better at them and needs Python.
- The kernel words were checked by the spec checker, not proved by Lean's kernel; that is K1.1.
- A co-occurrence graph is noisy: 55,081 relations for 5,621 entities. The ranking keeps relations seen twice or more; whether that is the right cut is a K2.4 question.
