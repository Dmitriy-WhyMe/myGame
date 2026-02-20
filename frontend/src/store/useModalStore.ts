import { create } from 'zustand';

interface IModalStore {
  isModalOpen: boolean;
  modalContent: React.ReactNode | null;
  modalType: 'info' | 'warning' | 'error' | 'default' | 'enterBuilding' | null;
  openModal: (
    content: React.ReactNode,
    type: 'info' | 'warning' | 'error' | 'default' | 'enterBuilding',
  ) => void;
  closeModal: () => void;
}

const useModalStore = create<IModalStore>((set) => ({
  isModalOpen: false,
  modalContent: null,
  modalType: null,
  openModal: (
    content: React.ReactNode,
    type: 'info' | 'warning' | 'error' | 'default' | 'enterBuilding',
  ) => {
    set({ isModalOpen: true, modalContent: content, modalType: type });
  },
  closeModal: () => set({ isModalOpen: false, modalContent: null, modalType: null }),
}));

export default useModalStore;
