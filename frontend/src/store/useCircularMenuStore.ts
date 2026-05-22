import {
  BuildingLevel,
  BuildingLocation,
  IResearcher,
  TypeBuilding,
} from '@/types/GlobalTypes';
import { create } from 'zustand';

export interface ICircularMenuContent {
  idBuildingBackend: string | null;
  idBuilding: number;
  titleBuilding?: string;
  lvlBuilding: number;
  maxLevelBuilding: number;
  isConstructing?: boolean;
  isQueued?: boolean;
  typeCell?: BuildingLocation;
  numberCell?: number;

  typeBuilding?: TypeBuilding;
  imageUrlBuilding?: string;
  levelsBuilding?: Array<BuildingLevel>;
  researchersBuilding?: IResearcher;
  isEmptyMapCell?: boolean;
  mapCellKey?: string;
}

interface ICircularMenuStore {
  isCircularMenuOpen: boolean;
  menuPosition: { top: string; left: string } | null;
  CircularMenuType: 'building' | 'map' | null;
  CircularMenuContent: ICircularMenuContent | null;
  openCircularMenu: (
    idBuildingBackend: string | null,
    idBuilding: number,
    lvlBuilding: number,
    maxLevelBuilding: number,
    type: 'building' | 'map',
    position: { top: string; left: string },
    numberCell?: number,
    titleBuilding?: string,
    typeCell?: BuildingLocation,
    isConstructing?: boolean,
    isQueued?: boolean,
    typeBuilding?: TypeBuilding,
    imageUrlBuilding?: string,
    levelsBuilding?: Array<BuildingLevel>,
    researchersBuilding?: IResearcher,
    isEmptyMapCell?: boolean,
    mapCellKey?: string,
  ) => void;
  closeCircularMenu: () => void;
}

const useCircularMenuStore = create<ICircularMenuStore>((set) => ({
  isCircularMenuOpen: false,
  menuPosition: null,
  CircularMenuType: null,
  CircularMenuContent: null,
  openCircularMenu: (
    idBuildingBackend: string | null,
    idBuilding: number,
    lvlBuilding: number,
    maxLevelBuilding: number,
    type: 'building' | 'map',
    position: { top: string; left: string },
    numberCell?: number,
    titleBuilding?: string,
    typeCell?: BuildingLocation,
    isConstructing?: boolean,
    isQueued?: boolean,
    typeBuilding?: TypeBuilding,
    imageUrlBuilding?: string,
    levelsBuilding?: Array<BuildingLevel>,
    researchersBuilding?: IResearcher,
    isEmptyMapCell?: boolean,
    mapCellKey?: string,
  ) => {
    set({
      isCircularMenuOpen: true,
      CircularMenuType: type,
      menuPosition: position,
      CircularMenuContent: {
        idBuildingBackend,
        idBuilding,
        lvlBuilding,
        maxLevelBuilding,
        numberCell,
        titleBuilding,
        typeCell,
        isConstructing,
        isQueued,
        typeBuilding,
        imageUrlBuilding,
        levelsBuilding,
        researchersBuilding,
        isEmptyMapCell,
        mapCellKey,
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
