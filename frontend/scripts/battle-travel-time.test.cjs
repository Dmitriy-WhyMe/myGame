const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/components/modals/BattleFormation/battleTravelTime.ts');
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  fileName: filename,
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
});
const exportsObject = {};
new Function('exports', compiled.outputText)(exportsObject);
const { getBattleTravelTime } = exportsObject;
const now = 1760000000000;
test('uses minimum one step and the four actual server speeds, fast fallback, round trips', () => {
  for (const [speed, seconds] of [['slow',120],['normal',60],['fast',40],['veryFast',30],['unknown',40],[undefined,40]]) {
    assert.deepEqual(getBattleTravelTime('34-12-51','34-12-51',speed,now), {
      outboundSeconds:seconds,returnSeconds:seconds,totalSeconds:seconds*2,
      arrivalAt:now+seconds*1000,returnAt:now+seconds*2000
    });
  }
});
test('Manhattan distance spans sector boundaries on both axes', () => {
  assert.equal(getBattleTravelTime('1-1-9','2-1-1','veryFast',now).outboundSeconds,30);
  assert.equal(getBattleTravelTime('1-1-55','1-2-1','veryFast',now).outboundSeconds,30);
  assert.equal(getBattleTravelTime('1-1-1','2-2-1','veryFast',now).outboundSeconds,480);
  assert.equal(getBattleTravelTime('1-1-1','1-1-11','veryFast',now).outboundSeconds,60);
});
test('rounds each leg exactly once after applying server multiplier, independent of target category', () => {
  const pvp = getBattleTravelTime('1-1-1','1-1-2','fast',now,0.333);
  const monster = getBattleTravelTime('1-1-1','1-1-2','fast',now,0.333);
  assert.deepEqual(pvp,monster);
  assert.equal(pvp.outboundSeconds,27);
  assert.equal(pvp.totalSeconds,54);
  assert.equal(pvp.returnAt,now+54000);
});
test('no fabricated ETA for absent or invalid coordinates or override', () => {
  for (const key of [undefined,'','1-1','0-1-1','1-1-0','1-1-64','71-1-1','1-21-1','1-1-1-2','1.2-1-1','a-1-1']) {
    assert.equal(getBattleTravelTime(key,'1-1-1','fast',now),null);
    assert.equal(getBattleTravelTime('1-1-1',key,'fast',now),null);
  }
  for(const mult of [0,-1,Infinity,NaN]) assert.equal(getBattleTravelTime('1-1-1','1-1-2','fast',now,mult),null);
  assert.equal(getBattleTravelTime('1-1-1','1-1-2','fast',NaN),null);
});
