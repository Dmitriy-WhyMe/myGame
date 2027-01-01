import type { MouseEventHandler, ReactNode } from 'react';
import { Clock3, FlaskConical, Home, Pickaxe, Users, Warehouse, Swords } from 'lucide-react';
import Tooltip from '@/components/ui/Tooltip/Tooltip';
import { useAuthStore, useCircularMenuStore, useModalStore } from '@/store/stores';
import useSpyViewStore from '@/store/useSpyViewStore';
import gold from '@/assets/uiComponent/icons/gold.png';
import wood from '@/assets/uiComponent/icons/wood.png';
import ore from '@/assets/uiComponent/icons/stone.png';
import type { Building } from '@/types/GlobalTypes';
import { useBuildingTooltipFeed } from './useBuildingTooltipFeed';
import s from './BuildingTooltip.module.sass';

const format=new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2});
const icons={gold,wood,ore};
const resources={gold:'золота',wood:'дерева',ore:'руды'};
const known=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const clock=(value:number)=>new Date(value).toLocaleString('ru-RU',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
function Details({id,title,level,catalog}:{id:string;title:string;level:number;catalog?:Building|null}) {
  const profile=useAuthStore(s=>s.profile);
  const city=profile?.possessions?.find(p=>p.active)??profile?.possessions?.[0];
  const feed=useBuildingTooltipFeed(s=>s.feed);
  const current=feed?.profileId===profile?.id&&feed?.possessionId===city?.id?feed:null;
  const building=current?.buildings.find(b=>b.id===id);
  const stat=current?.stats[id];
  const central=id==='main_building';
  const real=central?current!==null:!!building;
  const actualLevel=central?current?.mainBuildingLvl??level:building?.level??level;
  const newSite=!!building?.isNew&&(building.isConstructing||building.isQueued);
  const titleLevel=newSite?'Не построено':actualLevel>0?actualLevel+' ур.':'—';
  const rows:ReactNode[]=[];
  const row=(label:string,value:unknown,icon:ReactNode,unit='')=>{
    if(!known(value))return;
    rows.push(<div className={s.row} key={label}>{icon}<span>{label}</span><b>{format.format(value)}{unit}</b></div>);
  };
  if(real&&!newSite){
    const resource=stat?.resource;
    row(resource&&resources[resource]?'Добыча '+resources[resource]:'Добыча',stat?.productionPerHour,resource&&icons[resource]?<img src={icons[resource]} alt=""/>:<Pickaxe/>, ' / ч');
    row('Наука',stat?.sciencePerHour,<FlaskConical/>, ' / ч');
    row('Вместимость склада',stat?.warehouseCapacity,<Warehouse/>);
    row('Жилые места',stat?.accommodatesPeople,<Home/>);
    row('Прирост населения',stat?.populationGrowth,<Users/>, ' / ч');
    row('Рабочие',stat?.numberOfWorkers,<Users/>);
    const lvl=catalog?.levels.find(l=>l.level===actualLevel);
    if(building){
      const combat=building.combatUnits, research=building.researchers, spies=building.spies, guards=building.shadowGuards;
      const training=combat??research??spies??guards;
      if(training){
        const alive=combat?.alive??research?.aliveResearchers??spies?.aliveSpies??guards?.aliveShadowGuards;
        const max=research?lvl?.numberResearchers:spies?lvl?.numberSpies:guards?lvl?.numberShadowGuards:undefined;
        if(!combat&&building.type!=='Combat'&&known(alive))rows.push(<div className={s.row} key="alive"><Users/><span>В наличии</span><b>{format.format(alive)}{known(max)?' / '+format.format(max):''}</b></div>);
        row('Заказано',training.trainingInProgress,<Swords/>);
        if(training.trainingInProgress>0){
          if(known(stat?.trainingReadyAt)&&stat.trainingReadyAt>0)rows.push(<div className={s.row} key="ready"><Clock3/><span>Будут готовы</span><b>{clock(stat.trainingReadyAt)}</b></div>);
          else if(known(training.nextReadyAt)&&training.nextReadyAt>0)rows.push(<div className={s.row} key="next"><Clock3/><span>Следующий</span><b>{clock(training.nextReadyAt)}</b></div>);
        }
      }
    }
  }
  if(real&&building?.isConstructing){
    rows.push(<div key="build" className={s.row}><Clock3/><span>{newSite?'Строительство':'Улучшение'+(known(building.targetLevel)?' до '+building.targetLevel+' ур.':'')}</span><b>{known(building.constructionEndTime)&&building.constructionEndTime>0?clock(building.constructionEndTime):'В процессе'}</b></div>);
  }else if(real&&building?.isQueued){
    rows.push(<div key="queue" className={s.row}><Clock3/><span>{newSite?'В очереди на строительство':'В очереди на улучшение'}</span><b>{known(building.queuePosition)?'#'+building.queuePosition:'—'}</b></div>);
  }
  return <section aria-label={'Характеристики: '+title} className={s.details}>
    <header><strong>{title}</strong><b>{titleLevel}</b></header>
    {rows.length?rows:<small>{real?'Нет доступных характеристик':'Ожидаем данные здания…'}</small>}
  </section>;
}
type Props={ id?:string|null; title?:string; level:number; catalog?:Building|null;
 className:string; onClick:MouseEventHandler<HTMLButtonElement>; children:ReactNode };
export default function BuildingTooltip({id,title,level,catalog,className,onClick,children}:Props){
  const disabled=useSpyViewStore(s=>s.isViewing);
  const circular=useCircularMenuStore(s=>s.isCircularMenuOpen);
  const modal=useModalStore(s=>s.isModalOpen);
  return <Tooltip disabled={!id||!title||disabled||circular||modal} anchor="cursor" maxWidth={370}
    tooltipClassName={s.tooltip} className={className}
    content={id&&title?<Details id={id} title={title} level={level} catalog={catalog}/>:null}
    renderTrigger={props=><button {...props} aria-label={title} type="button" onClick={onClick}>{children}</button>}>
    {children}
  </Tooltip>;
}
