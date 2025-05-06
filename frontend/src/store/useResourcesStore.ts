import { create } from 'zustand';
import { useCenterCellsStore, useTownshipsCellStore } from './stores';

import { initialResources } from '@/InitializingDataForNewGame';
import { BuildingsExtraction } from '@/constants/Buildings/BuildingsExtraction';

import { Resources, ResourceType } from '@/types/ResourceTypes';
import { ICellData } from '@/types/GlobalTypes';

interface ResourceObject {
  id: number; // Уникальный идентификатор
  resources: Resources;
}

interface ResourcesState {
  resourceObjects: ResourceObject[];
  increment: (id: number, type: ResourceType, count: number) => void; //Выдача ресурсов
  decrement: (id: number, type: ResourceType, count: number) => void; //Отнятие ресурсов
  startProduction: (id: number, type: ResourceType) => void; //Для начала производства
  stopProduction: (id: number) => void; //Для остановки производства
  addResourceObject: () => void; //Добавление ресурсов к владению при создании нового
  removeResourceObject: (id: number) => void; //Удаление ресурсов у владения при сносе владения
  updateProductionPerHour: () => void; // Для обновления производства ресурсов в час
}

const LOCAL_STORAGE_KEY = 'resourcesStore';

const loadResourceObjects = (): ResourceObject[] => {
  const value = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (value) {
    return JSON.parse(value);
  } else {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initialResources)); // если в localStorage пусто то закидываем туда initialResources
    return initialResources;
  }
};

const saveResourceObjects = (resourceObjects: ResourceObject[]) => {
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(resourceObjects));
};

const productionIntervals: Record<
  string,
  Record<ResourceType, NodeJS.Timeout | null>
> = {};

