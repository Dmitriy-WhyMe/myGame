import { useResources, useResourcesSync } from '@/store/useResourcesStore';
import { useBuildingsSync } from '@/store/useBuildingsStore';
import styles from './Header.module.sass';

const Header = () => {
  useResourcesSync();
  //useBuildingsSync();
  const { gold, wood, ore } = useResources();

  return (
    <div className={styles.header}>
      <div className={styles.row}>
        <div className={styles.resources}>
          <div className={`${styles.item} ${gold > 0 ? styles.hasData : ''}`}>
            <span className={styles.label}>Золото:</span>
            <span className={styles.value}>{gold}</span>
          </div>

          <div className={`${styles.item} ${wood > 0 ? styles.hasData : ''}`}>
            <span className={styles.label}>Дерево:</span>
            <span className={styles.value}>{wood}</span>
          </div>

          <div className={`${styles.item} ${ore > 0 ? styles.hasData : ''}`}>
            <span className={styles.label}>Руда:</span>
            <span className={styles.value}>{ore}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Header;
