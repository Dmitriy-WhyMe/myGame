// Real owner-authenticated REST + WebSocket, disposable synthetic profiles only.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const http = require('node:http'), { once } = require('node:events'), { randomUUID } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'mygame-storage-'));
let server, ws, wss, game;
async function run() {
 const runtime = path.join(scratch, 'runtime'), data = path.join(runtime, 'data'), file = path.join(data, 'profiles.json');
 execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', path.join(root,'tsconfig.json'), '--outDir',runtime,'--declaration','false','--sourceMap','false'],{cwd:root,stdio:'inherit'});
 fs.mkdirSync(data,{recursive:true});
 for(const name of ['units.json','scienceTree.json']) fs.copyFileSync(path.join(root,'src/data',name),path.join(data,name));
 fs.writeFileSync(file,JSON.stringify({profiles:[]}));
 process.chdir(scratch);
 Object.assign(process.env,{NODE_PATH:path.join(root,'node_modules'),INBOX_SESSION_FILE:path.join(scratch,'sessions.json'),INBOX_KEY_FILE:path.join(scratch,'inbox.key'),MONSTER_SERVICE_ENABLED:'false',RESEARCH_SERVICE_URL:'http://127.0.0.1:0',RESEARCH_KEY_FILE:path.join(scratch,'research.key')});
 require('node:module')._initPaths();
 const {GameService} = require(path.join(runtime,'services/GameService'));
 const {registerStorageRoutes} = require(path.join(runtime,'routes/storage.routes'));
 const {setupWebSocket} = require(path.join(runtime,'ws'));
 const {startInboxSession} = require(path.join(runtime,'services/InboxSession'));
 const {warehouseLimits} = require(path.join(runtime,'core/storageAllocation'));
 const {upsertProfile,loadProfilesStrict} = require(path.join(runtime,'storage/profiles.store'));
 const express = require('express'), WebSocket = require('ws');
 const allWood = {gold:0,wood:10000,ore:0}, mixed = {gold:5001,wood:3999,ore:1000};
 assert.deepEqual(warehouseLimits(11,{gold:5000,wood:5000,ore:0}),{gold:6,wood:5,ore:0});
 assert.deepEqual(warehouseLimits(10.5,allWood),{gold:0,wood:10.5,ore:0});
 assert.deepEqual(warehouseLimits(0,allWood),{gold:0,wood:0,ore:0});
 const cities=(id,active,mainBuildingLvl)=>({id,active,title:'fixture',cellKey:'1-1-'+id,type:'Ownership',teraine:'Forest',numberOfCells:32,mainBuildingLvl,buildings:[],resources:Object.fromEntries(['gold','wood','ore'].map(r=>[r,{count:250000,maxCapacity:10000,productionPerHour:0,lastUpdated:Date.now()}])),people:{count:20000,totalCount:20000,maxCapacity:2000,workersOccupied:0,buildersOccupied:0,productionPerHour:50,lastUpdated:Date.now()}});
 const profile=id=>({id,inboxId:randomUUID(),race:'Knights',rating:0,availableBuildings:[],missions:[],exploredCells:[],possessions:[cities(1,false,1),cities(2,true,3)]});
 let a=profile(71);const b=profile(72);
 const app=express();app.use(express.json());game=new GameService();registerStorageRoutes(app,game);
 server=http.createServer(app);wss=setupWebSocket(server,{gameService:game});server.listen(0,'127.0.0.1');await once(server,'listening');
 for(const p of [a,b]){upsertProfile(p);game.createProfile(p);}
 const cookie=p=>{let token;startInboxSession(p,{cookie:(key,val)=>{token=key+'='+val}});return token};
 const ca=cookie(a),cb=cookie(b),host='127.0.0.1:'+server.address().port;
 const apply=(body,c=ca,who=a.id,suffix='')=>fetch('http://'+host+'/api/inbox/storage-allocation'+suffix,{method:'POST',headers:{'Content-Type':'application/json','X-Game-Profile-Id':String(who),cookie:c},body:JSON.stringify(body)});
 const request=allocation=>({possessionId:2,allocation});
 const status=async(promise,code)=>{const r=await promise;assert.equal(r.status,code,await r.clone().text());return r.json();};
 const snapshot=()=>game.getGameState(a.id);
 const original=snapshot(), originalOther=structuredClone(a.possessions[0]);
 assert.equal(original.possessionId,2);assert.equal(original.storageAllocation,null);assert.equal(original.warehouseCapacity,110000);
 assert.equal(original.resources.gold.maxCapacity,110000/3);assert.equal(original.people.maxCapacity,3500);assert.equal(original.people.totalCount,20000);
 await status(apply(request(allWood),'',a.id),401);
 await status(apply(request(allWood),cb,a.id),409);
 await status(apply({possessionId:1,allocation:mixed}),409);
 for(const wrong of [{gold:0,wood:0,ore:1},{gold:-1,wood:10001,ore:0},{gold:'0',wood:10000,ore:0},{gold:.5,wood:9999.5,ore:0},{gold:1,wood:9999},{...allWood,more:1},null,[]])await status(apply(request(wrong)),400);
 await status(apply({...request(mixed),profileId:b.id}),400);await status(apply(request(mixed),ca,a.id,'?profileId=72'),400);
 const saved=await status(apply(request(allWood)),200);assert(saved.success);assert.deepEqual(saved.data.storageAllocation,allWood);
 for(const type of ['gold','wood','ore']){assert.equal(saved.data.resources[type].count,250000);assert.equal(saved.data.resources[type].maxCapacity,type==='wood'?110000:0);}
 assert.equal(game.getGameState(b.id).storageAllocation,null);assert.deepEqual(a.possessions[0],originalOther);
 ws=new WebSocket('ws://'+host+'/ws?profileId='+a.id);await once(ws,'open');
 const msg=once(ws,'message');ws.send(JSON.stringify({type:'get-game-state'}));
 const env=JSON.parse((await msg)[0]);assert.equal(env.type,'game-update');assert.deepEqual(env.data.storageAllocation,allWood);assert.equal(env.data.warehouseCapacity,110000);assert.equal(env.data.resources.ore.count,250000);assert.equal(env.data.people.productionPerHour,65);
 const closed=once(ws,'close');ws.close();await closed;ws=null;
 const manager=game.getResourceManager(a.id);assert(!manager.updateResource('gold',1));assert(manager.updateResource('gold',-42));assert(manager.addLoot('gold',75));assert.equal(manager.getResource('gold').count,250033);
 const diskBefore=fs.readFileSync(file,'utf8');fs.writeFileSync(file,'synthetic damaged file');
 await status(apply(request(mixed)),503);assert.equal(fs.readFileSync(file,'utf8'),'synthetic damaged file');assert.deepEqual(manager.getStorageAllocation(),allWood);assert.deepEqual(a.possessions[1].storageAllocation,allWood);assert.equal(manager.getResource('gold').maxCapacity,0);
 fs.writeFileSync(file,diskBefore);
 const restored=await status(apply(request(mixed)),200);assert.deepEqual(restored.data.resources.gold.count,250033);
 a.possessions[0].active=true;a.possessions[1].active=false;
 await status(apply(request(allWood)),409);
 a.possessions[0].active=false;a.possessions[1].active=true;
 game.removeProfile(a.id);a=loadProfilesStrict().profiles.find(p=>p.id===a.id);game.createProfile(a);
 const reboot=snapshot();assert.deepEqual(reboot.storageAllocation,mixed);assert.equal(reboot.resources.gold.count,250033);assert.deepEqual(reboot.resources.wood.maxCapacity,Math.round(110000*.3999));
 // Changing city main/warehouse levels changes capacity but not the split.
 const oldTotal=reboot.warehouseCapacity;game.removeProfile(a.id);a.possessions[1].mainBuildingLvl=2;
 a.possessions[1].buildings.push({id:'warehouse',buildingId:5,type:'Municipal',level:1,location:'Main',cellPosition:4,isQueued:false,isConstructing:false});
 game.createProfile(a);const smaller=snapshot();assert.equal(smaller.warehouseCapacity,oldTotal-10000);assert.deepEqual(smaller.storageAllocation,mixed);
 assert.deepEqual(Object.fromEntries(Object.entries(smaller.resources).map(([k,v])=>[k,v.maxCapacity])),warehouseLimits(smaller.warehouseCapacity,mixed));
 assert.deepEqual(a.possessions[0],originalOther);
 const breakdown=state=>{
   for(const type of ['gold','wood','ore']){
     const rows=state.resourceProductionBreakdown[type];
     assert.equal(rows[0].buildingId,null);assert.equal(rows[0].level,null);
     assert(Math.abs(rows.reduce((sum,r)=>sum+r.productionPerHour,0)-state.resources[type].productionPerHour)<1e-8);
   }
   return state.resourceProductionBreakdown;
 };
 for(const state of [original,saved.data,env.data,smaller]) {
   const rows=breakdown(state);for(const type of ['gold','wood','ore'])assert.equal(rows[type].length,1);
 }
 game.removeProfile(a.id);
 a.science={productionPerHour:10,lastUpdated:Date.now(),activeStudy:null,progressByScienceId:{},completedScienceLevels:{'economic-merchantship':2,'economic-woodworking':1,'economic-ore-sorting':2,'city-settlement-construction':3}};
 const newBuilding=(id,buildingId,level,location,flags={})=>({id,buildingId,type:'Extraction',level,location,cellPosition:10+a.possessions[1].buildings.length,isConstructing:false,isQueued:false,...flags});
 a.possessions[1].buildings.push(newBuilding('gold1',4,1,'Main'),newBuilding('gold2',4,1,'Township'),newBuilding('wood-upgrade',2,2,'Main',{targetLevel:3,isConstructing:true,constructionEndTime:Date.now()+3600000,isNew:false}),newBuilding('wood-queued',2,1,'Main',{isQueued:true,isNew:true}),newBuilding('ore1',3,1,'Township'),newBuilding('ore-new',3,1,'Main',{isConstructing:true,isNew:true,constructionEndTime:Date.now()+3600000}),newBuilding('lab',1,1,'Township'),{id:'home',buildingId:6,type:'Municipal',level:2,location:'Main',cellPosition:20,isConstructing:false,isQueued:false},{id:'porter',buildingId:10,type:'Combat',level:3,location:'Main',cellPosition:21,isConstructing:false,isQueued:false});
 const overridePath=path.join(scratch,'src/config/resource/resource.overrides.json');fs.mkdirSync(path.dirname(overridePath),{recursive:true});fs.writeFileSync(overridePath,JSON.stringify({resource:{baseGoldMultiplierProductionPerHour:2,baseWoodMultiplierProductionPerHour:1.5,baseOreMultiplierProductionPerHour:1.25}}));
 require(path.join(runtime,'config/resource/loader')).loadVarsResource();
 game.createProfile(a);const detail=breakdown(snapshot());
 const result=game.orderPorters(a.id,'porter',3);assert.equal(result.success,true,JSON.stringify(result));
 const row=(type,id)=>detail[type].find(r=>r.buildingId===id);
 const approx=(actual,expected)=>assert(Math.abs(actual-expected)<1e-8,actual+' != '+expected);
 approx(row('gold',null).productionPerHour,2000);
 approx(row('gold','gold1').productionPerHour,60*1.06*2);
 approx(row('gold','gold2').productionPerHour,60*1.06*1.2*2);
 assert.equal(row('gold','gold1').title,'Торговая лавка');
 approx(row('wood','wood-upgrade').productionPerHour,600*1.03*1.5);assert.equal(row('wood','wood-upgrade').level,2);
 approx(row('ore','ore1').productionPerHour,80*1.06*1.2*1.25);
 assert.equal(detail.gold.length,3);assert.equal(detail.wood.length,2);assert.equal(detail.ore.length,2);
 ws=new WebSocket('ws://'+host+'/ws?profileId='+a.id);await once(ws,'open');
 const msg2=once(ws,'message');ws.send(JSON.stringify({type:'get-game-state'}));

 const wsState=JSON.parse((await msg2)[0]).data;
 assert.deepEqual(breakdown(wsState),detail);
 const tooltip=wsState.buildingTooltipStats;
 assert.equal(tooltip.main_building.warehouseCapacity,40000);
 assert.equal(tooltip.main_building.accommodatesPeople,1000);assert.equal(tooltip.main_building.populationGrowth,10);
 assert.equal(tooltip.warehouse.warehouseCapacity,10000);
 assert.equal(tooltip.home.accommodatesPeople,2000);assert.equal(tooltip.home.populationGrowth,1000);
 approx(tooltip.gold1.productionPerHour,row('gold','gold1').productionPerHour);assert.equal(tooltip.gold1.numberOfWorkers,5);
 approx(tooltip.lab.sciencePerHour,2000*1.2);assert.equal(tooltip.lab.numberOfWorkers,10);
 assert(!tooltip['wood-queued']);assert(!tooltip['ore-new']);
 const porter=wsState.buildings.find(b=>b.id==='porter');assert.equal(porter.combatUnits.trainingInProgress,3);
 assert.equal(tooltip.porter.trainingReadyAt-porter.combatUnits.nextReadyAt,20000);
 console.log('PASS building tooltip: true warehouse/main/housing/production/lab/worker benefits and exact whole training queue timestamp');

 const close2=once(ws,'close');ws.close();await close2;ws=null;
 const appliedAgain=await status(apply(request(allWood)),200);
 assert.deepEqual(breakdown(appliedAgain.data),detail);
 const mainUpgrade=game.upgradeBuilding(b.id,'main_building');assert.equal(mainUpgrade.success,true,JSON.stringify(mainUpgrade));
 const upgrading=game.getGameState(b.id);assert.equal(upgrading.buildingTooltipStats.main_building.warehouseCapacity,60000);
 const realNow=Date.now;try {Date.now=()=>realNow()+120000;const done=game.getGameState(b.id);assert.equal(done.mainBuildingLvl,4);assert.equal(done.buildingTooltipStats.main_building.warehouseCapacity,70000);assert.equal(done.buildingTooltipStats.main_building.accommodatesPeople,1700);assert.equal(done.buildingTooltipStats.main_building.populationGrowth,20);}finally{Date.now=realNow;}
 assert.equal(b.possessions[0].mainBuildingLvl,1);
 console.log('PASS central building tooltip updates only on actual upgrade completion in managed possession');
 console.log('PASS production breakdown: base-only, exact sum, science/location/global multiplier, existing upgrade, new queued/construction filtered, actual WS/POST');
 console.log('PASS warehouse allocation: authentic REST/WS, 2 owners/possessions, validation/guard, equal legacy and rounding, real limits, stock overflow/spend/loot, durable reload, failure rollback, main+warehouse resize, people.');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{
 if(ws)ws.terminate();if(wss)wss.close();if(server){server.closeAllConnections();server.close();}
 if(game){game.removeProfile(71);game.removeProfile(72);}
 process.chdir(root);
 if(path.dirname(scratch)!==path.resolve(os.tmpdir())||!path.basename(scratch).startsWith('mygame-storage-'))throw Error('unsafe cleanup');
 fs.rmSync(scratch,{recursive:true,force:true});
});
