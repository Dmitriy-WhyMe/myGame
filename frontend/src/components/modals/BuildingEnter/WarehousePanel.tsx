import { useState, type PointerEvent } from 'react';
import Tooltip from '@/components/ui/Tooltip/Tooltip';
import { Users, Warehouse } from 'lucide-react';
import gold from '@/assets/uiComponent/icons/gold.png';
import wood from '@/assets/uiComponent/icons/wood.png';
import ore from '@/assets/uiComponent/icons/stone.png';
import { useWarehouseEconomy } from './useWarehouseEconomy';
import { resources, thirds, previewLimits, type Allocation } from './warehouseEconomy';
import s from './WarehousePanel.module.sass';

const meta = {
  gold: {title:'Золото',img:gold,color:'#eab443'}, wood:{title:'Дерево',img:wood,color:'#a46c40'},
  ore: {title:'Руда',img:ore,color:'#81919b'},
};
const fmt = new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
const n = (v:number)=>fmt.format(Math.floor(v));
const pct = (v:number)=>fmt.format(v/100)+' %';
const equal = (a:Allocation,b:Allocation)=>resources.every(k=>a[k]===b[k]);

function DistributionPie({shares,disabled,change}:{shares:Allocation;disabled:boolean;change:(v:Allocation)=>void}) {
  const edges = [shares.gold,shares.gold+shares.wood];
  const move = (index:number, value:number) => {
    const min=index===0 ? 0 : edges[0], max=index===0 ? edges[1] : 10000;
    const boundary=Math.max(min,Math.min(max,Math.round(value)));
    change(index===0 ? {...shares,gold:boundary,wood:edges[1]-boundary} :
      {...shares,wood:boundary-edges[0],ore:10000-boundary});
  };
  const drag = (e:PointerEvent<HTMLButtonElement>,i:number) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId) || disabled) return;
    const box=e.currentTarget.parentElement!.getBoundingClientRect();
    const x=e.clientX-box.left-box.width/2,y=e.clientY-box.top-box.height/2;
    if (Math.hypot(x,y)<box.width*.12) return;
    const angle=(Math.atan2(x,-y)/(2*Math.PI)+1)%1*10000;
    const delta=angle-edges[i];
    move(i,delta>5000?angle-10000:delta< -5000?angle+10000:angle);
  };
  return <div className={s.pie} role="group" aria-label="Распределение склада"
    style={{background:`conic-gradient(${meta.gold.color} 0 ${edges[0]/100}%, ${meta.wood.color} 0 ${edges[1]/100}%, ${meta.ore.color} 0 100%)`}}>
    <span className={s.anchor} aria-hidden="true" />
    {resources.map((key,i)=>{
      if(shares[key]<850)return null;
      const start=i===0?0:edges[i-1];
      const angle=(start+shares[key]/2)/10000*2*Math.PI;
      return <img key={key} className={s.sliceIcon} src={meta[key].img} alt="" title={meta[key].title+' '+pct(shares[key])}
        style={{left:(50+31*Math.sin(angle))+'%',top:(50-31*Math.cos(angle))+'%'}}/>;
    })}
    {edges.map((edge,i)=>{
      const theta=edge/10000*2*Math.PI;
      const label=i===0?'Граница: золото и дерево':'Граница: дерево и руда';
      const separation=Math.min(edges[1]-edges[0],10000-edges[1]+edges[0]);
      const radius=i===1 && separation<410 ? 39 : 49;
      return <button key={i} className={s.handle} type="button" role="slider" aria-label={label} title={label+': '+pct(i===0?shares.gold:shares.wood)}
        aria-valuemin={(i===0?0:edges[0])/100} aria-valuemax={(i===0?edges[1]:10000)/100} aria-valuenow={edge/100}
        aria-valuetext={'Золото '+pct(shares.gold)+', дерево '+pct(shares.wood)+', руда '+pct(shares.ore)} disabled={disabled}
        style={{left:(50+radius*Math.sin(theta))+'%',top:(50-radius*Math.cos(theta))+'%'}}
        onPointerDown={e=>{if(e.button===0)e.currentTarget.setPointerCapture(e.pointerId);}}
        onPointerMove={e=>drag(e,i)}
        onPointerUp={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}}
        onKeyDown={e=>{
          const step=e.shiftKey?1:100;
          const values:Record<string,number>={ArrowLeft:edge-step,ArrowDown:edge-step,ArrowRight:edge+step,ArrowUp:edge+step,Home:0,End:10000};
          if (e.key in values){e.preventDefault();move(i,values[e.key]);}
        }} />;
    })}
    <span className={s.hub} aria-hidden="true"><Warehouse size={24}/></span>
  </div>;
}

