import {
  BuildingLevel,
  BuildingLocation,
  IResearcher,
  ICombatUnits,
  IShadowGuard,
  ISpy,
  TypeBuilding,
} from '@/types/GlobalTypes';
import { ResourceType } from '@/types/ResourceTypes';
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
  resourceBuilding?: ResourceType;
  imageUrlBuilding?: string;
  levelsBuilding?: Array<BuildingLevel>;
  researchersBuilding?: IResearcher;
  spiesBuilding?: ISpy;
  shadowGuardsBuilding?: IShadowGuard;
  combatUnitsBuilding?: ICombatUnits;
  isEmptyMapCell?: boolean;
  isEnemyMapCell?: boolean;
  targetProfileId?: number;
  targetPossessionId?: number;
  targetPossessionTitle?: string;
  targetOwnerLogin?: string;
  mapCellKey?: string;
  targetMonsterId?: number;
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
    resourceBuilding?: ResourceType,
    imageUrlBuilding?: string,
    levelsBuilding?: Array<BuildingLevel>,
    researchersBuilding?: IResearcher,
    spiesBuilding?: ISpy,
    shadowGuardsBuilding?: IShadowGuard,
    combatUnitsBuilding?: ICombatUnits,
    isEmptyMapCell?: boolean,
    isEnemyMapCell?: boolean,
    targetProfileId?: number,
    targetPossessionId?: number,
    targetPossessionTitle?: string,
    targetOwnerLogin?: string,
    mapCellKey?: string,
    targetMonsterId?: number,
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
    resourceBuilding?: ResourceType,
    imageUrlBuilding?: string,
    levelsBuilding?: Array<BuildingLevel>,
    researchersBuilding?: IResearcher,
    spiesBuilding?: ISpy,
    shadowGuardsBuilding?: IShadowGuard,
    combatUnitsBuilding?: ICombatUnits,
    isEmptyMapCell?: boolean,
    isEnemyMapCell?: boolean,
    targetProfileId?: number,
    targetPossessionId?: number,
    targetPossessionTitle?: string,
    targetOwnerLogin?: string,
    mapCellKey?: string,
    targetMonsterId?: number,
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
        resourceBuilding,
        imageUrlBuilding,
        levelsBuilding,
        researchersBuilding,
        spiesBuilding,
        shadowGuardsBuilding,
        combatUnitsBuilding,
        isEmptyMapCell,
        isEnemyMapCell,
        targetProfileId,
        targetPossessionId,
        targetPossessionTitle,
        targetOwnerLogin,
        mapCellKey,
        targetMonsterId,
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
