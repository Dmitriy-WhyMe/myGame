import { ResourceType } from './resources.types';

// Перечень типов зданий
export enum TypeBuilding {
	'Extraction' = 'Extraction',
	'Municipal' = 'Municipal',
	'Main' = 'Main',
	null = 'null',
}

export enum BuildingLocation {
	'All' = 'All',
	'Main' = 'Main',
	'Township' = 'Township',
}

export enum StatusBuilding {
	'Сonstruction' = 'Сonstruction',
	'Improvements' = 'Improvements',
}

export interface IConstructionСost {
	[ResourceType.Gold]?: number;
	[ResourceType.Wood]?: number;
	[ResourceType.Ore]?: number;
	population?: number;
}

export interface BuildingLevel {
	level: number; // Уровень
	upgradeTime: number; // Время улучшения/первого строительства для уровня в секундах
	extractionSpeed?: number; //Скорость добычи единиц в час
	numberOfWorkers?: number; // Требуемое количество рабочих
	сonstructionСost: IConstructionСost; // Цена строительства/улучшения
}

export interface Building {
	id: number;
	title: string; // Название
	imageUrl: string;
	type: TypeBuilding; // Тип здания
	resource?: ResourceType; // Ресурс
	buildingLocation: BuildingLocation; // Где можно строить в центре или в посёлке
	maxLevel: number; // Максимальный уровень
	levels: BuildingLevel[];
	cellPosition?: number;
}

export interface PlayerBuilding {
	id: string;
	buildingId: number;
	level: number;
	isConstructing: boolean; // активно строится (занимает слот)
	isQueued?: boolean; // стоит в очереди
	queuePosition?: number; // 1..N (посчитаем при выдаче state)
	constructionEndTime?: number;
	location: BuildingLocation;
	lastCollected?: number;
	cellPosition: number;
	type: TypeBuilding;
	isNew?: boolean;
	targetLevel?: number;
}

export interface MunicipalBuilding {
	id: number;
	title: string;
	imageUrl: string;
	type: TypeBuilding.Municipal;
	buildingLocation: BuildingLocation.Main;
	maxLevel: number;
	levels: {
		level: number; // Уровень
		upgradeTime: number; // Время улучшения/первого строительства для уровня в секундах
		сonstructionСost: IConstructionСost; // Цена строительства/улучшения

		capacity?: number; //Сколько вмещает в себя
		accommodatesPeople?: number; //Вместимость жилища
		populationGrowth?: number; //Прирост населения
	}[];
	cellPosition?: number;
}

export interface IMainBuilding {
	imageUrl: string;
	maxLevel: number;
	type: TypeBuilding.Main;
	levels: {
		level: number; // Уровень
		upgradeTime: number; // Время улучшения/первого строительства для уровня в секундах
		сonstructionСost: IConstructionСost; // Цена строительства/улучшения
		capacity: number; //Сколько вмещает в себя
		accommodatesPeople: number; //Вместимость жилища
		populationGrowth: number; //Прирост населения
	}[];
}
