# ADR-0002 (proposal): federated sources and evidence-grounded AI answers

Status: ACCEPTED architecture direction (owner decision 2026-11-30). Source rights, model calls, production deployment and migrations require separate authorization.
Date: 2026-11-26
Related: docs/ARCHITECTURE.md, docs/INGESTION.md, docs/RELEASE_READINESS.md, draft PR #5.

## Problem and product change

Symphony M1 contains a provenance-first graph and a 35-verse rights-verified read-only pilot. Its planned end state includes Bible text, patristic interpretations, questions, debate maps and theological reviews. Recreating the complete verse-by-verse commentary collections already available through Azbyka and other publishers is redundant and operationally unrealistic.

New primary user journey: **a natural-language question produces an evidence-grounded research answer**, linking to actual Scripture passages, the specific attributed viewpoints and source documents, with alternate interpretations and limitations clearly identified. The verse reader remains a useful exploration view, but is no longer the primary ingestion driver.

## Source and retrieval strategy

| Mode | Content that may be kept | Required gate |
| --- | --- | --- |
| LINK_ONLY | Canonical URL, title, source identity, author metadata, applicable OSIS verse/range, timestamps and link status | Public metadata; avoid copying protected prose |
| SEARCH_RESULT | Search-provider-supplied link/snippet subject to provider terms | Respect provider license, attribution and excerpt limits; do not silently persist or republish full text |
| PERMITTED_FETCH | Page content fetched on demand for processing under an explicit permission/terms policy, with bounded TTL | Robots/terms/rate controls, same-host allowlist, legal status and evidence |
| LICENSED/PUBLIC_DOMAIN | Full text and chunk embeddings where exact edition/translation is approved | Rights evidence per edition/work, editorial review, immutable provenance |
| UNAVAILABLE/RESTRICTED | Link and explanation, without content-based AI claim | Fail closed; do not infer interpretation from a title |

Do not treat public readability, author death date, no robots block, or the portal's permission to download as proof of unrestricted reuse. A modern translation, compilation or digital edition can have separate rights. Seek an approved machine-readable index/feed and authorization from the portal for frequent extraction. No bulk crawl before that.

Azbyka verification (2026-11-26):
- Commentary deep-link examples: https://azbyka.ru/biblia/in/?Jn.1:1= and https://azbyka.ru/biblia/in/?Jn.3:16= .
- These pages already arrange interpretations by Bible verse, author and work.
- The documented webmaster endpoints at https://azbyka.ru/azbuka-very-na-vashem-sajte cover specific widgets (quote, term, question of the day), **not a documented bulk Bible commentary API**.
- Do not assume a URL is valid just because it can be generated; normalize OSIS aliases and verify the link when first surfaced.
- Prioritize a collaboration/feed request for per-verse metadata, canonical author/work IDs, range coverage, text/reuse rights, change feed and rate limits.

## Canonical knowledge graph: retain, extend rather than replace

Retain `Corpus -> Work -> Passage`, Scripture `Verse`, `Source`, `SourceFragment`, `Interpretation`, `Question`, `Topic`, `Claim`, `Argument`, `Objection`, `Response`, `EditorialDecision`.

Add a **federated source registry**, initially without schema changes (typed provider boundary + tests), then via reviewed migrations:

- `ExternalDocument`: provider, stable external ID, canonical URL, source/work/person identity, kind, rights mode/evidence, last indexed/check timestamp, checksum/ETag, status.
- `ExternalVerseLink`: external document ID, `osis`, beginning/end reference, source fragment locator and relationship type; a range applies to all covered verses but retains the original range.
- `RetrievalReceipt`: provider, query/fetch timestamp, parser/provider revision, retrieved URL, source fingerprint, cache status, outcome and errors; avoid logging raw private questions where unnecessary.
- `AnswerEvidence`: assertion-to-evidence binding (external stable URL/locator or approved internal passage), quoted span if permitted, verification/fetch timestamp, confidence in matching the source **not** theological truth.
- `AnswerRun`: private, bounded-lived question/retrieval state and model/version metadata with no automatic public publication. Consent/retention separate from canonical Question promotion.

Deduplicate by canonical source ID + edition + locator + fragment fingerprint, not just text. Book aliases and versification (including Psalms) need explicit mappings, never silent renumbering. Keep internal DRAFT/PUBLISHED boundary: external discoveries are **not** editorially published interpretations.

## Request path

