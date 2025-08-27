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
  startProduction: (id: number, type: ResourceType) => void; //Для начала производства, id - Владения
  stopProduction: (id: number) => void; //Для остановки производства, id - Владения
  addResourceObject: () => void; //Добавление ресурсов к владению при создании нового
  removeResourceObject: (id: number) => void; //Удаление ресурсов у владения при сносе владения
  updateProductionPerHour: (id: number) => void;
  updateProductionPerHourAll: () => void; // Для обновления производства ресурсов в час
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

    if (productionIntervals[id][type]) {
      clearInterval(productionIntervals[id][type]!); // Очищаем существующий интервал
    }

    productionIntervals[id][type] = setInterval(() => {
      set((state) => {
        const resourceIndex = state.resourceObjects.findIndex((obj) => obj.id === id);
        if (resourceIndex === -1) return state;

        const productionRate =
          state.resourceObjects[resourceIndex].resources[type].productionPerHour;
        const productionPerTenSecond = productionRate / 360;

        // Используем предыдущее значение accumulated из состояния
        const currentAccumulated =
          state.resourceObjects[resourceIndex].resources[type].accumulated || 0;
        const newAccumulated = currentAccumulated + productionPerTenSecond;
        const toAdd = Math.floor(newAccumulated);

        if (toAdd > 0) {
          const newResources = {
            ...state.resourceObjects[resourceIndex],
            resources: {
              ...state.resourceObjects[resourceIndex].resources,
              [type]: {
                ...state.resourceObjects[resourceIndex].resources[type],
                count: state.resourceObjects[resourceIndex].resources[type].count + toAdd,
                accumulated: newAccumulated % 1, // Сохраняем дробную часть
              },
            },
          };

          const newResourceObjects = [...state.resourceObjects];
          newResourceObjects[resourceIndex] = newResources;
          saveResourceObjects(newResourceObjects);
          return { resourceObjects: newResourceObjects };
        }

        // Если не добавили ресурсы, но нужно сохранить accumulated
        const newResources = {
          ...state.resourceObjects[resourceIndex],
          resources: {
            ...state.resourceObjects[resourceIndex].resources,
            [type]: {
              ...state.resourceObjects[resourceIndex].resources[type],
              accumulated: newAccumulated,
            },
          },
        };

        const newResourceObjects = [...state.resourceObjects];
        newResourceObjects[resourceIndex] = newResources;
        return { resourceObjects: newResourceObjects };
      });
    }, 10000);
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

  const updateProductionPerHour = (id: number) => {
    set((state) => {
      const resourceIndex = state.resourceObjects.findIndex((obj) => obj.id === id);
      if (resourceIndex === -1) return state;

      stopProduction(id - 1);

      const getCenterCellById = useCenterCellsStore.getState().getCenterCellById();
      const getTownshipsCellsById = useTownshipsCellStore
        .getState()
        .getTownshipsCellsById();

      const resourceProductionMap: Record<ResourceType, number> = {
        [ResourceType.Gold]: 0,
        [ResourceType.Wood]: 300,
        [ResourceType.Ore]: 0,
      };

      const processExtractionCells = (cells: ICellData[]) => {
        cells
          .filter((cell) => cell.typeBuilding === 'Extraction')
          .forEach((cell: ICellData) => {
            const buildingData = BuildingsExtraction.find(
              (building) => building.id === cell.idBuilding,
            );

            const levelData = buildingData?.levels.find(
              (level) => level.level === cell.lvlBuilding,
            );

            if (buildingData?.resource && levelData?.extractionSpeed) {
              resourceProductionMap[buildingData.resource] += levelData.extractionSpeed;
            }
          });
      };

      if (getCenterCellById && getCenterCellById.id === id) {
        processExtractionCells(getCenterCellById.cells);
      } else if (getTownshipsCellsById && getTownshipsCellsById.id === id) {
        processExtractionCells(getTownshipsCellsById.cells);
      }

      const updatedResourceObject = {
        ...state.resourceObjects[resourceIndex],
        resources: {
          [ResourceType.Gold]: {
            ...state.resourceObjects[resourceIndex].resources[ResourceType.Gold],
            productionPerHour: resourceProductionMap[ResourceType.Gold],
          },
          [ResourceType.Wood]: {
            ...state.resourceObjects[resourceIndex].resources[ResourceType.Wood],
            productionPerHour: resourceProductionMap[ResourceType.Wood],
          },
          [ResourceType.Ore]: {
            ...state.resourceObjects[resourceIndex].resources[ResourceType.Ore],
            productionPerHour: resourceProductionMap[ResourceType.Ore],
          },
        },
      };

      const newResourceObjects = [...state.resourceObjects];
      newResourceObjects[resourceIndex] = updatedResourceObject;
      saveResourceObjects(newResourceObjects);

      setTimeout(() => {
        Object.values(ResourceType).forEach((type) => {
          if (updatedResourceObject.resources[type].productionPerHour > 0) {
            startProduction(id - 1, type);
          }
        });
      }, 0);

      return { resourceObjects: newResourceObjects };
    });
  };

  const updateProductionPerHourAll = () => {
    set((state) => {
      // 1. Останавливаем все текущие производства
      state.resourceObjects.forEach((obj) => stopProduction(obj.id));

      const getCenterCellById = useCenterCellsStore.getState().getCenterCellById();
      const getTownshipsCellsById = useTownshipsCellStore
        .getState()
        .getTownshipsCellsById();

      // Инициализируем карту производства
      const resourceProductionMap: Record<ResourceType, number> = {
        [ResourceType.Gold]: 0,
        [ResourceType.Wood]: 300, // Базовое производство древесины
        [ResourceType.Ore]: 0,
      };

      // Функция для обработки клеток добычи
      const processExtractionCells = (cells: ICellData[]) => {
        cells
          .filter((cell) => cell.typeBuilding === 'Extraction')
          .forEach((cell: ICellData) => {
            const buildingData = BuildingsExtraction.find(
              (building) => building.id === cell.idBuilding,
            );

            const levelData = buildingData?.levels.find(
              (level) => level.level === cell.lvlBuilding,
            );

            if (buildingData?.resource && levelData?.extractionSpeed) {
              resourceProductionMap[buildingData.resource] += levelData.extractionSpeed;
            }
          });
      };

      // Обрабатываем клетки центра и посёлков
      if (getCenterCellById) {
        processExtractionCells(getCenterCellById.cells);
      }
      if (getTownshipsCellsById) {
        processExtractionCells(getTownshipsCellsById.cells);
      }

      // Обновляем объекты ресурсов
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

      // 2. Перезапускаем производство после обновления состояния
      setTimeout(() => {
        state.resourceObjects.forEach((obj) => {
          Object.values(ResourceType).forEach((type) => {
            if (obj.resources[type].productionPerHour > 0) {
              startProduction(obj.id, type);
            }
          });
        });
      }, 0);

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
    updateProductionPerHourAll,
  };
});

export default useResourcesStore;
