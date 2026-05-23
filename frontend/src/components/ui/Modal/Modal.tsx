import { useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { useOnClickOutside } from '@/hooks/useOnClickOutside';
import useModalStore from '@/store/useModalStore';
import classNames from 'classnames';

import styles from './Modal.module.sass';

import Decor1 from '@/assets/header/decor-2.png';
import Decor2 from '@/assets/header/decor-3.png';

const Modal = () => {
  const { isModalOpen, modalContent, closeModal, modalType } = useModalStore();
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

  const modalClass = classNames(styles.modalContent, {
    [styles.defaultModal]: modalType === 'default',
    [styles.infoModal]: modalType === 'info',
    [styles.enterBuildingModal]: modalType === 'enterBuilding',
    [styles.warningModal]: modalType === 'warning',
    [styles.errorModal]: modalType === 'error',
  });

  if (!isModalOpen) return null;

  return ReactDOM.createPortal(
    <section className={styles.modalOverlay} onClick={closeModal}>
      <div
        className={`${styles.modalContent} ${modalClass}`}
        onClick={(e) => e.stopPropagation()}
        ref={modalRef}
      >
        <div className={styles.ModalDecor}>
          <img src={Decor1} className={styles.decor2} alt="" />
          <img src={Decor1} className={styles.decor3} alt="" />
          <img src={Decor1} className={styles.decor4} alt="" />
          <img src={Decor1} className={styles.decor5} alt="" />

          <img src={Decor2} className={styles.decor6} alt="" />
          <img src={Decor2} className={styles.decor7} alt="" />
          <img src={Decor2} className={styles.decor8} alt="" />
          <img src={Decor2} className={styles.decor9} alt="" />
        </div>

        <button className={styles.modalClose} onClick={closeModal}>
          &times;
        </button>
        {modalContent}
      </div>
    </section>,
    document.body,
  );
};

export default Modal;
