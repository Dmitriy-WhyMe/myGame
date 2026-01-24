import { create } from 'zustand';
import { PlayerBuilding, StatusBuilding, TypeBuilding } from '@/types/GlobalTypes';
import { useCenterCellsStore, useTownshipsCellStore } from './stores';

interface QueueState {
  maxQueueLength: number;
  queue: PlayerBuilding[];
  timers: Record<string, NodeJS.Timeout>; // ключ - id здания

  // Методы
  addToQueue: (
    building: Omit<PlayerBuilding, 'id' | 'isConstructing' | 'constructionEndTime'>,
  ) => boolean;
  removeFromQueue: (buildingId: string) => void;
  clearQueue: () => void;
  checkFinishedItems: () => void;
  getRemainingTime: (constructionEndTime: number) => {
    hours: number;
    minutes: number;
    seconds: number;
  };

  // Синхронизация с бэком
  syncWithBackend: (buildings: PlayerBuilding[]) => void;

  // Обновление зданий (для апгрейда и других изменений)
  updateBuildingInQueue: (buildingId: string, updates: Partial<PlayerBuilding>) => void;
}

const LOCAL_STORAGE_KEY = 'constructionQueue';

const loadFromLocalStorage = (): PlayerBuilding[] => {
  if (typeof window === 'undefined') return [];

  try {
    const storedData = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (storedData) {
      return JSON.parse(storedData) as PlayerBuilding[];
    }
    return [];
  } catch (error) {
    console.error('Failed to load from localStorage:', error);
    return [];
  }
};

const saveToLocalStorage = (queue: PlayerBuilding[]) => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(queue));
  } catch (error) {
    console.error('Failed to save to localStorage:', error);
  }
};

