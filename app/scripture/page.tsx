import {indexedBooks,synodalEdition} from "../../lib/scripture-index";
export const dynamic="force-dynamic";
export default function ScriptureIndex(){
 return <main><a href="/corpus">← Корпус</a><h1>Синодальный перевод</h1><p>{synodalEdition.verses.toLocaleString("ru-RU")} стихов · 66 книг · отдельная редакция. Дополнительные книги православного состава пока не включены.</p><p><a href={synodalEdition.url}>Источник текста</a> · <a href="/sources">Права и редакция</a></p>
 <div className="quran-chapters">{indexedBooks().map(b=><a href={"/scripture/"+b.book+"/1"} key={b.book}>{b.book} · {b.chapters} гл.</a>)}</div></main>;
}
