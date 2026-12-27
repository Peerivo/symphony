"use client";
import ChannelDemo from "./ChannelDemo";
import ChannelProposal,{type ChannelView} from "./ChannelProposal";
import {useState,useRef,useEffect,useId} from "react";
import {readingPreview} from "../lib/reading-preview";
import type {DialogueResult} from "../lib/dialogue-search";
import type {compactPublicAnswer} from "../lib/public-search";
type Result=DialogueResult&{channelEnabled?:boolean;channelCard?:ChannelView|null;aiAnswer?:Awaited<ReturnType<typeof compactPublicAnswer>>;aiStatus?:string};
const examples=["Как простить обидчика","Зачем молиться если Бог всё знает?","Притч. 3:7","Пс. 1:1"];
export default function PublicSearch({researchLinks=false}:{researchLinks?:boolean}){
 const [query,setQuery]=useState(""),[result,setResult]=useState<Result|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[tab,setTab]=useState("all");
 const [demo,setDemo]=useState(false);
 const running=useRef(false),results=useRef<HTMLElement>(null);
 async function search(value:string,consent=false,references?:string[],previousReferences?:string[],explain=false){
  const q=value.trim();if(!q||running.current)return;
  running.current=true;setQuery(q);setBusy(true);setError("");if(!consent||result?.query!==q){setResult(null);setTab("all")};
  try{
   const res=await fetch("/api/public-search",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({query:q,...(consent?{consent:true}:{}),...(explain?{phase:"explain"}:{}),...(previousReferences?{previousReferences}:{}),...(references?{phase:"answer",references}:{})}),cache:"no-store"});
   const data=await res.json();
   if(!res.ok){setError(res.status===429?"Лимит запросов. Повторите через минуту.":"Не удалось выполнить поиск. Попробуйте указать стих.");return}
   setResult(previous=>references&&previous?.query===q?{...previous,aiAnswer:data.aiAnswer,aiStatus:data.aiStatus}:data);requestAnimationFrame(()=>results.current?.scrollIntoView({behavior:"smooth",block:"start"}));
  }catch{setError("Поиск временно недоступен. Повторите запрос.")}finally{running.current=false;setBusy(false)}
 }
 useEffect(()=>{if(new URLSearchParams(location.search).get("demo")==="telegram"){setDemo(true);return}const verse=new URLSearchParams(location.search).get("verse");if(verse&&/^[1-3]?[A-Za-z]+\.\d{1,3}\.\d{1,3}$/.test(verse))void search(verse)},[]);
 if(demo)return <ChannelDemo/>;
 return <main className={"public-symphony"+(result?" ps-has-results":"")}>
 <header className="ps-header"><a className="ps-brand" href="/"><img src="/symphony-icon.webp" width={34} height={34} alt=""/><span>Симфония<small>ПИСАНИЕ И ПРЕДАНИЕ</small></span></a><nav aria-label="Основное меню"><a href="/scripture">Библия</a><a href="/sources">Источники</a></nav></header>
 <section className="ps-hero">
 <p className="ps-kicker">СВЯЩЕННОЕ ПИСАНИЕ · СВЯТЫЕ ОТЦЫ</p>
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
 {result&&<Results key={result.query} result={result} tab={tab} setTab={setTab} search={search}/>}
 </section>
 {!result&&!busy&&<section className="ps-intro"><div><span>01</span><h2>Писание</h2><p>66 канонических книг. Поиск по стихам и цитатам.</p></div><div><span>02</span><h2>Толкования</h2><p>Связанные со стихами труды святых отцов.</p></div><div><span>03</span><h2>Понимание</h2><p>Вопросы о вере и жизни с указанием первоисточников.</p></div></section>}
 {researchLinks&&!result&&<nav aria-label="Исследования" className="ps-paths">
  <a href="/path/transform-thinking">Преобразование мышления и сердца</a>
  <a href="/path/islam-and-orthodoxy">Ислам и православное христианство</a>
 </nav>}
 <footer className="ps-footer"><span>Симфония · версия 3.0</span><a href="/privacy">О приватности</a><a href="/sources">О текстах и источниках</a><div className="ps-feedback">Обратная связь: <a href="mailto:triombus@gmail.com?subject=%D0%A1%D0%B8%D0%BC%D1%84%D0%BE%D0%BD%D0%B8%D1%8F">triombus@gmail.com</a></div></footer>
 </main>
}

