import ReactDOM from 'react-dom';
import { useEffect, useRef } from 'react';
import { useOnClickOutside } from '@/hooks/useOnClickOutside';
import useCircularMenuStore from '@/store/useCircularMenuStore';
import BuildingRemove from './CircularMenuHelpers/BuildingRemove';

import styles from './CircularMenu.module.sass';
import BuildingImprovements from './CircularMenuHelpers/BuildingImprovements';
import CancelConstruction from './CircularMenuHelpers/CancelConstruction';
import RemoveFromQueue from './CircularMenuHelpers/RemoveFromQueue';
import BuildingEnter from './CircularMenuHelpers/BuildingEnter/BuildingEnter';
import MissionFormation from '@/components/modals/MissionFormation/MissionFormation';
import SpyMissionFormation from '@/components/modals/SpyMissionFormation/SpyMissionFormation';
import { useModalStore } from '@/store/stores';

const CircularMenu = () => {
  const {
    isCircularMenuOpen,
    closeCircularMenu,
    menuPosition,
    CircularMenuType,
    CircularMenuContent,
  } = useCircularMenuStore();
  const openModal = useModalStore((state) => state.openModal);
  const circularMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeCircularMenu();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [closeCircularMenu]);

  useOnClickOutside(circularMenuRef, closeCircularMenu);

  if (!isCircularMenuOpen) return null;

  const openMissionFormation = () => {
    const cellKey = CircularMenuContent?.mapCellKey;
    if (!cellKey) return;

    openModal(<MissionFormation cellKey={cellKey} />, 'default', 'Формирование и отправка миссии', 'large');
    closeCircularMenu();
  };

  const openSpyAction = () => {
    if (!CircularMenuContent) return;

    openModal(<SpyMissionFormation target={CircularMenuContent} />, 'default', 'Разведывательная миссия', 'large');
    closeCircularMenu();
  };

  return ReactDOM.createPortal(
    <section
      className={styles.CircularMenu}
      style={{ top: menuPosition?.top, left: menuPosition?.left }}
      ref={circularMenuRef}
    >
      <div className={styles.CircularMenuContent} ref={circularMenuRef}>
        <button className={styles.modalClose} onClick={closeCircularMenu}>
          &times;
        </button>
        {CircularMenuType === 'building' && (
          <div className={styles.btns}>
            {CircularMenuContent && !CircularMenuContent.isConstructing && (
              <BuildingEnter
                CircularMenuContent={CircularMenuContent}
                onClose={closeCircularMenu}
              />
            )}

            {CircularMenuContent &&
              CircularMenuContent.lvlBuilding < CircularMenuContent.maxLevelBuilding &&
              !CircularMenuContent.isConstructing &&
              !CircularMenuContent.isQueued && (
                <BuildingImprovements
                  CircularMenuContent={CircularMenuContent}
                  onClose={closeCircularMenu}
                />
              )}
            {CircularMenuContent &&
              CircularMenuContent.idBuilding > 0 &&
              !CircularMenuContent.isConstructing &&
              !CircularMenuContent.isQueued && (
                <BuildingRemove
                  CircularMenuContent={CircularMenuContent}
                  onClose={closeCircularMenu}
                />
              )}

            {CircularMenuContent && CircularMenuContent.isConstructing && (
              <CancelConstruction
                CircularMenuContent={CircularMenuContent}
                onClose={closeCircularMenu}
              />
            )}

            {CircularMenuContent && CircularMenuContent.isQueued && (
              <RemoveFromQueue
                CircularMenuContent={CircularMenuContent}
                onClose={closeCircularMenu}
              />
            )}
          </div>
        )}
        {CircularMenuType === 'map' && (
          <div className={styles.btns}>
            {CircularMenuContent?.isEmptyMapCell ? (
              <button onClick={openMissionFormation}>Исследовать</button>
            ) : CircularMenuContent?.isEnemyMapCell ? (
              <button onClick={openSpyAction}>Шпионить</button>
            ) : (
              <p>пусто</p>
            )}
          </div>
        )}
      </div>
    </section>,
    document.body,
  );
};

export default CircularMenu;
