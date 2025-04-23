import useSettingsStore from '@/store/useSettingsStore';
import classNames from 'classnames';
import styles from './CentralBuilding.module.sass';
import useCircularMenuStore from '@/store/useCircularMenuStore';

interface ICentralBuilding {
	mainBuildingLevel: 1 | 2 | 3 | 4 | 5;
}

const CentralBuilding = ({ mainBuildingLevel }: ICentralBuilding) => {
	const { species } = useSettingsStore();
	const { openCircularMenu } = useCircularMenuStore();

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
