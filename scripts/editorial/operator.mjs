// Manual operator tool. No Telegram bot tokens. Only 'sync' contacts local Notify.
import {join} from 'node:path';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {Queue} from '../telegram/queue.mjs';
import {Desk,ownerNotify} from './desk.mjs';

process.umask(0o077);
const [cmd,id,arg,mid]=process.argv.slice(2);
const dir=process.env.STATE_DIRECTORY;
if(!dir||!dir.startsWith('/')||!['sync','design','preview','export'].includes(cmd))throw Error('usage');
if(cmd!=='sync'&&!/^[a-f0-9]{18}$/.test(id))throw Error('id');
const notify=cmd==='sync'?ownerNotify(readFileSync(join(process.env.CREDENTIALS_DIRECTORY,'notify-service-token'),'utf8').trim()):null;
const q=new Queue(join(dir,'selection.db'));
try{
 const desk=new Desk(q,notify);
 if(cmd==='sync')await desk.sync();
 else if(cmd==='preview')desk.preview(id,{proof:arg,message_id:Number(mid)});
 else{
  if(cmd==='design')await desk.design(id,arg?readFileSync(arg):undefined);
  const asset=desk.asset(id,cmd==='design'?'desk_layout':'desk_approved');
  const target=join(dir,cmd+'-'+id+'-'+asset.proof);
  mkdirSync(target,{mode:0o700});
  writeFileSync(join(target,'photo.jpg'),asset.photo,{flag:'wx'});
  writeFileSync(join(target,'caption.txt'),asset.html,{flag:'wx'});
  console.log(JSON.stringify({id,proof:asset.proof,destination:asset.destination}));
 }
}finally{q.close()}
