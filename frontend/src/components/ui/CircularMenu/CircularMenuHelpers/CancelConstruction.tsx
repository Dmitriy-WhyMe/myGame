import React from 'react';
import { useBuildingsStore, useResourcesStore } from '@/store/stores';
import { ICircularMenuContent } from '@/store/useCircularMenuStore';
import useModalStore from '@/store/useModalStore';
import { BuildingLocation } from '@/types/GlobalTypes';
import { Button } from '@/components/ui/button/Button';

interface CancelConstructionProps {
  CircularMenuContent: ICircularMenuContent;
  onClose: () => void;
}

const CancelConstruction: React.FC<CancelConstructionProps> = ({
  CircularMenuContent,
  onClose,
}) => {
  const { closeModal, openModal } = useModalStore();

  const handleCancelConstruction = async () => {
    const buildingsStore = useBuildingsStore.getState();
    const resourcesStore = useResourcesStore.getState();

    const { buildings, buildingRemove, setCellStatus } = buildingsStore;
    const { deleteBuilding } = resourcesStore;

    const { numberCell, typeCell } = CircularMenuContent;

    if (numberCell == null || typeCell == null) {
      closeModal();
      return;
    }

    const location: BuildingLocation = typeCell;

    const playerBuilding =
      buildings.find(
        (b) =>
          String(b.location) === String(location) &&
          Number(b.cellPosition) === Number(numberCell) &&
          (b.isConstructing || b.isQueued),
      ) ?? null;

    if (!playerBuilding) {
      openModal(<p>Здание не найдено</p>, 'info');
      return;
    }

    if (playerBuilding.isNew) {
      // новая постройка -> удаляем клетку
      buildingRemove(location, numberCell);
    } else {
      // улучшение -> оставляем здание, снимаем статус
      setCellStatus(location, numberCell, null);
    }

    const res = await deleteBuilding(String(playerBuilding.id));

    if (!res.success) {
      openModal(<p>{res.error ?? 'Ошибка отмены строительства/улучшения'}</p>, 'info');
      return;
    }

    closeModal();
    onClose();
  };

  const confirmCancelConstruction = () => {
    const modalContent = (
      <div>
        <p>
          Вы действительно хотите отменить строительство/улучшение{' '}
          {CircularMenuContent.titleBuilding} [{CircularMenuContent.lvlBuilding} ур.]?
        </p>
        <div>
          <Button type="small" tone="success" onClick={handleCancelConstruction}>Да</Button>
          <Button type="small" onClick={closeModal}>Нет</Button>
        </div>
      </div>
    );

    openModal(modalContent, 'info');
    onClose();
  };

  return <Button onClick={confirmCancelConstruction}>Отменить строительство</Button>;
};

export default CancelConstruction;
