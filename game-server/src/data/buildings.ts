import {
	BuildingType,
	BuildingLocation,
	ExtractionBuilding,
	MunicipalBuilding,
	MainBuilding,
	SpecialBuilding,
} from '../types/buildings.types';
import { ResourceType } from '../types/resources.types';

export const mainBuilding: MainBuilding = {
	imageUrl: '/assets/buildings/Municipal/Склад-1-Раса.png',
	maxLevel: 5,
	type: BuildingType.Main,
	buildingLocation: BuildingLocation.Main,
	levels: [
		{
			level: 1,
			upgradeTimeSec: 10,
			capacity: 20000,
			accommodatesPeople: 500,
			populationGrowth: 5,
			constructionCost: {
				[ResourceType.Gold]: 5000,
				[ResourceType.Wood]: 5000,
				[ResourceType.Ore]: 5000,
				population: 100,
			},
		},
		{
			level: 2,
			upgradeTimeSec: 10,
			capacity: 40000,
			accommodatesPeople: 1000,
			populationGrowth: 10,
			constructionCost: {
				[ResourceType.Gold]: 10000,
				[ResourceType.Wood]: 10000,
				[ResourceType.Ore]: 10000,
				population: 200,
			},
		},
		{
			level: 3,
			upgradeTimeSec: 10,
			capacity: 60000,
			accommodatesPeople: 1500,
			populationGrowth: 15,
			constructionCost: {
				[ResourceType.Gold]: 12000,
				[ResourceType.Wood]: 12000,
				[ResourceType.Ore]: 12000,
				population: 300,
			},
		},
		{
			level: 4,
			upgradeTimeSec: 10,
			capacity: 70000,
			accommodatesPeople: 1700,
			populationGrowth: 20,
			constructionCost: {
				[ResourceType.Gold]: 15000,
				[ResourceType.Wood]: 15000,
				[ResourceType.Ore]: 15000,
				population: 400,
			},
		},
		{
			level: 5,
			upgradeTimeSec: 10,
			capacity: 100000,
			accommodatesPeople: 2000,
			populationGrowth: 30,
			constructionCost: {
				[ResourceType.Gold]: 25000,
				[ResourceType.Wood]: 25000,
				[ResourceType.Ore]: 25000,
				population: 500,
			},
		},
	],
};

