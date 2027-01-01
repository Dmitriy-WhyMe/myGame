// Isolated browser regression. From frontend, first build to the directory below:
// node node_modules/vite/bin/vite.js build --outDir node_modules/.tmp/reports-delete-ui
// node scripts/report-deletion.test.cjs (CHROME_BIN optional; no game server required)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const WS = require('ws');
const base = path.resolve(__dirname, '../node_modules/.tmp/reports-delete-ui');
const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function prepare() {
  const origin={id:1,title:'Тестовый замок',cellKey:'1-1-1',active:true,mainBuildingLvl:1,numberOfCells:63,terrain:'Forest',type:'Ownership',resources:{},people:0,buildings:[]};
  localStorage.setItem('mk_profile_v1',JSON.stringify({id:900001,race:'Knights',rating:0,possessions:[origin],availableBuildings:[],exploredCells:[]}));
  window.WebSocket=class {static OPEN=1;static CONNECTING=0;static CLOSED=3;
    constructor(url){this.url=url;this.readyState=0;setTimeout(()=>{this.readyState=1;this.onopen?.({});},20);}
    send(){} close(){this.readyState=3;}
  };
  const make=(i,title)=>({id:'00000000-0000-4000-8000-'+String(i).padStart(12,'0'),title,text:'Результат тестовой миссии',createdAt:1700000000000+i*1000});
  window.__make=make;
  window.__feed={research:[make(3,'Исследователь погиб · 34-12-13'),make(2,'Ячейка исследована · 34-12-12'),make(1,'Обнаружено владение монстров · 34-12-1')],battle:[make(5,'Победа: первый'),make(4,'Поражение: второй')]};
  window.__feed.research[2].text="\u042f\u0447\u0435\u0439\u043a\u0430: 34-12-1\n\u041e\u0442\u043a\u0443\u0434\u0430: 34-12-51\n\u041c\u0435\u0441\u0442\u043d\u043e\u0441\u0442\u044c: \u041b\u0435\u0441\n\u041b\u043e\u0433\u043e\u0432\u043e \u00b7 \u0443\u0440\u043e\u0432\u0435\u043d\u044c 3";
  window.__calls=[];
  window.fetch=async (url,options={})=>{
    const endpoint=new URL(String(url),location.origin);
    const route=endpoint.pathname.match(/^\/api\/inbox\/reports\/(battle|research)(\/delete)?$/);
    if(!route)return new Response('{}');
    const [,category,deletion]=route;
    if(options.credentials!=='include')throw Error('missing credentials');
    if(!deletion){
      const filter=endpoint.searchParams.get(category==='research'?'level':'type');
      window.__queries=(window.__queries||[]).concat([{category,filter}]);
      if(window.__failGet){const status=window.__failGet;window.__failGet=0;return new Response('{}',{status});}
      const isFound=r=>r.title.startsWith("\u041e\u0431\u043d\u0430\u0440\u0443\u0436\u0435\u043d\u043e \u0432\u043b\u0430\u0434\u0435\u043d\u0438\u0435 \u043c\u043e\u043d\u0441\u0442\u0440\u043e\u0432 \u00b7 ");
      const levelOf=r=>isFound(r)?Number(r.text.match(/\u0443\u0440\u043e\u0432\u0435\u043d\u044c (\d+)$/)?.[1])||null:null;
      const allRows=window.__feed[category];
      const levels=[...new Set(allRows.map(levelOf).filter(Boolean))].sort((a,b)=>a-b);
      const battleKind=r=>{
        if(r.text.startsWith("\u0422\u0438\u043f \u0431\u043e\u044f: \u041c\u043e\u043d\u0441\u0442\u0440\u044b\n"))return 'monster';
        if(r.text.startsWith("\u0422\u0438\u043f \u0431\u043e\u044f: \u0418\u0433\u0440\u043e\u043a\u0438\n"))return 'player';
        if(r.text.includes("\u0426\u0435\u043b\u044c: \u041b\u043e\u0433\u043e\u0432\u043e ["))return 'monster';
        if(r.text.includes("\u0426\u0435\u043b\u044c: "))return 'player';
      };
      const matched=category==='battle' && filter?allRows.filter(r=>battleKind(r)===filter):
        filter==='found'?allRows.filter(isFound):filter?allRows.filter(r=>levelOf(r)===Number(filter)):allRows;
      const snapshot=JSON.stringify({reports:matched.slice(0,200),...(category==='research'&&!window.__legacy?{levels,filter}:category==='battle'&&filter&&!window.__legacyBattle?{filter}:{})});
      if(window.__holdGet){window.__holdGet=false;await new Promise(r=>window.__releaseGet=r);}
      return new Response(snapshot);
    }
    const body=JSON.parse(options.body);window.__calls.push({category,body,method:options.method});
    if(options.method!=='POST'||Object.keys(body).length!==1)throw Error('invalid mutation');
    if(window.__fail){const status=window.__fail;window.__fail=0;return new Response('{}',{status});}
    if(window.__holdPost){window.__holdPost=false;await new Promise(r=>window.__releasePost=r);}
    const before=window.__feed[category];
    window.__feed[category]=body.all===true?[]:before.filter(r=>!body.ids.includes(r.id));
    return new Response(JSON.stringify({reports:window.__feed[category].slice(0,200),deleted:before.length-window.__feed[category].length}));
  };
}

