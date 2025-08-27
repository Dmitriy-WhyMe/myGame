import Improvements from '@/components/modals/Improvements/Improvements';
import { useModalStore } from '@/store/stores';
import { ICircularMenuContent } from '@/store/useCircularMenuStore';

interface BuildingImprovementsProps {
  CircularMenuContent: ICircularMenuContent;
  onClose: () => void;
}

const BuildingImprovements = ({
  CircularMenuContent,
  onClose,
}: BuildingImprovementsProps) => {
  const { openModal } = useModalStore();

  return (
    <button
      onClick={() => {
        openModal(<Improvements CircularMenuContent={CircularMenuContent} />, 'default');
        onClose();
      }}
    >
      Улучшить
    </button>
  );
};

export default BuildingImprovements;
