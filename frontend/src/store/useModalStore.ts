import { create } from 'zustand';

interface IModalStore {
	isModalOpen: boolean;
	modalContent: React.ReactNode | null;
	modalType: 'info' | 'warning' | 'error' | 'default' | null;
	openModal: (
		content: React.ReactNode,
		type: 'info' | 'warning' | 'error' | 'default'
	) => void;
	closeModal: () => void;
}

const useModalStore = create<IModalStore>((set) => ({
	isModalOpen: false,
	modalContent: null,
	modalType: null,
	openModal: (
		content: React.ReactNode,
		type: 'info' | 'warning' | 'error' | 'default'
	) => {
		set({ isModalOpen: true, modalContent: content, modalType: type });
	},
	closeModal: () =>
		set({ isModalOpen: false, modalContent: null, modalType: null }),
}));

export default useModalStore;
