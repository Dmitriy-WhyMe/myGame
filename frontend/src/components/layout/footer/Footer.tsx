import { useKindeAuth } from '@kinde-oss/kinde-auth-react';
import { useSettingsStore } from '@/store/stores';
import styles from './Footer.module.sass';

const Footer = () => {
  const { logout } = useKindeAuth();
  const { species, speciesChange } = useSettingsStore();
  return (
    <div className={styles.footer}>
      <div className={styles.row}>
        <div className={styles.mainBtns}>
          <button>Сообщения</button>
          <button>Миссии</button>
          <button>Наука</button>
          <button>Глобальная карта</button>
        </div>

        <div className={styles.settingsBtns}>
          {species === 'cells' && (
            <button onClick={() => speciesChange('buildingLevels')}>
              Смена вида на Уровень зданий
            </button>
          )}
          {species === 'buildingLevels' && (
            <button onClick={() => speciesChange('grid')}>Смена вида на сетку</button>
          )}
          {species === 'grid' && (
            <button onClick={() => speciesChange('cells')}>Смена вида на ячейки</button>
          )}
          <button>Настройки</button>
          <button onClick={() => logout()}>Sign out</button>
        </div>
      </div>
    </div>
  );
};

export default Footer;
