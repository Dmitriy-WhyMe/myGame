import { create } from 'zustand';

interface ICircularMenuStore {
	isCircularMenuOpen: boolean;
	menuPosition: { top: string; left: string } | null;
	CircularMenuType: 'building' | 'map' | null;
	CircularMenuContent: {
		idBuilding: number;
		lvlBuilding: number;
		maxLevelBuilding: number;
	} | null;
	openCircularMenu: (
		idBuilding: number,
		lvlBuilding: number,
		maxLevelBuilding: number,
		type: 'building' | 'map',
		position: { top: string; left: string }
	) => void;
	closeCircularMenu: () => void;
}

const useCircularMenuStore = create<ICircularMenuStore>((set) => ({
	isCircularMenuOpen: false,
	menuPosition: null,
	CircularMenuType: null,
	CircularMenuContent: null,
	openCircularMenu: (
		idBuilding: number,
		lvlBuilding: number,
		maxLevelBuilding: number,
		type: 'building' | 'map',
		position: { top: string; left: string }
	) => {
		set({
			isCircularMenuOpen: true,
			CircularMenuType: type,
			menuPosition: position,
			CircularMenuContent: {
				idBuilding,
				lvlBuilding,
				maxLevelBuilding,
			},
		});
	},
	closeCircularMenu: () =>
		set({
			isCircularMenuOpen: false,
			CircularMenuType: null,
			menuPosition: null,
			CircularMenuContent: null,
		}),
}));

export default useCircularMenuStore;
