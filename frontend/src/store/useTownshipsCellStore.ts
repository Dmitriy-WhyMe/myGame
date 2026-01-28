import { create } from 'zustand';
import {
  ICellData,
  PlayerBuilding,
  StatusBuilding,
  TypeBuilding,
} from '@/types/GlobalTypes';

interface ITownshipCell {
  id: number;
  cells: ICellData[];
}

interface ITownshipsCellsStore {
  townshipsCell: ITownshipCell;
  buildingСonstruction: (
    numberCell: number,
    newIdBuilding: number,
    typeBuilding: TypeBuilding,
    statusBuilding: StatusBuilding | null,
  ) => void;
  buildingImprovements: (numberCell: number, newLvlBuilding: number) => void;
  buildingRemove: (numberCell: number) => void;

  /**
   * FIX: без "reset all" — мерджим с текущими клетками
   * и сохраняем status, если здание в клетке то же самое.
   */
  syncWithBackend: (buildings: PlayerBuilding[]) => void;

  getBuildingAtCell: (numberCell: number) => ICellData | undefined;
  initialize: () => void;
}

// Начальные данные для поселения - 32 ячейки
const createInitialTownshipCells = (): ICellData[] => {
  return Array.from({ length: 32 }, (_, index) => ({
    numberCell: index + 1,
    idBuilding: 0,
    lvlBuilding: 0,
    typeBuilding: TypeBuilding.null,
    status: null,
    resourceType: null,
  }));
};

const useTownshipsCellStore = create<ITownshipsCellsStore>((set, get) => ({
  townshipsCell: {
    id: 1,
    cells: createInitialTownshipCells(),
  },

  initialize: () => {
    const initialTownship: ITownshipCell = {
      id: 1,
      cells: createInitialTownshipCells(),
    };
    set({ townshipsCell: initialTownship });
  },

  buildingСonstruction: (
    numberCell: number,
    newIdBuilding: number,
    typeBuilding: TypeBuilding,
    statusBuilding: StatusBuilding | null,
  ) => {
    const state = get();

    if (numberCell < 1 || numberCell > state.townshipsCell.cells.length) return;

    const updatedCells = state.townshipsCell.cells.map((cell) => {
      if (cell.numberCell === numberCell) {
        return {
          ...cell,
          idBuilding: newIdBuilding,
          lvlBuilding: 1,
          typeBuilding,
          status: statusBuilding,
        };
      }
      return cell;
    });

    set({
      townshipsCell: {
        ...state.townshipsCell,
        cells: updatedCells,
      },
    });
  },

  buildingImprovements: (numberCell: number, newLvlBuilding: number) => {
    const state = get();

    const updatedCells = state.townshipsCell.cells.map((cell) => {
      if (cell.numberCell === numberCell) {
        return {
          ...cell,
          lvlBuilding: newLvlBuilding,
          status: null,
        };
      }
      return cell;
    });

    set({
      townshipsCell: {
        ...state.townshipsCell,
        cells: updatedCells,
      },
    });
  },

  buildingRemove: (numberCell: number) => {
    const state = get();

    const updatedCells = state.townshipsCell.cells.map((cell) => {
      if (cell.numberCell === numberCell) {
        return {
          ...cell,
          idBuilding: 0,
          lvlBuilding: 0,
          typeBuilding: TypeBuilding.null,
          status: null,
        };
      }
      return cell;
    });

    set({
      townshipsCell: {
        ...state.townshipsCell,
        cells: updatedCells,
      },
    });
  },

  syncWithBackend: (buildings: PlayerBuilding[]) => {
    const state = get();

    // Карта зданий по номеру клетки для Township
    const backendByCell = new Map<number, PlayerBuilding>();

    buildings?.forEach((b) => {
      if (b.location !== 'Township') return;
      if (!b.cellPosition) return;
      backendByCell.set(b.cellPosition, b);
    });

    const mergedCells = state.townshipsCell.cells.map((cell) => {
      const b = backendByCell.get(cell.numberCell);

      // 1) На бэке в этой клетке нет здания
      if (!b) {
        // если уже пусто — возвращаем старый объект
        if (cell.idBuilding === 0 && cell.typeBuilding === TypeBuilding.null) return cell;

        return {
          ...cell,
          idBuilding: 0,
          lvlBuilding: 0,
          typeBuilding: TypeBuilding.null,
          status: null,
          // resourceType оставляю как было: при очистке логично тоже сбросить
          resourceType: null,
        };
      }

      // 2) На бэке есть здание
      const nextIdBuilding = b.buildingId;
      const nextLvl = b.level || 1;
      const nextType = b.type;

      const sameBuilding =
        cell.idBuilding === nextIdBuilding && cell.typeBuilding === nextType;

      // status с бэка ты ставишь null, поэтому сохраняем локальный status, если здание то же
      const nextStatus = sameBuilding ? cell.status : null;

      // Если ничего не изменилось — возвращаем старый объект (меньше перерисовок)
      if (
        cell.idBuilding === nextIdBuilding &&
        cell.lvlBuilding === nextLvl &&
        cell.typeBuilding === nextType &&
        cell.status === nextStatus
      ) {
        return cell;
      }

      return {
        ...cell,
        idBuilding: nextIdBuilding,
        lvlBuilding: nextLvl,
        typeBuilding: nextType,
        status: nextStatus,
      };
    });

    set({
      townshipsCell: {
        ...state.townshipsCell,
        cells: mergedCells,
      },
    });
  },

  getBuildingAtCell: (numberCell: number) => {
    const state = get();
    return state.townshipsCell.cells.find((cell) => cell.numberCell === numberCell);
  },
}));

export const useInitializeTownships = () => {
  const initialize = useTownshipsCellStore((state) => state.initialize);
  const syncWithBackend = useTownshipsCellStore((state) => state.syncWithBackend);
  const townshipsCell = useTownshipsCellStore((state) => state.townshipsCell);

  return {
    initialize,
    syncWithBackend,
    townshipsCell,
  };
};

export default useTownshipsCellStore;
