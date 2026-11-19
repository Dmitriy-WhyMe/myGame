import { useCallback } from 'react';
import { useModalStore } from '@/store/stores';
import type { ICircularMenuContent } from '@/store/useCircularMenuStore';
import BuildingEnterModal from '@/components/modals/BuildingEnter/BuildingEnterModal';
import { Button } from '@/components/ui/button/Button';

interface BuildingEnterProps {
  CircularMenuContent: ICircularMenuContent;
  onClose: () => void;
}

const BuildingEnter = ({ CircularMenuContent, onClose }: BuildingEnterProps) => {
  const openModal = useModalStore((state) => state.openModal);

  const enterToBuilding = useCallback(() => {
    const title = CircularMenuContent.titleBuilding
      ? `${CircularMenuContent.titleBuilding} [${CircularMenuContent.lvlBuilding} ур.]`
      : undefined;
    const hasUnitOrder = Boolean(
      CircularMenuContent.researchersBuilding ||
        CircularMenuContent.spiesBuilding ||
        CircularMenuContent.shadowGuardsBuilding ||
        CircularMenuContent.combatUnitsBuilding,
    ) || [7, 8, 9, 10, 11, 12, 13, 14].includes(Number(CircularMenuContent.idBuilding));
    openModal(
      <BuildingEnterModal content={CircularMenuContent} />,
      'default',
      title,
      hasUnitOrder ? 'training' : 'small',
    );
    onClose();
  }, [CircularMenuContent, onClose, openModal]);

  return <Button onClick={enterToBuilding}>Войти</Button>;
};

export default BuildingEnter;
