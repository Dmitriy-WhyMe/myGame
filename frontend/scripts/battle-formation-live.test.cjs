// Isolated browser regression. From frontend, first build to the directory below:
// node node_modules/vite/bin/vite.js build --outDir node_modules/.tmp/battle-live-qa
// node scripts/battle-formation-live.test.cjs (CHROME_BIN optional; no game server required)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const WS = require('ws');
const base = path.resolve(__dirname, '../node_modules/.tmp/battle-live-qa');
const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

function prepare() {
  const pid = 900001, originId = 1;
  const origin = { id: originId, title: 'Тестовый замок', cellKey: '1-1-1', active: true,
    mainBuildingLvl: 1, numberOfCells: 63, terrain: 'Forest', type:'Ownership', resources: {}, people:0, buildings:[] };
  localStorage.setItem('mk_profile_v1', JSON.stringify({id: pid, race:'Knights', rating:0, possessions:[origin], availableBuildings:[], exploredCells:[]}));
  const kinds = ['porter','warrior','horseman','archer','flying'];
  function buildings(q) {
    return q.map((n,i) => ({id:'fixture-'+i, buildingId:10+(i%5), level:1, location:'Main', cellPosition:i+1,
      type:'Combat', isConstructing:false, isQueued:false, combatUnits:{unitType:kinds[i%5], stats:{capacity:[200,0,0,0,0][i%5],unitLevel:3,attack:100,defense:10,health:100}, alive:n, total:n+100, trainingInProgress:5}}));
  }
  window.__makeBuildings = buildings;
  window.__army = buildings([1000,120,150,160,70,97]);
  window.__posts = [];
  window.__reads = 0;
  let clock = Date.now();
  function send(data) {
    window.__socket.onmessage?.({data:JSON.stringify({type:'game-update',timestamp:++clock,data:{timestamp:clock,...data}})});
  }
  window.__sendScoped = data => send({profileId:pid,possessionId:originId,...data});
  window.__sendRaw = send;
  window.__setArmy = q => {window.__army = buildings(q); window.__sendScoped({buildings:window.__army});};
  window.WebSocket = class {
    static OPEN=1; static CONNECTING=0; static CLOSED=3;
    constructor(url) {
      this.url=url; this.readyState=0; window.__socket=this;
      setTimeout(()=>{if(this.readyState===0){this.readyState=1;this.onopen?.({});}},10);
    }
    send(raw){const cmd=JSON.parse(raw); if(cmd.type==='get-game-state') {
      window.__reads++; setTimeout(()=>{if(this===window.__socket && this.readyState===1 && !window.__holdSnapshots) window.__sendScoped({buildings:window.__army, missions:[], mainBuildingLvl:1});},5);
    }}
    close(){this.readyState=3;}
  };
  const cell = { innerIndex:5, terrain:'Forest', settlements:[], monsters:[{id:86,region_key:'1-1',cell_key:'1-1-5',level:2,spawned_at:clock}] };
  const map = {meta:{bigWidth:1,bigHeight:1,subCols:9,subRows:7,generatedAt:new Date().toISOString()},map:[{key:'1-1',x:1,y:1,subCells:[cell]}]};
  window.fetch = async (url,options={})=>{
    if(options.method==='POST') { window.__posts.push({url:String(url),body:JSON.parse(options.body)}); return new Response('{"error":"Fixture stopped before dispatch"}',{status:409}); }
    if(String(url).startsWith('/api/inbox/map?')) return new Response(JSON.stringify(map));
    if(String(url)==='/api/inbox/map-exploration')return new Response(JSON.stringify({profileId:pid,exploredCells:[],exploredAtByCell:{}}));
    return new Response('{}');
  };
}