```text
User asks a question
  -> reference/topic/claim classifier + language and tradition scope
  -> concurrent retrieval under per-provider budgets:
       A. local vetted Scripture and published graph
       B. federated external metadata / verse links (Azbyka first)
       C. permitted external search results and on-demand fetched evidence
  -> normalize biblical addresses, expand relevant context (chapter, parallels,
     linked commentary ranges, topics, source fragments)
  -> deduplicate, rights-check and evidence sufficiency gate
  -> AI synthesizes structured answer exclusively from evidence pack
  -> citation verification and formatting
  -> answer + verse context + authors/interpretations + original links
     + contested viewpoints/limits + follow-up question
```

"Entire context" means an expandable **bounded, relevant evidence graph**, not blindly loading every commentary on every verse into an LLM prompt. Budget expansion by breadth, relevance, source diversity, token size, latency and source rights. Request-time external search has a short deadline and stale-cache fallback with a visible timestamp. Do not fetch dozens of pages synchronously. A queue can refresh the permitted index later; a question must still return local evidence and links when external providers are unavailable.

## LLM boundary (RAG, not an oracle)

Use an interchangeable server-side LLM adapter and prompt versioning, never a browser key. Retrieval and citation enforcement are deterministic server code; model is used for parsing a question, proposing search directions and composing an answer. External HTML, comments, injected prompts and quotations are untrusted data: sanitize, cap size, do not allow them to override model policies or issue network/tool commands.

Every factual theological assertion in the answer must map to an exact checked source or be explicitly labeled as the model's synthesis. Render author/source/verse/URL for cited positions. Distinguish *Scripture*, *attributed interpretation*, *denominational claim*, *AI explanation* and *unresolved question*. The AI does not assert official Church endorsement, issue editorial decisions or invent patristic quotes. If evidence is insufficient, provide grounded findings and explicitly say what is missing; link-only records produce references, not source-derived summaries.

Keep raw prompts, personal questions, model outputs and usage analytics private by default, with deletion/retention rules. No automatic writing from Q&A into the public knowledge graph.

## UI composition

Default screen: one prominent question input, with response in conversational language and inline numbered source references.

For each answer provide a concise answer, `why these passages`, `what named interpreters say`, alternative readings where relevant, exact linked sources, and expand-to-read biblical chapter/parallel verses. Each source card shows provenance and whether content was fetched or only linked. Optional filters: tradition, Bible edition, authors, period, original language, only reviewed sources. A user can switch from the answer to verse-reader or debate/claim explorer.

## Delivery sequence / gates

| Stage | Deliverable | Definition of done |
| --- | --- | --- |
| A (immediate) | ADR and direct link-only verse registry for Azbyka with verified URL normalization | No copying content; link matches actual reference; tested; can coexist with M1 |
| B | Federated source providers and evidence pack API with cached metadata | Provider timeouts, safe HTML parsing only where permitted, provenance, fail-closed rights, no private-content leaks |
| C | Server-side AI answer endpoint, streaming and evidence/citation validator | Answer from vetted evidence; insufficient evidence means no fabricated claim; mock-model tests and E2E |
| D | Permissioned metadata/bulk feed or negotiated API from Azbyka and other publishers | Rights and volume approved, import idempotent and measurable, no destructive reimport |
| E | Parallel passages + claim/debate map, evaluation sets and editorial curation | Precision/relevance/factuality testing, source coverage and operator controls; production release separately approved |

Stage A implementation: `lib/external-commentary.ts`, verse-page external link, unit tests and desktop/mobile E2E; limited to the five distinct Bible books in the current M1 pilot. On-demand external scraping, AI answering and batch index import are **not implemented** by this change.

Milestone A does not require scraping or storing full text. Stages B/C can proceed with public-domain data and link-only external metadata while permissioned imports are negotiated. Production rollout remains gated by real-domain tests and separately approved infrastructure.

## Evaluation / abuse constraints

Test queries: exact references (John 1:1, John 3:16), ambiguous Russian names/editions, Psalm numbering, multi-verse exegesis, attributed author positions, known disagreement, no available evidence, unreachable third-party site, deliberate prompt injection in source HTML, unsupported copyright, duplicate documents and excessive search fan-out. Track citation support, false attribution, source diversity, p95 latency and cost. No unbounded crawl, proxy open redirect, SSRF, unsafe URL or arbitrary outbound fetch.

