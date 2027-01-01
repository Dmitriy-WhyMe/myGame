// Isolated real HTTP test; set INBOX_DELETE_TEST_BIN to a newly built Rust inbox executable.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const {randomUUID} = require('node:crypto'), {spawn} = require('node:child_process'), {once} = require('node:events');
const ts = require('typescript'), express = require('express');
const base = path.resolve(__dirname, '..');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'mygame-inbox-delete-'));
const runtime = path.join(scratch, 'runtime');
const exe = process.env.INBOX_DELETE_TEST_BIN || path.join(base, '../services/target/debug', 'inbox-service' + (process.platform === 'win32' ? '.exe' : ''));
const inboxDir = path.join(scratch, 'inbox');
Object.assign(process.env, {
  INBOX_SESSION_FILE: path.join(scratch, 'sessions.json'), INBOX_KEY_FILE: path.join(scratch, 'test.key'),
  INBOX_DATA_DIR: inboxDir, INBOX_SERVICE_PORT: '0',
});
// profiles.store normally writes next to its compiled JS. Relocate all modules
// to the synthetic runtime before importing them, never load the user's profiles.
for (const name of ['services/InboxService', 'services/InboxSession', 'routes/inbox.routes', 'storage/profiles.store']) {
  const dst = path.join(runtime, name + '.js');
  fs.mkdirSync(path.dirname(dst), {recursive:true});
  fs.writeFileSync(dst, ts.transpileModule(fs.readFileSync(path.join(base, 'src', name + '.ts'), 'utf8'), {
    compilerOptions:{module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, esModuleInterop:true}
  }).outputText);
}
const {enqueueReport, deferResearchDelivery, commitResearchDelivery, makeBattleReport} = require(path.join(runtime, 'services/InboxService'));
const {startInboxSession} = require(path.join(runtime, 'services/InboxSession'));
const {registerInboxRoutes} = require(path.join(runtime, 'routes/inbox.routes'));
let rust, server, proxy;
const listen = async app => {const s = app.listen(0, '127.0.0.1'); await once(s, 'listening'); return s;};
async function startRust() {
  assert(fs.existsSync(exe), 'Build the Rust inbox-service and set INBOX_DELETE_TEST_BIN');
  rust = spawn(exe, [], {cwd:scratch,env:process.env,windowsHide:true,stdio:['ignore','pipe','inherit']});
  const [buf] = await once(rust.stdout, 'data');
  const port = String(buf).match(/127\.0\.0\.1:(\d+)/)?.[1];assert(port);
  process.env.INBOX_SERVICE_URL = 'http://127.0.0.1:' + port;
}
async function stopRust() {
  if (rust && rust.exitCode === null) {const exit = once(rust, 'exit');rust.kill();await exit;}
  rust = undefined;
}
function closeServer(s) {
  if (!s) return Promise.resolve();
  const closed = once(s, 'close');s.close();s.closeAllConnections();return closed;
}
async function main() {
  const a = {id:11, inboxId:randomUUID()}, b = {id:12, inboxId:randomUUID()};
  const c = {id:13, inboxId:randomUUID()};
  const profiles = new Map([[a.id,a],[b.id,b],[c.id,c]]);
  const cookie = p => {let value;startInboxSession(p, {cookie:(k,v)=>{value=k+'='+v;}});return value;};
  let ca = cookie(a);const cb = cookie(b), cc = cookie(c);
  const rec = n => ({id:randomUUID(),title:'Отчёт '+n,text:'Только тест',createdAt:1700000000000+n});
  const history = Array.from({length:203},(_,i)=>rec(i)).reverse();
  const discovered = (report, level) => Object.assign(report, {
    title:'Обнаружено владение монстров · 34-12-1',
    text:'Ячейка: 34-12-1\nОткуда: 34-12-51\nМестность: Лес\nЛогово' + (level === undefined ? '' : ' · уровень ' + level)
  });
  const old3 = discovered(history[202],3), old7 = discovered(history[201],7);
  const recent3 = discovered(history[50],3), unknown = discovered(history[49]);
  const keep = rec(205), later = rec(206), deferred = rec(207);
  fs.mkdirSync(path.join(inboxDir,'research'), {recursive:true});
  fs.writeFileSync(path.join(inboxDir,'research',a.inboxId+'.json'),JSON.stringify(history));
  fs.writeFileSync(path.join(inboxDir,a.inboxId+'.json'),JSON.stringify([history[0]]));
  fs.writeFileSync(path.join(inboxDir,'research',b.inboxId+'.json'),JSON.stringify([history[0]]));
  const battleFixture = (target, title, outcome, defender=false, legacy=false, n=0) => {
    const report=makeBattleReport({
      battleTarget: target, exitLocation:{titlePossession:'Цитадель',cellKeyPossession:'34-12-51'},
      placeArrival:{titlePossession:title,cellKeyPossession:'34-12-1',typePossession:target?.monsterId?'Monster':'Ownership'}
    },outcome,defender);
    report.createdAt=1700000000000+n;
    if(legacy) report.text=report.text.replace(/^Тип боя: .*\n/,'');
    return report;
  };
  const battleOutcome = {success:true,winner:'a',rounds:[],attacker:{before:[],losses:[]},defender:{before:[],losses:[]}};
  const bm = battleFixture({monsterId:1},'Логово [3]',battleOutcome,false,false,202);
  const bp = battleFixture({profileId:12,possessionId:1},'Логово [3]',battleOutcome,true,false,201);
  const bmf = battleFixture({monsterId:2},'Логово [4]',{success:false,error:'Владение монстров уже уничтожено'},false,false,200);
  const bpf = battleFixture({profileId:12,possessionId:1},'Город',{success:false,error:'Владение не найдено'},false,false,199);
  const blm = battleFixture({monsterId:3},'Логово [1]',battleOutcome,false,true,1);
  const blp = battleFixture({profileId:12,possessionId:1},'Город',battleOutcome,false,true,0);
  assert.match(bm.text,/^Тип боя: Монстры\n/);assert.match(bp.text,/^Тип боя: Игроки\n/);assert.match(bp.title,/^Поражение:/);
  assert.match(bmf.text,/^Тип боя: Монстры\n/);assert.match(bpf.text,/^Тип боя: Игроки\n/);
  const battleHistory = [bm,bp,bmf,bpf,...Array.from({length:197},(_,i)=>rec(i+2)).reverse(),blm,blp];
  fs.writeFileSync(path.join(inboxDir,c.inboxId+'.json'),JSON.stringify(battleHistory));
  await startRust();
  const app = express();app.use(express.json(),express.urlencoded({extended:false}));
  registerInboxRoutes(app, {getProfile:id=>profiles.get(id)});
  server = await listen(app);
  const api = 'http://127.0.0.1:'+server.address().port+'/api/inbox';
  const get = async (cat,c=ca) => {
    const r=await fetch(api+'/reports/'+cat,{headers:{cookie:c}});assert.equal(r.status,200);return (await r.json()).reports;
  };
  const del = (cat,body,c=ca,ext='') => fetch(api+'/reports/'+cat+'/delete'+ext, {
    method:'POST',headers:{cookie:c,'content-type':'application/json'},body:JSON.stringify(body)
  });
  const ok = async (cat,body,c=ca) => {const r=await del(cat,body,c);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');return r.json();};
  const filtered = (suffix='', c=ca) => fetch(api+'/reports/research'+suffix,{headers:{cookie:c}});
  const page = async (suffix='', c=ca) => {
    const r=await filtered(suffix,c);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');return r.json();
  };
  const battleFetch = (suffix='', who=cc) => fetch(api+'/reports/battle'+suffix,{headers:{cookie:who}});
  const battlePage = async (suffix='', who=cc) => {
    const r=await battleFetch(suffix,who); assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');return r.json();
  };
  const bf = await battlePage();
  assert.equal(bf.reports.length,200); assert.equal(bf.filter,undefined);
  assert(!bf.reports.some(r=>r.id===blm.id||r.id===blp.id));
  const monsters = await battlePage('?type=monster');
  assert.equal(monsters.filter,'monster');assert.deepEqual(monsters.reports.map(r=>r.id),[bm.id,bmf.id,blm.id]);
  const players = await battlePage('?type=player');
  assert.equal(players.filter,'player');assert.deepEqual(players.reports.map(r=>r.id),[bp.id,bpf.id,blp.id]);
  assert.deepEqual(await battlePage('?type=monster',cb),{reports:[],filter:'monster'});
  assert.equal((await battleFetch('?type=monster','')).status,401);
  for(const suffix of ['?type=', '?type=monsters','?type=PLAYER','?type=monster%0A','?type[]=monster','?type=monster&type=player','?type=monster&level=1','?type=monster&profileId=13','?mailbox='+c.inboxId,'?profileId=13'])
    assert.equal((await battleFetch(suffix)).status,400,suffix);
  const full = await page();
  assert.equal(full.reports.length,200); assert.deepEqual(full.levels,[3,7]); assert.equal(full.filter,null);
  assert(!full.reports.some(r=>r.id===old3.id||r.id===old7.id));
  const exact = await page('?level=3');
  assert.equal(exact.filter,'3');assert.deepEqual(exact.levels,[3,7]);
  assert.deepEqual(exact.reports.map(r=>r.id),[recent3.id,old3.id]);
  assert.deepEqual((await page('?level=7')).reports.map(r=>r.id),[old7.id]);
  assert.deepEqual((await page('?level=found')).reports.map(r=>r.id),[unknown.id,recent3.id,old7.id,old3.id]);
  assert.deepEqual(await page('?level=99'),{reports:[],levels:[3,7],filter:'99'});
  assert.deepEqual(await page('?level=3',cb),{reports:[],levels:[],filter:'3'});
  assert.equal((await filtered('?level=3','')).status,401);
  for(const suffix of ['?level=', '?level=0', '?level=03','?level=-1','?level=1.5','?level=1e2','?level=9007199254740992','?level=3%0A','?level=true','?level=FOUND','?level[]=3','?level=3&level=7','?level=3&mailbox='+b.inboxId,'?profileId=12','?mailbox='+b.inboxId])
    assert.equal((await filtered(suffix)).status,400,suffix);
  // A legacy or inconsistent upstream may silently ignore the filter. Fail closed,
  // while keeping the legacy unfiltered research and battle feeds usable.
  const realRustUrl=process.env.INBOX_SERVICE_URL;
  let mocked={reports:[recent3]};
  proxy=require('node:http').createServer((_req,res)=>{
    res.setHeader('content-type','application/json');res.end(JSON.stringify(mocked));
  });
  proxy.listen(0,'127.0.0.1');await once(proxy,'listening');
  process.env.INBOX_SERVICE_URL='http://127.0.0.1:'+proxy.address().port;
  assert.deepEqual(await page(),mocked);assert.equal((await filtered('?level=3')).status,503);
  assert.deepEqual(await get('battle'),mocked.reports);assert.equal((await battleFetch('?type=player')).status,503);
  for(const bad of [
    {reports:[recent3],levels:[3],filter:null},
    {reports:[recent3],levels:[3],filter:'found'},
    {reports:[recent3],levels:[7,3],filter:'3'},
    {reports:[recent3],levels:[3,3],filter:'3'},
    {reports:[recent3],levels:[0,3],filter:'3'},
    {reports:[recent3],levels:['3'],filter:'3'},
    {reports:[recent3],levels:[3,9007199254740992],filter:'3'},
    {reports:[recent3],filter:'3'}
  ]) {
    mocked=bad;assert.equal((await filtered('?level=3')).status,503);
  }
  mocked={reports:[bp],filter:'monster'};assert.equal((await battleFetch('?type=player')).status,503);
  await closeServer(proxy);proxy=undefined;process.env.INBOX_SERVICE_URL=realRustUrl;
  assert.equal((await ok('battle',{ids:[bm.id]},cc)).deleted,1);assert.deepEqual((await battlePage('?type=monster')).reports.map(r=>r.id),[bmf.id,blm.id]);
  assert.deepEqual(await ok('battle',{all:true},cc),{deleted:202,reports:[]});
  assert.equal((await get('research')).length,200);assert.equal((await del('research',{all:true},'')).status,401);
  assert.equal((await del('chats',{all:true})).status,404);
  for(const body of [{},{all:false},{all:true,ids:[keep.id]},{all:true,profileId:b.id},{all:true,inboxId:b.inboxId},{ids:[]},{ids:['not-an-id']},{ids:Array(201).fill(keep.id)}])
    assert.equal((await del('research',body)).status,400);
  assert.equal((await del('research',{all:true},ca,'?profileId=12')).status,400);
  assert.equal((await fetch(api+'/reports/research/delete',{method:'POST',headers:{cookie:ca,'content-type':'application/x-www-form-urlencoded'},body:'all=true'})).status,400);
  const ids = [history[0].id,history[1].id];
  const selected = await ok('research',{ids:[...ids,ids[0]]});
  assert.equal(selected.deleted,2);assert.equal(selected.reports.length,200);
  assert(!selected.reports.some(r=>ids.includes(r.id)));assert.deepEqual(selected.reports,await get('research'));
  assert.equal((await ok('research',{ids})).deleted,0);
  assert.deepEqual((await page('?level=7')).reports.map(r=>r.id),[old7.id]);
  assert.deepEqual((await get('battle')).map(r=>r.id),[history[0].id]);assert.deepEqual((await get('research',cb)).map(r=>r.id),[history[0].id]);
  // New committed report queued while Rust was down must be included in "all".
  // A research event not committed in the game yet is not a visible report.
  enqueueReport(a,{...keep,category:'research'});
  const before = new Set(a.pendingInboxReports);
  enqueueReport(a,{...deferred,category:'research'},false);deferResearchDelivery(a,before);
  await stopRust();assert.equal((await del('research',{all:true})).status,503);assert.equal(a.pendingInboxReports.length,2);
  await startRust();
  const bulk=await ok('research',{all:true});assert.deepEqual(bulk,{deleted:202,reports:[]});
  assert.deepEqual(a.pendingInboxReports.map(r=>r.id),[deferred.id]);
  assert.deepEqual(await get('research'),[]);assert.deepEqual(await page('?level=found'),{reports:[],levels:[],filter:'found'});
  // Simulate outbox retry after lost delivery ACK and restart.
  await stopRust();await startRust();
  enqueueReport(a,{...history[0],category:'research'});
  enqueueReport(a,{...keep,category:'research'});
  enqueueReport(a,{...later,category:'research'});
  commitResearchDelivery(a);
  assert.deepEqual((await get('research')).map(r=>r.id),[deferred.id,later.id]);
  assert.equal(a.pendingInboxReports.length,0);
  assert.deepEqual((await get('research',cb)).map(r=>r.id),[history[0].id]);
  assert.deepEqual(await ok('battle',{all:true}),{deleted:1,reports:[]});
  assert.equal((await get('research')).length,2);
  // Revoke cookie while committed report delivery blocks deletion.
  const rustUrl = process.env.INBOX_SERVICE_URL;
  let entered, release;
  const arrived = new Promise(resolve=>entered=resolve), gate=new Promise(resolve=>release=resolve);
  const http = require('node:http');
  let deletes = 0;
  proxy = http.createServer(async(req,res)=>{
    if(req.url.endsWith('/delete')) deletes++;
    if(req.method==='POST' && req.url.endsWith('/research-reports')) {entered();await gate;}
    const up=http.request(rustUrl+req.url,{method:req.method,headers:req.headers},rr=>{res.writeHead(rr.statusCode,rr.headers);rr.pipe(res);});
    up.on('error',()=>{res.writeHead(502);res.end();});req.pipe(up);
  });
  proxy.listen(0,'127.0.0.1');await once(proxy,'listening');
  process.env.INBOX_SERVICE_URL='http://127.0.0.1:'+proxy.address().port;
  enqueueReport(a,{...rec(209),category:'research'});
  const pending=del('research',{all:true});
  await arrived;
  const logout=await fetch(api+'/logout',{method:'POST',headers:{cookie:ca}});assert.equal(logout.status,204);
  release();assert.equal((await pending).status,401);assert.equal(deletes,0);
  ca=cookie(a);process.env.INBOX_SERVICE_URL=rustUrl;
  assert.equal((await get('research')).length,3);
  assert.deepEqual((await ok('research',{all:true})),{deleted:3,reports:[]});
  const reused = {id:a.id,inboxId:randomUUID()};profiles.set(a.id,reused);
  assert.equal((await del('battle',{all:true})).status,401);
  console.log('PASS real Rust + Node inbox filtering/deletion: level metadata, history-first filtering, validation, legacy fail-closed; selected/all, >200, mailbox/category isolation, owner cookie/revocation, pending/outage, replay/restart, uncommitted/new reports, validation.');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
  await Promise.all([closeServer(proxy),closeServer(server)]);await stopRust();
  if (path.dirname(scratch)!==path.resolve(os.tmpdir()) || !path.basename(scratch).startsWith('mygame-inbox-delete-')) throw Error('Unexpected temporary directory');
  fs.rmSync(scratch,{recursive:true,force:true});
});

