import { create } from 'zustand';
import { wsService } from '@/services/wsService';
import { useEffect } from 'react';
import { PlayerBuilding } from '@/types/GlobalTypes';
import { ResourceType } from '@/types/ResourceTypes';
import useSpyViewStore from './useSpyViewStore';

type ResourcePayload =
  | number
  | {
      count?: number;
      productionPerHour?: number;
      maxCapacity?: number;
    };

interface GameStateData {
  resources?: {
    gold?: ResourcePayload;
    wood?: ResourcePayload;
    ore?: ResourcePayload;
  };

  buildings?: PlayerBuilding[];
  availableBuildings?: unknown;
  buildingsCatalog?: unknown;
  catalog?: unknown;
  construction?: unknown;

  timestamp?: number;
  [key: string]: unknown;
}

type ResourceBalances = Record<ResourceType, number>;

export type ConstructBuildingResponse =
  | {
      success: true;
      building: PlayerBuilding;
      resources: ResourceBalances;
      buildings: PlayerBuilding[];
    }
  | { success: false; error: string };

interface ResourcesState {
  gold: number;
  wood: number;
  ore: number;

  goldPerHour: number;
  woodPerHour: number;
  orePerHour: number;

  goldMax: number;
  woodMax: number;
  oreMax: number;

  warehouseCapacity: number;

  isLoading: boolean;
  lastUpdate: number | null;

  setResources: (resources: {
    gold: number;
    wood: number;
    ore: number;
    goldPerHour?: number;
    woodPerHour?: number;
    orePerHour?: number;
    goldMax?: number;
    woodMax?: number;
    oreMax?: number;
    warehouseCapacity?: number;
  }) => void;

  setLoading: (loading: boolean) => void;
  setLastUpdate: (timestamp: number) => void;

