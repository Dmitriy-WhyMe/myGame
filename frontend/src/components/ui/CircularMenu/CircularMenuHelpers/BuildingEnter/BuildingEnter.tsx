import { useCallback } from 'react';
import { useModalStore } from '@/store/stores';
import type { ICircularMenuContent } from '@/store/useCircularMenuStore';
import BuildingEnterModal from '@/components/modals/BuildingEnter/BuildingEnterModal';

interface BuildingEnterProps {
  CircularMenuContent: ICircularMenuContent;
  onClose: () => void;
}

const BuildingEnter = ({ CircularMenuContent, onClose }: BuildingEnterProps) => {
  const openModal = useModalStore((state) => state.openModal);

  const enterToBuilding = useCallback(() => {
    openModal(<BuildingEnterModal content={CircularMenuContent} />, 'default');
    onClose();
  }, [CircularMenuContent, onClose, openModal]);

  return <button onClick={enterToBuilding}>Войти</button>;
};

export default BuildingEnter;
