import {
  useAllPossessionsStore,
  useCircularMenuStore,
  useModalStore,
  useQueueConstructionImprovementsStore,
  useSettingsStore,
} from '@/store/stores';
import { findBuildingById } from '@/helpers/findBuildingById';
import Construction from '@/components/modals/Construction/Construction';
import { StatusBuilding, TypeResourceCell } from '@/types/GlobalTypes';

import styles from './RhombusCell.module.sass';
import { useEffect, useMemo, useState } from 'react';

interface IRhombus {
  number?: number;
  type: 'empty' | 'center' | 'blocked' | 'township';
  idBuilding?: number;
  lvlBuilding?: number;
  resourceType?: TypeResourceCell | null;
  status: StatusBuilding | null;
}

const RhombusCell = ({
  number,
  type,
  lvlBuilding,
  idBuilding,
  resourceType,
  status,
}: IRhombus) => {
  const { species } = useSettingsStore();
  const { openModal } = useModalStore();
  const { openCircularMenu } = useCircularMenuStore();
  const { getActivePossession } = useAllPossessionsStore();

  const { queue, getRemainingTime } = useQueueConstructionImprovementsStore();

  const [remainingTime, setRemainingTime] = useState({
    hours: 0,
    minutes: 0,
    seconds: 0,
  });

  const activePossession = getActivePossession();
  const mainBuildingLevel = activePossession ? activePossession.lvlMainBuilding : 1;

  const building = findBuildingById(idBuilding);

  const currentQueueItem = useMemo(() => {
    if (!number) return undefined;
    const location = type === 'township' ? 'Township' : 'Main';

    return queue.find(
      (b) =>
        b.location === location &&
        b.cellPosition === number &&
        (b.isConstructing || b.isQueued),
    );
  }, [queue, number, type]);

  useEffect(() => {
    if (!currentQueueItem?.isConstructing || !currentQueueItem.constructionEndTime)
      return;

    const tick = () =>
      setRemainingTime(getRemainingTime(currentQueueItem.constructionEndTime!));

    tick();
    const interval = setInterval(tick, 1000);

    return () => clearInterval(interval);
  }, [
    currentQueueItem?.id,
    currentQueueItem?.isConstructing,
    currentQueueItem?.constructionEndTime,
    getRemainingTime,
  ]);

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    if (idBuilding && building && lvlBuilding && number) {
      const rect = event.currentTarget.getBoundingClientRect();
      const position = {
        top: `${rect.top + window.scrollY - 36}px`,
        left: `${rect.left + window.scrollX - 36}px`,
      };

      openCircularMenu(
        building.id,
        lvlBuilding,
        building.maxLevel,
        'building',
        position,
        number,
        building.title,
        type === 'township' ? 'township' : 'center',
      );
      return;
    }

    if (type === 'township' && mainBuildingLevel !== 5) {
      openModal(
        <p>Запрещено строить в посёлках пока ЦЗ не улучшено до 5 уровня</p>,
        'info',
      );
      return;
    }

    openModal(<Construction number={number} type={type} />, 'default');
  };

  const showTimer =
    species !== 'grid' && status !== null && !!currentQueueItem?.isConstructing;

  const showQueue = species !== 'grid' && status !== null && !!currentQueueItem?.isQueued;

  // ✅ фикс: название не зависит от status
  const showTitle = !!idBuilding && !!building && species === 'cells';

  return (
    <button
      className={type === 'empty' ? styles.empty : styles.cell}
      onClick={handleClick}
    >
      {(type === 'center' || type === 'township') && species === 'grid' && (
        <p className={styles.numberCell}>Номер ячейки: {number}</p>
      )}

      {/* Название здания */}
      {showTitle ? (
        <div className={styles.building}>
          <h4>{building!.title}</h4>
        </div>
      ) : null}

      {/* ЕДИНАЯ СТРОКА СТАТУСА (уровень / таймер / очередь) */}
      {(type === 'center' || type === 'township') && species !== 'grid' ? (
        <div className={styles.statusLine}>
          <p
            className={styles.lvlBuilding}
            style={{ visibility: showTimer || showQueue ? 'hidden' : 'visible' }}
          >
            {species === 'buildingLevels' && lvlBuilding && lvlBuilding > 0 ? (
              <>Уровень здания: {lvlBuilding}</>
            ) : (
              <>&nbsp;</>
            )}
          </p>

          <p
            className={styles.timer}
            style={{ visibility: showTimer ? 'visible' : 'hidden' }}
          >
            Осталось: {remainingTime.hours}h {remainingTime.minutes}m{' '}
            {remainingTime.seconds}s
          </p>

          <p
            className={styles.queue}
            style={{ visibility: showQueue ? 'visible' : 'hidden' }}
          >
            В очереди: #{currentQueueItem?.queuePosition ?? '?'}
          </p>
        </div>
      ) : null}

      {resourceType === TypeResourceCell.Ore ? <div className={styles.resource} /> : null}
    </button>
  );
};

export default RhombusCell;
