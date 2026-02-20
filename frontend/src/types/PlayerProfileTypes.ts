import { PeoplePayload } from '@/store/usePeopleStore';
import { Building } from './GlobalTypes';
import { Resources } from './ResourceTypes';

export interface PlayerProfile {
  id: number;
  race: PlayerRace;
  rating: number;
  availableBuildings: Building[];
  possessions: Possession[];
  exploredCells: string[];
}

export enum PlayerRace {
  Knights = 'Knights',
  Elves = 'Elves',
}

export enum Teraine {
  Forest = 'Forest',
  Desert = 'Desert',
}

export enum TypePossession {
  Ownership = 'Ownership',
}

export interface Possession {
  id: number;
  type: TypePossession;
  active: boolean;
  cellKey: string;
  title: string;
  numberOfCells: number;
  mainBuildingLvl: number;
  teraine: Teraine;
  buildings: Building[];
  people: PeoplePayload;
  resources: Resources;
}
