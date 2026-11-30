import { notFound } from "next/navigation";
import { quranChapter, quranEdition } from "../../../lib/quran";
export default async function QuranChapter({params}:{params:Promise<{sura:string}>}) {
  const {sura:raw}=await params;
  if(!/^[1-9][0-9]{0,2}$/.test(raw))notFound();
  const sura=Number(raw), verses=quranChapter(sura);
  if(!verses.length)notFound();
  return <main><a href="/quran">← Все суры</a><h1>Коран · сура {sura}</h1>
    <p>{quranEdition.title} · <a href={quranEdition.url}>Tanzil Project</a> · <a href="/sources">Источник и права</a></p>
    <nav aria-label="Соседние суры">{sura>1&&<a href={"/quran/"+(sura-1)}>← Предыдущая</a>} {sura<114&&<a href={"/quran/"+(sura+1)}>Следующая →</a>}</nav>
    {verses.map(v=><article className="evidence" id={"ayah-"+v.ayah} key={v.id}><h2><a href={"/search?q="+encodeURIComponent("Коран "+v.sura+":"+v.ayah)}>{v.sura}:{v.ayah}</a></h2><p lang="ar" dir="rtl" className="quran-text">{v.text}</p></article>)}
    <details><summary>Уведомление об авторских правах</summary><pre className="source-notice">{quranEdition.copyrightNotice}</pre></details>
  </main>;
}
