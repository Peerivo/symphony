"use client";
import {useState} from "react";
import type {PageReceipt} from "../../lib/azbyka-provider";
import type {ResearchDepth} from "../../lib/federated-research";
import type {Evidence} from "../../lib/research";
type Pack={azbyka?:{depth:ResearchDepth;sourceBudgetBytes:number;references:string[];pages:PageReceipt[];unfetched:string[];selectedFragments:number};evidence:Evidence[];evidenceStatus:string;coverage?:{source:{id:string;label:string;url:string};status:string;missing:string[]}[]};
type Answer={status:string;statements:{text:string;citations:{evidenceId:string;quote:string}[]}[]};
const labels:Record<string,string>={METADATA:"Авторы и ссылки получены",TEXT_PERMITTED:"Разрешённые фрагменты получены",ROBOTS_DENIED:"Автоматический доступ запрещён",RATE_LIMITED:"Лимит источника",LAYOUT_UNRECOGNIZED:"Структура страницы изменилась",UNAVAILABLE:"Источник недоступен",TEXT_AVAILABLE:"Текст доступен",PARTIAL_TEXT:"Текст доступен частично",LINK_ONLY:"Только ссылка",NOT_AVAILABLE:"Текст ещё не импортирован",PROVIDER_UNAVAILABLE:"Источник недоступен",DRAFT_AI:"Черновик ИИ — не проверен редакцией",INSUFFICIENT_EVIDENCE:"Недостаточно текстовых доказательств",CITATION_VALIDATION_FAILED:"Ответ отклонён: цитаты не прошли проверку",MODEL_UNAVAILABLE:"Модель недоступна",ai_disabled:"ИИ пока не подключён",rate_limited:"Лимит запросов, повторите позже"};
export default function Workspace({topicId,title,initialQuery}:{topicId?:string;title?:string;initialQuery:string}){
 const [depth,setDepth]=useState<ResearchDepth>("compact");
 const [query,setQuery]=useState(initialQuery),[pack,setPack]=useState<Pack|null>(null),[answer,setAnswer]=useState<Answer|null>(null),[consent,setConsent]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function submit(ai:boolean){
  if(busy||(!topicId&&!query.trim())||(ai&&!consent))return;
  setBusy(true);setError("");setAnswer(null);setPack(null);
  try{
   const body=topicId?{topicId,depth}:{query:query.trim(),depth};
   const res=await fetch(ai?"/api/answer":"/api/research",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(ai?{...body,consent:true}:body),cache:"no-store"});
   const data=await res.json();
   if(!res.ok){setError(labels[data.error]||"Не удалось получить материалы");return;}
   setPack(ai?data.pack:data);if(ai)setAnswer(data.answer);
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
  <p>Проверенные тексты и ссылки различаются. Ссылка сама по себе не подтверждает содержание.</p>
  <label className="consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={busy}/> Разрешаю передать этот вопрос и разрешённые тексты настроенному внешнему поставщику ИИ. Не вводите личные данные.</label>
  <p><button disabled={busy||!consent} onClick={()=>void submit(true)}>Подготовить черновик ИИ</button></p>
  <p role="status">{busy?"Собираем материалы…":error}</p>
  {answer&&<section><h2>{labels[answer.status]||answer.status}</h2><p>Проверка точного совпадения цитат не гарантирует правильность вывода. Это не официальное вероучительное заключение.</p>{answer.statements.map((s,i)=><article className="evidence" key={i}><p>{s.text}</p>{s.citations.map((c,j)=><p key={j}><a href={"#evidence-"+encodeURIComponent(c.evidenceId)}>Источник {c.evidenceId}</a>: {c.quote}</p>)}</article>)}</section>}
  {pack&&<section><h2>Проверяемые материалы</h2>{!pack.evidence.length&&<p>Доступных текстов пока недостаточно. Ответ не выдумывается.</p>}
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
