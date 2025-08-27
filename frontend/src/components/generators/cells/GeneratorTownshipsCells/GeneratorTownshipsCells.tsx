import { JSX } from 'react';
import RhombusCell from '@/components/shared/RhombusCell/RhombusCell';
import classNames from 'classnames';
import useTownshipsCellStore from '@/store/useTownshipsCellStore';

import styles from './GeneratorTownshipsCells.module.sass';

const cellStructure = {
  topLeft: [3, 2, 2, 1],
  topRight: [3, 2, 2, 1],
  bottomLeft: [1, 2, 2, 3],
  bottomRight: [1, 2, 2, 3],
};

export function GeneratorTownshipsCells(): JSX.Element {
  const { getTownshipsCellsById } = useTownshipsCellStore();
  const townshipsCells = getTownshipsCellsById();

  if (!townshipsCells || !townshipsCells.cells || townshipsCells.cells.length === 0) {
    return <></>;
  }

  // Разделяем на блоки по 8 ячеек
  const chunks = [];
  for (let i = 0; i < townshipsCells.cells.length; i += 8) {
    chunks.push(townshipsCells.cells.slice(i, i + 8));
  }

  return (
    <>
      {chunks.map((chunk, chunkIndex) => {
        const rows: React.ReactNode[] = [];
        let cellCounter = 0;

        // Получаем соответствующую структуру ячеек для каждого чанка
        const structureKey = Object.keys(cellStructure)[chunkIndex];
        const rowStructure = cellStructure[structureKey as keyof typeof cellStructure];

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
                  status={cellData.status}
                />
              ))}
            </div>,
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
