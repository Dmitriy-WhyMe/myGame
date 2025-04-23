import { GeneratorCenterCells } from '@/components/generators/cells/GeneratorCenterCells/GeneratorCenterCells';
import { GeneratorTownshipsCells } from '@/components/generators/cells/GeneratorTownshipsCells/GeneratorTownshipsCells';

import { DataPossessions } from '@/data/dataPossessions';

import styles from './MainScreen.module.sass';

const MainScreen = () => {
	return (
		<div className={styles.mainScreen}>
			<div className='container'>
				{GeneratorTownshipsCells({
					initialData: DataPossessions[0],
				})}
				{GeneratorCenterCells({
					initalData: DataPossessions[0],
				})}
			</div>
		</div>
	);
};

export default MainScreen;
