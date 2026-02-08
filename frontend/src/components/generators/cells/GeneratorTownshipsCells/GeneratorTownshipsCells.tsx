import { JSX, useEffect } from 'react';
import RhombusCell from '@/components/shared/RhombusCell/RhombusCell';
import classNames from 'classnames';
import useBuildingsStore from '@/store/useBuildingsStore';
import styles from './GeneratorTownshipsCells.module.sass';

const cellStructure = {
  topLeft: [3, 2, 2, 1],
  topRight: [3, 2, 2, 1],
  bottomLeft: [1, 2, 2, 3],
  bottomRight: [1, 2, 2, 3],
};

const TOTAL_CELLS = 32;

const structureKeys = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'] as const;

export function GeneratorTownshipsCells(): JSX.Element {
  const cellsTownship = useBuildingsStore((s) => s.cells.Township);
  const getBuildingAtCell = useBuildingsStore((s) => s.getBuildingAtCell);
  const initializeCells = useBuildingsStore((s) => s.initializeCells);

  useEffect(() => {
    if (!Array.isArray(cellsTownship) || cellsTownship.length !== TOTAL_CELLS) {
      initializeCells();
    }
  }, [cellsTownship, initializeCells]);

  const allCells = Array.from({ length: TOTAL_CELLS }, (_, i) => {
    const cellNumber = i + 1;
    const cellData = getBuildingAtCell('Township', cellNumber);

    return (
      cellData ?? {
        numberCell: cellNumber,
        idBuilding: 0,
        lvlBuilding: 0,
        typeBuilding: 'null',
        status: null,
        resourceType: null,
      }
    );
  });

  const chunks = [];
  for (let i = 0; i < allCells.length; i += 8) {
    chunks.push(allCells.slice(i, i + 8));
  }

  return (
    <div className={styles.container}>
      {chunks.map((chunk, chunkIndex) => {
        const structureKey = structureKeys[chunkIndex];
        const rowStructure = cellStructure[structureKey];

        let cellCounter = 0;

        const rows = rowStructure.map((count, rowIndex) => {
          const cellsInRow = chunk.slice(cellCounter, cellCounter + count);
          cellCounter += count;

          return (
            <div
              key={`row-${chunkIndex}-${rowIndex}`}
              className={`${styles.cellRow} ${styles[`row-${rowIndex}`]}`}
            >
              {cellsInRow.map((cellData) => (
                <RhombusCell
                  key={`cell-${chunkIndex}-${cellData.numberCell}`}
                  type="township"
                  number={cellData.numberCell}
                  idBuilding={cellData.idBuilding ?? 0}
                  lvlBuilding={cellData.lvlBuilding ?? 0}
                  resourceType={cellData.resourceType ?? null}
                  status={cellData.status ?? null}
                />
              ))}
            </div>
          );
        });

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
    </div>
  );
}
