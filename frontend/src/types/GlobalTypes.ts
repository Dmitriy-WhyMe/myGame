import { ResourceType } from './ResourceTypes';

// Перечень визуального отображения замка на карте
export enum TypeVisual {
  'default',
}

// Перечень месторожднеий в клетке
export enum TypeResourceCell {
  'Ore' = 'ore',
  null = 'null',
}

// Перечень типов зданий
export enum TypeBuilding {
  'Extraction' = 'Extraction',
  'Municipal' = 'Municipal',
  'Special' = 'Special',
  'Combat' = 'Combat',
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

// Интерфейс для ячейки
export interface ICellData {
  numberCell: number;
  idBuilding: number;
  lvlBuilding: number;
  typeBuilding: TypeBuilding;
  resourceType: TypeResourceCell | null;
  status: StatusBuilding | null;
}

// Интерфейс для координат
export interface ICoordinate {
  width: number;
  longitude: number;
  cellNumber: number;
}

// Интерфейс для главного здания
export interface IPossession {
  type: 'mainPossession' | 'defaultPossession';
  id: number;
  title: string;
  visualType: TypeVisual;
  lvlMainBuilding: 1 | 2 | 3 | 4 | 5;
  activePossession: boolean;
  coordinates: ICoordinate;
}

export interface IConstructionСost {
  ore: number;
  wood: number;
  gold: number;
}

export interface IResearcher {
  aliveResearchers: number;
  totalResearchers: number;
  trainingInProgress: number;
  nextReadyAt?: number;
}

export interface ISpy {
  aliveSpies: number;
  totalSpies: number;
  trainingInProgress: number;
  nextReadyAt?: number;
}

export interface IShadowGuard {
  aliveShadowGuards: number;
  totalShadowGuards: number;
  trainingInProgress: number;
  nextReadyAt?: number;
}

export interface ICombatUnits {
  unitType: string;
  alive: number;
  total: number;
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
}

export interface ICombatUnitTemplate {
  type: string;
  title: string;
  attack: number;
  defense: number;
  health: number;
  capacity: number;
}

export interface BuildingLevel {
  level: number; // Уровень
  upgradeTimeSec: number; // Время улучшения/первого строительства для уровня в секундах
  extractionSpeedPerHour?: number; //Скорость добычи единиц в час
  sciencePerHour?: number;
  numberOfWorkers?: number; // Требуемое количество рабочих
  constructionCost: IConstructionСost; // Цена строительства/улучшения
  capacity?: number; //Вместимость склада
  accommodatesPeople?: number; //Вместимость жилища
  populationGrowth?: number; // Прирост жителей в час
  numberResearchers?: number;
  numberSpies?: number;
  numberShadowGuards?: number;
  maxUnitOrderCount?: number;
  unitTrainingTimeSec?: number;
}

export interface Building {
  id: number;
  buildingId: number;
  title: string; // Название
  imageUrl: string;
  type: TypeBuilding; // Тип здания
  resource?: ResourceType; // Ресурс
  buildingLocation: BuildingLocation; // Где можно строить в центре или в посёлке
  maxLevel: number; // Максимальный уровень
  levels: Array<BuildingLevel>;
  researchers?: IResearcher;
  spies?: ISpy;
  shadowGuards?: IShadowGuard;
  combatUnits?: ICombatUnits;
  unit?: ICombatUnitTemplate;
}

export interface PlayerBuilding {
  id: string;
  buildingId: number; // ссылка на building.id
  level: number;
  researchers?: IResearcher;
  spies?: ISpy;
  shadowGuards?: IShadowGuard;
  combatUnits?: ICombatUnits;

  targetLevel?: number;

  isConstructing: boolean;
  constructionEndTime?: number; // timestamp когда закончится строительство

  location: BuildingLocation;
  lastCollected?: number; // время последнего сбора
  cellPosition: number;
  type: TypeBuilding; // Тип здания

  isQueued: boolean;
  queuePosition: number;
  isNew: boolean;

  // ✅ NEW: динамическая стройка со строителями (workRemaining model)
  constructionWorkersAssigned?: number; // сколько строителей сейчас занято
  constructionRequiredBuilders?: number; // сколько нужно для 100%
  constructionBaseTimeSec?: number; // базовое время при 100% строителей
  constructionWorkRemainingSec?: number; // остаток работы (builder-seconds)
  constructionLastUpdate?: number; // ts ms
  constructionStartTime?: number; // ts ms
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
