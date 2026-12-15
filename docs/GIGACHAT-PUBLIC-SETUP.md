# GigaChat 4 / Cloud.ru setup
2026-12-15. Selected provider Cloud.ru Foundation Models; model GigaChat/GigaChat-4-708B-A41. Official catalog lists it as free Preview, subject to availability and quotas. API documentation https://cloud.ru/docs/foundation-models/ug/topics/api-ref__specs. No previous project keys reused. Create a dedicated service API key for Symphony in Cloud.ru console, store securely on server only. Never paste key in chat or commit it.
Non-secret configuration for the existing operator-owned provider:
SYMPHONY_AI_ENDPOINT=https://foundation-models.api.cloud.ru/v1/chat/completions
SYMPHONY_AI_ALLOWED_ORIGIN=https://foundation-models.api.cloud.ru
SYMPHONY_AI_MODEL=GigaChat/GigaChat-4-708B-A41
SYMPHONY_AI_ENABLED=true
SYMPHONY_PUBLIC_AI_ENABLED=true
SYMPHONY_AI_API_KEY must be supplied through the approved secret mechanism. Current public service is isolated to localhost; enable only approved provider egress through a dedicated model gateway or narrowly controlled network policy. Do not remove the sandbox generally. Do not enable public AI before a successful authenticated test and a provider quota review. Explicit consent required, maximum three public AI requests per minute, each up to two model calls (planner and synthesis). Existing 30s reverse proxy deadline needs verification against two bounded calls. On model failure retain sources, not invented answer. No paid fallback. Live model not yet tested.
