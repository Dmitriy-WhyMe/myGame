import { useEffect } from 'react';
import { create } from 'zustand';
import { wsService } from '@/services/wsService';
import {
  ActiveScienceStudy,
  ScienceBranch,
  ScienceNode,
  ScienceState,
} from '@/types/ScienceTypes';

type SciencePayload = {
  productionPerHour?: number;
  activeStudy?: unknown;
  progressByScienceId?: unknown;
  completedScienceLevels?: unknown;
};

interface GameStateData {
  science?: SciencePayload;
  scienceTree?: unknown;
  timestamp?: number;
  [key: string]: unknown;
}

interface ScienceStoreState {
  sciencePerHour: number;
  activeStudy: ActiveScienceStudy | null;
  progressByScienceId: Record<string, number>;
  completedScienceLevels: Record<string, number>;
  scienceTree: ScienceBranch[];
  isLoading: boolean;
  lastUpdate: number | null;
  setScience: (science: ScienceState) => void;
  setScienceTree: (scienceTree: ScienceBranch[]) => void;
  selectScience: (scienceId: string) => void;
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

const getSciencePerHour = (science: unknown): number => {
  if (isObject(science) && isNumber(science.productionPerHour)) {
    return Math.floor(science.productionPerHour);
  }
  return 0;
};

const toStringArray = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter(isString) : [];

const normalizeActiveStudy = (value: unknown): ActiveScienceStudy | null => {
  if (!isObject(value)) return null;

  const scienceId = value.scienceId;
  const level = value.level;
  const title = value.title;
  const progress = value.progress;
  const required = value.required;
  const startedAt = value.startedAt;
  const finishAt = value.finishAt;

  if (!isString(scienceId) || !isString(title)) return null;
  if (!isNumber(level) || !isNumber(progress) || !isNumber(required) || !isNumber(startedAt)) return null;

  return {
    scienceId,
    level,
    title,
    progress,
    required,
    startedAt,
    finishAt: isNumber(finishAt) ? finishAt : null,
  };
};

const normalizeProgressByScienceId = (value: unknown): Record<string, number> => {
  if (!isObject(value)) return {};

  return Object.entries(value).reduce<Record<string, number>>((acc, [key, raw]) => {
    if (isNumber(raw)) acc[key] = raw;
    return acc;
  }, {});
};

const normalizeCompletedScienceLevels = (value: unknown): Record<string, number> => {
  if (!isObject(value)) return {};

  return Object.entries(value).reduce<Record<string, number>>((acc, [key, raw]) => {
    if (isNumber(raw)) acc[key] = raw;
    return acc;
  }, {});
};

const normalizeScienceNode = (value: unknown): ScienceNode | null => {
  if (!isObject(value)) return null;
  if (!isString(value.id) || !isString(value.title)) return null;
  if (!isString(value.description) || !Array.isArray(value.levels)) return null;

  return {
    id: value.id,
    title: value.title,
    description: value.description,
    levels: value.levels
      .map((level): ScienceNode['levels'][number] | null => {
        if (!isObject(level) || !isNumber(level.level) || !isNumber(level.cost)) {
          return null;
        }

        return {
          level: level.level,
          title: isString(level.title) ? level.title : undefined,
          description: isString(level.description) ? level.description : undefined,
          cost: level.cost,
          requires: Array.isArray(level.requires)
            ? level.requires
                .map((requirement) => {
                  if (!isObject(requirement)) return null;
                  if (!isString(requirement.scienceId) || !isNumber(requirement.level)) {
                    return null;
                  }
                  return {
                    scienceId: requirement.scienceId,
                    level: requirement.level,
                  };
                })
                .filter((requirement): requirement is { scienceId: string; level: number } =>
                  Boolean(requirement),
                )
            : [],
          effects: toStringArray(level.effects),
        };
      })
      .filter((level): level is ScienceNode['levels'][number] => Boolean(level)),
  };
};

const normalizeScienceTree = (value: unknown): ScienceBranch[] => {
  if (!Array.isArray(value)) return [];

  return value
    .map((branch): ScienceBranch | null => {
      if (!isObject(branch)) return null;
      if (!isString(branch.id) || !isString(branch.title)) return null;
      if (!isString(branch.description) || !Array.isArray(branch.sciences)) return null;

      return {
        id: branch.id,
        title: branch.title,
        description: branch.description,
        sciences: branch.sciences
          .map((science) => normalizeScienceNode(science))
          .filter((science): science is ScienceNode => Boolean(science)),
      };
    })
    .filter((branch): branch is ScienceBranch => Boolean(branch));
};

const useScienceStore = create<ScienceStoreState>((set) => ({
  sciencePerHour: 0,
  activeStudy: null,
  progressByScienceId: {},
  completedScienceLevels: {},
  scienceTree: [],
  isLoading: true,
  lastUpdate: null,

  setScience: ({
    productionPerHour,
    activeStudy,
    progressByScienceId,
    completedScienceLevels,
  }) =>
    set({
      sciencePerHour: productionPerHour || 0,
      activeStudy,
      progressByScienceId,
      completedScienceLevels,
      lastUpdate: Date.now(),
    }),

  setScienceTree: (scienceTree) => set({ scienceTree }),
  selectScience: (scienceId) => {
    wsService.send('select-science', { scienceId });
  },
  setLoading: (loading) => set({ isLoading: loading }),
  setLastUpdate: (timestamp) => set({ lastUpdate: timestamp }),
}));

export const useScienceSync = () => {
  const { setScience, setScienceTree, setLoading, setLastUpdate } =
    useScienceStore();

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
      if (!gameData) return;

      if (gameData.scienceTree) {
        setScienceTree(normalizeScienceTree(gameData.scienceTree));
      }

      if (gameData.science == null) return;

      setScience({
        productionPerHour: getSciencePerHour(gameData.science),
        activeStudy: normalizeActiveStudy(gameData.science.activeStudy),
        progressByScienceId: normalizeProgressByScienceId(
          gameData.science.progressByScienceId,
        ),
        completedScienceLevels: normalizeCompletedScienceLevels(
          gameData.science.completedScienceLevels,
        ),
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
  }, [setScience, setScienceTree, setLoading, setLastUpdate]);
};

export const useScience = () => {
  const {
    sciencePerHour,
    activeStudy,
    progressByScienceId,
    completedScienceLevels,
    scienceTree,
    isLoading,
    lastUpdate,
    selectScience,
  } = useScienceStore();

  return {
    sciencePerHour,
    activeStudy,
    progressByScienceId,
    completedScienceLevels,
    scienceTree,
    isLoading,
    lastUpdate,
    selectScience,
  };
};

export default useScienceStore;
