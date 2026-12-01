import { useMemo } from 'react';
import useBuildingsStore from '@/store/useBuildingsStore';

import styles from './TroopsPanel.module.sass';

const TROOP_CONFIG = [
  {
    id: 'porter',
    imageUrl: '/assets/units/Носильщик-1-Раса.png',
  },
  {
    id: 'warrior',
    imageUrl: '/assets/units/Воин-1-Раса.png',
  },
  {
    id: 'horseman',
    imageUrl: '/assets/units/Всадник-1-Раса.png',
  },
  {
    id: 'archer',
    imageUrl: '/assets/units/Лучник-1-Раса.png',
  },
  {
    id: 'flying',
    imageUrl: '/assets/units/Летающий-1-Раса.png',
  },
] as const;

type TroopType = (typeof TROOP_CONFIG)[number]['id'];

type TroopCard = {
  id: TroopType;
  count: number;
  imageUrl: string;
};

const getInitialTroopCounts = (): Record<TroopType, number> =>
  TROOP_CONFIG.reduce(
    (counts, { id }) => ({
      ...counts,
      [id]: 0,
    }),
    {} as Record<TroopType, number>,
  );

const TroopsPanel = () => {
  const buildings = useBuildingsStore((state) => state.buildings);

  const troops = useMemo<TroopCard[]>(() => {
    const counts = buildings.reduce((acc, building) => {
      const units = building.combatUnits;
      if (!units) return acc;

      const unitType = units.unitType as TroopType;
      if (!(unitType in acc)) return acc;

      acc[unitType] += Math.max(0, units.alive ?? 0);
      return acc;
    }, getInitialTroopCounts());

    return TROOP_CONFIG.map((troop) => ({
      ...troop,
      count: counts[troop.id],
    }));
  }, [buildings]);

  return (
    <aside className={styles.troopsPanel} aria-label="Панель войск">
      <div className={styles.troopsBody}>
        <div className={styles.panel}>
          <div className={`${styles.rail} ${styles.railTop}`} aria-hidden="true" />
          <div className={`${styles.rail} ${styles.railRight}`} aria-hidden="true" />
          <div className={`${styles.rail} ${styles.railBottom}`} aria-hidden="true" />
          <div className={`${styles.rail} ${styles.railLeft}`} aria-hidden="true" />
          <div className={`${styles.corner} ${styles.cornerTopLeft}`} aria-hidden="true" />
          <div className={`${styles.corner} ${styles.cornerTopRight}`} aria-hidden="true" />
          <div className={`${styles.corner} ${styles.cornerBottomLeft}`} aria-hidden="true" />
          <div className={`${styles.corner} ${styles.cornerBottomRight}`} aria-hidden="true" />

          <div className={styles.slots}>
            {troops.map((troop) => (
              <div className={styles.slotWrap} key={troop.id}>
                <div
                  className={`${styles.troopCard} ${troop.count === 0 ? styles.troopCardEmpty : ''}`}
                  aria-label={`${troop.id}: ${troop.count}`}
                >
                  <img src={troop.imageUrl} alt="" className={styles.troopImage} />
                  <div className={styles.troopFooter}>
                    <span className={styles.countIcon} aria-hidden="true" />
                    <span className={styles.troopCount}>{troop.count}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className={`${styles.standard} ${styles.standardLeft}`} aria-hidden="true" />
        <div className={`${styles.standard} ${styles.standardRight}`} aria-hidden="true" />
      </div>

      <div className={styles.ornament} aria-hidden="true">
        <div className={`${styles.ribbon} ${styles.ribbonLeft}`} />
        <div className={styles.crest} />
        <div className={`${styles.ribbon} ${styles.ribbonRight}`} />
      </div>
    </aside>
  );
};

export default TroopsPanel;
