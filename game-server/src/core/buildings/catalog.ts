import {
	combatBuildings,
	extractionBuildings,
	mainBuilding,
	municipalBuildings,
	specialBuildings,
} from '../../data/buildings';
import {
	Building,
	BuildingLocation,
	BuildingType,
	CapacityBuildingLevel,
	CombatBuilding,
	ExtractionBuilding,
	MainBuilding,
	MunicipalBuilding,
	SpecialBuilding,
} from '../../types/buildings.types';

export type BuildingTemplate =
	| ExtractionBuilding
	| MunicipalBuilding
	| SpecialBuilding
	| CombatBuilding
	| MainBuilding;

export const MAIN_BUILDING_ID = 0;

export const getBuildingTemplate = (
	buildingId: number
): BuildingTemplate | undefined => {
	if (buildingId === MAIN_BUILDING_ID) return mainBuilding;

	return (
		extractionBuildings.find((building) => building.id === buildingId) ||
		municipalBuildings.find((building) => building.id === buildingId) ||
		specialBuildings.find((building) => building.id === buildingId) ||
		combatBuildings.find((building) => building.id === buildingId)
	);
};

export const getMainBuildingTemplateForCatalog =
	(): Building<CapacityBuildingLevel> => ({
		id: MAIN_BUILDING_ID,
		title: 'Р¦РµРЅС‚СЂР°Р»СЊРЅРѕРµ Р·РґР°РЅРёРµ',
		imageUrl: mainBuilding.imageUrl,
		type: BuildingType.Main,
		buildingLocation: BuildingLocation.Main,
		maxLevel: mainBuilding.maxLevel,
		levels: mainBuilding.levels,
		cellPosition: 0,
	});

export const getAllBuildingTemplates = (): Building[] => [
	getMainBuildingTemplateForCatalog(),
	...extractionBuildings,
	...municipalBuildings,
	...specialBuildings,
	...combatBuildings,
];
