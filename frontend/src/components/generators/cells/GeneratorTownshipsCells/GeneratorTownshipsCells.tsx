import { JSX, useEffect } from 'react';
import RhombusCell from '@/components/shared/RhombusCell/RhombusCell';
import classNames from 'classnames';
import { useTownshipsCellStore } from '@/store/stores';
import { useResources } from '@/store/useResourcesStore';
import styles from './GeneratorTownshipsCells.module.sass';
import { PlayerBuilding } from '@/types/GlobalTypes';

const cellStructure = {
  topLeft: [3, 2, 2, 1],
  topRight: [3, 2, 2, 1],
  bottomLeft: [1, 2, 2, 3],
  bottomRight: [1, 2, 2, 3],
};

const TOTAL_CELLS = 32;

export function GeneratorTownshipsCells(): JSX.Element {
  const townshipsCell = useTownshipsCellStore((state) => state.townshipsCell);
  const initialize = useTownshipsCellStore((state) => state.initialize);
  const syncWithBackend = useTownshipsCellStore((state) => state.syncWithBackend);
  const getBuildingAtCell = useTownshipsCellStore((state) => state.getBuildingAtCell);

  // Получаем здания из useResourcesStore
  const { buildings } = useResources();

  // Синхронизируем когда приходят здания с бэка
  useEffect(() => {
    if (buildings && buildings.length > 0) {
      // Фильтруем здания только для поселения
      const townshipBuildings = buildings.filter(
        (b: PlayerBuilding) => b.location === 'Township',
      );

      if (townshipBuildings.length > 0) {
        syncWithBackend(townshipBuildings);
      }
    }
  }, [buildings, syncWithBackend]);

  // Инициализируем при первом рендере если нужно
  useEffect(() => {
    if (!townshipsCell || townshipsCell.cells.length !== TOTAL_CELLS) {
      initialize();
    }
  }, [initialize, townshipsCell]);

  // Создаем массив всех ячеек
  const allCells = Array.from({ length: TOTAL_CELLS }, (_, i) => {
    const cellNumber = i + 1;
    if (townshipsCell && townshipsCell.cells) {
      const cellData = getBuildingAtCell(cellNumber);
      return (
        cellData || {
          numberCell: cellNumber,
          idBuilding: 0,
          lvlBuilding: 0,
          typeBuilding: 'null',
          status: null,
          resourceType: null,
        }
      );
    }
    return {
      numberCell: cellNumber,
      idBuilding: 0,
      lvlBuilding: 0,
      typeBuilding: 'null',
      status: null,
      resourceType: null,
    };
  });

  // Разделяем на блоки по 8 ячеек
  const chunks = [];
  for (let i = 0; i < allCells.length; i += 8) {
    chunks.push(allCells.slice(i, i + 8));
  }

  return (
    <div className={styles.container}>
      {chunks.map((chunk, chunkIndex) => {
        const rows: React.ReactNode[] = [];
        let cellCounter = 0;

        const structureKey = Object.keys(cellStructure)[chunkIndex];
        const rowStructure = cellStructure[structureKey as keyof typeof cellStructure];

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
          cellCounter += count;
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
