import React from 'react';
import { useModalStore, useBuildingsStore, useResourcesStore } from '@/store/stores';
import { ICircularMenuContent } from '@/store/useCircularMenuStore';
import { BuildingLocation, StatusBuilding } from '@/types/GlobalTypes';
import { Button } from '@/components/ui/button/Button';

interface RemoveFromQueueProps {
  CircularMenuContent: ICircularMenuContent;
  onClose: () => void;
  renderTrigger?: (onClick: () => void) => React.ReactElement;
}

const RemoveFromQueue: React.FC<RemoveFromQueueProps> = ({
  CircularMenuContent,
  onClose,
  renderTrigger,
}) => {
  const { closeModal, openModal } = useModalStore();

  const handleRemoveFromQueue = async () => {
    const buildingsStore = useBuildingsStore.getState();
    const resourcesStore = useResourcesStore.getState();

    const { buildings, buildingRemove, setCellStatus, getBuildingAtCell } =
      buildingsStore;
    const { deleteBuilding } = resourcesStore;

    const { numberCell, typeCell } = CircularMenuContent;

    if (numberCell == null || typeCell == null) {
      closeModal();
      return;
    }

    const location: BuildingLocation = typeCell;

    const cell = getBuildingAtCell(location, numberCell);
    if (!cell || cell.idBuilding === 0) {
      openModal(<p>Здание не найдено</p>, 'info');
      return;
    }

    if (cell.status !== StatusBuilding.Сonstruction) {
      openModal(<p>Это здание не находится в очереди</p>, 'info');
      return;
    }

    const playerBuilding =
      buildings.find(
        (b) =>
          String(b.location) === String(location) &&
          Number(b.cellPosition) === Number(numberCell) &&
          b.isQueued,
      ) ?? null;

    if (!playerBuilding) {
      openModal(<p>Здание не найдено в очереди</p>, 'info');
      return;
    }

    const res = await deleteBuilding(String(playerBuilding.id));

    if (!res.success) {
      openModal(<p>{res.error ?? 'Ошибка отмены очереди'}</p>, 'info');
      return;
    }

    // Оптимистично убираем “стройку” прямо сейчас.
    // Для улучшения — оставляем само здание в клетке.
    // Для новой постройки в очереди — удаляем клетку.
    if (playerBuilding.isNew) {
      buildingRemove(location, numberCell);
    } else {
      setCellStatus(location, numberCell, null);
    }

    closeModal();
    onClose();
  };

  const confirmRemoveFromQueue = () => {
    const modalContent = (
      <div>
        <p>
          Убрать <b>{CircularMenuContent.titleBuilding}</b> из очереди?
        </p>
        <div>
          <Button type="small" tone="success" onClick={handleRemoveFromQueue}>Да</Button>
          <Button type="small" onClick={closeModal}>Нет</Button>
        </div>
      </div>
    );

    openModal(modalContent, 'info');
    onClose();
  };

  return renderTrigger ? (
    renderTrigger(confirmRemoveFromQueue)
  ) : (
    <Button onClick={confirmRemoveFromQueue}>Убрать из очереди</Button>
  );
};

export default RemoveFromQueue;
