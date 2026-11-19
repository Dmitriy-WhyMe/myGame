import React from 'react';
import useModalStore from '@/store/useModalStore';
import { BuildingLocation } from '@/types/GlobalTypes';
import useBuildingsStore from '@/store/useBuildingsStore';
import useResourcesStore from '@/store/useResourcesStore';
import { ICircularMenuContent } from '@/store/useCircularMenuStore';
import { Button } from '@/components/ui/button/Button';

interface BuildingRemoveProps {
  CircularMenuContent: ICircularMenuContent;
  onClose: () => void;
}

const BuildingRemove: React.FC<BuildingRemoveProps> = ({
  CircularMenuContent,
  onClose,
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
      <div>
        <p>
          Вы действительно хотите снести здание {CircularMenuContent.titleBuilding} [
          {CircularMenuContent.lvlBuilding} ур.]?
        </p>
        <div>
          <Button type="small" tone="success" onClick={handleRemove}>Да</Button>
          <Button type="small" onClick={closeModal}>Нет</Button>
        </div>
      </div>
    );

    openModal(modalContent, 'info');
    onClose();
  };

  return <Button onClick={confirmRemove}>Снести</Button>;
};

export default BuildingRemove;
