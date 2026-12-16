# ADR-0027 — Single-pass search and preliminary synthesis pilot

2026-12-16. Compare fixed ten cases (1,12,18,22,31,41,51,61,71,80) from public-search-100.tsv; direct Cloud.ru GigaChat, no gateway or production changes. Single-pass prompt asks for query expansions, references and preliminary statements with literal quotes. Local lookup and citation verification are independent of provider. Exact quotation validation is not semantic or theological verification.

## Observed results

| Mode | Successful provider requests | Median provider latency | Top-five reference hit |
|---|---:|---:|---:|
| Meaning only + local retrieval | 10/10 | 7849 ms | 3/10 |
| Meaning + model references | 7/10 | 8814 ms | 6/10 |
| Meaning + references + draft | 9/10 | 16607 ms | 7/10 (merged retrieval) |

Single-pass: 3 quote-verified drafts, 4 citation failures, 2 invalid answers, 1 timeout (45009 ms). Local expansion alone hit 8/10, model references 7/10, current model-first fusion 7/10; these are fixture matches, not exhaustive relevance judgments. Local processing median 24 ms. Successful provider latency range 11723–37494 ms. Raw reports remain private at /var/tmp/symphony-paired-20261216.json and /var/tmp/symphony-single-20261216.json.

## Decision

Do not promote experimental single-pass generation as default. Prefer one planning call followed by verified local retrieval, immediate source display and cached editorial summaries. Offer grounded synthesis separately. Improve fusion and dense retrieval against a frozen evaluation set; do not tune individual questions. Benchmark a compact planning prompt and measure provider failure status before production rollout. No claim of live acceptance or deployment.
