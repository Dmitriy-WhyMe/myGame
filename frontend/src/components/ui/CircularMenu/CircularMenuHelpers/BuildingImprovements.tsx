import type { ReactElement } from 'react';
import Improvements from '@/components/modals/Improvements/Improvements';
import { useModalStore } from '@/store/stores';
import { ICircularMenuContent } from '@/store/useCircularMenuStore';
import { Button } from '@/components/ui/button/Button';

interface BuildingImprovementsProps {
  CircularMenuContent: ICircularMenuContent;
  onClose: () => void;
  renderTrigger?: (onClick: () => void) => ReactElement;
}

const BuildingImprovements = ({
  CircularMenuContent,
  onClose,
  renderTrigger,
}: BuildingImprovementsProps) => {
  const { openModal } = useModalStore();

  const openImprovements = () => {
    openModal(
      <Improvements CircularMenuContent={CircularMenuContent} />,
      'default',
      'Улучшение здания',
      'upgrade',
    );
    onClose();
  };

  if (renderTrigger) return renderTrigger(openImprovements);

  return (
    <Button onClick={openImprovements}>
      Улучшить
    </Button>
  );
};

export default BuildingImprovements;
