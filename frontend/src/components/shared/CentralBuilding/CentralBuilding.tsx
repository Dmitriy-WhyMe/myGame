import useSettingsStore from '@/store/useSettingsStore';
import useCircularMenuStore from '@/store/useCircularMenuStore';
import useAllPossessionsStore from '@/store/useAllPossessionsStore';
import classNames from 'classnames';

import styles from './CentralBuilding.module.sass';

const CentralBuilding = () => {
	const { species } = useSettingsStore();
	const { openCircularMenu } = useCircularMenuStore();
	const { getActivePossession } = useAllPossessionsStore();

	// Получаем активное владение
	const activePossession = getActivePossession();
	const mainBuildingLevel = activePossession
		? activePossession.lvlMainBuilding
		: 1;

	// Определяем класс для главного здания по mainBuildingLevel
	const mainClass = classNames(styles.mainClass, {
		[styles.mainBuildingLevelOne]: mainBuildingLevel === 1,
		[styles.mainBuildingLevelTwo]: mainBuildingLevel === 2,
		[styles.mainBuildingLevelThree]: mainBuildingLevel === 3,
		[styles.mainBuildingLevelFour]: mainBuildingLevel === 4,
		[styles.mainBuildingLevelFive]: mainBuildingLevel === 5,
	});

	const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
		const rect = event.currentTarget.getBoundingClientRect();
		const position = {
			top: `${rect.top + window.scrollY - 36}px`,
			left: `${rect.left + window.scrollX - 36}px`,
		};

		openCircularMenu(0, mainBuildingLevel, 5, 'building', position);
	};

	return (
		<button className={mainClass} onClick={handleClick}>
			<div className={styles.info}>
				{species === 'buildingLevels' && (
					<p>Уровень здания: {mainBuildingLevel}</p>
				)}

				{species === 'cells' && <p>ЦЗ</p>}
			</div>
		</button>
	);
};

export default CentralBuilding;