  getGameState: (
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

  deleteBuilding: (
    buildingId: string | number,
  ) => Promise<{ success: boolean; error?: string }>;
}

// ---------------- helpers ----------------

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;

const isString = (v: unknown): v is string => typeof v === 'string';
const isNumber = (v: unknown): v is number => typeof v === 'number';

const extractGameState = (payload: unknown): GameStateData | null => {
  if (!isObject(payload)) return null;
  if ('data' in payload && isObject(payload.data)) return payload.data as GameStateData;
  return payload as GameStateData;
};

const extractError = (payload: unknown): string | null => {
  if (!isObject(payload)) return null;

  if (payload.type === 'error' && isString(payload.message)) return payload.message;
  if (isString(payload.error)) return payload.error;

  return null;
};

const getResourceCount = (resource: unknown): number => {
  if (isNumber(resource)) return Math.floor(resource);

  if (isObject(resource) && 'count' in resource) {
    const count = resource.count;
    return isNumber(count) ? Math.floor(count) : 0;
  }

  return 0;
};

const getResourcePerHour = (resource: unknown): number => {
  if (isObject(resource) && 'productionPerHour' in resource) {
    const v = resource.productionPerHour;
    return isNumber(v) ? Math.floor(v) : 0;
  }
  return 0;
};

const getResourceMax = (resource: unknown): number => {
  if (isObject(resource) && 'maxCapacity' in resource) {
    const v = resource.maxCapacity;
    return isNumber(v) ? v : 0;
  }
  return 0;
};

const calcWarehouseCapacity = (gameData: GameStateData): number => {
  const g = getResourceMax(gameData.resources?.gold);
  const w = getResourceMax(gameData.resources?.wood);
  const o = getResourceMax(gameData.resources?.ore);

  const sum = g + w + o;

  return sum > 0 ? Math.round(sum) : 0;
};

const buildBalancesFromGameState = (gameData: GameStateData): ResourceBalances => ({
  [ResourceType.Gold]: getResourceCount(gameData.resources?.gold),
  [ResourceType.Wood]: getResourceCount(gameData.resources?.wood),
  [ResourceType.Ore]: getResourceCount(gameData.resources?.ore),
});

type WaitResult = { ok: true; game: GameStateData } | { ok: false; error: string };

const waitForGameUpdate = (timeoutMs = 7000) =>
  new Promise<WaitResult>((resolve) => {
    const cleanup = () => {
      clearTimeout(timer);
      unsubscribe?.();
    };

    const onMessage = (data: unknown) => {
      const err = extractError(data);
      if (err) {
        cleanup();
        resolve({ ok: false, error: err });
        return;
      }

      const game = extractGameState(data);
      if (
        game &&
        (game.buildings ||
          game.resources ||
          game.availableBuildings ||
          game.buildingsCatalog ||
          game.catalog)
      ) {
        cleanup();
        resolve({ ok: true, game });
      }
    };

    const unsubscribe = wsService.on('game-update', onMessage);

    const timer = setTimeout(() => {
      cleanup();
      resolve({ ok: false, error: 'Таймаут запроса' });
    }, timeoutMs);
  });

const applyResourcesToStore = (
  set: (partial: Partial<ResourcesState>) => void,
  game: GameStateData,
) => {
  if (game.resources) {
    const gold = getResourceCount(game.resources.gold);
    const wood = getResourceCount(game.resources.wood);
    const ore = getResourceCount(game.resources.ore);

    const goldPerHour = getResourcePerHour(game.resources.gold);
    const woodPerHour = getResourcePerHour(game.resources.wood);
    const orePerHour = getResourcePerHour(game.resources.ore);

    const goldMax = getResourceMax(game.resources.gold);
    const woodMax = getResourceMax(game.resources.wood);
    const oreMax = getResourceMax(game.resources.ore);

    const warehouseCapacity = calcWarehouseCapacity(game);

    set({
      gold,
      wood,
      ore,
      goldPerHour,
      woodPerHour,
      orePerHour,
      goldMax,
      woodMax,
      oreMax,
      warehouseCapacity,
    });
  }

  set({ isLoading: false, lastUpdate: Date.now() });
};

type BuildingsStoreAPI = {
  getState: () => {
    setBuildings?: (buildings: PlayerBuilding[]) => void;
    syncCellsWithBackend?: (buildings: PlayerBuilding[]) => void;
    setCatalog?: (catalog: unknown) => void;
    setMainBuildingLvl?: (lvl: number) => void;
    setConstructionConfig?: (cfg: {
      speedMultiplier?: number;
      maxParallel?: number;
    }) => void;
  };
};

type QueueStoreAPI = {
  getState: () => {
    syncWithBackend: (buildings: PlayerBuilding[]) => void;
  };
};

const applyBuildingsToBuildingsStore = async (game: GameStateData) => {
  if (
    !game.buildings &&
    !game.availableBuildings &&
    !game.buildingsCatalog &&
    !game.catalog &&
    !game.construction &&
    typeof game.mainBuildingLvl !== 'number'
  )
    return;

  try {
    const mod = (await import('@/store/useBuildingsStore')) as unknown as {
      default: BuildingsStoreAPI;
    };

    const store = mod.default.getState?.();
    if (!store) return;

    if (Array.isArray(game.buildings)) {
      store.setBuildings?.(game.buildings);
      store.syncCellsWithBackend?.(game.buildings);
    }

    if (typeof game.mainBuildingLvl === 'number') {
      store.setMainBuildingLvl?.(game.mainBuildingLvl);
    }

    if (isObject(game.construction)) {
      store.setConstructionConfig?.({
        speedMultiplier: isNumber(game.construction.speedMultiplier)
          ? game.construction.speedMultiplier
          : undefined,
        maxParallel: isNumber(game.construction.maxParallel)
          ? game.construction.maxParallel
          : undefined,
      });
    }

    const rawCatalog =
      game.buildingsCatalog ?? game.availableBuildings ?? game.catalog ?? null;

    if (rawCatalog) {
      store.setCatalog?.(rawCatalog);
    }
  } catch {
    // ignore
  }
};

// ------------------------------------------------

const useResourcesStore = create<ResourcesState>((set) => ({
  gold: 0,
  wood: 0,
  ore: 0,

  goldPerHour: 0,
  woodPerHour: 0,
  orePerHour: 0,

  goldMax: 0,
  woodMax: 0,
  oreMax: 0,

  warehouseCapacity: 0,

  isLoading: true,
  lastUpdate: null,

  setResources: ({
    gold,
    wood,
    ore,
    goldPerHour,
    woodPerHour,
    orePerHour,
    goldMax,
    woodMax,
    oreMax,
    warehouseCapacity,
  }) =>
    set({
      gold: Math.floor(gold || 0),
      wood: Math.floor(wood || 0),
      ore: Math.floor(ore || 0),

      goldPerHour: goldPerHour || 0,
      woodPerHour: woodPerHour || 0,
      orePerHour: orePerHour || 0,

      goldMax: goldMax || 0,
      woodMax: woodMax || 0,
      oreMax: oreMax || 0,

      warehouseCapacity: warehouseCapacity || 0,

      lastUpdate: Date.now(),
    }),

  setLoading: (loading) => set({ isLoading: loading }),
  setLastUpdate: (timestamp) => set({ lastUpdate: timestamp }),

  getGameState: async (timeoutMs = 7000) => {
    wsService.send('get-game-state');

    const res = await waitForGameUpdate(timeoutMs);
    if (!res.ok) return { success: false, error: res.error };

    applyResourcesToStore(set, res.game);
    await applyBuildingsToBuildingsStore(res.game);

    return { success: true, game: res.game };
  },

  constructBuilding: async (buildingId, location, cellPosition) => {
    wsService.send('construct-building', { buildingId, location, cellPosition });

    const res = await waitForGameUpdate(7000);
    if (!res.ok) return { success: false, error: res.error };

    const game = res.game;

    applyResourcesToStore(set, game);
    await applyBuildingsToBuildingsStore(game);

    const buildings = Array.isArray(game.buildings) ? game.buildings : [];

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
      resources: buildBalancesFromGameState(game),
      buildings,
    };
  },

  upgradeBuilding: async (buildingId) => {
    wsService.send('upgrade-building', { buildingId });

    const res = await waitForGameUpdate(7000);
    if (!res.ok) return { success: false, error: res.error };

    applyResourcesToStore(set, res.game);
    await applyBuildingsToBuildingsStore(res.game);
    return { success: true };
  },

  completeBuilding: async (buildingId) => {
    wsService.send('complete-building', { buildingId });

    const res = await waitForGameUpdate(7000);
    if (!res.ok) return { success: false, error: res.error };

    applyResourcesToStore(set, res.game);
    await applyBuildingsToBuildingsStore(res.game);
    return { success: true };
  },

  deleteBuilding: async (buildingId) => {
    wsService.send('delete-building', { buildingId: String(buildingId) });

    const res = await waitForGameUpdate(7000);
    if (!res.ok) return { success: false, error: res.error };

    applyResourcesToStore(set, res.game);
    await applyBuildingsToBuildingsStore(res.game);
    return { success: true };
  },
}));

