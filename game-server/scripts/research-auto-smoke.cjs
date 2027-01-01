const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync,spawn}=require('node:child_process');
const {once}=require('node:events');
const {setTimeout:delay}=require('node:timers/promises');
const root=path.resolve(__dirname,'..');
const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'mygame-auto-research-'));
let server;
let game, rust, researchPort;
async function until(predicate, label='condition', timeout=12000){
	const deadline=Date.now()+timeout;
	while(Date.now()<deadline){ if(predicate())return; await delay(50); }
	throw Error('Timed out: '+label);
}
async function startRust(){
	if(!researchPort){
		const probe=require('node:net').createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
		researchPort=probe.address().port;await new Promise(resolve=>probe.close(resolve));
	}
	process.env.RESEARCH_SERVICE_URL='http://127.0.0.1:'+researchPort;
	const exe=process.env.RESEARCH_TEST_EXE||path.join(root,'../services/target/debug','research-service'+(process.platform==='win32'?'.exe':''));
	rust=spawn(exe,[],{cwd:scratch,env:{...process.env,RESEARCH_SERVICE_PORT:String(researchPort)},stdio:['ignore','pipe','pipe'],windowsHide:true});
	await new Promise((resolve,reject)=>{
		const timer=setTimeout(()=>reject(Error('Rust scheduler did not start')),5000);
		rust.once('error',error=>{clearTimeout(timer);reject(error);});
		rust.stdout.on('data',chunk=>{if(String(chunk).includes('research-service:')){clearTimeout(timer);resolve();}});
	});
}
async function stopRust(){
	if(!rust||rust.exitCode!==null)return;
	const exited=once(rust,'exit');rust.kill();await exited;
}
async function run(){
	const runtime=path.join(scratch,'runtime'), data=path.join(runtime,'data');
	execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),'-p',path.join(root,'tsconfig.json'),'--outDir',runtime,'--declaration','false','--sourceMap','false'],{cwd:root,stdio:'inherit'});
	fs.mkdirSync(data,{recursive:true});
	for(const f of ['units.json','scienceTree.json'])fs.copyFileSync(path.join(root,'src/data',f),path.join(data,f));
	for(const key of ['users','profiles'])fs.writeFileSync(path.join(data,key+'.json'),JSON.stringify({[key]:[]}));
	const region=(x,y,indices)=>({key:x+'-'+y,x,y,subCells:indices.map(innerIndex=>({innerIndex,terrain:'Forest',cellsCount:32}))});
	fs.writeFileSync(path.join(data,'map_70x20.json'),JSON.stringify({meta:{bigWidth:70,bigHeight:20},map:[
		region(34,11,[1,8,35,60]),region(34,12,[9,7,3,1]),region(35,12,[1]),region(36,12,[2]),region(37,12,[1]),
	]}));
	process.chdir(scratch);
	process.env.NODE_PATH=path.join(root,'node_modules');require('node:module')._initPaths();
	process.env.INBOX_SESSION_FILE=path.join(scratch,'sessions.json');
	process.env.INBOX_KEY_FILE=path.join(scratch,'test.key');
	process.env.INBOX_DATA_DIR=path.join(scratch,'mailboxes');
	process.env.INBOX_SERVICE_URL='http://127.0.0.1:0';
	process.env.MONSTER_SERVICE_ENABLED='true';
	process.env.MONSTER_SERVICE_URL='http://127.0.0.1:0';
	process.env.MONSTER_STATE_FILE=path.join(scratch,'monsters.json');
	const monster={id:1,region_key:'34-12',cell_key:'34-12-1',level:2,spawned_at:Math.floor(Date.now()/1000)-10};
	const monsterSnapshot=JSON.stringify({monsters:[monster]});
	fs.writeFileSync(process.env.MONSTER_STATE_FILE,monsterSnapshot);
	process.env.PORT='0';
	delete process.env.RESEARCH_SERVICE_KEY;
	process.env.RESEARCH_KEY_FILE=path.join(scratch,'research.key');
	process.env.RESEARCH_STATE_FILE=path.join(scratch,'research.json');
	await startRust(); await stopRust(); // Start without Rust, then recover durable intentions.
	const App=require(path.join(runtime,'app')).default, app=new App();
	server=app.start();await once(server,'listening');
	let base='http://127.0.0.1:'+server.address().port;
	const http=(url,body,cookie)=>fetch(base+url,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});
	const register=async login=>{
		const response=await http('/api/auth/register',{login,password:'fixture-only',race:'Knights',title:login});
		assert.equal(response.status,200);const payload=await response.json();
		return {profile:payload.data,cookie:response.headers.get('set-cookie').split(';')[0]};
	};
	const a=await register('AutoAlpha'),b=await register('AutoBravo');
	game=app.app.locals.gameService;
	const store=require(path.join(runtime,'storage/profiles.store'));
	const profile=game.getProfile(a.profile.id), enemy=game.getProfile(b.profile.id);
	enemy.possessions[0].cellKey='34-12-3'; const occupiedSector=structuredClone(enemy.possessions[0]); occupiedSector.cellKey='37-12-1'; occupiedSector.id=2; occupiedSector.active=false; enemy.possessions.push(occupiedSector); store.upsertProfile(enemy);
	const makeBuilding=(id,alive,cell)=>({id,buildingId:7,level:3,location:'Main',cellPosition:cell,type:'Special',
		isConstructing:false,isQueued:false,isNew:false,lastCollected:Date.now(),researchers:{totalResearchers:alive,aliveResearchers:alive,trainingInProgress:0}});
	profile.possessions[0].buildings=[makeBuilding('auto-A',2,1),makeBuilding('auto-B',2,2)];
	const inactive=structuredClone(profile.possessions[0]);inactive.id=2;inactive.active=false;inactive.cellKey='34-11-60';inactive.title='Inactive';
	if(profile.possessions[0].cellKey===inactive.cellKey)inactive.cellKey='34-11-35';
	inactive.buildings=[makeBuilding('auto-C',1,1)];profile.possessions.push(inactive);
	game.removeProfile(profile.id);game.createProfile(profile);store.upsertProfile(profile);
	const url='/api/inbox/research-auto';
	const read=async cookie=>{
		const r=await http(url,undefined,cookie);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');return r.json();
	};
	const write=async(body,cookie=a.cookie)=>{
		const r=await http(url,body,cookie);const data=await r.json();assert.equal(r.status,200,JSON.stringify(data));return data;
	};
	const config=(state,id)=>state.settings.find(s=>s.buildingId===id);
	const forceWake=()=>{store.upsertProfile(profile);game.researchScheduler.notify(profile.id,false);};
	const missions=()=>profile.missions.filter(m=>m.target==='CellResearch');
	const cellList=()=>missions().map(m=>m.placeArrival.cellKeyPossession);
	const sourceMissions=id=>missions().filter(m=>m.researchOrigin?.buildingId===id);
	const start=(id,possessionId,sectorX,sectorY,reservedMissionSlots,repeat=false)=>write({
		action:'start',buildingId:id,possessionId,sectorX,sectorY,speedMode:'fast',reservedMissionSlots,repeat});
	const stop=(id,possessionId)=>write({action:'stop',buildingId:id,possessionId});
	assert.equal((await http(url)).status,401);
	assert.equal((await http(url,{action:'start',buildingId:'auto-A',possessionId:1,sectorX:34,sectorY:12,speedMode:'fast'},b.cookie)).status,400);
	const defaults=await read(a.cookie);assert.equal(defaults.profileId,a.profile.id);assert.equal(defaults.settings.length,3);
	assert.equal(config(defaults,'auto-A').reservedMissionSlots,2);assert.equal(config(defaults,'auto-A').active,false);
	const reserve=defaults.maxMissionSlots-1;
	assert.equal((await http(url,{action:'start',buildingId:'auto-A',possessionId:1,sectorX:71,sectorY:12,speedMode:'fast'},a.cookie)).status,400);
	const initialIntent=await start('auto-A',1,34,12,reserve);assert.equal(initialIntent.schedulerAvailable,false);
	assert.equal(missions().length,0);forceWake();await until(()=>missions().length===0,'manual return');assert.equal(missions().length,0);
	await startRust();await until(()=>missions().length===1,'Rust reconnect initial dispatch');assert.equal((await read(a.cookie)).schedulerAvailable,true);
	assert.deepEqual(cellList(),['34-12-1']);assert.equal(sourceMissions('auto-A').length,1);
	await start('auto-B',1,34,12,reserve);await delay(400);
	assert.equal(missions().length,1); // reserve protects last slots across both jobs
	// Capacity science completes while all current slots are reserved and the
	// existing mission's actual arrival is far away. The exact science finish
	// wakes the queue, not a game-state poll or long wait for that mission.
	const sm=game.profiles.getContext(profile.id).scienceManager;
	const scienceNow=Date.now();
	sm.science.productionPerHour=3600;sm.lastProductionUpdate=scienceNow;
	sm.science.activeStudy={scienceId:'special-mission-capacity',level:1,title:'Fixture',progress:0,required:1.25,startedAt:scienceNow,finishAt:scienceNow+1250.5};
	profile.science=sm.getScience(); forceWake();
	await until(()=>missions().length===3,'science due wake unlocks slots',5000);
	assert.equal(store.loadProfilesStrict().profiles.find(p=>p.id===profile.id).science.completedScienceLevels['special-mission-capacity'],1);
	await write({action:'settings',buildingId:'auto-A',possessionId:1,reservedMissionSlots:0,repeat:false,applyToAll:true});await until(()=>missions().length===3,'apply all dispatch');
	assert.deepEqual(cellList().sort(),['34-12-1','34-12-7','34-12-9']);
	assert.equal(sourceMissions('auto-A').length+sourceMissions('auto-B').length,3);
	assert.equal(new Set(cellList()).size,missions().length);
	await start('auto-C',2,35,12,0);await until(()=>sourceMissions('auto-C').length===1,'inactive source dispatch');
	assert.equal(sourceMissions('auto-C').length,1);assert.equal(sourceMissions('auto-C')[0].exitLocation.cellKeyPossession,inactive.cellKey);
	assert.equal(profile.possessions[0].active,true);assert.equal(profile.possessions[1].active,false);
	// A manual duplicate is rejected before consuming another explorer.
	assert.equal((await http('/api/game/researchers/cell-research',{profileId:profile.id,cellKey:'34-12-1',speedMode:'fast'})).status,400);
	const monsterMission=missions().find(m=>m.placeArrival.cellKeyPossession==='34-12-1');
	const inactiveMission=sourceMissions('auto-C')[0];
	assert(!profile.monsterDiscoveries?.[monster.cell_key]);assert(!profile.exploredAtByCell?.[monster.cell_key]);
	await stop('auto-A',1);await stop('auto-B',1);await stop('auto-C',2);
	const beforeCount=missions().length;
	await delay(400);assert.equal(missions().length,beforeCount);
	// Simulate arrival from the server clock. A corrupt snapshot defers the
	// already-rolled success; retry never rerolls death or emits duplicate report.
	fs.writeFileSync(process.env.MONSTER_STATE_FILE,'broken');
	Object.assign(profile.missions.find(m=>m.researchId===monsterMission.researchId),{arrivalAt:Date.now()-1,returnAt:Date.now()+Number(monsterMission.returnTime)*1000-1,deathChance:0});
	game.getGameState(profile.id);assert.equal(profile.missions.find(m=>m.researchId===monsterMission.researchId).researchOutcome,undefined);
	forceWake();await until(()=>profile.missions.find(m=>m.researchId===monsterMission.researchId)?.researchOutcome==='success','leased corrupt discovery resolution');
	assert.equal(profile.missions.find(m=>m.researchId===monsterMission.researchId).arrivalResolved,false);
	assert(!profile.monsterDiscoveries?.[monster.cell_key]);
	fs.writeFileSync(process.env.MONSTER_STATE_FILE,monsterSnapshot);
	const pending=profile.missions.find(m=>m.researchId===monsterMission.researchId);pending.deathChance=100;pending.researchRetryAt=Date.now()-1;
	forceWake();await until(()=>profile.missions.find(m=>m.researchId===monsterMission.researchId)?.arrivalResolved===true,'leased discovery retry');
	assert.equal(profile.missions.find(m=>m.researchId===monsterMission.researchId).arrivalResolved,true);
	assert.equal(profile.monsterDiscoveries[monster.cell_key],'1:'+monster.spawned_at);
	assert(profile.exploredAtByCell[monster.cell_key]>0);
	assert.equal(profile.pendingInboxReports.filter(r=>r.id===monsterMission.researchId).length,1);
	game.getGameState(profile.id);assert.equal(profile.pendingInboxReports.filter(r=>r.id===monsterMission.researchId).length,1);
	// Death of an explorer from inactive city must not decrement any active building.
	const aliveA=game.getBuildingManager(profile.id).getPlayerBuilding('auto-A').researchers.aliveResearchers;
	const aliveB=game.getBuildingManager(profile.id).getPlayerBuilding('auto-B').researchers.aliveResearchers;
	inactiveMission.deathChance=100;inactiveMission.arrivalAt=Date.now()-1;inactiveMission.returnAt=Date.now()+60000;
	// State ticks spread mission objects, so update the live reference.
	Object.assign(profile.missions.find(m=>m.researchId===inactiveMission.researchId),inactiveMission);
	forceWake();await until(()=>sourceMissions('auto-C').length===0,'inactive source casualty');
	assert.equal(sourceMissions('auto-C').length,0);
	assert.equal(inactive.buildings[0].researchers.aliveResearchers,0);
	assert.equal(game.getBuildingManager(profile.id).getPlayerBuilding('auto-A').researchers.aliveResearchers,aliveA);
	assert.equal(game.getBuildingManager(profile.id).getPlayerBuilding('auto-B').researchers.aliveResearchers,aliveB);
	assert.equal(profile.pendingInboxReports.filter(r=>r.id===inactiveMission.researchId).length,1);
	await start('auto-C',2,35,12,0); assert.equal(config(await read(a.cookie),'auto-C').status,'waiting'); assert.equal(sourceMissions('auto-C').length,0); await stop('auto-C',2);
	// Resolve and return all other missions, then verify stopped configurations do not dispatch.
	for(const mission of missions()){mission.deathChance=0;mission.arrivalAt=Date.now()-1000;mission.returnAt=Date.now()-1;}
	forceWake();await until(()=>missions().length===0,'all returns');assert.equal(missions().length,0);
	assert.equal((await read(a.cookie)).settings.every(s=>!s.active),true);
	// Full occupied sector: count the actual cell once and throttle repeat.
	await start('auto-A',1,37,12,0,true);await until(()=>profile.autoResearch.find(cfg=>cfg.buildingId==='auto-A')?.retryAt>Date.now(),'occupied retry');
	const blocked=profile.autoResearch.find(cfg=>cfg.buildingId==='auto-A');
	assert.equal(blocked.completed,1);assert.equal(blocked.active,true);assert(blocked.retryAt>Date.now());
	const blockedPass=blocked.passId;await delay(500);assert.equal(blocked.passId,blockedPass);assert.equal(missions().length,0);
	await stop('auto-A',1);await start('auto-A',1,37,12,0,false);await until(()=>profile.autoResearch.find(cfg=>cfg.buildingId==='auto-A')?.active===false,'nonrepeat completion');
	assert.equal(config(await read(a.cookie),'auto-A').status,'completed');assert.equal(config(await read(a.cookie),'auto-A').completed,1);
	// Manual valid order receives source ID and keeps one explorer busy until return.
	const manual=await http('/api/game/researchers/cell-research',{profileId:profile.id,cellKey:'36-12-2',speedMode:'fast'});
	assert.equal(manual.status,200);const manualMission=(await manual.json()).data.mission;
	assert(manualMission.researchOrigin.buildingId);assert(manualMission.researchId);
	for(const m of missions()){m.deathChance=0;m.arrivalAt=Date.now()-1000;m.returnAt=Date.now()-1;}
	const persist=game.profiles.persistResearchContext.bind(game.profiles);
	game.profiles.persistResearchContext=()=>{throw Error('fixture strict save failure');};
	forceWake();await until(()=>game.researchDirty.has(profile.id),'dirty save retry');
	assert.equal(missions().length,0);
	const pendingId=manualMission.researchId;
	assert(profile.pendingInboxReports.some(r=>r.id===pendingId));
	const actualFetch=global.fetch,posted=[];
	try{
		global.fetch=async(url,options)=>{
			if(String(url).includes('/mailboxes/')){
				if(options.method==='POST')posted.push(JSON.parse(options.body).id);
				return new Response(JSON.stringify({reports:[]}),{status:200});
			}
			return actualFetch(url,options);
		};
		await require(path.join(runtime,'services/InboxService')).listReports(profile,()=>true,'research');
		assert(!posted.includes(pendingId));
	}finally{global.fetch=actualFetch;game.profiles.persistResearchContext=persist;}
	game.researchScheduler.notify(profile.id,false);
	await until(()=>!game.researchDirty.has(profile.id),'dirty retry with no active missions');
	assert.equal(store.loadProfilesStrict().profiles.find(p=>p.id===profile.id).pendingInboxReports.filter(r=>r.id===pendingId).length,1);
	// Repeat a one-cell sector; new pass waits until the previous explorer returns.
	await start('auto-B',1,36,12,0,true);await until(()=>sourceMissions('auto-B').length===1,'repeat first pass');
	let pass=sourceMissions('auto-B')[0];pass.deathChance=0;pass.arrivalAt=Date.now()-1;pass.returnAt=Date.now()+60000;
	const firstPass=pass.researchAutoPassId;
	forceWake();await until(()=>sourceMissions('auto-B')[0]?.arrivalResolved===true,'first pass arrival');assert.equal(sourceMissions('auto-B').length,1);
	pass=sourceMissions('auto-B')[0];pass.returnAt=Date.now()-1;
	forceWake();await until(()=>sourceMissions('auto-B')[0]?.researchAutoPassId!==firstPass&&sourceMissions('auto-B').length===1,'second pass');assert.equal(sourceMissions('auto-B').length,1);
	assert.notEqual(sourceMissions('auto-B')[0].researchAutoPassId,firstPass);
	// Restart while repeated mission is dispatched. Real App.start background
	// loop resumes without any web clients or GET game state from the test.
	const carried=sourceMissions('auto-B')[0];
	carried.deathChance=0;carried.arrivalAt=Date.now()-1000;carried.returnAt=Date.now()-1;
	store.upsertProfile(profile);
	await stopRust();game.getGameState(profile.id);assert(sourceMissions('auto-B').some(m=>m.researchId===carried.researchId));
	game.stopResearchScheduler();
	for(const id of [profile.id,enemy.id])game.removeProfile(id);
	await startRust();
	server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
	const restarted=new App();server=restarted.start();await once(server,'listening');
	base='http://127.0.0.1:'+server.address().port;game=restarted.app.locals.gameService;
	await until(()=>game.getProfile(profile.id)?.missions.some(m=>m.researchOrigin?.buildingId==='auto-B'&&m.researchId!==carried.researchId),'Node+Rust restart');
	const after=game.getProfile(profile.id);assert(after);
	const newMission=after.missions.find(m=>m.researchOrigin?.buildingId==='auto-B');
	assert(newMission && newMission.researchId!==carried.researchId);
	assert.equal(after.possessions[0].active,true);
	assert.equal(config(await read(a.cookie),'auto-B').active,true);
	await stop('auto-B',1);
	assert.equal(config(await read(a.cookie),'auto-B').active,false);
	assert.equal(after.missions.length,1); // stop leaves dispatched mission in flight
	game.removeProfile(profile.id);
	console.log('PASS: real Rust scheduler initial outage/reconnect, independent sector scans, reserve/apply-all, no duplicate, monster discovery, report exactly once, inactive-source death, stop/manual/repeat, Node+Rust restart without clients.');
}
run().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{
	if(game)game.stopResearchScheduler();
	if(server){server.closeAllConnections();server.close();}
	await stopRust();
	process.chdir(root);
	if(path.dirname(scratch)!==path.resolve(os.tmpdir())||!path.basename(scratch).startsWith('mygame-auto-research-'))throw Error('unsafe cleanup');
	fs.rmSync(scratch,{recursive:true,force:true});
	setTimeout(()=>process.exit(process.exitCode??0),100).unref();
});
