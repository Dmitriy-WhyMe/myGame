import { create } from 'zustand';
import { useAllPossessionsStore, useResourcesStore } from './stores';
import { initialTownshipsCells } from '@/InitializingDataForNewGame';
import { ICellData, StatusBuilding, TypeBuilding } from '@/types/GlobalTypes';

interface ITownshipCell {
  id: number;
  cells: ICellData[];
}

interface ITownshipsCellsStore {
  townshipsCells: ITownshipCell[];
  setTownshipsCells: () => void; // Используем при создании нового владения
  getTownshipsCellsById: () => ITownshipCell | undefined; // Функция для получения ячеек определённого владения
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

const LOCAL_STORAGE_KEY = 'townshipsCellStore';

const loadFromLocalStorage = (): ITownshipsCellsStore['townshipsCells'] => {
  const storedData = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (storedData) {
    return JSON.parse(storedData);
  } else {
    // Если localStorage пуст, инициализировать с начальными ячейками
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initialTownshipsCells));
    return initialTownshipsCells;
  }
};

const useTownshipsCellStore = create<ITownshipsCellsStore>((set, get) => ({
  townshipsCells: loadFromLocalStorage(),
  setTownshipsCells: () => {
    set((state) => {
      const newId =
        state.townshipsCells.length > 0
          ? state.townshipsCells[state.townshipsCells.length - 1].id + 1
          : 1; // Если нет ячеек, начнем с id 1

      const newTownshipCell: ITownshipCell = {
        id: newId,
        cells: initialTownshipsCells[0].cells, // Здесь используем только ячейки из initialTownshipsCells
      };

      const updatedTownshipsCells = [...state.townshipsCells, newTownshipCell];

      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updatedTownshipsCells));
      return { townshipsCells: updatedTownshipsCells };
    });
  },
  getTownshipsCellsById: () => {
    const activePossession = useAllPossessionsStore.getState().getActivePossession(); // Получаем активное владение
    if (activePossession) {
      const townshipsCells = get().townshipsCells;
      return townshipsCells.find((cell) => cell.id === activePossession.id); // Используем id активного владения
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
    });

    // Для обновления добычи в час
    /*
    if (statusBuilding === null && typeBuilding === TypeBuilding.Extraction) {
      useResourcesStore.getState().updateProductionPerHour(idPossession);
    }
    */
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
  get: () => ITownshipsCellsStore,
  set: (partial: Partial<ITownshipsCellsStore>) => void,
  numberCell: number,
  updateFn: (cellData: ICellData) => void,
) => {
  const activePossession = useAllPossessionsStore.getState().getActivePossession();
  if (activePossession) {
    const townshipsCells = get().townshipsCells;
    const targetTownship = townshipsCells.find(
      (township) => township.id === activePossession.id,
    );
    if (targetTownship) {
      const cellData = targetTownship.cells.find(
        (cell) => cell.numberCell === numberCell,
      );
      if (cellData) {
        updateFn(cellData); // Обновляем данные ячейки
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(townshipsCells)); // Обновляем localStorage
        set({ townshipsCells: townshipsCells }); // Обновляем состояние
      }
    }
  }
};

export default useTownshipsCellStore;
