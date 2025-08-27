import { create } from 'zustand';
import { StatusBuilding, TypeBuilding } from '@/types/GlobalTypes';
import {
  useAllPossessionsStore,
  useCenterCellsStore,
  useTownshipsCellStore,
} from './stores';
import { getCurrentMoscowTime } from '@/helpers/getCurrentMoscowTime';

interface QueueItem {
  id: number;
  idBuilding: number;
  cellNumber: number;
  buildingLocation: 'center' | 'township';
  typeBuilding: TypeBuilding;
  upgradeTime: number;
  startTime: string;
  finishTime: string;
  status?: StatusBuilding | null;
}

interface QueueGroup {
  id: number;
  items: QueueItem[];
}

interface QueueState {
  maxQueueLength: number;
  queue: QueueGroup[];
  nextId: number;
  timers: Record<number, NodeJS.Timeout>;
  addToQueue: (item: Omit<QueueItem, 'id' | 'startTime' | 'finishTime'>) => boolean;
  removeFromQueue: (itemId: number) => void;
  clearQueue: () => void;
  checkFinishedItems: () => void;
  getRemainingTime: (finishTime: string) => {
    hours: number;
    minutes: number;
    seconds: number;
  };
}

const LOCAL_STORAGE_KEY = 'constructionQueue';

const getMaxId = (queue: QueueGroup[]): number => {
  return queue.reduce((max, group) => {
    const groupMax = group.items.reduce((m, item) => Math.max(m, item.id), 0);
    return Math.max(max, groupMax);
  }, 0);
};

const loadFromLocalStorage = (): { queue: QueueGroup[]; nextId: number } => {
  if (typeof window === 'undefined') return { queue: [], nextId: 1 };

  try {
    const storedData = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (storedData) {
      const queue = JSON.parse(storedData) as QueueGroup[];
      return { queue, nextId: getMaxId(queue) + 1 };
    }
    return { queue: [], nextId: 1 };
  } catch (error) {
    console.error('Failed to load from localStorage:', error);
    return { queue: [], nextId: 1 };
  }
};

const saveToLocalStorage = (queue: QueueGroup[]) => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(queue));
  } catch (error) {
    console.error('Failed to save to localStorage:', error);
  }
};

