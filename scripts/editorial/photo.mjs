// Trusted operator only. This module does not take arbitrary URLs or recipients.
const endpoint='https://notify-egress.peerivo.net/v1/owner/transport/';
const validId=s=>typeof s==='string'&&/^[1-9][0-9]{0,16}$/.test(s);
export function ownerPhoto({key,owner,bot},fetcher=fetch){
 if(typeof key!=='string'||!/^[A-Za-z0-9_-]{32,128}$/.test(key)||!validId(owner)||!validId(bot))throw Error('configuration');
 async function send(operation,payload){
  const res=await fetcher(endpoint+operation,{method:'POST',redirect:'error',
   signal:AbortSignal.timeout(35000),headers:{authorization:'Bearer '+key,'content-type':'application/json'},
   body:JSON.stringify(payload)});
  if(res.status!==200)throw Error('unconfirmed');
  const r=await res.json();
  if(!r?.ok||r.chat_type!=='private'||r.chat_id!==owner||r.bot_id!==bot)throw Error('identity');
  return r;
 }
 return {
  async verify(){
   const r=await send('symphonyCheck',{});
   if(r.username!=='peerivo_notify_bot')throw Error('wrong bot');
  },
  async upload({photo,html}){
   const jpeg=photo.toString('base64');
   if(jpeg.length>1400000||photo.length<128||html.length>3500)throw Error('layout too large');
   const r=await send('symphonyPhoto',{owner_id:owner,bot_id:bot,caption:html,jpeg});
   if(!Number.isSafeInteger(r.message_id)||r.message_id<1)throw Error('receipt');
   return r.message_id;
  }
 };
}

export async function deliverPreview(desk,id,expected,transport){
 const q=desk.q;
 // Preflight may take several seconds. Check consent, state and revision again after it.
 const row=q.find(id);
 if(!expected||desk.asset(id,'desk_layout').proof!==expected)throw Error('layout changed');
 await transport.verify();
 const asset=desk.asset(id,'desk_layout');
 if(asset.proof!==expected)throw Error('layout changed');
 const lock=q.move(row,'rendering');
 try{
  const preview=await transport.upload(asset);
  if(!Number.isSafeInteger(preview)||preview<1)throw Error('receipt');
  return q.move(lock,'desk_preview',{preview});
 }catch(e){
  if(q.find(id)?.seq===lock.seq)q.move(lock,'hold');
  throw e;
 }
}
