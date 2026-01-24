import { create } from 'zustand';

interface PossessionStore {
  activePossessionId: number;
  possessionName: string;

  setPossessionName: (name: string) => void;
  getActivePossession: () => { id: number; name: string };
}

const usePossessionStore = create<PossessionStore>((set, get) => ({
  activePossessionId: 1,
  possessionName: 'Мое владение',

  setPossessionName: (name: string) => {
    set({ possessionName: name });
    localStorage.setItem('possessionName', name);
  },

  getActivePossession: () => {
    const state = get();
    return {
      id: state.activePossessionId,
      name: state.possessionName,
    };
  },
}));

export default usePossessionStore;
