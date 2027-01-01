const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');
const filename = path.resolve(__dirname, '../src/components/modals/Messages/researchReportTitle.ts');
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  fileName: filename,
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
});
const exportsObject = {};
new Function('exports', compiled.outputText)(exportsObject);
const { getResearchReportTitle } = exportsObject;
const example = {
  title: 'Обнаружено владение монстров · 34-12-1',
  text: 'Ячейка: 34-12-1\nОткуда: 34-12-51\nМестность: Лес\nЛогово [3] · уровень 3'
};

test('displays the saved level, not the level embedded in the possession name', () => {
  assert.equal(getResearchReportTitle(example), 'Обнаружено владение монстров [3 ур.] · 34-12-1');
  assert.equal(getResearchReportTitle({ ...example, text: example.text.replace('уровень 3', 'уровень 12') }),
    'Обнаружено владение монстров [12 ур.] · 34-12-1');
  assert.equal(getResearchReportTitle({ ...example, text: example.text.replace('Местность: Лес\n', '').replace(/\n/g, '\r\n') }),
    'Обнаружено владение монстров [3 ур.] · 34-12-1');
});

test('keeps already formatted and unrelated titles unchanged', () => {
  for (const title of [
    'Обнаружено владение монстров [3 ур.] · 34-12-1',
    'Исследователь погиб · 34-12-1', 'Ячейка исследована · 34-12-1',
    'Победа: Логово [3]', 'Неизвестный отчёт'
  ]) {
    assert.equal(getResearchReportTitle({ ...example, title }), title);
  }
});

test('keeps original title when legacy data lacks explicit level or details are malformed', () => {
  for (const text of [
    '', example.text.split(' · уровень ')[0],
    example.text.replace('уровень 3', 'уровень 0'),
    example.text.replace('уровень 3', 'уровень -1'),
    example.text.replace('уровень 3', 'уровень 1.5'),
    example.text.replace('уровень 3', 'уровень 9007199254740992'),
    example.text.replace('уровень 3', 'уровень ?'),
    example.text.replace('Ячейка: 34-12-1', 'Ячейка: 34-12-2'),
    example.text.replace('Логово [3]', 'Откуда: 34-12-51'),
    example.text.replace('Логово [3]', 'Исследование не завершено.'),
    example.text.replace('Логово [3]', 'Владений монстров не обнаружено.'),
    example.text.replace('Логово [3]', 'Логово [3] · уровень 9'),
    example.text + '\nДругое владение · уровень 9',
    'Логово [3] · уровень 3'
  ]) {
    assert.equal(getResearchReportTitle({ ...example, text }), example.title);
  }
});
