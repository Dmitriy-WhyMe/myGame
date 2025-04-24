import { create } from 'zustand';
import { initialResources } from '@/InitializingDataForNewGame';
import { Resource, ResourceType } from '@/types/ResourceTypes';

interface ResourcesState {
	resources: {
		[ResourceType.Gold]: Resource;
		[ResourceType.Wood]: Resource;
		[ResourceType.Ore]: Resource;
	};
	increment: (type: ResourceType, count: number) => void; // Для выдачи ресурсов за квесты / миссии
	decrement: (type: ResourceType, count: number) => void; // Для траты ресурсов
	startGoldProduction: () => void;
	startWoodProduction: () => void;
	startOreProduction: () => void;
	stopProduction: () => void; // Останавливает все сразу
}

const LOCAL_STORAGE_KEY = 'resourcesStore';

const loadResources = (): ResourcesState['resources'] => {
	const value = localStorage.getItem(LOCAL_STORAGE_KEY);
	if (value) {
		return JSON.parse(value);
	} else {
		localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initialResources));
		return initialResources;
	}
};

const saveResources = (resources: ResourcesState['resources']) => {
	localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(resources));
};

const productionIntervals: Record<ResourceType, NodeJS.Timeout | null> = {
	[ResourceType.Gold]: null,
	[ResourceType.Wood]: null,
	[ResourceType.Ore]: null,
};

const useResourcesStore = create<ResourcesState>((set) => {
	const resources = loadResources();

	const startProduction = (type: ResourceType) => {
		if (productionIntervals[type]) return; // предотвращаем множественные запуски

		const productionRate = resources[type].productionPerHour;
		const productionPerTenSecond = productionRate / 360; // обновляем каждые 10 секунд

		let accumulated = 0;

		productionIntervals[type] = setInterval(() => {
			accumulated += productionPerTenSecond;

			set((state) => {
				const toAdd = Math.floor(accumulated);
				if (toAdd > 0) {
					const newResources = {
						...state.resources,
						[type]: {
							...state.resources[type],
							count: state.resources[type].count + toAdd,
						},
					};

					accumulated %= 1; // оставляем дробную часть
					saveResources(newResources);
					return { resources: newResources };
				}
				return state;
			});
		}, 10000); // обновляем каждые 10 секунд
	};

	const stopProduction = () => {
		for (const type of Object.values(ResourceType)) {
			if (productionIntervals[type]) {
				clearInterval(productionIntervals[type]!);
				productionIntervals[type] = null;
			}
		}
	};

	return {
		resources,
		increment: (type, count) => {
			set((state) => {
				const newCount = state.resources[type].count + count;
				const newResources = {
					...state.resources,
					[type]: {
						count: newCount,
						productionPerHour: state.resources[type].productionPerHour,
					},
				};
				saveResources(newResources);
				return { resources: newResources };
			});
		},
		decrement: (type, count) => {
			set((state) => {
				const newCount = Math.max(0, state.resources[type].count - count);
				const newResources = {
					...state.resources,
					[type]: {
						count: newCount,
						productionPerHour: state.resources[type].productionPerHour,
					},
				};
				saveResources(newResources);
				return { resources: newResources };
			});
		},
		startGoldProduction: () => startProduction(ResourceType.Gold),
		startWoodProduction: () => startProduction(ResourceType.Wood),
		startOreProduction: () => startProduction(ResourceType.Ore),
		stopProduction,
	};
});

export default useResourcesStore;
