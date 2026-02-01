import { JSX, useEffect } from 'react';
import RhombusCell from '@/components/shared/RhombusCell/RhombusCell';
import CentralBuilding from '@/components/shared/CentralBuilding/CentralBuilding';
import useBuildingsStore from '@/store/useBuildingsStore';
import { emptyCellsMap, rowCounts } from '@/constants/ConstGeneratorCenterCells';
import styles from './GeneratorCenterCells.module.sass';

const isEmptyCell = (
  mainBuildingLevel: 1 | 2 | 3 | 4 | 5,
  rowIndex: number,
  cellIndex: number,
): boolean => {
  return (
    emptyCellsMap[mainBuildingLevel]?.some(
      ([emptyRow, emptyCell]) => rowIndex === emptyRow && cellIndex === emptyCell,
    ) ?? false
  );
};

export function GeneratorCenterCells(): JSX.Element {
  const cellsMain = useBuildingsStore((s) => s.cells.Main);
  const getBuildingAtCell = useBuildingsStore((s) => s.getBuildingAtCell);
  const initializeCells = useBuildingsStore((s) => s.initializeCells);

  const mainBuildingLevel = 5;
  const rows = rowCounts[mainBuildingLevel] || [];
  let cellCounter = 1;

  useEffect(() => {
    if (!Array.isArray(cellsMain) || cellsMain.length !== 51) {
      initializeCells();
    }
  }, [cellsMain, initializeCells]);

  return (
    <div className={`${styles.cellContainer} ${styles[`lvl-${mainBuildingLevel}`]}`}>
      <CentralBuilding />

      {rows.map((cellCount, rowIndex) => (
        <div key={rowIndex} className={`${styles.row} ${styles[`row-${rowIndex}`]}`}>
          {Array.from({ length: cellCount }, (_, cellIndex) => {
            if (isEmptyCell(mainBuildingLevel, rowIndex, cellIndex)) {
              return (
                <RhombusCell
                  key={`${rowIndex}-${cellIndex}`}
                  type={'empty'}
                  status={null}
                />
              );
            }

            const cellNumber = cellCounter++;
            const cellData = getBuildingAtCell('Main', cellNumber);

            return (
              <RhombusCell
                key={cellNumber}
                type={'center'}
                number={cellNumber}
                idBuilding={cellData?.idBuilding ?? 0}
                lvlBuilding={cellData?.lvlBuilding ?? 0}
                resourceType={cellData?.resourceType ?? null}
                status={cellData?.status ?? null}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}
