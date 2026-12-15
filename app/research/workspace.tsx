"use client";
import {useState} from "react";
import type {PageReceipt} from "../../lib/azbyka-provider";
import type {ResearchDepth} from "../../lib/federated-research";
import type {ResearchPurpose} from "../../lib/research-context";
import type {Evidence} from "../../lib/research";
type Known=NonNullable<ReturnType<typeof import("../../lib/known-answers").knownAnswer>>;
type Pack={directFeofan?:ReturnType<typeof import("../../lib/patristic-texts").directFeofanReadings>;patristicTexts?:import("../../lib/patristic-texts").PatristicTextCandidate[];patristicCatalogue?:ReturnType<typeof import("../../lib/patristic-catalogue").patristicCatalogueLinks>;knownAnswer?:Known;indexStatus?:string;context?:{purpose:string;purposeSource:string;topics:{id:string;label:string}[];concepts?:{id:string;label:string;phrase:string}[];references:string[];usedHistory:boolean;needsClarification:boolean};azbyka?:{depth:ResearchDepth;sourceBudgetBytes:number;references:string[];pages:PageReceipt[];unfetched:string[];selectedFragments:number};evidence:Evidence[];evidenceStatus:string;coverage?:{source:{id:string;label:string;url:string};status:string;missing:string[]}[]};
type Answer={status:string;statements:{text:string;citations:{evidenceId:string;quote:string}[]}[]};
const labels:Record<string,string>={KNOWN_QUESTION_PROPOSED:"Проверьте, правильно ли понят вопрос",KNOWN_EDITORIAL_DRAFT:"Сохранённый редакционный черновик",METADATA:"Авторы и ссылки получены",TEXT_PERMITTED:"Разрешённые фрагменты получены",ROBOTS_DENIED:"Автоматический доступ запрещён",RATE_LIMITED:"Лимит источника",LAYOUT_UNRECOGNIZED:"Структура страницы изменилась",UNAVAILABLE:"Источник недоступен",TEXT_AVAILABLE:"Текст доступен",PARTIAL_TEXT:"Текст доступен частично",LINK_ONLY:"Только ссылка",NOT_AVAILABLE:"Текст ещё не импортирован",PROVIDER_UNAVAILABLE:"Источник недоступен",DRAFT_AI:"Черновик ИИ — не проверен редакцией",INSUFFICIENT_EVIDENCE:"Недостаточно текстовых доказательств",CITATION_VALIDATION_FAILED:"Ответ отклонён: цитаты не прошли проверку",MODEL_UNAVAILABLE:"Модель недоступна",ai_disabled:"ИИ пока не подключён",rate_limited:"Лимит запросов, повторите позже"};
export default function Workspace({topicId,title,initialQuery}:{topicId?:string;title?:string;initialQuery:string}){
 const [purpose,setPurpose]=useState<ResearchPurpose>("auto");
 const [remember,setRemember]=useState(false),[previousReferences,setPreviousReferences]=useState<string[]>([]);
 const [depth,setDepth]=useState<ResearchDepth>("compact");
 const [query,setQuery]=useState(initialQuery),[pack,setPack]=useState<Pack|null>(null),[answer,setAnswer]=useState<Answer|null>(null),[consent,setConsent]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function submit(ai:boolean,selectedQuery?:string){
  if(busy||(!topicId&&!(selectedQuery??query).trim())||(ai&&!consent))return;
  setBusy(true);setError("");setAnswer(null);setPack(null);
  try{
   const body=topicId?{topicId,depth}:{query:(selectedQuery??query).trim(),depth,context:{purpose:selectedQuery?"auto":purpose,previousReferences:selectedQuery?[]:remember?previousReferences:[]}};
   const res=await fetch(ai?"/api/answer":"/api/research",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(ai?{...body,consent:true}:body),cache:"no-store"});
   const data=await res.json();
   if(!res.ok){setError(labels[data.error]||"Не удалось получить материалы");return;}
   const next:Pack=ai?data.pack:data;setPack(next);if(remember&&next.context)setPreviousReferences(next.context.references.slice(0,5));if(ai)setAnswer(data.answer);
  }catch{setError("Источник недоступен")}finally{setBusy(false)}
 }
 return <section className="result">
  {title&&<h2>{title}</h2>}
  <form onSubmit={e=>{e.preventDefault();void submit(false)}}>
    {!topicId&&<input name="query" aria-label="Исследовательский вопрос" value={query} onChange={e=>setQuery(e.target.value)} maxLength={300} required disabled={busy}/>}
    <button disabled={busy}>Собрать источники</button>
  </form>
  <label>Глубина исследования <select aria-label="Глубина исследования" value={depth} disabled={busy} onChange={e=>setDepth(e.target.value as ResearchDepth)}>
    <option value="compact">Кратко · до 1 страницы</option><option value="standard">Подробно · до 3 страниц</option><option value="deep">Глубоко · до 5 страниц</option>
  </select></label>
  {!topicId&&<div className="research-context"><p><label>Цель вопроса <select aria-label="Цель вопроса" value={purpose} disabled={busy} onChange={e=>setPurpose(e.target.value as ResearchPurpose)}>
    <option value="auto">По формулировке вопроса</option><option value="reference">Найти место Писания</option><option value="exegesis">Понять толкование</option><option value="comparison">Сопоставить позиции</option><option value="practical">Практическое применение</option>
  </select></label></p>
  <label className="consent"><input type="checkbox" checked={remember} disabled={busy} onChange={e=>{setRemember(e.target.checked);if(!e.target.checked)setPreviousReferences([]);}}/> Учитывать предыдущие места Писания в этом диалоге (только до закрытия страницы).</label>
  {!!previousReferences.length&&<p>Контекст: {previousReferences.join(", ")} <button type="button" disabled={busy} onClick={()=>setPreviousReferences([])}>Очистить контекст</button></p>}
  </div>}
  <p>Проверенные тексты и ссылки различаются. Ссылка сама по себе не подтверждает содержание.</p>
  <label className="consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={busy}/> Разрешаю передать этот вопрос и разрешённые тексты настроенному внешнему поставщику ИИ. Не вводите личные данные.</label>
  <p><button disabled={busy||!consent} onClick={()=>void submit(true)}>Подготовить черновик ИИ</button></p>
  <p role="status">{busy?"Собираем материалы…":error}</p>
  {answer&&answer.status!=="KNOWN_EDITORIAL_DRAFT"&&<section><h2>{labels[answer.status]||answer.status}</h2><p>Проверка точного совпадения цитат не гарантирует правильность вывода. Это не официальное вероучительное заключение.</p>{answer.statements.map((s,i)=><article className="evidence" key={i}><p>{s.text}</p>{s.citations.map((c,j)=><p key={j}><a href={"#evidence-"+encodeURIComponent(c.evidenceId)}>Источник {c.evidenceId}</a>: {c.quote}</p>)}</article>)}</section>}
  {pack&&<section>
   {pack.knownAnswer?.status==="KNOWN_EDITORIAL_DRAFT"&&<article className="evidence"><h2>Сохранённый ответ</h2><p>Редакционный черновик — не утверждён богословской редакцией.</p><h3>{pack.knownAnswer.question}</h3><p>{pack.knownAnswer.response}</p>{pack.knownAnswer.source&&<p><a href={pack.knownAnswer.source.url} rel="noreferrer">{pack.knownAnswer.source.locator}</a></p>}</article>}
   {pack.knownAnswer?.status==="AMBIGUOUS"&&<section><h2>Подходящий вопрос — подтвердите смысл</h2><p>Выберите формулировку, только если она соответствует вашему вопросу.</p>{pack.knownAnswer.choices.map(c=><p key={c.id}><button type="button" disabled={busy} onClick={()=>{setQuery(c.question);void submit(false,c.question)}}>{c.question}</button></p>)}</section>}
   {pack.directFeofan&&pack.directFeofan.sections.length>0&&<section><h2>Феофан Затворник — по стихам</h2><p>Полные размышления, найденные по библейскому адресу, без смыслового ранжирования. {pack.directFeofan.sections.length} из {pack.directFeofan.totalSections} разделов.</p>{pack.directFeofan.sections.map(c=><article className="evidence" key={c.id}><h3>{c.locator}</h3><p>{c.relation==="CITES"?"Цитирует":"Чтение дня"}: {[...new Set([...c.matchedReferences,...c.matchedReadings])].join(", ")}</p>{c.text.split("\n\n").map((p,i)=><p key={i}>{p}</p>)}<p><a href={c.url} rel="noreferrer">Источник: {c.work}</a> · {c.edition}</p></article>)}</section>}
   {!!pack.patristicTexts?.length&&<section><h2>Тексты святых отцов</h2><p>Исторический текст из Викитеки. Привязка и подбор фрагментов требуют богословской проверки.</p>{pack.patristicTexts.map(c=><article className="evidence" key={c.id}><h3>{c.author}</h3><p>{c.text}</p><p><a href={c.url} rel="noreferrer">{c.locator}</a> · {c.edition}</p><p>{c.relation==="CITES"?"Цитирует найденное место Писания":c.relation==="READING_CONTEXT"?"Размышление на богослужебное чтение":"Тематический кандидат"}{c.references.length?" · "+c.references.join(", "):""}</p></article>)}</section>}
   {!!pack.patristicCatalogue?.length&&<section><h2>Святоотеческие источники</h2><p>Связи из каталога «Азбуки веры». Тексты и соответствие изданий ещё не проверены.</p>{pack.patristicCatalogue.map(c=><article className="evidence" key={c.recordId}><h3>{c.author}</h3><p><a href={c.url} rel="noreferrer">{c.title}</a></p><p>{c.upstreamAddress} · источник для исследования{"verseUrl" in c&&<> · <a href={c.verseUrl} rel="noreferrer">Толкования к стиху</a></>}</p></article>)}</section>}
   {pack.context&&<div><h2>Понимание запроса</h2>
    <p>{({reference:"Поиск места",exegesis:"Толкование",comparison:"Сопоставление",practical:"Практическое применение"} as Record<string,string>)[pack.context.purpose]??pack.context.purpose} · {pack.context.purposeSource==="USER_SELECTED"?"выбрано вами":"предварительная гипотеза по вопросу"}</p>
    {!!pack.context.topics.length&&<p>Темы: {pack.context.topics.map(t=>t.label).join(" · ")}</p>}
    {!!pack.context.concepts?.length&&<p>Смысловые понятия: {pack.context.concepts.map(c=>c.label).join(" · ")}. Это поисковые гипотезы, не выводы о человеке.</p>}
    {pack.context.usedHistory&&<p>Учтены предыдущие библейские адреса.</p>}
    {pack.context.needsClarification&&<p>Уточните тему или укажите стих: уверенного совпадения пока нет.</p>}
    {!!pack.context.references.length&&<p>Места для проверки: {pack.context.references.map(r=><span key={r}><a href={"/search?q="+encodeURIComponent(r)}>{r}</a> · </span>)}</p>}
   </div>}
   {pack.indexStatus==="AVAILABLE"&&<p>Использован полнотекстовый индекс Синодального перевода (66 книг).</p>}{pack.indexStatus==="UNAVAILABLE"&&<p>Полнотекстовый индекс временно недоступен.</p>}
   <h2>Проверяемые материалы</h2>{!pack.evidence.length&&<p>Доступных текстов пока недостаточно. Ответ не выдумывается.</p>}
   {pack.evidence.map(e=><article key={e.id} id={"evidence-"+e.id} className="evidence"><h3>{e.source} · {e.locator}</h3><blockquote lang={e.language} dir={e.language==="ar"?"rtl":undefined}>{e.text}</blockquote><small>{e.attribution} {e.edition} {e.truncated?"· Фрагмент сокращён":""}</small><p><a href={e.url} rel="noreferrer">Первоисточник ↗</a></p></article>)}
   {pack.azbyka&&<section><h2>Азбука веры · толкования по стихам</h2>
    <p>Отобрано фрагментов: {pack.azbyka.selectedFragments}. Лимит входного пакета ИИ: {pack.azbyka.sourceBudgetBytes.toLocaleString("ru-RU")} байт (не точное число токенов).</p>
    {!pack.azbyka.references.length&&<p>Не удалось определить библейские адреса. Уточните место Писания.</p>}
    {pack.azbyka.pages.map(p=><article className="evidence" key={p.osis}>
      <h3><a href={p.url} rel="noreferrer">{p.osis} · Азбука веры</a></h3><p>{labels[p.status]}{p.retrievedAt?" · "+p.retrievedAt:""}</p>
      {!!p.authors.length&&<details><summary>Авторы и источники ({p.authors.length})</summary><ul>{p.authors.map(a=><li key={a.id}><a href={a.url} rel="noreferrer">{a.name}</a> {a.workUrl&&<a href={a.workUrl} rel="noreferrer">· {a.workTitle||"Труд"}</a>} <small> · {labels[a.status]}</small></li>)}</ul></details>}
    </article>)}
    {!!pack.azbyka.unfetched.length&&<p>Не запрошены в этом проходе: {pack.azbyka.unfetched.join(", ")}</p>}
    <p>Список авторов не означает, что их тексты разрешены для передачи ИИ или прошли редакционную проверку.</p>
   </section>}
   {pack.coverage&&<><h2>Полнота источников по теме</h2>{pack.coverage.map(c=><p key={c.source.id}><a href={c.source.url}>{c.source.label}</a> — {labels[c.status]}{c.missing.length?" · Нет: "+c.missing.join(", "):""}</p>)}</>}
  </section>}
 </section>;
}
