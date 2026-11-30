import { comparativeTopics } from "../../../lib/interreligious";

export default function ComparativePath() {
  return <main>
    <a href="/">← Симфония</a>
    <p className="eyebrow">ПУТЬ ИСТИНЫ · СРАВНИТЕЛЬНОЕ БОГОСЛОВИЕ</p>
    <h1>Ислам и православное христианство</h1>
    <p>Открытый маршрут знакомства с православием через сопоставление Корана, хадисов, Библии и православного вероучения. Изучайте общие темы и реальные различия в удобном порядке, без давления и скрытых выводов.</p>
    <p>Это каталог для исследования, а не утверждённые толкования. Арабский оригинал Корана доступен в редакции Tanzil. Переводы, хадисы и тафсиры пока представлены ссылками. Наличие общей темы не означает совпадения вероучений.</p>
    <p><a href="/quran">Читать Коран на арабском — 114 сур</a></p>
    <form action="/search"><input name="q" maxLength={300} aria-label="Ссылка на источник" placeholder="Коран 3:45 или Бухари 3443"/><button>Найти</button></form>
    {comparativeTopics.map((topic, index) => <section id={topic.id} className="result" key={topic.id}>
      <h2>{index+1}. {topic.title}</h2><p>{topic.question}</p><p><a href={"/research?topic=compare:"+topic.id}>Исследовать источники по теме →</a></p>
      {(["ISLAM","ORTHODOX_CHRISTIANITY"] as const).map(tradition => <div key={tradition}>
        <h3>{tradition === "ISLAM" ? "Исламские источники" : "Христианские источники"}</h3>
        <ul>{topic.sources.filter(s=>s.tradition===tradition).map(s=><li key={s.id}>
          <a href={s.url} target={s.mode==="LINK_ONLY"?"_blank":undefined} rel={s.mode==="LINK_ONLY"?"noopener noreferrer":undefined}>{s.label}</a>
          <small> · {s.mode==="LINK_ONLY"?"внешний источник":"поиск в пилоте"}</small>
        </li>)}</ul>
      </div>)}
    </section>)}
    <p>Хадисы и тафсиры не являются аятами Корана. Их атрибуция, редакция, статус достоверности и конфессиональная принадлежность требуют отдельной проверки. Решение о вере принадлежит самому человеку.</p>
  </main>;
}
