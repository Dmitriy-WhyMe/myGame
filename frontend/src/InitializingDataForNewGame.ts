import {
	IPossession,
	TypeResourceCell,
	TypeBuilding,
	TypeVisual,
} from './types/GlobalTypes';

export const initialResources = {
	gold: { count: 2000, productionPerHour: 0 },
	wood: { count: 5000, productionPerHour: 3000 },
	ore: { count: 3500, productionPerHour: 0 },
};

export const initialPossession: IPossession = {
	type: 'mainPossession',
	id: 1,
	title: 'Столица',
	visualType: TypeVisual.default,
	lvlMainBuilding: 5,
	activePossession: true,
	coordinates: {
		width: 37,
		longitude: 11,
		cellNumber: 27,
	},
};

export const initialCenterCells = [
	{
		id: 1,
		cells: [
			{
				numberCell: 3,
				idBuilding: 3,
				lvlBuilding: 1,
				typeBuilding: TypeBuilding.Extraction,
				resourceType: TypeResourceCell.null,
			},
			...Array.from({ length: 49 }, (_, index) => ({
				numberCell: index + 2,
				idBuilding: 0,
				lvlBuilding: 0,
				typeBuilding: TypeBuilding.null,
				resourceType: TypeResourceCell.null,
			})),
		],
	},
];

export const initialTownshipsCells = [
	{
		id: 1,
		cells: [
			{
				numberCell: 1,
				idBuilding: 1,
				lvlBuilding: 5,
				typeBuilding: TypeBuilding.Extraction,
				resourceType: TypeResourceCell.null,
			},
			...Array.from({ length: 31 }, (_, index) => ({
				numberCell: index + 2,
				idBuilding: 0,
				lvlBuilding: 0,
				typeBuilding: TypeBuilding.null,
				resourceType: TypeResourceCell.null,
			})),
		],
	},
];
