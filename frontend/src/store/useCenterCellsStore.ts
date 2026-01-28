import { create } from 'zustand';
import {
  ICellData,
  PlayerBuilding,
  StatusBuilding,
  TypeBuilding,
  TypeResourceCell,
} from '@/types/GlobalTypes';

export interface ICenterCell {
  id: number;
  cells: ICellData[];
}

interface ICenterCellsStore {
  centerCell: ICenterCell;
  buildingConstruction: (
    numberCell: number,
    newIdBuilding: number,
    typeBuilding: TypeBuilding,
    statusBuilding: StatusBuilding | null,
  ) => void;
  buildingImprovements: (numberCell: number, newLvlBuilding: number) => void;
  buildingRemove: (numberCell: number) => void;
  syncWithBackend: (buildings: PlayerBuilding[]) => void;
  getBuildingAtCell: (numberCell: number) => ICellData | undefined;
  initialize: () => void;
}

// Создаем начальные ячейки для центра (25 ячеек)
const createInitialCenterCells = (): ICellData[] => {
  return Array.from({ length: 51 }, (_, index) => ({
    numberCell: index + 1,
    idBuilding: 0,
    lvlBuilding: 0,
    typeBuilding: TypeBuilding.null,
    status: null,
    resourceType: null as TypeResourceCell | null,
  }));
};

const useCenterCellsStore = create<ICenterCellsStore>((set, get) => ({
  centerCell: {
    id: 1,
    cells: createInitialCenterCells(),
  },

  initialize: () => {
    const initialCenterCell: ICenterCell = {
      id: 1,
      cells: createInitialCenterCells(),
    };
    set({ centerCell: initialCenterCell });
  },

  buildingConstruction: (
    numberCell: number,
    newIdBuilding: number,
    typeBuilding: TypeBuilding,
    statusBuilding: StatusBuilding | null,
  ) => {
    const state = get();

    const updatedCells = state.centerCell.cells.map((cell) => {
      if (cell.numberCell === numberCell) {
        let resourceType: TypeResourceCell | null = null;
        if (typeBuilding === TypeBuilding.Extraction) {
          resourceType = null;
        }

        return {
          ...cell,
          idBuilding: newIdBuilding,
          lvlBuilding: 1,
          typeBuilding,
          status: statusBuilding,
          resourceType,
        };
      }
      return cell;
    });

    set({
      centerCell: {
        ...state.centerCell,
        cells: updatedCells,
      },
    });
  },

  buildingImprovements: (numberCell: number, newLvlBuilding: number) => {
    const state = get();

    const updatedCells = state.centerCell.cells.map((cell) => {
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
      centerCell: {
        ...state.centerCell,
        cells: updatedCells,
      },
    });
  },

  buildingRemove: (numberCell: number) => {
    const state = get();

    const updatedCells = state.centerCell.cells.map((cell) => {
      if (cell.numberCell === numberCell) {
        return {
          ...cell,
          idBuilding: 0,
          lvlBuilding: 0,
          typeBuilding: TypeBuilding.null,
          status: null,
          resourceType: null,
        };
      }
      return cell;
    });

    set({
      centerCell: {
        ...state.centerCell,
        cells: updatedCells,
      },
    });
  },

  /**
   * FIX: больше НЕ "reset all cells".
   * Мы строим карту зданий с бэка и мерджим её с текущими клетками,
   * сохраняя status (например Construction), если в клетке то же самое здание.
   */
  syncWithBackend: (buildings: PlayerBuilding[]) => {
    const state = get();

    // Карта зданий по номеру клетки для Main
    const backendByCell = new Map<number, PlayerBuilding>();

    buildings?.forEach((b) => {
      if (b.location !== 'Main') return;
      if (!b.cellPosition) return;
      backendByCell.set(b.cellPosition, b);
    });

    const mergedCells = state.centerCell.cells.map((cell) => {
      const b = backendByCell.get(cell.numberCell);

      // 1) На бэке в этой клетке нет здания
      if (!b) {
        // Если и у нас пусто — ничего не меняем (чтобы не дёргать лишний раз)
        if (cell.idBuilding === 0 && cell.typeBuilding === TypeBuilding.null) return cell;

        // Иначе аккуратно очищаем
        return {
          ...cell,
          idBuilding: 0,
          lvlBuilding: 0,
          typeBuilding: TypeBuilding.null,
          status: null,
          resourceType: null,
        };
      }

      // 2) На бэке есть здание
      const nextIdBuilding = b.buildingId;
      const nextLvl = b.level || 1;
      const nextType = b.type;

      const sameBuilding =
        cell.idBuilding === nextIdBuilding &&
        cell.typeBuilding === nextType &&
        cell.numberCell === (b.cellPosition || cell.numberCell);

      // ВАЖНО: status с бэка ты сейчас всё равно ставишь null.
      // Поэтому если это то же здание — сохраняем status из текущего состояния.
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
      centerCell: {
        ...state.centerCell,
        cells: mergedCells,
      },
    });
  },

  getBuildingAtCell: (numberCell: number) => {
    const state = get();
    return state.centerCell.cells.find((cell) => cell.numberCell === numberCell);
  },
}));

export const useInitializeCenterCells = () => {
  const initialize = useCenterCellsStore((state) => state.initialize);
  const syncWithBackend = useCenterCellsStore((state) => state.syncWithBackend);
  const centerCell = useCenterCellsStore((state) => state.centerCell);

  return {
    initialize,
    syncWithBackend,
    centerCell,
  };
};

export default useCenterCellsStore;
