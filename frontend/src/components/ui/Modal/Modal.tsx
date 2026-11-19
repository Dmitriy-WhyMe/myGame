import { useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { useOnClickOutside } from '@/hooks/useOnClickOutside';
import useModalStore from '@/store/useModalStore';
import { Button } from '@/components/ui/button/Button';

import styles from './Modal.module.sass';

const Modal = () => {
  const { isModalOpen, modalContent, modalTitle, modalSize, closeModal } = useModalStore();
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeModal();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [closeModal]);

  useOnClickOutside(modalRef, closeModal);

  if (!isModalOpen) return null;

  return ReactDOM.createPortal(
    <section className={styles.modalOverlay} onClick={closeModal}>
      <div
        className={`${styles.modalContent} ${styles[`modal${modalSize[0].toUpperCase()}${modalSize.slice(1)}`]}`}
        onClick={(e) => e.stopPropagation()}
        ref={modalRef}
      >
        {modalTitle && (
          <header className={styles.modalTitle}>
            <span>{modalTitle}</span>
          </header>
        )}

        <Button className={styles.modalClose} onClick={closeModal} aria-label="Close">
          &times;
        </Button>
        <div className={styles.modalBody}>{modalContent}</div>
      </div>
    </section>,
    document.body,
  );
};

export default Modal;
