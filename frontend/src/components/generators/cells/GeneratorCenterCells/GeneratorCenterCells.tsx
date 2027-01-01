import { JSX, useEffect, useMemo } from 'react';
import RhombusCell from '@/components/shared/RhombusCell/RhombusCell';
import { useSyncBuildingTooltips } from '@/components/shared/BuildingTooltip/useBuildingTooltipFeed';
import CentralBuilding from '@/components/shared/CentralBuilding/CentralBuilding';
import useBuildingsStore, { useBuildings } from '@/store/useBuildingsStore';
import {
  cellCountsAll,
  isCentralBuildingAxial,
  AXIAL_TO_CELL,
  axialKey,
} from '@/constants/ConstGeneratorCenterCells';
import styles from './GeneratorCenterCells.module.sass';

type HexBounds = {
  qMin: number;
  qMax: number;
  rMin: number;
  rMax: number;
};

const DEFAULT_BOUNDS: HexBounds = {
  qMin: -6,
  qMax: 6,
  rMin: -2,
  rMax: 10,
};

export function GeneratorCenterCells(): JSX.Element {
  useSyncBuildingTooltips();
  const cellsMain = useBuildingsStore((s) => s.cells.Main);
  const getBuildingAtCell = useBuildingsStore((s) => s.getBuildingAtCell);
  const initializeCells = useBuildingsStore((s) => s.initializeCells);
  const { mainBuildingLvl } = useBuildings();

  const unlockedCount = cellCountsAll[mainBuildingLvl] ?? 0;
  const bounds = DEFAULT_BOUNDS;

  useEffect(() => {
    if (!Array.isArray(cellsMain) || cellsMain.length !== 51) {
      initializeCells();
    }
  }, [cellsMain, initializeCells]);

  const rValues = useMemo(() => {
    const arr: number[] = [];
    for (let r = bounds.rMin; r <= bounds.rMax; r++) arr.push(r);
    return arr;
  }, [bounds.rMin, bounds.rMax]);

  const qValues = useMemo(() => {
    const arr: number[] = [];
    for (let q = bounds.qMin; q <= bounds.qMax; q++) arr.push(q);
    return arr;
  }, [bounds.qMin, bounds.qMax]);

  return (
    <div className={`${styles.cellContainer} ${styles[`lvl-${mainBuildingLvl}`]}`}>
      <CentralBuilding />

      {rValues.map((r) => (
        <div key={`r-${r}`} className={`${styles.row} ${styles[`row-${r}`] ?? ''}`}>
          {qValues.map((q) => {
            const posKey = axialKey(q, r);

            if (isCentralBuildingAxial({ q, r })) {
              return <RhombusCell key={`cb-${posKey}`} type="empty" status={null} />;
            }

            const cellNumber = AXIAL_TO_CELL[posKey];

            // Нет клетки в этой позиции (пустота)
            if (!cellNumber) {
              return (
                <div key={`emptywrap-${posKey}`} className={styles.hideCell}>
                  <RhombusCell type="empty" status={null} />
                </div>
              );
            }

            // Locked
            if (cellNumber > unlockedCount) {
              return (
                <div key={`lockedwrap-${posKey}`} className={styles.hideCell}>
                  <RhombusCell type="empty" number={cellNumber} status={null} />
                </div>
              );
            }

            const cellData = getBuildingAtCell('Main', cellNumber);

            return (
              <RhombusCell
                key={`cell-${posKey}`}
                type="center"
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
