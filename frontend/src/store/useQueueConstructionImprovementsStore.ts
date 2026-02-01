import { create } from 'zustand';
import { PlayerBuilding, StatusBuilding } from '@/types/GlobalTypes';
import useResourcesStore from '@/store/useResourcesStore';
import useBuildingsStore from '@/store/useBuildingsStore';

type TimerHandle = ReturnType<typeof setTimeout>;

interface QueueState {
  maxParallel: number;
  queue: PlayerBuilding[];
  timers: Record<string, TimerHandle>;

  getRemainingTime: (constructionEndTime: number) => {
    hours: number;
    minutes: number;
    seconds: number;
  };

  syncWithBackend: (buildings: PlayerBuilding[]) => void;
  clearTimers: () => void;
}

const GRACE_MS = 800;

const keyOf = (b: PlayerBuilding) =>
  `${b.location}:${b.cellPosition}:${b.buildingId}:${b.type ?? ''}`;

const useQueueConstructionImprovementsStore = create<QueueState>((set, get) => {
  const clearTimersOnly = () => {
    const { timers } = get();
    Object.values(timers).forEach((t) => clearTimeout(t));
  };

  const clearTimers = () => {
    clearTimersOnly();
    set({ timers: {} });
  };

  const getRemainingTime = (constructionEndTime: number) => {
    const now = Date.now();
    const diff = constructionEndTime - now;

    if (diff <= 0) return { hours: 0, minutes: 0, seconds: 0 };

    const hours = Math.floor(diff / (1000 * 60 * 60));
    const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diff % (1000 * 60)) / 1000);

    return { hours, minutes, seconds };
  };

  const applyConstructionStatusToCells = (q: PlayerBuilding[]) => {
    const store = useBuildingsStore.getState();

    q.forEach((b) => {
      if (!b.cellPosition) return;

      if (b.location === 'Main' || b.location === 'Township') {
        store.buildingConstruction(
          b.location,
          b.cellPosition,
          b.buildingId,
          b.type,
          StatusBuilding.Сonstruction,
        );
      }
    });
  };

  const syncWithBackend = (buildings: PlayerBuilding[]) => {
    const now = Date.now();

    const incoming = buildings
      .filter((b) => b.isConstructing || b.isQueued)
      .map((b) => ({ ...b }));

    const prev = get().queue;

    const incomingById = new Map<string, PlayerBuilding>();
    const incomingByKey = new Map<string, PlayerBuilding>();

    for (const b of incoming) {
      incomingById.set(b.id, b);
      incomingByKey.set(keyOf(b), b);
    }

    const merged: PlayerBuilding[] = [];

    for (const b of incoming) merged.push(b);

    for (const old of prev) {
      if (incomingById.has(old.id)) continue;

      const k = keyOf(old);
      if (incomingByKey.has(k)) continue;

      const stillShouldExist =
        (old.isConstructing &&
          typeof old.constructionEndTime === 'number' &&
          old.constructionEndTime > now) ||
        old.isQueued;

      if (stillShouldExist) {
        const graceOk =
          (old.isConstructing &&
            typeof old.constructionEndTime === 'number' &&
            old.constructionEndTime - now <= GRACE_MS) ||
          true;

        if (graceOk) merged.push(old);
      }
    }

    const queue = merged
      .filter((b) => b.isConstructing || b.isQueued)
      .sort((a, b) => {
        const aActive = a.isConstructing ? 0 : 1;
        const bActive = b.isConstructing ? 0 : 1;
        if (aActive !== bActive) return aActive - bActive;

        const ap = a.queuePosition ?? 9999;
        const bp = b.queuePosition ?? 9999;
        return ap - bp;
      });

    applyConstructionStatusToCells(queue);

    clearTimersOnly();

    const timers: Record<string, TimerHandle> = {};
    for (const b of queue) {
      if (b.isConstructing && b.constructionEndTime) {
        const ms = b.constructionEndTime - now;
        if (ms > 0) {
          timers[b.id] = setTimeout(async () => {
            try {
              const res = await useResourcesStore.getState().getGameState(7000);
              if (!res.success) return;

              const buildingsSnapshot = Array.isArray(res.game.buildings)
                ? res.game.buildings
                : [];

              get().syncWithBackend(buildingsSnapshot);

              useBuildingsStore.getState().syncCellsWithBackend(buildingsSnapshot);
            } catch {
              // ignore
            }
          }, ms);
        }
      }
    }

    set({ queue, timers });
  };

  return {
    maxParallel: 4,
    queue: [],
    timers: {},

    getRemainingTime,
    syncWithBackend,
    clearTimers,
  };
});

export default useQueueConstructionImprovementsStore;
