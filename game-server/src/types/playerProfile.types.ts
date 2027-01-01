import { PeopleState } from '../core/PopulationManager';
import { Building, MunicipalBuilding } from './buildings.types';
import { playerMission } from './missions.types';
import { PlayerResources, type StorageAllocation } from './resources.types';
import { ScienceState } from './science.types';

import type { InboxReport } from '../services/InboxService';
import type { ResearchAutoConfig } from './research.types';

export interface playerProfile {
	inboxId?: string;
	pendingInboxReports?: InboxReport[];
	id: number;
	race: PlayerRace;
	rating: number;
	availableBuildings: (Building | MunicipalBuilding)[];
	missions: playerMission[];
	science?: ScienceState;
	possessions: Possession[];
	exploredCells: string[];
	/** Last server-resolved successful research time, epoch milliseconds; old cells have no date. */
	exploredAtByCell?: Record<string, number>;
	autoResearch?: ResearchAutoConfig[];
	monsterDiscoveries?: Record<string, string>;
}

export enum PlayerRace {
	'Knights' = 'Knights',
	'Elves' = 'Elves',
}

export enum Teraine {
	'Forest' = 'Forest',
	'Desert' = 'Desert',
	'Mountains' = 'Mountains',
	'Dead Land' = 'Dead Land',
}

export enum TypePossession {
	'Ownership' = 'Ownership',
}

export interface Possession {
	id: number;
	title: string;
	active: boolean; //Активное поселение
	type: TypePossession;
	numberOfCells: number;
	mainBuildingLvl: number;
	teraine: Teraine;
	buildings: (Building | MunicipalBuilding)[];
	people: PeopleState;
	resources: PlayerResources;
	storageAllocation?: StorageAllocation;
	cellKey: string;
}
