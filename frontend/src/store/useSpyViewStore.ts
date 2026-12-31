import { create } from 'zustand';
import type { PlayerBuilding, Building, ICombatUnits } from '@/types/GlobalTypes';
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

export type MonsterTroopType =
  | 'porter'
  | 'warrior'
  | 'horseman'
  | 'archer'
  | 'flying';

export type SpySnapshot = {
  resources?: Partial<Record<ResourceType, ResourcePayload>>;
  people?: PeoplePayload;
  buildings?: PlayerBuilding[];
  availableBuildings?: Building[];
  mainBuildingLvl?: number;
  possession?: SpyPossession | null;
  profileId?: number;
  isMonster?: boolean;
  monsterId?: number;
  monsterTroops?: Partial<Record<MonsterTroopType, number>>;
  monsterTroopStats?: Partial<
    Record<MonsterTroopType, NonNullable<ICombatUnits['stats']>>
  >;
};

interface SpyViewState {
  isViewing: boolean;
  snapshot: SpySnapshot | null;
  enterSpyView: (snapshot: SpySnapshot) => void;
  leaveSpyView: () => void;
}

const floorNumber = (value: unknown) =>
  typeof value === 'number' ? Math.floor(value) : value;

const normalizeSnapshot = (snapshot: SpySnapshot): SpySnapshot => ({
  ...snapshot,
  people: snapshot.people
    ? {
        ...snapshot.people,
        count: floorNumber(snapshot.people.count) as number | undefined,
        totalCount: floorNumber(snapshot.people.totalCount) as number | undefined,
        workersOccupied: floorNumber(snapshot.people.workersOccupied) as
          | number
          | undefined,
        buildersOccupied: floorNumber(snapshot.people.buildersOccupied) as
          | number
          | undefined,
        productionPerHour: floorNumber(snapshot.people.productionPerHour) as
          | number
          | undefined,
        maxCapacity: floorNumber(snapshot.people.maxCapacity) as number | undefined,
      }
    : snapshot.people,
});

const useSpyViewStore = create<SpyViewState>((set) => ({
  isViewing: false,
  snapshot: null,
  enterSpyView: (snapshot) =>
    set({ isViewing: true, snapshot: normalizeSnapshot(snapshot) }),
  leaveSpyView: () => set({ isViewing: false, snapshot: null }),
}));

export default useSpyViewStore;
