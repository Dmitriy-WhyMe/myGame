import { create } from 'zustand';
import { wsService } from '@/services/wsService';
import { useEffect } from 'react';
import { PlayerBuilding } from '@/types/GlobalTypes';

// Расширенный тип для данных игры
interface GameStateData {
  resources?: {
    gold?: number | { count: number };
    wood?: number | { count: number };
    ore?: number | { count: number };
  };
  buildings?: PlayerBuilding[];
  availableBuildings?: PlayerBuilding[];
  [key: string]: unknown; // Для других возможных полей
}

interface ResourcesState {
  gold: number;
  wood: number;
  ore: number;
  isLoading: boolean;
  lastUpdate: number | null;
  buildings: PlayerBuilding[];
  availableBuildings: PlayerBuilding[];

  setResources: (resources: { gold: number; wood: number; ore: number }) => void;
  setBuildings: (buildings: PlayerBuilding[]) => void;
  setAvailableBuildings: (buildings: PlayerBuilding[]) => void;
  setLoading: (loading: boolean) => void;
  setLastUpdate: (timestamp: number) => void;

  constructBuilding: (
    buildingId: number,
    location: string,
    cellPosition?: number,
  ) => Promise<{ success: boolean; error?: string }>;
  upgradeBuilding: (buildingId: string) => Promise<{ success: boolean; error?: string }>;
  completeBuilding: (buildingId: string) => Promise<{ success: boolean; error?: string }>;
  updateResource: (
    type: 'wood' | 'gold' | 'ore',
    amount: number,
  ) => Promise<{ success: boolean; error?: string }>;
}

const useResourcesStore = create<ResourcesState>((set) => ({
  gold: 0,
  wood: 0,
  ore: 0,
  isLoading: true,
  lastUpdate: null,
  buildings: [],
  availableBuildings: [],

  setResources: ({ gold, wood, ore }) =>
    set({
      gold: gold || 0,
      wood: wood || 0,
      ore: ore || 0,
      lastUpdate: Date.now(),
    }),

  setBuildings: (buildings) => set({ buildings }),
  setAvailableBuildings: (buildings) => set({ availableBuildings: buildings }),
  setLoading: (loading) => set({ isLoading: loading }),
  setLastUpdate: (timestamp) => set({ lastUpdate: timestamp }),

  constructBuilding: async (
    buildingId: number,
    location: string,
    cellPosition?: number,
  ) => {
    const result = await new Promise<{ success: boolean; error?: string }>((resolve) => {
      wsService.send('construct-building', {
        buildingId,
        location,
        cellPosition,
      });

      const unsubscribe = wsService.on('game-update', (data: unknown) => {
        // Простая проверка успеха
        if (typeof data === 'object' && data !== null) {
          const response = data as Record<string, unknown>;
          if (response.success === true) {
            resolve({ success: true });
          } else if (response.error) {
            resolve({ success: false, error: String(response.error) });
          }
        }

        unsubscribe();
      });

      setTimeout(() => {
        resolve({ success: false, error: 'Таймаут запроса' });
        unsubscribe();
      }, 5000);
    });

    return result;
  },

  upgradeBuilding: async (buildingId: string) => {
    const result = await new Promise<{ success: boolean; error?: string }>((resolve) => {
      wsService.send('upgrade-building', { buildingId });

      const unsubscribe = wsService.on('game-update', (data: unknown) => {
        if (typeof data === 'object' && data !== null) {
          const response = data as Record<string, unknown>;
          if (response.success === true) {
            resolve({ success: true });
          } else if (response.error) {
            resolve({ success: false, error: String(response.error) });
          }
        }

        unsubscribe();
      });

      setTimeout(() => {
        resolve({ success: false, error: 'Таймаут запроса' });
        unsubscribe();
      }, 5000);
    });

    return result;
  },

  completeBuilding: async (buildingId: string) => {
    const result = await new Promise<{ success: boolean; error?: string }>((resolve) => {
      wsService.send('complete-building', { buildingId });

      const unsubscribe = wsService.on('game-update', (data: unknown) => {
        if (typeof data === 'object' && data !== null) {
          const response = data as Record<string, unknown>;
          if (response.success === true) {
            resolve({ success: true });
          } else if (response.error) {
            resolve({ success: false, error: String(response.error) });
          }
        }

        unsubscribe();
      });

      setTimeout(() => {
        resolve({ success: false, error: 'Таймаут запроса' });
        unsubscribe();
      }, 5000);
    });

    return result;
  },

  updateResource: async (type: 'wood' | 'gold' | 'ore', amount: number) => {
    const result = await new Promise<{ success: boolean; error?: string }>((resolve) => {
      wsService.send('update-resource', { type, amount });

      const unsubscribe = wsService.on('game-update', (data: unknown) => {
        console.log('update-resource response:', data);

        if (typeof data === 'object' && data !== null) {
          const response = data as Record<string, unknown>;
          if (response.success === true) {
            resolve({ success: true });
          } else if (response.error) {
            resolve({ success: false, error: String(response.error) });
          }
        }

        unsubscribe();
      });

      setTimeout(() => {
        resolve({ success: false, error: 'Таймаут запроса' });
        unsubscribe();
      }, 5000);
    });

    return result;
  },
}));

