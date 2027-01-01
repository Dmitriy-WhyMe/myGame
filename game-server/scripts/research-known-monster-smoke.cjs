// Isolated real Node game service, no live game saves or Rust service needed.
// Drive leased jobs directly with a synthetic clock/event, not a live scheduler.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process'),{once}=require('node:events');
const root=path.resolve(__dirname,'..'), scratch=fs.mkdtempSync(path.join(os.tmpdir(),'mygame-known-monster-'));
let server,game;
async function run(){
 const runtime=path.join(scratch,'runtime'), data=path.join(runtime,'data');
 execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),'-p',path.join(root,'tsconfig.json'),'--outDir',runtime,'--declaration','false','--sourceMap','false'],{cwd:root,stdio:'inherit'});
 fs.mkdirSync(data,{recursive:true});
 for(const f of ['units.json','scienceTree.json'])fs.copyFileSync(path.join(root,'src/data',f),path.join(data,f));
 for(const key of ['users','profiles'])fs.writeFileSync(path.join(data,key+'.json'),JSON.stringify({[key]:[]}));
 const region=(x,y,indices)=>({key:x+'-'+y,x,y,subCells:indices.map(innerIndex=>({innerIndex,terrain:'Forest',cellsCount:32}))});
 fs.writeFileSync(path.join(data,'map_70x20.json'),JSON.stringify({meta:{bigWidth:70,bigHeight:20},map:[region(34,11,[1,8,35,60]),region(34,12,[1])]}));
 process.chdir(scratch);
 process.env.NODE_PATH=path.join(root,'node_modules');require('node:module')._initPaths();
 Object.assign(process.env,{
   PORT:'0', INBOX_SESSION_FILE:path.join(scratch,'sessions.json'), INBOX_KEY_FILE:path.join(scratch,'test.key'),
   INBOX_DATA_DIR:path.join(scratch,'mailboxes'), INBOX_SERVICE_URL:'http://127.0.0.1:0',
   MONSTER_SERVICE_ENABLED:'true',MONSTER_SERVICE_URL:'http://127.0.0.1:0',MONSTER_STATE_FILE:path.join(scratch,'monsters.json'),
   RESEARCH_SERVICE_URL:'http://127.0.0.1:0',RESEARCH_KEY_FILE:path.join(scratch,'research.key'),RESEARCH_STATE_FILE:path.join(scratch,'research.json'),
   BATTLE_SERVICE_URL:'http://127.0.0.1:0'
 });
 delete process.env.RESEARCH_SERVICE_KEY;
 const cell='34-12-1';
 const monster={id:1,region_key:'34-12',cell_key:cell,level:2,spawned_at:Math.floor(Date.now()/1000)-20};
 const write=(markers)=>fs.writeFileSync(process.env.MONSTER_STATE_FILE,JSON.stringify({monsters:markers}));
 write([monster]);
 const App=require(path.join(runtime,'app')).default, app=new App();
 server=app.app.listen(0,'127.0.0.1');await once(server,'listening');
 const base='http://127.0.0.1:'+server.address().port;
 const http=(url,body,cookie)=>fetch(base+url,{method:'POST',headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(body)});
 const register=async login=>{
   const r=await http('/api/auth/register',{login,password:'fixture-only',race:'Knights',title:login});
   assert.equal(r.status,200);return {id:(await r.json()).data.id,cookie:r.headers.get('set-cookie').split(';')[0]};
 };
 const a=await register('KnownAlpha'),b=await register('KnownBravo');
 game=app.app.locals.gameService;game.stopResearchScheduler();
 const store=require(path.join(runtime,'storage/profiles.store'));
 const building={id:'researcher',buildingId:7,level:3,location:'Main',cellPosition:1,type:'Special',
   isConstructing:false,isQueued:false,isNew:false,lastCollected:Date.now(),researchers:{totalResearchers:3,aliveResearchers:3,trainingInProgress:0}};
 for(const p of [a,b]){
   const profile=game.getProfile(p.id);profile.possessions[0].cellKey=p===a?'34-11-1':'34-11-8';
   profile.possessions[0].buildings=[structuredClone(building)];
   game.removeProfile(p.id);game.createProfile(profile);store.upsertProfile(profile);
 }
 const get=p=>game.getProfile(p.id), cfg=p=>get(p).autoResearch.find(x=>x.buildingId==='researcher'), missions=p=>get(p).missions.filter(m=>m.target==='CellResearch');
 const start=async(p,repeat=true)=>{
   const r=await http('/api/inbox/research-auto',{action:'start',buildingId:'researcher',possessionId:1,sectorX:34,sectorY:12,speedMode:'fast',reservedMissionSlots:0,repeat},p.cookie);
   assert.equal(r.status,200,await r.text());
 };
 const stop=async p=>{
   const r=await http('/api/inbox/research-auto',{action:'stop',buildingId:'researcher',possessionId:1},p.cookie);
   assert.equal(r.status,200,await r.text());
 };
 const manual=p=>http('/api/game/researchers/cell-research',{profileId:p.id,cellKey:cell,speedMode:'fast'},p.cookie);
 const tick=p=>game.processResearchJob(p.id);
 const expireRetry=p=>{cfg(p).retryAt=Date.now()-1;};
 const forceReturn=p=>{
   for(const m of missions(p)){m.deathChance=0;m.arrivalAt=Date.now()-1000;m.returnAt=Date.now()-1;}
   tick(p);
 };
 get(a).monsterDiscoveries={[cell]:monster.id+':'+monster.spawned_at};store.upsertProfile(get(a));
 assert.equal((await manual(a)).status,400);assert.equal(missions(a).length,0);
 const alive=()=>game.getBuildingManager(a.id).getPlayerBuilding('researcher').researchers.aliveResearchers;
 assert.equal(alive(),3);
 await start(a);tick(a);
 assert.equal(missions(a).length,0);assert.equal(cfg(a).completed,1);assert.equal(cfg(a).nextCell,64);assert(cfg(a).retryAt>Date.now());
 assert.equal(alive(),3);assert.equal(get(a).pendingInboxReports?.length??0,0);
 const pass=cfg(a).passId;tick(a);assert.equal(cfg(a).passId,pass);
 expireRetry(a);tick(a);assert.notEqual(cfg(a).passId,pass);assert.equal(cfg(a).completed,1);assert.equal(missions(a).length,0);
 // A different player may still send an explorer to the very same monster.
 await start(b);tick(b);assert.equal(missions(b).length,1);assert.equal(missions(b)[0].placeArrival.cellKeyPossession,cell);
 assert.equal((await manual(b)).status,400);tick(b);assert.equal(missions(b).length,1);
 await stop(b);forceReturn(b);assert.equal(missions(b).length,0);assert.equal(get(b).monsterDiscoveries[cell],monster.id+':'+monster.spawned_at);
 assert.equal((await manual(b)).status,400);
 // Reload a persisted owner: knowledge survives and skipping is still per player.
 game.removeProfile(a.id);game.createProfile(store.loadProfilesStrict().profiles.find(p=>p.id===a.id));
 expireRetry(a);tick(a);assert.equal(missions(a).length,0);assert.equal(cfg(a).completed,1);
 // Expired/missing snapshot cannot advance the cursor or reset the current pass.
 expireRetry(a);const oldState=()=>JSON.stringify([cfg(a).passId,cfg(a).nextCell,cfg(a).completed,cfg(a).retryAt]);
 const before=oldState();fs.writeFileSync(process.env.MONSTER_STATE_FILE,'broken');
 assert.equal((await manual(a)).status,400);tick(a);assert.equal(oldState(),before);assert.equal(missions(a).length,0);
 fs.rmSync(process.env.MONSTER_STATE_FILE);
 assert.equal((await manual(a)).status,400);tick(a);assert.equal(oldState(),before);assert.equal(missions(a).length,0);
 // Monster vanished: an otherwise unchanged explored cell is eligible again.
 write([]);tick(a);assert.equal(missions(a).length,1);assert.equal(cfg(a).completed,0);
 await stop(a);forceReturn(a);assert.equal(missions(a).length,0);
 // The same old identity is present again in the fixture, but owner B has not
 // lost its discovery: a fresh spawn (even reused ID) is eligible to B and A.
 const fresh={...monster,spawned_at:monster.spawned_at+1};write([fresh]);
 assert.equal((await manual(b)).status,200);assert.equal(missions(b).length,1);
 await start(a,false);tick(a);assert.equal(missions(a).length,1);
 assert.equal(cfg(a).completed,0);forceReturn(a);
 assert.equal(missions(a).length,0);assert.equal(get(a).monsterDiscoveries[cell],fresh.id+':'+fresh.spawned_at);
 assert.equal(cfg(a).active,false);assert.equal((await manual(a)).status,400);
 forceReturn(b);assert.equal(missions(b).length,0);assert.equal(get(b).monsterDiscoveries[cell],fresh.id+':'+fresh.spawned_at);
 // A different monster ID in that cell is independently eligible.
 write([{...fresh,id:99}]);assert.equal((await manual(a)).status,200);assert.equal(missions(a).length,1);
 console.log('PASS known current monster skipped per-owner, repeat/progress, duplicate in-flight, persistence reload, corrupt/missing snapshot, empty and respawn eligibility, manual rejection/acceptance');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
 if(game){game.stopResearchScheduler();for(const id of [1,2])game.removeProfile(id);}
 if(server){server.closeAllConnections();server.close();}
 process.chdir(root);
 if(path.dirname(scratch)!==path.resolve(os.tmpdir())||!path.basename(scratch).startsWith('mygame-known-monster-'))throw Error('unsafe cleanup');
 fs.rmSync(scratch,{recursive:true,force:true});
 setTimeout(()=>process.exit(process.exitCode??0),100).unref();
});
