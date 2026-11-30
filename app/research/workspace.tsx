"use client";
import {useState} from "react";
import type {Evidence} from "../../lib/research";
type Pack={evidence:Evidence[];evidenceStatus:string;coverage?:{source:{id:string;label:string;url:string};status:string;missing:string[]}[]};
type Answer={status:string;statements:{text:string;citations:{evidenceId:string;quote:string}[]}[]};
const labels:Record<string,string>={TEXT_AVAILABLE:"Текст доступен",PARTIAL_TEXT:"Текст доступен частично",LINK_ONLY:"Только ссылка",NOT_AVAILABLE:"Текст ещё не импортирован",PROVIDER_UNAVAILABLE:"Источник недоступен",DRAFT_AI:"Черновик ИИ — не проверен редакцией",INSUFFICIENT_EVIDENCE:"Недостаточно текстовых доказательств",CITATION_VALIDATION_FAILED:"Ответ отклонён: цитаты не прошли проверку",MODEL_UNAVAILABLE:"Модель недоступна",ai_disabled:"ИИ пока не подключён",rate_limited:"Лимит запросов, повторите позже"};
export default function Workspace({topicId,title,initialQuery}:{topicId?:string;title?:string;initialQuery:string}){
 const [query,setQuery]=useState(initialQuery),[pack,setPack]=useState<Pack|null>(null),[answer,setAnswer]=useState<Answer|null>(null),[consent,setConsent]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 async function submit(ai:boolean){
  if(busy||(!topicId&&!query.trim())||(ai&&!consent))return;
  setBusy(true);setError("");setAnswer(null);setPack(null);
  try{
   const body=topicId?{topicId}:{query:query.trim()};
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
  <p>Проверенные тексты и ссылки различаются. Ссылка сама по себе не подтверждает содержание.</p>
  <label className="consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)} disabled={busy}/> Разрешаю передать этот вопрос и разрешённые тексты настроенному внешнему поставщику ИИ. Не вводите личные данные.</label>
  <p><button disabled={busy||!consent} onClick={()=>void submit(true)}>Подготовить черновик ИИ</button></p>
  <p role="status">{busy?"Собираем материалы…":error}</p>
  {answer&&<section><h2>{labels[answer.status]||answer.status}</h2><p>Проверка точного совпадения цитат не гарантирует правильность вывода. Это не официальное вероучительное заключение.</p>{answer.statements.map((s,i)=><article className="evidence" key={i}><p>{s.text}</p>{s.citations.map((c,j)=><p key={j}><a href={"#evidence-"+encodeURIComponent(c.evidenceId)}>Источник {c.evidenceId}</a>: {c.quote}</p>)}</article>)}</section>}
  {pack&&<section><h2>Проверяемые материалы</h2>{!pack.evidence.length&&<p>Доступных текстов пока недостаточно. Ответ не выдумывается.</p>}
   {pack.evidence.map(e=><article key={e.id} id={"evidence-"+e.id} className="evidence"><h3>{e.source} · {e.locator}</h3><blockquote lang={e.language} dir={e.language==="ar"?"rtl":undefined}>{e.text}</blockquote><small>{e.edition} {e.truncated?"· Фрагмент сокращён":""}</small><p><a href={e.url} rel="noreferrer">Первоисточник ↗</a></p></article>)}
   {pack.coverage&&<><h2>Полнота источников по теме</h2>{pack.coverage.map(c=><p key={c.source.id}><a href={c.source.url}>{c.source.label}</a> — {labels[c.status]}{c.missing.length?" · Нет: "+c.missing.join(", "):""}</p>)}</>}
  </section>}
 </section>;
}
