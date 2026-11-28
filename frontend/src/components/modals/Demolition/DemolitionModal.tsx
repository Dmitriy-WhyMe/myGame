import { useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button/Button';
import styles from './DemolitionModal.module.sass';

type DemolitionModalProps = {
  buildingName: string;
  level: number;
  onConfirm: () => Promise<void> | void;
  onCancel: () => void;
  prompt?: string;
  confirmLabel?: string;
  pendingLabel?: string;
};

const DemolitionModal = ({
  buildingName,
  level,
  onConfirm,
  onCancel,
  prompt = 'Вы действительно хотите снести здание?',
  confirmLabel = 'Снести',
  pendingLabel = 'Снос...',
}: DemolitionModalProps) => {
  const [pending, setPending] = useState(false);

  const handleConfirm = async () => {
    if (pending) return;

    setPending(true);

    try {
      await onConfirm();
    } catch {
      setPending(false);
    }
  };

  return (
    <div className={styles.DemolitionModal} data-modal-kind="demolition">
      <div className={styles.DemolitionModal__warning}>
        <TriangleAlert size={32} aria-hidden="true" />
      </div>

      <p>{prompt}</p>

      <div className={styles.DemolitionModal__building}>
        {buildingName}
        <span>Уровень {level}</span>
      </div>

      <div className={styles.DemolitionModal__actions}>
        <Button
          className={styles.DemolitionModal__cancel}
          onClick={onCancel}
          disabled={pending}
          autoFocus
        >
          Отмена
        </Button>
        <Button
          className={styles.DemolitionModal__confirm}
          onClick={handleConfirm}
          disabled={pending}
        >
          {pending ? pendingLabel : confirmLabel}
        </Button>
      </div>
    </div>
  );
};

export default DemolitionModal;
