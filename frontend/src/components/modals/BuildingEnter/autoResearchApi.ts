export type ResearchSpeed = 'slow' | 'normal' | 'fast' | 'veryFast';

export const RESEARCH_SPEEDS: ReadonlyArray<{value: ResearchSpeed; label: string}> = [
  {value: 'slow', label: 'Медленно'},
  {value: 'normal', label: 'Нормально'},
  {value: 'fast', label: 'Ускоренно'},
  {value: 'veryFast', label: 'Быстро'},
];

export interface AutoResearchSetting {
  buildingId: string;
  possessionId: number;
  sectorX: number;
  sectorY: number;
  speedMode: ResearchSpeed;
  active: boolean;
  repeat: boolean;
  reservedMissionSlots: number;
  nextCell: number;
  completed: number;
  status?: string;
}

export interface AutoResearchFeed {
  profileId: number;
  settings: AutoResearchSetting[];
  mapWidth?: number;
  mapHeight?: number;
  sectorCellCount?: number;
  maxMissionSlots?: number;
  schedulerAvailable?: boolean;
}

export type AutoResearchAction = {
  buildingId: string;
  possessionId: number;
} & (
  | {action: 'start'; sectorX: number; sectorY: number; speedMode: ResearchSpeed}
  | {action: 'stop'}
  | {action: 'settings'; repeat: boolean; reservedMissionSlots: number; applyToAll: boolean}
);

const isPositiveInteger = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
const isCount = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

function isSetting(value: unknown): value is AutoResearchSetting {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Partial<AutoResearchSetting>;
  return typeof item.buildingId === 'string'
    && item.buildingId.length > 0
    && isPositiveInteger(item.possessionId)
    && isPositiveInteger(item.sectorX)
    && isPositiveInteger(item.sectorY)
    && RESEARCH_SPEEDS.some(speed => speed.value === item.speedMode)
    && typeof item.active === 'boolean'
    && typeof item.repeat === 'boolean'
    && isCount(item.reservedMissionSlots)
    && isPositiveInteger(item.nextCell)
    && isCount(item.completed);
}

export async function requestAutoResearch(
  profileId: number,
  signal?: AbortSignal,
  action?: AutoResearchAction,
): Promise<AutoResearchFeed> {
  const response = await fetch('/api/inbox/research-auto', {
    credentials: 'include',
    cache: 'no-store',
    signal,
    ...(action ? {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(action),
    } : {}),
  });
  const body: unknown = await response.json().catch(() => null);
  if (response.status === 401) throw new Error('Войдите в игру снова для управления исследованиями.');
  if (!response.ok) {
    const message = body && typeof body === 'object' && 'error' in body
      && typeof body.error === 'string' ? body.error : '';
    throw new Error(message || 'Не удалось получить данные автоисследования.');
  }
  if (!body || typeof body !== 'object' || !('profileId' in body)
      || body.profileId !== profileId || !('settings' in body)
      || !Array.isArray(body.settings) || !body.settings.every(isSetting)) {
    throw new Error('Не удалось подтвердить данные вашего исследовательского корпуса.');
  }
  const feed = body as AutoResearchFeed;
  return {
    profileId,
    settings: feed.settings,
    mapWidth: isPositiveInteger(feed.mapWidth) ? feed.mapWidth : undefined,
    mapHeight: isPositiveInteger(feed.mapHeight) ? feed.mapHeight : undefined,
    sectorCellCount: isPositiveInteger(feed.sectorCellCount) ? feed.sectorCellCount : undefined,
    maxMissionSlots: isPositiveInteger(feed.maxMissionSlots) ? feed.maxMissionSlots : undefined,
    schedulerAvailable: typeof feed.schedulerAvailable === 'boolean' ? feed.schedulerAvailable : undefined,
  };
}