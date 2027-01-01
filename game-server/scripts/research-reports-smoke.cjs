// Standalone isolated Node gateway + real Rust inbox integration. Build inbox-service first.
const assert=require('node:assert/strict'), fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {randomUUID}=require('node:crypto'),{once}=require('node:events'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'), scratch=fs.mkdtempSync(path.join(os.tmpdir(),'mygame-research-reports-'));
const runtime=path.join(scratch,'runtime');
const ts=require('typescript');
for (const rel of ['services/InboxService','storage/profiles.store','services/InboxSession','routes/inbox.routes']){
 const p=path.join(runtime,rel+'.js');fs.mkdirSync(path.dirname(p),{recursive:true});
 fs.writeFileSync(p,ts.transpileModule(fs.readFileSync(path.join(root,'src',rel+'.ts'),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText);
}
const {publishResearchReport,enqueueReport,flushReports}=require(path.join(runtime,'services/InboxService'));
const {upsertProfile,loadProfilesSafe}=require(path.join(runtime,'storage/profiles.store'));
const {registerInboxRoutes}=require(path.join(runtime,'routes/inbox.routes'));
const {startInboxSession}=require(path.join(runtime,'services/InboxSession'));
const exe=process.env.RESEARCH_TEST_INBOX_BIN||path.join(root,'../services/target/debug','inbox-service'+(process.platform==='win32'?'.exe':''));
Object.assign(process.env,{INBOX_SESSION_FILE:path.join(scratch,'sessions.json'),INBOX_KEY_FILE:path.join(scratch,'test.key'),INBOX_DATA_DIR:path.join(scratch,'mailboxes'),INBOX_SERVICE_URL:'http://127.0.0.1:0'});
let child,server,proxy;
async function start(){
 child=spawn(exe,[],{cwd:scratch,env:{...process.env,INBOX_SERVICE_PORT:'0'},windowsHide:true,stdio:['ignore','pipe','inherit']});
 const [buf]=await once(child.stdout,'data');
 const port=String(buf).match(/127\.0\.0\.1:(\d+)/)?.[1];assert(port);
 process.env.INBOX_SERVICE_URL='http://127.0.0.1:'+port;
}
async function stop(){if(child&&child.exitCode===null){const closed=once(child,'exit');child.kill();await closed;}child=null;}
(async()=>{
 let a={id:1,inboxId:randomUUID()},b={id:2,inboxId:randomUUID()};
 const cookie=p=>{let v;startInboxSession(p,{cookie:(key,value)=>{v=key+'='+value}});return v};
 const ca=cookie(a),cb=cookie(b);
 const app=require('express')();registerInboxRoutes(app,{getProfile:id=>id===1?a:b});
 server=app.listen(0,'127.0.0.1');await once(server,'listening');
 const fetchReports=(category,c)=>fetch('http://127.0.0.1:'+server.address().port+'/api/inbox/reports/'+category,{headers:c?{cookie:c}:{}});
 const list=async(c,category='research')=>{const r=await fetchReports(category,c);assert.equal(r.status,200);return (await r.json()).reports};
 const m=(n)=>({researchId:randomUUID(),arrivalAt:1700000000000+n,startedAt:1699999900000,exitLocation:{cellKeyPossession:'34-11-1'},placeArrival:{cellKeyPossession:'34-12-'+n,typePossession:'Forest'}});
 const first=m(1),found=m(2),dead=m(3);
 publishResearchReport(a,first,true,null,first.arrivalAt);publishResearchReport(a,first,true,null,first.arrivalAt);
 publishResearchReport(a,found,true,{name:'Логово',level:3},found.arrivalAt);
 publishResearchReport(a,dead,false,{name:'Секретное логово',level:4},dead.arrivalAt);
 enqueueReport(a,{id:randomUUID(),title:'Бой',text:'Исход',createdAt:1700000000000});upsertProfile(b);
 assert.equal((await fetchReports('research?profileId=1')).status,401);assert.equal((await fetchReports('research',ca)).status,503);
 assert.equal(a.pendingInboxReports.length,4);a=loadProfilesSafe().profiles.find(p=>p.id===1);
 await start();
 const rustUrl=process.env.INBOX_SERVICE_URL;
 let blocked='research';
 proxy=require('node:http').createServer((req,res)=>{
   if(req.url.endsWith('/'+blocked+'-reports')){res.statusCode=404;res.end();return}
   const upstream=require('node:http').request(rustUrl+req.url,{method:req.method,headers:req.headers},incoming=>{
      res.writeHead(incoming.statusCode,incoming.headers);incoming.pipe(res);
   });upstream.on('error',()=>{res.statusCode=502;res.end()});req.pipe(upstream);
 });
 proxy.listen(0,'127.0.0.1');await once(proxy,'listening');
 process.env.INBOX_SERVICE_URL='http://127.0.0.1:'+proxy.address().port;
 // Old Rust service has no research route. Battle must succeed, research stays pending.
 assert.equal((await list(ca,'battle'))[0].title,'Бой');
 assert.equal(a.pendingInboxReports.length,3);
 assert.equal((await fetchReports('research',ca)).status,503);
 // Inverse partial outage: the tick independently tries both feeds.
 enqueueReport(a,{id:randomUUID(),title:'Бой 2',text:'Исход',createdAt:1700000000001});
 blocked='battle';
 await assert.rejects(flushReports(a,()=>true));
 assert.equal(a.pendingInboxReports.length,1);assert.equal(a.pendingInboxReports[0].title,'Бой 2');
 assert.equal((await fetchReports('battle',ca)).status,503);
 const r=await list(ca);
 process.env.INBOX_SERVICE_URL=rustUrl;
 await list(ca,'battle');
assert.deepEqual(r.map(x=>x.id),[dead.researchId,found.researchId,first.researchId]);
 assert(r[0].title.includes('погиб')&&!r[0].text.includes('логово'));assert(r[1].text.includes('Логово · уровень 3'));assert(r[2].text.includes('не обнаружено')&&r[2].text.includes('Местность: Лес'));
 assert.equal((await list(ca,'battle'))[0].title,'Бой 2');assert.equal((await list(ca,'battle')).length,2);assert.deepEqual(await list(cb),[]);
 // Simulate a crash after durable POST but before clearing the pending queue.
 publishResearchReport(a,found,true,{name:'Логово',level:3},found.arrivalAt);upsertProfile(a);
 await stop();await start();assert.deepEqual(await list(ca),r);assert.equal(a.pendingInboxReports.length,0);
 console.log('PASS research gateway, 401, persistence, offline outbox, restart/idempotency, privacy, category isolation.');
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(async()=>{
 if(proxy){proxy.closeAllConnections();proxy.close()}if(server){server.closeAllConnections();server.close()}await stop();
 if(path.dirname(scratch)!==path.resolve(os.tmpdir())||!path.basename(scratch).startsWith('mygame-research-reports-'))throw Error('Unexpected temporary directory');
 fs.rmSync(scratch,{recursive:true,force:true});
});
