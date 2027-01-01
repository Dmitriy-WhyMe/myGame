import { create } from 'zustand';

export type Terrain = 'Forest' | 'Desert' | 'Mountains' | 'Dead Land';

// ====== Поселения (из /api/map -> subCells[].settlements) ======
export type SettlementMarker = {
  profileId: number;
  login: string; // ✅ новое
  possessionId: number;
  title: string;
  race: string;
  type: string;
  mainBuildingLvl: number;
  numberOfCells: number;
  terrain: string;
  cellKey: string; // "x-y-inner"
};

export type MonsterMarker = {
  id: number;
  region_key: string;
  cell_key: string;
  level: number;
  spawned_at: number;
};

export type SubCell = {
  key: string;
  bigX: number;
  bigY: number;
  innerIndex: number;
  terrain: Terrain;
  cellsCount?: number;

  settlements: SettlementMarker[]; // ✅ новое
  monsters: MonsterMarker[];
};

export type BigCell = {
  key: string;
  x: number;
  y: number;
  subCells: SubCell[];
};

type MapMeta = {
  bigWidth: number;
  bigHeight: number;
  subCols: number;
  subRows: number;
  generatedAt: string;
};

type RawSubCell = {
  innerIndex: number;
  terrain: Terrain;
  cellsCount?: number;
  settlements?: SettlementMarker[];
  monsters?: MonsterMarker[];
};

type RawBigCell = {
  key: string;
  x: number;
  y: number;
  subCells: RawSubCell[];
};

type MapResponse = {
  meta: MapMeta;
  map: RawBigCell[];
};

interface MapState {
  map: BigCell[];
  meta: MapMeta | null;
  selected: { x: number; y: number };
  isLoading: boolean;
  error: string | null;

  fetchMap: (profileId?: number) => Promise<void>;
  setSelected: (coords: { x: number; y: number }) => void;
  getSelectedCell: () => BigCell | undefined;
}

const BIG_W = 70;

const getIndex = (x: number, y: number, width: number = BIG_W) => {
  return (y - 1) * width + (x - 1);
};

function normalizeMap(raw: MapResponse): { meta: MapMeta; map: BigCell[] } {
  const normalized: BigCell[] = raw.map.map((cell) => {
    const subCells: SubCell[] = cell.subCells.map((sc) => {
      const key = `${cell.x}-${cell.y}-${sc.innerIndex}`;

      return {
        key,
        bigX: cell.x,
        bigY: cell.y,
        innerIndex: sc.innerIndex,
        terrain: sc.terrain,
        cellsCount: sc.cellsCount,
        settlements: Array.isArray(sc.settlements) ? sc.settlements : [],
        monsters: Array.isArray(sc.monsters) ? sc.monsters : [],
      };
    });

    return {
      key: cell.key,
      x: cell.x,
      y: cell.y,
      subCells,
    };
  });

  return { meta: raw.meta, map: normalized };
}

let latestMapRequest = 0;
let mapOwner: number | undefined;
export const useMapStore = create<MapState>((set, get) => ({
  map: [],
  meta: null,
  selected: { x: 1, y: 1 },
  isLoading: false,
  error: null,

  fetchMap: async (profileId?: number) => {
    const request = ++latestMapRequest;
    if (mapOwner !== profileId) {
      mapOwner = profileId;
      set({ map: [], meta: null });
    }
    const isInitialLoad = get().map.length === 0;
    set({ isLoading: isInitialLoad, error: null });
    try {
      let response = await fetch(profileId ? `/api/inbox/map?profileId=${profileId}` : '/api/map', { credentials: 'include' });
      if (profileId && response.status === 401) response = await fetch('/api/map');

      if (!response.ok) {
        throw new Error(`Ошибка загрузки карты: ${response.statusText}`);
      }

      const data = (await response.json()) as MapResponse;
      if (request !== latestMapRequest) return;
      const normalized = normalizeMap(data);

      set({
        map: normalized.map,
        meta: normalized.meta,
        isLoading: false,
      });
    } catch (error: unknown) {
      if (request !== latestMapRequest) return;
      const message = error instanceof Error ? error.message : 'Неизвестная ошибка';
      console.error('Map fetch error:', error);
      set({
        error: isInitialLoad ? message : null,
        isLoading: false,
      });
    }
  },

  setSelected: (coords) => {
    set({ selected: coords });
  },

  getSelectedCell: () => {
    const { map, selected, meta } = get();
    const width = meta?.bigWidth || BIG_W;

    const index = getIndex(selected.x, selected.y, width);
    return map[index];
  },
}));
