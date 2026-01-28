import { ResourceType } from './resources.types';

// Перечень типов зданий
export enum TypeBuilding {
	'Extraction' = 'Extraction',
	null = 'null',
}

export enum BuildingLocation {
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