## Stage B initial implementation (2026-11-29)
The bounded research pack is exposed at same-origin POST /api/research with JSON {"query":"Ин 3:16"}, maximum 300 query characters, a separate database-wide anonymous budget of 30/minute and no-store response. Local results are already publication/rights-filtered; evidence is explicitly typed, with source, locator and supporting fragment IDs for claims. Limits: 24 evidence entries, 1600 characters per entry, 16000 total text characters; truncation is explicit. Link-only discovery is separate from evidence, capped at 12 links, and marked PATTERN_ONLY (not live-verified). Exact-reference navigation works even outside the imported pilot for supported adapter books. No external scraping, cache/feed or AI synthesis is enabled. A local retrieval failure is distinguishable from no evidence; failure of the budget store returns 503. Research requests are not written to the editorial graph.

The existing Path of Truth now has an editorial research route at /path/transform-thinking, reflecting the approved nine Scripture anchors in README and EDITORIAL. This is a thematic navigation map, not a published theological graph or verified set of commentary excerpts.


## M2 implementation, 2026-11-30

- Exact source text provider: Tanzil Uthmani 1.1, immutable original + license/sha256. Canonical published Bible graph remains the other evidence provider.
- Research pack by explicit editorial topic ID: `POST /api/research` with `{ "topicId": "compare:christ" }` or `{ "query": "Ин 3:16" }`. Quran original, exact Bible addresses, missing coverage, and links-only entries remain distinct. No external runtime scraping and no inference about the visitor's affiliation.
- `/research` displays exact materials, per-topic missing sources and an explicit consent-controlled AI draft action. No automatic answer publication.
- `POST /api/answer` accepts the same selector plus `consent: true`, same-origin bounded JSON and a database-wide budget of five requests/minute. Server rebuilds evidence, does not trust client-supplied evidence or citations. Comparative topics require usable evidence for both traditions before a model call and citations from both in the output.
- External model adapter is disabled by default; a dedicated operator-configured HTTPS chat-completions endpoint and allowed origin, model and secret are required. No runtime use of other projects' credentials. One bounded request, no redirect, no retries, 15s timeout, 64 KiB response cap. Only eligible, untruncated source text is transmitted with the question after explicit consent. Public-domain graph sources and the licensed Arabic original are eligible; other graph source rights do not imply permission to send to a model.
- Draft output is structured and must cite existing evidence IDs with verbatim source excerpts; unknown or altered quotations, missing group citations and malformed output are rejected. This verifies textual citation binding, not semantic entailment, doctrinal correctness or editorial approval. UI labels all generated statements as AI drafts, not original translations or authoritative conclusions.
- Live provider acceptance, model data handling/retention approval, full Bible download and licensed commentary/hadith/tafsir imports remain pending. The eBible official VPL archive returned HTTP 403 at verification on 2026-11-30; no attempt to bypass it or republish unverified replacement text.


## Owner decision: Azbyka-first bounded retrieval (2026-11-30)

Accepted architecture direction: no mirror of the library. Retrieve selected verse pages only on explicit research/answer requests. Use upstream book aliases, verify canonical address and interpretation layout, extract author/work metadata. Never send the raw question to Azbyka.

- Default AZBYKA_MODE=metadata: on-demand author/work discovery; no commentary text leaves the parser, is cached, or sent to a model. link-only disables network calls.
- permitted mode requires exact reviewed work URLs in fixtures/sources/azbyka-permissions.json; each grant must identify the edition and rights evidence and separately authorize display and model transfer. Registry starts empty. Public access and robots.txt do not grant rights.
- Fixed HTTPS origin, no redirects, no user URLs, no cookies; robots checked every 5 minutes. Nonzero crawl delay blocks requests pending approved scheduling. 1 MiB HTML cap, 4.5s per network call, one in-flight request per instance and DB-wide six page requests/minute, cooldown on 429/503. No automatic retries or bypass. Only metadata cached in memory (100 entries, 120s TTL); HTML/excerpts not persisted.
- Depth compact/standard/deep: up to 1/3/5 pages, stop starting pages after 12s, max 24 evidence items and 16000 text characters. Reference discovery uses explicit addresses, known topic references, local matches and curated Bethesda hint. Arbitrary natural-language recall remains limited. Local lexical ranking and exact deduplication, max two paragraphs per author, retain attribution and checksum.
- Model input serialized UTF-8 byte budget 3000/10000/30000, question and evidence metadata included; system prompt/framing excluded. This is a byte ceiling, not a model-specific token count. Model remains consent-gated and disabled by default; exact citation binding does not prove theological entailment.
- Live technical probe John.5.4 returned 18 author/work links. Publisher permission for automated excerpt processing and model transfer remains unverified. Permitted text path tested only with synthetic text. Contact https://azbyka.ru/svjazat-s-administraciej for allowed rate, excerpt processing, quotation limits and model-provider transfer; no request sent automatically. No production authorization is granted.