// Хук для синхронизации с WebSocket
export const useResourcesSync = () => {
  const { setResources, setBuildings, setAvailableBuildings, setLoading, setLastUpdate } =
    useResourcesStore();

  useEffect(() => {
    // Подключение при монтировании
    if (wsService.getConnectionState() === 'disconnected') {
      wsService.connect();
      setLoading(true);
    }

    // Обработчик обновления игры
    const handleGameUpdate = (data: unknown) => {
      // Проверяем, что data - объект
      if (typeof data !== 'object' || data === null) {
        console.error('Invalid game-update data:', data);
        return;
      }

      const response = data as Record<string, unknown>;
      const gameData = (response.data || response) as GameStateData;

      // Обработка ресурсов
      if (gameData.resources) {
        const getResourceValue = (resource: unknown): number => {
          if (typeof resource === 'number') return Math.floor(resource);
          if (typeof resource === 'object' && resource !== null && 'count' in resource) {
            const count = (resource as { count: unknown }).count;
            return typeof count === 'number' ? Math.floor(count) : 0;
          }
          return 0;
        };

        const resources = {
          gold: getResourceValue(gameData.resources.gold),
          wood: getResourceValue(gameData.resources.wood),
          ore: getResourceValue(gameData.resources.ore),
        };
        setResources(resources);
      }

      // Обработка зданий
      if (Array.isArray(gameData.buildings)) {
        setBuildings(gameData.buildings);

        // Синхронизируем с townships store
        const townshipBuildings = gameData.buildings.filter(
          (b: PlayerBuilding) => b.location === 'Township',
        );

        if (townshipBuildings.length > 0) {
          import('@/store/useTownshipsCellStore')
            .then((module) => {
              const townshipsStore = module.default.getState();
              townshipsStore.syncWithBackend(townshipBuildings);
            })
            .catch((err: Error) => {
              console.error('Failed to import townships store:', err);
            });
        }

        // Синхронизируем с center store
        const centerBuildings = gameData.buildings.filter(
          (b: PlayerBuilding) => b.location === 'Main',
        );

        if (centerBuildings.length > 0) {
          import('@/store/useCenterCellsStore')
            .then((module) => {
              const centerStore = module.default.getState();
              centerStore.syncWithBackend(centerBuildings);
            })
            .catch((err: Error) => {
              console.error('Failed to import center store:', err);
            });
        }
      }

      // Обработка доступных зданий
      if (Array.isArray(gameData.availableBuildings)) {
        setAvailableBuildings(gameData.availableBuildings);
      } else if (Array.isArray(response.availableBuildings)) {
        console.log(
          'Available buildings in response root:',
          response.availableBuildings.length,
        );
        setAvailableBuildings(response.availableBuildings as PlayerBuilding[]);
      }

      setLoading(false);
      setLastUpdate(Date.now());
    };

    // Подписка на сообщения
    const unsubscribeGameUpdate = wsService.on('game-update', handleGameUpdate);

    // Отправляем запрос при подключении
    const unsubscribeConnection = wsService.onConnectionChange((connected: boolean) => {
      if (connected) {
        setTimeout(() => {
          wsService.send('get-game-state');
        }, 100);
      } else {
        setLoading(true);
      }
    });

    // Периодический запрос
    const intervalId = setInterval(() => {
      if (wsService.getConnectionState() === 'connected') {
        wsService.send('get-game-state');
      }
    }, 30000);

    return () => {
      unsubscribeGameUpdate();
      unsubscribeConnection();
      clearInterval(intervalId);
    };
  }, [setResources, setBuildings, setAvailableBuildings, setLoading, setLastUpdate]);
};

// Основной хук для использования
export const useResources = () => {
  const {
    gold,
    wood,
    ore,
    isLoading,
    lastUpdate,
    buildings,
    availableBuildings,
    constructBuilding,
    upgradeBuilding,
    completeBuilding,
    updateResource,
  } = useResourcesStore();

  return {
    // Ресурсы
    gold,
    wood,
    ore,

    // Статус
    isLoading,
    lastUpdate,

    // Здания
    buildings,
    availableBuildings,

    // Действия
    refreshResources: () => {
      console.log('Manual refresh requested');
      wsService.send('get-game-state');
    },
    constructBuilding,
    upgradeBuilding,
    completeBuilding,
    updateResource,
  };
};

export default useResourcesStore;
