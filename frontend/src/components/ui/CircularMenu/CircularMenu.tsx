import ReactDOM from 'react-dom';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowUpCircle,
  Ban,
  Compass,
  DoorOpen,
  Eye,
  Hammer,
  Swords,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useOnClickOutside } from '@/hooks/useOnClickOutside';
import useCircularMenuStore from '@/store/useCircularMenuStore';
import BuildingRemove from './CircularMenuHelpers/BuildingRemove';
import BuildingImprovements from './CircularMenuHelpers/BuildingImprovements';
import CancelConstruction from './CircularMenuHelpers/CancelConstruction';
import RemoveFromQueue from './CircularMenuHelpers/RemoveFromQueue';
import BuildingEnter from './CircularMenuHelpers/BuildingEnter/BuildingEnter';
import MissionFormation from '@/components/modals/MissionFormation/MissionFormation';
import SpyMissionFormation from '@/components/modals/SpyMissionFormation/SpyMissionFormation';
import BattleFormation from '@/components/modals/BattleFormation/BattleFormation';
import { useModalStore } from '@/store/stores';
import { getRadialSectors, type RadialSectorGeometry } from './geometry';
import styles from './CircularMenu.module.sass';

const SECTORS = getRadialSectors();

type ActionSectorProps = {
  geometry: RadialSectorGeometry;
  icon: LucideIcon;
  label: string;
  onAction: () => void;
  onTipChange: (label: string) => void;
  danger?: boolean;
};

const ActionSector = ({
  geometry,
  icon: Icon,
  label,
  onAction,
  onTipChange,
  danger = false,
}: ActionSectorProps) => {
  const activateFromKeyboard = (event: React.KeyboardEvent<SVGGElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;

    event.preventDefault();
    onAction();
  };

  return (
    <g
      className={`${styles.sector} ${danger ? styles.danger : ''}`}
      role="button"
      tabIndex={0}
      aria-label={label}
      onMouseEnter={() => onTipChange(label)}
      onMouseLeave={() => onTipChange('')}
      onFocus={() => onTipChange(label)}
      onBlur={() => onTipChange('')}
      onClick={onAction}
      onKeyDown={activateFromKeyboard}
    >
      <path d={geometry.path} />
      <foreignObject
        x={geometry.iconX - 16}
        y={geometry.iconY - 16}
        width="32"
        height="32"
      >
        <div className={styles.glyph}>
          <Icon size={27} strokeWidth={1.8} aria-hidden="true" />
        </div>
      </foreignObject>
    </g>
  );
};

const EmptySector = ({ geometry }: { geometry: RadialSectorGeometry }) => (
  <g className={`${styles.sector} ${styles.empty}`} aria-hidden="true">
    <path d={geometry.path} />
  </g>
);

