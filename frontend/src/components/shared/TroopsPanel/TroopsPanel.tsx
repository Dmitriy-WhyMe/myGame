import { useMemo } from 'react';
import useBuildingsStore from '@/store/useBuildingsStore';
import useSpyViewStore from '@/store/useSpyViewStore';
import Tooltip from '@/components/ui/Tooltip/Tooltip';
import TroopCard from '@/components/shared/TroopCard/TroopCard';
import { TROOP_CONFIG, type TroopType } from '@/components/shared/TroopCard/troopPresentation';
import type { ICombatUnits } from '@/types/GlobalTypes';

import styles from './TroopsPanel.module.sass';

type TroopData = {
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

  const troops = useMemo<TroopData[]>(() => {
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
                  <TroopCard
                    type={troop.id}
                    title={troop.title}
                    imageUrl={troop.imageUrl}
                    count={troop.count}
                    variant="panel"
                    empty={troop.count === 0}
                    tabIndex={troop.stats ? 0 : -1}
                  />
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
