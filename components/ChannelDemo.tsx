"use client";
import {useState} from "react";
import morning from "./channel/morning.jpg";
import evening from "./channel/evening.jpg";
const title="Как справиться с тревогой о будущем?";
const initial="Христос призывает не жить завтрашней заботой вместо сегодняшней жизни. Молитва, благодарность и посильное действие помогают не подчинять всю жизнь тревоге. При устойчивой тревоге уместна и помощь специалиста.";
const stages=["Отбор вопроса","Предпросмотр","Канал"];
// Isolated example. No API, cookies, credentials, query input or persistent state.
export default function ChannelDemo(){
 const [step,setStep]=useState(0),[rev,setRev]=useState(1),[text,setText]=useState(initial),[draft,setDraft]=useState("");
 const [editing,setEditing]=useState(false);
 const move=(n:number)=>{setStep(n);setEditing(false);window.scrollTo(0,0)};
 function revise(s:string){setText(s);setRev(rev+1);move(1)}
 const restart=()=>{setText(initial);setRev(1);move(0)};
 return <main className="sc-demo">
 <nav><a href="/">← Симфония</a><button onClick={restart}>Сначала</button></nav>
 <div className="sc-tip">Демонстрация · без отправки в Telegram</div>
 <ol>{stages.map((s,i)=><li key={s} aria-current={step===i?"step":undefined}>{i+1} {s}</li>)}</ol>
 {step===3?<div className="sc-box"><h1>Публикация отменена</h1><p>Этот вопрос останется вне канала.</p><button onClick={restart}>Выбрать заново</button></div>:<>
 <div className="sc-box">
 {step!==0&&<img src={(rev%2?morning:evening).src} alt="Утро над озером. Храм на холме."/>}
 <article>
 <small>{step===0?"Личное сообщение владельцу":step===1?"Редакция "+rev:"Симфония · вид в канале"}</small>
 <h1>{title}</h1>
 <p>{text}</p>
 <strong>Священное Писание</strong>
 <p className="sc-links"><a href="https://azbyka.ru/biblia/in/?Mt.6:34=">Мф. 6:34</a> · <a href="https://azbyka.ru/biblia/in/?Phil.4:6=">Флп. 4:6</a> · <a href="https://azbyka.ru/biblia/in/?1Pet.5:7=">1 Пет. 5:7</a></p>
 {step!==0&&<><strong>Святоотеческие наставления</strong>
 <p className="sc-links"><a href="https://azbyka.ru/otechnik/Feofilakt_Bolgarskij/tolkovanie-na-evangelie-ot-matfeja/6">Феофилакт Болгарский, блж. · Мф. 6:34</a></p><a href="/">Симфония</a></>}
 </article></div>
 {step===0&&<div className="sc-buttons"><button className="primary" onClick={()=>move(1)}>Подготовить публикацию</button><button onClick={()=>move(3)}>Не публиковать</button></div>}
 {step===1&&(editing?<div className="sc-buttons"><label>Новая редакция ответа<textarea maxLength={760} value={draft} onChange={e=>setDraft(e.target.value)}/></label>
 <button className="primary" disabled={!draft.trim()} onClick={()=>revise(draft.trim())}>Показать новый макет</button><button onClick={()=>setEditing(false)}>Назад</button></div>:
 <div className="sc-buttons">
 <button className="primary" onClick={()=>move(2)}>Опубликовать</button>
 <button onClick={()=>revise(text.includes("\n")?text.replace(/\s+/g," "):text.replace(/([.!?])\s+/g,"$1\n\n"))}>Переработать</button>
 <button onClick={()=>{setEditing(true);setDraft(text)}}>Изменить ответ</button>
 <button onClick={()=>move(3)}>Отменить</button>
 </div>)}
 {step===2&&<div className="sc-tip">Так читатели увидят утверждённый пост. Это пример, в Telegram ничего не отправлено.</div>}
 </>}
 </main>;
}
