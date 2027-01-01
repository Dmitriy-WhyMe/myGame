// Isolated load/contract check. Compile research-service first or supply RESEARCH_SMOKE_EXE.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {randomBytes}=require('node:crypto'),{spawn}=require('node:child_process'),{once}=require('node:events');
const {setTimeout:delay}=require('node:timers/promises');
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'mygame-research-scheduler-'));
const exe=process.env.RESEARCH_SMOKE_EXE||path.resolve(__dirname,'../target/debug/research-service'+(process.platform==='win32'?'.exe':''));
let child,base;
const key=randomBytes(32).toString('hex');
const state=path.join(scratch,'jobs.json'),keyFile=path.join(scratch,'research.key');
async function start(){
 const net=require('node:net'); const probe=net.createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
 const port=probe.address().port;await new Promise(r=>probe.close(r));
 base='http://127.0.0.1:'+port;
 const env={...process.env,RESEARCH_SERVICE_PORT:String(port),RESEARCH_KEY_FILE:keyFile,RESEARCH_STATE_FILE:state};
 delete env.RESEARCH_SERVICE_KEY; // First startup mirrors a fresh checkout: no key file yet.
 child=spawn(exe,[],{cwd:scratch,env,windowsHide:true,stdio:['ignore','ignore','pipe']});
 child.stderr.on('data',data=>process.stderr.write(data));
 for(let i=0;i<100;i++){if(child.exitCode!==null)throw Error('research-service quit');try{if((await fetch(base+'/health')).ok)return}catch{}await delay(100)}
 throw Error('research-service not ready');
}
async function stop(){if(child&&child.exitCode===null){const exited=once(child,'exit');child.kill();await exited} child=undefined;}
async function req(method,url,body,status=200,auth=true){
 const r=await fetch(base+url,{method,headers:{'Content-Type':'application/json',...(auth?{'x-research-key':key}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 assert.equal(r.status,status,method+' '+url+' '+await r.clone().text());const t=await r.text();return t&&status===200?JSON.parse(t):undefined;
}
async function main(){
 await start();assert(!fs.existsSync(keyFile));
 await req('POST','/claim',{limit:1},401);
 fs.writeFileSync(keyFile,key,{flag:'wx',mode:0o600});
 assert.equal((await req('POST','/claim',{limit:1})).jobs.length,0);
 console.log('PASS cold startup without shared key, rejected access until generated');
 const due=Date.now()-1;const jobs=Array.from({length:300},(_,i)=>({profileId:i+1,dueAt:due+i%3}));
 // Explicitly use past deadlines; no real user or profile store is accessed.
 jobs.forEach(j=>j.dueAt-=1000);
 await req('POST','/claim',{limit:1},401,false);
 let startAt=performance.now();
 await req('POST','/reconcile',{jobs});
 await req('PUT','/jobs/301',{dueAt:Date.now()+3600000});
 const seen=new Set(), batches=[];
 for(let i=0;i<3;i++){const result=await req('POST','/claim',{limit:128});batches.push(...result.jobs);for(const j of result.jobs){assert(!seen.has(j.profileId));seen.add(j.profileId)}}
 assert.equal(seen.size,300);assert(!seen.has(301));
 assert.equal((await req('POST','/claim',{limit:128})).jobs.length,0);
 const first=batches[0];
 for(const j of batches) await req('POST','/jobs/'+j.profileId+'/ack',{token:j.token,dueAt:null});
 console.log('PASS 300 due profiles, distinct leases, future jobs excluded, acknowledged in '+Math.round(performance.now()-startAt)+' ms (synthetic local workload, not game throughput)');
 // Restart: a previously persisted due job is still pending; duplicate token cannot ack it.
 await req('PUT','/jobs/99',{dueAt:Date.now()-1000});
 await stop();await start();
 const q=await req('POST','/claim',{limit:128});assert.equal(q.jobs.length,1);assert.equal(q.jobs[0].profileId,99);
 await req('POST','/jobs/'+first.profileId+'/ack',{token:first.token,dueAt:null},409);
 await stop();await start();
 assert.equal((await req('POST','/claim',{limit:128})).jobs.length,0);
 let retried;
 for(let i=0;i<80;i++){const result=await req('POST','/claim',{limit:128});if(result.jobs.length){retried=result.jobs[0];break}await delay(250)}
 assert.equal(retried?.profileId,99);assert.notEqual(retried.token,q.jobs[0].token);
 await req('POST','/jobs/99/ack',{token:q.jobs[0].token,dueAt:null},409);
 await req('POST','/jobs/99/ack',{token:retried.token,dueAt:null});
 assert.equal((await req('POST','/claim',{limit:128})).jobs.length,0);
 console.log('PASS persisted deadlines on restart and stale token rejection');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await stop();if(path.dirname(scratch)!==path.resolve(os.tmpdir())||!path.basename(scratch).startsWith('mygame-research-scheduler-'))throw Error('Temporary path invalid');fs.rmSync(scratch,{recursive:true,force:true})});
