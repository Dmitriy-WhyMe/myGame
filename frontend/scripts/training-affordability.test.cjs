const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/components/modals/BuildingEnter/trainingAffordability.ts');
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  fileName: filename,
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
});
const exportsObject = {};
new Function('exports', compiled.outputText)(exportsObject);
const { getAffordableTrainingCount: max } = exportsObject;
const cost = { gold: 1000, people: 100 };

test('honors whichever of queue, gold, or free population is smallest', () => {
  assert.equal(max(2, cost, 5000, 900), 2);
  assert.equal(max(12, cost, 2999.999, 900), 2);
  assert.equal(max(12, cost, 50000, 299.999), 2);
  assert.equal(max(12, cost, 3000, 300), 3);
  assert.equal(max(12, cost, 1000000, 100000), 12);
  assert.equal(max(12, cost, 999, 10000), 0);
  assert.equal(max(12, cost, 100000, 99), 0);
  assert.equal(max(0, cost, 100000, 10000), 0);
});

test('zero price does not limit count or require its balance', () => {
  assert.equal(max(50, { gold: 0, people: 2 }, undefined, 7.9), 3);
  assert.equal(max(50, { gold: 15, people: 0 }, 44.9, undefined), 2);
  assert.equal(max(50, { gold: 0, people: 0 }, undefined, undefined), 50);
});

test('unknown and invalid positive-price inputs never fabricate affordability', () => {
  for (const invalid of [undefined, NaN, Infinity, -1, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(max(10, cost, invalid, 1000), undefined);
    assert.equal(max(10, cost, 10000, invalid), undefined);
    assert.equal(max(invalid, cost, 10000, 1000), undefined);
  }
  assert.equal(max(1.5, cost, 10000, 1000), undefined);
  assert.equal(max(10, undefined, 10000, 1000), undefined);
  assert.equal(max(10, { gold: 1.5, people: 1 }, 10000, 1000), undefined);
  assert.equal(max(10, { gold: 1, people: -1 }, 10000, 1000), undefined);
});
