import Improvements from '@/components/modals/Improvements/Improvements';
import { useModalStore } from '@/store/stores';
import { ICircularMenuContent } from '@/store/useCircularMenuStore';
import { Button } from '@/components/ui/button/Button';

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
    <Button
      onClick={() => {
        openModal(<Improvements CircularMenuContent={CircularMenuContent} />, 'default', 'Улучшение здания', 'upgrade');
        onClose();
      }}
    >
      Улучшить
    </Button>
  );
};

export default BuildingImprovements;
