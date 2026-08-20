import { create } from 'zustand';
import { useEffect } from 'react';
import { wsService } from '@/services/wsService';
import useSpyViewStore from './useSpyViewStore';
import {
  Building,
  ICellData,
  PlayerBuilding,
  StatusBuilding,
  TypeBuilding,
  TypeResourceCell,
  BuildingLocation,
  BuildingLevel,
} from '@/types/GlobalTypes';
import { ResourceType } from '@/types/ResourceTypes';

export type ConstructionCost = Partial<Record<ResourceType, number>> & {
  population?: number;
};

type BuildingsStateData = {
  buildings?: PlayerBuilding[];
  availableBuildings?: unknown;
  buildingsCatalog?: unknown;
  catalog?: unknown;
  construction?: unknown;
  mainBuildingLvl?: number;
  timestamp?: number;
};

interface CellsState {
  Main: ICellData[];
  Township: ICellData[];
}

interface BuildingsStoreState {
  buildings: PlayerBuilding[];
  catalog: Building[];
  mainBuildingLvl: number;
  constructionSpeedMultiplier: number;
  maxParallelConstructions: number;
  cells: CellsState;
  isLoading: boolean;
  lastUpdate: number | null;

  setBuildings: (buildings: PlayerBuilding[]) => void;
  setCatalog: (catalog: Building[]) => void;
  setMainBuildingLvl: (lvl: number) => void;
  setConstructionConfig: (cfg: {
    speedMultiplier?: number;
    maxParallel?: number;
  }) => void;
  setLoading: (loading: boolean) => void;
  setLastUpdate: (timestamp: number) => void;

  initializeCells: () => void;

  buildingConstruction: (
    location: BuildingLocation,
    numberCell: number,
    newIdBuilding: number,
    typeBuilding: TypeBuilding,
    statusBuilding: StatusBuilding | null,
  ) => void;

  buildingImprovements: (
    location: BuildingLocation,
    numberCell: number,
    newLvlBuilding: number,
  ) => void;

  buildingRemove: (location: BuildingLocation, numberCell: number) => void;

  setCellStatus: (
    location: BuildingLocation,
    numberCell: number,
    status: StatusBuilding | null,
  ) => void;

  syncCellsWithBackend: (buildings: PlayerBuilding[]) => void;

  getBuildingAtCell: (
    location: BuildingLocation,
    numberCell: number,
  ) => ICellData | undefined;

  getCatalogByType: (type: TypeBuilding) => Building[];
  getBuildingFromCatalog: (buildingId: number) => Building | undefined;
  getConstructionCost: (buildingId: number, targetLevel?: number) => ConstructionCost;
}

// ---------------- helpers ----------------

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;

const hasKey = <K extends string>(
  obj: Record<string, unknown>,
  key: K,
): obj is Record<K, unknown> => key in obj;

const isNumber = (v: unknown): v is number => typeof v === 'number';
const isString = (v: unknown): v is string => typeof v === 'string';

const isBuildingLocation = (v: unknown): v is BuildingLocation =>
  v === BuildingLocation.All ||
  v === BuildingLocation.Main ||
  v === BuildingLocation.Township;

const isTypeBuilding = (v: unknown): v is TypeBuilding =>
  v === TypeBuilding.Extraction ||
  v === TypeBuilding.Municipal ||
  v === TypeBuilding.Special ||
  v === TypeBuilding.Combat ||
  v === TypeBuilding.Main ||
  v === TypeBuilding.null;

const extractError = (payload: unknown): string | null => {
  if (!isObject(payload)) return null;

  if (payload.type === 'error' && isString(payload.message)) return payload.message;
  if (isString(payload.error)) return payload.error;

  return null;
};

const extractGameState = (payload: unknown): BuildingsStateData | null => {
  if (!isObject(payload)) return null;

  if (hasKey(payload, 'data') && isObject(payload.data)) {
    return payload.data as BuildingsStateData;
  }

  return payload as BuildingsStateData;
};

type BuildingLevelLike = {
  level: number;
  upgradeTimeSec: number;
  constructionCost: unknown;
  extractionSpeed?: number;
  numberOfWorkers?: number;
};

