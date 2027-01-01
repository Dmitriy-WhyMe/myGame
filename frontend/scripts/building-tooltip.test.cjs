// Isolated browser regression. From frontend, first build to the directory below:
// node node_modules/vite/bin/vite.js build --outDir node_modules/.tmp/building-tooltip-qa
// node scripts/building-tooltip.test.cjs (CHROME_BIN optional; no game server required)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const WS = require('ws');
const base = path.resolve(__dirname, '../node_modules/.tmp/building-tooltip-qa');
const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function prepare() {
  const pid=900001,possessionId=1;
  localStorage.setItem('mk_profile_v1',JSON.stringify({id:pid,race:'Knights',rating:0,possessions:[{id:1,title:'Тестовый замок',cellKey:'1-1-1',active:true,mainBuildingLvl:5,numberOfCells:63,terrain:'Forest',type:'Ownership',resources:{},people:0,buildings:[]}],availableBuildings:[],exploredCells:[]}));
  const resource=(count,productionPerHour)=>( {count,productionPerHour,maxCapacity:10000,lastUpdated:Date.now()} );
  const cat=(id,title,type,imageUrl,extra={})=>({id,title,type,imageUrl,buildingLocation:'All',maxLevel:5,levels:[{level:1,upgradeTimeSec:30,constructionCost:{gold:1},...extra},{level:2,upgradeTimeSec:30,constructionCost:{gold:1},...extra},{level:3,upgradeTimeSec:30,constructionCost:{gold:1},...extra}]});
  const catalog=[
    cat(1,'Торговая лавка','Extraction','/assets/buildings/Extraction/Золотая лавка-1-Раса.webp'),
    cat(2,'Лесопилка','Extraction','/assets/buildings/Extraction/Лесопилка-1-Раса.webp'),
    cat(3,'Рудник','Extraction','/assets/buildings/Extraction/Каменоломня-1-Раса.webp'),
    cat(4,'Лаборатория','Extraction','/assets/buildings/Extraction/Лаборатория-1-Раса.webp'),
    cat(5,'Склад','Municipal','/assets/buildings/Municipal/Склад-1-Раса.png'),
    cat(6,'Жилище','Municipal','/assets/buildings/Municipal/Жилище-1-Раса.png'),
    cat(7,'Исследовательский корпус','Special','/assets/buildings/Special/Исследователи-1-Раса.png',{numberResearchers:5}),
    cat(10,'Лагерь носильщиков','Combat','/assets/buildings/Combat/Лагерь-носильщиков-1-Раса.png'),
  ];
  const b=(id,buildingId,cellPosition,type,extra={})=>({id,buildingId,cellPosition,type,location:'Main',level:2,isConstructing:false,isQueued:false,isNew:false,...extra});
  const now=Date.now();
  const data={profileId:pid,possessionId,mainBuildingLvl:5,availableBuildings:catalog,missions:[],
    resources:{gold:resource(100,420),wood:resource(100,82),ore:resource(100,64)},
    people:{totalCount:100,count:90,workersOccupied:10,buildersOccupied:0,maxCapacity:500,productionPerHour:10},
    buildings:[b('main_building',0,0,'Main',{level:5}),b('gold',1,5,'Extraction'),b('wood',2,1,'Extraction',{location:'Township'}),b('ore',3,6,'Extraction'),
      b('lab',4,7,'Extraction'),b('storage',5,8,'Municipal'),b('home',6,9,'Municipal'),b('research',7,10,'Special',{researchers:{aliveResearchers:2,totalResearchers:2,trainingInProgress:3,nextReadyAt:now+30000}}),
      b('porter',10,11,'Combat',{combatUnits:{unitType:'porter',alive:60,total:70,trainingInProgress:10,nextReadyAt:now+60000}}),
      b('building-new',5,12,'Municipal',{level:1,isNew:true,isConstructing:true,constructionEndTime:now+60000})],
    buildingTooltipStats:{main_building:{warehouseCapacity:200000,accommodatesPeople:500,populationGrowth:5},
      gold:{resource:'gold',productionPerHour:21.75,numberOfWorkers:15},wood:{resource:'wood',productionPerHour:34.5},ore:{resource:'ore',productionPerHour:17},
      lab:{sciencePerHour:8.25},storage:{warehouseCapacity:117000},home:{accommodatesPeople:120,populationGrowth:7.5},
      research:{trainingReadyAt:now+90000},porter:{trainingReadyAt:now+120000}}};
  let stamp=Date.now();window.__data=data;window.__emit=(changes={})=>window.__ws.onmessage?.({data:JSON.stringify({type:'game-update',data:{...data,timestamp:++stamp,...changes}})});
  window.WebSocket=class {static OPEN=1;static CONNECTING=0;static CLOSED=3;
    constructor(){this.readyState=0;window.__ws=this;setTimeout(()=>{this.readyState=1;this.onopen?.({});},10);}
    send(s){if(JSON.parse(s).type==='get-game-state')setTimeout(()=>window.__emit(),3);}
    close(){this.readyState=3;}
  };
  window.fetch=async()=>new Response('{}');setInterval(()=>{if(window.__ws?.readyState===1)window.__emit();},600);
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
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mygame-building-tooltip-'));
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
    const hover=async(name,index=0)=>{
      const pos=(await evaluate(`(()=>{const e=document.querySelectorAll('button[aria-label="${name}"]')[${index}];if(!e)return null;e.scrollIntoView({block:'nearest',inline:'nearest'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`)).result?.result?.value;
      assert(pos,'missing building '+name);
      await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});await sleep(35);
      await cdp('Input.dispatchMouseEvent',{type:'mouseMoved',...pos});await sleep(80);
      const tip=(await evaluate(`(()=>{const t=document.querySelector('[role=tooltip] [aria-label^="Характеристики:"]');if(!t)return null;const r=t.parentElement.getBoundingClientRect();return {text:t.innerText,inside:r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1};})()`)).result?.result?.value;
      if(!tip){ // Keyboard focus is also supported by the native building button.
        await evaluate(`document.querySelectorAll('button[aria-label="${name}"]')[${index}].focus()`);await sleep(70);
        return (await evaluate(`document.querySelector('[aria-label^="Характеристики:"]')?.innerText`)).result?.result?.value;
      }
      assert(tip.inside,'tooltip outside viewport');return tip.text;
    };
    for(let i=0;i<100;i++){if((await evaluate("!!document.querySelector('button[aria-label=\"Лагерь носильщиков\"]')")).result?.result?.value)break;await sleep(50);}
    const cases=[['Центральное здание','200 000','500','5 ур.'],['Торговая лавка','21,75','15','2 ур.'],['Лесопилка','34,5'],['Рудник','17'],['Лаборатория','8,25'],['Склад','117 000'],['Жилище','120','7,5'],['Исследовательский корпус','2 / 5','Заказано','Будут готовы'],['Лагерь носильщиков','10','Будут готовы']];
    for(const [name,...parts] of cases){
      let tip=await hover(name);
      if(name==='Склад'&&!tip?.includes('117'))tip=await hover(name,1);
      const norm=t=>t?.replace(/\s+/g,' ');
      assert(parts.every(p=>norm(tip)?.includes(p)),'wrong tooltip '+name+': '+tip);
      if(name==='Лагерь носильщиков')assert(!tip.includes('В наличии'),'combat camp shows redundant alive count');
      if(name==='Исследовательский корпус')assert(tip.includes('В наличии'),'special building alive/capacity missing');
      await evaluate("document.activeElement?.blur()");
    }
    let next=await hover('Склад',1);
    if(!next?.includes('Строительство'))next=await hover('Склад',0);
    assert(next?.includes('Строительство')&&!next.includes('117'),'new building got fake stats: '+next);
    let tip=await hover('Торговая лавка');
    await evaluate("window.__data.buildingTooltipStats.gold.productionPerHour=55.25;window.__emit()");
    await sleep(100);
    tip=(await evaluate("document.querySelector('[aria-label^=Характеристики]')?.innerText")).result?.result?.value;
    assert(tip?.includes('55,25'),'live tooltip stale '+tip);
    if(process.env.PREVIEW==='1'){
      const shot=await cdp('Page.captureScreenshot',{format:'png'});
      const destination=path.join(path.dirname(base),'building-tooltip-'+width+'x'+height+'.png');
      fs.writeFileSync(destination,Buffer.from(shot.result.data,'base64'));
      console.log('Preview: '+destination);
    }
    await evaluate("document.querySelector('button[aria-label=\"Торговая лавка\"]').click()");await sleep(90);
    assert((await evaluate("!!document.querySelector('[role=button][aria-label=\"Войти\"]')&&!document.querySelector('[aria-label^=Характеристики]')")).result?.result?.value,'radial click broken or tooltip overlaps menu');
    console.log('PASS building hover, township, ownership snapshot, queue, live update, radial interaction',width,height);
  } finally {socket?.close();if(p && p.exitCode===null){const exited=once(p,'exit');p.kill();await exited.catch(()=>{});}
    server.close();
    // Fresh temporary profile created above, never the user's browser profile.
    if(path.dirname(dir)===path.resolve(os.tmpdir()) && path.basename(dir).startsWith('mygame-building-tooltip-')){
      try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch{/* Chromium may finish cleanup later. */}
    }
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});


