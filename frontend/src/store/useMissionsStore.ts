import { create } from 'zustand';
import { wsService } from '@/services/wsService';
import { useEffect } from 'react';

export const KNOWN_MISSION_TARGETS = [
  'CellResearch',
  'TransportationResources',
  'Battle',
] as const;

export type KnownMissionTarget = (typeof KNOWN_MISSION_TARGETS)[number];

// string оставлен для будущего расширения новых target без ломки типов
export type MissionTarget = KnownMissionTarget | (string & {});

export interface MissionLocation {
  idProfile: string;
  titlePossession: string;
  typePossession: string;
  cellKeyPossession: string;
}

export interface playerMission {
  target: MissionTarget;
  timeMultiplier: number;
  baseGetThereTimeSec: number;
  baseReturnTimeSec: number;
  speedMode?: string;
  deathChance?: number;
  arrivalResolved?: boolean;
  battleUnits?: Record<string, number>;
  returningUnits?: Record<string, number>;
  pendingBattleLoot?: Partial<Record<'gold' | 'wood' | 'ore', number>>;
  battleReport?: { success: boolean; error?: string; winner?: string; loot?: Record<string, number>; monsterDefeated?: boolean };
  startedAt?: number;
  arrivalAt?: number;
  returnAt?: number;
  timeRemaining: string;
  getThereTime: string;
  returnTime: string;
  exitLocation: MissionLocation;
  placeArrival: MissionLocation;
}

interface GameStateData {
  missions?: unknown;

  people?: unknown;
  resources?: unknown;
  buildings?: unknown;
  availableBuildings?: unknown;
  buildingsCatalog?: unknown;
  catalog?: unknown;

  timestamp?: number;
  [key: string]: unknown;
}

interface MissionsState {
  missions: playerMission[];
  isLoading: boolean;
  lastUpdate: number | null;

  setMissions: (missions: playerMission[]) => void;
  setLoading: (loading: boolean) => void;
  setLastUpdate: (timestamp: number) => void;

  getGameState: (
    timeoutMs?: number,
  ) => Promise<
    { success: true; game: GameStateData } | { success: false; error: string }
  >;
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

const normalizeString = (value: unknown): string => {
  if (isString(value)) return value;
  if (isNumber(value)) return String(value);
  return '';
};

const normalizeNumber = (value: unknown): number => {
  if (isNumber(value)) return value;
  if (isString(value)) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

const normalizeCountRecord = (value: unknown): Record<string, number> | undefined => {
  if (!isObject(value) || Array.isArray(value)) return undefined;
  const entries = Object.entries(value);
  // Missing/corrupt data is different from an explicitly empty or zero-count army.
  if (entries.some(([key, count]) => !key || typeof count !== 'number' ||
    !Number.isSafeInteger(count) || count < 0)) return undefined;
  return Object.fromEntries(entries) as Record<string, number>;
};

const normalizePendingLoot = (value: unknown): playerMission['pendingBattleLoot'] => {
  const values = normalizeCountRecord(value);
  if (!values) return undefined;
  return Object.fromEntries(Object.entries(values)
    .filter(([type]) => ['gold', 'wood', 'ore'].includes(type)));
};

const normalizeMissionLocation = (value: unknown): MissionLocation => {
  if (!isObject(value)) {
    return {
      idProfile: '',
      titlePossession: '',
      typePossession: '',
      cellKeyPossession: '',
    };
  }

  return {
    idProfile: normalizeString(value.idProfile),
    titlePossession: normalizeString(value.titlePossession),
    typePossession: normalizeString(value.typePossession),
    cellKeyPossession: normalizeString(value.cellKeyPossession),
  };
};

const normalizeMission = (value: unknown): playerMission | null => {
  if (!isObject(value)) return null;

  const target = normalizeString(value.target);
  if (!target) return null;

  return {
    target: target as MissionTarget,
    timeMultiplier: normalizeNumber(value.timeMultiplier),
    baseGetThereTimeSec: normalizeNumber(value.baseGetThereTimeSec),
    baseReturnTimeSec: normalizeNumber(value.baseReturnTimeSec),
    speedMode: normalizeString(value.speedMode) || undefined,
    deathChance: normalizeNumber(value.deathChance) || undefined,
    arrivalResolved:
      typeof value.arrivalResolved === 'boolean' ? value.arrivalResolved : undefined,
    battleUnits: normalizeCountRecord(value.battleUnits),
    returningUnits: normalizeCountRecord(value.returningUnits),
    pendingBattleLoot: normalizePendingLoot(value.pendingBattleLoot),
    battleReport: isObject(value.battleReport)
      ? value.battleReport as playerMission['battleReport'] : undefined,
    startedAt: normalizeNumber(value.startedAt) || undefined,
    arrivalAt: normalizeNumber(value.arrivalAt) || undefined,
    returnAt: normalizeNumber(value.returnAt) || undefined,
    timeRemaining: normalizeString(value.timeRemaining),
    getThereTime: normalizeString(value.getThereTime),
    returnTime: normalizeString(value.returnTime),
    exitLocation: normalizeMissionLocation(value.exitLocation),
    placeArrival: normalizeMissionLocation(value.placeArrival),
  };
};

const normalizeMissions = (missions: unknown): playerMission[] => {
  if (!Array.isArray(missions)) return [];

  return missions
    .map((mission) => normalizeMission(mission))
    .filter((mission): mission is playerMission => Boolean(mission));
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
        (game.missions ||
          game.people ||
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

const applyMissionsToStore = (
  set: (partial: Partial<MissionsState>) => void,
  game: GameStateData,
) => {
  if (!('missions' in game)) {
    set({ isLoading: false, lastUpdate: Date.now() });
    return;
  }

  set({
    missions: normalizeMissions(game.missions),
    isLoading: false,
    lastUpdate: Date.now(),
  });
};

const useMissionsStore = create<MissionsState>((set) => ({
  missions: [],
  isLoading: true,
  lastUpdate: null,

  setMissions: (missions) => set({ missions: normalizeMissions(missions), lastUpdate: Date.now() }),
  setLoading: (loading) => set({ isLoading: loading }),
  setLastUpdate: (timestamp) => set({ lastUpdate: timestamp }),

  getGameState: async (timeoutMs = 7000) => {
    wsService.send('get-game-state');

    const res = await waitForGameUpdate(timeoutMs);
    if (!res.ok) return { success: false, error: res.error };

    applyMissionsToStore(set, res.game);

    return { success: true, game: res.game };
  },
}));

export const useMissionsSync = () => {
  const { setLoading, setLastUpdate } = useMissionsStore();

  useEffect(() => {
    if (wsService.getConnectionState() === 'disconnected') {
      wsService.connect();
      setLoading(true);
    }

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

      if ('missions' in gameData) {
        applyMissionsToStore(useMissionsStore.setState, gameData);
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

export const useMissions = () => {
  const { missions, isLoading, lastUpdate, getGameState } = useMissionsStore();

  return {
    missions,
    isLoading,
    lastUpdate,
    getGameState,
  };
};

export default useMissionsStore;
