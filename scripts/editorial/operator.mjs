// Manual operator tool. Only sync and send-preview contact Notify.
import {join} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {ownerPhoto,deliverPreview} from './photo.mjs';
import {Queue} from '../telegram/queue.mjs';
import {Desk,ownerNotify} from './desk.mjs';

process.umask(0o077);
const [cmd,id,arg,mid]=process.argv.slice(2);
const dir=process.env.STATE_DIRECTORY;
if(!dir||!dir.startsWith('/')||!['sync','design','preview','export','send-preview','confirm','draft','edit'].includes(cmd))throw Error('usage');
if(cmd!=='sync'&&!/^[a-f0-9]{18}$/.test(id))throw Error('id');
const notify=cmd==='sync'?ownerNotify(readFileSync(join(process.env.CREDENTIALS_DIRECTORY,'notify-service-token'),'utf8').trim()):null;
const q=new Queue(join(dir,'selection.db'));
try{
 const desk=new Desk(q,notify);
 if(cmd==='sync')await desk.sync();
 else if(cmd==='send-preview'){
  const credential=name=>readFileSync(join(process.env.CREDENTIALS_DIRECTORY,name),'utf8').trim();
  const transport=ownerPhoto({key:credential('notify-photo-key'),owner:credential('owner-id'),bot:credential('notify-bot-id')});
  await deliverPreview(desk,id,arg,transport);
 }
 else if(cmd==='preview')desk.preview(id,{proof:arg,message_id:Number(mid)});
 else if(cmd==='draft')writeFileSync(arg,desk.draft(id).data.item.answer,{flag:'wx',mode:0o600});
 else if(cmd==='edit')desk.edit(id,readFileSync(arg,'utf8'));
 else if(cmd==='confirm'){
  if(!/^[1-9][0-9]*$/.test(mid))throw Error('channel message id required');
  desk.confirm(id,arg,Number(mid));
 }
 else{
  if(cmd==='design')await desk.design(id,arg?readFileSync(arg):undefined);
  const asset=cmd==='design'?desk.asset(id,'desk_layout'):desk.takeExport(id);
  const target=join(dir,cmd+'-'+id+'-'+asset.proof);
  mkdirSync(target,{mode:0o700});
  writeFileSync(join(target,'photo.jpg'),asset.photo,{flag:'wx'});
  writeFileSync(join(target,'caption.txt'),asset.html,{flag:'wx'});
  console.log(JSON.stringify({id,proof:asset.proof,destination:asset.destination}));
 }
}finally{q.close()}
