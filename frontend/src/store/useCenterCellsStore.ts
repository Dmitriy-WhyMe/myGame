import { create } from 'zustand';
import { useAllPossessionsStore, useResourcesStore } from './stores';
import { initialCenterCells } from '@/InitializingDataForNewGame';
import { ICellData, StatusBuilding, TypeBuilding } from '@/types/GlobalTypes';

export interface ICenterCell {
  id: number;
  cells: ICellData[];
}

interface ICenterCellsStore {
  centerCells: ICenterCell[];
  setCenterCells: () => void; //используем при создании нового владения
  getCenterCellById: () => ICenterCell | undefined; // Функция для получения ячеек определённого владения
  buildingСonstruction: (
    numberCell: number,
    newIdBuilding: number,
    typeBuilding: TypeBuilding,
    statusBuilding: StatusBuilding | null,
    idPossession: number,
  ) => void; // Функция для строительства здания на определённой ячейке
  buildingImprovements: (
    numberCell: number,
    newLvlBuilding: number,
    idPossession: number,
  ) => void; // Функция улучшения здания на определённой ячейке
  buildingRemove: (numberCell: number) => void; // Функция удаления здания на определённой ячейке
}

const LOCAL_STORAGE_KEY = 'centerCellsStore';

const loadFromLocalStorage = (): ICenterCellsStore['centerCells'] => {
  const storedData = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (storedData) {
    return JSON.parse(storedData);
  } else {
    // Если localStorage пуст, инициализировать с начальными ячейками
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initialCenterCells));
    return initialCenterCells;
  }
};

const useCenterCellsStore = create<ICenterCellsStore>((set, get) => ({
  centerCells: loadFromLocalStorage(),
  setCenterCells: () => {
    set((state) => {
      const newId =
        state.centerCells.length > 0
          ? state.centerCells[state.centerCells.length - 1].id + 1
          : 1; // Если нет ячеек, начнем с id 1

      const newCenterCell: ICenterCell = {
        id: newId,
        cells: initialCenterCells[0].cells, // Здесь используем только ячейки из initialCenterCells
      };

      const updatedCenterCells = [...state.centerCells, newCenterCell];

      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updatedCenterCells));
      return { centerCells: updatedCenterCells };
    });
  },
  getCenterCellById: () => {
    const activePossession = useAllPossessionsStore.getState().getActivePossession(); // Получаем активное владение
    if (activePossession) {
      const centerCells = get().centerCells;
      return centerCells.find((cell) => cell.id === activePossession.id); // Используем id активного владения
    }
    return undefined;
  },
  buildingСonstruction: (
    numberCell: number,
    newIdBuilding: number,
    typeBuilding: TypeBuilding,
    statusBuilding: StatusBuilding | null,
    idPossession: number,
  ) => {
    updateBuilding(get, set, numberCell, (cellData) => {
      cellData.idBuilding = newIdBuilding;
      cellData.lvlBuilding = 1; // Обновляем уровень на 1
      cellData.typeBuilding = typeBuilding;
      cellData.status = statusBuilding;

      // Для обновления добычи в час
      /*
      if (statusBuilding === null && typeBuilding === TypeBuilding.Extraction) {
        useResourcesStore.getState().updateProductionPerHour(idPossession);
      }
      */
    });
  },
  buildingImprovements: (
    numberCell: number,
    newLvlBuilding: number,
    idPossession: number,
  ) => {
    updateBuilding(get, set, numberCell, (cellData) => {
      cellData.lvlBuilding = newLvlBuilding;
      cellData.status = null;
    });
    // Для обновления добычи в час
    //useResourcesStore.getState().updateProductionPerHour(idPossession);
  },
  buildingRemove: (numberCell: number) => {
    updateBuilding(get, set, numberCell, (cellData) => {
      cellData.idBuilding = 0;
      cellData.lvlBuilding = 0;
      cellData.typeBuilding = TypeBuilding.null;
    });

    // Для обновления добычи в час
    /*
    const activePossession = useAllPossessionsStore.getState().getActivePossession();
    if (activePossession) {
      useResourcesStore.getState().updateProductionPerHour(activePossession.id);
    }
    */
  },
}));

const updateBuilding = (
  get: () => ICenterCellsStore,
  set: (partial: Partial<ICenterCellsStore>) => void,
  numberCell: number,
  updateFn: (cellData: ICellData) => void,
) => {
  const activePossession = useAllPossessionsStore.getState().getActivePossession();
  if (activePossession) {
    const centerCells = get().centerCells;
    const targetCenter = centerCells.find((center) => center.id === activePossession.id);
    if (targetCenter) {
      const cellData = targetCenter.cells.find((cell) => cell.numberCell === numberCell);
      if (cellData) {
        updateFn(cellData); // Обновляем данные ячейки
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(centerCells)); // Обновляем localStorage
        set({ centerCells: centerCells }); // Обновляем состояние
      }
    }
  }
};

export default useCenterCellsStore;
