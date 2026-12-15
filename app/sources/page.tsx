import {synodalEdition} from "../../lib/scripture-index";
import { quranEdition } from "../../lib/quran";
import { rightsLabel } from "../../lib/source-labels";
import { db } from "../../lib/db";
import { publicSourceWhere, publicPassageWhere } from "../../lib/publication";
export const dynamic = "force-dynamic";
export default async function Sources() {
  const sources = process.env.SYMPHONY_PUBLIC_PREVIEW==="true"?[]:await db.source.findMany({ where: { ...publicSourceWhere, passages: { some: publicPassageWhere } }, orderBy: { name: "asc" }, take: 100 });
  return <main><a href="/">← Симфония</a><h1>Источники и права</h1>
    <p>Цитаты воспроизводятся из указанных источников. Толкования и позиции публикуются только после отдельной редакционной проверки. Доступность сайта сама по себе не разрешает копирование.</p>
    <article className="evidence"><h2>{quranEdition.title}</h2><p><a href={quranEdition.url}>Tanzil Project ↗</a> · <a href={quranEdition.licenseUrl}>Лицензия и условия ↗</a></p>
      <p>Арабский оригинал, {quranEdition.count} аятов. Creative Commons Attribution 3.0; разрешено дословное воспроизведение с атрибуцией. Переводы не включены.</p>
      <small>Получено: {quranEdition.retrievedAt}</small><p className="checksum">SHA-256: {quranEdition.sha256}</p>
      <details><summary>Оригинальное уведомление об авторских правах</summary><pre className="source-notice">{quranEdition.copyrightNotice}</pre></details>
    </article>
    <article className="evidence"><h2>{synodalEdition.title}</h2><p>31 169 стихов, 1 189 глав. Отдельная редакция, 66 книг; дополнительные книги православного состава пока не включены.</p><p><a href={synodalEdition.url}>Зафиксированный источник ↗</a> · <a href={synodalEdition.rights}>Декларация прав ↗</a></p><p className="checksum">SHA-256: {synodalEdition.sha256}</p></article>
    <article className="evidence"><h2>Святитель Феофан Затворник</h2><p>Два исторических русских произведения: <a href="https://ru.wikisource.org/w/index.php?oldid=5661984">Сборник слов и проповедей о православии, 1863</a> и <a href="https://ru.wikisource.org/w/index.php?oldid=5836161">Мысли на каждый день года, 1881</a>. Викитека, PD-old; защищённые редакционные дополнения — CC BY-SA 4.0. Текст не сверен с печатным оригиналом.</p><p>Ссылки на толкования других авторов получены из <a href="https://azbyka.ru/biblia/">каталога Азбуки веры</a>. Полные тексты этих записей не скопированы; соответствие конкретных изданий ещё проверяется.</p></article>
    {!sources.length&&process.env.SYMPHONY_PUBLIC_PREVIEW!=="true"&&<p>Опубликованных источников пока нет.</p>}
    {sources.map(source => <article className="evidence" key={source.id}><h2>{source.name}</h2>
      <p><a href={source.canonicalUrl!} rel="noreferrer">К первоисточнику ↗</a></p>
      <p>Статус прав: {rightsLabel(source.rightsStatus)}. {source.license}</p><p>{source.rightsEvidence}</p>
      <small>Получено: {source.fetchedAt?.toISOString().slice(0, 10)} · Обработчик: {source.parserVersion}</small>
      <p className="checksum">Контрольная сумма: {source.checksum}</p>
    </article>)}
  </main>;
}
