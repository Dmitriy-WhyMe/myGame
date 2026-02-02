import { useEffect, useMemo, useState } from 'react';

import Construction from '@/components/modals/Construction/Construction';

import {
  useCircularMenuStore,
  useModalStore,
  useQueueConstructionImprovementsStore,
  useSettingsStore,
} from '@/store/stores';

import { useBuildings } from '@/store/useBuildingsStore';

import { BuildingLocation, StatusBuilding, TypeResourceCell } from '@/types/GlobalTypes';

import styles from './RhombusCell.module.sass';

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

  const { queue, getRemainingTime } = useQueueConstructionImprovementsStore();

  const { getBuildingFromCatalog } = useBuildings();

  const [remainingTime, setRemainingTime] = useState({
    hours: 0,
    minutes: 0,
    seconds: 0,
  });
  const mainBuildingLevel = 5;

  const building = useMemo(() => {
    if (!idBuilding) return undefined;
    return getBuildingFromCatalog(idBuilding);
  }, [idBuilding, getBuildingFromCatalog]);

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
        type === 'township' ? BuildingLocation.Township : BuildingLocation.Main,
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

  const getBuildingClass = (title: string) => {
    switch (title) {
      case 'Рудник':
        return styles.oreBuilding;
      case 'Торговая лавка':
        return styles.goldBuilding;
      case 'Лесопилка':
        return styles.sawmillBuilding;
      case 'Склад':
        return styles.storageBuilding;
      default:
        return '';
    }
  };

  return (
    <button
      className={type === 'empty' ? styles.empty : styles.cell}
      onClick={handleClick}
    >
      {(type === 'center' || type === 'township') && species === 'grid' && (
        <p className={styles.numberCell}>Номер ячейки: {number}</p>
      )}

      <div className={styles.background}></div>

      {/* Фото здания */}
      {building?.imageUrl ? (
        <img
          src={building.imageUrl}
          alt=""
          loading="lazy"
          className={`${styles.imgBuilding} ${getBuildingClass(building.title)}`}
        />
      ) : null}

      {/* Название здания */}
      {showTitle ? (
        <div
          className={styles.building}
          style={{ visibility: showTimer || showQueue ? 'hidden' : 'visible' }}
        >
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