export const extractionBuildings: ExtractionBuilding[] = [
	{
		id: 1,
		title: 'Лаборатория',
		imageUrl: '/assets/buildings/Extraction/Лаборатория-1-Раса.webp',
		type: BuildingType.Extraction,
		buildingLocation: BuildingLocation.All,
		maxLevel: 1,
		levels: [
			{
				level: 1,
				upgradeTimeSec: 30,
				sciencePerHour: 2000,
				numberOfWorkers: 10,
				constructionCost: {
					[ResourceType.Gold]: 500,
					[ResourceType.Wood]: 500,
					[ResourceType.Ore]: 300,
					population: 100,
				},
			},
			{
				level: 2,
				upgradeTimeSec: 60,
				sciencePerHour: 4000,
				numberOfWorkers: 20,
				constructionCost: {
					[ResourceType.Gold]: 1000,
					[ResourceType.Wood]: 1000,
					[ResourceType.Ore]: 600,
					population: 200,
				},
			},
		],
	},
	{
		id: 2,
		title: 'Лесопилка',
		imageUrl: '/assets/buildings/Extraction/Лесопилка-1-Раса.webp',
		type: BuildingType.Extraction,
		resource: ResourceType.Wood,
		buildingLocation: BuildingLocation.All,
		maxLevel: 2,
		levels: [
			{
				level: 1,
				upgradeTimeSec: 30,
				extractionSpeedPerHour: 300,
				numberOfWorkers: 5,
				constructionCost: {
					[ResourceType.Gold]: 200,
					[ResourceType.Wood]: 0,
					[ResourceType.Ore]: 100,
					population: 100,
				},
			},
			{
				level: 2,
				upgradeTimeSec: 60,
				extractionSpeedPerHour: 600,
				numberOfWorkers: 10,
				constructionCost: {
					[ResourceType.Gold]: 400,
					[ResourceType.Wood]: 0,
					[ResourceType.Ore]: 200,
					population: 200,
				},
			},
		],
	},
	{
		id: 3,
		title: 'Рудник',
		imageUrl: '/assets/buildings/Extraction/Каменоломня-1-Раса.webp',
		type: BuildingType.Extraction,
		resource: ResourceType.Ore,
		buildingLocation: BuildingLocation.All,
		maxLevel: 2,
		levels: [
			{
				level: 1,
				upgradeTimeSec: 30,
				extractionSpeedPerHour: 80,
				numberOfWorkers: 5,
				constructionCost: {
					[ResourceType.Gold]: 200,
					[ResourceType.Wood]: 100,
					[ResourceType.Ore]: 0,
					population: 100,
				},
			},
			{
				level: 2,
				upgradeTimeSec: 60,
				extractionSpeedPerHour: 160,
				numberOfWorkers: 10,
				constructionCost: {
					[ResourceType.Gold]: 400,
					[ResourceType.Wood]: 200,
					[ResourceType.Ore]: 0,
					population: 200,
				},
			},
		],
	},
	{
		id: 4,
		title: 'Торговая лавка',
		imageUrl: '/assets/buildings/Extraction/Золотая лавка-1-Раса.webp',
		type: BuildingType.Extraction,
		resource: ResourceType.Gold,
		buildingLocation: BuildingLocation.All,
		maxLevel: 2,
		levels: [
			{
				level: 1,
				upgradeTimeSec: 30,
				extractionSpeedPerHour: 60,
				numberOfWorkers: 5,
				constructionCost: {
					[ResourceType.Gold]: 0,
					[ResourceType.Wood]: 200,
					[ResourceType.Ore]: 100,
					population: 100,
				},
			},
			{
				level: 2,
				upgradeTimeSec: 60,
				extractionSpeedPerHour: 120,
				numberOfWorkers: 10,
				constructionCost: {
					[ResourceType.Gold]: 0,
					[ResourceType.Wood]: 400,
					[ResourceType.Ore]: 200,
					population: 200,
				},
			},
		],
	},
];

export const municipalBuildings: MunicipalBuilding[] = [
	{
		id: 5,
		title: 'Склад',
		imageUrl: '/assets/buildings/Municipal/Склад-1-Раса.png',
		type: BuildingType.Municipal,
		buildingLocation: BuildingLocation.Main,
		maxLevel: 2,
		levels: [
			{
				level: 1,
				upgradeTimeSec: 30,
				capacity: 10000,
				constructionCost: {
					[ResourceType.Gold]: 5000,
					[ResourceType.Wood]: 5000,
					[ResourceType.Ore]: 5000,
					population: 100,
				},
			},
			{
				level: 2,
				upgradeTimeSec: 60,
				capacity: 20000,
				constructionCost: {
					[ResourceType.Gold]: 10000,
					[ResourceType.Wood]: 10000,
					[ResourceType.Ore]: 10000,
					population: 200,
				},
			},
		],
	},
	{
		id: 6,
		title: 'Жилище',
		imageUrl: '/assets/buildings/Municipal/Жилище-1-Раса.png',
		type: BuildingType.Municipal,
		buildingLocation: BuildingLocation.Main,
		maxLevel: 3,
		levels: [
			{
				level: 1,
				upgradeTimeSec: 30,
				accommodatesPeople: 1000,
				populationGrowth: 500,
				constructionCost: {
					[ResourceType.Gold]: 500,
					[ResourceType.Wood]: 500,
					[ResourceType.Ore]: 500,
					population: 100,
				},
			},
			{
				level: 2,
				upgradeTimeSec: 60,
				accommodatesPeople: 2000,
				populationGrowth: 1000,
				constructionCost: {
					[ResourceType.Gold]: 1000,
					[ResourceType.Wood]: 1000,
					[ResourceType.Ore]: 1000,
					population: 200,
				},
			},
			{
				level: 3,
				upgradeTimeSec: 90,
				accommodatesPeople: 3000,
				populationGrowth: 1500,
				constructionCost: {
					[ResourceType.Gold]: 1400,
					[ResourceType.Wood]: 1400,
					[ResourceType.Ore]: 1400,
					population: 200,
				},
			},
		],
	},
];

