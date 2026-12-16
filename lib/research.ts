import {reviewedCommentaryAuthority,type CommentaryAuthority} from "./azbyka-discovery";
import { quranEdition } from "./quran";
import { searchCorpus } from "./search";
import { prepareSearchQuery } from "./search-query";
import { comparativeContext } from "./interreligious";
import { researchLinks } from "./research-links";

type CorpusResult = Awaited<ReturnType<typeof searchCorpus>>;
const MAX_EVIDENCE = 24;
const MAX_TEXT = 1600;
const MAX_TOTAL_TEXT = 16000;
export type Evidence = {
  id: string; kind: "SCRIPTURE" | "SOURCE_FRAGMENT" | "ATTRIBUTED_CLAIM" | "QURAN_TEXT" | "EXTERNAL_COMMENTARY";
  text: string; truncated: boolean; source: string; url: string; locator: string;
  sourceAuthority?: CommentaryAuthority; relation?: "CITES"|"READING_CONTEXT"|"THEMATIC_CANDIDATE"; osis?: string; attribution?: string; supportingFragmentId?: string; edition?: string; language?: string; checksum?: string; licenseUrl?: string; modelEligible?: boolean; retrievedAt?: string; rightsEvidence?: string; pageUrl?: string;
};
type Candidate = Omit<Evidence, "truncated">;

function safeUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url.href : null; }
  catch { return null; }
}

/** Consumes only results already gated by publication and source rights. */
export function buildEvidence(result: CorpusResult): Evidence[] {
  const candidates: Candidate[] = [];
  for (const verse of result.verses) {
    const p = verse.passage;
    const url = safeUrl(p.source?.canonicalUrl);
    if (url && p.source && p.locator && p.text.trim()) candidates.push({
      id: "verse:" + verse.id, kind: "SCRIPTURE", text: p.text,
      source: p.source.name, url, locator: p.locator, osis: verse.osis,
      edition: p.work?.edition ?? undefined, language: p.language ?? undefined, checksum: p.source.checksum ?? undefined,
      modelEligible: p.source.rightsStatus === "PUBLIC_DOMAIN",
    });
  }
  const addFragment = (f: CorpusResult["fragments"][number] | NonNullable<CorpusResult["claims"][number]["sourceFragment"]>, attribution?: string) => {
    const url = safeUrl(f.source?.canonicalUrl);
    if (!url || !f.source || !f.locator || !f.quotedText?.trim()) return null;
    const id = "fragment:" + f.id;
    candidates.push({ id, kind: "SOURCE_FRAGMENT", text: f.quotedText,
      source: f.source.name, url, locator: f.locator, attribution, sourceAuthority:reviewedCommentaryAuthority(url)??undefined, modelEligible: f.source.rightsStatus === "PUBLIC_DOMAIN" });
    return { id, url, source: f.source.name, locator: f.locator };
  };
  for (const f of result.fragments) addFragment(f, f.speaker?.name);
  for (const claim of result.claims) {
    if (!claim.sourceFragment || !claim.text.trim()) continue;
    const supporting = addFragment(claim.sourceFragment);
    if (supporting) candidates.push({ id: "claim:" + claim.id, kind: "ATTRIBUTED_CLAIM",
      text: claim.text, source: supporting.source, url: supporting.url, locator: supporting.locator,
      attribution: claim.person?.name || claim.tradition?.name, sourceAuthority:reviewedCommentaryAuthority(supporting.url)??undefined, supportingFragmentId: supporting.id });
  }
  const seen = new Set<string>();
  const evidence: Evidence[] = [];
  let remaining = MAX_TOTAL_TEXT;
  for (const candidate of candidates) {
    if (seen.has(candidate.id) || remaining <= 0 || evidence.length >= MAX_EVIDENCE) continue;
    if (candidate.supportingFragmentId && !seen.has(candidate.supportingFragmentId)) continue;
    const text = candidate.text.slice(0, Math.min(MAX_TEXT, remaining));
    evidence.push({ ...candidate, text, truncated: text.length < candidate.text.length });
    seen.add(candidate.id);
    remaining -= text.length;
  }
  return evidence;
}

/** No external fetch, model calls, raw question retention or editorial writes. */
export async function research(query: string, local: typeof searchCorpus = searchCorpus) {
  const comparative = comparativeContext(query);
  if (!comparative && !prepareSearchQuery(query)) return null;
  let result: CorpusResult | null = null;
  try { if (!comparative) result = await local(query); } catch { /* Local provider unavailable; exact-reference links still work. */ }
  const evidence = result ? buildEvidence(result) : [];
  if(comparative?.original) {
    const v=comparative.original;
    evidence.push({id:v.id,kind:"QURAN_TEXT",text:v.text,truncated:false,source:quranEdition.source,url:quranEdition.url,
      locator:v.sura+":"+v.ayah,edition:quranEdition.title,language:"ar",checksum:"sha256:"+quranEdition.sha256,licenseUrl:quranEdition.licenseUrl,modelEligible:true});
  }
  return {
    version: 1,
    localStatus: comparative ? "NOT_APPLICABLE" : result ? "AVAILABLE" : "UNAVAILABLE",
    evidenceStatus: evidence.length ? "EVIDENCE_FOUND" : "INSUFFICIENT_EVIDENCE",
    evidence,
    externalLinks: researchLinks(query, result?.verses.map(v => v.osis) ?? []),
    externalStatus: "LINK_ONLY",
    comparative,
    answerStatus: "NOT_GENERATED",
  };
}