function browserExercise() {
  const q = s=>document.querySelector(s), wait = ms=>new Promise(r=>setTimeout(r,ms));
  const assert = (cond,msg)=>{if(!cond) throw new Error(msg);};
  const until=async(fn,msg)=>{for(let i=0;i<120;i++){if(fn())return;await wait(50);}throw new Error(msg);};
  const numeric = node => Number(node?.innerText.replace(/\s+/g,''));
  const army=()=>q('[aria-label="Состав армии"]');
  const input=i=>army().querySelectorAll('input[type=number]')[i];
  const push=text=>[...document.querySelectorAll('button')].find(el=>el.innerText.trim()===text);
  const troop=type=>army().querySelector('[data-troop-type="'+type+'"]');
  const badge=type=>numeric(troop(type)?.querySelector('[class*="_counter_"] span'));
  const types=['porter','warrior','horseman','archer','flying'];
  const labels=['Носильщики','Воины','Всадники','Лучники','Летающие'];
  const capacity=()=>army().querySelector('span[title] strong')?.innerText.replace(/\s/g,'');
  const assertArmy=async(max,selected,expectedCapacity=selected[0]*200)=>{
    const total=q=>q.reduce((s,n)=>s+n,0);
    await until(()=> max.every((n,i)=>badge(types[i])===n && Number(input(i).max)===n && Number(input(i).value)===selected[i])
      && capacity()===String(expectedCapacity)
      && army().querySelector('header').innerText.replace(/\s/g,'').includes(total(selected)+'/'+total(max)),
      'Wrong army: '+JSON.stringify({expected:max,selected,overlay:types.map(badge),available:types.map((_,i)=>input(i).max),input:types.map((_,i)=>input(i).value)}));
  };
  const setQty=(el,value)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(value));el.dispatchEvent(new Event('input',{bubbles:true}));};
  return (async()=>{
    await until(()=>q('[aria-label="Глобальная карта"]'),'missing map link');
    // The real /game HUD should show the same pursuit cycle as the battle service.
    await until(()=>q('[aria-label="Панель войск"]'),'missing live HUD');
    window.__sendScoped({buildings:window.__army, missions:[], mainBuildingLvl:1});
    const hud=()=>q('[aria-label="Панель войск"]');
    await until(()=>hud().querySelector('[data-troop-type="horseman"]')?.tabIndex===0,'HUD stats missing');
    const pairs={porter:[],warrior:['Лучник','Всадник'],horseman:['Воин','Летающий'],archer:['Летающий','Воин'],flying:['Всадник','Лучник']};
    const icons={Лучник:'archer',Всадник:'cavalry',Воин:'warrior',Летающий:'flying'};
    for(const [type,pair] of Object.entries(pairs)){
      const card=hud().querySelector('[data-troop-type="'+type+'"]');
      card.focus();
      await until(()=>q('[role=tooltip]')?.querySelector('[aria-label^="Грузоподъёмность:"]'),'missing HUD tooltip '+type);
      const tip=q('[role=tooltip]');
      const rows=[...tip.querySelectorAll('[role=img]:has([data-direction])')];
      const stats=[...tip.querySelectorAll('[aria-label="Характеристики"] > [role=img]')];
      const labels=['Атака','Защита','Здоровье','Грузоподъёмность'];
      const expectedStats=[100,10,100,type==='porter'?200:0];
      assert(stats.length===4,'wrong stats row count');
      const bounds=stats.map(row=>row.getBoundingClientRect());
      assert(Math.abs(bounds[0].top-bounds[1].top)<1 && Math.abs(bounds[2].top-bounds[3].top)<1 && bounds[2].top>bounds[0].top,'stats not in 2 x 2 grid');
      assert(Math.abs(bounds[0].left-bounds[2].left)<1 && Math.abs(bounds[1].left-bounds[3].left)<1,'stat columns not aligned');
      const heading=tip.querySelector('[class*="_tooltipHeading_"]');
      const [name,level]=heading.children;
      assert(level.innerText==='3 ур.' && level.getAttribute('aria-label')==='Уровень: 3' && Math.abs(name.getBoundingClientRect().top-level.getBoundingClientRect().top)<8,'title/rank not aligned');

      for(const [i,row] of stats.entries()){
        assert(row.getAttribute('aria-label')===labels[i]+': '+expectedStats[i],'stat value/accessibility changed');
        assert(row.innerText.trim()===String(expectedStats[i]),'unexpected visible label');
        assert(row.querySelector('img')?.getAttribute('src')==='/assets/units/icons/'+['attack','defense','health','capacity'][i]+'.webp','wrong stat icon');
      }

      const unit=Object.keys(icons).find(name=>icons[name]===(type==='horseman'?'cavalry':type));
      assert(rows.length===pair.length,'wrong row count '+type);
      assert(/^\/assets\/units\/[^/]+\.png$/.test(card.querySelector('img')?.getAttribute('src')??''),'main portrait replaced '+type);
      await until(()=>[...tip.querySelectorAll('img')].every(img=>img.complete&&img.naturalWidth>0),'icon failed to decode '+type);
      for(const img of tip.querySelectorAll('img')){
        const canvas=document.createElement('canvas');
        canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;
        const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
        const sample=ctx.getImageData(0,0,1,1).data;
        assert(sample[3]===0,'icon corner not transparent '+img.src);
      }
      for(const [i,row] of rows.entries()){
        const [own,sword,target]=row.querySelectorAll('img');
        assert(own.getAttribute('src')==='/assets/units/icons/'+icons[unit]+'.webp','wrong own icon '+type);
        assert(target.getAttribute('src')==='/assets/units/icons/'+icons[pair[i]]+'.webp','wrong target '+type);
        assert(sword.getAttribute('src')==='/assets/units/icons/sword.webp' && sword.dataset.direction===['right','left'][i],'wrong sword direction');
        assert(row.getAttribute('aria-label')?.includes(unit) && row.getAttribute('aria-label')?.includes(pair[i]),'missing accessible matchup');
        assert(own.getBoundingClientRect().width===38&&target.getBoundingClientRect().width===38,'wrong icon sizing');
      }
      assert(!/Преследует|Преследуют/i.test(tip.innerText),'unexpected visible matchup text');
      card.blur();await until(()=>!q('[role=tooltip]'),'stale HUD tooltip');
    }
    const hoverCard=hud().querySelector('[data-troop-type="archer"]');
    hoverCard.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
    await until(()=>q('[role=tooltip]')?.querySelector('[data-direction="right"]'),'hover tooltip missing');
    hoverCard.dispatchEvent(new MouseEvent('mouseout',{bubbles:true,relatedTarget:document.body}));
    await until(()=>!q('[role=tooltip]'),'hover tooltip did not close');
    q('[aria-label="Глобальная карта"]').click();
    await until(()=>location.pathname==='/globalMap'&&q('[aria-label="Клетка 5, Forest"]'),'map target not found');
    q('[aria-label="Клетка 5, Forest"]').click();
    await until(()=>q('[role=button][aria-label="Атаковать"]'),'radial attack missing');
    q('[role=button][aria-label="Атаковать"]').dispatchEvent(new MouseEvent('click',{bubbles:true}));
    await until(()=>army()?.querySelectorAll('input').length===5,'attack modal not opened');
    await assertArmy([1097,120,150,160,70],[0,0,0,0,0]);
    assert(!/Доступно\s*:/i.test(army().innerText) && !labels.some(t=>army().innerText.includes(t)),'duplicate visible troop labels');
    types.forEach((type,i)=>{
      const card=troop(type),counter=card.querySelector('[class*="_counter_"]'),panel=card.getBoundingClientRect(),r=counter.getBoundingClientRect();
      assert(card.getAttribute('aria-label')?.includes(labels[i]) && input(i).getAttribute('aria-label')?.includes(labels[i]),'missing accessible label '+type);
      assert(r.width>0 && r.left>=panel.left && r.right<=panel.right+1 && r.top>panel.top+panel.height/2 && r.bottom<=panel.bottom+1,'portrait overlay misplaced '+type);
    });
    const toggle=push('Выбрать всех');toggle.click();
    await assertArmy([1097,120,150,160,70],[1097,120,150,160,70]);
    window.__setArmy([20,145,145,215,0,3]);
    await assertArmy([23,145,145,215,0],[23,120,145,160,0]);
    window.__setArmy([160,300,150,270,5,7]);
    await assertArmy([167,300,150,270,5],[23,120,145,160,0]);
    // Guard against accidental selection resurrection after the previous shrink.
    push('Убрать всех').click(); await assertArmy([167,300,150,270,5],[0,0,0,0,0]);
    setQty(input(0),100);await assertArmy([167,300,150,270,5],[100,0,0,0,0]);
    window.__sendScoped({resources:{gold:{count:11}}});await wait(60);
    await assertArmy([167,300,150,270,5],[100,0,0,0,0]);
    const improved=window.__army.map(b=>({...b,combatUnits:{...b.combatUnits,stats:{capacity:b.combatUnits.unitType==='porter'?300:0}}}));
    window.__sendScoped({buildings:improved});
    await assertArmy([167,300,150,270,5],[100,0,0,0,0],30000);
    window.__sendScoped({buildings:improved.map(b=>({...b,combatUnits:{...b.combatUnits,stats:{}}}))});
    await assertArmy([167,300,150,270,5],[100,0,0,0,0],'—');
    window.__sendScoped({buildings:window.__army});
    const foreign = window.__makeBuildings([999,999,999,999,999]);
    for(const frame of [{buildings:foreign},{profileId:1,possessionId:1,buildings:foreign},{profileId:900001,possessionId:2,buildings:foreign}]) {
      window.__sendRaw(frame); await wait(60);
      await assertArmy([167,300,150,270,5],[100,0,0,0,0]);
    }
    window.__sendScoped({buildings:foreign,timestamp:1});await wait(60);
    await assertArmy([167,300,150,270,5],[100,0,0,0,0]);
    window.__sendScoped({buildings:window.__army});await wait(70);
    push('Выбрать всех').click();await assertArmy([167,300,150,270,5],[167,300,150,270,5]);
    window.__setArmy([]);await assertArmy([0,0,0,0,0],[0,0,0,0,0]);
    assert(push('Атаковать').disabled && types.every((_,i)=>input(i).disabled),'empty army actionable');
    window.__setArmy([10,0,6,0,2]);await assertArmy([10,0,6,0,2],[0,0,0,0,0]);
    // Real reconnect in the socket adapter; no snapshot until we release the fixture.
    window.__holdSnapshots=true;
    const oldSocket=window.__socket; oldSocket.readyState=3;
    oldSocket.onclose?.({code:1006,reason:'fixture reconnect',wasClean:false});
    await until(()=>window.__socket!==oldSocket && window.__socket.readyState===1 && army()?.querySelector('input'),'modal did not recover after socket reconnect');
    await until(()=>types.every((t,i)=>!Number.isFinite(badge(t)) && input(i).disabled),'outdated counts actionable on reconnect');
    assert(push('Атаковать').disabled && capacity()==='—','stale army during reconnect');
    window.__sendRaw({profileId:900002,possessionId:1,buildings:foreign});await wait(60);
    assert(types.every((t,i)=>!Number.isFinite(badge(t)) && input(i).disabled),'foreign packet initialized reconnected form');
    window.__holdSnapshots=false;window.__setArmy([10,0,6,0,2]);
    await assertArmy([10,0,6,0,2],[0,0,0,0,0]);
    army().querySelector('[aria-label="Увеличить: Всадники"]').click();await assertArmy([10,0,6,0,2],[0,0,1,0,0]);
    assert(window.__posts.length===0,'changes sent unwanted order');
    push('Атаковать').click();await until(()=>window.__posts.length===1,'missing attack request');
    const req=window.__posts[0];assert(req.url==='/api/inbox/battle/attack'&& req.body.targetMonsterId===86 && req.body.units.horseman===1 && Object.keys(req.body.units).length===1,'invalid mock payload');
    // Re-open to leave a representative, untouched composition for an optional screenshot.
    await until(()=>!push('Отмена').disabled,'mock response did not settle');
    push('Отмена').click();await until(()=>!army(),'modal did not close');
    window.__setArmy([1000,120,150,160,70,97]);
    q('[aria-label="Клетка 5, Forest"]').click();await until(()=>q('[role=button][aria-label="Атаковать"]'),'radial attack missing after reset');
    q('[role=button][aria-label="Атаковать"]').dispatchEvent(new MouseEvent('click',{bubbles:true}));
    await until(()=>army()?.querySelector('input'),'modal not reopened');await assertArmy([1097,120,150,160,70],[0,0,0,0,0]);
    army().scrollIntoView({block:'center',inline:'nearest'});await wait(80);
    return {entry:location.pathname,types:types.length,queries:window.__reads,request:req.body.units,viewport:innerWidth};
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
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mygame-battle-live-'));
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
    if(process.env.PREVIEW_HUD==='1'){
      const preview=await evaluate("(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<100;i++){const card=document.querySelector('[aria-label=\"Панель войск\"] [data-troop-type=\"horseman\"]');if(card?.tabIndex===0){card.focus();await wait(250);return !!document.querySelector('[role=tooltip]')}await wait(50)}return false})()");
      assert(preview.result?.result?.value===true,'HUD preview unavailable');
      const shot=await cdp('Page.captureScreenshot',{format:'png'});
      const destination=path.join(path.dirname(base),'troop-tooltip-'+width+'x'+height+'.png');
      fs.writeFileSync(destination,Buffer.from(shot.result.data,'base64'));
      await evaluate('document.activeElement?.blur()');
      console.log('HUD Preview: '+destination);
    }
    const reply=await evaluate('('+browserExercise.toString()+')()');
    assert(!reply.result?.exceptionDetails && !reply.error,reply.result?.exceptionDetails?.exception?.description||JSON.stringify(reply.error));
    console.log('PASS battle modal:',reply.result.result.value);
    if(process.env.PREVIEW==='1'){
      const shot=await cdp('Page.captureScreenshot',{format:'png'});
      const destination=path.join(path.dirname(base),'battle-live-'+width+'x'+height+'.png');
      fs.writeFileSync(destination,Buffer.from(shot.result.data,'base64'));
      console.log('Preview: '+destination);
    }
  } finally {socket?.close();if(p && p.exitCode===null){const exited=once(p,'exit');p.kill();await exited.catch(()=>{});}
    server.close();
    // Fresh temporary profile created above, never the user's browser profile.
    if(path.dirname(dir)===path.resolve(os.tmpdir()) && path.basename(dir).startsWith('mygame-battle-live-')){
      try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:3,retryDelay:100});}catch{/* Chromium may finish cleanup later. */}
    }
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