const CircularMenu = () => {
  const {
    isCircularMenuOpen,
    closeCircularMenu,
    menuPosition,
    CircularMenuType,
    CircularMenuContent,
  } = useCircularMenuStore();
  const openModal = useModalStore((state) => state.openModal);
  const circularMenuRef = useRef<HTMLElement>(null);
  const [tip, setTip] = useState('');

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeCircularMenu();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [closeCircularMenu]);

  useEffect(() => {
    if (!isCircularMenuOpen) setTip('');
  }, [isCircularMenuOpen]);

  useOnClickOutside(circularMenuRef, closeCircularMenu);

  if (!isCircularMenuOpen) return null;

  const openMissionFormation = () => {
    const cellKey = CircularMenuContent?.mapCellKey;
    if (!cellKey) return;

    openModal(
      <MissionFormation cellKey={cellKey} />,
      'default',
      'Исследование земель',
      'large',
    );
    closeCircularMenu();
  };

  const openSpyAction = () => {
    if (!CircularMenuContent) return;

    openModal(
      <SpyMissionFormation target={CircularMenuContent} />,
      'default',
      'Разведывательная миссия',
      'large',
    );
    closeCircularMenu();
  };

  const openBattleAction = () => {
    if (!CircularMenuContent) return;
    openModal(
      <BattleFormation target={CircularMenuContent} />,
      'default',
      'Нападение на владение',
      'large',
    );
    closeCircularMenu();
  };

  const slots: ReactNode[] = SECTORS.map((geometry, index) => (
    <EmptySector geometry={geometry} key={`empty-${index}`} />
  ));
  const renderSector = (
    index: number,
    Icon: LucideIcon,
    label: string,
    onAction: () => void,
    danger = false,
  ) => (
    <ActionSector
      key={`${index}-${label}`}
      geometry={SECTORS[index]}
      icon={Icon}
      label={label}
      onAction={onAction}
      onTipChange={setTip}
      danger={danger}
    />
  );

  if (CircularMenuType === 'building' && CircularMenuContent) {
    if (!CircularMenuContent.isConstructing) {
      slots[0] = (
        <BuildingEnter
          key="enter"
          CircularMenuContent={CircularMenuContent}
          onClose={closeCircularMenu}
          renderTrigger={(onClick) =>
            renderSector(0, DoorOpen, 'Войти', onClick)
          }
        />
      );
    }

    if (
      CircularMenuContent.lvlBuilding < CircularMenuContent.maxLevelBuilding &&
      !CircularMenuContent.isConstructing &&
      !CircularMenuContent.isQueued
    ) {
      slots[1] = (
        <BuildingImprovements
          key="upgrade"
          CircularMenuContent={CircularMenuContent}
          onClose={closeCircularMenu}
          renderTrigger={(onClick) =>
            renderSector(1, ArrowUpCircle, 'Улучшить', onClick)
          }
        />
      );
    }

    if (
      CircularMenuContent.idBuilding > 0 &&
      !CircularMenuContent.isConstructing &&
      !CircularMenuContent.isQueued
    ) {
      slots[2] = (
        <BuildingRemove
          key="demolish"
          CircularMenuContent={CircularMenuContent}
          onClose={closeCircularMenu}
          renderTrigger={(onClick) =>
            renderSector(2, Hammer, 'Снести', onClick, true)
          }
        />
      );
    } else if (CircularMenuContent.isConstructing) {
      slots[2] = (
        <CancelConstruction
          key="cancel-construction"
          CircularMenuContent={CircularMenuContent}
          onClose={closeCircularMenu}
          renderTrigger={(onClick) =>
            renderSector(2, Ban, 'Отменить строительство', onClick, true)
          }
        />
      );
    } else if (CircularMenuContent.isQueued) {
      slots[2] = (
        <RemoveFromQueue
          key="remove-from-queue"
          CircularMenuContent={CircularMenuContent}
          onClose={closeCircularMenu}
          renderTrigger={(onClick) =>
            renderSector(2, Ban, 'Убрать из очереди', onClick, true)
          }
        />
      );
    }
  }

  if (CircularMenuType === 'map') {
    if (
      CircularMenuContent?.isEnemyMapCell ||
      CircularMenuContent?.targetMonsterId
    ) {
      slots[2] = renderSector(2, Swords, 'Атаковать', openBattleAction, true);
    }
    if (
      CircularMenuContent?.isEnemyMapCell ||
      CircularMenuContent?.targetMonsterId
    ) {
      slots[3] = renderSector(3, Eye, 'Шпионить', openSpyAction);
    }

    if (CircularMenuContent?.isEmptyMapCell) {
      slots[4] = renderSector(4, Compass, 'Исследовать', openMissionFormation);
    }
  }

  return ReactDOM.createPortal(
    <section
      className={styles.CircularMenu}
      style={{ top: menuPosition?.top, left: menuPosition?.left }}
      ref={circularMenuRef}
      role="group"
      aria-label="Действия"
    >
      <svg className={styles.wheel} viewBox="0 0 176 176">
        <circle className={styles.rim} cx="88" cy="88" r="87" />
        {slots}
        <circle className={styles.rimLine} cx="88" cy="88" r="84" />
        <circle className={styles.hubLine} cx="88" cy="88" r="25" />
      </svg>

      <button
        type="button"
        className={styles.close}
        aria-label="Закрыть"
        onClick={closeCircularMenu}
      >
        <X size={25} aria-hidden="true" />
      </button>

      <div className={styles.tip} aria-hidden="true">
        {tip}
      </div>
    </section>,
    document.body,
  );
};

export default CircularMenu;
