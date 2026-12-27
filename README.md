# Peerivo Symphony / Симфония

**Симфония 3.0 · 27.12.2026** · [Открыть поиск](https://symphony.peerivo.net/) · [Попробовать отбор поста](https://symphony.peerivo.net/?demo=telegram) · [Векторный поиск 2.0](docs/SEARCH-V2.md) · [Сбор вопросов 1.0](docs/SEARCH-V1.md)

Реализован [отбор избранных вопросов для Telegram](docs/TELEGRAM-V3.md) с двумя решениями владельца. В демонстрации нет отправки. Рабочий бот подключается отдельно. Уведомления о сборе остаются выключенными.

«Симфония» — provenance-first корпус Писания, толкований, Предания, вопросов, диспутов и межконфессиональных/межрелигиозных разборов.

[Проверка диалога и поиска на 124 открытых вопросах](docs/DIALOGUE-20261227.md) · [Сравнение с версией 3.0](experiments/results/dialogue-replay-20261227.json)

## Каноническая модель

Базовый контентный путь:

`Corpus → Work → Passage`

Scripture, святоотеческие тексты, соборы, конфессиональные документы, другие религиозные традиции, статьи и медиа находятся в одном графе, но не смешиваются как один тип источника.

Базовый путь знания:

`Passage → Interpretation → Topic → Claim → Argument → Objection → Response → SourceFragment → Person → EditorialDecision`

- Verse — специализированный индекс над Passage для мест Писания.
- Interpretation — универсальное толкование/позиция с обязательным происхождением.
- Question — постоянная сущность графа, а не одноразовый поисковый запрос.
- один Question может быть связан с несколькими Passage и Topic;
- Claim хранит конкретное утверждение и его автора/традицию/источник;
- Argument, Objection и Response формируют карту диспута;
- SourceFragment указывает точный фрагмент текста, страницу или таймкод;
- EditorialDecision фиксирует редакционную/богословскую проверку;
- PopularitySignal поднимает часто задаваемые вопросы без публикации персональных поисковых логов.

## «Путь истины»

Это блок внутри Симфонии, а не отдельный продукт:

`Question/Claim → места Писания → толкования → позиции → аргументы → возражения → ответы → статус расхождения → первоисточники`

Статусы позволяют отличать обычное расхождение от различия терминов/текста и от реально неразрешённого возражения.

## Страница места Писания

1. текст, редакция и контекст;
2. параллельные места;
3. толкования с provenance;
4. самые частые вопросы;
5. «Путь истины»;
6. карта диспута;
7. точные первоисточники.

## Хранилище

Основная БД: PostgreSQL / Supabase Postgres. Полнотекстовый поиск сначала PostgreSQL FTS/trigram; pgvector — дополнительный semantic-recall слой. Отдельный search/graph engine добавляется только после измерения корпуса и нагрузки.

Полные оригиналы и тяжёлые медиа — object storage. В Postgres — нормализованные Passage/SourceFragment, связи, provenance, права, редакционные решения и поисковые индексы.

## Ingestion

Канонический pipeline:

`Submission → Intake → Classification → Extraction → Fragmentation → Linking → Review → TheologicalReview → Publication → Corrections/Versions`

Каждый импорт имеет source identity, canonical URL, rights status/evidence, checksum, parser version и адресуемый locator. FULL_TEXT разрешён только для PUBLIC_DOMAIN, LICENSED или PERMISSION_GRANTED.

«Азбука веры» зарегистрирована как приоритетный источник, но до фиксации прав работает в LINK_ONLY / metadata-only режиме.

## M1

M1 должен дать:
- каноническую схему корпуса и редакционных ролей;
- rights-gated ingestion;
- единый поиск «стих / цитата / вопрос / мне сказали, что…»;
- превращение повторяющихся вопросов в узлы графа;
- страницу стиха с «Главное по этому месту» и «Путь истины».


## Проверенный читательский инкремент: контекст стиха

- Страница стиха показывает доступные опубликованные стихи рядом с выбранным (не далее двух номеров с каждой стороны).
- Переходы к предыдущему и следующему стиху не перескакивают через отсутствующие в пилоте номера.
- Контекст не смешивает главы, произведения/редакции и не раскрывает черновики или тексты без права публикации.
- Это навигация по доступному пилотному корпусу, не заявка на полный текст главы.
- Unit + PostgreSQL integration + desktop/mobile Playwright покрывают этот сценарий. Изменение не требует миграций и само не развёртывается в production.
## Преобразование мышления и сердца

Долговременное направление «Пути истины»: исследовать, как человек учится желать и делать добро, через осмысление, Евангельскую Истину, молитву, практику и изменение привычных реакций. Использовать существующие сущности Passage, Interpretation, Topic, Question, Claim и EditorialDecision; не создавать отдельный продукт. Тематические опоры: Лк. 6:45; Рим. 12:2, 12:21; Флп. 4:8; Мф. 5:44, 7:16–20; Гал. 5:22–23; Ин. 8:32; 2 Кор. 3:18. Святоотеческие толкования добавлять с проверяемыми источниками и правами; не выдавать гипотезы о подсознании за богословское учение. Практическая проверка — наблюдаемые плоды (мысли, согласие с ними, действия, восстановление доброжелательности), а не оценка достоинства человека или благодати.

## Ислам и православное христианство

В «Пути истины» развивается добровольный сравнительный маршрут: единство Бога, Мария, Христос, откровение, Крест и Воскресение, намерение и духовная жизнь. Коран, хадисы, тафсиры и православные источники будут включаться с раздельной атрибуцией и проверкой прав. Первый каталог доступен в /path/islam-and-orthodoxy; поиск поддерживает явные ссылки «Коран 3:45» и «Бухари 3443». Это навигация, не полный корпус и не готовый богословский ответ.


### Арабский Коран: проверенный источник текста

Встроен полный дословный арабский корпус Tanzil Uthmani 1.1 (114 сур, 6236 аятов), отдельно от OSIS Библии. Страницы /quran, поиск по явному адресу и API исследования используют одну версионированную редакцию. Оригинальные байты, атрибуция, лицензия и SHA-256 зафиксированы в репозитории. Современные переводы, хадисы и тафсиры пока доступны только как ссылки: для публикации текстов необходима отдельная проверка конкретных изданий.


### Исследование и ИИ

`/research` — сбор доказательных материалов по вопросу или явной теме (сравнительное богословие, преобразование мышления и сердца). Текст, ссылка и отсутствие материала имеют разные статусы. `/api/answer` поддерживает согласованный серверный AI-провайдер и проверку цитат; по умолчанию выключен. Для сравнительных тем требуется доступный текст обеих традиций. Черновик ИИ не является редакционным заключением. Конфигурация и ограничения описаны в ADR-0002; подключение живого провайдера и production отдельно согласовываются.


### Азбука веры — основной внешний источник толкований

Принята федеративная архитектура: получаем страницы отдельных стихов по запросу, разбираем авторов и ссылки без ИИ, отбираем разрешённые абзацы, удаляем дубли и ограничиваем размер пакета до передачи модели. Полная библиотека не копируется. По умолчанию работает получение метаданных; права на конкретные тексты и передачу ИИ фиксируются отдельно. Глубина регулируется на странице исследования. См. ADR-0002.


### Контекстный поиск (M3)

На странице исследования можно выбрать цель запроса и добровольно включить контекст текущего диалога. Контекст — до пяти предыдущих адресов Писания, только в памяти открытой страницы. Тематический указатель, точные ссылки и лексический поиск объединяются до получения страниц Азбуки. Это первый ограниченный этап гибридного поиска; персональные профили и долговременная память не реализованы.


### Индекс Синодального перевода: 66 книг

Отдельный локальный индекс 31 169 стихов и 1 189 глав из открытого midvash/bible-data, зафиксированная ревизия и исходные байты. Полнотекстовое BM25-ранжирование с простыми русскими словоформами, точные адреса, объединение с тематическими подсказками и редакционным графом; чтение главы по /scripture. Издание не является полным православным составом Библии. Стартовый редакционный корпус сохранён отдельно; толкования по-прежнему получаются с Азбуки только по запросу.


### Смысловые понятия и оценка поиска

35 локальных понятий со связанными библейскими адресами расширяют тематический словарь и BM25. Точная ссылка, контекст продолжения разговора и близкая к дословной цитата имеют приоритет. Поисковые гипотезы видны пользователю и не являются богословскими утверждениями или выводами о личности. Нейросетевая модель пока не подключена. Воспроизводимая проверка: node --import tsx scripts/evaluate-concept-search.ts [fixtures/evaluation/concept-challenge-v1.json].


### Независимый от модели скилл исследования Писания

Кандидат общего скилла: skills/peerivo-scripture-research/SKILL.md. Скилл выполняет поиск по проверенной sparse TF-IDF базе и принимает готовый dense-индекс, рассчитанный вне REG.RU. Скрипт не вызывает внешнюю модель: node --import tsx scripts/scripture-skill.ts (JSON на stdin). Поля query, context, maxBytes, optional topicId и queryEmbedding; ответ содержит modelInput, evidence, commentaryLinks, goal. Повторный запуск с answer проверяет точные цитаты. Инструкция импорта: skills/peerivo-scripture-research/VECTOR_INDEX.md.

Скилл поддерживает необязательный searchExpansion (до 3 поисковых фраз и 6 существующих адресов OSIS), проверяемое расширение запроса и retrievalPlan; внешние модели не вызываются автоматически.

### Внешний эксперимент с эмбеддингами

[Открыть Colab](https://colab.research.google.com/github/Peerivo/symphony/blob/main/experiments/symphony-embedding-benchmark.ipynb).
Выбрать GPU и выполнить все ячейки. Платные API не требуются, доступность бесплатной GPU не гарантирована. Сравнение multilingual-e5-small, multilingual-e5-base и BGE-M3 на 31 169 стихах и 50 ранее размеченных вопросах: отдельно dense и гибридный RRF, Hit@1/5/10, MRR@10, время загрузки, расчёта корпуса, батча вопросов и поиска. 30 вопросов использованы в разработке, 20 — дополнительный challenge; независимой экспертизы нет. Готовые float32-базы совместимы со штатным reader.

Внешняя машина: установить sentence-transformers==5.1.2, transformers==4.57.1, huggingface-hub==0.35.3 и совместимый PyTorch; python scripts/embedding_benchmark.py --out NEW_DIR --device cuda --batch-size 32. Для повторения использовать --revisions PATH/revisions.json. Проверка без моделей: python3 scripts/embedding_benchmark.py --validate-only; python3 -m unittest discover -s tests -p test_embedding_benchmark.py. Ноутбук воспроизводится python3 scripts/create_embedding_notebook.py. После расчёта python scripts/encode_scripture_query.py --index MODEL_DIRECTORY --device cuda принимает вопрос на stdin и выдаёт JSON для scripture-skill.ts. Версии энкодера и библиотек должны совпадать. Не выбирать модель исключительно по малой challenge-выборке. E5-small рассчитан внешне; сводка сохранена, бинарная база не установлена. E5-base успешно измерен, BGE-M3 требует повторного запуска после исправления загрузки весов; REG.RU не выполняет инференс.

### Продолжение сравнения: E5-base и BGE-M3

[Colab E5-base](https://colab.research.google.com/github/Peerivo/symphony/blob/main/experiments/symphony-e5-base-benchmark.ipynb) · [Colab BGE-M3](https://colab.research.google.com/github/Peerivo/symphony/blob/main/experiments/symphony-bge-m3-benchmark.ipynb). Выбрать GPU, выполнить все ячейки и сохранить отдельные файлы результатов. E5-small не пересчитывается. Исторический корпус, 50 вопросов и RRF зафиксированы для сопоставимости; они не обозначают текущий улучшенный runtime. [Сводка E5-small](experiments/results/benchmark-summary-20261208.json). Векторы экспортируются отдельно до завершения сессии Colab.

Набор из 100 естественных формулировок: node --import tsx scripts/evaluate-natural-search.ts. Разметка частичная, большинство вопросов синтетические; 20 использованы для развития, 80 не являются независимой внешней экспертизой. Измеряется поиск стихов, не качество толкований или ответов.

### Результаты 14 декабря 2026 года

E5-base: полный отчёт в experiments/results/e5-base-benchmark-results-20261214.json, GPU, 31 169 стихов, 50 запросов. Challenge hybrid Hit@1=10/20, Hit@5=11/20, Hit@10=11/20, MRR=0.51. E5-small hybrid Hit@10=10/20. BGE-M3: первый прогон PARTIAL, отсутствие safetensors в main; сохранён отчёт об ошибке. По умолчанию зафиксирован проверенный коммит конвертации Hugging Face https://huggingface.co/BAAI/bge-m3/commit/9a0624b896d81da7492a910ffa53731274b6cf3d (safetensors, trust_remote_code=False); повторный GPU-прогон необходим. Веса и векторные базы не импортированы.

### Многоуровневое исследование и PostgreSQL
[ADR-0003](docs/ADR-0003-RECURSIVE-KNOWLEDGE.md): bounded standard/deep в API и skill, 292/292 тестов и полный тестовый импорт. Рабочая БД и переключение требуют проверки и разрешения.

### Consensus search and edition registry
See [ADR-0004](docs/ADR-0004-CONSENSUS-EDITION-REGISTRY.md) for experimental consensus, preserved legacy DB migration, saint-only corpus policy and benchmark limitations.

### Semantic planner and differentiated commentary
See [ADR-0005](docs/ADR-0005-SEMANTIC-PLANNER-AUTHORITY.md). Planner is opt-in via operator configuration and answer consent. External-source fixture and blind review tools included; no live model evaluation claimed.

### Apologetic research corpus (draft)
[28 disputed-passage cards](fixtures/apologetics/README.md) with documented positions, Orthodox response summaries and source links. [Machine-readable corpus](fixtures/apologetics/disputed-passages-v1.json). Not published or normative evidence; review required. Original diagnostic 2/18 baseline, 4/18 consensus; expanded 28-question diagnostic 4/28 and 7/28. See ADR-0006.

### Apologetic draft storage and navigation
[ADR-0006](docs/ADR-0006-APOLOGETIC-DRAFTS.md). Offline discovery: node --import tsx scripts/search-apologetics.ts "Мф. 1:25". Draft links never count as normative evidence.

### Known answers first
[ADR-0007](docs/ADR-0007-KNOWN-ANSWER-ROUTING.md): 38 draft cards, 114 formulations, semantic intent routing and model-neutral ID catalogue. API returns matching stored drafts without external inference. CLI: node --import tsx scripts/known-question-catalog.ts.

### Final model comparison
[Colab: BGE-M3 Scripture and E5-base/BGE-M3 known questions](https://colab.research.google.com/github/Peerivo/symphony/blob/main/experiments/symphony-final-model-comparison.ipynb). See [ADR-0008](docs/ADR-0008-EMBEDDING-SELECTION.md). E5-small archived from active comparison. Actual GPU result pending.

### Selected encoder
[E5-base decision (ADR-0009)](docs/ADR-0009-SELECT-E5-BASE.md). Archived complete combined benchmark. Question index candidates only: python3 scripts/export_known_question_index.py --out QUESTION_INDEX; node --import tsx scripts/search-known-question-index.ts QUESTION_INDEX < embedding.json. No runtime model deployed.

### Question verification and index exchange
[ADR-0010](docs/ADR-0010-KNOWN-QUESTION-VERIFICATION.md). [One-time E5 question index export in Colab](https://colab.research.google.com/github/Peerivo/symphony/blob/main/experiments/symphony-e5-question-index.ipynb). Import with node --import tsx scripts/import-known-question-bundle.ts FILE NEW_DIR. Model/rule suggestions require confirmation.

### Real E5 question index and incremental expansion
[ADR-0011](docs/ADR-0011-REAL-QUESTION-INDEX.md). Validated base bundle archived; import with scripts/import-known-question-bundle.ts, use SYMPHONY_QUESTION_VECTOR_DIR. Additional 60 formulations: python3 scripts/export_known_question_index.py --delta --out NEW_DIR; use SYMPHONY_QUESTION_DELTA_DIR. Optional HTTPS encoder adapter requires SYMPHONY_QUESTION_ENCODER_ENABLED=true, SYMPHONY_QUESTION_ENCODER_ENDPOINT, SYMPHONY_QUESTION_ENCODER_ALLOWED_ORIGIN, operator index dir, and consent-gated verifier. No live service enabled.

### Patristic catalogue and full-text pipeline
[ADR-0012](docs/ADR-0012-PATRISTIC-CORPUS.md). Read-only MCP metadata pilot: 3 authors, 551 source records, 90 commentary records, 153 verse links. For independently authorized texts: python3 scripts/prepare_patristic_corpus.py --sections SECTIONS.json --grants GRANTS.json (plan only); add --out PREPARED to prepare, then python3 scripts/patristic_vector_index.py --prepared PREPARED --grants GRANTS.json --encode NEW_INDEX --device cuda on approved compute. No approved texts or actual patristic vectors yet.

### First full historical patristic text
[ADR-0013](docs/ADR-0013-FEOFAN-FULL-TEXT.md). Wikisource revision 5661984, Feofan 1863: 33 sermons / 398 paragraphs / 725 verse links. Offline: printf '{"query":"Как познавать христианство через жизнь?"}' | node --import tsx scripts/patristic-research.ts. Restore full text: node --import tsx scripts/patristic-research.ts --section feofan1863-19. Source excerpts are candidates; optional consent-gated AI drafting requires explicit operator configuration.

### Consolidated patristic index export
[ADR-0014](docs/ADR-0014-DAILY-READINGS-AND-INDEX-EXPORT.md). 385 Feofan sections, 881 paragraphs. Run [Colab](https://colab.research.google.com/github/Peerivo/symphony/blob/main/experiments/symphony-patristic-e5-export.ipynb), return symphony-patristic-e5-bundle.zip. Validate: python3 scripts/validate_patristic_bundle.py FILE [--out NEW_DIR]. No existing Bible or base question vectors recomputed.

### Direct Feofan daily readings
[ADR-0015](docs/ADR-0015-DIRECT-FEOFAN-READINGS.md): full 1881 reflection by canonical verse address first, thematic fragments second. 5895 distinct linked verse addresses. No vector or external model needed for direct lookup.

### Feofan direct commentary catalogue
[ADR-0016](docs/ADR-0016-FEOFAN-CATALOGUE.md): 2155 Russian commentary metadata records, 2387 direct links, 2368 canonical verse addresses. Link-only sources remain separate from local historical full texts.

### Verified patristic E5 replay
[ADR-0017](docs/ADR-0017-PATRISTIC-DENSE-REPLAY.md). Actual 750 fragment vectors and 60 delta question vectors validated locally; optional CLI patristicEmbedding and SYMPHONY_PATRISTIC_VECTOR_DIR after approved bundle import. Direct verse lookup is primary. Server artifact installation pending.

### Expanded core author direct catalogue
[ADR-0018](docs/ADR-0018-CORE-DIRECT-CATALOGUE.md): first 500 records each for Chrysostom, Theophylact, Theodoret; 1500 metadata records, 2398 links, 2387 distinct local canonical addresses. Feofan and original full texts preserved.

### Public read-only search preview
https://symphony.peerivo.net/ — simple search without an account. [ADR-0019](docs/ADR-0019-PUBLIC-SEARCH-PREVIEW.md). Direct verses and historical reflections, link-only commentary catalogue, clearly marked editorial drafts. No external AI or saved history.
