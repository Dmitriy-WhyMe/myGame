const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/components/modals/Messages/parseBattleReport.ts');
const content = fs.readFileSync(filename, 'utf8');
const compiled = ts.transpileModule(content, {
  fileName: filename,
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
});
const exportsObject = {};
new Function('exports', compiled.outputText)(exportsObject);
const { parseBattleReport } = exportsObject;
const example = [
  'Откуда: Цитадель (34-11-3)',
  'Цель: Логово [1] (34-11-20)',
  'Раундов: 3',
  'Атакующие: носильщики: 200 (−0), воины: 50 (−3), всадники: 10 (−1)',
  'Защитники: лучники: 20 (−20), летающие: 5 (−5)',
  'Добыча: дерево: 500, руда: 500, золото: 500',
  'Логово зачищено.'
].join('\n');

test('decodes the existing InboxService legacy format and preserves meaningful labels', () => {
  const parsed = parseBattleReport(example);
  assert.equal(parsed.from, 'Цитадель (34-11-3)');
  assert.equal(parsed.target, 'Логово [1] (34-11-20)');
  assert.equal(parsed.rounds, 3);
  assert.deepEqual(parsed.attackers, [
    { type: 'porter', label: 'носильщики', before: 200, losses: 0 },
    { type: 'warrior', label: 'воины', before: 50, losses: 3 },
    { type: 'horseman', label: 'всадники', before: 10, losses: 1 }
  ]);
  assert.deepEqual(parsed.defenders.map(t => t.type), ['archer', 'flying']);
  assert.deepEqual(parsed.loot.map(r => [r.type, r.count]), [['wood',500],['ore',500],['gold',500]]);
  assert.deepEqual(parsed.notes, ['Логово зачищено.']);
});

test('accepts CRLF, alternate minus, unknown types, and empty army/loot', () => {
  const parsed = parseBattleReport([
    'Откуда: A', 'Цель: B', 'Раундов: 0',
    'Атакующие: phantom: 10 (-2), warrior: 1 (–0), __proto__: 1 (−0)',
    'Защитники: нет войск', 'Добыча: crystals: 7'
  ].join('\r\n'));
  assert.deepEqual(parsed.attackers.map(t => t.type), ['phantom', 'warrior', '__proto__']);
  assert.deepEqual(parsed.defenders, []);
  assert.deepEqual(parsed.loot, [{type:'crystals', label:'crystals', count:7}]);
  assert.deepEqual(parseBattleReport(example.replace('дерево: 500, руда: 500, золото: 500','нет')).loot, []);
});

test('a failed mission keeps its original explanation and does not invent rounds', () => {
  const parsed = parseBattleReport('Откуда: A\nЦель: B\nВладение монстров уже уничтожено');
  assert.equal(parsed.rounds, undefined);
  assert.deepEqual(parsed.notes, ['Владение монстров уже уничтожено']);
  assert.deepEqual(parsed.loot, []);
});

test('fails closed on malformed/truncated/duplicate fields, impossible totals and unknown formats', () => {
  for (const malformed of [
    '', 'Посторонний текст', example.replace('−3','−51'), example.replace('−3','???'),
    example.replace('Раундов: 3','Раундов: -1'),
    example.replace('500','9007199254740992'),
    example.replace('золото: 500','золото:'),
    example.replace(/Защитники:.*\n/,''),
    example.concat('\nДобыча: нет')
  ]) assert.equal(parseBattleReport(malformed), null);
});

test('explicit battle kind is parsed only from first canonical metadata line and not shown as a note', () => {
  for (const [kind, label] of [['monster','Монстры'], ['player','Игроки']]) {
    const parsed = parseBattleReport('Тип боя: '+label+'\r\n'+example);
    assert.equal(parsed.kind, kind);
    assert.deepEqual(parsed.notes, parseBattleReport(example).notes);
    assert.deepEqual(parsed.defenders, parseBattleReport(example).defenders);
  }
  assert.equal(parseBattleReport(example).kind, undefined);
  const failed = parseBattleReport('Тип боя: Монстры\nОткуда: A\nЦель: B\nНе удалось.');
  assert.equal(failed.kind, 'monster');
  assert.deepEqual(failed.notes, ['Не удалось.']);
  assert.equal(parseBattleReport(example+'\nТип боя: Игроки').kind, undefined);
});
