import { create } from 'zustand';

interface SettingsState {
	species: 'buildingLevels' | 'grid' | 'cells';
	speciesChange: (specie: 'buildingLevels' | 'grid' | 'cells') => void;
}

const loadSpeciesFromLocalStorage = (): 'buildingLevels' | 'grid' | 'cells' => {
	return (
		(localStorage.getItem('species') as 'buildingLevels' | 'grid' | 'cells') ||
		'cells'
	);
};

const useSettingsStore = create<SettingsState>((set) => {
	const initialSpecies = loadSpeciesFromLocalStorage();

	return {
		species: initialSpecies,
		speciesChange: (specie: 'buildingLevels' | 'grid' | 'cells') => {
			localStorage.setItem('species', specie);
			set({ species: specie });
		},
	};
});

export default useSettingsStore;
