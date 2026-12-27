"use client";
import {useState} from "react";
type Link={label:string;url:string};
export type ChannelView={question:string;answer:string;verses:Link[];father:Link|null};
export default function ChannelProposal({item,enabled}:{item:ChannelView|null;enabled:boolean}){
 const [agreed,setAgreed]=useState(false),[question,setQuestion]=useState(""),[status,setStatus]=useState("");
 if(!item&&!enabled)return null;
 const busy=status==="Отправляем…",done=status==="Вопрос принят на рассмотрение.";
 async function submit(){
  if(!enabled||!agreed||busy||done)return;
  setStatus("Отправляем…");
  try{
   const res=await fetch("/api/public-search",{method:"POST",headers:{"content-type":"application/json"},
     body:JSON.stringify({phase:"selection",agreed:true,version:"selection-1",query:item?.question??question.trim()}),cache:"no-store"});
   setStatus(res.status===202?"Вопрос принят на рассмотрение.":res.status===400?"Нужен общий вопрос без личных подробностей, имён и цифр. Завершите его вопросительным знаком.":res.status===429?"Слишком много запросов. Попробуйте позже.":"Приём предложений временно закрыт.");
  }catch{setStatus("Не удалось подтвердить приём. Попробуйте позже.")}
 }
 return <details className="ps-channel">
 <summary>{enabled?"Предложить вопрос для канала":"Как будет выглядеть публикация"}</summary>
 {item&&<><p className="ps-context">Пример оформления · редакционный черновик</p>
 <div className="ps-mock"><div className="ps-cover"><strong>{item.question}</strong><small>СИМФОНИЯ</small></div>
 <div className="ps-caption"><p>{item.answer}</p>
 <b>Священное Писание</b><div>{item.verses.map(v=><a href={v.url} rel="noreferrer" key={v.url}>{v.label}</a>)}</div>
 {item.father&&<><b>Святоотеческие наставления</b><div><a href={item.father.url} rel="noreferrer">{item.father.label}</a></div></>}
 </div></div></>}
 {!enabled?<p className="ps-context">Предпросмотр на сайте. В Telegram ничего не отправляется. <a href="/?demo=telegram">Попробовать отбор на примере</a></p>:<>
 {!item&&<label>Сформулируйте общий вопрос без имён, контактов и личных обстоятельств.
 <textarea maxLength={155} value={question} placeholder="Как научиться прощать?" disabled={done||busy}
 onChange={e=>{setQuestion(e.target.value);setAgreed(false);setStatus("")}}/></label>}
 <p>Публикацию выбирает редактор. Личный ответ через эту форму не предусмотрен.</p>
 {!done&&<><label className="consent"><input type="checkbox" checked={agreed} disabled={busy} onChange={e=>setAgreed(e.target.checked)}/>
 Соглашаюсь на сохранение {item?"этого редакционного вопроса и ответа":"введённого здесь вопроса, его обработку моделью GigaChat через Cloud.ru"}, передачу вопроса и ответа редактору в Telegram и возможную открытую публикацию в канале. <a href="/privacy">Подробнее</a></label>
 <button className="ps-inline" disabled={busy||!agreed||(!item&&!question.trim())} onClick={()=>void submit()}>Предложить редактору</button></>}
 <p role="status">{status}</p></>}
 </details>;
}
