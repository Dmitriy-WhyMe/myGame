import { initialResources } from '@/constants/InitialResources';
import { create } from 'zustand';

interface Resource {
	count: number;
}

interface ResourcesState {
	resources: {
		gold: Resource;
		wood: Resource;
		ore: Resource;
	};
	increment: (type: 'gold' | 'wood' | 'ore', count: number) => void;
	decrement: (type: 'gold' | 'wood' | 'ore', count: number) => void;
}

const loadResources = (): ResourcesState['resources'] => {
	const value = localStorage.getItem('resources');
	if (value) {
		return JSON.parse(value);
	} else {
		localStorage.setItem('resources', JSON.stringify(initialResources));
		return initialResources;
	}
};

const saveResources = (resources: ResourcesState['resources']) => {
	localStorage.setItem('resources', JSON.stringify(resources));
};

const useResourcesStore = create<ResourcesState>((set) => {
	const initialResources = loadResources();

	return {
		resources: initialResources,
		increment: (type, count) => {
			set((state) => {
				const newCount = state.resources[type].count + count;
				const newResources = {
					...state.resources,
					[type]: { count: newCount },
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
					[type]: { count: newCount },
				};
				saveResources(newResources);
				return { resources: newResources };
			});
		},
	};
});

export default useResourcesStore;
