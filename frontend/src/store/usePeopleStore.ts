import { create } from 'zustand';
import { wsService } from '@/services/wsService';
import { useEffect } from 'react';
import useSpyViewStore from './useSpyViewStore';

export type PeoplePayload =
  | number
  | {
      count?: number; // свободные (уже учитывает workersOccupied + buildersOccupied на сервере)
      totalCount?: number; // всего
      workersOccupied?: number; // занято рабочими (добыча)
      buildersOccupied?: number; // ✅ занято строителями (стройка/улучшения)
      productionPerHour?: number;
      maxCapacity?: number;
    };

interface GameStateData {
  people?: PeoplePayload;

  resources?: unknown;
  buildings?: unknown;
  availableBuildings?: unknown;
  buildingsCatalog?: unknown;
  catalog?: unknown;

  timestamp?: number;
  [key: string]: unknown;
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

const getPeopleValue = (
  people: unknown,
  key: keyof NonNullable<Exclude<PeoplePayload, number>>,
): number => {
  if (isNumber(people)) {
    if (key === 'totalCount' || key === 'count') return Math.floor(people);
    return 0;
  }

  if (isObject(people) && key in people) {
    const v = (people as Record<string, unknown>)[key as string];
    return isNumber(v) ? (key === 'maxCapacity' ? v : Math.floor(v)) : 0;
  }

  return 0;
};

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
        (game.people ||
          game.resources ||
          game.buildings ||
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

const applyPeopleToStore = (
  set: (partial: Partial<PeopleState>) => void,
  game: GameStateData,
) => {
  if (!game.people) {
    set({ isLoading: false, lastUpdate: Date.now() });
    return;
  }

  const total = getPeopleValue(game.people, 'totalCount');
  const free = getPeopleValue(game.people, 'count');
  const workers = getPeopleValue(game.people, 'workersOccupied');
  const builders = getPeopleValue(game.people, 'buildersOccupied'); // ✅ NEW

  const perHour = getPeopleValue(game.people, 'productionPerHour');
  const max = getPeopleValue(game.people, 'maxCapacity');

  set({
    total,
    free,
    workers,
    builders,

    perHour,
    max,

    isLoading: false,
    lastUpdate: Date.now(),
  });
};

// ------------------------------------------------

export interface PeopleState {
  total: number;
  free: number;
  workers: number;
  builders: number;

  perHour: number;
  max: number;

  isLoading: boolean;
  lastUpdate: number | null;

  setPeople: (payload: {
    total?: number;
    free?: number;
    workers?: number;
    builders?: number;
    perHour?: number;
    max?: number;
  }) => void;

  setLoading: (loading: boolean) => void;
  setLastUpdate: (timestamp: number) => void;

  getGameState: (
    timeoutMs?: number,
  ) => Promise<
    { success: true; game: GameStateData } | { success: false; error: string }
  >;
}

const usePeopleStore = create<PeopleState>((set) => ({
  total: 0,
  free: 0,
  workers: 0,
  builders: 0,

  perHour: 0,
  max: 0,

  isLoading: true,
  lastUpdate: null,

  setPeople: ({ total, free, workers, builders, perHour, max }) =>
    set({
      total: total ?? 0,
      free: free ?? 0,
      workers: workers ?? 0,
      builders: builders ?? 0,

      perHour: perHour ?? 0,
      max: max ?? 0,

      lastUpdate: Date.now(),
    }),

  setLoading: (loading) => set({ isLoading: loading }),
  setLastUpdate: (timestamp) => set({ lastUpdate: timestamp }),

  getGameState: async (timeoutMs = 7000) => {
    wsService.send('get-game-state');

    const res = await waitForGameUpdate(timeoutMs);
    if (!res.ok) return { success: false, error: res.error };

    applyPeopleToStore(set, res.game);

    return { success: true, game: res.game };
  },
}));

export const usePeopleSync = () => {
  const { setLoading, setLastUpdate } = usePeopleStore();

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

      if (gameData.people) {
        applyPeopleToStore(usePeopleStore.setState, gameData);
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
  }, [setLoading, setLastUpdate]);
};

export const usePeople = () => {
  const {
    total,
    free,
    workers,
    builders,
    perHour,
    max,
    isLoading,
    lastUpdate,
    getGameState,
  } = usePeopleStore();

  return {
    total,
    free,
    workers,
    builders,
    perHour,
    max,
    isLoading,
    lastUpdate,
    getGameState,
  };
};

export default usePeopleStore;
