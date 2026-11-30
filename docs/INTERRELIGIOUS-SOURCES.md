# Comparative sources: first discovery catalog

Owner direction 2026-11-30: include Quran, hadith and tafsir alongside Christian sources and offer a transparent voluntary introduction to Orthodoxy. The comparative route is educational; no personal religious affiliation inference, conversion tracking, deception or claims of equivalence.

Link destinations checked on 2026-11-30 by public page inspection, not by runtime retrieval:
- Quran.com: /112/1, /3/45, /19/21, /4/157, /4/171 (An-Nisa), /5/46, /5/48 (Al-Ma'idah).
- Sunnah.com: /bukhari:1 and /bukhari:3443 (Sahih al-Bukhari; Sunni collection).
- Quran.com: /4:171/tafsirs/en-tafisr-ibn-kathir and /112:1/tafsirs/en-tafisr-ibn-kathir (English abridged Ibn Kathir; the latter covers 112:1–4).
- Orthodox Church in America, Orthodox Faith: one divine nature, Incarnation, Resurrection; Symbol of Faith.

The discovery catalog does not copy the linked translation, hadith, or tafsir text, claim permission, guarantee future link availability, or treat a catalog link as evidence. Biblical links point to local search (35-verse pilot). Missing corpus text is not absence from Scripture.

Next: per-edition source/rights registry for additional editions; translation identity and verse numbering; Sunni/Shia hadith collection, book, edition, isnad/matn and grading provenance; tafsir author/edition and range; verified source fragments and editorial comparison edges; evidence-bound answers. Only then enable model synthesis with separate provider authorization. No schema changes or runtime external requests in this increment.


## Licensed Arabic Quran (M2 source provider)

- Edition: Tanzil Quran Text (Uthmani, Version 1.1), retrieved 30 November 2026 from the official [download](https://tanzil.net/download/).
- Exact request recorded in `fixtures/sources/tanzil/download-url.txt`; raw source retained byte-for-byte in `quran-uthmani.txt`.
- SHA-256: `6933e133dd56db778c801bf738848454e43648105a151e8d84d86a7cae39ec5f`.
- [Terms](https://tanzil.net/docs/text_license): verbatim redistribution with attribution, link to Tanzil and preserved notice. The derived JSON contains the unchanged text and complete notice. No orthographic normalization, generated translation or verse renumbering.
- 114 suras and 6236 addressed rows; the edition's treatment of the basmala is preserved.
- The immutable, locally bundled provider is intentionally separate from the Bible OSIS index. It supplies Arabic text for exact Quran addresses, chapter navigation and research evidence. This is a source-text release, not approval of any commentary or theological conclusion; it does not yet write the graph/database. No request-time external retrieval.
- `/quran`, `/quran/[sura]`, explicit Quran search, and the research API use the same verified data. Other religious texts remain link-only pending edition-specific rights and review.
- A new upstream release requires explicit source-byte and terms verification, versioned review and regression tests; never overwrite existing source identities silently.
