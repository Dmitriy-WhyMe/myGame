import { useAuthStore, useModalStore, useSettingsStore } from '@/store/stores';
import { useMissions, useMissionsSync } from '@/store/useMissionsStore';
import { useScienceSync } from '@/store/useScienceStore';
import useSpyViewStore from '@/store/useSpyViewStore';
import useResourcesStore from '@/store/useResourcesStore';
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
  const isSpyView = useSpyViewStore((state) => state.isViewing);
  const leaveSpyView = useSpyViewStore((state) => state.leaveSpyView);
  const getGameState = useResourcesStore((state) => state.getGameState);
  const activeMissionsCount = missions.length;

  const navigate = useNavigate();
  const logout = useAuthStore((state) => state.logout);

  const onSignOut = () => {
    leaveSpyView();
    logout();
    navigate('/', { replace: true });
  };

  const returnToOwnCastle = async () => {
    leaveSpyView();
    navigate('/game');
    await getGameState();
  };

  return (
    <div className={styles.footer}>
      <div className={styles.row}>
        <div className={`${styles.panel} ${styles.mainBtns}`}>
          <button disabled={isSpyView} aria-label="Сообщения">
            <span>Сообщения</span>
          </button>
          <button
            disabled={isSpyView}
            aria-label={`Миссии ${activeMissionsCount} из 10`}
            onClick={() => openModal(<Missions />, 'default', 'Миссии', 'wide')}
          >
            <span>Миссии {activeMissionsCount} / 10</span>
          </button>
          <button
            disabled={isSpyView}
            aria-label="Наука"
            onClick={() => openModal(<ScienceTree />, 'default', 'Дерево науки', 'wide')}
          >
            <span>Наука</span>
          </button>
          {isSpyView ? (
            <button onClick={returnToOwnCastle} aria-label="Вернуться в свой замок">
              <span>Вернуться в свой замок</span>
            </button>
          ) : page === 'Map' ? (
            <Link to="/game" aria-label="Вернуться в замок">
              <span>Вернуться в замок</span>
            </Link>
          ) : (
            <Link to="/globalMap" aria-label="Глобальная карта">
              <span>Глобальная карта</span>
            </Link>
          )}
        </div>

        <div className={`${styles.panel} ${styles.centerPanel}`} aria-hidden="true" />

        <div className={`${styles.panel} ${styles.settingsBtns}`}>
          {species === 'cells' && (
            <button
              disabled={isSpyView}
              aria-label="Смена вида на уровни зданий"
              onClick={() => speciesChange('buildingLevels')}
            >
              <span>Смена вида на уровни зданий</span>
            </button>
          )}
          {species === 'buildingLevels' && (
            <button
              disabled={isSpyView}
              aria-label="Смена вида на сетку"
              onClick={() => speciesChange('grid')}
            >
              <span>Смена вида на сетку</span>
            </button>
          )}
          {species === 'grid' && (
            <button
              disabled={isSpyView}
              aria-label="Смена вида на ячейки"
              onClick={() => speciesChange('cells')}
            >
              <span>Смена вида на ячейки</span>
            </button>
          )}
          <button disabled={isSpyView} aria-label="Настройки">
            <span>Настройки</span>
          </button>
          <button onClick={onSignOut} aria-label="Выход">
            <span>Выход</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default Footer;
