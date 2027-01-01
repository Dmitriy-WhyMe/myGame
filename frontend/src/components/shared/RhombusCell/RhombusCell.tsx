import { useCallback, useMemo } from 'react';

import BuildingTooltip from '@/components/shared/BuildingTooltip/BuildingTooltip';
import Construction from '@/components/modals/Construction/Construction';

import { useCircularMenuStore, useModalStore, useSettingsStore } from '@/store/stores';
import { useBuildings } from '@/store/useBuildingsStore';
import useSpyViewStore from '@/store/useSpyViewStore';

import { BuildingLocation, StatusBuilding, TypeResourceCell } from '@/types/GlobalTypes';

import styles from './RhombusCell.module.sass';
import { useConstructionQueueStatus } from '@/hooks/useConstructionQueueStatus';

interface IRhombus {
  number?: number;
  type: 'empty' | 'center' | 'blocked' | 'township';
  idBuilding?: number;
  lvlBuilding?: number;
  resourceType?: TypeResourceCell | null;
  status: StatusBuilding | null;
}

const REQUIRED_MAIN_LEVEL_FOR_TOWNSHIP = 5;

const BUILDING_CLASS_BY_TITLE: Record<string, string> = {
  Рудник: styles.oreBuilding,
  'Торговая лавка': styles.goldBuilding,
  Лесопилка: styles.sawmillBuilding,
  Склад: styles.storageBuilding,
  Жилище: styles.home,
  Лаборатория: styles.lab,
  'Исследовательский корпус': styles.researchers,
  'Шпионская гильдия': styles.spies,
  'Штаб Теневой стражи': styles.spies,
  'Лагерь носильщиков': styles.portersCamp,
  'Казармы воинов': styles.soldiersBarracks,
  'Лагерь всадников': styles.cavalryCamp,
  'Лагерь лучников': styles.archeryCamp,
  'Лагерь летающих': styles.flyingCamp,
};

function getMenuPosition(el: HTMLElement) {
  const rect = el.getBoundingClientRect();
  return {
    top: `${rect.top + window.scrollY - 36}px`,
    left: `${rect.left + window.scrollX - 36}px`,
  };
}

const RhombusCell = ({
  number,
  type,
  lvlBuilding,
  idBuilding,
  resourceType,
}: IRhombus) => {
  const species = useSettingsStore((s) => s.species);
  const openModal = useModalStore((s) => s.openModal);
  const openCircularMenu = useCircularMenuStore((s) => s.openCircularMenu);
  const isSpyView = useSpyViewStore((s) => s.isViewing);
  const { buildings, getBuildingFromCatalog } = useBuildings();
  const mainBuildingLevel = REQUIRED_MAIN_LEVEL_FOR_TOWNSHIP;

  const building = useMemo(() => {
    if (!idBuilding) return null;
    return getBuildingFromCatalog(idBuilding) ?? null;
  }, [idBuilding, getBuildingFromCatalog]);

  const location = type === 'township' ? 'Township' : 'Main';
  const playerBuildingId = useMemo(() => {
    if (number == null) return null;
    return (
      buildings.find((b) => b.location === location && b.cellPosition === number)?.id ??
      null
    );
  }, [buildings, location, number]);

  const playerBuilding = useMemo(() => {
    if (!playerBuildingId) return null;
    return buildings.find((b) => b.id === playerBuildingId) ?? null;
  }, [buildings, playerBuildingId]);

  const {
    currentQueueItem,
    isConstructing,
    isQueued,
    remainingTime,
    showTimer,
    showQueue,
    shouldHideInfoLine,
  } = useConstructionQueueStatus({
    mode: 'byCell',
    location,
    cellPosition: number ?? -1,
    enabled: number != null && !isSpyView,
    species,
  });

  const showTitle = species === 'cells' && Boolean(idBuilding && building);

  const buildingClass = building?.title
    ? (BUILDING_CLASS_BY_TITLE[building.title] ?? '')
    : '';

  const handleClick = useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      if (isSpyView) return;

      // Если есть здание — открываем круговое меню
      if (idBuilding && building && lvlBuilding != null && number != null) {
        const position = getMenuPosition(event.currentTarget);

        openCircularMenu(
          playerBuildingId,
          idBuilding,
          lvlBuilding,
          building.maxLevel,
          'building',
          position,
          number,
          building.title,
          type === 'township' ? BuildingLocation.Township : BuildingLocation.Main,
          isConstructing,
          isQueued,

          building.type,
          building.resource,
          building.imageUrl,
          building.levels,
          playerBuilding?.researchers,
          playerBuilding?.spies,
          playerBuilding?.shadowGuards,
          playerBuilding?.combatUnits,
        );
        return;
      }

      // Если кликаем по поселку, но ЦЗ не подходящего уровня — показываем инфо
      if (type === 'township' && mainBuildingLevel !== REQUIRED_MAIN_LEVEL_FOR_TOWNSHIP) {
        openModal(
          <p>Запрещено строить в посёлках пока ЦЗ не улучшено до 5 уровня</p>,
          'info',
        );
        return;
      }

      // Иначе — модалка строительства
      openModal(<Construction number={number} type={type} />, 'default', 'Строительство', 'large');
    },
    [
      idBuilding,
      building,
      lvlBuilding,
      number,
      openCircularMenu,
      type,
      isConstructing,
      isQueued,
      playerBuildingId,
      playerBuilding,
      isSpyView,
      mainBuildingLevel,
      openModal,
    ],
  );

  const isCellEmpty = type === 'empty';

  const content = <>
      {(type === 'center' || type === 'township') && species === 'grid' && (
        <p className={styles.numberCell}>Номер ячейки: {number}</p>
      )}

      <div className={styles.background} />

      {building?.imageUrl ? (
        <img
          src={building.imageUrl}
          alt=""
          loading="lazy"
          className={`${styles.imgBuilding} ${buildingClass}`}
        />
      ) : null}

      {showTitle ? (
        <div
          className={styles.building}
          style={{ visibility: shouldHideInfoLine ? 'hidden' : 'visible' }}
        >
          <h4>{building!.title}</h4>
        </div>
      ) : null}

      {(type === 'center' || type === 'township') && species !== 'grid' ? (
        <div className={styles.statusLine}>
          <p
            className={styles.lvlBuilding}
            style={{ visibility: shouldHideInfoLine ? 'hidden' : 'visible' }}
          >
            {species === 'buildingLevels' && lvlBuilding != null && lvlBuilding > 0 ? (
              <>Уровень здания: {lvlBuilding}</>
            ) : (
              <>&nbsp;</>
            )}
          </p>

          <p
            className={styles.timer}
            style={{ visibility: showTimer ? 'visible' : 'hidden' }}
          >
            {remainingTime.hours}h {remainingTime.minutes}m {remainingTime.seconds}s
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
    </>;
  const className=isCellEmpty ? styles.empty : styles.cell;
  return playerBuildingId && building?.title
    ? <BuildingTooltip id={playerBuildingId} title={building.title} level={playerBuilding?.level??lvlBuilding??0}
        catalog={building} className={className} onClick={handleClick}>{content}</BuildingTooltip>
    : <button className={className} onClick={handleClick}>{content}</button>;
};

export default RhombusCell;
