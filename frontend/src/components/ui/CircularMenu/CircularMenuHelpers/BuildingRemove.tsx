import React from 'react';
import useModalStore from '@/store/useModalStore';
import { BuildingLocation } from '@/types/GlobalTypes';
import useBuildingsStore from '@/store/useBuildingsStore';
import useResourcesStore from '@/store/useResourcesStore';
import { ICircularMenuContent } from '@/store/useCircularMenuStore';
import { Button } from '@/components/ui/button/Button';
import DemolitionModal from '@/components/modals/Demolition/DemolitionModal';

interface BuildingRemoveProps {
  CircularMenuContent: ICircularMenuContent;
  onClose: () => void;
  renderTrigger?: (onClick: () => void) => React.ReactElement;
}

const BuildingRemove: React.FC<BuildingRemoveProps> = ({
  CircularMenuContent,
  onClose,
  renderTrigger,
}) => {
  const { closeModal, openModal } = useModalStore();

  const handleRemove = async () => {
    const { buildings, buildingRemove } = useBuildingsStore.getState();
    const { deleteBuilding } = useResourcesStore.getState();

    const { numberCell, typeCell } = CircularMenuContent;

    if (numberCell == null || typeCell == null) {
      closeModal();
      return;
    }

    const location: BuildingLocation = typeCell;
    const playerBuilding = buildings.find(
      (b) => b.location === location && b.cellPosition === numberCell,
    );

    if (!playerBuilding) {
      openModal(<p>Здание не найдено</p>, 'info');
      return;
    }

    if (playerBuilding.isConstructing || playerBuilding.isQueued) {
      openModal(
        <p>Нельзя снести здание, которое строится или находится в очереди</p>,
        'info',
      );
      return;
    }

    const res = await deleteBuilding(playerBuilding.id);

    if (!res.success) {
      openModal(<p>{res.error ?? 'Ошибка удаления здания'}</p>, 'info');
      return;
    }

    buildingRemove(location, numberCell);

    closeModal();
    onClose();
  };

  const confirmRemove = () => {
    const modalContent = (
      <DemolitionModal
        buildingName={CircularMenuContent.titleBuilding ?? 'Здание'}
        level={CircularMenuContent.lvlBuilding ?? 1}
        onConfirm={handleRemove}
        onCancel={closeModal}
      />
    );

    openModal(modalContent, 'warning', 'Снос здания', 'small');
    onClose();
  };

  return renderTrigger ? (
    renderTrigger(confirmRemove)
  ) : (
    <Button onClick={confirmRemove}>Снести</Button>
  );
};

export default BuildingRemove;
