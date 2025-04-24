import useSettingsStore from '@/store/useSettingsStore';
import useModalStore from '@/store/useModalStore';
import useCircularMenuStore from '@/store/useCircularMenuStore';

import { buildings } from '@/constants/Buildings';

import styles from './RhombusCell.module.sass';
import useAllPossessionsStore from '@/store/useAllPossessionsStore';

interface IRhombus {
	number?: number;
	type: 'empty' | 'active' | 'blocked' | 'township';
	idBuilding?: number;
	lvlBuilding?: number;
	resourceType?: 'empty' | 'ore' | null;
}

const RhombusCell = ({
	number,
	type,
	lvlBuilding,
	idBuilding,
	resourceType,
}: IRhombus) => {
	const { species } = useSettingsStore();
	const { openModal } = useModalStore();
	const { openCircularMenu } = useCircularMenuStore();
	const { getActivePossession } = useAllPossessionsStore();

	// Получаем активное владение
	const activePossession = getActivePossession();
	const mainBuildingLevel = activePossession
		? activePossession.lvlMainBuilding
		: 1;

	// Поиск здания по idBuilding
	const building = idBuilding
		? buildings.find((b) => b.id === idBuilding)
		: null;

	const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
		if (idBuilding && building && lvlBuilding && number) {
			const rect = event.currentTarget.getBoundingClientRect();
			const position = {
				top: `${rect.top + window.scrollY - 36}px`,
				left: `${rect.left + window.scrollX - 36}px`,
			};

			openCircularMenu(
				building.id,
				lvlBuilding,
				building.maxLevel,
				'building',
				position,
				number,
				building.title,
				type === 'township' ? 'township' : 'center'
			);
		} else if (type === 'township' && mainBuildingLevel !== 5) {
			openModal(
				<p>Запрещено строить в посёлках пока ЦЗ не улучшено до 5 уровня</p>,
				'info'
			);
		} else {
			openModal(
				<>
					<h2>Нет выбранного здания</h2>
					<p>Пожалуйста, выберите здание для продолжения.</p>
				</>,
				'default'
			);
		}
	};

	return (
		<>
			<button
				className={type === 'empty' ? styles.empty : styles.cell}
				onClick={handleClick}
			>
				{/* Для номера ячейки */}
				{(type === 'active' || type === 'township') && species === 'grid' && (
					<p className={styles.numberCell}>Номер ячейки: {number}</p>
				)}

				{/* Для Уровня здания */}
				{(type === 'active' || type === 'township') &&
				species === 'buildingLevels' &&
				lvlBuilding &&
				lvlBuilding > 0 ? (
					<p className={styles.lvlBuilding}>Уровень здания: {lvlBuilding}</p>
				) : (
					<></>
				)}

				{/* Для Отображения самого здания */}
				{idBuilding && building && species === 'cells' ? (
					<div className={styles.building}>
						<h4>{building.title}</h4>
					</div>
				) : (
					<></>
				)}

				{/* Для отображения ресурса в ячейке */}
				{resourceType === 'ore' ? (
					<div className={styles.resource}></div>
				) : (
					<></>
				)}
			</button>
		</>
	);
};

export default RhombusCell;
