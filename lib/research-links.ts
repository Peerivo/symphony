import { externalCommentaryForVerse, type CommentaryReference } from "./external-commentary";
import { parseReference } from "./search-query";

export const MAX_EXTERNAL_LINKS = 12;
export type ResearchLink = CommentaryReference & { osis: string; verification: "PATTERN_ONLY" };

/** A reference can be useful even when its verse has not yet been imported.
 * Upstream aliases are verified by page retrieval, not by generating a link; never interpret metadata as text. */
export function researchLinks(query: string, localOsis: readonly string[]): ResearchLink[] {
  const ref = parseReference(query);
  const addresses = ref
    ? Array.from({ length: Math.min(MAX_EXTERNAL_LINKS, ref.endVerse - ref.verse + 1) },
      (_, i) => `${ref.book}.${ref.chapter}.${ref.verse + i}`)
    : localOsis;
  const links: ResearchLink[] = [];
  for (const osis of new Set(addresses)) {
    const link = externalCommentaryForVerse(osis);
    if (link) links.push({ ...link, osis, verification: "PATTERN_ONLY" });
    if (links.length === MAX_EXTERNAL_LINKS) break;
  }
  return links;
}