function Results({result:r,tab,setTab,search}:{result:Result;tab:string;setTab:(s:string)=>void;search:(s:string,consent?:boolean,references?:string[],previousReferences?:string[],explain?:boolean)=>Promise<void>}){
 const notes=r.plan?.notes??r.directNotes??[];
 const n=notes.length+(r.vectorReadings?.length??0)+r.directFeofan.length+r.patristicTexts.length+r.catalogue.length+(r.summaryCandidates?.length??0);
 const [consent,setConsent]=useState(false);
 const [follow,setFollow]=useState("");
 const previous=r.scripture.flatMap(v=>v.osis?[v.osis]:[]).slice(0,5);
 if(r.safety)return <article className="ps-panel ps-answer" role="alert">
  <h2>Вы сейчас в безопасности?</h2>
  <p>Если есть риск, что вы сейчас причините себе вред, позвоните в местную экстренную службу или попросите кого-то рядом сделать это. Отойдите от опасных предметов и постарайтесь остаться рядом с другим человеком.</p>
  <p>Можно сказать близкому человеку прямо «Мне сейчас очень тяжело. Пожалуйста, побудь со мной и помоги обратиться за помощью».</p>
  <a href="https://www.who.int/news-room/questions-and-answers/item/suicide" rel="noreferrer">Рекомендации ВОЗ ↗</a>
 </article>;
 if(r.comparative)return <article className="ps-panel">
  <span className="ps-label">Исламские источники</span>
  <h2>{r.comparative.source?.label??r.query}</h2>
  {r.comparative.original&&<blockquote dir="rtl" lang="ar">{r.comparative.original.text}</blockquote>}
  {r.edition&&<><p><a href={r.edition.url} rel="noreferrer">Tanzil Project</a> · {r.edition.title}</p><details><summary>Источник и права</summary><pre className="source-notice">{r.edition.copyrightNotice}</pre></details></>}
  {r.comparative.source?<a href={r.comparative.source.url} rel="noreferrer">Открыть источник ↗</a>:<p>В этом каталоге пока нет такой ссылки.</p>}
 </article>;
 return <>
 <div className="ps-result-head"><p className="ps-kicker">РЕЗУЛЬТАТЫ ПОИСКА</p><h2>{r.mode==="REFERENCE"?r.scripture[0]?.label??r.query:r.query}</h2></div>
 {r.status==="NO_MATCH"&&<div className="ps-panel"><h3>Точного совпадения пока нет</h3><p>Попробуйте короткую цитату или библейский адрес. Мы не будем придумывать ответ без источника.</p></div>}
 {r.inherited&&<p className="ps-context">Уточнение по ранее найденным стихам</p>}
 {r.facets&&<p className="ps-context">Вопрос разделён на части для поиска. Проверьте основания для каждой из них.</p>}
 {r.plan&&<article className="ps-panel ps-answer">
  <span className="ps-label">Православный ответ · редакционный черновик</span>
  <h3>Краткий ответ</h3>
  {r.plan.sections.map((s,i)=><div key={i}><p>{s.text}</p>
   <div className="ps-answer-refs">{r.scripture.filter(v=>v.osis&&s.refs.includes(v.osis)).map(v=><a className="ps-inline" key={v.id} href={v.verseUrl} rel="noreferrer">{v.label} ↗</a>)}</div></div>)}
  {r.plan.comparison.length>0&&<div className="ps-answer-refs">{r.plan.comparison.map(c=><a className="ps-inline" key={c.id} href={c.url} rel="noreferrer">{c.label} ↗</a>)}</div>}
  <small>Требуется богословская проверка.</small>
 </article>}
 {notes.length>0&&tab!=="bible"&&<article className="ps-panel ps-answer">
  <span className="ps-label">Святоотеческое наставление · пересказ</span>
  {notes.map(c=><div key={c.url}><h3>{c.author}</h3><p>{c.text}</p><a href={c.url} rel="noreferrer">{c.work} ↗</a></div>)}
 </article>}
 {r.answer&&!r.plan&&<article className="ps-panel ps-answer"><span className="ps-label">Редакционный черновик</span><h3>Краткий ответ</h3><p>{r.answer.text}</p><small>Требуется богословская проверка.</small>{r.focus?.sources.map(s=><p className="ps-context" key={s.url}><a href={s.url} rel="noreferrer">{s.author}: {s.note} ↗</a></p>)}<div className="ps-answer-refs">{r.scripture.map(e=><a className="ps-inline" href={e.verseUrl} rel="noreferrer" key={e.id}>{e.label} ↗</a>)}</div></article>}
 {r.mode==="TOPIC"&&r.retrievalStatus!=="EXACT_QUOTE"&&<ChannelProposal item={r.channelCard??null} enabled={!!r.channelEnabled}/>}
 {r.relatedQuestion&&<div className="ps-panel"><p className="ps-context">Похожий вопрос с кратким ответом</p><button className="ps-choice" onClick={()=>void search(r.relatedQuestion!.question)}>{r.relatedQuestion.question} →</button></div>}
 {r.choices.some(c=>c.id!==r.relatedQuestion?.id)&&<div className="ps-panel"><h3>Уточните смысл вопроса</h3>{r.choices.filter(c=>c.id!==r.relatedQuestion?.id).map(c=><button className="ps-choice" key={c.id} onClick={()=>void search(c.question)}>{c.question} →</button>)}</div>}
{(r.aiStatus==="AVAILABLE"||r.aiAnswer?.status==="DRAFT_AI"||r.status==="FOUND"&&r.aiStatus!=="NOT_CONFIGURED"&&r.aiStatus!==undefined)&&(!r.answer||r.aiStatus==="AVAILABLE")&&<article className="ps-panel ps-answer">
 {r.aiAnswer?.status==="DRAFT_AI"?<><span className="ps-label">Ответ ИИ · требует проверки</span><h3>Краткий ответ</h3>{r.aiAnswer.statements.map((s,i)=><div key={i}><p>{s.text}</p><div className="ps-answer-refs">{s.sources.map(c=><details key={c.id}><summary>{c.label}</summary><blockquote>{c.quote}</blockquote><a href={c.url} rel="noreferrer">Проверить в источнике ↗</a></details>)}</div></div>)}</>:<><h3>Краткий ответ</h3><p className="ps-context">{r.aiStatus==="SOURCES_READY"?"Источники подобраны. Краткое объяснение можно запросить отдельно.":r.aiStatus==="AVAILABLE"?"Можно объяснить найденные стихи или поручить ИИ дополнительный поиск.":r.aiStatus==="NOT_CONFIGURED"?"Автоматическое объяснение ещё не подключено. Ниже — найденные материалы.":"Не удалось подготовить обоснованный ответ. Повторите поиск позже или укажите точный стих."}</p>{(r.aiStatus==="AVAILABLE"||r.aiStatus==="SOURCES_READY")&&<><label className="consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>Разрешаю отправить вопрос и источники поставщику ИИ.</label>{r.aiStatus==="AVAILABLE"&&!r.answer&&r.scripture.length>0&&<button className="ps-inline" disabled={!consent} onClick={()=>void search(r.query,true,undefined,undefined,true)}>Объяснить эти стихи</button>}<button className="ps-inline" disabled={!consent} onClick={()=>void search(r.query,true,r.aiStatus==="SOURCES_READY"?r.scripture.flatMap(e=>e.osis?[e.osis]:[]).slice(0,16):undefined)}>{r.aiStatus==="SOURCES_READY"?"Объяснить найденные источники":"Найти ответ с ИИ"}</button></>}</>}
 </article>}
 {r.status==="FOUND"&&!r.inherited&&!r.answer&&r.aiAnswer?.status!=="DRAFT_AI"&&["CANDIDATES","MODEL_CANDIDATES"].includes(r.retrievalStatus)&&<p className="ps-context ps-candidate-notice">{r.semantic==="ARCHIVE"?"Для этого вопроса найдены библейские основания. Ответ ещё проходит проверку.":r.semantic==="VECTOR"?"Подобрали материалы по смыслу вопроса. Проверьте их в контексте.":"Связного ответа пока нет. Ниже — предварительная подборка источников; соответствие вопросу требует проверки."}</p>}
 {previous.length>0&&<form className="ps-follow" onSubmit={e=>{e.preventDefault();void search(follow,false,undefined,previous)}}>
  <label htmlFor="follow-query">Уточнить по найденным стихам</label>
  <div><input id="follow-query" maxLength={300} value={follow} onChange={e=>setFollow(e.target.value)} placeholder="А что говорят святые отцы?" required/>
  <button type="submit" disabled={!follow.trim()}>Спросить</button></div>
  <button type="button" className="ps-inline" onClick={()=>void search("Покажи контекст стиха",false,undefined,previous)}>Контекст первого стиха →</button>
 </form>}
 <div className="ps-tabs" role="group" aria-label="Виды материалов">{[{id:"all",label:"Все материалы"},{id:"bible",label:"Писание",count:r.scripture.length},{id:"fathers",label:"Святые отцы",count:n}].map(t=><button key={t.id} type="button" aria-pressed={tab===t.id} onClick={()=>setTab(t.id)}>{t.label}{t.count!==undefined&&<span>{t.count}</span>}</button>)}</div>
 {tab!=="fathers"&&<section className="ps-result-section"><h3>Священное Писание</h3>{!r.scripture.length&&<p>Места Писания пока не найдены.</p>}{r.scripture.slice(0,3).map(e=><article className="ps-panel ps-verse" key={e.id}><a className="ps-ref" href={e.osis?"/scripture/"+e.osis.split(".").slice(0,2).join("/")+"#v"+e.osis.split(".")[2]:e.url}>{e.label}</a><blockquote>{e.text}</blockquote><div className="ps-verse-tools"><span>Синодальный перевод · <a href={e.verseUrl} rel="noreferrer">Азбука веры ↗</a></span>{e.osis&&<button className="ps-inline" onClick={()=>{if(r.mode==="REFERENCE")setTab("fathers");else void search(e.osis!)}}>Толкования к стиху →</button>}</div></article>)}{r.scripture.length>3&&<details className="ps-more"><summary>Ещё {r.scripture.length-3} мест Писания</summary>{r.scripture.slice(3).map(e=><article className="ps-panel ps-verse" key={e.id}><a className="ps-ref" href={e.osis?"/scripture/"+e.osis.split(".").slice(0,2).join("/")+"#v"+e.osis.split(".")[2]:e.url}>{e.label}</a><blockquote>{e.text}</blockquote><div className="ps-verse-tools"><span>Синодальный перевод · <a href={e.verseUrl} rel="noreferrer">Азбука веры ↗</a></span>{e.osis&&<button className="ps-inline" onClick={()=>{if(r.mode==="REFERENCE")setTab("fathers");else void search(e.osis!)}}>Толкования к стиху →</button>}</div></article>)}</details>}</section>}
 {tab!=="bible"&&<section className="ps-result-section"><h3>Святоотеческие наставления и толкования</h3>
 {r.directFeofan.map(c=><ReadingCard key={c.id} {...c} fullReflection/>)}
 {!!r.moreDirect&&<p>Ещё связанных размышлений: {r.moreDirect}. Уточните конкретный стих.</p>}
 {!!r.catalogue.length&&<div className="ps-panel"><h4>Другие толкования по стихам</h4><p className="ps-context">Прямые связи из каталога «Азбуки веры». Полные тексты доступны у источника.</p>{r.catalogue.slice(0,4).map(c=><div className="ps-link-row" key={c.recordId}><div><b>{c.author}</b><a href={c.url} rel="noreferrer">{c.title} ↗</a></div><a href={c.verseUrl} rel="noreferrer">{c.label}</a></div>)}{r.catalogue.length>4&&<details className="ps-more"><summary>Ещё {r.catalogue.length-4} ссылок на толкования</summary>{r.catalogue.slice(4).map(c=><div className="ps-link-row" key={c.recordId}><div><b>{c.author}</b><a href={c.url} rel="noreferrer">{c.title} ↗</a></div><a href={c.verseUrl} rel="noreferrer">{c.label}</a></div>)}</details>}</div>}
 {!!r.vectorReadings?.length&&<><h4 className="ps-subhead">Близкие по смыслу наставления</h4><p className="ps-context">Эти тексты подобраны по теме вопроса. Прямой связи с конкретным стихом может не быть.</p>{r.vectorReadings.map(c=><ReadingCard key={c.id} {...c} fullReflection/>)}</>}
 {!!r.patristicTexts.length&&<><h4 className="ps-subhead">Дополнительные материалы по теме</h4>{r.patristicTexts.map(c=><ReadingCard key={c.id} {...c}/>)}</>}
 {!!r.summaryCandidates?.length&&<><h4 className="ps-subhead">По основной мысли толкования</h4><p className="ps-context">Тематические совпадения, не прямые толкования выбранных стихов.</p>{r.summaryCandidates.map(c=><ReadingCard key={c.id} {...c} fullReflection/>)}</>}
 {!n&&<p>В подключённой библиотеке пока нет подходящих толкований.</p>}
 </section>}
 </>
}

function ReadingCard({author,work,locator,url,text,linkedLabels,relation,summary,fullReflection=false}:{author:string;work:string;locator:string;url:string;text:string;linkedLabels:string[];relation:string;summary?:{text:string;status:string}|null;fullReflection?:boolean}){
 const [expanded,setExpanded]=useState(false);
 const id=useId();
 const preview=readingPreview(text);
 const shown=expanded?text:preview.text;
 const paragraphs=shown.split("\n\n");
 return <article className="ps-panel ps-reading">
  <h4>{author}</h4>
  <p className="ps-context">{work} · {locator}</p>
  {!!linkedLabels.length&&<p className="ps-context ps-related">{relation==="READING_CONTEXT"?"К чтению":"Связано со стихами"}: {linkedLabels.join(", ")}</p>}
  {summary&&<div className="ps-context"><b>Основная мысль · редакционный черновик</b><p>{summary.text}</p></div>}
  <div id={id} className="ps-reading-body">{paragraphs.map((p,i)=><p key={i}>{p}{!expanded&&preview.hasMore&&i===paragraphs.length-1?"…":""}</p>)}</div>
  <div className="ps-reading-tools">
   {preview.hasMore&&<button type="button" className="ps-read-more" aria-expanded={expanded} aria-controls={id} onClick={()=>setExpanded(v=>!v)}>{expanded?"Свернуть":"Продолжить чтение"} <span aria-hidden="true">{expanded?"↑":"↓"}</span></button>}
   <a className="ps-source" href={url} rel="noreferrer">{fullReflection?"Оригинал произведения":"Читать в источнике"} ↗</a>
  </div>
 </article>
}
