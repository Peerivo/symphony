import { quranEdition } from "../../lib/quran";
export default function QuranIndex() {
  return <main><a href="/corpus">← Корпус</a><h1>Коран · арабский оригинал</h1>
    <p>114 сур, {quranEdition.count} аятов. {quranEdition.title}. <a href={quranEdition.url}>Tanzil Project</a> · <a href="/sources">Источник и права</a>. Переводы не импортированы.</p>
    <div className="quran-chapters">{Array.from({length:114},(_,i)=><a key={i+1} href={"/quran/"+(i+1)}>Сура {i+1}</a>)}</div>
  </main>;
}
