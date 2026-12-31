import { useEffect, useState } from 'react';

interface ExplorationFeed {
  profileId: number;
  exploredCells: ReadonlySet<string>;
  exploredAtByCell: ReadonlyMap<string, number>;
}

const REFRESH_INTERVAL_MS = 10_000;
const DAY_MS = 86_400_000;

export function useMapExploration(profileId: number | undefined) {
  const [feed, setFeed] = useState<ExplorationFeed | null>(null);

  useEffect(() => {
    if (profileId === undefined) return;

    const controller = new AbortController();
    let inFlight = false;
    const refresh = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const response = await fetch('/api/inbox/map-exploration', {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('Exploration feed unavailable');
        const data = await response.json();
        if (data?.profileId !== profileId ||
            !Array.isArray(data.exploredCells) ||
            !data.exploredAtByCell ||
            typeof data.exploredAtByCell !== 'object' ||
            Array.isArray(data.exploredAtByCell)) {
          throw new Error('Invalid exploration feed');
        }

        const exploredCells = new Set<string>(
          data.exploredCells.filter((cell: unknown): cell is string => typeof cell === 'string'),
        );
        const exploredAtByCell = new Map<string, number>();
        for (const [cell, timestamp] of Object.entries(data.exploredAtByCell)) {
          if (exploredCells.has(cell) && typeof timestamp === 'number' &&
              Number.isSafeInteger(timestamp) && timestamp > 0) {
            exploredAtByCell.set(cell, timestamp);
          }
        }
        if (!controller.signal.aborted) setFeed({ profileId, exploredCells, exploredAtByCell });
      } catch {
        if (!controller.signal.aborted) setFeed(null);
      } finally {
        inFlight = false;
      }
    };
    void refresh();
    const intervalId = window.setInterval(refresh, REFRESH_INTERVAL_MS);
    return () => {
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [profileId]);

  return feed?.profileId === profileId ? feed : null;
}

export function getExplorationLabel(
  cellKey: string,
  feed: ExplorationFeed | null,
  cachedExploredCells: readonly string[] | undefined,
  now = Date.now(),
): string {
  if (!feed) {
    return cachedExploredCells?.includes(cellKey)
      ? 'Исследовано, дата неизвестна'
      : 'Дата исследования недоступна';
  }
  if (!feed.exploredCells.has(cellKey)) return 'Не исследовано';
  const timestamp = feed.exploredAtByCell.get(cellKey);
  if (timestamp === undefined || timestamp > now) return 'Исследовано, дата неизвестна';
  const days = Math.floor((now - timestamp) / DAY_MS);
  return `Исследовано ${days.toLocaleString('ru-RU')} суток назад`;
}