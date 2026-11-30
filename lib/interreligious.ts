import { parseQuranId } from "./quran";
/** Curated discovery metadata only. No copyrighted translations or theological verdicts. */
export type ComparativeSource = {
  id: string;
  kind: "QURAN" | "HADITH" | "TAFSIR" | "ORTHODOX_DOCTRINE" | "BIBLE_REFERENCE";
  tradition: "ISLAM" | "ORTHODOX_CHRISTIANITY";
  label: string;
  locator: string;
  url: string;
  mode: "LINK_ONLY" | "LOCAL_SEARCH";
};

function quran(sura: number, ayah: number): ComparativeSource {
  return { id: `quran:${sura}:${ayah}`, kind: "QURAN", tradition: "ISLAM",
    label: `Коран ${sura}:${ayah}`, locator: `${sura}:${ayah}`, url: `https://quran.com/${sura}/${ayah}`, mode: "LINK_ONLY" };
}
function hadith(number: number): ComparativeSource {
  return { id: `hadith:bukhari:${number}`, kind: "HADITH", tradition: "ISLAM",
    label: `Сахих аль-Бухари, ${number}`, locator: `bukhari:${number}`, url: `https://sunnah.com/bukhari:${number}`, mode: "LINK_ONLY" };
}
function tafsir(sura: number, ayah: number): ComparativeSource {
  return { id: `tafsir:ibn-kathir:${sura}:${ayah}`, kind: "TAFSIR", tradition: "ISLAM",
    label: `Ибн Касир, сокращённый тафсир ${sura}:${ayah} (англ.)`, locator: `ibn-kathir:abridged:${sura}:${ayah}`,
    url: `https://quran.com/${sura}:${ayah}/tafsirs/en-tafisr-ibn-kathir`, mode: "LINK_ONLY" };
}
function bible(osis: string, label: string): ComparativeSource {
  return { id: "bible:" + osis, kind: "BIBLE_REFERENCE", tradition: "ORTHODOX_CHRISTIANITY",
    label, locator: osis, url: "/search?q=" + encodeURIComponent(label), mode: "LOCAL_SEARCH" };
}
function doctrine(id: string, label: string, path: string): ComparativeSource {
  return { id: "orthodox:" + id, kind: "ORTHODOX_DOCTRINE", tradition: "ORTHODOX_CHRISTIANITY",
    label, locator: id, url: "https://www.oca.org/orthodoxy/" + path, mode: "LINK_ONLY" };
}
const trinity = doctrine("trinity", "Православное учение о единстве Бога (англ.)", "the-orthodox-faith/doctrine-scripture/the-holy-trinity/one-god-one-divine-nature-and-being");
const incarnation = doctrine("incarnation", "Православное учение о Воплощении (англ.)", "the-orthodox-faith/doctrine-scripture/the-symbol-of-faith/incarnation");
const resurrection = doctrine("resurrection", "Православное учение о Воскресении (англ.)", "the-orthodox-faith/doctrine-scripture/the-symbol-of-faith/resurrection");
const creed = doctrine("creed", "Никео-Цареградский Символ веры (англ.)", "prayers/symbol-of-faith");

export const comparativeTopics = [
  { id: "one-god", title: "Единство Бога", question: "Как ислам и православие понимают единобожие и в чём различаются их определения?",
    sources: [quran(112,1), tafsir(112,1), bible("Deut.6.4","Втор 6:4"), trinity] },
  { id: "mary", title: "Мария и рождение Иисуса", question: "Как источники описывают Благовещение и рождение Иисуса?",
    sources: [quran(3,45), quran(19,21), bible("Luke.1.35","Лк 1:35"), incarnation] },
  { id: "christ", title: "Иса и Иисус Христос", question: "Что означает Мессия, Слово Божие и Сын Божий в каждой традиции? Совпадают ли значения?",
    sources: [quran(3,45), quran(4,171), tafsir(4,171), hadith(3443), bible("John.1.1","Ин 1:1"), incarnation] },
  { id: "revelation", title: "Евангелие и откровение", question: "Как каждая традиция понимает Инджиль, Евангелие и авторитет Писания?",
    sources: [quran(5,46), quran(5,48), bible("John.20.31","Ин 20:31")] },
  { id: "cross", title: "Крест и Воскресение", question: "В чём состоит принципиальное расхождение о распятии и Воскресении Христа?",
    sources: [quran(4,157), bible("1Cor.15.3","1 Кор 15:3"), bible("1Cor.15.4","1 Кор 15:4"), resurrection] },
  { id: "practice", title: "Намерение, вера и духовная жизнь", question: "Как соотносятся намерение и поступок, и что означает православное исповедание веры?",
    sources: [hadith(1), bible("Matt.5.44","Мф 5:44"), bible("Rom.12.2","Рим 12:2"), creed] },
] as const;

export const comparativeSources = [...new Map(comparativeTopics.flatMap(t => t.sources).map(s => [s.id,s])).values()];
const sourceById = new Map(comparativeSources.map(s => [s.id,s]));

/** Explicit namespace only: bare numeric references and Bible queries are never reinterpreted. */
export function parseComparativeReference(raw: string): { id: string; source: ComparativeSource | null } | null {
  if (typeof raw !== "string" || raw.length > 300) return null;
  const query = raw.normalize("NFKC").trim();
  const q = /^(?:коран|quran)\s+(\d{1,3})\s*[:.]\s*(\d{1,3})$/iu.exec(query);
  const h = /^(?:хадис\s+)?(?:аль[-\s]?)?(?:бухари|bukhari)\s*[: ]\s*(\d{1,5})$/iu.exec(query);
  const t = /^(?:тафсир\s+)?(?:ибн\s+касир|ibn[- ]kathir)\s+(\d{1,3})\s*[:.]\s*(\d{1,3})$/iu.exec(query);
  const id = t ? `tafsir:ibn-kathir:${Number(t[1])}:${Number(t[2])}` : q ? `quran:${Number(q[1])}:${Number(q[2])}` : h ? `hadith:bukhari:${Number(h[1])}` : null;
  if(!id)return null;
  const local = parseQuranId(id);
  return { id, source: sourceById.get(id) ?? (local ? quran(local.sura,local.ayah) : null) };
}
export function comparativeContext(raw: string) {
  const ref = parseComparativeReference(raw);
  if (!ref) return null;
  const original = parseQuranId(ref.id);
  return { reference: ref.id, status: original ? "ORIGINAL_AVAILABLE" as const : ref.source ? "LINK_ONLY" as const : "NOT_INDEXED" as const, original,
    source: ref.source, topics: comparativeTopics.filter(t => t.sources.some(s => s.id === ref.id)).map(t => ({id:t.id,title:t.title})) };
}