const useQueueConstructionImprovementsStore = create<QueueState>((set, get) => {
  const { queue, nextId } = loadFromLocalStorage();

  const updateQueue = (newQueue: QueueGroup[]) => {
    saveToLocalStorage(newQueue);
    set({ queue: newQueue });
  };

  // Function to check and remove finished items
  const checkFinishedItems = () => {
    const oneHourInMs = 60 * 60 * 1000;
    const now = getCurrentMoscowTime();
    const nowTime = now.getTime() + oneHourInMs;
    const { queue, timers } = get();
    let needsUpdate = false;

    const newQueue = queue
      .map((group) => {
        const originalLength = group.items.length;

        // Filter out finished items
        const filteredItems = group.items.filter((item) => {
          const finishTime = new Date(item.finishTime).getTime() - oneHourInMs * 2;
          const isFinished = finishTime <= nowTime;

          if (isFinished) {
            console.log(`Removing finished item ${item.id} from queue`);
            // Clear timer if exists
            if (timers[item.id]) {
              clearTimeout(timers[item.id]);
            }
            needsUpdate = true;
            return false;
          }
          return true;
        });

        // Only mark as changed if items were actually removed
        if (filteredItems.length !== originalLength) {
          needsUpdate = true;
        }

        return {
          ...group,
          items: filteredItems,
        };
      })
      .filter((group) => group.items.length > 0); // Remove empty groups

    if (needsUpdate) {
      console.log('Queue updated, removing finished items');
      // Also clean up timers object
      set((state) => {
        const newTimers = { ...state.timers };
        queue.forEach((group) => {
          group.items.forEach((item) => {
            if (new Date(item.finishTime) <= now) {
              delete newTimers[item.id];
            }
          });
        });
        return { timers: newTimers };
      });
      updateQueue(newQueue);
    }
  };

  // Function to calculate remaining time
  const getRemainingTime = (finishTime: string) => {
    const now = getCurrentMoscowTime();
    const finish = new Date(finishTime);
    const diff = finish.getTime() - now.getTime() - 10800000;

    if (diff <= 0) {
      return { hours: 0, minutes: 0, seconds: 0 };
    }

    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

    return { hours, minutes, seconds };
  };

  // Initialize timers for existing items when store loads
  if (typeof window !== 'undefined') {
    queue.forEach((group) => {
      group.items.forEach((item) => {
        const finishTime = new Date(item.finishTime);
        const now = getCurrentMoscowTime();
        const timeUntilFinish = finishTime.getTime() - now.getTime();

        if (timeUntilFinish > 0) {
          const timer = setTimeout(() => {
            get().checkFinishedItems();
          }, timeUntilFinish);

          set((state) => ({
            timers: {
              ...state.timers,
              [item.id]: timer,
            },
          }));
        }
      });
    });
  }

  return {
    maxQueueLength: 4,
    queue,
    nextId,
    timers: {},

    addToQueue: (item) => {
      const { queue, maxQueueLength, nextId } = get();
      const activePossession = useAllPossessionsStore.getState().getActivePossession();

      if (!activePossession) {
        console.warn('No active possession selected');
        return false;
      }

      const totalItems = queue.reduce((sum, group) => sum + group.items.length, 0);
      if (totalItems >= maxQueueLength) {
        console.warn('Queue is full');
        return false;
      }

      let buildingQueue = queue.find((group) => group.id === activePossession.id);
      if (!buildingQueue) {
        buildingQueue = { id: activePossession.id, items: [] };
        queue.push(buildingQueue);
      }

      const exists = buildingQueue.items.some(
        (existing) =>
          existing.cellNumber === item.cellNumber &&
          existing.buildingLocation === item.buildingLocation,
      );
      if (exists) {
        console.warn('Building in this location is already in queue');
        return false;
      }

      // Create new queue item with Moscow timezone
      const now = getCurrentMoscowTime();
      const startTime = new Date(now.getTime() + 3 * 60 * 60 * 1000);
      const finishTime = new Date(startTime.getTime() + item.upgradeTime * 1000);
      const newItem: QueueItem = {
        ...item,
        id: nextId,
        startTime: startTime.toISOString(),
        finishTime: finishTime.toISOString(),
      };

      if (item.buildingLocation === 'center') {
        useCenterCellsStore
          .getState()
          .buildingСonstruction(
            item.cellNumber,
            item.idBuilding,
            item.typeBuilding,
            StatusBuilding.Сonstruction,
            buildingQueue.id,
          );
      } else {
        useTownshipsCellStore
          .getState()
          .buildingСonstruction(
            item.cellNumber,
            item.idBuilding,
            item.typeBuilding,
            StatusBuilding.Сonstruction,
            buildingQueue.id,
          );
      }

      // Set timer for the new item
      const timeUntilFinish = finishTime.getTime() - now.getTime() - 10800000;
      if (timeUntilFinish > 0) {
        const timer = setTimeout(() => {
          get().checkFinishedItems();
          console.log('Здание построено');

          if (item.buildingLocation === 'center') {
            useCenterCellsStore
              .getState()
              .buildingСonstruction(
                item.cellNumber,
                item.idBuilding,
                item.typeBuilding,
                null,
                buildingQueue.id,
              );
          } else {
            useTownshipsCellStore
              .getState()
              .buildingСonstruction(
                item.cellNumber,
                item.idBuilding,
                item.typeBuilding,
                null,
                buildingQueue.id,
              );
          }
        }, timeUntilFinish);

        set((state) => ({
          timers: {
            ...state.timers,
            [newItem.id]: timer,
          },
        }));
      }

      // Update state
      const newQueue = [...queue];
      buildingQueue.items.push(newItem);

      set({
        queue: newQueue,
        nextId: nextId + 1,
      });
      saveToLocalStorage(newQueue);

      return true;
    },

    removeFromQueue: (itemId) => {
      const activePossession = useAllPossessionsStore.getState().getActivePossession();
      const { queue, timers } = get();

      // Clear the timer if it exists
      if (timers[itemId]) {
        clearTimeout(timers[itemId]);
        set((state) => {
          const newTimers = { ...state.timers };
          delete newTimers[itemId];
          return { timers: newTimers };
        });
      }

      const newQueue = queue
        .map((group) => {
          if (group.id === activePossession?.id) {
            return {
              ...group,
              items: group.items.filter((item) => item.id !== itemId),
            };
          }
          return group;
        })
        .filter((group) => group.items.length > 0);

      updateQueue(newQueue);
    },

    clearQueue: () => {
      // Clear all timers
      const { timers } = get();
      Object.values(timers).forEach((timer) => clearTimeout(timer));

      set({ queue: [], nextId: 1, timers: {} });
      saveToLocalStorage([]);
    },

    checkFinishedItems,
    getRemainingTime,
  };
});

export default useQueueConstructionImprovementsStore;