export const specialBuildings: SpecialBuilding[] = [
	{
		id: 7,
		title: 'Исследовательский корпус',
		imageUrl: '/assets/buildings/Special/Исследователи-1-Раса.png',
		type: BuildingType.Special,
		buildingLocation: BuildingLocation.Main,
		maxLevel: 3,
		levels: [
			{
				level: 1,
				upgradeTimeSec: 30,
				numberResearchers: 1,
				constructionCost: {
					[ResourceType.Gold]: 1000,
					[ResourceType.Wood]: 0,
					[ResourceType.Ore]: 1000,
					population: 100,
				},
			},
			{
				level: 2,
				upgradeTimeSec: 60,
				numberResearchers: 2,
				constructionCost: {
					[ResourceType.Gold]: 2000,
					[ResourceType.Wood]: 0,
					[ResourceType.Ore]: 2000,
					population: 200,
				},
			},
			{
				level: 3,
				upgradeTimeSec: 90,
				numberResearchers: 3,
				constructionCost: {
					[ResourceType.Gold]: 3000,
					[ResourceType.Wood]: 0,
					[ResourceType.Ore]: 3000,
					population: 300,
				},
			},
		],
	},
	{
		id: 8,
		title: 'Шпионская гильдия',
		imageUrl: '/assets/buildings/Special/Шпионы-1-Раса.png',
		type: BuildingType.Special,
		buildingLocation: BuildingLocation.Main,
		maxLevel: 3,
		levels: [
			{
				level: 1,
				upgradeTimeSec: 30,
				numberSpies: 5,
				constructionCost: {
					[ResourceType.Gold]: 1000,
					[ResourceType.Wood]: 0,
					[ResourceType.Ore]: 1000,
					population: 100,
				},
			},
			{
				level: 2,
				upgradeTimeSec: 60,
				numberSpies: 10,
				constructionCost: {
					[ResourceType.Gold]: 2000,
					[ResourceType.Wood]: 0,
					[ResourceType.Ore]: 2000,
					population: 200,
				},
			},
			{
				level: 3,
				upgradeTimeSec: 90,
				numberSpies: 15,
				constructionCost: {
					[ResourceType.Gold]: 3000,
					[ResourceType.Wood]: 0,
					[ResourceType.Ore]: 3000,
					population: 300,
				},
			},
		],
	},
	{
		id: 9,
		title: 'Штаб Теневой стражи',
		imageUrl: '/assets/buildings/Special/Шпионы-1-Раса.png',
		type: BuildingType.Special,
		buildingLocation: BuildingLocation.Main,
		maxLevel: 3,
		levels: [
			{
				level: 1,
				upgradeTimeSec: 30,
				numberShadowGuards: 5,
				constructionCost: {
					[ResourceType.Gold]: 1000,
					[ResourceType.Wood]: 0,
					[ResourceType.Ore]: 1000,
					population: 100,
				},
			},
			{
				level: 2,
				upgradeTimeSec: 60,
				numberShadowGuards: 10,
				constructionCost: {
					[ResourceType.Gold]: 2000,
					[ResourceType.Wood]: 0,
					[ResourceType.Ore]: 2000,
					population: 200,
				},
			},
			{
				level: 3,
				upgradeTimeSec: 90,
				numberShadowGuards: 15,
				constructionCost: {
					[ResourceType.Gold]: 3000,
					[ResourceType.Wood]: 0,
					[ResourceType.Ore]: 3000,
					population: 300,
				},
			},
		],
	},
];
