import React from 'react';
import useCenterCellsStore from '@/store/useCenterCellsStore';
import useTownshipsCellStore from '@/store/useTownshipsCellStore';
import useModalStore from '@/store/useModalStore';
import { ICircularMenuContent } from '@/store/useCircularMenuStore';

interface BuildingRemoveProps {
  CircularMenuContent: ICircularMenuContent;
  onClose: () => void;
}

const BuildingRemove: React.FC<BuildingRemoveProps> = ({
  CircularMenuContent,
  onClose,
}) => {
  const { buildingRemove: buildingRemoveCenterCell } = useCenterCellsStore();
  const { buildingRemove: buildingRemoveTownshipsCell } = useTownshipsCellStore();
  const { closeModal, openModal } = useModalStore();

  const numberCell = CircularMenuContent?.numberCell;

  const handleRemove = () => {
    if (numberCell) {
      if (CircularMenuContent?.typeCell === 'center') {
        buildingRemoveCenterCell(numberCell);
      } else {
        buildingRemoveTownshipsCell(numberCell);
      }
      closeModal();
    }
  };

  const confirmRemove = () => {
    const modalContent = (
      <div>
        <p>
          Вы действительно хотите снести здание {CircularMenuContent.titleBuilding} [
          {CircularMenuContent.lvlBuilding}
          ур.]?
        </p>
        <div>
          <button onClick={handleRemove}>Да</button>
          <button onClick={closeModal}>Нет</button>
        </div>
      </div>
    );

    openModal(modalContent, 'info');
    onClose();
  };

  return <button onClick={confirmRemove}>Снести</button>;
};

export default BuildingRemove;