export default function WarehousePanel({profileId,possessionId}:{profileId:number;possessionId:number}) {
  const {snapshot,saving,error,clearError,apply}=useWarehouseEconomy(profileId,possessionId);
  const [draft,setDraft]=useState<Allocation|null>(null);
  const [saved,setSaved]=useState(false);
  const current=snapshot?.storageAllocation??thirds;
  const shares=draft??current;
  const dirty=!!draft && !equal(draft,current);
   const change=(value:Allocation)=>{setDraft(value);setSaved(false);clearError();};
  const reset=()=>{setDraft(null);setSaved(false);clearError();};
  if (!snapshot) return <p className={s.notice} role="status">Ожидаем данные экономики владения…</p>;
  const stock=snapshot.resources,people=snapshot.people;
  const used=resources.reduce((sum,k)=>sum+stock[k].count,0);
  const limits=previewLimits(snapshot.warehouseCapacity,shares);
  return <section className={s.panel} aria-label="Экономика владения">
    <div className={s.overview}>
      <div className={s.resources}>
        <h3><Warehouse size={19}/> Ресурсы владения</h3>
        <table aria-label="Ресурсы владения"><thead><tr><th scope="col">Ресурс</th><th scope="col">В наличии</th><th scope="col">В час</th><th scope="col" className={dirty?s.preview:undefined} title={dirty?'Новые лимиты после применения':'Текущие лимиты'}>Вместимость</th></tr></thead>
          <tbody>{resources.map(k=><tr key={k}>
            <th scope="row"><span className={s.resourceName}><img src={meta[k].img} alt=""/>{meta[k].title}</span></th>
            <td>{n(stock[k].count)}</td><td><Tooltip className={s.rate} tabIndex={0} aria-label={'Производство в час: '+meta[k].title}
              closeDelay={220} preferredPlacement="bottom" maxWidth={420} content={
                <div className={s.productionDetails}>
                  <strong>{meta[k].title}: производство в час</strong>
                  {snapshot.resourceProductionBreakdown?.[k] ? (
                    snapshot.resourceProductionBreakdown[k].length ? <div className={s.productionList}><table>
                      <thead><tr><th>Источник</th><th>Ур.</th><th>В час</th></tr></thead>
                      <tbody>{snapshot.resourceProductionBreakdown[k].map((row,i)=><tr key={row.buildingId??i}><td>{row.title}</td><td>{row.level??'—'}</td><td>{fmt.format(row.productionPerHour)}</td></tr>)}</tbody>
                    </table></div> : <p>Нет источников производства.</p>
                  ) : <p>Данные по зданиям пока недоступны.</p>}
                  {stock[k].count>=stock[k].maxCapacity && <small>Склад заполнен: производство приостановлено.</small>}
                </div>}>{fmt.format(stock[k].productionPerHour)}</Tooltip></td>
            <td className={dirty?s.preview:undefined} title={dirty?`Сейчас: ${n(stock[k].maxCapacity)}. После применения: ${n(limits[k])}`:undefined}>{n(dirty?limits[k]:stock[k].maxCapacity)}</td>
          </tr>)}</tbody>
        </table>
        <div className={s.volume}><span>Занято на складе</span><strong>{n(used)} / {n(snapshot.warehouseCapacity)}</strong></div>
        <div className={s.track} aria-hidden="true"><i style={{width:Math.min(100,snapshot.warehouseCapacity?used/snapshot.warehouseCapacity*100:used?100:0)+'%'}}/></div>
        <small className={s.note}>Запасы сверх лимита сохраняются. Полная секция не пополняется производством.</small>
    <div className={s.population}>
      <h3><Users size={19}/> Население</h3>
      <dl><div><dt>Жители / жилые места</dt><dd>{n(people.totalCount)} / {n(people.maxCapacity)}</dd></div>
        <div><dt>Прирост в час</dt><dd>{fmt.format(people.productionPerHour)}</dd></div>
        <div><dt>Свободно</dt><dd>{n(people.count)}</dd></div></dl>
    </div>
      </div>
      <div className={s.allocation}>
        <h3>Распределение склада</h3>
        <DistributionPie shares={shares} disabled={saving} change={change}/>
         <div className={s.buttons}><button type="button" disabled={saving||!dirty} onClick={reset}>Сбросить</button>
          <button type="button" disabled={saving||!dirty} onClick={async()=>{
            if(await apply(shares)){setDraft(null);setSaved(true);}
          }}>{saving?'Сохранение…':'Применить'}</button></div>
        <small className={s.feedback} role={error?'alert':'status'}>{error|| (saved?'Распределение сохранено':dirty?'Предпросмотр новых лимитов':'\u00a0')}</small>
      </div>
    </div>
  </section>;
}
