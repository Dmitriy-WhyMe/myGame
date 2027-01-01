// Isolated HTTP integration: real game-server logic + Rust battle/inbox binaries.
// Build both Rust packages first. No user database or running game instance is used.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn, execFileSync } = require('node:child_process');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const root = path.resolve(__dirname, '..'), services = path.resolve(root, '../services');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'mygame-inbox-smoke-'));
const children = [];
let server;
async function rust(name, portKey) {
	// The pre-existing battle binary logs its configured address, not local_addr().
	const probe = require('node:net').createServer(); probe.listen(0,'127.0.0.1'); await once(probe,'listening');
	const selected = probe.address().port; await new Promise(resolve => probe.close(resolve));
	const exe = name + (process.platform === 'win32' ? '.exe' : '');
	const binary = name === 'inbox-service' && process.env.INBOX_TEST_EXE ? process.env.INBOX_TEST_EXE : path.join(services, 'target/debug', exe);
	const child = spawn(binary, [], {
		env: { ...process.env, [portKey]: String(selected) }, cwd: scratch, windowsHide: true,
		stdio: ['ignore', 'pipe', 'pipe'],
	});
	children.push(child);
	return await new Promise((resolve, reject) => {
		const timer = setTimeout(() => reject(Error('Timed out starting ' + name)), 5000);
		child.once('error', e => { clearTimeout(timer); reject(e); });
		child.stdout.on('data', chunk => {
			const port = String(chunk).match(/127\.0\.0\.1:(\d+)/)?.[1];
			if (port) { clearTimeout(timer); resolve('http://127.0.0.1:' + port); }
		});
	});
}
async function run() {
	const runtime = path.join(scratch, 'runtime');
	execFileSync(process.execPath, [require.resolve('typescript/bin/tsc'), '-p', path.join(root, 'tsconfig.json'), '--outDir', runtime, '--declaration', 'false', '--sourceMap', 'false'], { cwd: root, stdio: 'inherit' });
	const data = path.join(runtime, 'data');
	fs.mkdirSync(data, {recursive:true});
	for (const f of ['units.json', 'scienceTree.json'])
		fs.copyFileSync(path.join(root, 'src/data', f), path.join(data, f));
	for (const field of ['users','profiles'])
		fs.writeFileSync(path.join(data, field+'.json'), JSON.stringify({[field]:[]}));
	fs.writeFileSync(path.join(data, 'map_70x20.json'), JSON.stringify({meta:{bigWidth:70,bigHeight:20},map:[
		{key:'34-11',x:34,y:11,subCells:[1,8,10,20,30,35,40,60].map(innerIndex=>({innerIndex,terrain:'Forest',cellsCount:32}))}
	]}));
	process.chdir(scratch);
	process.env.NODE_PATH = path.join(root,'node_modules'); require('node:module')._initPaths();
	process.env.INBOX_KEY_FILE = path.join(scratch, 'test.key');
	process.env.INBOX_SESSION_FILE = path.join(scratch, 'sessions.json');
	process.env.INBOX_DATA_DIR = path.join(scratch, 'mailboxes');
	process.env.BATTLE_SERVICE_URL = await rust('battle-service','BATTLE_SERVICE_PORT');
	process.env.INBOX_SERVICE_URL = 'http://127.0.0.1:0'; // Initially offline.
	process.env.PORT = '0'; process.env.MONSTER_SERVICE_ENABLED = 'true';
	process.env.MONSTER_SERVICE_HOST = '127.0.0.1';
	process.env.MONSTER_STATE_FILE = path.join(scratch, 'monsters.json');
	process.env.GAME_SERVER_URL = 'http://127.0.0.1:1'; // Isolated fixture, never talk to the live game.
	process.env.MONSTER_SPAWN_INTERVAL_SECONDS = '3600';
	process.env.MONSTER_RESPAWN_QUEUE_TICK_SECONDS = '3600';
	fs.writeFileSync(process.env.MONSTER_STATE_FILE, JSON.stringify({
		next_monster_id:2,next_respawn_task_id:1,respawn_tasks:[],
		monsters:[{id:1,region_key:'34-11',cell_key:'34-11-63',level:1,spawned_at:Math.floor(Date.now()/1000),
			troops:{warrior:10,porter:0,horseman:0,archer:0,flying:0}}]
	}));
	process.env.MONSTER_SERVICE_URL = await rust('monster-service','MONSTER_SERVICE_PORT');
	const App = require(path.join(runtime, 'app')).default, app = new App();
	server = app.app.listen(0,'127.0.0.1'); await once(server, 'listening');
	let base = 'http://127.0.0.1:' + server.address().port;
	const http = (url, data, cookie) => fetch(base+url, { method:data?'POST':'GET',
		headers:{'Content-Type':'application/json', ...(cookie?{cookie}:{})},body:data?JSON.stringify(data):undefined });
	const inbox = '/api/inbox/reports/battle';
	const password = 'smoke-test-only';
	async function register(login) {
		const res = await http('/api/auth/register',{login,password,race:'Knights',title:login});
		assert.equal(res.status,200); const profile=(await res.json()).data;
		assert(!('inboxId' in profile)); assert(!('pendingInboxReports' in profile));
		const raw=res.headers.get('set-cookie'); assert(raw.includes('HttpOnly'));
		return {profile, cookie:raw.split(';')[0]};
	}
	const a = await register('Alpha'), b = await register('Bravo'), c = await register('Charlie');
	const missionWs = require(path.join(runtime,'ws/index')).setupWebSocket(server,{gameService:app.app.locals.gameService});
	const WebSocket = require('ws');
	async function wsState(profileId) {
		const socket = new WebSocket(base.replace('http:', 'ws:')+'/ws?profileId='+profileId);
		try {
			await once(socket,'open');
			const response = once(socket,'message');
			socket.send(JSON.stringify({type:'get-game-state'}));
			const [data] = await response;
			const envelope = JSON.parse(String(data));
			assert.equal(envelope.type,'game-update');
			return envelope.data;
		} finally {
			const closed = once(socket,'close'); socket.close(); await closed;
		}
	}
	async function httpState(profileId) {
		const response = await http('/api/game/state?profileId='+profileId);
		assert.equal(response.status,200); return (await response.json()).data;
	}
	let game = app.app.locals.gameService, attacker = game.getProfile(a.profile.id);
	// Authoritative rank contract: actual GameService/WS resolves each troop's
	// rank from its completed science, never the building level.
	const rankProfile=game.getProfile(c.profile.id);
	const rankUnits=[
		['porter',10,'combat-porter-camp',2],
		['warrior',11,'combat-warrior-barracks',3],
		['horseman',12,'combat-horseman-camp',2],
		['archer',13,'combat-archer-camp',3],
		['flying',14,'combat-flying-camp',2],
	];
	const unitsConfig=JSON.parse(fs.readFileSync(path.join(data,'units.json'),'utf8')).units;
	const specialUnits=[
		['researchers',7,{totalResearchers:1,aliveResearchers:1,trainingInProgress:0}],
		['spies',8,{totalSpies:1,aliveSpies:1,trainingInProgress:0}],
		['shadowGuards',9,{totalShadowGuards:1,aliveShadowGuards:1,trainingInProgress:0}],
	];
	const fixtureBuilding=(id,index,type)=>({id:'rank-'+id,buildingId:id,level:1,location:'Main',cellPosition:index,
		type,isConstructing:false,isQueued:false,isNew:false,lastCollected:Date.now()});
	rankProfile.possessions[0].buildings=[
		...rankUnits.map(([unitType,id],i)=>({...fixtureBuilding(id,i+1,'Combat'),
			combatUnits:{unitType,total:3,alive:3,trainingInProgress:0}})),
		...specialUnits.map(([key,id,state],i)=>({...fixtureBuilding(id,i+7,'Special'),level:3,[key]:state})),
	];
	// Keep the isolated economy above production caps during all order checks,
	// so every measured change is the charge, not a simultaneous hourly tick.
	rankProfile.possessions[0].people.totalCount=100000;
	rankProfile.possessions[0].people.count=100000;
	for(const type of ['gold','wood','ore']) rankProfile.possessions[0].resources[type].count=500000;
	rankProfile.science={productionPerHour:0,lastUpdated:Date.now(),activeStudy:null,progressByScienceId:{},
		completedScienceLevels:{...Object.fromEntries(rankUnits.map(([,,,level],i)=>[rankUnits[i][2],level])),
			'special-spy-guild':3,'special-shadow-guard':1,'special-research-construction':1}};
	game.removeProfile(c.profile.id);game.createProfile(rankProfile);
	const rankState=await wsState(c.profile.id);
	for(const [unitType,id,,level] of rankUnits){
		const building=rankState.buildings.find(b=>b.buildingId===id);
		assert.equal(building.level,1);
		assert.equal(building.combatUnits.stats.unitLevel,level);
		assert.deepEqual(building.combatUnits.stats,unitsConfig[unitType].scienceLevels[String(level)]);
	}
	for(const [key,id] of specialUnits){
		const unitState=rankState.buildings.find(b=>b.buildingId===id)[key];
		assert(unitState);assert.equal(unitState.unitLevel,undefined);assert.equal(unitState.stats,undefined);
	}
	// The engine's existing fallback for an unlocked/configured unit is first
	// configured rank, not zero; an unsupported unit has no public rank.
	const { getCombatUnitPublicStats }=require(path.join(runtime,'core/buildings/combatUnits'));
	const { getCombatUnitStatsForScienceLevel }=require(path.join(runtime,'config/units/loader'));
	for(const [unitType,,key] of rankUnits){
		const state={unitType,total:1,alive:1,trainingInProgress:0};
		assert.equal(getCombatUnitPublicStats(state,{}).unitLevel,1);
		assert.equal(getCombatUnitPublicStats(state,{[key]:0}).unitLevel,1);
		assert.equal(getCombatUnitPublicStats(state,{[key]:99}).unitLevel,3);
	}
	assert.equal(getCombatUnitPublicStats({unitType:'unknown'},{}),undefined);
	assert.equal(getCombatUnitStatsForScienceLevel('unknown',3).unitLevel,0);
	console.log('PASS: all five authoritative ranks in WebSocket state; special units have no rank; configured fallback and unknown type match server rules.');
	// Actual POST /order charges exactly selected count × displayed per-unit cost;
	// use the separate isolated third profile, never live resources.
	const orderEndpoints={porter:'porters',warrior:'warriors',horseman:'horsemen',archer:'archers',flying:'flying',researchers:'researchers',spies:'spies',shadowGuards:'shadow-guards'};
	const rankManager=game.getBuildingManager(c.profile.id);
	const orderCases=[
		...rankUnits.map(([unitType,id])=>({type:unitType,id,state:'combatUnits',cost:rankState.buildings.find(b=>b.buildingId===id).combatUnits.stats})),
		...specialUnits.map(([key,id])=>({type:key,id,state:key,cost:{goldCost:1000,peopleCost:100}})),
	];
	for(const item of orderCases){
		const url='/api/game/buildings/'+orderEndpoints[item.type]+'/order';
		const selectedCount=item.type==='porter'?50:2;
		const unitSeconds=item.type==='porter'?10:30;
		const buildingKey='rank-'+item.id;
		if(item.type==='porter') rankManager.getPlayerBuilding(buildingKey).level=3;
		const queueMap=rankManager[item.state==='combatUnits'?'combatTrainingByBuildingId':item.state+'TrainingByBuildingId'];
		assert.equal(queueMap.get(buildingKey).length,0);
		const request={profileId:c.profile.id,buildingId:buildingKey,count:selectedCount};
		const before=await httpState(c.profile.id);
		const beforeTraining=before.buildings.find(b=>b.buildingId===item.id)[item.state].trainingInProgress;
		for(const invalid of [0,-1,1.5]){
			const rejected=await http(url,{...request,count:invalid}); assert.equal(rejected.status,400);
		}
		const unchanged=await httpState(c.profile.id);
		assert.equal(unchanged.resources.gold.count,before.resources.gold.count);
		assert.equal(unchanged.people.totalCount,before.people.totalCount);
		const started=Date.now(); const response=await http(url,request); const finished=Date.now(); const result=await response.json();
		assert.equal(response.status,200,item.type+': '+JSON.stringify(result)); assert.equal(result.success,true,item.type);
		const after=await httpState(c.profile.id);
		assert.equal(before.resources.gold.count-after.resources.gold.count,selectedCount*item.cost.goldCost,item.type+' gold');
		assert.equal(before.people.totalCount-after.people.totalCount,selectedCount*item.cost.peopleCost,item.type+' population');
		assert.equal(before.resources.wood.count,after.resources.wood.count); assert.equal(before.resources.ore.count,after.resources.ore.count);
		assert.equal(after.buildings.find(b=>b.buildingId===item.id)[item.state].trainingInProgress,beforeTraining+selectedCount,item.type+' queued');
		const queue=queueMap.get(buildingKey);
		const step=unitSeconds*1000;
		assert.equal(queue.length,selectedCount);
		assert(queue[0]>=started+step && queue[0]<=finished+step,item.type+' first completion');
		assert.equal(queue.at(-1)-queue[0]+step,selectedCount*step,item.type+' entire order duration');
		for(let i=1;i<queue.length;i++) assert.equal(queue[i]-queue[i-1],step);
		if(item.type==='porter'){
			const previous=queue.slice();
			const appended=await http(url,{...request,count:2});
			assert.equal(appended.status,200);
			assert.deepEqual(queueMap.get(buildingKey).slice(0,selectedCount),previous);
			assert.equal(queueMap.get(buildingKey).at(-1)-previous.at(-1),2*step);
		}
		// Above-capacity balances are legal (loot); a rejected order must not lose
		// resources when the normal positive update would reject a refund.
		const beforeReject=await httpState(c.profile.id);
		assert(beforeReject.resources.gold.count>beforeReject.resources.gold.maxCapacity);
		assert(beforeReject.people.totalCount>beforeReject.people.maxCapacity);
		const queueBeforeReject=queueMap.get(buildingKey).slice();
		const fullCount=item.state==='combatUnits'?(item.type==='porter'?151:51):(item.type==='researchers'?1:16);
		assert.equal((await http(url,{...request,count:fullCount})).status,400,item.type+' over-limit rejected');
		const building=rankManager.getPlayerBuilding(buildingKey);
		building.isQueued=true;
		try{assert.equal((await http(url,{...request,count:1})).status,400,item.type+' construction rejected');}
		finally{building.isQueued=false;}
		const afterReject=await httpState(c.profile.id);
		assert.equal(afterReject.resources.gold.count,beforeReject.resources.gold.count,item.type+' rejected gold conserved');
		assert.equal(afterReject.people.totalCount,beforeReject.people.totalCount,item.type+' rejected population conserved');
		assert.deepEqual(queueMap.get(buildingKey),queueBeforeReject,item.type+' rejected queue unchanged');
	}
	// Two requests compete for the same remaining spy slots. The synchronous
	// validation+payment+enqueue sequence means only one can charge.
	const beforeRace=await httpState(c.profile.id);
	const raceUrl='/api/game/buildings/spies/order';
	const raceRequest={profileId:c.profile.id,buildingId:'rank-8',count:12};
	const race=await Promise.all([http(raceUrl,raceRequest),http(raceUrl,raceRequest)]);
	assert.deepEqual(race.map(r=>r.status).sort(),[200,400]);
	const afterRace=await httpState(c.profile.id);
	assert.equal(beforeRace.resources.gold.count-afterRace.resources.gold.count,12000);
	assert.equal(beforeRace.people.totalCount-afterRace.people.totalCount,1200);
	assert.equal(afterRace.buildings.find(b=>b.buildingId===8).spies.trainingInProgress,14);
	// A forced paired debit failure restores the exact fractional/raw gold balance,
	// not a capacity-limited credit or a rounded public count.
	const rm=game.getResourceManager(c.profile.id);
	const rawGold=rm.resources.gold.count;
	assert.equal(rm.spendResourceIf('gold',1000,()=>false),false);
	assert.equal(rm.resources.gold.count,rawGold);
	// Eligible building, insufficient balances and a forced second-debit failure
	// all reject without adding an order or spending the other resource.
	const pm=game.profiles.getContext(c.profile.id).populationManager;
	const guardUrl='/api/game/buildings/shadow-guards/order';
	const guardRequest={profileId:c.profile.id,buildingId:'rank-9',count:1};
	const guardQueue=rankManager.shadowGuardsTrainingByBuildingId.get('rank-9').slice();
	const fullGold=rm.resources.gold.count;
	const fullPeople=pm.people.totalCount;
	const goldProduction=rm.resources.gold.productionPerHour;
	const peopleProduction=pm.people.productionPerHour;
	try {
		rm.resources.gold.count=0; rm.resources.gold.productionPerHour=0;
		assert.equal((await http(guardUrl,guardRequest)).status,400);
		assert.equal(pm.people.totalCount,fullPeople);
		rm.resources.gold.count=fullGold;
		pm.people.totalCount=0; pm.people.productionPerHour=0; pm.recalcFreePeople();
		assert.equal((await http(guardUrl,guardRequest)).status,400);
		assert.equal(rm.resources.gold.count,fullGold);
		pm.people.totalCount=fullPeople; pm.recalcFreePeople();
		const realUpdatePeople=pm.updatePeople;
		try {
			pm.updatePeople=()=>false;
			rm.resources.gold.count=fullGold+0.125;
			assert.equal((await http(guardUrl,guardRequest)).status,400);
			assert.equal(rm.resources.gold.count,fullGold+0.125);
			assert.equal(pm.people.totalCount,fullPeople);
		} finally{pm.updatePeople=realUpdatePeople;}
		assert.deepEqual(rankManager.shadowGuardsTrainingByBuildingId.get('rank-9'),guardQueue);
	} finally {
		rm.resources.gold.count=fullGold; rm.resources.gold.productionPerHour=goldProduction;
		pm.people.totalCount=fullPeople; pm.people.productionPerHour=peopleProduction; pm.recalcFreePeople();
	}
	const foreignBefore=await httpState(c.profile.id);
	assert.equal((await http(raceUrl,{...raceRequest,profileId:a.profile.id,count:1})).status,400);
	const foreignAfter=await httpState(c.profile.id);
	assert.equal(foreignAfter.resources.gold.count,foreignBefore.resources.gold.count);
	assert.equal(foreignAfter.people.totalCount,foreignBefore.people.totalCount);
	// Cross-check the exact frontend max helper against real WS state and real
	// order endpoints. No profile snapshot, total population or capacity clamp.
	const ts=require('typescript');
	const affordabilityFile=path.resolve(root,'../frontend/src/components/modals/BuildingEnter/trainingAffordability.ts');
	const compiled=ts.transpileModule(fs.readFileSync(affordabilityFile,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}});
	const affordabilityExports={}; new Function('exports',compiled.outputText)(affordabilityExports);
	const getMax=affordabilityExports.getAffordableTrainingCount;
	const savedGold=rm.resources.gold.count;
	const savedBuilders=pm.people.buildersOccupied;
	try{
		// Combat price is science-dependent and gold is floored on the wire.
		const warriorCost=rankState.buildings.find(b=>b.buildingId===11).combatUnits.stats;
		rm.resources.gold.count=warriorCost.goldCost*3+0.125;
		const combatState=await wsState(c.profile.id);
		const warriors=combatState.buildings.find(b=>b.buildingId===11);
		const combatMax=getMax(50-warriors.combatUnits.trainingInProgress,
			{gold:warriorCost.goldCost,people:warriorCost.peopleCost},
			combatState.resources.gold.count,combatState.people.count);
		assert.equal(combatMax,3);
		const warriorUrl='/api/game/buildings/warriors/order';
		const warriorRequest={profileId:c.profile.id,buildingId:'rank-11',count:combatMax};
		const accepted=await http(warriorUrl,warriorRequest);
		assert.equal(accepted.status,200);
		const paid=(await accepted.json()).data;
		assert.equal(combatState.resources.gold.count-paid.resources.gold.count,combatMax*warriorCost.goldCost);
		assert.equal(Math.floor(combatState.people.count-paid.people.count),combatMax*warriorCost.peopleCost);
		const rejected=await http(warriorUrl,{...warriorRequest,count:1});
		assert.equal(rejected.status,400);
		assert.equal(rm.getResource('gold').count,paid.resources.gold.count);
		assert.equal(pm.getFreePeople(),paid.people.count);
		// Special training: reserve builders so free people—not large total—is
		// the bottleneck, and include alive + already queued guards in slots.
		rm.resources.gold.count=savedGold;
		pm.people.buildersOccupied=pm.people.totalCount-pm.people.workersOccupied-250.5; pm.recalcFreePeople();
		const specialState=await wsState(c.profile.id);
		const guards=specialState.buildings.find(b=>b.buildingId===9).shadowGuards;
		assert(specialState.people.totalCount>10000);
		assert.equal(Math.floor(specialState.people.count),250);
		const specialMax=getMax(15-guards.aliveShadowGuards-guards.trainingInProgress,{gold:1000,people:100},
			specialState.resources.gold.count,specialState.people.count);
		assert.equal(specialMax,2);
		const acceptedGuard=await http(guardUrl,{...guardRequest,count:specialMax});
		assert.equal(acceptedGuard.status,200);
		const paidGuard=(await acceptedGuard.json()).data;
		assert.equal(specialState.resources.gold.count-paidGuard.resources.gold.count,2000);
		assert.equal(specialState.people.count-paidGuard.people.count,200);
		const deniedGuard=await http(guardUrl,guardRequest); assert.equal(deniedGuard.status,400);
		assert.equal(rm.getResource('gold').count,paidGuard.resources.gold.count);
		assert.equal(pm.getFreePeople(),paidGuard.people.count);
		// Filled researcher slots cannot be bypassed by sufficient funds.
		const researchers=specialState.buildings.find(b=>b.buildingId===7).researchers;
		assert.equal(getMax(3-researchers.aliveResearchers-researchers.trainingInProgress,
			{gold:1000,people:100},specialState.resources.gold.count,specialState.people.count),0);
	}finally {
		pm.people.buildersOccupied=savedBuilders; pm.recalcFreePeople();
	}
	console.log('PASS: frontend max from real WS matches combat gold and special free-people caps; real max orders accepted and one extra declined without debit.');
	console.log('PASS: rejected training above caps and under construction preserves balance and queues; competing last-slot orders charge once; foreign building rejected; insufficient balances and failed second debit leave queue and balances unchanged.');
	console.log('PASS: all eight real training endpoints charge count × per-unit cost and queue sequential training; level-3 porter 50 × 10s = 500s, existing backlog separate.');
	// Research age is private owner-only metadata, recorded only when the server
	// resolves a successful arrival (not dispatch, failed arrival or return).
	const explorationUrl='/api/inbox/map-exploration';
	const ownExploration=async(cookie,query='')=>{
		const response=await http(explorationUrl+query,undefined,cookie);
		assert.equal(response.status,200); assert.equal(response.headers.get('cache-control'),'no-store');
		return response.json();
	};
	assert.equal((await http(explorationUrl+'?profileId='+c.profile.id)).status,401);
	const occupied=new Set([a,b,c].map(x=>x.profile.possessions[0].cellKey));
	const emptyKeys=[1,8,10,20,30,35,40,60].map(i=>'34-11-'+i).filter(key=>!occupied.has(key));
	const [researchKey,legacyKey,invalidDateKey]=emptyKeys;
	rankProfile.exploredCells=[legacyKey,invalidDateKey,'99-99-99'];
	rankProfile.exploredAtByCell={[invalidDateKey]:Date.now()+86400000,'99-99-99':Date.now(),[researchKey]:Date.now()};
	require(path.join(runtime,'storage/profiles.store')).upsertProfile(rankProfile);
	const initialResearch=await ownExploration(c.cookie);
	assert.deepEqual(new Set(initialResearch.exploredCells),new Set([legacyKey,invalidDateKey]));
	assert.deepEqual(initialResearch.exploredAtByCell,{});
	assert.deepEqual(await ownExploration(a.cookie,'?profileId='+c.profile.id),{profileId:a.profile.id,exploredCells:[],exploredAtByCell:{}});
	const startResearch=async()=>{
		const response=await http('/api/game/researchers/cell-research',{profileId:c.profile.id,cellKey:researchKey,speedMode:'fast'},c.cookie);
		assert.equal(response.status,200,await response.text());
	};
	const advanceResearch=async(deathChance,arrived)=>{
		const mission=rankProfile.missions[0];
		mission.deathChance=deathChance;
		mission.arrivalAt=Date.now()-1; mission.returnAt=arrived?Date.now()-1:Date.now()+Number(mission.returnTime)*1000-1;
		game.processResearchJob(c.profile.id);
		await httpState(c.profile.id);
	};
	await startResearch();
	assert.deepEqual((await ownExploration(c.cookie)).exploredAtByCell,{});
	const beforeResearch=Date.now();
	await advanceResearch(0,false);
	const firstResearch=await ownExploration(c.cookie);
	const firstDate=firstResearch.exploredAtByCell[researchKey];
	assert(firstDate>=beforeResearch && firstDate<=Date.now());
	assert.equal(rankProfile.missions[0].arrivalResolved,true);
	assert.equal(firstResearch.profileId,c.profile.id);
	assert(firstResearch.exploredCells.includes(researchKey));
	assert.equal((await wsState(c.profile.id)).exploredAtByCell,undefined);
	const publicMap=await (await http('/api/map?profileId='+c.profile.id)).json();
	assert(!JSON.stringify(publicMap).includes('exploredAtByCell'));
	await advanceResearch(0,true);
	assert.equal(rankProfile.missions.length,0);
	assert.equal((await ownExploration(c.cookie)).exploredAtByCell[researchKey],firstDate);
	await startResearch(); await delay(3); await advanceResearch(0,false);
	const secondDate=(await ownExploration(c.cookie)).exploredAtByCell[researchKey];
	assert(secondDate>firstDate);
	await advanceResearch(0,true);
	await startResearch(); await advanceResearch(100,false);
	assert.equal(rankProfile.missions.length,0);
	assert.equal((await ownExploration(c.cookie)).exploredAtByCell[researchKey],secondDate);
	console.log('PASS: authenticated research age records successful arrival and repeat, not dispatch/return/death; legacy and malformed dates filtered; profileId spoof ignored.');
	const counts = (resources) => Object.fromEntries(['gold','wood','ore'].map(type=>[type,resources[type].count]));
	const add = (before,loot) => Object.fromEntries(Object.keys(before).map(type=>[type,before[type]+loot[type]]));
	const balance = pid => counts(game.getResourceManager(pid).getAllResources());
	const attackerBefore = balance(a.profile.id), defenderBefore=balance(b.profile.id);
	const loc = (p, city=p.possessions[0]) => ({idProfile:String(p.id), titlePossession:city.title,
		typePossession:'Ownership', cellKeyPossession:city.cellKey});
	// Seed a dispatched army before arrival; verify the exact UI WebSocket payload, then advance to arrival.
	const now=Date.now();
	attacker.missions.push({target:'Battle', timeMultiplier:1,speedMode:'veryFast',baseGetThereTimeSec:60,baseReturnTimeSec:60,
		timeRemaining:'120', getThereTime:'60',returnTime:'60',startedAt:now,arrivalAt:now+60000,
		returnAt:now+120000,arrivalResolved:false,battleTarget:{profileId:b.profile.id,possessionId:1},
		battleUnits:{warrior:3,porter:3},battleOrigins:{},battleOriginPossessionId:1,exitLocation:loc(a.profile),placeArrival:loc(b.profile)});
	const outbound = (await wsState(a.profile.id)).missions[0];
	assert.equal(outbound.arrivalResolved,false); assert.deepEqual(outbound.battleUnits,{warrior:3,porter:3});
	assert.equal(outbound.returningUnits,undefined); assert.equal(outbound.pendingBattleLoot,undefined);
	assert.deepEqual((await wsState(b.profile.id)).missions,[]);
	assert.deepEqual((await wsState(c.profile.id)).missions,[]);
	Object.assign(attacker.missions[0],{startedAt:now-90000,arrivalAt:now-30000,returnAt:now+30000,timeRemaining:'30'});
	assert.equal((await http('/api/game/state?profileId='+a.profile.id)).status,200);
	for(let i=0;i<60 && !attacker.missions[0]?.arrivalResolved;i++) await delay(50);
	assert.equal(attacker.missions[0].arrivalResolved,true);
	const loot = attacker.missions[0].pendingBattleLoot;
	assert.ok(Object.values(loot).reduce((a,b)=>a+b,0)>0);
	const pvpReturning = (await wsState(a.profile.id)).missions[0];
	assert.equal(pvpReturning.arrivalResolved,true); assert.deepEqual(pvpReturning.battleUnits,outbound.battleUnits);
	assert.deepEqual(pvpReturning.returningUnits,{warrior:3,porter:3});
	assert.deepEqual(pvpReturning.pendingBattleLoot,loot);
	assert.deepEqual((await wsState(b.profile.id)).missions,[]);
	assert.deepEqual((await wsState(c.profile.id)).missions,[]);
	await new Promise(resolve=>missionWs.close(resolve));
	assert.deepEqual(balance(a.profile.id),attackerBefore);
	assert.deepEqual(balance(b.profile.id),add(defenderBefore,Object.fromEntries(Object.entries(loot).map(([k,v])=>[k,-v]))));
	// Select a different city and persist the arrival state, then construct a fresh game context.
	const departure = attacker.possessions[0];
	const secondCity = structuredClone(departure);
	secondCity.id=2; secondCity.cellKey='34-11-63'; secondCity.title='Other town'; secondCity.active=true;
	for(const type of ['gold','wood','ore']) secondCity.resources[type].count=200000;
	departure.active=false; attacker.possessions.push(secondCity);
	departure.buildings.push({id:'return-test-porters',buildingId:999,level:1,type:'Combat',combatUnits:{unitType:'porter',total:3,alive:0,trainingInProgress:0}});
	attacker.missions[0].battleOrigins={'return-test-porters':3};
	require(path.join(runtime,'storage/profiles.store')).upsertProfile(attacker);
	const persisted = JSON.parse(fs.readFileSync(path.join(data,'profiles.json'))).profiles.find(p=>p.id===attacker.id);
	assert.deepEqual(persisted.missions[0].pendingBattleLoot,loot);
	const returnedApp = new App();
	for (const pid of [a.profile.id,b.profile.id,c.profile.id]) game.removeProfile(pid);
	server.closeAllConnections(); await new Promise(resolve=>server.close(resolve));
	server = returnedApp.app.listen(0,'127.0.0.1'); await once(server,'listening');
	base = 'http://127.0.0.1:' + server.address().port;
	game = returnedApp.app.locals.gameService; game.createProfile(persisted); attacker=game.getProfile(a.profile.id);
	assert.equal((await ownExploration(c.cookie)).exploredAtByCell[researchKey],secondDate);
	assert.deepEqual((await ownExploration(b.cookie)).exploredAtByCell,{});
	console.log('PASS: private research timestamp persisted across fresh server instance.');
	const activeBefore = balance(a.profile.id);
	attacker.missions[0].returnAt=Date.now()-1;
	await Promise.all([http('/api/game/state?profileId='+a.profile.id),http('/api/game/state?profileId='+a.profile.id)]);
	assert.equal(attacker.missions.length,0); // Return finished even while reports service was down.
	assert.deepEqual((await httpState(a.profile.id)).missions,[]);
	assert.deepEqual(counts(attacker.possessions[0].resources),add(attackerBefore,loot));
	assert.deepEqual(balance(a.profile.id),activeBefore);
	assert.equal(attacker.possessions[0].buildings.find(b=>b.id==='return-test-porters').combatUnits.alive,3);
	await http('/api/game/state?profileId='+a.profile.id);
	assert.deepEqual(counts(attacker.possessions[0].resources),add(attackerBefore,loot));
	assert.equal(attacker.pendingInboxReports?.length,1);
	assert.equal(JSON.parse(fs.readFileSync(path.join(data,'profiles.json'))).profiles.find(p=>p.id===attacker.id).pendingInboxReports.length,1);
	assert.equal((await http(inbox)).status,401);
	assert.equal((await http(inbox,undefined,a.cookie)).status,503);
	process.env.INBOX_SERVICE_URL = await rust('inbox-service','INBOX_SERVICE_PORT');
	const list = async (cookie, url=inbox) => {const r=await http(url,undefined,cookie);assert.equal(r.status,200);return (await r.json()).reports;};
	const ar=await list(a.cookie), br=await list(b.cookie);
	assert.equal(ar.length,1); assert.match(ar[0].title,/Победа/); assert.match(ar[0].text,/воины: 3/); assert.match(ar[0].text,/^Тип боя: Игроки\n/);
	assert.equal(br.length,1); assert.match(br[0].title,/Поражение/); assert.match(br[0].text,/^Тип боя: Игроки\n/); assert.equal((await list(a.cookie)).length,1);
	assert.equal((await http(inbox+'?profileId='+a.profile.id,undefined,c.cookie)).status,400);
	assert.equal(attacker.pendingInboxReports.length,0);
	const monsterTime=Date.now(), monsterBefore=balance(a.profile.id);
	attacker.missions.push({target:'Battle', timeMultiplier:1,speedMode:'veryFast',baseGetThereTimeSec:60,baseReturnTimeSec:60,
		timeRemaining:'30', getThereTime:'60',returnTime:'60',startedAt:monsterTime-90000,arrivalAt:monsterTime-30000,
		returnAt:monsterTime+30000,arrivalResolved:false,battleTarget:{monsterId:1},
		battleUnits:{warrior:100,porter:10},battleOrigins:{},battleOriginPossessionId:2,exitLocation:loc(attacker,attacker.possessions[1]),
		placeArrival:{idProfile:'',titlePossession:'Логово',typePossession:'Monster',cellKeyPossession:'34-11-63'}});
	assert.equal((await http('/api/game/state?profileId='+a.profile.id)).status,200);
	for(let i=0;i<60 && !attacker.missions[0]?.arrivalResolved;i++) await delay(50);
	const monsterMission=attacker.missions[0], monsterLoot=monsterMission.pendingBattleLoot;
	assert.equal(monsterMission.arrivalResolved,true); assert.ok(Object.values(monsterLoot).some(v=>v>0));
	const monsterReturning = (await httpState(a.profile.id)).missions[0];
	assert.equal(monsterReturning.arrivalResolved,true);
	assert.deepEqual(monsterReturning.returningUnits,monsterMission.returningUnits);
	assert.deepEqual(monsterReturning.pendingBattleLoot,monsterLoot);
	assert.deepEqual(monsterReturning.battleUnits,{warrior:100,porter:10});
	assert.ok(monsterReturning.returningUnits.warrior < monsterReturning.battleUnits.warrior); // Wire survivors differ from dispatched troops after real combat.
	assert.deepEqual(balance(a.profile.id),monsterBefore);
	monsterMission.returnAt=Date.now()-1;
	await http('/api/game/state?profileId='+a.profile.id);
	assert.equal(attacker.missions.length,0);
	assert.deepEqual(balance(a.profile.id),add(monsterBefore,monsterLoot));
	// Historical arrivalResolved mission without new pending marker is never credited twice.
	const legacy={...structuredClone(monsterMission),battleReport:{success:true,loot:monsterLoot},returnAt:Date.now()-1};
	delete legacy.pendingBattleLoot; legacy.returnAt=Date.now()+10000; attacker.missions.push(legacy);
	const legacyReturning=(await httpState(a.profile.id)).missions[0];
	assert.deepEqual(legacyReturning.battleReport.loot,monsterLoot);
	assert.equal(legacyReturning.pendingBattleLoot,undefined);
	legacy.returnAt=Date.now()-1; await http('/api/game/state?profileId='+a.profile.id);
	assert.equal(attacker.missions.length,0); assert.deepEqual(balance(a.profile.id),add(monsterBefore,monsterLoot));
	// Missing/mismatched departure must retain the reward without crediting a different city.
	const missing={...structuredClone(monsterMission),returnAt:Date.now()-1,exitLocation:{...monsterMission.exitLocation,cellKeyPossession:'99-99-99'}};
	attacker.missions.push(missing); await http('/api/game/state?profileId='+a.profile.id);
	assert.equal(attacker.missions.length,1); assert.deepEqual(attacker.missions[0].pendingBattleLoot,monsterLoot);
	const blockedReturning=(await httpState(a.profile.id)).missions[0];
	assert.equal(blockedReturning.arrivalResolved,true); assert.equal(blockedReturning.timeRemaining,'0');
	assert.deepEqual(blockedReturning.returningUnits,monsterMission.returningUnits);
	assert.deepEqual(blockedReturning.pendingBattleLoot,monsterLoot);
	assert.deepEqual(balance(a.profile.id),add(monsterBefore,monsterLoot));
	const monsterReport = (await list(a.cookie)).find(r=>r.title.includes('Логово'));
	assert.match(monsterReport.title,/Победа/); assert.match(monsterReport.text,/^Тип боя: Монстры\n/); assert.match(monsterReport.text,/Добыча/);
	assert.match(monsterReport.text,/Логово зачищено/);
	assert.equal((await fetch(process.env.MONSTER_SERVICE_URL+'/monsters/1')).status,404);
	assert(!fs.readFileSync(process.env.INBOX_SESSION_FILE,'utf8').includes(a.cookie.split('=')[1]));
	// New Node process can verify persisted session; fresh App loads no in-memory profiles.
	execFileSync(process.execPath,['-e',
		'const assert=require("node:assert/strict"); const s=require(process.argv[1]); assert(s.inboxIdentity({headers:{cookie:process.argv[2]}}));',
		path.join(runtime,'services/InboxSession.js'),a.cookie],{env:process.env,stdio:'inherit'});
	const freshApp = new App();
	server.closeAllConnections(); await new Promise(resolve=>server.close(resolve));
	server = freshApp.app.listen(0,'127.0.0.1'); await once(server,'listening');
	base = 'http://127.0.0.1:' + server.address().port;
	assert.equal((await list(a.cookie)).length,2);
	assert.equal((await list(b.cookie)).length,1);
	// The zero-loot and failed paths resolve through the same mission pipeline.
	const checkGame = freshApp.app.locals.gameService, checkProfile = checkGame.getProfile(a.profile.id);
	const current = checkProfile.possessions.find(p=>p.active);
	const stableCounts = counts(checkGame.getResourceManager(a.profile.id).getAllResources());
	async function checkNoLoot(target, troops, success) {
		const now=Date.now();
		const checkMission={target:'Battle', timeMultiplier:1,speedMode:'veryFast',
			baseGetThereTimeSec:60,baseReturnTimeSec:60,timeRemaining:'30',getThereTime:'60',returnTime:'60',
			startedAt:now-90000,arrivalAt:now-30000,returnAt:now+30000,arrivalResolved:false,
			battleTarget:target,battleUnits:troops,battleOrigins:{},battleOriginPossessionId:current.id,
			exitLocation:loc(checkProfile,current),placeArrival:loc(b.profile)};
		checkProfile.missions.push(checkMission);
		await http('/api/game/state?profileId='+a.profile.id);
		for(let i=0;i<60&&!checkMission.arrivalResolved;i++) await delay(50);
		assert.equal(checkMission.arrivalResolved,true); assert.equal(checkMission.battleReport.success,success);
		if(success) assert.ok(Object.values(checkMission.pendingBattleLoot).every(n=>n===0));
		else assert.equal(checkMission.pendingBattleLoot,undefined);
		const publicMission = (await httpState(a.profile.id)).missions.find(m=>m.startedAt===checkMission.startedAt);
		assert.equal(publicMission.arrivalResolved,true);
		assert.deepEqual(publicMission.battleUnits,troops);
		assert.deepEqual(publicMission.returningUnits,checkMission.returningUnits);
		if(success) assert.ok(Object.values(publicMission.pendingBattleLoot).every(n=>n===0));
		else {
			assert.deepEqual(publicMission.returningUnits,troops);
			assert.equal(publicMission.pendingBattleLoot,undefined);
		}
		assert.deepEqual(counts(checkGame.getResourceManager(a.profile.id).getAllResources()),stableCounts);
		checkMission.returnAt=Date.now()-1; await http('/api/game/state?profileId='+a.profile.id);
		assert(!checkProfile.missions.includes(checkMission));
		assert.deepEqual(counts(checkGame.getResourceManager(a.profile.id).getAllResources()),stableCounts);
	}
	await checkNoLoot({profileId:b.profile.id,possessionId:1},{warrior:3},true);
	await checkNoLoot({monsterId:1},{warrior:100,porter:50},false); // The earlier battle cleared this lair.
	assert.equal((await http('/api/inbox/logout',{},a.cookie)).status,204);
	assert.equal((await http(inbox,undefined,a.cookie)).status,401);
	// A repeated numeric profile ID cannot expose or re-authorize the old mailbox.
	await list(c.cookie); const freshGame = freshApp.app.locals.gameService;
	const charlie = freshGame.getProfile(c.profile.id), oldId=charlie.inboxId;
	assert.equal((await http('/api/auth/delete',{login:'Charlie',password})).status,200);
	const replacement=await register('Delta'); assert.equal(replacement.profile.id,c.profile.id);
	assert.notEqual(freshGame.getProfile(replacement.profile.id).inboxId,oldId);
	assert.equal((await http(inbox,undefined,c.cookie)).status,401); assert.deepEqual(await list(replacement.cookie),[]);
	console.log('PASS: mission resolution and return, outbox recovery, authenticated retrieval, isolation, ID reuse and logout.');
}
(async () => {
	let code=0;
	try {await run();} catch(e) {console.error(e); code=1;}
	finally {
		if(server) {server.closeAllConnections(); server.close();}
		await Promise.all(children.map(async child => {if(child.exitCode!==null || !child.pid)return;
			const closed=once(child,'exit').catch(()=>{}); child.kill(); await closed;}));
		process.chdir(root);
		if(path.dirname(scratch)!==path.resolve(os.tmpdir()) || !path.basename(scratch).startsWith('mygame-inbox-smoke-'))
			throw Error('Unexpected temporary directory');
		fs.rmSync(scratch,{recursive:true,force:true});
		process.exit(code);
	}
})();
