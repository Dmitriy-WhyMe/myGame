import { create } from 'zustand';

interface ICoordinate {
	width: number;
	longitude: number;
	cellNumber: number;
}

interface IPossession {
	type: 'mainPossession' | 'defaultPossession';
	id: number;
	title: string;
	visualType: 'default';
	lvlMainBuilding: 1 | 2 | 3 | 4 | 5;
	activePossession: boolean;
	coordinates: ICoordinate;
}

type StoreState = {
	possessions: IPossession[];
	addBuilding: (coordinates: ICoordinate) => void;
	removeBuilding: (id: number) => void;
	switchActivePossession: (id: number) => void;
};

const LOCAL_STORAGE_KEY = 'possessionsStore';

const initialPossession: IPossession = {
	type: 'mainPossession',
	id: 1,
	title: 'Столица',
	visualType: 'default',
	lvlMainBuilding: 1,
	activePossession: true,
	coordinates: {
		width: 37,
		longitude: 11,
		cellNumber: 27,
	},
}; // Установка первого города пользователя в будущем будем генерить координаты взависимости от свободного места на карте

const loadFromLocalStorage = (): IPossession[] => {
	const storedData = localStorage.getItem(LOCAL_STORAGE_KEY);
	if (storedData) {
		return JSON.parse(storedData);
	} else {
		// Если localStorage пуст, инициализировать с начальным поселением
		localStorage.setItem(
			LOCAL_STORAGE_KEY,
			JSON.stringify([initialPossession])
		);
		return [initialPossession];
	}
};

const useAllPossessionsStore = create<StoreState>((set) => ({
	possessions: loadFromLocalStorage(),
	//Для добавления нового владения - колонизации земли, передаём только координаты где основать
	addBuilding: (coordinates) => {
		set((state) => {
			const newId = state.possessions.length + 1;
			const newPossession: IPossession = {
				type: 'defaultPossession',
				id: newId,
				title: 'Новый город',
				visualType: 'default',
				lvlMainBuilding: 1,
				activePossession: false,
				coordinates: coordinates,
			};
			const updatedPossessions = [...state.possessions, newPossession];
			localStorage.setItem(
				LOCAL_STORAGE_KEY,
				JSON.stringify(updatedPossessions)
			);
			return { possessions: updatedPossessions };
		});
	},
	// Для удаления владения по id
	removeBuilding: (id) =>
		set((state) => {
			const updatedPossessions = state.possessions.filter(
				(possession) => possession.id !== id
			);
			localStorage.setItem(
				LOCAL_STORAGE_KEY,
				JSON.stringify(updatedPossessions)
			);
			return { possessions: updatedPossessions };
		}),
	// Функция для смены активного владения
	switchActivePossession: (id) =>
		set((state) => {
			const updatedPossessions = state.possessions.map((possession) => {
				if (possession.id === id) {
					return { ...possession, activePossession: true };
				} else {
					return { ...possession, activePossession: false };
				}
			});
			localStorage.setItem(
				LOCAL_STORAGE_KEY,
				JSON.stringify(updatedPossessions)
			);
			return { possessions: updatedPossessions };
		}),
}));

export default useAllPossessionsStore;
