/**
 * Link-only source adapter: metadata and navigation, never remote HTML retrieval.
 * Book aliases come from the upstream navigation; generated addresses still need page verification.
 * A generated per-verse link is NOT an assertion that commentary is present.
 */
// Aliases observed in the public Azbyka Bible navigation (2026-11-30).
export const AZBYKA_BOOK_ALIASES: Readonly<Record<string, string>> = Object.freeze({
 Gen:"Gen",Exod:"Ex",Lev:"Lev",Num:"Num",Deut:"Deut",Josh:"Nav",Judg:"Judg",Ruth:"Rth",
 "1Sam":"1Sam","2Sam":"2Sam","1Kgs":"1King","2Kgs":"2King","1Chr":"1Chron","2Chr":"2Chron",
 Ezra:"Ezr",Neh:"Nehem",Esth:"Est",Job:"Job",Ps:"Ps",Prov:"Prov",Eccl:"Eccl",Song:"Song",
 Isa:"Is",Jer:"Jer",Lam:"Lam",Ezek:"Ezek",Dan:"Dan",Hos:"Hos",Joel:"Joel",Amos:"Am",
 Obad:"Avd",Jonah:"Jona",Mic:"Mic",Nah:"Naum",Hab:"Habak",Zeph:"Sofon",Hag:"Hag",Zech:"Zah",Mal:"Mal",
 Matt:"Mt",Mark:"Mk",Luke:"Lk",John:"Jn",Acts:"Act",Rom:"Rom","1Cor":"1Cor","2Cor":"2Cor",Gal:"Gal",Eph:"Eph",
 Phil:"Phil",Col:"Col","1Thess":"1Thes","2Thess":"2Thes","1Tim":"1Tim","2Tim":"2Tim",Titus:"Tit",Phlm:"Phlm",
 Heb:"Hebr",Jas:"Jac","1Pet":"1Pet","2Pet":"2Pet","1John":"1Jn","2John":"2Jn","3John":"3Jn",Jude:"Juda",Rev:"Apok",
});

export type CommentaryReference = {
  provider: "azbyka";
  mode: "LINK_ONLY";
  url: string;
  sourceLabel: string;
};

/** Returns null for unknown/unsupported/unsafe references. */
export function externalCommentaryForVerse(osis: string): CommentaryReference | null {
  const match = /^([1-3]?[A-Za-z]+)\.([1-9]\d{0,2})\.([1-9]\d{0,2})$/.exec(osis);
  if (!match) return null;
  const book = Object.hasOwn(AZBYKA_BOOK_ALIASES,match[1]) ? AZBYKA_BOOK_ALIASES[match[1]] : undefined;
  if (!book) return null;
  const chapter = Number(match[2]);
  const verse = Number(match[3]);
  if (!Number.isSafeInteger(chapter) || !Number.isSafeInteger(verse) || chapter > 150 || verse > 176) return null;
  return {
    provider: "azbyka",
    mode: "LINK_ONLY",
    sourceLabel: "Азбука веры",
    url: `https://azbyka.ru/biblia/in/?${book}.${chapter}:${verse}=`,
  };
}
