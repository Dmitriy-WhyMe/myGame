import { useEffect } from 'react';
import { create } from 'zustand';
import { wsService } from '@/services/wsService';
import { ScienceState } from '@/types/ScienceTypes';

type SciencePayload =
  | number
  | {
      count?: number;
      productionPerHour?: number;
      maxCapacity?: number;
    };

interface GameStateData {
  science?: SciencePayload;
  timestamp?: number;
  [key: string]: unknown;
}

interface ScienceStoreState {
  science: number;
  sciencePerHour: number;
  scienceMax: number;
  isLoading: boolean;
  lastUpdate: number | null;
  setScience: (science: ScienceState) => void;
  setLoading: (loading: boolean) => void;
  setLastUpdate: (timestamp: number) => void;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;

const isNumber = (v: unknown): v is number => typeof v === 'number';
const isString = (v: unknown): v is string => typeof v === 'string';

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

const getScienceCount = (science: unknown): number => {
  if (isNumber(science)) return Math.floor(science);
  if (isObject(science) && isNumber(science.count)) return Math.floor(science.count);
  return 0;
};

const getSciencePerHour = (science: unknown): number => {
  if (isObject(science) && isNumber(science.productionPerHour)) {
    return Math.floor(science.productionPerHour);
  }
  return 0;
};

const getScienceMax = (science: unknown): number => {
  if (isObject(science) && isNumber(science.maxCapacity)) return science.maxCapacity;
  return 0;
};

const useScienceStore = create<ScienceStoreState>((set) => ({
  science: 0,
  sciencePerHour: 0,
  scienceMax: 0,
  isLoading: true,
  lastUpdate: null,

  setScience: ({ count, productionPerHour, maxCapacity }) =>
    set({
      science: count || 0,
      sciencePerHour: productionPerHour || 0,
      scienceMax: maxCapacity || 0,
      lastUpdate: Date.now(),
    }),

  setLoading: (loading) => set({ isLoading: loading }),
  setLastUpdate: (timestamp) => set({ lastUpdate: timestamp }),
}));

export const useScienceSync = () => {
  const { setScience, setLoading, setLastUpdate } = useScienceStore();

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
      if (!gameData || gameData.science == null) return;

      setScience({
        count: getScienceCount(gameData.science),
        productionPerHour: getSciencePerHour(gameData.science),
        maxCapacity: getScienceMax(gameData.science),
      });
      setLoading(false);
      setLastUpdate(Date.now());
    };

    const unsubscribeGameUpdate = wsService.on('game-update', handleGameUpdate);

    const unsubscribeConnection = wsService.onConnectionChange((connected: boolean) => {
      if (connected) {
        setTimeout(() => wsService.send('get-game-state'), 100);
      } else {
        setLoading(true);
      }
    });

    return () => {
      unsubscribeGameUpdate();
      unsubscribeConnection();
    };
  }, [setScience, setLoading, setLastUpdate]);
};

export const useScience = () => {
  const { science, sciencePerHour, scienceMax, isLoading, lastUpdate } =
    useScienceStore();

  return {
    science,
    sciencePerHour,
    scienceMax,
    isLoading,
    lastUpdate,
  };
};

export default useScienceStore;