const isBuildingLevelLike = (v: unknown): v is BuildingLevelLike => {
  if (!isObject(v)) return false;
  if (!isNumber(v.level)) return false;
  if (!isNumber(v.upgradeTimeSec)) return false;
  if (!hasKey(v, 'constructionCost')) return false;
  return true;
};

const isBuildingLike = (v: unknown): v is Building => {
  if (!isObject(v)) return false;

  if (!isNumber(v.id)) return false;
  if (!isString(v.title)) return false;
  if (!isString(v.imageUrl)) return false;
  if (!isTypeBuilding(v.type)) return false;
  if (!isBuildingLocation(v.buildingLocation)) return false;
  if (!isNumber(v.maxLevel)) return false;

  if (!Array.isArray(v.levels)) return false;
  if (!v.levels.every(isBuildingLevelLike)) return false;

  return true;
};

const toBuildingCatalog = (raw: unknown): Building[] => {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isBuildingLike);
};

const normalizeCost = (raw: unknown): ConstructionCost => {
  if (!isObject(raw)) return {};

  const out: ConstructionCost = {};

  const g = raw[ResourceType.Gold] ?? raw.gold;
  const w = raw[ResourceType.Wood] ?? raw.wood;
  const o = raw[ResourceType.Ore] ?? raw.ore;

  if (isNumber(g)) out[ResourceType.Gold] = g;
  if (isNumber(w)) out[ResourceType.Wood] = w;
  if (isNumber(o)) out[ResourceType.Ore] = o;

  const pop = raw.population;
  if (isNumber(pop)) out.population = pop;

  return out;
};

const normalizeConstructionConfig = (
  raw: unknown,
): { speedMultiplier?: number; maxParallel?: number } | null => {
  if (!isObject(raw)) return null;

  return {
    speedMultiplier: isNumber(raw.speedMultiplier) ? raw.speedMultiplier : undefined,
    maxParallel: isNumber(raw.maxParallel) ? raw.maxParallel : undefined,
  };
};

const createInitialCells = (len: number): ICellData[] =>
  Array.from({ length: len }, (_, index) => ({
    numberCell: index + 1,
    idBuilding: 0,
    lvlBuilding: 0,
    typeBuilding: TypeBuilding.null,
    status: null,
    resourceType: null as TypeResourceCell | null,
  }));

const initialCellsState = (): CellsState => ({
  Main: createInitialCells(51),
  Township: createInitialCells(32),
});

const indexOfCell = (cells: ICellData[], numberCell: number) =>
  numberCell >= 1 && numberCell <= cells.length ? numberCell - 1 : -1;

const buildBackendMapByCell = (
  buildings: PlayerBuilding[],
  location: BuildingLocation,
) => {
  const m = new Map<number, PlayerBuilding>();
  buildings.forEach((b) => {
    if (b.location !== location) return;
    if (!b.cellPosition) return;
    m.set(b.cellPosition, b);
  });
  return m;
};

const backendStatusToCellStatus = (b: PlayerBuilding): StatusBuilding | null => {
  if (b.isConstructing || b.isQueued) return StatusBuilding.Сonstruction;
  return null;
};

const mergeCellsWithBackend = (
  prevCells: ICellData[],
  backendByCell: Map<number, PlayerBuilding>,
  location: BuildingLocation,
): ICellData[] => {
  let changed = false;

  const next = prevCells.map((cell) => {
    const b = backendByCell.get(cell.numberCell);

    if (!b) {
      if (
        cell.idBuilding === 0 &&
        cell.typeBuilding === TypeBuilding.null &&
        cell.status === null
      ) {
        return cell;
      }
      changed = true;
      return {
        ...cell,
        idBuilding: 0,
        lvlBuilding: 0,
        typeBuilding: TypeBuilding.null,
        status: null,
        resourceType: null,
      };
    }

    const nextIdBuilding = b.buildingId;
    const nextLvl = b.level || 1;
    const nextType = b.type;

    const nextStatus = backendStatusToCellStatus(b);

    if (
      cell.idBuilding === nextIdBuilding &&
      cell.lvlBuilding === nextLvl &&
      cell.typeBuilding === nextType &&
      cell.status === nextStatus
    ) {
      return cell;
    }

    changed = true;
    return {
      ...cell,
      idBuilding: nextIdBuilding,
      lvlBuilding: nextLvl,
      typeBuilding: nextType,
      status: nextStatus,
      resourceType: cell.resourceType ?? null,
    };
  });

  if (!changed) return prevCells;

  if (location === 'Main') {
    return next.map((c) => {
      if (c.typeBuilding === TypeBuilding.Extraction) {
        return { ...c, resourceType: null };
      }
      return c;
    });
  }

  return next;
};

