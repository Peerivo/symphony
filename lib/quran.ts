import dataset from "../fixtures/sources/tanzil/quran-uthmani.json";

const verses: Readonly<Record<string, string>> = dataset.verses;
export const quranEdition = {
  title: dataset.edition, source: dataset.source, url: dataset.url,
  licenseUrl: dataset.licenseUrl, sha256: dataset.sha256,
  copyrightNotice: dataset.copyrightNotice, count: Object.keys(verses).length,
  retrievedAt: dataset.retrievedAt,
} as const;
export type QuranVerse = { sura: number; ayah: number; id: string; text: string; url: string };
export function quranVerse(sura: number, ayah: number): QuranVerse | null {
  if (!Number.isInteger(sura) || !Number.isInteger(ayah) || sura < 1 || sura > 114 || ayah < 1 || ayah > 286) return null;
  const locator = sura + ":" + ayah;
  const text = Object.hasOwn(verses, locator) ? verses[locator] : undefined;
  return text ? {sura, ayah, id:"quran:"+locator, text, url:"/quran/"+sura+"#ayah-"+ayah} : null;
}
export function quranChapter(sura: number): QuranVerse[] {
  const rows: QuranVerse[] = [];
  for(let ayah=1;ayah<=286;ayah++){
    const verse=quranVerse(sura,ayah);
    if(!verse)break;
    rows.push(verse);
  }
  return rows;
}
export function parseQuranId(id: string): QuranVerse | null {
  const match=/^quran:(\d{1,3}):(\d{1,3})$/.exec(id);
  return match ? quranVerse(Number(match[1]), Number(match[2])) : null;
}
