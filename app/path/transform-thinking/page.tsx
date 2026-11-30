import { transformationTopics } from "../../../lib/transform-thinking";

export default function Transformation() {
  return <main>
    <a href="/">← Симфония</a>
    <p className="eyebrow">ПУТЬ ИСТИНЫ · НАПРАВЛЕНИЕ ИССЛЕДОВАНИЯ</p>
    <h1>Преобразование мышления и сердца</h1>
    <p>Тематический маршрут для изучения Писания. Связи с толкованиями предстоит проверить редакции; ссылки ведут к поиску по доступному корпусу.</p>
    {transformationTopics.map((topic,i) => <section className="result" key={topic.title}>
      <h2>{topic.title}</h2><p>{topic.question}</p><p><a href={"/research?topic=transform:"+["heart","mind","good","practice"][i]}>Исследовать источники по теме →</a></p>
      <ul>{topic.references.map(reference => <li key={reference}><a href={"/search?q=" + encodeURIComponent(reference)}>{reference}</a></li>)}</ul>
    </section>)}
    <p>Психологические гипотезы не являются богословским учением. Не оцениваем достоинство человека или благодать по его мыслям и эмоциям.</p>
  </main>;
}