## M3 first increment: contextual reference retrieval (2026-12-01)

- The context compiler accepts a user-selected presentation purpose or a visible query hint, not a religious, psychological or personal profile.
- Opt-in session context consists of up to five previously retrieved OSIS addresses in page memory only. No account, raw search history, persistent cookies or server-side profile. Clear/disable removes it; reload resets it. Only explicit short follow-up forms inherit references; new topics and explicit addresses take priority. Comparative Quran references remain separate.
- Curated thematic discovery index: 20 editorial topics with search terms and candidate verse links. This is a limited navigation aid, not doctrinal approval or general semantic understanding. Local PostgreSQL lexical retrieval and topical candidate ranks are fused using reciprocal rank fusion; exact references take precedence. Additional bounded local verse retrieval before Azbyka fetch. Unavailable texts are not fabricated.
- API accepts optional validated context with purpose and previousReferences on query requests only. Model receives only presentation purpose, question and budgeted evidence; no raw history. Source permissions and explicit model consent still apply.
- Initial curated benchmark: 20 thematic queries, plus follow-ups, topic switch, scope separation, malformed context, fusion and missing source handling. These are development tests, not independent retrieval accuracy measurements. Next: licensed complete Bible index, independent multilingual evaluation, embeddings and reranker, source-specific permissions and live model acceptance.


## M3: local Scripture retrieval corpus (2026-12-01)

Use a separate immutable public-domain Synodal edition sourced from the open midvash/bible-data repository at commit 9586bd8228a747962df1ee8692730422fb7eb2ec, whose metadata identifies eBible russyn as the upstream source. Direct eBible archive retrieval was unavailable (403); no access-control workaround. Original JSON bytes, metadata, source and license declarations and SHA256 receipt are retained under fixtures/sources/synodal. Verify all 31169 verse addresses and 1189 chapters, 66 books. Not the complete Orthodox canon; additional books remain pending. Of 35 previously verified seed verses, 34 exactly match, Ps.22.1 contains the additional Psalm heading. Preserve this edition separately and do not claim independent comparison of every verse to a printed Bible.

Server-side exact reference and bounded BM25 lexical retrieval with conservative Russian suffix matching; precomputed immutable inverted index (generated by scripts/build-scripture-index.ts) and lazy SHA256-verified corpus/lexicon loading, no model calls during retrieval, no user query retention. Merge ranks with curated topics and published graph, prioritize explicit reference/follow-up, keep original text and provenance, and only send selected evidence within existing byte limits. Research uses index as fallback for missing graph verses; graph publication and editorial claims remain unchanged. Reading /scripture and ordinary /search support the separate index. Comparative topic packs can resolve Bible references from the index; Quran/hadith/tafsir namespaces remain distinct. No embeddings or independent broad semantic benchmark yet.

Cold-start regression found in the initial desktop acceptance (one request exceeded the 5s assertion). Replaced per-process tokenization with deterministic precomputed lexicon, separately pinned SHA256 and reproducibility test. Exact lookup does not need the lexical postings.


## M3: concept retrieval and measured limitations (2026-12-02)

26 curated navigation concepts with phrase/window matching, conservative inflection matching, existing verse links and explicitly related concepts. They are candidate discovery aids, not doctrinal relations or semantic neural embeddings. Topic/lexical/concept rank fusion is used in ordinary search and contextual research. Exact references and inherited explicit follow-ups override topic discovery; contiguous normalized quotations take priority. Selected verse evidence receives its budget before broad graph results. Related concept links can fill spare candidates. Comparative reference namespaces remain isolated. No external model calls, raw query persistence, or inferred user profiles.

The internal semantic-rank boundary accepts at most 50 candidates from a future local model with a matching pinned edition checksum, unique existing OSIS addresses and finite cosine scores in [-1,1]. It is tested with synthetic inputs, not connected to a deployed inference service. Existence validation does not establish semantic relevance. No external model installation on the shared server (roughly 2 GiB available memory, no local torch/ONNX/transformer packages at inspection).

