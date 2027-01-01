const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/components/modals/Messages/reportSideLabels.ts');
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  fileName: filename,
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
});
const exportsObject = {};
new Function('exports', compiled.outputText)(exportsObject);
const { getReportSideLabels } = exportsObject;
const report = (from, target) => ({from, target, attackers:[],defenders:[],loot:[],notes:[]});
test('recognizes the attacker as the report owner against a monster lair even with no current cells', () => {
  const x = getReportSideLabels(report('test1 (34-12-51)', 'Логово [1] (34-12-31)'), []);
  assert.deepEqual(x.attackers,{text:'Ваши войска из владения test1 (34-12-51)',own:true});
  assert.deepEqual(x.defenders,{text:'Войска игрока Монстры из владения Логово [1] (34-12-31)',own:false});
});
test('identifies either player side only by exact known coordinates, preserving names', () => {
  const r = report('Новая Цитадель (34-12-51)','Старый Город [34-12-31]');
  assert.deepEqual(getReportSideLabels(r,['34-12-31']),{
    attackers:{text:'Войска из владения Новая Цитадель (34-12-51)',own:false},
    defenders:{text:'Ваши войска из владения Старый Город [34-12-31]',own:true}
  });
  assert.equal(getReportSideLabels(r,['34-12-51']).attackers.own,true);
  assert.equal(getReportSideLabels(r,['34-12-5']).attackers.own,false);
});
test('ambiguous ownership and missing or malformed locations remain neutral', () => {
  const r = report('test1 (34-12-51)','test2 (34-12-31)');
  const both = getReportSideLabels(r,['34-12-51','34-12-31']);
  assert(!both.attackers.own && !both.defenders.own);
  const same = getReportSideLabels(report('test1 (34-12-51)','Логово [1] (34-12-51)'),['34-12-51']);
  assert(!same.attackers.own && !same.defenders.own && !same.defenders.text.includes('Монстры'));
  assert.deepEqual(getReportSideLabels(report(undefined,'Логово [1]'),[]),{
    attackers:{text:'Атакующие',own:false},defenders:{text:'Защитники',own:false}
  });
  const ownNamedLair = getReportSideLabels(report('Player (34-12-51)','Логово [1] (34-12-31)'),['34-12-31']);
  assert(!ownNamedLair.attackers.own && ownNamedLair.defenders.own && !ownNamedLair.defenders.text.includes('Монстры'));
});

test('explicit player disables lair-name heuristic; explicit monsters honor ownership safety', () => {
  const lairNamedPlayer={...report('Player (34-12-51)','Логово [1] (34-12-31)'),kind:'player'};
  const p=getReportSideLabels(lairNamedPlayer,[]);
  assert(!p.attackers.own && !p.defenders.own && !p.defenders.text.includes('Монстры'));
  const m={...report('Player (34-12-51)','Чужое имя (34-12-31)'),kind:'monster'};
  const x=getReportSideLabels(m,[]);
  assert(x.attackers.own && x.defenders.text.includes('Монстры'));
  const own=getReportSideLabels(m,['34-12-31']);
  assert(!own.attackers.own && own.defenders.own && !own.defenders.text.includes('Монстры'));
});