const useResourcesStore = create<ResourcesState>((set) => {
  const resourceObjects = loadResourceObjects();

  const startProduction = (id: number, type: ResourceType) => {
    if (!productionIntervals[id]) {
      productionIntervals[id] = {
        [ResourceType.Gold]: null,
        [ResourceType.Wood]: null,
        [ResourceType.Ore]: null,
      };
    }

    if (productionIntervals[id][type]) return; // предотвращаем множественные запуски

    const resourceIndex = resourceObjects.findIndex((obj) => obj.id === id);
    const productionRate =
      resourceObjects[resourceIndex].resources[type].productionPerHour;
    const productionPerTenSecond = productionRate / 360; // обновляем каждые 10 секунд

    let accumulated = 0;

    productionIntervals[id][type] = setInterval(() => {
      accumulated += productionPerTenSecond;

      set((state) => {
        const toAdd = Math.floor(accumulated);
        if (toAdd > 0) {
          const newResources = {
            ...state.resourceObjects[resourceIndex],
            resources: {
              ...state.resourceObjects[resourceIndex].resources,
              [type]: {
                ...state.resourceObjects[resourceIndex].resources[type],
                count: state.resourceObjects[resourceIndex].resources[type].count + toAdd,
              },
            },
          };

          accumulated %= 1; // оставляем дробную часть
          const newResourceObjects = [...state.resourceObjects];
          newResourceObjects[resourceIndex] = newResources;
          saveResourceObjects(newResourceObjects);
          return { resourceObjects: newResourceObjects };
        }
        return state;
      });
    }, 10000); // обновляем каждые 10 секунд
  };

  const stopProduction = (id: number) => {
    for (const type of Object.values(ResourceType)) {
      if (productionIntervals[id] && productionIntervals[id][type]) {
        clearInterval(productionIntervals[id][type]!);
        delete productionIntervals[id][type];
      }
    }
  };

  const addResourceObject = () => {
    const newId =
      resourceObjects.length > 0
        ? Math.max(...resourceObjects.map((obj) => obj.id)) + 1
        : 1;
    const newResourceObject: ResourceObject = {
      id: newId,
      resources: { ...initialResources[0].resources }, // Копируем ресурсы из initialResources
    };

    const newResourceObjects = [...resourceObjects, newResourceObject];
    saveResourceObjects(newResourceObjects);
    set({ resourceObjects: newResourceObjects });
  };

  const removeResourceObject = (id: number) => {
    const newResourceObjects = resourceObjects.filter((obj) => obj.id !== id);
    saveResourceObjects(newResourceObjects);
    set({ resourceObjects: newResourceObjects });
  };

  const updateProductionPerHour = () => {
    set((state) => {
      const getCenterCellById = useCenterCellsStore.getState().getCenterCellById();
      const getTownshipsCellsById = useTownshipsCellStore
        .getState()
        .getTownshipsCellsById();

      const resourceProductionMap: Record<ResourceType, number> = {
        [ResourceType.Gold]: 0,
        [ResourceType.Wood]: 300,
        [ResourceType.Ore]: 0,
      };

      if (getCenterCellById) {
        const centerExtractionCells = getCenterCellById.cells.filter(
          (cell: ICellData) => cell.typeBuilding === 'Extraction',
        );

        centerExtractionCells.forEach((cell: ICellData) => {
          const buildingData = BuildingsExtraction.find(
            (building) => building.id === cell.idBuilding,
          );

          if (buildingData) {
            const levelData = buildingData.levels.find(
              (level) => level.level === cell.lvlBuilding,
            );

            if (levelData && buildingData.resource && levelData.extractionSpeed) {
              resourceProductionMap[buildingData.resource] += levelData.extractionSpeed;
            }
          }
        });
      }

      if (getTownshipsCellsById) {
        const townshipExtractionCells = getTownshipsCellsById.cells.filter(
          (cell: ICellData) => cell.typeBuilding === 'Extraction',
        );

        townshipExtractionCells.forEach((cell: ICellData) => {
          const buildingData = BuildingsExtraction.find(
            (building) => building.id === cell.idBuilding,
          );

          if (buildingData) {
            const levelData = buildingData.levels.find(
              (level) => level.level === cell.lvlBuilding,
            );

            if (levelData && buildingData.resource && levelData.extractionSpeed) {
              resourceProductionMap[buildingData.resource] += levelData.extractionSpeed;
            }
          }
        });
      }

      const newResourceObjects = state.resourceObjects.map((obj) => ({
        ...obj,
        resources: {
          [ResourceType.Gold]: {
            ...obj.resources[ResourceType.Gold],
            productionPerHour: resourceProductionMap[ResourceType.Gold],
          },
          [ResourceType.Wood]: {
            ...obj.resources[ResourceType.Wood],
            productionPerHour: resourceProductionMap[ResourceType.Wood],
          },
          [ResourceType.Ore]: {
            ...obj.resources[ResourceType.Ore],
            productionPerHour: resourceProductionMap[ResourceType.Ore],
          },
        },
      }));

      saveResourceObjects(newResourceObjects);
      return { resourceObjects: newResourceObjects };
    });
  };

  return {
    resourceObjects,
    increment: (id, type, count) => {
      set((state) => {
        const resourceIndex = state.resourceObjects.findIndex((obj) => obj.id === id);
        const newCount =
          state.resourceObjects[resourceIndex].resources[type].count + count;
        const newResources = {
          ...state.resourceObjects[resourceIndex],
          resources: {
            ...state.resourceObjects[resourceIndex].resources,
            [type]: {
              count: newCount,
              productionPerHour:
                state.resourceObjects[resourceIndex].resources[type].productionPerHour,
            },
          },
        };
        const newResourceObjects = [...state.resourceObjects];
        newResourceObjects[resourceIndex] = newResources;
        saveResourceObjects(newResourceObjects);
        return { resourceObjects: newResourceObjects };
      });
    },
    decrement: (id, type, count) => {
      set((state) => {
        const resourceIndex = state.resourceObjects.findIndex((obj) => obj.id === id);
        const newCount = Math.max(
          0,
          state.resourceObjects[resourceIndex].resources[type].count - count,
        );
        const newResources = {
          ...state.resourceObjects[resourceIndex],
          resources: {
            ...state.resourceObjects[resourceIndex].resources,
            [type]: {
              count: newCount,
              productionPerHour:
                state.resourceObjects[resourceIndex].resources[type].productionPerHour,
            },
          },
        };
        const newResourceObjects = [...state.resourceObjects];
        newResourceObjects[resourceIndex] = newResources;
        saveResourceObjects(newResourceObjects);

        return { resourceObjects: newResourceObjects };
      });
    },
    startProduction: (id, type) => startProduction(id, type),
    stopProduction: (id) => stopProduction(id),
    addResourceObject,
    removeResourceObject,
    updateProductionPerHour,
  };
});

export default useResourcesStore;
