import { create } from 'zustand';
import { wsService } from '@/services/wsService';
import { useEffect } from 'react';
import { PlayerBuilding } from '@/types/GlobalTypes';
import { Resources } from '@/types/ResourceTypes';

// Расширенный тип для данных игры
interface GameStateData {
  resources?: {
    gold?: number | { count: number };
    wood?: number | { count: number };
    ore?: number | { count: number };
  };
  buildings?: PlayerBuilding[];
  availableBuildings?: PlayerBuilding[];
  timestamp?: number;
  [key: string]: unknown;
}

export type ConstructBuildingResponse =
  | {
      success: true;
      building: PlayerBuilding;
      resources: Resources;
      buildings: PlayerBuilding[];
    }
  | {
      success: false;
      error: string;
    };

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

  // ✅ НОВОЕ: получить актуальный game-state (через ws), дождаться game-update и обновить store
  getGameState: (
    timeoutMs?: number,
  ) => Promise<
    { success: true; game: GameStateData } | { success: false; error: string }
  >;

  // ✅ НОВОЕ: refreshResources теперь async и возвращает результат
  refreshResources: (
    timeoutMs?: number,
  ) => Promise<
    { success: true; game: GameStateData } | { success: false; error: string }
  >;

  constructBuilding: (
    buildingId: number,
    location: string,
    cellPosition?: number,
  ) => Promise<ConstructBuildingResponse>;

  upgradeBuilding: (buildingId: string) => Promise<{ success: boolean; error?: string }>;
  completeBuilding: (buildingId: string) => Promise<{ success: boolean; error?: string }>;

  updateResource: (
    type: 'wood' | 'gold' | 'ore',
    amount: number,
  ) => Promise<{ success: boolean; error?: string }>;
}

// ---------------- helpers ----------------

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;

const extractGameState = (payload: unknown): GameStateData | null => {
  if (!isObject(payload)) return null;

  // ws: { type:'game-update', data: gameState }
  if ('data' in payload && isObject(payload.data)) return payload.data as GameStateData;

  // fallback
  return payload as GameStateData;
};

const extractError = (payload: unknown): string | null => {
  if (!isObject(payload)) return null;

  if (payload.type === 'error' && typeof payload.message === 'string')
    return payload.message;
  if (typeof payload.error === 'string') return payload.error;

  return null;
};

const getResourceValue = (resource: unknown): number => {
  if (typeof resource === 'number') return Math.floor(resource);
  if (isObject(resource) && 'count' in resource) {
    const count = (resource as { count: unknown }).count;
    return typeof count === 'number' ? Math.floor(count) : 0;
  }
  return 0;
};

const buildResourcesFromGameState = (gameData: GameStateData): Resources => {
  // Подстрой, если твой Resources другой.
  return {
    gold: getResourceValue(gameData.resources?.gold),
    wood: getResourceValue(gameData.resources?.wood),
    ore: getResourceValue(gameData.resources?.ore),
  } as unknown as Resources;
};

const hasConstructionActivity = (buildings: PlayerBuilding[]) =>
  buildings.some((b) => b.isConstructing || b.isQueued);

// Ждём либо ошибку, либо следующий game-update со state
const waitForGameUpdate = (timeoutMs = 7000) =>
  new Promise<{ ok: true; game: GameStateData } | { ok: false; error: string }>(
    (resolve) => {
      const onMessage = (data: unknown) => {
        const err = extractError(data);
        if (err) {
          cleanup();
          resolve({ ok: false, error: err });
          return;
        }

        const game = extractGameState(data);
        if (game && (game.buildings || game.resources || game.availableBuildings)) {
          cleanup();
          resolve({ ok: true, game });
        }
      };

      const unsubscribe = wsService.on('game-update', onMessage);

      const timer = setTimeout(() => {
        cleanup();
        resolve({ ok: false, error: 'Таймаут запроса' });
      }, timeoutMs);

      const cleanup = () => {
        clearTimeout(timer);
        unsubscribe?.();
      };
    },
  );

const applyGameStateToStore = (
  set: (partial: Partial<ResourcesState>) => void,
  game: GameStateData,
) => {
  if (game.resources) {
    set({
      gold: getResourceValue(game.resources.gold),
      wood: getResourceValue(game.resources.wood),
      ore: getResourceValue(game.resources.ore),
    });
  }
  if (Array.isArray(game.buildings)) set({ buildings: game.buildings });
  if (Array.isArray(game.availableBuildings))
    set({ availableBuildings: game.availableBuildings });
  set({ isLoading: false, lastUpdate: Date.now() });
};

// ------------------------------------------------

