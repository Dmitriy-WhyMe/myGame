import { GeneratorCenterCells } from '@/components/generators/cells/GeneratorCenterCells/GeneratorCenterCells';
import { GeneratorTownshipsCells } from '@/components/generators/cells/GeneratorTownshipsCells/GeneratorTownshipsCells';

import styles from './MainScreen.module.sass';

const MainScreen = () => {
  return (
    <div className={styles.mainScreen}>
      <div className="container">
        {GeneratorTownshipsCells()}
        {GeneratorCenterCells()}
      </div>
    </div>
  );
};

export default MainScreen;
