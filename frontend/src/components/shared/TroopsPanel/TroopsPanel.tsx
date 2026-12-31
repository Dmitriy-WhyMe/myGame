import { useMemo } from 'react';
import useBuildingsStore from '@/store/useBuildingsStore';
import useSpyViewStore from '@/store/useSpyViewStore';
import Tooltip from '@/components/ui/Tooltip/Tooltip';
import type { ICombatUnits } from '@/types/GlobalTypes';

import styles from './TroopsPanel.module.sass';

const TROOP_CONFIG = [
  {
    id: 'porter',
    title: 'Носильщик',
    imageUrl: '/assets/units/Носильщик-1-Раса.png',
  },
  {
    id: 'warrior',
    title: 'Воин',
    imageUrl: '/assets/units/Воин-1-Раса.png',
  },
  {
    id: 'horseman',
    title: 'Всадник',
    imageUrl: '/assets/units/Всадник-1-Раса.png',
  },
  {
    id: 'archer',
    title: 'Лучник',
    imageUrl: '/assets/units/Лучник-1-Раса.png',
  },
  {
    id: 'flying',
    title: 'Летающий',
    imageUrl: '/assets/units/Летающий-1-Раса.png',
  },
] as const;

type TroopType = (typeof TROOP_CONFIG)[number]['id'];

type TroopCard = {
  id: TroopType;
  title: string;
  count: number;
  imageUrl: string;
  stats?: NonNullable<ICombatUnits['stats']>;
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
  const monsterTroops = useSpyViewStore((state) =>
    state.isViewing && state.snapshot?.isMonster
      ? state.snapshot.monsterTroops
      : undefined,
  );
  const monsterTroopStats = useSpyViewStore((state) =>
    state.isViewing && state.snapshot?.isMonster
      ? state.snapshot.monsterTroopStats
      : undefined,
  );

  const troops = useMemo<TroopCard[]>(() => {
    if (monsterTroops) {
      return TROOP_CONFIG.map((troop) => ({
        ...troop,
        count: Math.max(0, Math.floor(monsterTroops[troop.id] ?? 0)),
        stats: monsterTroopStats?.[troop.id],
      }));
    }

    const stats: Partial<Record<TroopType, NonNullable<ICombatUnits['stats']>>> = {};
    const counts = buildings.reduce((acc, building) => {
      const units = building.combatUnits;
      if (!units) return acc;

      const unitType = units.unitType as TroopType;
      if (!(unitType in acc)) return acc;

      acc[unitType] += Math.max(0, units.alive ?? 0);
      if (!stats[unitType] && units.stats) stats[unitType] = units.stats;
      return acc;
    }, getInitialTroopCounts());

    return TROOP_CONFIG.map((troop) => ({
      ...troop,
      count: counts[troop.id],
      stats: stats[troop.id],
    }));
  }, [buildings, monsterTroopStats, monsterTroops]);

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
                <Tooltip
                  className={styles.troopTooltip}
                  preferredPlacement="top"
                  disabled={!troop.stats}
                  content={
                    troop.stats ? (
                      <>
                        <p><b>{troop.title}</b></p>
                        <p>Уровень: {troop.stats.unitLevel}</p>
                        <p>Атака: {troop.stats.attack}</p>
                        <p>Защита: {troop.stats.defense}</p>
                        <p>Здоровье: {troop.stats.health}</p>
                        <p>Грузоподъёмность: {troop.stats.capacity}</p>
                      </>
                    ) : null
                  }
                >
                  <div
                    className={`${styles.troopCard} ${troop.count === 0 ? styles.troopCardEmpty : ''}`}
                    aria-label={`${troop.title}: ${troop.count}`}
                    tabIndex={troop.stats ? 0 : -1}
                  >
                    <img src={troop.imageUrl} alt="" className={styles.troopImage} />
                    <div className={styles.troopFooter}>
                      <span className={styles.countIcon} aria-hidden="true" />
                      <span className={styles.troopCount}>{troop.count}</span>
                    </div>
                  </div>
                </Tooltip>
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
