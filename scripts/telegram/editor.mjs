import {caption,picture,digest,reflow,esc} from "./card.mjs";

const buttons=(row,choices)=>({inline_keyboard:choices.map(([text,action])=>[
 {text,callback_data:[row.id,row.data.rev,action].join(":")}
])});
function mid(m){if(!Number.isSafeInteger(m?.message_id)||m.message_id<=0)throw Error("message");return m.message_id}
export class Editor{
 constructor(queue,api,owner,channel,writer=false){
  this.writer=writer;
  this.q=queue;this.api=api;this.owner=owner;this.channel=channel;
  if(!Number.isSafeInteger(owner)||owner<=0||!Number.isSafeInteger(channel)||channel>=0)throw Error("destination");
 }
 send(text,reply_markup){
  return this.api("sendMessage",{chat_id:this.owner,text,parse_mode:"HTML",reply_markup,link_preview_options:{is_disabled:true}});
 }
 async offer(){
  const revision=this.q.first("revised")??this.q.first("fallback");
  if(this.owned(revision)){
   if(revision.state==="fallback"){
    const locked=this.q.move(revision,"revised",{revision:false});
    await this.send("Новый ответ не прошёл проверку. Сохранила текст и изменила оформление.");
    return this.preview(locked,reflow(locked.data.text));
   }
   return this.preview(revision,reflow(revision.data.item.answer));
  }
  const next=this.q.first("ready");
  if(!next)return;
  const r=this.q.move(next,"offering",{owner:this.owner,channel:this.channel});
  const item=r.data.item;
  try{
   const text="<b>Симфония · Отбор вопроса</b>\n\n"+esc(item.question)+"\n\n"+esc(item.answer)+
    "\n\n"+esc(item.verses.map(v=>v.label).join(" · "))+"\n\nПроверьте смысл, источники и отсутствие личных сведений. Выбор пока ничего не публикует.";
   const ctrl=await this.send(text,buttons(r,[["Подготовить публикацию","prepare"],["Не публиковать","reject"]]));
   return this.q.move(r,"select",{control:mid(ctrl)});
  }catch{this.q.move(r,"hold")}
 }
 async preview(r,text){
  const rev=r.data.rev+1;
  let html;
  try{html=caption(r.data.item,text)}
  catch(e){
   if(e.message!=="long")throw e;
   return this.ask(r,"Подпись не помещается в одну публикацию. Пришлите сокращённый текст ответа.");
  }
  const lock=this.q.move(r,"rendering",{rev,text,html});
  try{
   const image=await picture(r.data.item,rev);
   const photo=await this.api("sendPhoto",{chat_id:this.owner,caption:html,parse_mode:"HTML"},image);
   const source=mid(photo);
   const hash=digest(image,html);
   const control=await this.send("Редакция "+rev+" · Канал <code>"+this.channel+"</code>\nОпубликовать сообщение выше без изменений?",
    buttons(lock,[["Опубликовать","publish"],["Переработать","redo"],["Изменить ответ","edit"],["Отменить","cancel"]]));
   return this.q.move(lock,"review",{source,hash,control:mid(control),proof:digest(JSON.stringify([source,hash,html,rev,this.owner,this.channel]))});
  }catch{this.q.move(lock,"hold")}
 }
 async ask(r,reason="Пришлите новый текст ответа в ответ на это сообщение. Вопрос, ссылки и подпись сохранятся."){
  const lock=this.q.move(r,"prompting",{rev:r.data.rev+1});
  try{
   const prompt=await this.send(reason+"\n\n"+esc(r.data.item.question)+"\n\nДля отмены ответьте /cancel.",{force_reply:true,selective:true});
   return this.q.move(lock,"editing",{control:mid(prompt)});
  }catch{this.q.move(lock,"hold")}
 }
 async publish(r){
  const {source,hash,html,rev,proof}=r.data;
  if(digest(JSON.stringify([source,hash,html,rev,this.owner,this.channel]))!==proof)return;
  const lock=this.q.move(r,"publishing");
  let sent;
  try{
   sent=mid(await this.api("copyMessage",{chat_id:this.channel,from_chat_id:this.owner,message_id:source}));
  }catch{
   this.q.move(lock,"unknown");
   await this.send("Доставка требует сверки с каналом. Автоповтор заблокирован. Код "+r.id);
   return;
  }
  const done=this.q.move(lock,"published",{sent});
  await this.send("Опубликовано. Номер сообщения "+sent+".");
  return done;
 }
 actor(message,from){
  return message?.chat?.type==="private"&&message.chat.id===this.owner&&from?.id===this.owner&&!from.is_bot;
 }
 owned(row){
  return row&&row.data.owner===this.owner&&row.data.channel===this.channel&&row.created>Date.now()-30*86400000;
 }
 async handle(update){
  const cb=update.callback_query;
  if(!cb){
   const msg=update.message;
   if(!this.actor(msg,msg?.from)||!msg.reply_to_message||!msg.text?.trim())return;
   const row=this.q.read(this.q.db.prepare("select * from proposals where state='editing' and json_extract(data,'$.control')=?").get(msg.reply_to_message.message_id));
   if(!this.owned(row))return;
   const text=msg.text.trim();
   if(text==="/cancel")return this.q.move(row,"cancelled");
   if(text.length>1000||/(?:https?:|@|www\.|\d[\d -]{6,}\d)/iu.test(text))return this.ask(row,"Уберите контакты и ссылки, сократите ответ до 1000 знаков.");
   return this.preview(row,text);
  }
  if(!this.actor(cb.message,cb.from))return;
  const [id,rev,action,extra]=(cb.data||"").split(":");
  const r=this.q.find(id);
  const allowed=this.owned(r)&&extra===undefined&&String(r.data.rev)===rev&&r.data.control===cb.message.message_id&&
    (r.state==="select"?["prepare","reject"]:r.state==="review"?["publish","redo","edit","cancel"]:[]).includes(action);
  await this.api("answerCallbackQuery",{callback_query_id:cb.id,text:allowed?"Принято":"Это решение уже недоступно"}).catch(()=>{});
  if(!allowed)return;
  if(action==="reject"||action==="cancel")return this.q.move(r,action==="reject"?"rejected":"cancelled");
  if(action==="prepare")return this.preview(r,r.data.item.answer);
  if(action==="edit")return this.ask(r);
  if(action==="redo"){
   if(this.writer){
    const changed=this.q.move(r,"rewrite",{revision:true,attempt:0});
    await this.send("Готовлю новую редакцию по первоисточникам. Предыдущее решение недействительно. Обработка начнётся в ближайшем цикле.");
    return changed;
   }
   const formatted=reflow(r.data.text);
   const next=formatted!==r.data.text?formatted:r.data.text.replace(/\s+/gu," ");
   return this.preview(r,next);
  }
  if(action==="publish")return this.publish(r);
 }
}
