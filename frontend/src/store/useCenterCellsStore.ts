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
  return Array.from({ length: 25 }, (_, index) => ({
    numberCell: index + 1,
    idBuilding: 0,
    lvlBuilding: 0,
    typeBuilding: TypeBuilding.null,
    status: null,
    resourceType: null as TypeResourceCell | null, // Явное приведение типа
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

    const updatedCenterCell = {
      ...state.centerCell,
      cells: updatedCells,
    };

    set({ centerCell: updatedCenterCell });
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

    const updatedCenterCell = {
      ...state.centerCell,
      cells: updatedCells,
    };

    set({ centerCell: updatedCenterCell });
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

    const updatedCenterCell = {
      ...state.centerCell,
      cells: updatedCells,
    };

    set({ centerCell: updatedCenterCell });
  },

  syncWithBackend: (buildings: PlayerBuilding[]) => {
    const state = get();

    // Сначала сбрасываем все ячейки
    const resetCells = state.centerCell.cells.map((cell) => ({
      ...cell,
      idBuilding: 0,
      lvlBuilding: 0,
      typeBuilding: TypeBuilding.null,
      status: null,
      resourceType: null,
    }));

    // Затем размещаем здания с бэка
    buildings?.forEach((building) => {
      if (building.location !== 'Main') {
        console.log('Skipping non-center building:', building);
        return;
      }

      const cellNumber = building.cellPosition || 1;
      const cellIndex = resetCells.findIndex((c) => c.numberCell === cellNumber);

      if (cellIndex !== -1) {
        resetCells[cellIndex] = {
          ...resetCells[cellIndex],
          idBuilding: building.buildingId,
          lvlBuilding: building.level || 1,
          typeBuilding: building.type,
          status: null,
        };
      } else {
        console.warn('Center cell not found for position', cellNumber);
      }
    });

    const updatedCenterCell = {
      ...state.centerCell,
      cells: resetCells,
    };

    set({ centerCell: updatedCenterCell });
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
