import { JSX } from 'react';
import RhombusCell from '@/components/shared/RhombusCell/RhombusCell';
import { IDataPossessions } from '@/data/dataPossessions';

import styles from './GeneratorTownshipsCells.module.sass';
import classNames from 'classnames';

interface IGeneratorTownshipsCells {
	initialData: IDataPossessions;
}

const cellStructure = {
	topLeft: [3, 2, 2, 1],
	topRight: [3, 2, 2, 1],
	bottomLeft: [1, 2, 2, 3],
	bottomRight: [1, 2, 2, 3],
};

export function GeneratorTownshipsCells({
	initialData,
}: IGeneratorTownshipsCells): JSX.Element {
	const townshipsCells = initialData.dataCells.townshipsCells;

	// Разделяем на блоки по 8 ячеек
	const chunks = [];
	for (let i = 0; i < townshipsCells.length; i += 8) {
		chunks.push(townshipsCells.slice(i, i + 8));
	}

	return (
		<>
			{chunks.map((chunk, chunkIndex) => {
				const rows: React.ReactNode[] = [];
				let cellCounter = 0;

				// Получаем соответствующую структуру ячеек для каждого чанка
				const structureKey = Object.keys(cellStructure)[chunkIndex];
				const rowStructure =
					cellStructure[structureKey as keyof typeof cellStructure];

				// Формируем строки для текущего чанка с учетом cellStructure
				rowStructure.forEach((count, rowIndex) => {
					const cellsInRow = chunk.slice(cellCounter, cellCounter + count);
					rows.push(
						<div
							key={`row-${chunkIndex}-${rowIndex}`}
							className={`${styles.cellRow} ${styles[`row-${rowIndex}`]}`}
						>
							{cellsInRow.map((cellData) => (
								<RhombusCell
									key={cellData.numberCell}
									type={'township'}
									number={cellData.numberCell}
									idBuilding={cellData.idBuilding}
									lvlBuilding={cellData.lvlBuilding}
									resourceType={cellData.resourceType}
								/>
							))}
						</div>
					);
					cellCounter += count; // Увеличиваем счетчик на количество ячеек в текущем ряду
				});

				// Определяем класс для чанка по индексу
				const chunkClass = classNames(styles.chunk, {
					[styles.topLeft]: chunkIndex === 0,
					[styles.topRight]: chunkIndex === 1,
					[styles.bottomLeft]: chunkIndex === 2,
					[styles.bottomRight]: chunkIndex === 3,
				});

				return (
					<div key={chunkIndex} className={chunkClass}>
						{rows}
					</div>
				);
			})}
		</>
	);
}