// ------------------------------------------------

const useBuildingsStore = create<BuildingsStoreState>((set, get) => ({
  buildings: [],
  catalog: [],
  mainBuildingLvl: 1,
  constructionSpeedMultiplier: 1,
  maxParallelConstructions: 1,
  cells: initialCellsState(),

  isLoading: true,
  lastUpdate: null,

  setBuildings: (buildings) => {
    set({ buildings });
    get().syncCellsWithBackend(buildings);
  },

  setCatalog: (catalog) => set({ catalog }),
  setMainBuildingLvl: (lvl) => set({ mainBuildingLvl: lvl }),
  setConstructionConfig: (cfg) =>
    set((state) => ({
      constructionSpeedMultiplier:
        typeof cfg.speedMultiplier === 'number' && Number.isFinite(cfg.speedMultiplier)
          ? cfg.speedMultiplier
          : state.constructionSpeedMultiplier,
      maxParallelConstructions:
        typeof cfg.maxParallel === 'number' && Number.isFinite(cfg.maxParallel)
          ? Math.max(1, Math.floor(cfg.maxParallel))
          : state.maxParallelConstructions,
    })),
  setLoading: (loading) => set({ isLoading: loading }),
  setLastUpdate: (timestamp) => set({ lastUpdate: timestamp }),

  initializeCells: () => {
    set({ cells: initialCellsState() });
  },

  buildingConstruction: (
    location,
    numberCell,
    newIdBuilding,
    typeBuilding,
    statusBuilding,
  ) => {
    const state = get();
    const cells = state.cells[location];
    const idx = indexOfCell(cells, numberCell);
    if (idx === -1) return;

    const prevCell = cells[idx];

    let resourceType: TypeResourceCell | null = prevCell.resourceType ?? null;
    if (location === 'Main' && typeBuilding === TypeBuilding.Extraction) {
      resourceType = null;
    }

    const nextCell: ICellData = {
      ...prevCell,
      idBuilding: newIdBuilding,
      lvlBuilding: 1,
      typeBuilding,
      status: statusBuilding,
      resourceType,
    };

    if (
      prevCell.idBuilding === nextCell.idBuilding &&
      prevCell.lvlBuilding === nextCell.lvlBuilding &&
      prevCell.typeBuilding === nextCell.typeBuilding &&
      prevCell.status === nextCell.status &&
      prevCell.resourceType === nextCell.resourceType
    ) {
      return;
    }

    const nextCells = cells.slice();
    nextCells[idx] = nextCell;

    set({
      cells: {
        ...state.cells,
        [location]: nextCells,
      },
    });
  },

  buildingImprovements: (location, numberCell, newLvlBuilding) => {
    const state = get();
    const cells = state.cells[location];
    const idx = indexOfCell(cells, numberCell);
    if (idx === -1) return;

    const prevCell = cells[idx];
    const nextCell: ICellData = {
      ...prevCell,
      lvlBuilding: newLvlBuilding,
      status: null,
    };

    if (
      prevCell.lvlBuilding === nextCell.lvlBuilding &&
      prevCell.status === nextCell.status
    ) {
      return;
    }

    const nextCells = cells.slice();
    nextCells[idx] = nextCell;

    set({
      cells: {
        ...state.cells,
        [location]: nextCells,
      },
    });
  },

  buildingRemove: (location, numberCell) => {
    const state = get();
    const cells = state.cells[location];
    const idx = indexOfCell(cells, numberCell);
    if (idx === -1) return;

    const prevCell = cells[idx];

    if (
      prevCell.idBuilding === 0 &&
      prevCell.lvlBuilding === 0 &&
      prevCell.typeBuilding === TypeBuilding.null &&
      prevCell.status === null &&
      prevCell.resourceType === null
    ) {
      return;
    }

    const nextCell: ICellData = {
      ...prevCell,
      idBuilding: 0,
      lvlBuilding: 0,
      typeBuilding: TypeBuilding.null,
      status: null,
      resourceType: null,
    };

    const nextCells = cells.slice();
    nextCells[idx] = nextCell;

    set({
      cells: {
        ...state.cells,
        [location]: nextCells,
      },
    });
  },

  setCellStatus: (location, numberCell, status) => {
    const state = get();
    const cells = state.cells[location];
    const idx = indexOfCell(cells, numberCell);
    if (idx === -1) return;

    const prevCell = cells[idx];
    if (prevCell.status === status) return;

    const nextCells = cells.slice();
    nextCells[idx] = { ...prevCell, status };

    set({
      cells: {
        ...state.cells,
        [location]: nextCells,
      },
    });
  },

  syncCellsWithBackend: (buildings: PlayerBuilding[]) => {
    const state = get();

    const mainMap = buildBackendMapByCell(buildings, 'Main');
    const townshipMap = buildBackendMapByCell(buildings, 'Township');

    const nextMain = mergeCellsWithBackend(state.cells.Main, mainMap, 'Main');
    const nextTownship = mergeCellsWithBackend(
      state.cells.Township,
      townshipMap,
      'Township',
    );

    if (nextMain === state.cells.Main && nextTownship === state.cells.Township) return;

    set({
      cells: {
        Main: nextMain,
        Township: nextTownship,
      },
    });
  },

  getBuildingAtCell: (location, numberCell) => {
    const cells = get().cells[location];
    const idx = indexOfCell(cells, numberCell);
    return idx === -1 ? undefined : cells[idx];
  },

  getCatalogByType: (type: TypeBuilding) => get().catalog.filter((b) => b.type === type),

  getBuildingFromCatalog: (buildingId: number) =>
    get().catalog.find((b) => b.id === buildingId),

  getConstructionCost: (buildingId: number, targetLevel = 1) => {
    const b = get().catalog.find((x) => x.id === buildingId);
    if (!b) return {};

    const lvl = b.levels?.find((l: BuildingLevel) => l?.level === targetLevel);
    if (!lvl) return {};

    return normalizeCost(lvl.constructionCost);
  },
}));

