import { useEffect } from 'react';
import { create } from 'zustand';
import { wsService } from '@/services/wsService';
import { useAuthStore } from '@/store/stores';
import useSpyViewStore from '@/store/useSpyViewStore';
import type { PlayerBuilding } from '@/types/GlobalTypes';

export type BuildingStats = Partial<{
  resource: 'gold' | 'wood' | 'ore'; productionPerHour: number; sciencePerHour: number;
  warehouseCapacity: number; accommodatesPeople: number; populationGrowth: number;
  numberOfWorkers: number; trainingReadyAt: number;
}>;
type Feed = { profileId:number; possessionId:number; timestamp:number;
  buildings: PlayerBuilding[]; stats: Record<string,BuildingStats>; mainBuildingLvl:number };
export const useBuildingTooltipFeed = create<{feed:Feed|null}>(()=>({feed:null}));
const record=(v:unknown):Record<string,unknown>|null=>v&&typeof v==='object'?v as Record<string,unknown>:null;
export function useSyncBuildingTooltips() {
  const profile=useAuthStore(s=>s.profile);
  const city=profile?.possessions?.find(p=>p.active)??profile?.possessions?.[0];
  const spy=useSpyViewStore(s=>s.isViewing);
  const profileId=profile?.id,possessionId=city?.id;
  useEffect(()=>{
    useBuildingTooltipFeed.setState({feed:null});
    if(spy||profileId===undefined||possessionId===undefined)return;
    let timer:number|undefined,newest=-Infinity;
    const invalidate=()=>{window.clearTimeout(timer);useBuildingTooltipFeed.setState({feed:null});};
    const stop=wsService.on('game-update',(message:unknown)=>{
      const obj=record(message),body=record(obj?.data)??obj;
      if(!body||body.profileId!==profileId||body.possessionId!==possessionId||!Array.isArray(body.buildings)||
        typeof body.timestamp!=='number'||!Number.isFinite(body.timestamp)||body.timestamp<newest||
        typeof body.mainBuildingLvl!=='number')return;
      newest=body.timestamp;
      const stats=record(body.buildingTooltipStats) as Feed['stats']|null;
      useBuildingTooltipFeed.setState({feed:{profileId,possessionId,timestamp:newest,buildings:body.buildings,stats:stats??{},mainBuildingLvl:body.mainBuildingLvl}});
      window.clearTimeout(timer);timer=window.setTimeout(invalidate,5500);
    });
    const connection=wsService.onConnectionChange(connected=>{
      invalidate();newest=-Infinity;if(connected)wsService.send('get-game-state');
    });
    if(wsService.getConnectionState()==='connected')wsService.send('get-game-state');
    return ()=>{stop();connection();invalidate();};
  },[spy,profileId,possessionId]);
}
