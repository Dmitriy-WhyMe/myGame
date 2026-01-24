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

    if (numberCell < 1 || numberCell > state.townshipsCell.cells.length) {
      return;
    }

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

    const updatedTownshipCell = {
      ...state.townshipsCell,
      cells: updatedCells,
    };

    set({ townshipsCell: updatedTownshipCell });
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

    const updatedTownshipCell = {
      ...state.townshipsCell,
      cells: updatedCells,
    };

    set({ townshipsCell: updatedTownshipCell });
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

    const updatedTownshipCell = {
      ...state.townshipsCell,
      cells: updatedCells,
    };

    set({ townshipsCell: updatedTownshipCell });
  },

  syncWithBackend: (buildings: PlayerBuilding[]) => {
    const state = get();

    const resetCells = state.townshipsCell.cells.map((cell) => ({
      ...cell,
      idBuilding: 0,
      lvlBuilding: 0,
      typeBuilding: TypeBuilding.null,
      status: null,
    }));

    buildings?.forEach((building) => {
      if (building.location !== 'Township') return;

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
      }
    });

    const updatedTownshipCell = {
      ...state.townshipsCell,
      cells: resetCells,
    };

    set({ townshipsCell: updatedTownshipCell });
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
