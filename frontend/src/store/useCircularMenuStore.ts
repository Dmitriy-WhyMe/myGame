import { create } from 'zustand';

export interface ICircularMenuContent {
  idBuilding: number;
  titleBuilding?: string;
  lvlBuilding: number;
  maxLevelBuilding: number;
  typeCell?: 'center' | 'township';
  numberCell?: number;
}

interface ICircularMenuStore {
  isCircularMenuOpen: boolean;
  menuPosition: { top: string; left: string } | null;
  CircularMenuType: 'building' | 'map' | null;
  CircularMenuContent: ICircularMenuContent | null;
  openCircularMenu: (
    idBuilding: number,
    lvlBuilding: number,
    maxLevelBuilding: number,
    type: 'building' | 'map',
    position: { top: string; left: string },
    numberCell?: number,
    titleBuilding?: string,
    typeCell?: 'center' | 'township',
  ) => void;
  closeCircularMenu: () => void;
}

const useCircularMenuStore = create<ICircularMenuStore>((set) => ({
  isCircularMenuOpen: false,
  menuPosition: null,
  CircularMenuType: null,
  CircularMenuContent: null,
  openCircularMenu: (
    idBuilding: number,
    lvlBuilding: number,
    maxLevelBuilding: number,
    type: 'building' | 'map',
    position: { top: string; left: string },
    numberCell?: number,
    titleBuilding?: string,
    typeCell?: 'center' | 'township',
  ) => {
    set({
      isCircularMenuOpen: true,
      CircularMenuType: type,
      menuPosition: position,
      CircularMenuContent: {
        idBuilding,
        lvlBuilding,
        maxLevelBuilding,
        numberCell,
        titleBuilding,
        typeCell,
      },
    });
  },
  closeCircularMenu: () =>
    set({
      isCircularMenuOpen: false,
      CircularMenuType: null,
      menuPosition: null,
      CircularMenuContent: null,
    }),
}));

export default useCircularMenuStore;
