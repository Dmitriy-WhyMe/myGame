// Real Node gateway, isolated player saves, synthetic Rust-shaped world on loopback.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {once}=require('node:events'),http=require('node:http'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),scratch=fs.mkdtempSync(path.join(os.tmpdir(),'mygame-fog-'));
const runtime=path.join(scratch,'runtime'),data=path.join(runtime,'data'),world=path.join(scratch,'monsters.json');
const servers=[];
async function listen(server){servers.push(server);server.listen(0,'127.0.0.1');await once(server,'listening');return 'http://127.0.0.1:'+server.address().port}
async function run(){
	function compile(dir,dest){fs.mkdirSync(dest,{recursive:true});for(const f of fs.readdirSync(dir,{withFileTypes:true})){
		const a=path.join(dir,f.name),b=path.join(dest,f.name);if(f.isDirectory()){compile(a,b)}
		else if(f.name.endsWith('.ts')&&!f.name.endsWith('.d.ts'))fs.writeFileSync(b.replace(/\.ts$/,'.js'),ts.transpileModule(fs.readFileSync(a,'utf8'),{compilerOptions:{esModuleInterop:true,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)
	}}
	compile(path.join(root,'src'),runtime);fs.mkdirSync(data,{recursive:true});
	for(const f of ['units.json','scienceTree.json'])fs.copyFileSync(path.join(root,'src','data',f),path.join(data,f));
	for(const key of ['users','profiles'])fs.writeFileSync(path.join(data,key+'.json'),JSON.stringify({[key]:[]}));
	const cell='34-11-63';fs.writeFileSync(path.join(data,'map_70x20.json'),JSON.stringify({meta:{bigWidth:70,bigHeight:20},map:[{key:'34-11',x:34,y:11,subCells:[1,20,40,63].map(innerIndex=>({innerIndex,terrain:'Forest',cellsCount:32}))}]}));
	const origin={id:7,cell_key:cell,region_key:'34-11',level:2,spawned_at:Math.floor(Date.now()/1000)-10};
	const troops={porter:0,warrior:1,horseman:0,archer:0,flying:0};
	let monsters=[];function save(ms){monsters=ms;fs.writeFileSync(world,JSON.stringify({monsters:ms.map(m=>({...m,troops}))}));}save([origin]);
	Object.assign(process.env,{MONSTER_SERVICE_ENABLED:'true',MONSTER_STATE_FILE:world,INBOX_SESSION_FILE:path.join(scratch,'sessions.json'),INBOX_KEY_FILE:path.join(scratch,'secret'),INBOX_SERVICE_URL:'http://127.0.0.1:0',NODE_PATH:path.join(root,'node_modules')});require('module')._initPaths();
	process.env.MONSTER_SERVICE_URL=await listen(http.createServer((req,res)=>{res.setHeader('content-type','application/json');if(req.url==='/monsters')return res.end(JSON.stringify({monsters}));const m=monsters.find(x=>req.url==='/monsters/'+x.id);res.statusCode=m?200:404;res.end(JSON.stringify(m?{...m,troops}:{}))}));
	process.chdir(scratch);
	const App=require(path.join(runtime,'app')).default,app=new App(),game=app.app.locals.gameService;
	const base=await listen(http.createServer(app.app));
	const call=(url,body,cookie)=>fetch(base+url,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(cookie?{cookie}:{})},body:body?JSON.stringify(body):undefined});
	const register=async login=>{const r=await call('/api/auth/register',{login,password:'fixture-only',race:'Knights',title:login});assert.equal(r.status,200);const p=(await r.json()).data;assert.notEqual(p.possessions[0].cellKey,cell);assert.ok(!('monsterDiscoveries' in p));return {p:game.getProfile(p.id),cookie:r.headers.get('set-cookie').split(';')[0]}};
	const a=await register('FogAlpha'),b=await register('FogBravo');
	const {upsertProfile}=require(path.join(runtime,'storage/profiles.store'));
	const {recordMonsterDiscovery,isMonsterDiscovered}=require(path.join(runtime,'services/MonsterDiscovery'));
	async function rows(who){const r=await call(who?'/api/inbox/map?profileId='+who.p.id:'/api/map?profileId='+a.p.id,null,who?.cookie);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');const cells=(await r.json()).map[0].subCells;assert.ok(cells.some(c=>c.settlements.length));return cells.find(c=>c.innerIndex===63)}
	for(const x of [a,b]){x.p.exploredCells=[cell];upsertProfile(x.p)}
	assert.deepEqual((await rows(a)).monsters,[]);assert.deepEqual((await rows(b)).monsters,[]);
	assert.equal((await rows(a)).cellsCount,32);assert.equal((await rows()).cellsCount,undefined);
	assert.equal((await call('/api/inbox/map')).status,401);assert.equal((await call('/api/inbox/map?profileId='+b.p.id,null,a.cookie)).status,401);
	for(const who of [a,b]){who.p.possessions[0].buildings=[{id:'test-warrior',buildingId:11,level:1,location:'Main',cellPosition:1,type:'Combat',isConstructing:false,isQueued:false,lastCollected:Date.now(),combatUnits:{unitType:'warrior',total:3,alive:3,trainingInProgress:0}},{id:'test-lab',buildingId:7,level:3,location:'Main',cellPosition:2,type:'Special',isConstructing:false,isQueued:false,lastCollected:Date.now(),researchers:{totalResearchers:3,aliveResearchers:3,trainingInProgress:0}}]; game.removeProfile(who.p.id);game.createProfile(who.p);upsertProfile(who.p)}
	const action=(path,who,id,cookie=who.cookie)=>call(path,{profileId:who.p.id,targetMonsterId:id,units:{warrior:1},count:1},cookie);
	const spy='/api/inbox/spies/spy',attack='/api/inbox/battle/attack';
	for(const p of [spy,attack]) {
		const hidden=await action(p,b,origin.id),missing=await action(p,b,999);
		assert.equal(hidden.status,missing.status);assert.deepEqual(await hidden.json(),await missing.json());
		assert.equal((await action(p,b,origin.id,a.cookie)).status,401);
		assert.equal((await action(p.replace('/inbox/','/game/'),b,origin.id)).status,404);
	}
	assert.equal(recordMonsterDiscovery(a.p,cell,(origin.spawned_at-1)*1000),undefined);
	async function explore(who,dies) {
		const r=await call('/api/game/researchers/cell-research',{profileId:who.p.id,cellKey:cell,speedMode:'fast'},who.cookie);
		assert.equal(r.status,200,JSON.stringify(await r.json()));
		const mission=who.p.missions.find(m=>m.target==='CellResearch');
		assert.ok(mission);assert.deepEqual((await rows(who)).monsters,[]);
		mission.deathChance=dies?100:0;mission.arrivalAt=Date.now()-1;mission.returnAt=Date.now()+1000;
		const state=await call('/api/game/state?profileId='+who.p.id);assert.equal(state.status,200);
		if(!dies){const returning=who.p.missions.find(m=>m.target==='CellResearch');assert.ok(returning.arrivalResolved);
			returning.returnAt=Date.now()-1;await call('/api/game/state?profileId='+who.p.id);}
	}
	await explore(b,true);assert.deepEqual((await rows(b)).monsters,[]);
	await explore(a,false);
	assert.equal((await rows(a)).monsters[0].id,7);assert.deepEqual((await rows(b)).monsters,[]);assert.deepEqual((await rows()).monsters,[]);
	const attackResult=await action(attack,a,origin.id);assert.equal(attackResult.status,200,JSON.stringify(await attackResult.json()));
	save([]);assert.deepEqual((await rows(a)).monsters,[]);
	const replacement={...origin,id:8,spawned_at:origin.spawned_at+2};save([replacement]);
	assert.equal(isMonsterDiscovered(a.p,replacement),false);assert.deepEqual((await rows(a)).monsters,[]);
	assert.deepEqual((await rows(b)).monsters,[]);assert.equal((await action(spy,a,8)).status,404);
	const config=await call('/api/inbox/research-auto',{action:'start',buildingId:'test-lab',possessionId:b.p.possessions[0].id,sectorX:34,sectorY:11,speedMode:'fast',repeat:false,reservedMissionSlots:0},b.cookie);
	assert.equal(config.status,200,JSON.stringify(await config.json()));
	let foundByAuto=false;
	for(let i=0;i<8;i++){
		game.runResearchSchedulerTick();
		for(const m of b.p.missions.filter(m=>m.researchAutoPassId)){
			if(m.placeArrival.cellKeyPossession===cell)foundByAuto=true;
			m.deathChance=0;m.arrivalAt=Date.now()-3;m.returnAt=Date.now()-1;
		}
		game.runResearchSchedulerTick();
		if(foundByAuto)break;
	}
	assert.ok(foundByAuto);assert.equal((await rows(b)).monsters[0].id,8);
	assert.deepEqual((await rows(a)).monsters,[]);
	fs.writeFileSync(world,'{');assert.throws(()=>recordMonsterDiscovery(a.p,cell,Date.now()));
	game.removeProfile(a.p.id);game.removeProfile(b.p.id);
	console.log('PASS: isolated map, auth, occupied spawn, explored-but-undiscovered, discovery isolation, direct attack/spy, removal, replacement, corrupt snapshot.');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{for(const s of servers){s.closeAllConnections();await new Promise(r=>s.close(r))}process.chdir(root);if(path.dirname(scratch)!==path.resolve(os.tmpdir()) || !path.basename(scratch).startsWith('mygame-fog-'))throw Error('Unexpected temporary directory');fs.rmSync(scratch,{recursive:true,force:true});process.exit(process.exitCode??0)});
