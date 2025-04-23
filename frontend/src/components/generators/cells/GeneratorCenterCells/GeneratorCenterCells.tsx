import { JSX } from 'react';

import RhombusCell from '@/components/shared/RhombusCell/RhombusCell';
import CentralBuilding from '@/components/shared/CentralBuilding/CentralBuilding';

import {
	emptyCellsMap,
	rowCounts,
} from '@/constants/ConstGeneratorCenterCells';

import { IDataPossessions } from '@/data/dataPossessions';

import styles from './GeneratorCenterCells.module.sass';

interface IGeneratorCenterCells {
	initalData: IDataPossessions;
}

const isEmptyCell = (
	mainBuildingLevel: 1 | 2 | 3 | 4 | 5,
	rowIndex: number,
	cellIndex: number
): boolean => {
	return (
		emptyCellsMap[mainBuildingLevel]?.some(
			([emptyRow, emptyCell]) =>
				rowIndex === emptyRow && cellIndex === emptyCell
		) ?? false
	);
};

export function GeneratorCenterCells({
	initalData,
}: IGeneratorCenterCells): JSX.Element {
	const rows = rowCounts[initalData.lvlMainBuilding] || [];
	let cellCounter = 1;

	return (
		<div
			className={`${styles.cellContainer} ${
				styles[`lvl-${initalData.lvlMainBuilding}`]
			}`}
		>
			<CentralBuilding mainBuildingLevel={initalData.lvlMainBuilding} />
			{rows.map((cellCount, rowIndex) => (
				<div
					key={rowIndex}
					className={`${styles.row} ${styles[`row-${rowIndex}`]}`}
				>
					{Array.from({ length: cellCount }, (_, cellIndex) => {
						if (isEmptyCell(initalData.lvlMainBuilding, rowIndex, cellIndex)) {
							return <RhombusCell key={cellIndex} type={'empty'} />;
						}
						const cellNumber = cellCounter++;
						const cellData = initalData.dataCells.centerCells.find(
							(data) => data.numberCell === cellNumber
						);

						if (cellData) {
							// Если есть данные для ячейки, передаем их в RhombusCell
							return (
								<RhombusCell
									key={cellNumber}
									type={'active'}
									number={cellNumber}
									idBuilding={cellData.idBuilding}
									lvlBuilding={cellData.lvlBuilding}
									resourceType={cellData.resourceType}
								/>
							);
						} else {
							// Если данных для ячейки нет, просто отрисовываем активную ячейку без дополнительных данных
							return (
								<RhombusCell
									key={cellNumber}
									type={'active'}
									number={cellNumber}
								/>
							);
						}
					})}
				</div>
			))}
		</div>
	);
}
