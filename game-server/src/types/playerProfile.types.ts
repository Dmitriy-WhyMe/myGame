import { PeopleState } from '../core/PopulationManager';
import { Building, MunicipalBuilding } from './buildings.types';
import { PlayerResources } from './resources.types';

export interface playerProfile {
	id: number;
	race: PlayerRace;
	rating: number;
	availableBuildings: (Building | MunicipalBuilding)[];
	possessions: Possession[];
}

export enum PlayerRace {
	'Knights' = 'Knights',
	'Elves' = 'Elves',
}

export enum Teraine {
	'Forest' = 'Forest',
	'Desert' = 'Desert',
}

export enum TypePossession {
	'Ownership' = 'Ownership',
}

export interface Possession {
	id: number;
	title: string;
	type: TypePossession;
	numberOfCells: number;
	mainBuildingLvl: number;
	teraine: Teraine;
	buildings: (Building | MunicipalBuilding)[];
	people: PeopleState;
	resources: PlayerResources;
}
