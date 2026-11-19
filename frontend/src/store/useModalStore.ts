import { create } from 'zustand';

interface IModalStore {
  isModalOpen: boolean;
  modalContent: React.ReactNode | null;
  modalTitle: string | null;
  modalSize: 'small' | 'large' | 'wide' | 'training' | 'upgrade';
  modalType: 'info' | 'warning' | 'error' | 'default' | 'enterBuilding' | null;
  openModal: (
    content: React.ReactNode,
    type: 'info' | 'warning' | 'error' | 'default' | 'enterBuilding',
    title?: string,
    size?: 'small' | 'large' | 'wide' | 'training' | 'upgrade',
  ) => void;
  closeModal: () => void;
}

const useModalStore = create<IModalStore>((set) => ({
  isModalOpen: false,
  modalContent: null,
  modalTitle: null,
  modalSize: 'large',
  modalType: null,
  openModal: (
    content: React.ReactNode,
    type: 'info' | 'warning' | 'error' | 'default' | 'enterBuilding',
    title?: string,
    size: 'small' | 'large' | 'wide' | 'training' | 'upgrade' = 'large',
  ) => {
    set({ isModalOpen: true, modalContent: content, modalTitle: title ?? null, modalSize: size, modalType: type });
  },
  closeModal: () => set({ isModalOpen: false, modalContent: null, modalTitle: null, modalSize: 'large', modalType: null }),
}));

export default useModalStore;
