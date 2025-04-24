// Перечень визуального отображения замка на карте
export enum TypeVisual {
	'default',
}

// Перечень месторожднеий в клетке
export enum TypeResourceCell {
	'Ore',
	null,
}

// Перечень типов зданий
export enum TypeBuilding {
	'Extraction',
	null,
}

// Интерфейс для ячейки
export interface ICellData {
	numberCell: number;
	idBuilding: number;
	lvlBuilding: number;
	typeBuilding: TypeBuilding;
	resourceType: TypeResourceCell;
}

// Интерфейс для координат
export interface ICoordinate {
	width: number;
	longitude: number;
	cellNumber: number;
}

// Интерфейс для главного здания
export interface IPossession {
	type: 'mainPossession' | 'defaultPossession';
	id: number;
	title: string;
	visualType: TypeVisual;
	lvlMainBuilding: 1 | 2 | 3 | 4 | 5;
	activePossession: boolean;
	coordinates: ICoordinate;
}
