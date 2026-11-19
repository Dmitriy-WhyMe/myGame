import { useAuthStore, useModalStore, useSettingsStore } from '@/store/stores';
import { useMissions, useMissionsSync } from '@/store/useMissionsStore';
import { useScienceSync } from '@/store/useScienceStore';
import useSpyViewStore from '@/store/useSpyViewStore';
import useResourcesStore from '@/store/useResourcesStore';
import Missions from '@/components/modals/Missions/Missions';
import ScienceTree from '@/components/modals/ScienceTree/ScienceTree';
import { Link, useNavigate } from 'react-router-dom';

import styles from './Footer.module.sass';

import Decor1 from '@/assets/header/decor-1.png';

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
      <img src={Decor1} className={styles.decor1} alt="" />
      <div className={styles.row}>
        <div className={styles.mainBtns}>
          <button disabled={isSpyView}>Сообщения</button>
          <button disabled={isSpyView} onClick={() => openModal(<Missions />, 'default', 'Миссии', 'wide')}>
            Миссии {activeMissionsCount} / 10
          </button>
          <button disabled={isSpyView} onClick={() => openModal(<ScienceTree />, 'default', 'Дерево науки', 'wide')}>
            Наука
          </button>
          {isSpyView ? (
            <button onClick={returnToOwnCastle}>Вернуться в свой замок</button>
          ) : page === 'Map' ? (
            <Link to="/game">Вернуться в замок</Link>
          ) : (
            <Link to="/globalMap">Глобальная карта</Link>
          )}
        </div>

        <div className={styles.settingsBtns}>
          {species === 'cells' && (
            <button disabled={isSpyView} onClick={() => speciesChange('buildingLevels')}>
              Смена вида на Уровень зданий
            </button>
          )}
          {species === 'buildingLevels' && (
            <button disabled={isSpyView} onClick={() => speciesChange('grid')}>
              Смена вида на сетку
            </button>
          )}
          {species === 'grid' && (
            <button disabled={isSpyView} onClick={() => speciesChange('cells')}>
              Смена вида на ячейки
            </button>
          )}
          <button disabled={isSpyView}>Настройки</button>
          <button onClick={onSignOut}>Sign out</button>
        </div>
      </div>
    </div>
  );
};

export default Footer;