async function browserExercise() {
  const q=s=>document.querySelector(s),wait=ms=>new Promise(r=>setTimeout(r,ms)),tick=()=>wait(25);
  const check=(v,m)=>{if(!v)throw Error(m);};
  const until=async(fn,msg)=>{for(let i=0;i<120;i++){if(fn())return;await wait(30);}throw Error(msg);};
  const panel=()=>q('[role=tabpanel]:not([hidden])');
  const buttons=()=>[...panel().querySelectorAll('button')],btn=t=>buttons().find(e=>e.textContent===t);
  const selected=()=>buttons().find(b=>b.textContent.trim().startsWith('Удалить выбранные')),all=()=>btn('Удалить все');
  const boxes=()=>[...panel().querySelectorAll('input[type=checkbox]')],summaries=()=>[...panel().querySelectorAll('summary')];
  const click=async(el)=>{check(el,'missing click target');el.click();await tick();};
  const tab=async(t,n)=>{await click(q('#inbox-tab-'+t));await until(()=>boxes().length===n,'missing rows '+t);};
  const rightSide=()=>boxes().forEach((box,i)=>{
    const checkbox=box.getBoundingClientRect(),summary=summaries()[i].getBoundingClientRect();
    check(checkbox.left >= summary.right && checkbox.right <= innerWidth && checkbox.top >= summary.top && checkbox.top < summary.bottom, 'checkbox is not aligned on the right');
    check(!box.closest('summary'),'checkbox nested in summary');
  });
  const refresh=async()=>{document.dispatchEvent(new Event('visibilitychange'));await tick();};
  await click(q('[aria-label="Сообщения"]')); check(q('#inbox-tab-chats')?.getAttribute('aria-selected')==='true','wrong default tab');
  window.__legacy=true;
  await tab('research',3);rightSide();check(summaries()[2].textContent.includes("\u041e\u0431\u043d\u0430\u0440\u0443\u0436\u0435\u043d\u043e \u0432\u043b\u0430\u0434\u0435\u043d\u0438\u0435 \u043c\u043e\u043d\u0441\u0442\u0440\u043e\u0432 [3 \u0443\u0440.] \u00b7 34-12-1") && boxes()[2].getAttribute('aria-label').includes("\u041e\u0431\u043d\u0430\u0440\u0443\u0436\u0435\u043d\u043e \u0432\u043b\u0430\u0434\u0435\u043d\u0438\u0435 \u043c\u043e\u043d\u0441\u0442\u0440\u043e\u0432 [3 \u0443\u0440.] \u00b7 34-12-1"),'research level absent from summary or accessible label');check(!summaries()[0].textContent.includes('[3') && !summaries()[1].textContent.includes('[3'),'incorrectly decorated unrelated report');check(selected().disabled,'selection enabled before check');
  await click(summaries()[0]);check(panel().querySelector('details').open,'row did not open');
  await click(boxes()[1]);await click(boxes()[2]);
  check(panel().querySelector('details').open && panel().querySelectorAll('details[open]').length===1,'checkbox changed accordion');
  await click(selected());check(btn('Удалить') && window.__calls.length===0,'mutation before confirm');
  await click(btn('Отмена'));check(boxes()[1].checked && boxes()[2].checked && !window.__calls.length,'cancel changed data');
  window.__holdGet=true;await refresh();await until(()=>!!window.__releaseGet,'could not hold poll');
  await click(selected());window.__holdPost=true;await click(btn('Удалить'));
  check(btn('Удаление…').disabled && boxes().every(e=>e.disabled),'controls enabled during delete');
  window.__releasePost();await until(()=>boxes().length===1,'selected reports not removed');
  window.__releaseGet();await tick();
  check(boxes().length===1 && summaries()[0].textContent.includes('34-12-13'),'late GET resurrected reports');
  const first=window.__calls[0];check(first.category==='research'&&first.method==='POST'&&JSON.stringify(first.body)===JSON.stringify({ids:[window.__make(2,'').id,window.__make(1,'').id]}),'wrong selected payload');
  window.__feed.research.unshift(window.__make(6,'Новый отчёт'));await refresh();await until(()=>boxes().length===2,'new report not polled');
  await click(boxes()[0]);await tab('battle',2);rightSide();check(selected().disabled,'selection crossed tab');
  await click(all());check(panel().textContent.includes('всю историю вкладки «Боевые отчёты»'),'ambiguous full deletion');
  await click(btn('Отмена'));check(window.__calls.length===1,'cancelled all deleted');
  for(let i=10;i<215;i++)window.__feed.battle.push(window.__make(i,'Архив'));
  await click(all());await click(btn('Удалить'));await until(()=>panel().textContent.includes('Боевых отчётов пока нет'),'bulk delete failed');
  check(window.__calls[1].category==='battle' && JSON.stringify(window.__calls[1].body)==='{"all":true}' && window.__feed.battle.length===0 && window.__feed.research.length===2,'all was scoped incorrectly');
  await tab('research',2);check(selected().disabled,'stale selection on revisit');
  await click(boxes()[0]);await click(selected());window.__fail=503;await click(btn('Удалить'));
  await until(()=>q('[role=alert]') && selected(),'failed deletion not reported');
  check(boxes().length===2 && boxes()[0].checked,'failed deletion silently altered rows');
  await click(selected());await click(btn('Удалить'));await until(()=>boxes().length===1,'retry failed');
  await click(all());window.__fail=401;await click(btn('Удалить'));
  await until(()=>panel().textContent.includes('Выйти и войти снова') && !boxes().length,'authentication failure did not hide reports');
  await tab('battle',0);window.__legacy=false;await tab('research',1);
  window.__feed.research.push({...window.__make(7,"\u041e\u0431\u043d\u0430\u0440\u0443\u0436\u0435\u043d\u043e \u0432\u043b\u0430\u0434\u0435\u043d\u0438\u0435 \u043c\u043e\u043d\u0441\u0442\u0440\u043e\u0432 \u00b7 34-12-9"),text:"\u042f\u0447\u0435\u0439\u043a\u0430: 34-12-9\n\u041e\u0442\u043a\u0443\u0434\u0430: 34-12-51\n\u041c\u0435\u0441\u0442\u043d\u043e\u0441\u0442\u044c: \u041b\u0435\u0441\n\u041b\u043e\u0433\u043e\u0432\u043e"}, {...window.__make(8,"\u041e\u0431\u043d\u0430\u0440\u0443\u0436\u0435\u043d\u043e \u0432\u043b\u0430\u0434\u0435\u043d\u0438\u0435 \u043c\u043e\u043d\u0441\u0442\u0440\u043e\u0432 \u00b7 34-12-1"),text:window.__make(8,'').text});
  window.__feed.research.unshift({...window.__make(9,"\u041e\u0431\u043d\u0430\u0440\u0443\u0436\u0435\u043d\u043e \u0432\u043b\u0430\u0434\u0435\u043d\u0438\u0435 \u043c\u043e\u043d\u0441\u0442\u0440\u043e\u0432 \u00b7 34-12-1"),text:"\u042f\u0447\u0435\u0439\u043a\u0430: 34-12-1\n\u041e\u0442\u043a\u0443\u0434\u0430: 34-12-51\n\u041c\u0435\u0441\u0442\u043d\u043e\u0441\u0442\u044c: \u041b\u0435\u0441\n\u041b\u043e\u0433\u043e\u0432\u043e \u00b7 \u0443\u0440\u043e\u0432\u0435\u043d\u044c 3"});
  await refresh();await until(()=>boxes().length===4,'preview history unavailable');rightSide();
  check(summaries()[0].textContent.includes("\u041e\u0431\u043d\u0430\u0440\u0443\u0436\u0435\u043d\u043e \u0432\u043b\u0430\u0434\u0435\u043d\u0438\u0435 \u043c\u043e\u043d\u0441\u0442\u0440\u043e\u0432 [3 \u0443\u0440.] \u00b7 34-12-1"),'discovery level missing from new arrival');
  check(summaries()[2].textContent.includes("\u041e\u0431\u043d\u0430\u0440\u0443\u0436\u0435\u043d\u043e \u0432\u043b\u0430\u0434\u0435\u043d\u0438\u0435 \u043c\u043e\u043d\u0441\u0442\u0440\u043e\u0432 \u00b7 34-12-9") && summaries()[3].textContent.includes("\u041e\u0431\u043d\u0430\u0440\u0443\u0436\u0435\u043d\u043e \u0432\u043b\u0430\u0434\u0435\u043d\u0438\u0435 \u043c\u043e\u043d\u0441\u0442\u0440\u043e\u0432 \u00b7 34-12-1"),'legacy discoveries should preserve original titles');
  const levelSelect=()=>panel().querySelector('select');
  const choose=async(value,count)=>{
    const el=levelSelect();check(el,'filter absent');el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));
    await until(()=>levelSelect()?.value===value && boxes().length===count && !panel().querySelector('[role=status]'),'wrong filtered rows '+value);
  };
  check(levelSelect().value==='','default filter');
  // More than 200 newer reports, plus older level 7 discovery.
  const source=window.__feed.research[0];
  window.__feed.research.push({...source,id:window.__make(950,'').id,title:source.title.replace('34-12-1','34-12-7'),text:source.text.replace('34-12-1','34-12-7').replace(/3$/,'7')});
  for(let i=100;i<310;i++)window.__feed.research.unshift(window.__make(i,'filler'));
  await refresh();await until(()=>boxes().length===200 && [...levelSelect().options].some(o=>o.value==='7'),'dynamic level missing');
  await click(boxes()[0]);await choose('7',1);check(selected().disabled && all().disabled,'filter failed to clear selection or protect all');
  check(summaries()[0].textContent.includes('[7 '),'old report filtered after limit');
  await choose('found',4);check(all().disabled,'all not protected on found');
  await choose('4',0);check(levelSelect() && panel().textContent.includes("\u041d\u0435\u0442 \u043e\u0442\u0447\u0451\u0442\u043e\u0432 \u043f\u043e \u0432\u044b\u0431\u0440\u0430\u043d\u043d\u043e\u043c\u0443 \u0444\u0438\u043b\u044c\u0442\u0440\u0443"), 'no-match state missing');
  await choose('3',1);
  window.__holdGet=true;await refresh();await until(()=>!!window.__releaseGet,'could not hold old filtered poll');
  await choose('7',1);window.__releaseGet();await tick();check(summaries()[0].textContent.includes('[7 '),'stale poll crossed filter');
  await choose('3',1);await click(boxes()[0]);await click(selected());
  // Mutation returns unfiltered rows; post-delete filter refresh fails.
  window.__failGet=503;await click(btn("\u0423\u0434\u0430\u043b\u0438\u0442\u044c"));
  await until(()=>panel().querySelector('[role=alert]') && levelSelect(),'post-delete refresh error missing');
  check(boxes().length===0 && !window.__feed.research.some(r=>r.id===source.id),'confirmed delete misrepresented');
  check(!panel().querySelector('[class*="deleteError"]'),'confirmed deletion reported as failure');
  await refresh();await until(()=>panel().textContent.includes("\u041d\u0435\u0442 \u043e\u0442\u0447\u0451\u0442\u043e\u0432 \u043f\u043e \u0432\u044b\u0431\u0440\u0430\u043d\u043d\u043e\u043c\u0443 \u0444\u0438\u043b\u044c\u0442\u0440\u0443"), 'retry failed');
  window.__feed.research.unshift({...source,id:window.__make(951,'').id});
  await refresh();await until(()=>boxes().length===1,'new matching report absent');
  await choose('found',4);await choose('7',1);await choose('3',1);
  window.__legacy=true;
  const legacy=levelSelect();legacy.value='found';legacy.dispatchEvent(new Event('change',{bubbles:true}));
  await until(()=>panel().querySelector('[role=alert]') && levelSelect()?.value==='found','legacy filtered response accepted without metadata');
  check(boxes().length===0,'legacy filter response revealed mismatching rows');
  window.__legacy=false;
  await refresh();await until(()=>boxes().length===4,'new service recovery failed');
  await choose('3',1);
  await click(boxes()[0]);
  const makeBattle=(id,kind,target,title)=>{
    const text=[kind?"\u0422\u0438\u043f \u0431\u043e\u044f: "+kind:null,"\u041e\u0442\u043a\u0443\u0434\u0430: \u0422\u0435\u0441\u0442 (1-1-2)","\u0426\u0435\u043b\u044c: "+target,"\u0420\u0430\u0443\u043d\u0434\u043e\u0432: 1","\u0410\u0442\u0430\u043a\u0443\u044e\u0449\u0438\u0435: warrior: 1 (-0)","\u0417\u0430\u0449\u0438\u0442\u043d\u0438\u043a\u0438: warrior: 1 (-1)","\u0414\u043e\u0431\u044b\u0447\u0430: \u043d\u0435\u0442"].filter(Boolean).join('\n');
    return {...window.__make(id,title),text};
  };
  const explicitP=makeBattle(1001,"\u0418\u0433\u0440\u043e\u043a\u0438","\u041b\u043e\u0433\u043e\u0432\u043e [1] (1-1-3)","\u041f\u043e\u0431\u0435\u0434\u0430: \u041b\u043e\u0433\u043e\u0432\u043e [1]");
  const explicitM=makeBattle(1002,"\u041c\u043e\u043d\u0441\u0442\u0440\u044b","\u0422\u0451\u043c\u043d\u0430\u044f \u043f\u0435\u0449\u0435\u0440\u0430 (1-1-4)","\u041f\u043e\u0431\u0435\u0434\u0430: \u0422\u0451\u043c\u043d\u0430\u044f \u043f\u0435\u0449\u0435\u0440\u0430");
  const legacyP=makeBattle(1003,null,"\u0418\u0433\u0440\u043e\u043a (1-1-5)","\u041f\u043e\u0431\u0435\u0434\u0430: \u0418\u0433\u0440\u043e\u043a");
  const legacyM=makeBattle(1004,null,"\u041b\u043e\u0433\u043e\u0432\u043e [2] (1-1-6)","\u041f\u043e\u0431\u0435\u0434\u0430: \u041b\u043e\u0433\u043e\u0432\u043e [2]");
  window.__feed.battle=[explicitP,explicitM,legacyP,legacyM];
  await tab('battle',4);
  check(levelSelect().value==='' && [...levelSelect().options].map(o=>o.value).join(',')===',monster,player','battle filter options');
  await choose('player',2);check(all().disabled && selected().disabled,'battle deletion safeguards');
  await click(summaries()[0]);
  check(!panel().textContent.includes("\u0422\u0438\u043f \u0431\u043e\u044f: \u0418\u0433\u0440\u043e\u043a\u0438") && !panel().textContent.includes("\u0412\u043e\u0439\u0441\u043a\u0430 \u0438\u0433\u0440\u043e\u043a\u0430 \u041c\u043e\u043d\u0441\u0442\u0440\u044b"), 'explicit player marker leaked or wrong label');
  await click(summaries()[0]);
  await choose('monster',2);
  await click(summaries()[0]);check(panel().textContent.includes("\u0412\u043e\u0439\u0441\u043a\u0430 \u0438\u0433\u0440\u043e\u043a\u0430 \u041c\u043e\u043d\u0441\u0442\u0440\u044b") && !panel().textContent.includes("\u0422\u0438\u043f \u0431\u043e\u044f: \u041c\u043e\u043d\u0441\u0442\u0440\u044b"), 'explicit monster label absent or metadata leaked');
  await click(summaries()[0]);rightSide();
  window.__holdGet=true;await refresh();await until(()=>!!window.__releaseGet,'could not hold old battle filter poll');
  await choose('player',2);window.__releaseGet();await tick();check(summaries()[0].textContent.includes("\u041b\u043e\u0433\u043e\u0432\u043e [1]"), 'stale battle filter crossed');
  await click(boxes()[0]);await click(selected());await click(btn("\u0423\u0434\u0430\u043b\u0438\u0442\u044c"));
  await until(()=>levelSelect()?.value==='player' && boxes().length===1 && selected().disabled,'filtered battle deletion/refetch failed');
  check(window.__feed.battle.length===3 && summaries()[0].textContent.includes("\u0418\u0433\u0440\u043e\u043a"), 'wrong explicit battle deleted or unfiltered rows appeared');
  check(window.__calls.at(-1).category==='battle' && JSON.stringify(window.__calls.at(-1).body)===JSON.stringify({ids:[explicitP.id]}),'wrong filtered battle mutation');
  window.__legacyBattle=true;
  const old=levelSelect();old.value='monster';old.dispatchEvent(new Event('change',{bubbles:true}));
  await until(()=>panel().querySelector('[role=alert]') && levelSelect()?.value==='monster','battle legacy filter accepted without metadata');
  check(boxes().length===0,'battle legacy response exposed rows');
  window.__legacyBattle=false;
  await refresh();await until(()=>boxes().length===2,'battle service did not recover');
  window.__failGet=503;
  const unavailable=levelSelect();unavailable.value='player';unavailable.dispatchEvent(new Event('change',{bubbles:true}));
  await until(()=>panel().querySelector('[role=alert]') && levelSelect()?.value==='player','battle 503 not displayed');
  await refresh();await until(()=>boxes().length===1,'battle 503 retry failed');
  await tab('research',200);
  check(levelSelect().value==='' && [...levelSelect().options].some(o=>o.value==='7'),'battle filter leaked into research');
  await tab('battle',3);await choose('monster',2);await click(boxes()[0]);
  return {checked:'battle type filtering + explicit/legacy side labels + deletion/refetch + 503, server level filtering, older-than-200, stale filter read, filtered delete refresh, legacy recovery, right-side checkbox and historical discovery levels, selected/all cancel/confirm, separate categories, refresh race, new reports, pending controls, 503 retry, 401',width:innerWidth};
}
async function main() {
  const server=http.createServer((req,res)=>{
    const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
    if(pathname==='/game') {res.setHeader('content-type','text/html; charset=utf-8');return res.end(html.replace('<head>','<head><script>('+prepare.toString()+')()</script>'));}
    if(!pathname.startsWith('/assets/')){res.writeHead(404);return res.end();}
    const file=path.resolve(base,'.'+pathname);if(!file.startsWith(base+path.sep)||!fs.existsSync(file)){res.writeHead(404);return res.end();}
    res.setHeader('content-type',({'.js':'text/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mygame-reports-delete-'));
  let p,socket;
  try {
    server.listen(0,'127.0.0.1');await once(server,'listening');
    const url='http://127.0.0.1:'+server.address().port+'/game';
    const chrome=process.env.CHROME_BIN || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
    assert(fs.existsSync(chrome),'Set CHROME_BIN to an installed Chromium/Chrome binary');
    p=spawn(chrome,['--headless=new','--disable-gpu','--disable-background-networking','--no-first-run','--disable-sync',
      '--remote-debugging-port=0','--user-data-dir='+dir,'--window-size='+(process.env.SIZE||'1433,1098'),url],{windowsHide:true,stdio:'ignore'});
    const portFile=path.join(dir,'DevToolsActivePort');
    for(let i=0;i<160&&!fs.existsSync(portFile);i++)await sleep(50);
    const port=fs.readFileSync(portFile,'utf8').trim().split(/\r?\n/)[0];
    const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
    socket=new WS(tabs.find(t=>t.url===url).webSocketDebuggerUrl);await once(socket,'open');
    let id=0;
    const cdp=async(method,params={})=>{
      const result=once(socket,'message');socket.send(JSON.stringify({id:++id,method,params}));
      return JSON.parse((await result)[0].toString());
    };
    const evaluate=expression=>cdp('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
    const [width,height]=(process.env.SIZE||'1433,1098').split(',').map(Number);
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    // Chrome exposes the tab CDP endpoint before its first real document is committed.
    let ready=false;
    for(let i=0;i<150&&!ready;i++){const r=await evaluate('document.readyState==="complete" && !!document.querySelector(\'[aria-label="Глобальная карта"]\')');ready=r.result?.result?.value===true;if(!ready)await sleep(50);}
    assert(ready,'initial game screen did not load');

    // Exercise trusted browser keyboard input against the real native select before synthetic test.
    const realValue=async expr=>(await evaluate(expr)).result?.result?.value;
    const waitFor=async(fn,msg)=>{for(let i=0;i<80;i++){if(await fn())return;await sleep(50);}throw Error(msg);};
    const mouseClick=async selector=>{
      const xy=await realValue('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');if(!e)return;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()');
      assert(xy,'missing pointer target '+selector);
      await cdp('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...xy});
      await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...xy});
    };
    const key=async(name,code)=>{
      await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:name,code:name,windowsVirtualKeyCode:code,nativeVirtualKeyCode:code});
      await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:name,code:name,windowsVirtualKeyCode:code,nativeVirtualKeyCode:code});
    };
    await mouseClick('[aria-label="Сообщения"]');
    await mouseClick('#inbox-tab-research');
    await waitFor(()=>realValue('!!document.querySelector("[role=tabpanel]:not([hidden]) select") && document.querySelectorAll("[role=tabpanel]:not([hidden]) summary").length===3'),'initial native filter unavailable');
    await realValue('document.querySelector("[role=tabpanel]:not([hidden]) select").focus();true');
    await key('ArrowDown',40);
    await key('Enter',13);
    await waitFor(()=>realValue('document.querySelector("[role=tabpanel]:not([hidden]) select")?.value==="found" && window.__queries.at(-1)?.filter==="found"'),'trusted keyboard selection failed (research)');
    await waitFor(()=>realValue('document.querySelectorAll("[role=tabpanel]:not([hidden]) summary").length===1'),'found filter results not rendered');
    // Filter changes remount the scoped feed; explicitly focus the new select before next selection.
    await realValue('document.querySelector("[role=tabpanel]:not([hidden]) select").focus();true');
    await key('Home',36);await key('Enter',13);
    await waitFor(()=>realValue('document.querySelector("[role=tabpanel]:not([hidden]) select")?.value==="" && document.querySelectorAll("[role=tabpanel]:not([hidden]) summary").length===3'),'trusted keyboard clear failed');
    await mouseClick('#inbox-tab-battle');
    await waitFor(()=>realValue('document.querySelectorAll("[role=tabpanel]:not([hidden]) summary").length===2'),'battle initial unavailable');
    await realValue('document.querySelector("[role=tabpanel]:not([hidden]) select").focus();true');
    await key('ArrowDown',40);await key('Enter',13);
    await waitFor(()=>realValue('document.querySelector("[role=tabpanel]:not([hidden]) select")?.value==="monster" && window.__queries.at(-1)?.filter==="monster"'),'trusted keyboard selection failed (battle)');
    assert.equal(await realValue('document.querySelectorAll("[role=tabpanel]:not([hidden]) summary").length'),0);
    console.log('PASS trusted pointer/keyboard filter actions');
    await cdp('Page.reload',{ignoreCache:true});
    await waitFor(()=>realValue('document.readyState==="complete" && !!document.querySelector('+JSON.stringify('[aria-label="Глобальная карта"]')+')'),'reload unavailable');
    const reply=await evaluate('('+browserExercise.toString()+')()');
    assert(!reply.result?.exceptionDetails && !reply.error,reply.result?.exceptionDetails?.exception?.description||JSON.stringify(reply.error));
    console.log('PASS report deletion:',reply.result.result.value);
    if(process.env.PREVIEW==='1'){
      const shot=await cdp('Page.captureScreenshot',{format:'png'});
      const destination=path.join(path.dirname(base),'reports-delete-'+width+'x'+height+'.png');
      fs.writeFileSync(destination,Buffer.from(shot.result.data,'base64'));
      console.log('Preview: '+destination);
    }
  } finally {socket?.close();if(p && p.exitCode===null){const exited=once(p,'exit');p.kill();await exited.catch(()=>{});}
    server.close();
    // Fresh temporary profile created above, never the user's browser profile.
    if(path.dirname(dir)===path.resolve(os.tmpdir()) && path.basename(dir).startsWith('mygame-reports-delete-')){
      try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch{/* Chromium may finish cleanup later. */}
    }
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
