import type { CSSProperties } from 'react';
import TroopCard from '@/components/shared/TroopCard/TroopCard';
import { getTroopPresentation, TROOP_CONFIG } from '@/components/shared/TroopCard/troopPresentation';
import goldIcon from '@/assets/uiComponent/icons/gold.png';
import woodIcon from '@/assets/uiComponent/icons/wood.png';
import oreIcon from '@/assets/uiComponent/icons/stone.png';
import type { playerMission } from '@/store/useMissionsStore';
import styles from './MissionComposition.module.sass';

const units = TROOP_CONFIG;

const resources = [
  { type: 'gold', title: 'Золото', image: goldIcon },
  { type: 'wood', title: 'Дерево', image: woodIcon },
  { type: 'ore', title: 'Руда', image: oreIcon },
] as const;

const format = new Intl.NumberFormat('ru-RU');

function getTroops(counts: Record<string, number> | undefined) {
  if (!counts) return [];
  const known = units.flatMap(unit => {
    const count = counts[unit.id];
    return count > 0 ? [{ type: unit.id, title: unit.title, image: unit.imageUrl, count }] : [];
  });
  const unknown = Object.entries(counts)
    .filter(([type, count]) => count > 0 && !units.some(unit => unit.id === type))
    .map(([type, count]) => { const unit = getTroopPresentation(type); return { type, title: unit?.title ?? type, image: unit?.imageUrl, count }; });
  return [...known, ...unknown];
}

export default function MissionComposition({ mission, compact = false }: { mission: playerMission; compact?: boolean }) {
  // The client's estimated travel clock is not confirmation of battle resolution.
  const returning = mission.arrivalResolved === true;
  const counts = returning ? mission.returningUnits : mission.battleUnits;
  const troops = getTroops(counts);
  const cargo = returning ? mission.pendingBattleLoot : undefined;
  const positiveCargo = resources.flatMap(resource => {
    const count = cargo?.[resource.type] ?? 0;
    return count > 0 ? [{ ...resource, count }] : [];
  });

  const troopWidth = troops.length === 0 ? 260 : troops.length * 108 + (troops.length - 1) * 6;

  return (
    <div className={styles.composition} data-compact={compact} data-unit-count={troops.length}
      style={compact ? { '--troop-width': `${Math.min(644, troopWidth)}px` } as CSSProperties : undefined}
      aria-label={returning ? 'Возвращающиеся войска' : 'Отправленные войска'}>
      {counts === undefined ? (
        <p className={styles.notice}>Данные о составе войск недоступны</p>
      ) : troops.length === 0 ? (
        <p className={styles.notice}>{returning ? 'Нет выживших войск' : 'Нет отправленных войск'}</p>
      ) : (
        <ul className={styles.units} aria-label="Состав войск">
          {troops.map(troop => (
            <li className={styles.unit} key={troop.type}>
              <TroopCard
                type={troop.type}
                title={troop.title}
                imageUrl={troop.image}
                count={format.format(troop.count)}
                variant={compact ? 'compact' : 'large'}
                showTitle={!troop.image}
                nativeTitle
              />
            </li>
          ))}
        </ul>
      )}
      {!!positiveCargo.length && (
        <div className={styles.cargo}>
          <strong>Награбленное</strong>
          <ul aria-label="Перевозимая добыча">
            {positiveCargo.map(resource => (
              <li key={resource.type} aria-label={`${resource.title}: ${format.format(resource.count)}`} title={`${resource.title}: ${format.format(resource.count)}`}>
                <img src={resource.image} alt="" />
                <strong>{format.format(resource.count)}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
