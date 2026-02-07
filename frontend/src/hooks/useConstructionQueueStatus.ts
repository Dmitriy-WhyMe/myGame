import { useEffect, useMemo, useState } from 'react';

import { useQueueConstructionImprovementsStore } from '@/store/stores';

type RemainingTime = { hours: number; minutes: number; seconds: number };
const ZERO_TIME: RemainingTime = { hours: 0, minutes: 0, seconds: 0 };

type Species = 'grid' | 'cells' | 'buildingLevels' | string;

type BaseOptions = {
  enabled?: boolean;
  species?: Species;
};

type ByBuildingIdOptions = BaseOptions & {
  mode: 'byBuildingId';
  buildingId: number;
};

type ByCellOptions = BaseOptions & {
  mode: 'byCell';
  location: 'Main' | 'Township';
  cellPosition: number;
  buildingId?: number;
};

export type UseConstructionQueueStatusOptions = ByBuildingIdOptions | ByCellOptions;

export function useConstructionQueueStatus(options: UseConstructionQueueStatusOptions) {
  const queue = useQueueConstructionImprovementsStore((s) => s.queue);
  const getRemainingTime = useQueueConstructionImprovementsStore(
    (s) => s.getRemainingTime,
  );

  const enabled = options.enabled ?? true;

  const [remainingTime, setRemainingTime] = useState<RemainingTime>(ZERO_TIME);

  const currentQueueItem = useMemo(() => {
    if (!enabled) return null;

    const item =
      options.mode === 'byBuildingId'
        ? queue.find(
            (b) =>
              b.buildingId === options.buildingId && (b.isConstructing || b.isQueued),
          )
        : queue.find((b) => {
            if (b.location !== options.location) return false;
            if (b.cellPosition !== options.cellPosition) return false;
            if (!(b.isConstructing || b.isQueued)) return false;

            if (
              typeof options.buildingId === 'number' &&
              b.buildingId !== options.buildingId
            ) {
              return false;
            }

            return true;
          });

    return item ?? null;
  }, [enabled, queue, options]);

  const isConstructing = Boolean(currentQueueItem?.isConstructing);
  const isQueued = Boolean(currentQueueItem?.isQueued);

  useEffect(() => {
    if (!enabled) {
      setRemainingTime(ZERO_TIME);
      return;
    }

    const endTime = currentQueueItem?.constructionEndTime;

    if (!isConstructing || !endTime) {
      setRemainingTime(ZERO_TIME);
      return;
    }

    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      setRemainingTime(getRemainingTime(endTime));
    };

    tick();
    const intervalId = window.setInterval(tick, 1000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [enabled, isConstructing, currentQueueItem?.constructionEndTime, getRemainingTime]);

  const species = options.species;
  const showTimer = species !== 'grid' && isConstructing;
  const showQueue = species !== 'grid' && isQueued;
  const shouldHideInfoLine = showTimer || showQueue;

  return {
    currentQueueItem,
    isConstructing,
    isQueued,
    remainingTime,
    showTimer,
    showQueue,
    shouldHideInfoLine,
  };
}
