# ADR-0028 — Source-first search and separately requested synthesis

2026-12-16. Owner approved optimization after single-pass generation pilot. Compact planning is explicitly opt-in (SYMPHONY_COMPACT_SEARCH_ENABLED and existing public AI gate), uses 650 output tokens and a 22-second request deadline, no second provider call by default. Local BM25 and sparse-vector search of the proposed phrases is independent of model-proposed addresses. Both lists are validated against the pinned Scripture corpus and combined by reciprocal rank fusion. Exact verses, exact quotes and existing editorial drafts can bypass the provider. On planner failure return labelled preliminary local candidates, not an invented answer. Existing consent and rate limits preserved. Optional explanation uses bounded server-resolved corpus addresses, a new consent-gated request and existing literal citation checks; sources stay displayed. No automatic publication or claim of theological verification. Summaries remain separate editorial drafts bound to original text hashes: 23/385, 362 pending.

## Observations

Replay of saved paired and single-pass reports, no new model calls: equal RRF preserves 6/7 top-five fixture hits on successful paired combined plans; improves model-first fusion from 7/9 to 8/9 on successful expanded single-pass plans (8/10 including provider failure). Local-only on that latter sample also hit 8/9. Development replay only, not independent validation.

Compact prompt live pilot (prior diagnostic run, 45-second bound): 3/3 responses, provider latencies 18497,10844,13718 ms; merged Hit@5 2/3; warm local processing 34,29 ms, first cold run 1796 ms. The prompt did not establish latency improvement. New 22-second limit is an operator design choice, not a measured SLA.

E5 archive transfer still blocked by inaccessible original bytes. Existing safe editorial routing is retained; no persistent cache of unreviewed answers or private questions. No deployment, no production flags changed. Vault preflight DEGRADED is replay-only (replay_credential_not_configured); restricted Vault replay not attempted.
