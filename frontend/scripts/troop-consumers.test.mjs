// Server-render actual frontend consumers against isolated, synthetic data (no live server calls).
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import path from 'node:path';
import { createRequire } from 'node:module';
import react from '@vitejs/plugin-react';
import { createServer } from 'vite';

globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
// Use real CommonJS React Router exports in the SSR fixture; Vite's Node ESM
// loader does not auto-detect all re-exported names in this package version.
const require = createRequire(import.meta.url);
globalThis.__troopFixtureRouter = require('react-router-dom');
const routerInterop = {
  name:'fixture-router-interop', enforce:'pre',
  resolveId(id) { if(id==='react-router-dom') return '\0fixture-router'; },
  load(id) { if(id==='\0fixture-router') return 'export const useNavigate = globalThis.__troopFixtureRouter.useNavigate; export const MemoryRouter = globalThis.__troopFixtureRouter.MemoryRouter;'; }
};
const vite = await createServer({ configFile:false, plugins:[routerInterop,react()], ssr:{noExternal:['react-router-dom']}, resolve:{alias:{'@':path.resolve('src')}}, appType:'custom', server:{middlewareMode:true, hmr:false, watch:null} });
const render = (component, props) => renderToStaticMarkup(React.createElement(component, props));
const module = async path => (await vite.ssrLoadModule('/src/components/modals/'+path)).default;
try {
  const Formation = await module('BattleFormation/BattleFormation.tsx');
  const formation = render(Formation,{target:{mapCellKey:'34-12-31',targetMonsterId:1,targetPossessionTitle:'Логово'}});
  for (const type of ['porter','warrior','horseman','archer','flying']) {
    assert.match(formation,new RegExp('data-troop-type="'+type+'"'));
  }
  assert.doesNotMatch(formation,/>Доступно:/);
  assert.doesNotMatch(formation,/>Воины<\/span>/);
  assert.match(formation,/aria-label="Уменьшить: Воины"/);
  assert.match(formation,/aria-label="Количество: Воины"/);
  assert.match(formation,/aria-label="Увеличить: Воины"/);
  assert.match(formation,/Атаковать/);
  const Details = await module('Messages/BattleReportDetails.tsx');
  const report = render(Details,{report:{id:'fixture',title:'Победа: Логово',createdAt:Date.now(),text:[
    'Откуда: Тест (34-12-51)','Цель: Логово [1] (34-12-31)','Раундов: 3',
    'Атакующие: воины: 50 (−3), golem: 2 (−1)',
    'Защитники: всадники: 10 (−10)','Добыча: золото: 500'
  ].join('\n')}});
  assert.match(report,/data-troop-type="warrior"/);
  assert.match(report,/data-troop-type="golem"/);
  assert.match(report,/data-troop-type="horseman"/);
  assert.match(report,/Было/); assert.match(report,/Потери/); assert.match(report,/Уцелело/);
  assert.match(report,/−3/); assert.match(report,/47/); assert.match(report,/500/);
  assert.match(report,/golem/); assert.match(report,/Войска игрока Монстры/);

  const UnitOrder = await module('BuildingEnter/UnitOrder.tsx');
  const trainingProps = {profile:null,buildingId:'fixture',maxUnits:100,aliveUnits:32,trainingUnits:4,
    trainingReadyAt:0,unitStateKey:'combatUnits',fields:{alive:'alive',training:'trainingInProgress',nextReadyAt:'nextReadyAt'},
    orderEndpoint:'/not-used',unitTitle:'Воин',imageUrl:'/assets/units/Воин-1-Раса.png',troopType:'warrior',
    stats:{attack:10,defense:5,health:25,capacity:0},trainingCost:{gold:300,people:10}};
  const training = render(UnitOrder,trainingProps);
  assert.match(training,/data-troop-type="warrior"/);
  assert.match(training,/32\/100/); assert.match(training,/Заказать/); assert.match(training,/Атака/); assert.match(training,/Стоимость/);
  const researcher = render(UnitOrder,{...trainingProps,troopType:undefined,unitTitle:'Исследователь',unitStateKey:'researchers'});
  assert.doesNotMatch(researcher,/data-troop-type=/);
  assert.match(researcher,/Исследователь/);

  const SpyReport = await module('SpyMissionFormation/SpyMissionReport.tsx');
  const spyReport = render(SpyReport,{spySuccess:true,report:{targetTitle:'Тест',spiesBefore:10,spiesLost:1,spiesAfter:9,
    shadowGuardsBefore:5,shadowGuardsLost:2,shadowGuardsAfter:3}});
  assert.match(spyReport,/data-troop-type="spy"/);
  assert.match(spyReport,/data-troop-type="shadowGuard"/);
  assert.match(spyReport,/Потеряно/); assert.match(spyReport,/Осталось/);

  const SpyFormation = await module('SpyMissionFormation/SpyMissionFormation.tsx');
  const { MemoryRouter } = globalThis.__troopFixtureRouter;
  const spy = renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(SpyFormation,{
    target:{mapCellKey:'34-12-31',targetPossessionTitle:'Тест',targetProfileId:9,targetPossessionId:1}
  })));
  assert.match(spy,/data-troop-type="spy"/); assert.match(spy,/Макс\./);
  console.log('PASS: shared troop visuals in battle formation, battle report, combat training, and spy screens; researcher remains distinct.');
} finally {
  await vite.close();
}