const generateBuildingId = (): string => {
  return `local_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

const useQueueConstructionImprovementsStore = create<QueueState>((set, get) => {
  const initialQueue = loadFromLocalStorage();

  const updateQueue = (newQueue: PlayerBuilding[]) => {
    saveToLocalStorage(newQueue);
    set({ queue: newQueue });
  };

  // Функция для проверки и удаления завершенных элементов
  const checkFinishedItems = () => {
    const now = Date.now();
    const { queue, timers } = get();
    let needsUpdate = false;

    const newQueue = queue.filter((building) => {
      if (building.isConstructing && building.constructionEndTime) {
        const isFinished = building.constructionEndTime <= now;

        if (isFinished) {
          console.log(`Building ${building.id} construction finished`);

          // Очищаем таймер если существует
          if (timers[building.id]) {
            clearTimeout(timers[building.id]);
            delete timers[building.id];
          }
          needsUpdate = true;

          // Обновляем здание - завершаем строительство
          const updatedBuilding: PlayerBuilding = {
            ...building,
            isConstructing: false,
            constructionEndTime: undefined,
            level: building.level || 1,
          };

          // Уведомляем соответствующий store об окончании строительства
          if (building.location === 'Main') {
            useCenterCellsStore
              .getState()
              .buildingImprovements(building.cellPosition || 1, updatedBuilding.level);
          } else if (building.location === 'Township') {
            useTownshipsCellStore
              .getState()
              .buildingImprovements(building.cellPosition || 1, updatedBuilding.level);
          }

          return false; // Удаляем из очереди
        }
      }
      return true; // Оставляем в очереди
    });

    if (needsUpdate) {
      console.log('Queue updated, removing finished buildings');
      const newTimers = { ...timers };

      // Удаляем завершенные здания из таймеров
      queue.forEach((building) => {
        if (
          building.isConstructing &&
          building.constructionEndTime &&
          building.constructionEndTime <= now
        ) {
          delete newTimers[building.id];
        }
      });

      set({ queue: newQueue, timers: newTimers });
      saveToLocalStorage(newQueue);
    }
  };

  // Функция для расчета оставшегося времени
  const getRemainingTime = (constructionEndTime: number) => {
    const now = Date.now();
    const diff = constructionEndTime - now;

    if (diff <= 0) {
      return { hours: 0, minutes: 0, seconds: 0 };
    }

    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

    return { hours, minutes, seconds };
  };

  // Инициализация таймеров для существующих элементов при загрузке store
  if (typeof window !== 'undefined') {
    const now = Date.now();
    const initialTimers: Record<string, NodeJS.Timeout> = {};

    initialQueue.forEach((building) => {
      if (building.isConstructing && building.constructionEndTime) {
        const timeUntilFinish = building.constructionEndTime - now;

        if (timeUntilFinish > 0) {
          const timer = setTimeout(() => {
            get().checkFinishedItems();
          }, timeUntilFinish);

          initialTimers[building.id] = timer;
        }
      }
    });

    // Возвращаем начальное состояние
    return {
      maxQueueLength: 4,
      queue: initialQueue,
      timers: initialTimers,

      addToQueue: (buildingData) => {
        const { queue, maxQueueLength } = get();

        // Проверяем, не превышен ли лимит очереди
        if (queue.length >= maxQueueLength) {
          console.warn('Queue is full');
          return false;
        }

        // Проверяем, нет ли уже строительства на этой ячейке
        const exists = queue.some(
          (existing) =>
            existing.cellPosition === buildingData.cellPosition &&
            existing.location === buildingData.location,
        );
        if (exists) {
          console.warn('Building in this location is already in queue');
          return false;
        }

        // Создаем новое здание
        const constructionTime = 3600 * 1000; // 1 час в миллисекундах
        const now = Date.now();
        const newBuilding: PlayerBuilding = {
          ...buildingData,
          id: generateBuildingId(),
          isConstructing: true,
          constructionEndTime: now + constructionTime,
          level: buildingData.level || 1,
          lastCollected: buildingData.lastCollected || now,
        };

        // Обновляем состояние ячейки (начало строительства)
        if (buildingData.location === 'Main') {
          useCenterCellsStore
            .getState()
            .buildingConstruction(
              buildingData.cellPosition || 1,
              buildingData.buildingId,
              buildingData.type === 'Extraction'
                ? TypeBuilding.Extraction
                : TypeBuilding.null,
              StatusBuilding.Сonstruction,
            );
        } else if (buildingData.location === 'Township') {
          useTownshipsCellStore
            .getState()
            .buildingСonstruction(
              buildingData.cellPosition || 1,
              buildingData.buildingId,
              buildingData.type === 'Extraction'
                ? TypeBuilding.Extraction
                : TypeBuilding.null,
              StatusBuilding.Сonstruction,
            );
        }

        // Устанавливаем таймер для нового здания
        if (newBuilding.constructionEndTime) {
          const timeUntilFinish = newBuilding.constructionEndTime - now;
          if (timeUntilFinish > 0) {
            const timer = setTimeout(() => {
              get().checkFinishedItems();
              console.log('Building construction completed');
            }, timeUntilFinish);

            set((state) => ({
              timers: {
                ...state.timers,
                [newBuilding.id]: timer,
              },
            }));
          }
        }

        // Обновляем состояние
        const newQueue = [...queue, newBuilding];
        set({ queue: newQueue });
        saveToLocalStorage(newQueue);

        // Здесь можно отправить запрос на бэк для синхронизации
        // wsService.send('start-construction', newBuilding);

        return true;
      },

      removeFromQueue: (buildingId) => {
        const { queue, timers } = get();

        // Очищаем таймер если существует
        if (timers[buildingId]) {
          clearTimeout(timers[buildingId]);
          set((state) => {
            const newTimers = { ...state.timers };
            delete newTimers[buildingId];
            return { timers: newTimers };
          });
        }

        // Находим удаляемое здание
        const buildingToRemove = queue.find((b) => b.id === buildingId);
        if (buildingToRemove) {
          // Сбрасываем состояние ячейки
          if (buildingToRemove.location === 'Main') {
            useCenterCellsStore
              .getState()
              .buildingRemove(buildingToRemove.cellPosition || 1);
          } else if (buildingToRemove.location === 'Township') {
            useTownshipsCellStore
              .getState()
              .buildingRemove(buildingToRemove.cellPosition || 1);
          }
        }

        // Удаляем здание из очереди
        const newQueue = queue.filter((building) => building.id !== buildingId);
        updateQueue(newQueue);

        // Здесь можно отправить запрос на бэк для отмены строительства
        // wsService.send('cancel-construction', { buildingId });
      },

      clearQueue: () => {
        // Очищаем все таймеры
        const { timers } = get();
        Object.values(timers).forEach((timer) => clearTimeout(timer));

        // Сбрасываем все ячейки
        const { queue } = get();
        queue.forEach((building) => {
          if (building.location === 'Main') {
            useCenterCellsStore.getState().buildingRemove(building.cellPosition || 1);
          } else if (building.location === 'Township') {
            useTownshipsCellStore.getState().buildingRemove(building.cellPosition || 1);
          }
        });

        set({ queue: [], timers: {} });
        saveToLocalStorage([]);
      },

      checkFinishedItems,
      getRemainingTime,

      updateBuildingInQueue: (buildingId, updates) => {
        const { queue } = get();
        const buildingIndex = queue.findIndex((b) => b.id === buildingId);

        if (buildingIndex !== -1) {
          const updatedQueue = [...queue];
          updatedQueue[buildingIndex] = {
            ...updatedQueue[buildingIndex],
            ...updates,
          };

          set({ queue: updatedQueue });
          saveToLocalStorage(updatedQueue);
        }
      },

      // Синхронизация с данными с бэка
      syncWithBackend: (buildings: PlayerBuilding[]) => {
        const { timers } = get();

        // Очищаем текущие таймеры
        Object.values(timers).forEach((timer) => clearTimeout(timer));

        // Фильтруем только строящиеся здания для очереди
        const constructingBuildings = buildings.filter((b) => b.isConstructing);

        // Устанавливаем новые таймеры
        const now = Date.now();
        const newTimers: Record<string, NodeJS.Timeout> = {};

        constructingBuildings.forEach((building) => {
          if (building.isConstructing && building.constructionEndTime) {
            const timeUntilFinish = building.constructionEndTime - now;

            if (timeUntilFinish > 0) {
              const timer = setTimeout(() => {
                get().checkFinishedItems();
              }, timeUntilFinish);

              newTimers[building.id] = timer;
            }
          }
        });

        // Обновляем состояния ячеек
        constructingBuildings.forEach((building) => {
          if (building.isConstructing) {
            if (building.location === 'Main') {
              useCenterCellsStore
                .getState()
                .buildingConstruction(
                  building.cellPosition || 1,
                  building.buildingId,
                  building.type === 'Extraction'
                    ? TypeBuilding.Extraction
                    : TypeBuilding.null,
                  StatusBuilding.Сonstruction,
                );
            } else if (building.location === 'Township') {
              useTownshipsCellStore
                .getState()
                .buildingСonstruction(
                  building.cellPosition || 1,
                  building.buildingId,
                  building.type === 'Extraction'
                    ? TypeBuilding.Extraction
                    : TypeBuilding.null,
                  StatusBuilding.Сonstruction,
                );
            }
          }
        });

        set({ queue: constructingBuildings, timers: newTimers });
        saveToLocalStorage(constructingBuildings);
      },
    };
  }

  // Fallback для SSR
  return {
    maxQueueLength: 4,
    queue: initialQueue,
    timers: {},

    addToQueue: () => false,
    removeFromQueue: () => {},
    clearQueue: () => {},
    checkFinishedItems: () => {},
    getRemainingTime: () => ({ hours: 0, minutes: 0, seconds: 0 }),
    updateBuildingInQueue: () => {},
    syncWithBackend: () => {},
  };
});

// Хук для интеграции с бэком
export const useQueueSync = () => {
  const syncWithBackend = useQueueConstructionImprovementsStore(
    (state) => state.syncWithBackend,
  );
  const checkFinishedItems = useQueueConstructionImprovementsStore(
    (state) => state.checkFinishedItems,
  );

  return {
    syncWithBackend,
    checkFinishedItems,
  };
};

export default useQueueConstructionImprovementsStore;
