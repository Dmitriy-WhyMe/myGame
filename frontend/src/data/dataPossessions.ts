import { CellData, dataCellsLvl5 } from './dataCells';

export interface IDataPossessions {
	type: 'main';
	title: string;
	visualType: 'default';
	lvlMainBuilding: 1 | 2 | 3 | 4 | 5;
	coordinates: {
		width: number;
		longitude: number;
		cellNumber: number;
	};
	dataCells: {
		centerCells: CellData[];
		townshipsCells: CellData[];
	};
}

export const DataPossessions: IDataPossessions[] = [
	{
		type: 'main',
		title: 'Новый город',
		visualType: 'default',
		lvlMainBuilding: 5,
		coordinates: {
			width: 37,
			longitude: 11,
			cellNumber: 27,
		},
		dataCells: dataCellsLvl5,
	},
];
