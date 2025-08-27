import { JSX } from 'react';

import RhombusCell from '@/components/shared/RhombusCell/RhombusCell';
import CentralBuilding from '@/components/shared/CentralBuilding/CentralBuilding';

import { useAllPossessionsStore, useCenterCellsStore } from '@/store/stores';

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
  const { getActivePossession } = useAllPossessionsStore();
  const { getCenterCellById } = useCenterCellsStore();

  // Получаем активное владение
  const activePossession = getActivePossession();
  const mainBuildingLevel = activePossession ? activePossession.lvlMainBuilding : 1;
  const rows = rowCounts[mainBuildingLevel] || [];
  let cellCounter = 1;
  const centerCells = getCenterCellById();

  if (!centerCells || !centerCells.cells || centerCells.cells.length === 0) {
    return <></>;
  }

  return (
    <div className={`${styles.cellContainer} ${styles[`lvl-${mainBuildingLevel}`]}`}>
      <CentralBuilding />
      {rows.map((cellCount, rowIndex) => (
        <div key={rowIndex} className={`${styles.row} ${styles[`row-${rowIndex}`]}`}>
          {Array.from({ length: cellCount }, (_, cellIndex) => {
            if (isEmptyCell(mainBuildingLevel, rowIndex, cellIndex)) {
              return <RhombusCell key={cellIndex} type={'empty'} status={null} />;
            }
            const cellNumber = cellCounter++;
            const cellData = centerCells.cells.find(
              (data) => data.numberCell === cellNumber,
            );

            if (cellData) {
              // Если есть данные для ячейки, передаем их в RhombusCell
              return (
                <RhombusCell
                  key={cellNumber}
                  type={'center'}
                  number={cellNumber}
                  idBuilding={cellData.idBuilding}
                  lvlBuilding={cellData.lvlBuilding}
                  resourceType={cellData.resourceType}
                  status={cellData.status}
                />
              );
            } else {
              // Если данных для ячейки нет, просто отрисовываем активную ячейку без дополнительных данных
              return (
                <RhombusCell
                  key={cellNumber}
                  type={'center'}
                  number={cellNumber}
                  status={null}
                />
              );
            }
          })}
        </div>
      ))}
    </div>
  );
}
