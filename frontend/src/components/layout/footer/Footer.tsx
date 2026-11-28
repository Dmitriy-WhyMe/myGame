import { useAuthStore, useModalStore, useSettingsStore } from '@/store/stores';
import { useMissions, useMissionsSync } from '@/store/useMissionsStore';
import { useScienceSync } from '@/store/useScienceStore';
import useSpyViewStore from '@/store/useSpyViewStore';
import useResourcesStore from '@/store/useResourcesStore';
import Missions from '@/components/modals/Missions/Missions';
import ScienceTree from '@/components/modals/ScienceTree/ScienceTree';
import { Link, useNavigate } from 'react-router-dom';
import {
  Castle,
  Compass,
  Eye,
  FlaskConical,
  LogOut,
  Mail,
  ScrollText,
  Settings,
} from 'lucide-react';

import styles from './Footer.module.sass';

import GoldenCrest from '@/assets/footer/golden-crest.png';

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
        <div className={styles.mainBtns}>
          <button disabled={isSpyView} aria-label="Сообщения">
            <Mail size={17} aria-hidden="true" />
            <span>Сообщения</span>
          </button>
          <button
            disabled={isSpyView}
            aria-label={`Миссии ${activeMissionsCount} из 10`}
            onClick={() => openModal(<Missions />, 'default', 'Миссии', 'wide')}
          >
            <ScrollText size={17} aria-hidden="true" />
            <span>Миссии {activeMissionsCount} / 10</span>
          </button>
          <button
            disabled={isSpyView}
            aria-label="Наука"
            onClick={() => openModal(<ScienceTree />, 'default', 'Дерево науки', 'wide')}
          >
            <FlaskConical size={17} aria-hidden="true" />
            <span>Наука</span>
          </button>
          {isSpyView ? (
            <button onClick={returnToOwnCastle} aria-label="Вернуться в свой замок">
              <Castle size={17} aria-hidden="true" />
              <span>Вернуться в свой замок</span>
            </button>
          ) : page === 'Map' ? (
            <Link to="/game" aria-label="Вернуться в замок">
              <Castle size={17} aria-hidden="true" />
              <span>Вернуться в замок</span>
            </Link>
          ) : (
            <Link to="/globalMap" aria-label="Глобальная карта">
              <Compass size={17} aria-hidden="true" />
              <span>Глобальная карта</span>
            </Link>
          )}
        </div>

        <div className={styles.crest} aria-hidden="true">
          <img src={GoldenCrest} alt="" />
        </div>

        <div className={styles.settingsBtns}>
          {species === 'cells' && (
            <button
              disabled={isSpyView}
              aria-label="Смена вида на уровни зданий"
              onClick={() => speciesChange('buildingLevels')}
            >
              <Eye size={17} aria-hidden="true" />
              <span>Смена вида на уровни зданий</span>
            </button>
          )}
          {species === 'buildingLevels' && (
            <button
              disabled={isSpyView}
              aria-label="Смена вида на сетку"
              onClick={() => speciesChange('grid')}
            >
              <Eye size={17} aria-hidden="true" />
              <span>Смена вида на сетку</span>
            </button>
          )}
          {species === 'grid' && (
            <button
              disabled={isSpyView}
              aria-label="Смена вида на ячейки"
              onClick={() => speciesChange('cells')}
            >
              <Eye size={17} aria-hidden="true" />
              <span>Смена вида на ячейки</span>
            </button>
          )}
          <button disabled={isSpyView} aria-label="Настройки">
            <Settings size={17} aria-hidden="true" />
            <span>Настройки</span>
          </button>
          <button onClick={onSignOut} aria-label="Выход">
            <LogOut size={17} aria-hidden="true" />
            <span>Выход</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default Footer;
