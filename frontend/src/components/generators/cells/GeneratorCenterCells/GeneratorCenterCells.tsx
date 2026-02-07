import { JSX, useEffect, useMemo } from 'react';
import RhombusCell from '@/components/shared/RhombusCell/RhombusCell';
import CentralBuilding from '@/components/shared/CentralBuilding/CentralBuilding';
import useBuildingsStore, { useBuildings } from '@/store/useBuildingsStore';
import {
  cellCountsAll,
  isCentralBuildingAxial,
} from '@/constants/ConstGeneratorCenterCells';
import { AXIAL_TO_CELL, axialKey } from '@/constants/ConstGeneratorCenterCells';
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
        <div key={r} className={`${styles.row} ${styles[`row-${r}`] ?? ''}`}>
          {qValues.map((q) => {
            if (isCentralBuildingAxial({ q, r })) {
              return <RhombusCell key={`cb-${q}-${r}`} type="empty" status={null} />;
            }

            const posKey = axialKey(q, r);
            const cellNumber = AXIAL_TO_CELL[posKey];

            if (!cellNumber) {
              return (
                <div key={posKey} className={styles.hideCell}>
                  <RhombusCell type="empty" status={null} />
                </div>
              );
            }

            // Locked
            if (cellNumber > unlockedCount) {
              return (
                <div className={styles.hideCell}>
                  <RhombusCell
                    key={cellNumber}
                    type="empty" // или "locked"
                    number={cellNumber}
                    status={null}
                  />
                </div>
              );
            }

            const cellData = getBuildingAtCell('Main', cellNumber);

            return (
              <RhombusCell
                key={cellNumber}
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
