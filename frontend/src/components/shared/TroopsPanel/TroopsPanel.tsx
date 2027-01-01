import { useMemo } from 'react';
import useBuildingsStore from '@/store/useBuildingsStore';
import useSpyViewStore from '@/store/useSpyViewStore';
import Tooltip from '@/components/ui/Tooltip/Tooltip';
import TroopCard from '@/components/shared/TroopCard/TroopCard';
import { TROOP_CONFIG, TROOP_STATS, getTroopMatchups, type TroopType } from '@/components/shared/TroopCard/troopPresentation';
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

function TroopMatchups({ type }: { type: TroopType }) {
  const matchups = getTroopMatchups(type);
  const troop = TROOP_CONFIG.find(item => item.id === type);
  if (!matchups || !troop) return null;
  return (
    <div className={styles.matchups}>
      {([
        { direction: 'right', target: matchups.prey, label: `${troop.title} — преследует: ${matchups.prey.title}` },
        { direction: 'left', target: matchups.predator, label: `${troop.title} — его преследует: ${matchups.predator.title}` },
      ] as const).map(({ direction, target, label }) => (
        <div className={styles.matchup} key={direction} role="img" aria-label={label} title={label}>
          <img className={styles.matchupIcon} src={troop.iconUrl} alt="" />
          <span className={styles.swordSlot}>
            <img className={styles.matchupSword} data-direction={direction} src="/assets/units/icons/sword.webp" alt="" />
          </span>
          <img className={styles.matchupIcon} src={target.iconUrl} alt="" />
        </div>
      ))}
    </div>
  );
}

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
                  tooltipClassName={styles.troopTooltipContent}
                  preferredPlacement="top"
                  disabled={!troop.stats}
                  content={
                    troop.stats ? (
                      <>
                        <div className={styles.tooltipHeading}>
                          <b>{troop.title}</b>
                          <span title="Уровень" aria-label={`Уровень: ${troop.stats.unitLevel}`}>{troop.stats.unitLevel} ур.</span>
                        </div>
                        <div className={styles.statList} aria-label="Характеристики">
                          {TROOP_STATS.map(({ id, title, iconUrl }) => (
                            <div className={styles.statRow} key={id} role="img"
                              aria-label={`${title}: ${troop.stats?.[id] ?? '—'}`} title={title}>
                              <img src={iconUrl} alt="" />
                              <strong>{troop.stats?.[id] ?? '—'}</strong>
                            </div>
                          ))}
                        </div>
                        <TroopMatchups type={troop.id} />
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
