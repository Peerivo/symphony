// Separate loopback intake for the existing UI and corpus writer.
// No poller, no Telegram credentials and no automatic publication.
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {Queue} from '../telegram/queue.mjs';
import {localQueue} from '../telegram/bot.mjs';

process.umask(0o077);
if(process.env.SYMPHONY_DESK_INTAKE!=='yes')throw Error('disabled');
const key=name=>readFileSync(join(process.env.CREDENTIALS_DIRECTORY,name),'utf8').trim();
const q=new Queue(join(process.env.STATE_DIRECTORY,'selection.db'));
if(q.get('identity'))throw Error('use an isolated selection database');
const intake=localQueue(q,key('selection-key'),key('writer-key'));
intake.listen(3568,'127.0.0.1',()=>{
 // Only the operator can tell an interrupted offer from an in-flight one.
 q.recover({offers:false});
 setInterval(()=>q.clean(),60000).unref();
});
