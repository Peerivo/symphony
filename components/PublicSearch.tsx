"use client";
import {useState,useRef,useEffect} from "react";
import type {publicSearch} from "../lib/public-search";
type Result=NonNullable<ReturnType<typeof publicSearch>>;
const examples=["Как простить обидчика","Зачем молиться, если Бог и так всё знает?","Притч. 3:7","Пс. 1:1"];
function Book(){return <svg viewBox="0 0 48 48" fill="none" aria-hidden="true"><path d="M24 13C17 8 9 9 5 11v26c7-3 13-1 19 3 6-4 12-6 19-3V11c-4-2-12-3-19 2ZM24 13v27" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/><path d="M24 3v6m-3-3h6M10 19c4-1 7 0 10 2m-10 5c4-1 7 0 10 2m8-7c3-2 6-3 10-2m-10 9c3-2 6-3 10-2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>}
export default function PublicSearch(){
 const [query,setQuery]=useState(""),[result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[tab,setTab]=useState("all");
 const running=useRef(false),results=useRef<HTMLElement>(null);
 async function search(value:string){
  const q=value.trim();if(!q||running.current)return;
  running.current=true;setQuery(q);setBusy(true);setError("");setResult(null);setTab("all");
  try{
   const res=await fetch("/api/public-search",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({query:q}),cache:"no-store"});
   const data=await res.json();
   if(!res.ok){setError(res.status===429?"Лимит запросов. Повторите через минуту.":"Не удалось выполнить поиск. Попробуйте указать стих.");return}
   setResult(data);requestAnimationFrame(()=>results.current?.scrollIntoView({behavior:"smooth",block:"start"}));
  }catch{setError("Поиск временно недоступен. Повторите запрос.")}finally{running.current=false;setBusy(false)}
 }
 useEffect(()=>{const verse=new URLSearchParams(location.search).get("verse");if(verse&&/^[1-3]?[A-Za-z]+\.\d{1,3}\.\d{1,3}$/.test(verse))void search(verse)},[]);
 return <main className="public-symphony">
 <header className="ps-header"><a className="ps-brand" href="/"><Book/><span>Симфония<small>ПИСАНИЕ И ПРЕДАНИЕ</small></span></a><nav aria-label="Основное меню"><a href="/scripture">Библия</a><a href="/sources">Источники</a></nav></header>
 <section className="ps-hero">
 <div className="ps-ornament" aria-hidden="true">✦</div><p className="ps-kicker">СВЯЩЕННОЕ ПИСАНИЕ · СВЯТЫЕ ОТЦЫ</p>
 <h1>В поисках истины</h1><p className="ps-lead">Задайте вопрос. Найдите слово Писания.<br className="ps-desktop"/> Откройте его смысл вместе со святыми отцами.</p>
 <form className="ps-search" onSubmit={e=>{e.preventDefault();void search(query)}}>
 <label className="ps-sr" htmlFor="truth-query">Вопрос, цитата или библейский стих</label>
 <input id="truth-query" name="query" maxLength={300} value={query} onChange={e=>setQuery(e.target.value)} placeholder="О чём вы хотите узнать?" required/>
 <button disabled={busy||!query.trim()}>{busy?"Ищем…":"Найти"} <span aria-hidden="true">↗</span></button></form>
 <p className="ps-hint">Обычный вопрос, приблизительная цитата или адрес стиха.</p>
 <div className="ps-examples">{examples.map(q=><button type="button" disabled={busy} key={q} onClick={()=>void search(q)}>{q} ↗</button>)}</div>
 <div className="ps-message" role="status">{busy?"Подбираем Писание и толкования…":error}</div>
 </section>
 <section ref={results} className="ps-results" aria-live="polite">
 {result&&<Results result={result} tab={tab} setTab={setTab} search={search}/>}
 </section>
 {!result&&!busy&&<section className="ps-intro"><div><span>01</span><h2>Писание</h2><p>66 канонических книг. Поиск по стихам и цитатам.</p></div><div><span>02</span><h2>Толкования</h2><p>Связанные со стихами труды святых отцов.</p></div><div><span>03</span><h2>Понимание</h2><p>Вопросы о вере и жизни с указанием первоисточников.</p></div></section>}
 <footer className="ps-footer"><span>Симфония · исследовательская версия</span><a href="/privacy">О приватности</a><a href="/sources">О текстах и источниках</a></footer>
 </main>
}

function Results({result:r,tab,setTab,search}:{result:Result;tab:string;setTab:(s:string)=>void;search:(s:string)=>Promise<void>}){
 const n=r.directFeofan.length+r.patristicTexts.length+r.catalogue.length;
 return <>
 <div className="ps-result-head"><p className="ps-kicker">РЕЗУЛЬТАТЫ ПОИСКА</p><h2>{r.query}</h2><p>{r.mode==="REFERENCE"?"Найденное место Писания и связанные с ним толкования.":"Материалы для исследования вашего вопроса."}</p></div>
 {r.status==="NO_MATCH"&&<div className="ps-panel"><h3>Точного совпадения пока нет</h3><p>Попробуйте короткую цитату или библейский адрес. Мы не будем придумывать ответ без источника.</p></div>}
 {r.answer&&<article className="ps-panel ps-answer"><span className="ps-label">Редакционный черновик</span><h3>Краткое объяснение</h3><p>{r.answer.text}</p><small>Требуется богословская проверка. Ниже — места Писания для самостоятельного чтения.</small></article>}
 {!!r.choices.length&&<div className="ps-panel"><h3>Уточните смысл вопроса</h3>{r.choices.map(c=><button className="ps-choice" key={c.id} onClick={()=>void search(c.question)}>{c.question} →</button>)}</div>}
 <div className="ps-tabs" role="group" aria-label="Виды материалов">{[{id:"all",label:"Все материалы"},{id:"bible",label:"Писание",count:r.scripture.length},{id:"fathers",label:"Святые отцы",count:n}].map(t=><button key={t.id} type="button" aria-pressed={tab===t.id} onClick={()=>setTab(t.id)}>{t.label}{t.count!==undefined&&<span>{t.count}</span>}</button>)}</div>
 {tab!=="fathers"&&<section className="ps-result-section"><h3>Священное Писание</h3>{!r.scripture.length&&<p>Места Писания пока не найдены.</p>}{r.scripture.map(e=><article className="ps-panel ps-verse" key={e.id}><a className="ps-ref" href={e.osis?"/scripture/"+e.osis.split(".").slice(0,2).join("/")+"#v"+e.osis.split(".")[2]:e.url}>{e.label}</a><blockquote>{e.text}</blockquote><div className="ps-source">Синодальный перевод · <a href={e.url} rel="noreferrer">Источник текста ↗</a></div>{r.mode!=="REFERENCE"&&e.osis&&<button className="ps-inline" onClick={()=>void search(e.osis!)}>Толкования к этому стиху →</button>}</article>)}</section>}
 {tab!=="bible"&&<section className="ps-result-section"><h3>Толкования и святоотеческие тексты</h3>
 {!!r.directFeofan.length&&r.directFeofan.map(c=><article className="ps-panel" key={c.id}><span className="ps-label">{c.relation==="CITES"?"Прямая цитата Писания":"Чтение дня"}</span><h4>{c.author}</h4><p className="ps-context">{c.locator}</p>{c.text.split("\n\n").map((p,i)=><p key={i}>{p}</p>)}<a className="ps-source" href={c.url} rel="noreferrer">Читать оригинал ↗</a></article>)}
 {!!r.moreDirect&&<p>Ещё связанных размышлений: {r.moreDirect}. Уточните конкретный стих.</p>}
 {!!r.catalogue.length&&<div className="ps-panel"><h4>Другие толкования по стихам</h4><p className="ps-context">Прямые связи из каталога «Азбуки веры». Полные тексты доступны у источника.</p>{r.catalogue.map(c=><div className="ps-link-row" key={c.recordId}><div><b>{c.author}</b><a href={c.url} rel="noreferrer">{c.title} ↗</a></div><a href={c.verseUrl} rel="noreferrer">{c.label}</a></div>)}</div>}
 {!!r.patristicTexts.length&&<><h4 className="ps-subhead">Дополнительные материалы по теме</h4>{r.patristicTexts.map(c=><article className="ps-panel" key={c.id}><span className="ps-label">Материал для исследования</span><h4>{c.author}</h4><p>{c.text}</p><a className="ps-source" href={c.url} rel="noreferrer">{c.locator} ↗</a></article>)}</>}
 {!n&&<p>В подключённой библиотеке пока нет подходящих толкований.</p>}
 </section>}
 </>
}
