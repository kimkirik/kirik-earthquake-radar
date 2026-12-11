import {spawn} from 'node:child_process';

function milliseconds(value) {
  const match=/^(\d+(?:\.\d+)?)(ms|s|m|h)?$/.exec(value);
  if(!match || Number(match[1])<=0)throw Error('Invalid build timeout');
  return Number(match[1])*({ms:1,s:1000,m:60000,h:3600000}[match[2]||'s']);
}
const duration=milliseconds(process.env.SITES_BUILD_TIMEOUT||'3m');
const grace=milliseconds(process.env.SITES_BUILD_KILL_AFTER||'10s');
const [command,...args]=process.argv.slice(2);
if(!command)throw Error('Build command required');
// A separate process group lets timeout/interrupt clean up only this build's
// descendants; it never signals a shared dev server or another service.
const grouped=process.platform!=='win32';
const child=spawn(command,args,{stdio:'inherit',detached:grouped});
let expired=false,killTimer;
function signal(value){try{if(child.pid)grouped?process.kill(-child.pid,value):child.kill(value);}catch(error){if(error.code!=='ESRCH')throw error;}}
const timer=setTimeout(()=>{
  expired=true;console.error('Build exceeded its time limit.');signal('SIGTERM');
  killTimer=setTimeout(()=>signal('SIGKILL'),grace);
},duration);
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{signal('SIGKILL');process.exit(sig==='SIGINT'?130:143);});
child.on('error',error=>{clearTimeout(timer);clearTimeout(killTimer);console.error(error.message);process.exitCode=69;});
child.on('exit',(code,sig)=>{
  clearTimeout(timer);clearTimeout(killTimer);
  if(expired)signal('SIGKILL');
  process.exitCode=expired?124:code??(sig==='SIGINT'?130:143);
});
