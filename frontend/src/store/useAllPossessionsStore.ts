import { create } from 'zustand';
import useResourcesStore from './useResourcesStore';

import { ICoordinate, IPossession, TypeVisual } from '@/types/GlobalTypes';

import { initialPossession } from '@/InitializingDataForNewGame';

interface IAllPossessionsStore {
  possessions: IPossession[];
  addPossession: (coordinates: ICoordinate) => void;
  removePossession: (id: number) => void;
  switchActivePossession: (id: number) => void;
  getActivePossession: () => IPossession | undefined;
  addResourceObject: () => void;
  removeResourceObject: (id: number) => void;
}

const LOCAL_STORAGE_KEY = 'possessionsStore';

const loadFromLocalStorage = (): IPossession[] => {
  const storedData = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (storedData) {
    return JSON.parse(storedData);
  } else {
    // Если localStorage пуст, инициализировать с начальным поселением
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify([initialPossession]));
    return [initialPossession];
  }
};

const useAllPossessionsStore = create<IAllPossessionsStore>((set) => ({
  possessions: loadFromLocalStorage(),
  //Для добавления нового владения - колонизации земли, передаём только координаты где основать
  addPossession: (coordinates) => {
    set((state) => {
      const newId = state.possessions.length + 1;
      const newPossession: IPossession = {
        type: 'defaultPossession',
        id: newId,
        title: 'Новый город',
        visualType: TypeVisual.default,
        lvlMainBuilding: 1,
        activePossession: false,
        coordinates: coordinates,
      };
      const updatedPossessions = [...state.possessions, newPossession];
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updatedPossessions));

      // Вызов функции добавления ресурсного объекта
      //useResourcesStore.getState().addResourceObject();

      return { possessions: updatedPossessions };
    });
  },
  // Для удаления владения по id
  removePossession: (id) =>
    set((state) => {
      const updatedPossessions = state.possessions.filter(
        (possession) => possession.id !== id,
      );
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updatedPossessions));

      // Вызов функции удаления ресурсного объекта
      //useResourcesStore.getState().removeResourceObject(id);

      return { possessions: updatedPossessions };
    }),
  // Функция для смены активного владения
  switchActivePossession: (id) =>
    set((state) => {
      const updatedPossessions = state.possessions.map((possession) => {
        if (possession.id === id) {
          return { ...possession, activePossession: true };
        } else {
          return { ...possession, activePossession: false };
        }
      });
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(updatedPossessions));
      return { possessions: updatedPossessions };
    }),

  // Функция для получения текущего активного владения
  getActivePossession: (): IPossession | undefined => {
    const state = useAllPossessionsStore.getState();
    return state.possessions.find((possession) => possession.activePossession);
  },
  addResourceObject: () => {
    //return useResourcesStore.getState().addResourceObject();
  },
  removeResourceObject: () => {
    //return useResourcesStore.getState().removeResourceObject(1);
  },
}));

export default useAllPossessionsStore;
