import { Building, BuildingLocation, TypeBuilding } from '@/types/GlobalTypes';
import { ResourceType } from '@/types/ResourceTypes';

export const BuildingsExtraction: Building[] = [
  {
    id: 1,
    title: 'Лесопилка',
    imageUrl: '/buildings/sawmill.png',
    type: TypeBuilding.Extraction,
    resource: ResourceType.Wood,
    buildingLocation: BuildingLocation.Main,
    maxLevel: 20,
    levels: [
      {
        level: 1,
        upgradeTime: 30,
        extractionSpeed: 100, // 100 дерева в час
        numberOfWorkers: 5,
        сonstructionСost: {
          [ResourceType.Gold]: 100,
          [ResourceType.Wood]: 50,
          [ResourceType.Ore]: 20,
        },
      },
      {
        level: 2,
        upgradeTime: 120,
        extractionSpeed: 1000,
        numberOfWorkers: 10,
        сonstructionСost: {
          [ResourceType.Gold]: 200,
          [ResourceType.Wood]: 100,
          [ResourceType.Ore]: 40,
        },
      },
    ],
  },
  {
    id: 2,
    title: 'Рудник',
    imageUrl: '/buildings/mine.png',
    type: TypeBuilding.Extraction,
    resource: ResourceType.Ore,
    buildingLocation: BuildingLocation.Main,
    maxLevel: 20,
    levels: [
      {
        level: 1,
        upgradeTime: 30,
        extractionSpeed: 80, // 80 руды в час
        numberOfWorkers: 5,
        сonstructionСost: {
          [ResourceType.Gold]: 150,
          [ResourceType.Wood]: 100,
          [ResourceType.Ore]: 30,
        },
      },
      {
        level: 2,
        upgradeTime: 60,
        extractionSpeed: 1000,
        numberOfWorkers: 10,
        сonstructionСost: {
          [ResourceType.Gold]: 150,
          [ResourceType.Wood]: 100,
          [ResourceType.Ore]: 30,
        },
      },
    ],
  },
  {
    id: 3,
    title: 'Торговая лавка',
    imageUrl: '/buildings/market.png',
    type: TypeBuilding.Extraction,
    resource: ResourceType.Gold,
    buildingLocation: BuildingLocation.Township,
    maxLevel: 20,
    levels: [
      {
        level: 1,
        upgradeTime: 30,
        extractionSpeed: 60, // 60 золота в час
        numberOfWorkers: 3,
        сonstructionСost: {
          [ResourceType.Gold]: 200,
          [ResourceType.Wood]: 150,
          [ResourceType.Ore]: 50,
        },
      },
      {
        level: 2,
        upgradeTime: 60,
        extractionSpeed: 120, // 60 золота в час
        numberOfWorkers: 6,
        сonstructionСost: {
          [ResourceType.Gold]: 400,
          [ResourceType.Wood]: 300,
          [ResourceType.Ore]: 100,
        },
      },
    ],
  },
];
