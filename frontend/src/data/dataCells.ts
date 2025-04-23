import { cellCountsAll } from '@/constants/ConstGeneratorCenterCells';

export type CellData = {
	numberCell: number;
	idBuilding: number;
	lvlBuilding: number;
	resourceType: 'empty' | 'ore';
};

const generateDataCells = (level: number) => {
	return {
		centerCells: [
			{
				numberCell: 1,
				idBuilding: 3,
				lvlBuilding: 1,
				resourceType: 'ore',
			},
			...Array.from({ length: cellCountsAll[level] - 4 - 1 }, (_, index) => ({
				numberCell: index + 2,
				idBuilding: 0,
				lvlBuilding: 0,
				resourceType: 'empty',
			})), //-4 это главное здание 4 клетки, -1 т.к. первый элемент у нас уже есть
		] as CellData[],
		townshipsCells: [
			{
				numberCell: 1,
				idBuilding: 1,
				lvlBuilding: 1,
				resourceType: 'empty',
			},
			...Array.from({ length: 31 }, (_, index) => ({
				numberCell: index + 2,
				idBuilding: 0,
				lvlBuilding: 0,
				resourceType: 'empty',
			})),
		] as CellData[],
	};
};

export const dataCellsLvl1 = generateDataCells(1);
export const dataCellsLvl2 = generateDataCells(2);
export const dataCellsLvl3 = generateDataCells(3);
export const dataCellsLvl4 = generateDataCells(4);
export const dataCellsLvl5 = generateDataCells(5);
