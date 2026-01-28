import { JSX, useEffect } from 'react';
import RhombusCell from '@/components/shared/RhombusCell/RhombusCell';
import CentralBuilding from '@/components/shared/CentralBuilding/CentralBuilding';
import { useCenterCellsStore } from '@/store/stores';
import { useResources } from '@/store/useResourcesStore';
import { emptyCellsMap, rowCounts } from '@/constants/ConstGeneratorCenterCells';
import styles from './GeneratorCenterCells.module.sass';
import { PlayerBuilding } from '@/types/GlobalTypes';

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
  const { centerCell, getBuildingAtCell, syncWithBackend, initialize } =
    useCenterCellsStore();
  const { buildings } = useResources(); // Получаем здания с бэка

  const mainBuildingLevel = 5; // Можно получать из store центрального здания
  const rows = rowCounts[mainBuildingLevel] || [];
  let cellCounter = 1;

  // Синхронизируем когда приходят здания с бэка
  useEffect(() => {
    if (buildings && buildings.length > 0) {
      // Фильтруем здания только для центра (Main)
      const centerBuildings = buildings.filter(
        (b: PlayerBuilding) => b.location === 'Main',
      );

      if (centerBuildings.length > 0) {
        syncWithBackend(centerBuildings);
      }
    }
  }, [buildings, syncWithBackend]);

  // Инициализируем при первом рендере если нужно
  useEffect(() => {
    if (!centerCell || centerCell.cells.length !== 51) {
      initialize();
    }
  }, [initialize, centerCell]);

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

            const cellData = getBuildingAtCell(cellNumber);

            if (cellData) {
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