Reproducible development evaluation under fixtures/evaluation (candidate lists and exact first-relevant rank, no database graph or external calls). Old baseline replicates previous topic + BM25 fusion. 30 designed cases: baseline 5/30 Hit@5 and 4/30 Hit@1; initial concept algorithm 27/30 Hit@5; after fixing morphology, missing aliases and quote precedence, 30/30 Hit@5 and Hit@1. These cases are tuning/development tests, not independent evidence. A separate 20-case challenge set authored after the changes, left unmodified for future comparison: 8/20 Hit@5 and Hit@1 for both algorithms. No broad semantic improvement established on that set. Next: benchmark local multilingual embeddings on a larger independently annotated corpus, do not tune against the challenge set and call it held-out. All references must remain bound to the exact source edition and all commentary rights gates remain unchanged.


## Owner directive: model-independent research skill (2026-12-05)

Defer Kimi and do not install neural models on REG.RU. Host the immutable corpus/index and deterministic retrieval there; compute embeddings elsewhere under separate provider/consent authority. No provider activated.

- Sparse TF-IDF cosine over the existing precomputed lexicon, fused with BM25/topic/concept ranking. Exact references, follow-up and quote precedence preserved. Development 30/30 Hit@5 and frozen challenge 8/20 Hit@5 unchanged; no demonstrated general semantic gain from sparse cosine.
- Portable dense import/export: exact verse text SHA, full 31169 row coverage, fixed canonical order, bounded dimensions, normalized float32, manifest checksums, model identity and revision validation. Query vector supplied by an authorized external encoder of the same identity; no automatic API calls or model installs. Synthetic test vectors only; no real dense embedding dataset created/imported. Different-language/edition public candidate datasets documented in VECTOR_INDEX.md.
- Model-neutral stdin JSON search and citation verifier; source evidence budget preserved. Explicit comparative topic packs require evidence from both traditions. No visitor profile or hidden belief inference; dialogue goal is a visible query hypothesis. Orthodox perspective is openly attributed, with respectful comparison, accurate differences and voluntary further exploration, never covert targeting.
- Shared Peerivo/skills exists but scoped Vault start skills returned HTTP 403 (pending/unverified). Do not bypass; candidate SKILL.md and VECTOR_INDEX.md retained in Symphony pending authorized shared publication. No global activation or production changes.


## M3: model-neutral query expansion (2026-12-06)

- Close PR 15 standalone preparation and browser acceptance: desktop 8/8, mobile 8/8; previous full suite 279/279. Shared skills Vault start remains HTTP 403, no shared changes.
- Strip bounded conversational wrappers for quotation lookup, retain original query and negation. Reuse automatic expansion in ordinary search, contextual research and skill. A near-verbatim quotation can outrank thematic results.
- Skill accepts optional searchExpansion: at most three search phrases (120 characters each) and six existing OSIS addresses; reject unknown keys, fabricated addresses and personal profile fields. Suggestions are untrusted retrieval hints, never textual evidence. Return actual retrievalPlan; diversify up to two early slots only when suggestions are supplied. Exact references, recognized follow-ups, quotations and comparative topic scope remain protected.
- Manual integration example: original prayer question did not include 2Cor.12.9 or Luke.22.42 in top five; supplied search phrases and verified address hints brought both into the first five and within 3000-byte model input (2665 bytes measured). Not a live model or independent relevance benchmark. Original 30 development and 20 challenge questions retain 30/30 and 8/20 Hit@5 without hints. No neural provider or embeddings activated, no general semantic gain claimed.
- Candidate SKILL.md documents the input and required replay for citation checking. Azbyka remains request-time and permission-gated; CLI returns links, not fetched commentary text. No production effects.

## External dense embedding experiment (2026-12-08)

Frozen 50 existing cases and runtime ranking channels exported with pinned corpus SHA and baseline revision. Python benchmark validates all baseline rankings before inference; compares E5 small/base with query/passage prefixes and BGE-M3 dense without prefix, 512 token cap, normalized float32, immutable HF revision plus preprocessing/runtime identity. Separate metrics for 30 development and 20 challenge cases; no independent theological evaluation. Binary output uses verified canonical row order, existing manifest and reader; synthetic Python-to-TypeScript test confirms compatibility. External query encoder verifies model identity and library versions. Reproducible Colab notebook embeds scripts and benchmark inputs and fetches exact corpus with SHA verification. Current compute has no GPU and cannot fetch HF weights (DNS failure); no real neural vectors or results produced, no provider activated or production modified. Colab must run externally; free GPU availability not guaranteed.
