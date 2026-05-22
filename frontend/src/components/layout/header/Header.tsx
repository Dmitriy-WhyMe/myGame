import { useResources, useResourcesSync } from '@/store/useResourcesStore';
import { useScience, useScienceSync } from '@/store/useScienceStore';
import styles from './Header.module.sass';
import { usePeople, usePeopleSync } from '@/store/usePeopleStore';

const Header = () => {
  useResourcesSync();
  useScienceSync();
  usePeopleSync();

  const {
    gold,
    wood,
    ore,
    goldPerHour,
    woodPerHour,
    orePerHour,
    goldMax,
    woodMax,
    oreMax,
    warehouseCapacity,
  } = useResources();

  const { science, sciencePerHour, scienceMax } = useScience();

  const { total, free, workers, perHour, max } = usePeople();

  return (
    <div className={styles.header}>
      <div className={styles.row}>
        <div className={styles.resources}>
          <div className={`${styles.item} ${gold > 0 ? styles.hasData : ''}`}>
            <span className={styles.label}>Золото: </span>
            <span
              className={[
                styles.value,
                gold === goldMax && styles.danger,
                gold > goldMax && styles.error,
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {gold} {goldPerHour > 0 ? `(+${goldPerHour}/ч)` : ''}
            </span>
          </div>

          <div className={`${styles.item} ${wood > 0 ? styles.hasData : ''}`}>
            <span className={styles.label}>Дерево: </span>
            <span
              className={[
                styles.value,
                wood === woodMax && styles.danger,
                wood > woodMax && styles.error,
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {wood} {woodPerHour > 0 ? `(+${woodPerHour}/ч)` : ''}
            </span>
          </div>

          <div className={`${styles.item} ${ore > 0 ? styles.hasData : ''}`}>
            <span className={styles.label}>Камень: </span>
            <span
              className={[
                styles.value,
                ore === oreMax && styles.danger,
                ore > oreMax && styles.error,
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {ore} {orePerHour > 0 ? `(+${orePerHour}/ч)` : ''}
            </span>
          </div>

          <div className={`${styles.item} ${science > 0 ? styles.hasData : ''}`}>
            <span className={styles.label}>Наука: </span>
            <span
              className={[
                styles.value,
                science === scienceMax && styles.danger,
                science > scienceMax && styles.error,
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {science} {sciencePerHour > 0 ? `(+${sciencePerHour}/час)` : ''}
            </span>
          </div>

          <div
            className={`${styles.item} ${warehouseCapacity > 0 ? styles.hasData : ''}`}
          >
            <span className={styles.label}>Склад: </span>
            <span className={styles.value}>{warehouseCapacity}</span>
          </div>
        </div>

        <div className={styles.people}>
          <p>
            Всего населения:{' '}
            <span>
              {total} / {max} {perHour > 0 ? `(+${perHour}/ч)` : ''}
            </span>
          </p>
          <p>
            Свободное население: <span>{free}</span>
          </p>
          <p>
            Занято рабочими: <span>{workers}</span>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Header;
