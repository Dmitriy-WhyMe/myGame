import { GeneratorCenterCells } from '@/components/generators/cells/GeneratorCenterCells/GeneratorCenterCells';
import { GeneratorTownshipsCells } from '@/components/generators/cells/GeneratorTownshipsCells/GeneratorTownshipsCells';
import TroopsPanel from '@/components/shared/TroopsPanel/TroopsPanel';
import useSpyViewStore from '@/store/useSpyViewStore';

import styles from './MainScreen.module.sass';

const MainScreen = () => {
  const { isViewing, snapshot } = useSpyViewStore();

  return (
    <div className={styles.mainScreen}>
      {isViewing && (
        <div
          style={{
            position: 'fixed',
            top: 8,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 20,
            padding: '6px 14px',
            color: '#111',
            background: '#f1df91',
            border: '2px solid #7b6b25',
            fontWeight: 700,
          }}
        >
          Просмотр разведанного владения: {snapshot?.possession?.title ?? 'Владение'}
        </div>
      )}
      <div className="container">
        {GeneratorTownshipsCells()}
        {GeneratorCenterCells()}
      </div>
      <TroopsPanel />
    </div>
  );
};

export default MainScreen;