export const useBuildingsSync = () => {
  const {
    setBuildings,
    setCatalog,
    setConstructionConfig,
    setLoading,
    setLastUpdate,
    setMainBuildingLvl,
  } = useBuildingsStore();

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
      if (!gameData) return;

      if (Array.isArray(gameData.buildings)) {
        setBuildings(gameData.buildings);
      }

      if (typeof gameData.mainBuildingLvl === 'number') {
        setMainBuildingLvl(gameData.mainBuildingLvl);
      }

      const constructionConfig = normalizeConstructionConfig(gameData.construction);
      if (constructionConfig) {
        setConstructionConfig(constructionConfig);
      }

      const rawCatalog =
        gameData.buildingsCatalog ??
        gameData.availableBuildings ??
        gameData.catalog ??
        null;

      if (rawCatalog) {
        const catalog = toBuildingCatalog(rawCatalog);
        if (catalog.length > 0) setCatalog(catalog);
      }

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
  }, [
    setBuildings,
    setCatalog,
    setConstructionConfig,
    setLoading,
    setLastUpdate,
    setMainBuildingLvl,
  ]);
};

export const useBuildings = () => {
  const {
    buildings,
    catalog,
    cells,
    isLoading,
    lastUpdate,
    mainBuildingLvl,
    constructionSpeedMultiplier,
    maxParallelConstructions,
    initializeCells,
    buildingConstruction,
    buildingImprovements,
    buildingRemove,
    setCellStatus,
    syncCellsWithBackend,
    getBuildingAtCell,
    getCatalogByType,
    getBuildingFromCatalog,
    getConstructionCost,
  } = useBuildingsStore();

  return {
    buildings,
    catalog,
    cells,
    isLoading,
    lastUpdate,
    mainBuildingLvl,
    constructionSpeedMultiplier,
    maxParallelConstructions,
    initializeCells,
    buildingConstruction,
    buildingImprovements,
    buildingRemove,
    setCellStatus,
    syncCellsWithBackend,
    getBuildingAtCell,

    getCatalogByType,
    getBuildingFromCatalog,
    getConstructionCost,
  };
};

export default useBuildingsStore;
