// Isolated arrival processing + real Rust inbox. No live saves or ports.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { randomUUID } = require('node:crypto'), { once } = require('node:events');
const { spawn } = require('node:child_process'), ts = require('typescript');
const root = path.resolve(__dirname, '..');
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'mygame-arrival-dedup-'));
const runtime = path.join(scratch, 'runtime'), data = path.join(runtime, 'data');
const world = path.join(scratch, 'monsters.json');
const target = '34-12-9', origin = '34-12-51';
let child;

function compile(dir, dest) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const from = path.join(dir, entry.name), to = path.join(dest, entry.name);
        if (entry.isDirectory()) compile(from, to);
        else if (entry.name.endsWith('.ts') && !entry.name.endsWith('.d.ts')) {
            fs.writeFileSync(to.replace(/\.ts$/, '.js'), ts.transpileModule(fs.readFileSync(from, 'utf8'), {
                compilerOptions: { esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
            }).outputText);
        }
    }
}

async function run() {
    compile(path.join(root, 'src'), runtime);
    fs.mkdirSync(data, { recursive: true });
    for (const entry of ['units.json', 'scienceTree.json']) fs.copyFileSync(path.join(root, 'src', 'data', entry), path.join(data, entry));
    fs.writeFileSync(path.join(data, 'profiles.json'), JSON.stringify({ profiles: [] }));
    Object.assign(process.env, {
        MONSTER_SERVICE_ENABLED: 'true', MONSTER_STATE_FILE: world,
        INBOX_KEY_FILE: path.join(scratch, 'inbox.key'), INBOX_DATA_DIR: path.join(scratch, 'mailboxes'),
        INBOX_SERVICE_URL: 'http://127.0.0.1:0', NODE_PATH: path.join(root, 'node_modules')
    });
    require('module')._initPaths();
    process.chdir(scratch);
    const { ProfileService } = require(path.join(runtime, 'services/ProfileService'));
    const { currentMonsterCells, isMonsterDiscovered, recordMonsterDiscovery } = require(path.join(runtime, 'services/MonsterDiscovery'));
    const { flushReports, deferResearchDelivery, commitResearchDelivery } = require(path.join(runtime, 'services/InboxService'));
    const { loadProfilesStrict, upsertProfile, upsertProfileStrict } = require(path.join(runtime, 'storage/profiles.store'));
    const service = new ProfileService(), now = 1700000000000;
    const base = { id: 2, spawned_at: now / 1000 - 20, cell_key: target, region_key: '34-12', level: 2 };
    const setWorld = monsters => fs.writeFileSync(world, JSON.stringify({ monsters }));
    const config = () => ({ buildingId: 'lab', possessionId: 1, sectorX: 34, sectorY: 12, speedMode: 'fast', active: true,
        repeat: false, reservedMissionSlots: 0, nextCell: 10, completed: 0, passId: 'pass' });
    function profile(id) {
        return { id, inboxId: randomUUID(), missions: [], possessions: [{ id: 1, cellKey: origin,
            buildings: [{ id: 'lab', buildingId: 7, level: 3, researchers: { aliveResearchers: 3 } }] }],
            autoResearch: [config()], pendingInboxReports: [] };
    }
    function mission(time, deathChance = 0) {
        return { researchId: randomUUID(), target: 'CellResearch', deathChance, startedAt: time - 1000,
            arrivalAt: time, returnAt: time + 1000, returnTime: '1', timeRemaining: '1',
            exitLocation: { cellKeyPossession: origin }, placeArrival: { cellKeyPossession: target, typePossession: 'Forest' },
            researchOrigin: { buildingId: 'lab', possessionId: 1 }, researchAutoPassId: 'pass' };
    }
    const advance = (p, time) => service.processResearchEvents({ profile: p }, time);
    const add = (p, ...m) => p.missions.push(...m);
    const titles = p => p.pendingInboxReports.map(r => r.title.split(' · ')[0]);
    const FOUND = 'Обнаружено владение монстров', KNOWN = 'Владение монстров уже известно';
    const EMPTY = 'Ячейка исследована', DEAD = 'Исследователь погиб';
    assert.throws(() => currentMonsterCells(true));
    assert.equal(currentMonsterCells().size, 0);
    setWorld([base]);
    let a = profile(1), b = profile(2);
    const first = mission(now), second = mission(now);
    add(a, first, second);
    assert(advance(a, now));
    assert.deepEqual(titles(a), [FOUND, KNOWN]);
    assert.equal(a.monsterDiscoveries[target], '2:' + base.spawned_at);
    assert.equal(a.autoResearch[0].completed, 2);
    assert.equal(a.exploredAtByCell[target], now);
    assert(a.missions.every(m => m.arrivalResolved));
    assert.equal(advance(a, now), false);
    assert.deepEqual(titles(a), [FOUND, KNOWN]); // Replay did not duplicate.
    assert(advance(a, now + 1000));
    assert.equal(a.missions.length, 0);
    assert.equal(a.possessions[0].buildings[0].researchers.aliveResearchers, 3);

    add(b, mission(now, 100));
    assert(advance(b, now));
    assert.deepEqual(titles(b), [DEAD]);
    assert(!b.pendingInboxReports[0].text.includes('уровень'));
    assert.equal(b.monsterDiscoveries, undefined);
    assert.equal(b.exploredAtByCell, undefined);
    assert.equal(b.possessions[0].buildings[0].researchers.aliveResearchers, 2);
    add(b, mission(now + 1000));
    assert(advance(b, now + 1000));
    assert.deepEqual(titles(b), [DEAD, FOUND]); // The first discovery is per owner.
    assert(isMonsterDiscovered(b, base));

    // Same ID but a different generation, then same spawn timestamp but a new ID.
    const newer = { ...base, spawned_at: now / 1000 + 2, level: 3 };
    setWorld([newer]);
    add(a, mission(now + 2000));
    assert(advance(a, now + 2000));
    assert.equal(titles(a).at(-1), FOUND);
    assert(isMonsterDiscovered(a, newer));
    assert(!isMonsterDiscovered(b, newer));
    // An out-of-order retry must not erase a later, valid discovery.
    assert.equal(recordMonsterDiscovery(a, target, now), undefined);
    assert(isMonsterDiscovered(a, newer));
    const newerId = { ...newer, id: 3, level: 4 };
    setWorld([newerId]);
    add(a, mission(now + 3000));
    assert(advance(a, now + 3000));
    assert.equal(titles(a).at(-1), FOUND);
    assert(isMonsterDiscovered(a, newerId));

    // Snapshot corruption retains the same rolled outcome and retries.
    const retry = mission(now + 4000);
    add(a, retry);
    const reportCount = a.pendingInboxReports.length;
    fs.writeFileSync(world, '{');
    assert(advance(a, now + 4000));
    assert.equal(retry.researchOutcome, 'success');
    assert(!retry.arrivalResolved);
    assert.equal(a.pendingInboxReports.length, reportCount);
    assert.equal(a.monsterDiscoveries[target], newerId.id + ':' + newerId.spawned_at);
    const retryAt = retry.researchRetryAt;
    setWorld([newerId]);
    assert(advance(a, retryAt));
    assert.equal(titles(a).at(-1), KNOWN);
    assert.equal(a.pendingInboxReports.length, reportCount + 1);
    assert.equal(a.exploredAtByCell[target], retryAt);
    assert.equal(retry.researchRetryAt, undefined);

    // Removal remains empty (not a repeat find) and clears the obsolete identity.
    setWorld([]);
    add(a, mission(retryAt + 1000));
    assert(advance(a, retryAt + 1000));
    assert.equal(titles(a).at(-1), EMPTY);
    assert.equal(a.monsterDiscoveries[target], undefined);
    assert.equal(a.autoResearch[0].completed, 6);

    // Persist and deliver via the normal outbox; the Rust found and level
    // filters include genuinely new discoveries only.
    upsertProfile(a); upsertProfile(b);
    const exe = process.env.RESEARCH_TEST_INBOX_BIN || path.join(root, '../services/target/debug', 'inbox-service' + (process.platform === 'win32' ? '.exe' : ''));
    child = spawn(exe, [], { cwd: scratch, env: { ...process.env, INBOX_SERVICE_PORT: '0' }, windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] });
    const [stdout] = await once(child.stdout, 'data');
    const port = String(stdout).match(/127\.0\.0\.1:(\d+)/)?.[1];
    assert(port);
    process.env.INBOX_SERVICE_URL = 'http://127.0.0.1:' + port;
    // Uncommitted outbox stays pending and invisible until durable profile save.
    const saved = a.pendingInboxReports.slice();
    deferResearchDelivery(a, new Set());
    await flushReports(a, () => true);
    assert.equal(a.pendingInboxReports.length, saved.length);
    upsertProfileStrict(a); commitResearchDelivery(a);
    await flushReports(a, () => true);
    await flushReports(b, () => true);
    const list = async (p, query = '') => {
        const response = await fetch(process.env.INBOX_SERVICE_URL + '/mailboxes/' + p.inboxId + '/research-reports' + query,
            { headers: { 'x-inbox-key': fs.readFileSync(process.env.INBOX_KEY_FILE, 'utf8').trim() } });
        assert.equal(response.status, 200);
        return response.json();
    };
    assert.equal((await list(a)).reports.length, 6);
    const found = await list(a, '?level=found');
    assert.equal(found.reports.length, 3);
    assert.deepEqual(found.levels, [2, 3, 4]);
    assert.equal((await list(a, '?level=4')).reports.length, 1);
    assert.equal((await list(b, '?level=found')).reports.length, 1);
    // Duplicate outbox delivery after already committed report does not reappear.
    a = loadProfilesStrict().profiles.find(p => p.id === a.id);
    a.pendingInboxReports = saved;
    await flushReports(a, () => true);
    assert.equal((await list(a)).reports.length, 6);
    assert.equal((await list(a, '?level=found')).reports.length, 3);
    console.log('PASS arrival dedup, exact generations and owner scope, progress/return/death/retry, durable outbox and Rust report filters.');
}

run().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
    if (child && child.exitCode === null) { const closed = once(child, 'exit'); child.kill(); await closed; }
    process.chdir(root);
    if (path.dirname(scratch) !== path.resolve(os.tmpdir()) || !path.basename(scratch).startsWith('mygame-arrival-dedup-')) throw Error('Unexpected temporary directory');
    fs.rmSync(scratch, { recursive: true, force: true });
});
