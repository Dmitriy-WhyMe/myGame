import {
  IPossession,
  TypeResourceCell,
  TypeBuilding,
  TypeVisual,
} from './types/GlobalTypes';
import { ResourceType } from './types/ResourceTypes';

export const initialResources = [
  {
    id: 1,
    resources: {
      [ResourceType.Gold]: { count: 50000, productionPerHour: 0 },
      [ResourceType.Wood]: { count: 50000, productionPerHour: 3000 },
      [ResourceType.Ore]: { count: 35000, productionPerHour: 0 },
    },
  },
  // Можно добавить другие объекты ресурсов с уникальными id, если это требуется
];
export const initialPossession: IPossession = {
  type: 'mainPossession',
  id: 1,
  title: 'Столица',
  visualType: TypeVisual.default,
  lvlMainBuilding: 5,
  activePossession: true,
  coordinates: {
    width: 37,
    longitude: 11,
    cellNumber: 27,
  },
};

export const initialCenterCells = [
  {
    id: 1,
    cells: [
      {
        numberCell: 1,
        idBuilding: 0,
        lvlBuilding: 0,
        typeBuilding: TypeBuilding.null,
        resourceType: TypeResourceCell.null,
        status: null,
      },
      ...Array.from({ length: 49 }, (_, index) => ({
        numberCell: index + 2,
        idBuilding: 0,
        lvlBuilding: 0,
        typeBuilding: TypeBuilding.null,
        resourceType: TypeResourceCell.null,
        status: null,
      })),
    ],
  },
];

export const initialTownshipsCells = [
  {
    id: 1,
    cells: [
      {
        numberCell: 1,
        idBuilding: 0,
        lvlBuilding: 0,
        typeBuilding: TypeBuilding.null,
        resourceType: TypeResourceCell.null,
        status: null,
      },
      ...Array.from({ length: 31 }, (_, index) => ({
        numberCell: index + 2,
        idBuilding: 0,
        lvlBuilding: 0,
        typeBuilding: TypeBuilding.null,
        resourceType: TypeResourceCell.null,
        status: null,
      })),
    ],
  },
];
