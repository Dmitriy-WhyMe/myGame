// Isolated browser regression. From frontend, first build to the directory below:
// node node_modules/vite/bin/vite.js build --outDir node_modules/.tmp/warehouse-ui-qa
// node scripts/warehouse-economy.test.cjs (CHROME_BIN optional; no game server required)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const WS = require('ws');
const base = path.resolve(__dirname, '../node_modules/.tmp/warehouse-ui-qa');
const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function prepare() {
  const pid=900001, possessionId=1;
  const origin={id:1,title:'Тестовый замок',cellKey:'1-1-1',active:true,mainBuildingLvl:5,numberOfCells:63,terrain:'Forest',type:'Ownership',resources:{},people:0,buildings:[]};
  localStorage.setItem('mk_profile_v1',JSON.stringify({id:pid,race:'Knights',rating:0,possessions:[origin],availableBuildings:[],exploredCells:[]}));
  const row=(count,rate)=>({count,productionPerHour:rate,maxCapacity:475000/3,lastUpdated:Date.now()});
  const base=(productionPerHour)=>({buildingId:null,title:'Базовое производство',level:null,productionPerHour});
  const data={profileId:pid,possessionId,resourceProductionBreakdown:{
    gold:[base(400),{buildingId:'g1',title:'Прииск',level:2,productionPerHour:20}],
    wood:[base(82)],ore:[base(60),{buildingId:'o1',title:'Рудник',level:3,productionPerHour:4}]},resources:{gold:row(158333,420),wood:row(569762,82),ore:row(534359,64)},
    people:{totalCount:4313.76,count:4255.76,workersOccupied:50,buildersOccupied:8,maxCapacity:4400,productionPerHour:155},
    warehouseCapacity:475000,storageAllocation:null,mainBuildingLvl:5,buildings:[],missions:[],availableBuildings:[]};
  let stamp=Date.now();window.__posts=[];window.__data=data;window.__mode=200;
  window.__emit=(changes={})=>window.__ws.onmessage?.({data:JSON.stringify({type:'game-update',data:{...data,timestamp:++stamp,...changes}})});
  window.WebSocket=class {
    static OPEN=1;static CONNECTING=0;static CLOSED=3;
    constructor(){this.readyState=0;window.__ws=this;setTimeout(()=>{this.readyState=1;this.onopen?.({});},10);}
    send(s){if(JSON.parse(s).type==='get-game-state')setTimeout(()=>window.__emit(),3);}
    close(){this.readyState=3;}
  };
  window.fetch=async (url,opt={})=>{
    if(url==='/api/inbox/storage-allocation'){
      const v=JSON.parse(opt.body);window.__posts.push({v,headers:opt.headers,credentials:opt.credentials});
      if(window.__mode!==200)return new Response('{}',{status:window.__mode});
      data.storageAllocation=v.allocation;
      for(const k of ['gold','wood','ore'])data.resources[k].maxCapacity=475000*v.allocation[k]/10000;
      return new Response(JSON.stringify({success:true,data:{...data,timestamp:++stamp}}));
    }
    return new Response('{}');
  };
  setInterval(()=>{if(window.__ws?.readyState===1)window.__emit();},600);
}
function browserExercise(){
  const q=s=>document.querySelector(s), wait=ms=>new Promise(r=>setTimeout(r,ms));
  const ok=(v,m)=>{if(!v)throw Error(m);};
  async function until(fn,msg){for(let i=0;i<100;i++){if(fn())return;await wait(35);}throw Error(msg);}
  const panel=()=>q('[aria-label="Экономика владения"]');
  const btn=t=>[...panel().querySelectorAll('button')].find(x=>x.textContent.trim()===t);
  const slider=i=>panel().querySelectorAll('[role=slider]')[i];
  const val=i=>Number(slider(i).getAttribute('aria-valuenow'));
  const norm=t=>t.replace(/\s/g,'');
  const press=async(i,key)=>{slider(i).dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));await wait(5);};
  const configure=async(a,b)=>{await press(0,'Home');await press(1,'Home');for(let i=0;i<b;i++)await press(1,'ArrowRight');for(let i=0;i<a;i++)await press(0,'ArrowRight');};
  return (async()=>{
    await until(()=>decodeURIComponent(q('button[class*="mainClass"] img')?.src??'').includes(' - 5 Уровень'), 'fifth-level castle unavailable');
    const baselineWidth=document.documentElement.scrollWidth;
    q('button[class*="mainClass"]').click();
    await until(()=>q('[role=button][aria-label="Войти"]'),'no radial enter');
    q('[role=button][aria-label="Войти"]').dispatchEvent(new MouseEvent('click',{bubbles:true}));
    await until(()=>panel(),'central economy unavailable: '+document.body.innerText.slice(-400));
    await until(()=>[...document.images].some(i=>i.closest('[class*=ModalEnterBuilding__visual]') && i.naturalWidth>0),'central illustration missing');
    ok(document.body.innerText.includes('Центральное здание [5 ур.]') && [...document.images].some(i=>i.closest('[class*=ModalEnterBuilding__visual]') && decodeURIComponent(i.src).includes(' - 5 Уровень')),'wrong level illustration or title');
    ok(norm(panel().innerText).includes('1262454/475000'),'used stock unexpectedly clamped');
    ok(norm(panel().innerText).includes('4313/4400'),'incorrect housing');
    ok(panel().innerText.includes('420') && panel().innerText.includes('155'),'missing production or growth');
    const before=panel().getBoundingClientRect();
    ok(before.left>=0 && before.right<=innerWidth+1 && panel().scrollWidth<=panel().clientWidth+1,'horizontal overflow');
    const modal=panel().closest('[class*="modalBody"]');ok(modal.scrollWidth<=modal.clientWidth+1 && document.documentElement.scrollWidth<=baselineWidth+1,'modal introduced horizontal scrolling');
    if(innerWidth>=1000)ok(modal.scrollHeight<=modal.clientHeight+1,'desktop requires scrolling: '+modal.scrollHeight+'/'+modal.clientHeight);
    const layout=()=>[modal.parentElement,panel().querySelector('[role=group][aria-label="Распределение склада"]'),panel().querySelector('table'),panel().querySelector('[class*=population]')].map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height];});
    const initial=layout();const stable=(stage)=>{const a=layout();if(innerWidth>=1000){ok(a.every((r,i)=>r.every((v,j)=>Math.abs(v-initial[i][j])<1.1)),stage+' geometry changed '+JSON.stringify([initial,a]));ok(modal.scrollHeight<=modal.clientHeight+1,stage+' desktop clipped');}};
    ok(btn('Применить').disabled,'default mutation enabled');
    ok(!panel().querySelector('input') && !panel().innerText.includes('Рабочие / строители'),'crossed-out controls still present');
    await configure(50,75);
    ok(val(0)===50 && val(1)===75,'share not redistributed');
    ok(norm(panel().innerText).includes('237500'),'no preview');stable('preview');
    window.__emit({profileId:900002,warehouseCapacity:42});window.__emit({possessionId:2,warehouseCapacity:42});
    await wait(35);ok(norm(panel().innerText).includes('1262454/475000'),'foreign scope');
    window.__emit();await wait(35);ok(val(0)===50,'WS clobbered draft');
    btn('Сбросить').click();await wait(35);ok(btn('Применить').disabled && !window.__posts.length,'reset wrote state');stable('reset');
    await press(0,'End');ok(val(0)===val(1),'keyboard boundary could not zero slice');
    await press(0,'Home');await press(1,'End');ok(val(0)===0 && val(1)===100,'100% did not zero other slices');
    await configure(50,50);ok(val(0)===50 && val(1)===50,'zero slices cannot recover');
    await configure(40,60);window.__mode=401;btn('Применить').click();
    await until(()=>panel().innerText.includes('войдите'),'missing session error');stable('error');
    window.__mode=200;btn('Применить').click();await until(()=>panel().innerText.includes('Распределение сохранено'),'apply not acknowledged');stable('saved');
    const last=window.__posts.at(-1);ok(last.v.allocation.gold===4000 && Object.values(last.v.allocation).reduce((a,b)=>a+b,0)===10000 &&
      last.v.possessionId===1 && last.credentials==='include' && last.headers['X-Game-Profile-Id']==='900001','wrong mutation contract');
    if(innerWidth<680)panel().scrollIntoView({block:'start'});await wait(40);
    return {entry:location.pathname,viewport:innerWidth,allocation:last.v.allocation,posts:window.__posts.length};
  })();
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
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mygame-warehouse-'));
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
    for(let i=0;i<150&&!ready;i++){const r=await evaluate('document.readyState==="complete" && !!document.querySelector(\'button[class*="mainClass"]\')');ready=r.result?.result?.value===true;if(!ready)await sleep(50);}
    assert(ready,'initial game screen did not load');
    const reply=await evaluate('('+browserExercise.toString()+')()');
    assert(!reply.result?.exceptionDetails && !reply.error,reply.result?.exceptionDetails?.exception?.description||JSON.stringify(reply.error));
    console.log('PASS warehouse economy:',reply.result.result.value);
    const geometry=()=>evaluate(`(()=>{const pie=document.querySelector('[aria-label="Распределение склада"]'),modal=pie.closest('[class*=modalBody]'),r=pie.getBoundingClientRect();return [r.x,r.y,r.width,r.height,modal.scrollHeight,modal.clientHeight]})()`).then(x=>x.result.result.value);
    const geo=(await evaluate(`(()=>{const h=document.querySelector('[role=slider]');h.scrollIntoView({block:'nearest'});const r=h.getBoundingClientRect(),c=h.parentElement.getBoundingClientRect(),a=Math.PI/2;return {x:r.x+r.width/2,y:r.y+r.height/2,dx:c.x+c.width/2+Math.sin(a)*c.width*.47,dy:c.y+c.height/2-Math.cos(a)*c.height*.47};})()`)).result.result.value;
    const positioned=await geometry();
    await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:geo.x,y:geo.y});
    await cdp('Input.dispatchMouseEvent',{type:'mousePressed',x:geo.x,y:geo.y,button:'left',buttons:1,clickCount:1});
    await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:geo.dx,y:geo.dy,buttons:1,button:'left'});
    const during=await geometry();
    assert(during.every((v,i)=>Math.abs(v-positioned[i])<1.1),'geometry shifted while pointer held '+JSON.stringify([positioned,during]));
    if(process.env.PREVIEW==='1' && width>=1000){
      const shot=await cdp('Page.captureScreenshot',{format:'png'});
      fs.writeFileSync(path.join(path.dirname(base),'warehouse-drag-'+width+'x'+height+'.png'),Buffer.from(shot.result.data,'base64'));
    }
    await cdp('Input.dispatchMouseEvent',{type:'mouseReleased',x:geo.dx,y:geo.dy,button:'left',buttons:0});
    await sleep(75);
    const drag=(await evaluate(`(()=>({gold:document.querySelector('[role=slider]').getAttribute('aria-valuenow'),posts:window.__posts.length}))()`)).result.result.value;
    assert(Math.abs(Number(drag.gold.replace(',','.'))-25)<1 && drag.posts===2,'genuine pointer drag failed or auto-saved: '+JSON.stringify(drag));
    // Real hover of each production value (including the base-only wood case).
    await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});
    for(const [name,title,level,rate] of [['Золото','Прииск','2','20'],['Дерево','Базовое производство','—','82'],['Руда','Рудник','3','4']]){
      await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});await sleep(250);
      const pos=(await evaluate(`(()=>{const e=document.querySelector('[aria-label="Производство в час: ${name}"]');e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)).result.result.value;
      await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',...pos});await sleep(275);
      const table=(await evaluate(`[...document.querySelectorAll('[role=tooltip] tbody tr')].map(tr=>[...tr.cells].map(td=>td.textContent))`)).result.result.value;
      assert(table.some(row=>row[0]===title&&row[1]===level&&row[2]===rate),'wrong production detail '+name+JSON.stringify(table));
    }
    await evaluate(`window.__data.resourceProductionBreakdown.ore[1].level=4;window.__data.resourceProductionBreakdown.ore[1].productionPerHour=8;window.__data.resources.ore.productionPerHour=68;window.__emit()`);
    await sleep(75);
    assert((await evaluate(`[...document.querySelectorAll('[role=tooltip] tbody tr')].some(tr=>tr.cells[0].textContent==="Рудник"&&tr.cells[1].textContent==="4"&&tr.cells[2].textContent==="8")`)).result.result.value,'open production tooltip stale');
    await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});await sleep(250);
    await evaluate(`[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Сбросить').click()`);
    if(width>=1000)await evaluate("document.querySelector('[class*=modalBody]').scrollTop=0");

    if(process.env.PREVIEW==='1'){
      const shot=await cdp('Page.captureScreenshot',{format:'png'});
      const destination=path.join(path.dirname(base),'warehouse-economy-'+width+'x'+height+'.png');
      fs.writeFileSync(destination,Buffer.from(shot.result.data,'base64'));
      console.log('Preview: '+destination);
    }
    // Header tooltip uses the same server-confirmed per-resource limits as the central panel.
    const expected=(await evaluate(`(async()=>{const panel=document.querySelector('[aria-label="Экономика владения"]');
      const wait=ms=>new Promise(r=>setTimeout(r,ms));
      const press=async(i,key)=>{panel.querySelectorAll('[role=slider]')[i].dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true}));await wait(5);};
      await press(0,'Home');await press(1,'Home');for(let k=0;k<50;k++)await press(1,'ArrowRight');await press(0,'End');
      const apply=[...panel.querySelectorAll('button')].find(x=>x.textContent.trim()==='Применить');apply.click();
      for(let i=0;i<80 && !panel.innerText.includes('Распределение сохранено');i++)await wait(35);
      if(!panel.innerText.includes('Распределение сохранено'))throw Error('zero share failed to save');
      const limits=[...panel.querySelectorAll('tbody tr')].map(tr=>Number(tr.lastElementChild.textContent.replace(/\\s/g,'')));
      [...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='ОК').click();
      await wait(700);
      return limits;
    })()`)).result?.result?.value;
    assert.deepEqual(expected,[237500,0,237500],'confirmed modal limits incorrect');
    const hover=async(name)=>{
      const pos=(await evaluate(`(()=>{const el=[...document.querySelectorAll('header [class*=resourceLabel]')].find(x=>x.textContent.trim()===${JSON.stringify(name)});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`)).result.result.value;
      await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',...pos});
      await sleep(70);
      return (await evaluate(`document.querySelector('[role=tooltip]')?.innerText`)).result.result.value;
    };
    for(const [i,name] of ['Золото','Дерево','Камень'].entries()){
      const tooltip=await hover(name);
      assert(tooltip?.includes('Вместимость склада: '+expected[i]),'wrong tooltip for '+name+': '+tooltip);
    }
    const zeroClass=(await evaluate(`[...document.querySelectorAll('header [class*=resourceLabel]')].find(x=>x.textContent==='Дерево').parentElement.querySelector('strong').className`)).result.result.value;
    assert(zeroClass.includes('error'),'nonzero stock in zero capacity is not marked overflow');
    await evaluate(`window.__data.resources.ore.maxCapacity=0;window.__data.resources.wood.maxCapacity=237500;window.__emit()`);
    await sleep(100);
    const liveTooltip=(await evaluate(`document.querySelector('[role=tooltip]')?.innerText`)).result.result.value;
    assert(liveTooltip?.includes('Вместимость склада: 0'),'open tooltip not updated on live socket: '+liveTooltip);
    console.log('PASS warehouse HUD actual limits, zero and live hover');
  } finally {socket?.close();if(p && p.exitCode===null){const exited=once(p,'exit');p.kill();await exited.catch(()=>{});}
    server.close();
    // Fresh temporary profile created above, never the user's browser profile.
    if(path.dirname(dir)===path.resolve(os.tmpdir()) && path.basename(dir).startsWith('mygame-warehouse-')){
      try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch{/* Chromium may finish cleanup later. */}
    }
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});

