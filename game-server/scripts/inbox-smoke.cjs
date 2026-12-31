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
	const child = spawn(path.join(services, 'target/debug', exe), [], {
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
		{key:'34-11',x:34,y:11,subCells:[1,8,35,60].map(innerIndex=>({innerIndex,terrain:'Forest',cellsCount:32}))}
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
			troops:{warrior:1,porter:0,horseman:0,archer:0,flying:0}}]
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
	const game = app.app.locals.gameService, attacker = game.getProfile(a.profile.id);
	const loc = p => ({idProfile:String(p.id), titlePossession:p.possessions[0].title,
		typePossession:'Ownership', cellKeyPossession:p.possessions[0].cellKey});
	// Seed a dispatched army at its return deadline, skipping wall-clock travel.
	const now=Date.now();
	attacker.missions.push({target:'Battle', timeMultiplier:1,baseGetThereTimeSec:5,baseReturnTimeSec:5,
		timeRemaining:'0', getThereTime:'5',returnTime:'5',startedAt:now-11000,arrivalAt:now-6000,
		returnAt:now-1000,arrivalResolved:false,battleTarget:{profileId:b.profile.id,possessionId:1},
		battleUnits:{warrior:3},battleOrigins:{},exitLocation:loc(a.profile),placeArrival:loc(b.profile)});
	assert.equal((await http('/api/game/state?profileId='+a.profile.id)).status,200);
	for(let i=0;i<60 && attacker.missions.length;i++) await delay(50);
	assert.equal(attacker.missions.length,0); // Return finished even while reports service was down.
	assert.equal(attacker.pendingInboxReports?.length,1);
	assert.equal(JSON.parse(fs.readFileSync(path.join(data,'profiles.json'))).profiles.find(p=>p.id===attacker.id).pendingInboxReports.length,1);
	assert.equal((await http(inbox)).status,401);
	assert.equal((await http(inbox,undefined,a.cookie)).status,503);
	process.env.INBOX_SERVICE_URL = await rust('inbox-service','INBOX_SERVICE_PORT');
	const list = async (cookie, url=inbox) => {const r=await http(url,undefined,cookie);assert.equal(r.status,200);return (await r.json()).reports;};
	const ar=await list(a.cookie), br=await list(b.cookie);
	assert.equal(ar.length,1); assert.match(ar[0].title,/Победа/); assert.match(ar[0].text,/воины: 3/);
	assert.equal(br.length,1); assert.match(br[0].title,/Поражение/); assert.equal((await list(a.cookie)).length,1);
	assert.deepEqual(await list(c.cookie,inbox+'?profileId='+a.profile.id),[]);
	assert.equal(attacker.pendingInboxReports.length,0);
	const monsterTime=Date.now();
	attacker.missions.push({target:'Battle', timeMultiplier:1,baseGetThereTimeSec:5,baseReturnTimeSec:5,
		timeRemaining:'0', getThereTime:'5',returnTime:'5',startedAt:monsterTime-11000,arrivalAt:monsterTime-6000,
		returnAt:monsterTime-1000,arrivalResolved:false,battleTarget:{monsterId:1},
		battleUnits:{warrior:100},battleOrigins:{},exitLocation:loc(a.profile),
		placeArrival:{idProfile:'',titlePossession:'Логово',typePossession:'Monster',cellKeyPossession:'34-11-63'}});
	assert.equal((await http('/api/game/state?profileId='+a.profile.id)).status,200);
	for(let i=0;i<60 && attacker.missions.length;i++) await delay(50);
	assert.equal(attacker.missions.length,0);
	const monsterReport = (await list(a.cookie)).find(r=>r.title.includes('Логово'));
	assert.match(monsterReport.title,/Победа/); assert.match(monsterReport.text,/Добыча/);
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
