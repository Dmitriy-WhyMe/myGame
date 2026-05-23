import { useAuthStore, useModalStore, useSettingsStore } from '@/store/stores';
import { useMissions, useMissionsSync } from '@/store/useMissionsStore';
import { useScienceSync } from '@/store/useScienceStore';
import Missions from '@/components/modals/Missions/Missions';
import ScienceTree from '@/components/modals/ScienceTree/ScienceTree';
import { Link, useNavigate } from 'react-router-dom';
import styles from './Footer.module.sass';

type FooterProps = {
  page?: 'Map';
};

const Footer = ({ page }: FooterProps) => {
  useMissionsSync();
  useScienceSync();

  const { species, speciesChange } = useSettingsStore();
  const { missions } = useMissions();
  const openModal = useModalStore((state) => state.openModal);
  const activeMissionsCount = missions.length;

  const navigate = useNavigate();
  const logout = useAuthStore((state) => state.logout);

  const onSignOut = () => {
    logout();
    navigate('/', { replace: true });
  };

  return (
    <div className={styles.footer}>
      <div className={styles.row}>
        <div className={styles.mainBtns}>
          <button>Сообщения</button>
          <button onClick={() => openModal(<Missions />, 'default')}>
            Миссии {activeMissionsCount} / 10
          </button>
          <button onClick={() => openModal(<ScienceTree />, 'default')}>Наука</button>
          {page === 'Map' ? (
            <Link to="/game">Вернуться в замок</Link>
          ) : (
            <Link to="/globalMap">Глобальная карта</Link>
          )}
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
          <button onClick={onSignOut}>Sign out</button>
        </div>
      </div>
    </div>
  );
};

export default Footer;