export const useResourcesSync = () => {
  const { setResources, setLoading, setLastUpdate } = useResourcesStore();

  useEffect(() => {
    if (wsService.getConnectionState() === 'disconnected') {
      wsService.connect();
      setLoading(true);
    }

    const handleGameUpdate = (data: unknown) => {
      if (useSpyViewStore.getState().isViewing) return;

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
        const gold = getResourceCount(gameData.resources.gold);
        const wood = getResourceCount(gameData.resources.wood);
        const ore = getResourceCount(gameData.resources.ore);

        const goldPerHour = getResourcePerHour(gameData.resources.gold);
        const woodPerHour = getResourcePerHour(gameData.resources.wood);
        const orePerHour = getResourcePerHour(gameData.resources.ore);

        const goldMax = getResourceMax(gameData.resources.gold);
        const woodMax = getResourceMax(gameData.resources.wood);
        const oreMax = getResourceMax(gameData.resources.ore);

        const warehouseCapacity = calcWarehouseCapacity(gameData);

        setResources({
          gold,
          wood,
          ore,
          goldPerHour,
          woodPerHour,
          orePerHour,
          goldMax,
          woodMax,
          oreMax,
          warehouseCapacity,
        });
      }

      applyBuildingsToBuildingsStore(gameData).catch(() => {});

      if (Array.isArray(gameData.buildings)) {
        import('@/store/useQueueConstructionImprovementsStore')
          .then((module) => {
            const queue = (module.default as unknown as QueueStoreAPI).getState();
            queue.syncWithBackend(gameData.buildings!);
          })
          .catch(() => {});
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
    };
  }, [setResources, setLoading, setLastUpdate]);
};

export const useResources = () => {
  const {
    gold,
    wood,
    ore,

    goldPerHour,
    woodPerHour,
    orePerHour,

    goldMax,
    woodMax,
    oreMax,

    warehouseCapacity,

    isLoading,
    lastUpdate,
    constructBuilding,
    upgradeBuilding,
    completeBuilding,
    deleteBuilding,
  } = useResourcesStore();

  return {
    gold,
    wood,
    ore,

    goldPerHour,
    woodPerHour,
    orePerHour,

    goldMax,
    woodMax,
    oreMax,

    warehouseCapacity,

    isLoading,
    lastUpdate,
    constructBuilding,
    upgradeBuilding,
    completeBuilding,
    deleteBuilding,
  };
};

export default useResourcesStore;
