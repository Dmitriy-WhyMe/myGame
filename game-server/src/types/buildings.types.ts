import { ResourceType } from './resources.types';

// Типы зданий
export enum BuildingType {
	Extraction = 'Extraction',
	Municipal = 'Municipal',
	Special = 'Special',
	Combat = 'Combat',
	Main = 'Main',
}

// Где можно строить
export enum BuildingLocation {
	All = 'All',
	Main = 'Main',
	Township = 'Township',
}

// Статус строительства/улучшения
export enum BuildingStatus {
	Construction = 'Construction',
	Improvements = 'Improvements',
}

// Стоимость (ресурсы + население)
export type ConstructionCost = Partial<Record<ResourceType, number>> & {
	population?: number; // required builders for 100% speed
};

// Базовые поля уровня (подходит всем)
export interface BaseBuildingLevel {
	level: number;
	upgradeTimeSec: number; // секунды (при 100% строителей)
	constructionCost: ConstructionCost;
}

// Уровни добывающих зданий
export interface ExtractionBuildingLevel extends BaseBuildingLevel {
	extractionSpeedPerHour?: number; // единиц/час
	sciencePerHour?: number;
	numberOfWorkers?: number;
}

// Уровни муниципальных/главного (часть полей опциональна)
export interface CapacityBuildingLevel extends BaseBuildingLevel {
	capacity?: number;
	accommodatesPeople?: number;
	populationGrowth?: number;
}

export interface SpecialBuildingLevel extends BaseBuildingLevel {
	numberResearchers?: number;
	numberSpies?: number;
	numberShadowGuards?: number;
}

// Характеристики боевого юнита (декларативно описаны в шаблоне здания)
export interface CombatUnit {
	type: string; // 'porter', 'soldier', ...
	title: string;
	attack: number;
	defense: number;
	health: number;
	capacity: number;
}

// Уровни боевых зданий
export interface CombatBuildingLevel extends BaseBuildingLevel {
	maxUnitOrderCount?: number;
	unitTrainingTimeSec?: number;
}

// Общая модель здания (generic по уровню)
export interface Building<
	TLevel extends BaseBuildingLevel = BaseBuildingLevel
> {
	id: number;
	title: string;
	imageUrl: string;
	type: BuildingType;
	buildingLocation: BuildingLocation;
	maxLevel: number;
	levels: TLevel[];
	resource?: ResourceType;
	cellPosition?: number;
}

// Конкретные типы зданий
export type ExtractionBuilding = Building<ExtractionBuildingLevel> & {
	type: BuildingType.Extraction;
	resource?: ResourceType;
};

export type MunicipalBuilding = Building<CapacityBuildingLevel> & {
	type: BuildingType.Municipal;
	buildingLocation: BuildingLocation.Main;
};

export type SpecialBuilding = Building<SpecialBuildingLevel> & {
	type: BuildingType.Special;
	buildingLocation: BuildingLocation.Main;
};

export type CombatBuilding = Building<CombatBuildingLevel> & {
	type: BuildingType.Combat;
	buildingLocation: BuildingLocation.Main;
	unit: CombatUnit;
};

export type MainBuilding = Omit<
	Building<CapacityBuildingLevel>,
	'id' | 'title' | 'buildingLocation'
> & {
	type: BuildingType.Main;
	buildingLocation?: BuildingLocation.Main;
};

// Состояние здания у игрока
export interface PlayerBuilding {
	id: string;
	buildingId: number;

	level: number;
	targetLevel?: number;

	type: BuildingType;
	location: BuildingLocation;

	cellPosition: number;

	isConstructing: boolean;
	isQueued?: boolean;
	queuePosition?: number; // 1..N
	constructionEndTime?: number; // timestamp (ms)

	// ====== Builders + dynamic time (workRemaining model) ======
	// сколько строителей сейчас назначено (занято)
	constructionWorkersAssigned?: number;

	// сколько требуется для 100% скорости (из constructionCost.population)
	constructionRequiredBuilders?: number;

	// базовое время (sec) при required builders
	constructionBaseTimeSec?: number;

	// “объём работы”, который остался, в builder-seconds
	// workTotal = baseTimeSec * requiredBuilders
	constructionWorkRemainingSec?: number;

	// последний момент, когда пересчитывали прогресс
	constructionLastUpdate?: number; // timestamp (ms)

	// для стабильной сортировки (FIFO) при распределении строителей
	constructionStartTime?: number; // timestamp (ms)
	// ==========================================================

	lastCollected?: number;
	isNew?: boolean;

	researchers?: {
		totalResearchers: number;
		aliveResearchers: number;
		trainingInProgress: number;
		nextReadyAt?: number;
	};
	spies?: {
		totalSpies: number;
		aliveSpies: number;
		trainingInProgress: number;
		nextReadyAt?: number;
	};
	shadowGuards?: {
		totalShadowGuards: number;
		aliveShadowGuards: number;
		trainingInProgress: number;
		nextReadyAt?: number;
	};
	combatUnits?: {
		unitType: string;
		total: number;
		alive: number;
		trainingInProgress: number;
		nextReadyAt?: number;
		stats?: {
			unitLevel: number;
			attack: number;
			defense: number;
			health: number;
			goldCost: number;
			peopleCost: number;
			capacity: number;
		};
	};
}

export interface BuildingTooltipStats {
	resource?: ResourceType;
	productionPerHour?: number;
	sciencePerHour?: number;
	warehouseCapacity?: number;
	trainingReadyAt?: number;
	accommodatesPeople?: number;
	populationGrowth?: number;
	numberOfWorkers?: number;
}
