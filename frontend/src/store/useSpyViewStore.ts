import { create } from 'zustand';
import type { PlayerBuilding, Building } from '@/types/GlobalTypes';
import type { ResourceType } from '@/types/ResourceTypes';
import type { PeoplePayload } from './usePeopleStore';

type ResourcePayload =
  | number
  | {
      count?: number;
      productionPerHour?: number;
      maxCapacity?: number;
    };

type SpyPossession = {
  id?: number;
  title?: string;
  cellKey?: string;
};

export type SpySnapshot = {
  resources?: Partial<Record<ResourceType, ResourcePayload>>;
  people?: PeoplePayload;
  buildings?: PlayerBuilding[];
  availableBuildings?: Building[];
  mainBuildingLvl?: number;
  possession?: SpyPossession | null;
  profileId?: number;
};

interface SpyViewState {
  isViewing: boolean;
  snapshot: SpySnapshot | null;
  enterSpyView: (snapshot: SpySnapshot) => void;
  leaveSpyView: () => void;
}

const useSpyViewStore = create<SpyViewState>((set) => ({
  isViewing: false,
  snapshot: null,
  enterSpyView: (snapshot) => set({ isViewing: true, snapshot }),
  leaveSpyView: () => set({ isViewing: false, snapshot: null }),
}));

export default useSpyViewStore;