const useResourcesStore = create<ResourcesState>((set, get) => ({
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

  // ✅ НОВОЕ: единый метод получения состояния
  getGameState: async (timeoutMs = 7000) => {
    wsService.send('get-game-state');

    const res = await waitForGameUpdate(timeoutMs);
    if (!res.ok) return { success: false, error: res.error };

    applyGameStateToStore(set, res.game);
    return { success: true, game: res.game };
  },

  // ✅ НОВОЕ: refreshResources теперь реально ждёт обновление
  refreshResources: async (timeoutMs = 7000) => {
    return get().getGameState(timeoutMs);
  },

  constructBuilding: async (
    buildingId: number,
    location: string,
    cellPosition?: number,
  ) => {
    wsService.send('construct-building', { buildingId, location, cellPosition });

    const res = await waitForGameUpdate(7000);
    if (!res.ok) return { success: false, error: res.error };

    const game = res.game;

    // обновим store
    applyGameStateToStore(set, game);

    const buildings = Array.isArray(game.buildings) ? game.buildings : [];

    // эвристика "последнее" подходящее здание
    const created =
      buildings
        .filter((b) => b.buildingId === buildingId)
        .sort((a, b) => {
          const at = a.constructionEndTime ?? a.lastCollected ?? 0;
          const bt = b.constructionEndTime ?? b.lastCollected ?? 0;
          return bt - at;
        })[0] ?? buildings[buildings.length - 1];

    return {
      success: true,
      building: created,
      resources: buildResourcesFromGameState(game),
      buildings,
    };
  },

  upgradeBuilding: async (buildingId: string) => {
    wsService.send('upgrade-building', { buildingId });

    const res = await waitForGameUpdate(7000);
    if (!res.ok) return { success: false, error: res.error };

    applyGameStateToStore(set, res.game);
    return { success: true };
  },

  completeBuilding: async (buildingId: string) => {
    wsService.send('complete-building', { buildingId });

    const res = await waitForGameUpdate(7000);
    if (!res.ok) return { success: false, error: res.error };

    applyGameStateToStore(set, res.game);
    return { success: true };
  },

  updateResource: async (type: 'wood' | 'gold' | 'ore', amount: number) => {
    wsService.send('update-resource', { type, amount });

    const res = await waitForGameUpdate(7000);
    if (!res.ok) return { success: false, error: res.error };

    applyGameStateToStore(set, res.game);
    return { success: true };
  },
}));

// Хук для синхронизации с WebSocket + авто get-game-state
export const useResourcesSync = () => {
  const { setResources, setBuildings, setAvailableBuildings, setLoading, setLastUpdate } =
    useResourcesStore();

  useEffect(() => {
    if (wsService.getConnectionState() === 'disconnected') {
      wsService.connect();
      setLoading(true);
    }

    // ---- adaptive polling ----
    const FAST_POLL_MS = 2000; // когда есть стройки/очередь
    const SLOW_POLL_MS = 30000; // когда спокойно

    let intervalId: ReturnType<typeof setInterval> | null = null;
    let currentInterval = SLOW_POLL_MS;

    const startPolling = (ms: number) => {
      if (intervalId) clearInterval(intervalId);
      currentInterval = ms;

      intervalId = setInterval(() => {
        if (wsService.getConnectionState() === 'connected') {
          wsService.send('get-game-state');
        }
      }, ms);
    };

    startPolling(SLOW_POLL_MS);
    // --------------------------

    const handleGameUpdate = (data: unknown) => {
      const err = extractError(data);
      if (err) {
        console.error('WS error:', err);
        return;
      }

      const gameData = extractGameState(data);
      if (!gameData) {
        console.error('Invalid game-update data:', data);
        return;
      }

      if (gameData.resources) {
        setResources({
          gold: getResourceValue(gameData.resources.gold),
          wood: getResourceValue(gameData.resources.wood),
          ore: getResourceValue(gameData.resources.ore),
        });
      }

      if (Array.isArray(gameData.buildings)) {
        setBuildings(gameData.buildings);

        // township sync
        const townshipBuildings = gameData.buildings.filter(
          (b) => b.location === 'Township',
        );
        if (townshipBuildings.length > 0) {
          import('@/store/useTownshipsCellStore')
            .then((module) =>
              module.default.getState().syncWithBackend(townshipBuildings),
            )
            .catch((e: Error) => console.error('Failed to import townships store:', e));
        }

        // center sync
        const centerBuildings = gameData.buildings.filter((b) => b.location === 'Main');
        if (centerBuildings.length > 0) {
          import('@/store/useCenterCellsStore')
            .then((module) => module.default.getState().syncWithBackend(centerBuildings))
            .catch((e: Error) => console.error('Failed to import center store:', e));
        }

        // ✅ очередь строительства sync
        import('@/store/useQueueConstructionImprovementsStore')
          .then((module) =>
            module.default.getState().syncWithBackend(gameData.buildings!),
          )
          .catch(() => {});

        // ✅ ускоряем/замедляем polling
        const active = hasConstructionActivity(gameData.buildings);
        const desired = active ? FAST_POLL_MS : SLOW_POLL_MS;

        if (desired !== currentInterval) {
          startPolling(desired);
        }
      }

      if (Array.isArray(gameData.availableBuildings)) {
        setAvailableBuildings(gameData.availableBuildings);
      }

      setLoading(false);
      setLastUpdate(Date.now());
    };

    const unsubscribeGameUpdate = wsService.on('game-update', handleGameUpdate);

    const unsubscribeConnection = wsService.onConnectionChange((connected: boolean) => {
      if (connected) {
        setTimeout(() => {
          wsService.send('get-game-state');
        }, 100);
      } else {
        setLoading(true);
      }
    });

    return () => {
      unsubscribeGameUpdate();
      unsubscribeConnection();
      if (intervalId) clearInterval(intervalId);
    };
  }, [setResources, setBuildings, setAvailableBuildings, setLoading, setLastUpdate]);
};

// Основной хук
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
    refreshResources,
  } = useResourcesStore();

  return {
    gold,
    wood,
    ore,
    isLoading,
    lastUpdate,
    buildings,
    availableBuildings,

    // ✅ теперь можно await
    refreshResources,

    constructBuilding,
    upgradeBuilding,
    completeBuilding,
    updateResource,
  };
};

export default useResourcesStore;
