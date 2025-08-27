import ReactDOM from 'react-dom';
import { useEffect, useRef } from 'react';
import { useOnClickOutside } from '@/hooks/useOnClickOutside';
import useCircularMenuStore from '@/store/useCircularMenuStore';
import BuildingRemove from './CircularMenuHelpers/BuildingRemove';

import styles from './CircularMenu.module.sass';
import BuildingImprovements from './CircularMenuHelpers/BuildingImprovements';

const CircularMenu = () => {
  const {
    isCircularMenuOpen,
    closeCircularMenu,
    menuPosition,
    CircularMenuType,
    CircularMenuContent,
  } = useCircularMenuStore();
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
            <button>Войти</button>
            {CircularMenuContent &&
              CircularMenuContent.lvlBuilding < CircularMenuContent.maxLevelBuilding && (
                <BuildingImprovements
                  CircularMenuContent={CircularMenuContent}
                  onClose={closeCircularMenu}
                />
              )}
            {CircularMenuContent && CircularMenuContent.idBuilding > 0 && (
              <BuildingRemove
                CircularMenuContent={CircularMenuContent}
                onClose={closeCircularMenu}
              />
            )}
          </div>
        )}
      </div>
    </section>,
    document.body,
  );
};

export default CircularMenu;
