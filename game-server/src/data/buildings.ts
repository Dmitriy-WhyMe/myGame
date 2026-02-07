import {
	Building,
	TypeBuilding,
	BuildingLocation,
	MunicipalBuilding,
	IMainBuilding,
} from '../types/buildings.types';
import { ResourceType } from '../types/resources.types';

export const MainBuilding: IMainBuilding = {
	imageUrl: '/assets/buildings/Municipal/Склад-1-Раса.png',
	maxLevel: 5,
	type: TypeBuilding.Main,
	levels: [
		{
			level: 1,
			upgradeTime: 10,
			capacity: 20000,
			accommodatesPeople: 500,
			populationGrowth: 5,
			сonstructionСost: {
				[ResourceType.Gold]: 5000,
				[ResourceType.Wood]: 5000,
				[ResourceType.Ore]: 5000,
			},
		},
		{
			level: 2,
			upgradeTime: 10,
			capacity: 40000,
			accommodatesPeople: 1000,
			populationGrowth: 10,
			сonstructionСost: {
				[ResourceType.Gold]: 10000,
				[ResourceType.Wood]: 10000,
				[ResourceType.Ore]: 10000,
			},
		},
		{
			level: 3,
			upgradeTime: 10,
			capacity: 60000,
			accommodatesPeople: 1500,
			populationGrowth: 15,
			сonstructionСost: {
				[ResourceType.Gold]: 12000,
				[ResourceType.Wood]: 12000,
				[ResourceType.Ore]: 12000,
			},
		},
		{
			level: 4,
			upgradeTime: 10,
			capacity: 70000,
			accommodatesPeople: 1700,
			populationGrowth: 20,
			сonstructionСost: {
				[ResourceType.Gold]: 15000,
				[ResourceType.Wood]: 15000,
				[ResourceType.Ore]: 15000,
			},
		},
		{
			level: 5,
			upgradeTime: 10,
			capacity: 100000,
			accommodatesPeople: 2000,
			populationGrowth: 30,
			сonstructionСost: {
				[ResourceType.Gold]: 25000,
				[ResourceType.Wood]: 25000,
				[ResourceType.Ore]: 25000,
			},
		},
	],
};

export const extractionBuildings: Building[] = [
	{
		id: 1,
		title: 'Лесопилка',
		imageUrl: '/assets/buildings/Extraction/Лесопилка-1-Раса.png',
		type: TypeBuilding.Extraction,
		resource: ResourceType.Wood,
		buildingLocation: BuildingLocation.All,
		maxLevel: 2,
		levels: [
			{
				level: 1,
				upgradeTime: 30,
				extractionSpeed: 300, // 100 дерева в час
				numberOfWorkers: 5,
				сonstructionСost: {
					[ResourceType.Gold]: 200,
					[ResourceType.Wood]: 0,
					[ResourceType.Ore]: 100,
				},
			},
			{
				level: 2,
				upgradeTime: 60,
				extractionSpeed: 600,
				numberOfWorkers: 10,
				сonstructionСost: {
					[ResourceType.Gold]: 400,
					[ResourceType.Wood]: 0,
					[ResourceType.Ore]: 200,
				},
			},
		],
	},
	{
		id: 2,
		title: 'Рудник',
		imageUrl: '/assets/buildings/Extraction/Каменоломня-1-Раса.png',
		type: TypeBuilding.Extraction,
		resource: ResourceType.Ore,
		buildingLocation: BuildingLocation.All,
		maxLevel: 2,
		levels: [
			{
				level: 1,
				upgradeTime: 30,
				extractionSpeed: 80, // 80 руды в час
				numberOfWorkers: 5,
				сonstructionСost: {
					[ResourceType.Gold]: 200,
					[ResourceType.Wood]: 100,
					[ResourceType.Ore]: 0,
				},
			},
			{
				level: 2,
				upgradeTime: 60,
				extractionSpeed: 160,
				numberOfWorkers: 10,
				сonstructionСost: {
					[ResourceType.Gold]: 400,
					[ResourceType.Wood]: 200,
					[ResourceType.Ore]: 0,
				},
			},
		],
	},
	{
		id: 3,
		title: 'Торговая лавка',
		imageUrl: '/assets/buildings/Extraction/Золотая лавка-1-Раса.png',
		type: TypeBuilding.Extraction,
		resource: ResourceType.Gold,
		buildingLocation: BuildingLocation.All,
		maxLevel: 2,
		levels: [
			{
				level: 1,
				upgradeTime: 30,
				extractionSpeed: 60, // 60 золота в час
				numberOfWorkers: 5,
				сonstructionСost: {
					[ResourceType.Gold]: 0,
					[ResourceType.Wood]: 200,
					[ResourceType.Ore]: 100,
				},
			},
			{
				level: 2,
				upgradeTime: 60,
				extractionSpeed: 120, // 120 золота в час
				numberOfWorkers: 10,
				сonstructionСost: {
					[ResourceType.Gold]: 0,
					[ResourceType.Wood]: 400,
					[ResourceType.Ore]: 200,
				},
			},
		],
	},
];

export const MunicipalBuildings: MunicipalBuilding[] = [
	{
		id: 4,
		title: 'Склад',
		imageUrl: '/assets/buildings/Municipal/Склад-1-Раса.png',
		type: TypeBuilding.Municipal,
		buildingLocation: BuildingLocation.Main,
		maxLevel: 2,
		levels: [
			{
				level: 1,
				upgradeTime: 30,
				capacity: 10000,
				сonstructionСost: {
					[ResourceType.Gold]: 5000,
					[ResourceType.Wood]: 5000,
					[ResourceType.Ore]: 5000,
				},
			},
			{
				level: 2,
				upgradeTime: 60,
				capacity: 20000,
				сonstructionСost: {
					[ResourceType.Gold]: 10000,
					[ResourceType.Wood]: 10000,
					[ResourceType.Ore]: 10000,
				},
			},
		],
	},
	{
		id: 5,
		title: 'Жилище',
		imageUrl: '/assets/buildings/Municipal/Жилище-1-Раса.png',
		type: TypeBuilding.Municipal,
		buildingLocation: BuildingLocation.Main,
		maxLevel: 2,
		levels: [
			{
				level: 1,
				upgradeTime: 30,
				accommodatesPeople: 100,
				populationGrowth: 5,
				сonstructionСost: {
					[ResourceType.Gold]: 500,
					[ResourceType.Wood]: 500,
					[ResourceType.Ore]: 500,
				},
			},
			{
				level: 2,
				upgradeTime: 60,
				accommodatesPeople: 200,
				populationGrowth: 10,
				сonstructionСost: {
					[ResourceType.Gold]: 1000,
					[ResourceType.Wood]: 1000,
					[ResourceType.Ore]: 1000,
				},
			},
		],
	},
];
